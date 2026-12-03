"""Preserve storage image captions and explicitly supplied inline-card titles.

No title lookup, CSS copying or guesses based on neighbouring paragraphs.
Only real storage markup is processed; code examples stay opaque.
"""
from html.parser import HTMLParser
import re
from html import escape
import uuid

from app.services.confluence_tables import Node, _Tree, _plain, _render, _url, _walk


class _LayoutSpans(HTMLParser):
    def __init__(self, source):
        super().__init__(convert_charrefs=False)
        self.source = source
        self.lines = [0] + [m.end() for m in re.finditer('\n', source)]
        self.blocked = []
        self.active = None
        self.depth = 0
        self.spans = []

    def source_offset(self):
        line, column = self.getpos()
        return self.lines[line - 1] + column

    def handle_starttag(self, tag, attrs):
        if tag in {'pre', 'code', 'ac:plain-text-body', 'script', 'style'}:
            self.blocked.append(tag)
            return
        if self.blocked:
            return
        if self.active:
            if tag == self.active[0]:
                self.depth += 1
        elif tag == 'ac:image' or (tag == 'a' and dict(attrs).get('data-card-appearance') == 'inline'):
            self.active = (tag, self.source_offset(), dict(attrs))
            self.depth = 1

    def handle_startendtag(self, tag, attrs):
        pass

    def handle_endtag(self, tag):
        if self.blocked:
            if tag == self.blocked[-1]:
                self.blocked.pop()
            return
        if self.active and tag == self.active[0]:
            self.depth -= 1
            if not self.depth:
                self.spans.append((*self.active, self.source.index('>', self.source_offset()) + 1))
                self.active = None


def prepare_storage_layout(storage, slots):
    """Slots contain sanitized HTML, restored after Markdown conversion."""
    parser = _LayoutSpans(storage)
    parser.feed(storage)
    for tag, start, attrs, end in reversed(parser.spans):
        original = storage[start:end]
        replacement = original
        if tag == 'ac:image':
            caption = re.search(r'<ac:caption\b[^>]*>(.*?)</ac:caption\s*>', original, re.S | re.I)
            # Cloud uses ac:caption; Data Center can use the ac:title attribute.
            # Attributes are text, never trusted caption markup. Prefer a nonempty
            # native caption, and do not infer captions from filenames or alt text.
            caption_html = caption.group(1) if caption else ''
            tree = _Tree()
            tree.feed(caption_html)
            if not _plain(tree.root).strip() and (attrs.get('ac:title') or '').strip():
                caption_html = escape(attrs['ac:title'])
            if caption_html.strip():
                tree = _Tree()
                tree.feed(caption_html)
                # Flatten caption paragraphs inside one caption paragraph.
                def inline(node):
                    children = []
                    for child in node.children:
                        if isinstance(child, Node) and child.tag in {'p', 'div'}:
                            children.extend(inline(child))
                        else:
                            children.append(child)
                    return children
                node = Node('p', {'align': 'center'}, inline(tree.root))
                if _plain(node).strip():
                    marker = 'ARGUSLAYOUT' + uuid.uuid4().hex + 'END'
                    slots[marker] = _render(node, {}, {})
                    if caption:
                        replacement = original[:caption.start()] + original[caption.end():]
                    replacement += '<p>' + marker + '</p>'
        elif attrs.get('data-card-appearance') == 'inline':
            tree = _Tree()
            tree.feed(original)
            link = next((n for n in _walk(tree.root) if n.tag == 'a'), None)
            title = (attrs.get('title') or '').strip()
            href = attrs.get('href') or ''
            if link and title and _url(href) and _plain(link).strip() in {'', href}:
                replacement = _render(Node('a', {'href': href}, [title]), {}, {})
        storage = storage[:start] + replacement + storage[end:]
    return storage


def restore_storage_layout(markdown, slots):
    for marker, html in slots.items():
        markdown = markdown.replace(marker, html)
    return markdown
