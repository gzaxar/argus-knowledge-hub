"""Preserve explicit Confluence layout sections and image geometry.

Only known layout types, validated widths/alignments and already resolved image
URLs are emitted. Source CSS and attributes are not copied. Code stays opaque.
Generated wrappers use the existing final layout-slot restoration pipeline.
"""
from dataclasses import dataclass, field
from html import escape
from html.parser import HTMLParser
import re
import uuid

from app.services.confluence_tables import _Tree, _url, _walk

_LAYOUTS = {
    'two_equal': 2, 'three_equal': 3,
    'two_left_sidebar': 2, 'two_right_sidebar': 2, 'three_with_sidebars': 3,
}
_TARGETS = {'ac:layout', 'ac:layout-section', 'ac:layout-cell', 'ac:image'}
_BLOCKED = {'pre', 'code', 'ac:plain-text-body', 'script', 'style'}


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
        self.stack = []
        self.roots = []
        self.blocked = []

    def offset_at_tag(self):
        line, column = self.getpos()
        return self.lines[line - 1] + column

    def handle_starttag(self, tag, attrs):
        if tag in _BLOCKED:
            self.blocked.append(tag)
            return
        if self.blocked or tag not in _TARGETS:
            return
        start = self.offset_at_tag()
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
            node.close = self.offset_at_tag()
            node.end = self.source.index('>', node.close) + 1


def prepare_page_layout(storage, files, slots):
    """Run after caption extraction, before macros and rich-table conversion."""
    parser = _Spans(storage)
    parser.feed(storage)

    def slot(html):
        marker = 'ARGUSLAYOUT' + uuid.uuid4().hex + 'END'
        slots[marker] = html
        # Block markers keep ordinary Markdown parsing active inside wrappers.
        return '<p>' + marker + '</p>'

    def contents(node):
        result, pos = [], node.inner
        for child in node.children:
            if not child.end:
                continue
            result.extend((storage[pos:child.start], render(child)))
            pos = child.end
        result.append(storage[pos:node.close])
        return ''.join(result)

    def image(node):
        original = storage[node.start:node.end]
        if node.close == node.inner and node.end == node.inner:
            return original  # An empty/self-closing image has no resource.
        align = node.attrs.get('ac:align') or node.attrs.get('ac:layout')
        align = align if align in {'left', 'center', 'right'} else None
        width = node.attrs.get('ac:width') or ''
        width = int(width) if re.fullmatch(r'[0-9]{1,4}', width) and 1 <= int(width) <= 4096 else None
        if not align and not width:
            return original
        tree = _Tree()
        tree.feed(original)
        attachment = next((n for n in _walk(tree.root) if n.tag == 'ri:attachment'), None)
        external = next((n for n in _walk(tree.root) if n.tag == 'ri:url'), None)
        if attachment is not None:
            filename = attachment.attrs.get('ri:filename') or ''
            url = (files or {}).get(filename)
            alt = node.attrs.get('ac:alt') or filename
        elif external is not None:
            url = external.attrs.get('ri:value')
            alt = node.attrs.get('ac:alt') or ''
        else:
            return original
        url = _url(url, image=True)
        if not url:
            return original  # Preserve the existing missing-image fallback.
        classes = ['argus-confluence-image']
        if width:
            classes.append(f'argus-rich-w-{width}px')
        if align:
            classes.append('argus-rich-align-' + align)
        html = '<div class="' + ' '.join(classes) + '"><img src="' + escape(url, quote=True)
        html += '" alt="' + escape(alt, quote=True) + '" /></div>'
        return slot(html)

    def render(node):
        if node.tag == 'ac:image':
            return image(node)
        if node.tag == 'ac:layout-section':
            kind = node.attrs.get('ac:type')
            expected = _LAYOUTS.get(kind)
            cells = [c for c in node.children if c.tag == 'ac:layout-cell' and c.end]
            # Never guess columns from a malformed/unknown source section.
            if expected and len(cells) == expected and len(cells) == len(node.children):
                # Preserve text outside cells too; it is normally whitespace.
                result = [slot('<div class="argus-confluence-layout argus-confluence-layout-' + kind + '">')]
                pos = node.inner
                for cell in cells:
                    result.extend((storage[pos:cell.start], slot('<div class="argus-confluence-layout-cell">'),
                                   contents(cell), slot('</div>')))
                    pos = cell.end
                result.extend((storage[pos:node.close], slot('</div>')))
                return ''.join(result)
        # Single-column/unknown layout wrappers keep their content and order.
        # The existing macro converter subsequently removes their ac: tags.
        return storage[node.start:node.inner] + contents(node) + storage[node.close:node.end]

    result, pos = [], 0
    for root in parser.roots:
        if not root.end:
            continue
        result.extend((storage[pos:root.start], render(root)))
        pos = root.end
    result.append(storage[pos:])
    return ''.join(result)
