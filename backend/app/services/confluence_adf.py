"""Normalize Confluence ADF extensions before ordinary macro conversion.

ADF content and its fallback are alternatives, never consecutive page content.
Only known panel types get presentation; metadata is never emitted as prose.
No source CSS or remote resources are introduced here.
"""
from dataclasses import dataclass, field
from html import escape, unescape
from html.parser import HTMLParser
import re


_BACKGROUNDS = {
    'info': 'deebff', 'note': 'eae6ff', 'success': 'e3fcef',
    'warning': 'fffae6', 'error': 'ffebe6',
}


@dataclass
class _Span:
    tag: str
    attrs: dict
    start: int
    inner: int
    close: int = 0
    end: int = 0
    children: list = field(default_factory=list)


class _AdfSpans(HTMLParser):
    def __init__(self, source):
        super().__init__(convert_charrefs=False)
        self.source = source
        self.lines = [0] + [m.end() for m in re.finditer('\n', source)]
        self.stack = []
        self.roots = []
        self.blocked = []

    def source_offset(self):
        line, column = self.getpos()
        return self.lines[line - 1] + column

    def handle_starttag(self, tag, attrs):
        if tag in {'ac:plain-text-body', 'pre', 'code'}:
            self.blocked.append(tag)
            return
        if self.blocked or not tag.startswith('ac:adf-'):
            return
        start = self.source_offset()
        node = _Span(tag, dict(attrs), start, start + len(self.get_starttag_text()))
        (self.stack[-1].children if self.stack else self.roots).append(node)
        self.stack.append(node)

    def handle_startendtag(self, tag, attrs):
        if not self.blocked and tag.startswith('ac:adf-'):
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
            node.close = self.source_offset()
            node.end = self.source.index('>', node.close) + 1


def _normalize(source):
    parser = _AdfSpans(source)
    parser.feed(source)

    def contents(node):
        result, pos = [], node.inner
        for child in node.children:
            if not child.end:
                continue
            result.extend((source[pos:child.start], render(child)))
            pos = child.end
        result.append(source[pos:node.close])
        return ''.join(result)

    def child(node, tag):
        return next((c for c in node.children if c.tag == tag and c.end), None)

    def render(node):
        if node.tag == 'ac:adf-extension':
            primary = child(node, 'ac:adf-node')
            body = child(primary, 'ac:adf-content') if primary else None
            fallback = child(node, 'ac:adf-fallback')
            if primary and primary.attrs.get('type') == 'panel' and body:
                attributes = {
                    c.attrs.get('key'): unescape(re.sub('<[^>]+>', '', source[c.inner:c.close])).strip()
                    for c in primary.children if c.tag == 'ac:adf-attribute' and c.end
                }
                background = _BACKGROUNDS.get(attributes.get('panel-type'))
                # Custom panels may carry a validated hex background. No CSS is copied.
                if attributes.get('panel-type') == 'custom':
                    colour = attributes.get('panel-color', '')
                    if re.fullmatch(r'#[0-9a-fA-F]{6}', colour):
                        background = colour[1:].lower()
                if background:
                    icons = {'info': 'ℹ️', 'note': '📝', 'success': '✅',
                             'warning': '⚠️', 'error': '❌'}
                    # Transfer only icon fields. The panel helper validates emoji
                    # values before rendering; no arbitrary HTML or URL is used.
                    icon = icons.get(attributes.get('panel-type'), '')
                    icon_params = ('<ac:parameter ac:name="panelIconText">' + escape(icon)
                                   + '</ac:parameter>') if icon else ''
                    if attributes.get('panel-type') == 'custom':
                        for source_key, parameter in [('panel-icon-text', 'panelIconText'),
                                                      ('panel-icon-id', 'panelIconId'),
                                                      ('panel-icon', 'panelIcon')]:
                            value = attributes.get(source_key, '')
                            if value:
                                icon_params += ('<ac:parameter ac:name="' + parameter + '">'
                                                + escape(value) + '</ac:parameter>')
                    return ('<ac:structured-macro ac:name="panel">'
                            '<ac:parameter ac:name="bgColor">#' + background + '</ac:parameter>' + icon_params +
                            '<ac:rich-text-body>' + contents(body) + '</ac:rich-text-body>'
                            '</ac:structured-macro>')
            # Unsupported node types use a single fallback when present. If no
            # fallback exists, retain their content without leaking ADF attributes.
            if fallback:
                return contents(fallback)
            return contents(body) if body else ''
        if node.tag in {'ac:adf-attribute', 'ac:adf-fallback'}:
            return ''
        return contents(node)

    result, pos = [], 0
    for root in parser.roots:
        if not root.end:
            continue
        result.extend((source[pos:root.start], render(root)))
        pos = root.end
    result.append(source[pos:])
    return ''.join(result)


def render_adf_panels(storage: str) -> str:
    """Keep source code examples opaque while normalizing real ADF extensions."""
    if '<ac:adf-' not in storage.lower():
        return storage
    return _normalize(storage)
