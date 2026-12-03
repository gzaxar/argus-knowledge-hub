"""Offline regression guards for ADF alternatives; no source account or database."""
import unittest
from app.services.confluence_adf import render_adf_panels


def extension(body='<p>Follow steps 1–5.</p>', kind='note', fallback='<p>Follow steps 1–5.</p>', extra=''):
    return ('<ac:adf-extension><ac:adf-node type="panel">'
            '<ac:adf-attribute key="panel-type">' + kind + '</ac:adf-attribute>'
            '<ac:adf-attribute key="local-id">internal-panel-id</ac:adf-attribute>' + extra +
            '<ac:adf-content>' + body + '</ac:adf-content></ac:adf-node>'
            '<ac:adf-fallback>' + fallback + '</ac:adf-fallback></ac:adf-extension>')


class AdfTests(unittest.TestCase):
    def test_note_keeps_one_body_and_purple_without_metadata(self):
        result = render_adf_panels(extension())
        self.assertEqual(result.count('Follow steps 1–5.'), 1)
        self.assertIn('#eae6ff', result)
        self.assertNotIn('internal-panel-id', result)
        self.assertNotIn('ac:adf-', result)
        self.assertNotIn('ac:name="title"', result)

    def test_known_types_use_existing_safe_panel_colours(self):
        for kind, colour in [('info','deebff'), ('success','e3fcef'), ('warning','fffae6'), ('error','ffebe6')]:
            with self.subTest(kind=kind):
                self.assertIn('#' + colour, render_adf_panels(extension(kind=kind)))

    def test_unknown_type_uses_fallback_once(self):
        result = render_adf_panels(extension(kind='future', fallback='<p>Fallback only.</p>'))
        self.assertEqual(result, '<p>Fallback only.</p>')

    def test_missing_fallback_keeps_primary_content(self):
        source = extension(kind='future').replace('<ac:adf-fallback><p>Follow steps 1–5.</p></ac:adf-fallback>', '')
        self.assertEqual(render_adf_panels(source), '<p>Follow steps 1–5.</p>')

    def test_missing_primary_uses_fallback(self):
        self.assertEqual(render_adf_panels('<ac:adf-extension><ac:adf-fallback><p>Only.</p></ac:adf-fallback></ac:adf-extension>'), '<p>Only.</p>')

    def test_empty_content_is_not_replaced_by_duplicate_fallback(self):
        result = render_adf_panels(extension(body=''))
        self.assertNotIn('Follow steps', result)

    def test_nested_extensions_select_content_independently(self):
        result = render_adf_panels(extension(body=extension(body='<p>Inner.</p>'), fallback='<p>Outer fallback.</p>'))
        self.assertEqual(result.count('Inner.'), 1)
        self.assertNotIn('Outer fallback.', result)
        self.assertNotIn('internal-panel-id', result)
        self.assertEqual(result.count('<ac:structured-macro'), 2)

    def test_other_source_and_attachment_markup_is_unchanged(self):
        body = '<ol start="2"><li><strong>Step.</strong><ac:image><ri:attachment ri:filename="Figure.png"/></ac:image></li></ol>'
        result = render_adf_panels('BEFORE' + extension(body=body) + 'AFTER')
        self.assertIn(body, result)
        self.assertTrue(result.startswith('BEFORE') and result.endswith('AFTER'))

    def test_opaque_examples_remain_literal(self):
        for tag in ['pre', 'code', 'ac:plain-text-body']:
            source = '<' + tag + '>' + extension() + '</' + tag + '>'
            self.assertEqual(render_adf_panels(source), source)

    def test_code_inside_panel_does_not_split_extension(self):
        example = '<pre><code>' + extension(body='<p>Literal sample.</p>') + '</code></pre>'
        result = render_adf_panels(extension(body=example))
        self.assertIn(example, result)
        self.assertEqual(result.count('<ac:structured-macro'), 1)

    def test_custom_background_is_validated(self):
        good = '<ac:adf-attribute key="panel-color">#ABCDEF</ac:adf-attribute>'
        self.assertIn('#abcdef', render_adf_panels(extension(kind='custom', extra=good)))
        bad = '<ac:adf-attribute key="panel-color">url(https://example.invalid/image)</ac:adf-attribute>'
        result = render_adf_panels(extension(kind='custom', extra=bad, fallback='<p>Safe.</p>'))
        self.assertEqual(result, '<p>Safe.</p>')

    def test_siblings_and_entities_preserve_body(self):
        body = '<p>A &amp; B &ndash; C</p>'
        result = render_adf_panels(extension(body=body) + '\n' + extension(body='<p>Other.</p>'))
        self.assertIn(body, result)
        self.assertEqual(result.count('Other.'), 1)

    def test_comments_are_opaque(self):
        source = '<!--' + extension() + '-->'
        self.assertEqual(render_adf_panels(source), source)

    def test_normalization_is_idempotent(self):
        once = render_adf_panels(extension())
        self.assertEqual(render_adf_panels(once), once)
