"""Preserve native Storage tasks, expand sections and otherwise invisible dates.

Only generated checkboxes/details wrappers enter the final presentation slots.
Task IDs, UUIDs and statuses are metadata, never prose. Source markup in task and
expand bodies still goes through the normal importer and renderer sanitization.
"""
from dataclasses import dataclass, field
from datetime import date
from html import escape, unescape
from html.parser import HTMLParser
import re
import uuid

_TARGETS = {'ac:task-list', 'ac:task', 'ac:task-body', 'ac:task-id',
            'ac:task-uuid', 'ac:task-status', 'ac:structured-macro',
            'ac:parameter', 'ac:rich-text-body', 'time'}
_OPAQUE = {'pre', 'code', 'ac:plain-text-body', 'script', 'style'}
_METADATA = {'ac:task-id', 'ac:task-uuid', 'ac:task-status'}


@dataclass
class _Span:
    tag: str
    attrs: dict
    start: int
    inner: int
    close: int = 0
    end: int = 0
    children: list = field(default_factory=list)


class _Spans(HTMLParser):
    def __init__(self, source):
        super().__init__(convert_charrefs=False)
        self.source = source
        self.lines = [0] + [m.end() for m in re.finditer('\n', source)]
        self.stack, self.roots, self.blocked = [], [], []

    def tag_offset(self):
        line, column = self.getpos()
        return self.lines[line - 1] + column

    def handle_starttag(self, tag, attrs):
        if tag in _OPAQUE:
            self.blocked.append(tag)
            return
        if self.blocked or tag not in _TARGETS:
            return
        start = self.tag_offset()
        node = _Span(tag, dict(attrs), start, start + len(self.get_starttag_text()))
        (self.stack[-1].children if self.stack else self.roots).append(node)
        self.stack.append(node)

    def handle_startendtag(self, tag, attrs):
        if not self.blocked and tag in _TARGETS:
            self.handle_starttag(tag, attrs)
            node = self.stack.pop()
            node.close = node.end = node.inner

    def handle_endtag(self, tag):
        if self.blocked:
            if tag == self.blocked[-1]:
                self.blocked.pop()
            return
        if self.stack and self.stack[-1].tag == tag:
            node = self.stack.pop()
            node.close = self.tag_offset()
            node.end = self.source.index('>', node.close) + 1


def prepare_tasks_expand(storage: str, slots: dict) -> str:
    """Use after page/caption preparation, before macro and rich-table conversion."""
    parser = _Spans(storage)
    parser.feed(storage)

    def slot(html, block=False):
        key = 'ARGUSCONTROL' + uuid.uuid4().hex + 'END'
        slots[key] = html
        return '<p>' + key + '</p>' if block else key

    def contents(node):
        result, pos = [], node.inner
        for child in node.children:
            if not child.end:
                continue
            result.extend((storage[pos:child.start], render(child)))
            pos = child.end
        result.append(storage[pos:node.close])
        return ''.join(result)

    def child(node, tag):
        return next((c for c in node.children if c.tag == tag and c.end), None)

    def text(node):
        return unescape(re.sub('<[^>]+>', '', storage[node.inner:node.close])).strip() if node else ''

    def render(node):
        if node.tag in _METADATA:
            return ''
        if node.tag == 'ac:task-list':
            # Render tasks separately; never concatenate their state/identifier fields.
            return '<ul>' + contents(node) + '</ul>'
        if node.tag == 'ac:task':
            body = child(node, 'ac:task-body')
            if not body:
                return ''  # No instruction body: do not expose internal metadata.
            state = text(child(node, 'ac:task-status')).lower()
            check = ''
            if state in {'complete', 'incomplete'}:
                check = slot('<input type="checkbox" disabled' + (' checked' if state == 'complete' else '') + ' />') + ' '
            body_html = contents(body)
            first = re.match(r'\s*<p\b[^>]*>', body_html, re.I)
            if first:
                body_html = body_html[:first.end()] + check + body_html[first.end():]
            else:
                body_html = '<p>' + check + body_html + '</p>'
            return '<li>' + body_html + '</li>'
        if node.tag == 'ac:structured-macro' and node.attrs.get('ac:name', '').lower() == 'expand':
            body = child(node, 'ac:rich-text-body')
            title = next((c for c in node.children if c.tag == 'ac:parameter'
                          and c.attrs.get('ac:name') == 'title' and c.end), None)
            # The source supplies a text title, not arbitrary title HTML/attributes.
            label = text(title) or 'Details'
            return (slot('<details class="argus-confluence-expand"><summary>' + escape(label) + '</summary>', True)
                    + (contents(body) if body else '') + slot('</details>', True))
        if node.tag == 'time':
            visible = contents(node)
            if visible.strip():
                return visible
            value = node.attrs.get('datetime', '')
            if re.fullmatch(r'\d{4}-\d{2}-\d{2}', value):
                try:
                    date.fromisoformat(value)
                except ValueError:
                    return ''
                return escape(value)
            return ''
        # Unrelated macro wrappers/parameters remain available to their own converter.
        return storage[node.start:node.inner] + contents(node) + storage[node.close:node.end]

    result, pos = [], 0
    for root in parser.roots:
        if root.end:
            result.extend((storage[pos:root.start], render(root)))
            pos = root.end
    result.append(storage[pos:])
    return ''.join(result)
