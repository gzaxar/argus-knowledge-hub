"""Synthetic offline regressions for source panel icons; no source account needed."""
import re
import unittest
from app.services.confluence_adf import render_adf_panels
from app.services.confluence_visuals import panel_placeholder, render_panel_wrappers


def panel(params='', body='<p><strong>Location</strong></p>'):
    return '<ac:structured-macro ac:name="panel">' + params + '<ac:rich-text-body>' + body + '</ac:rich-text-body></ac:structured-macro>'


def param(name, value):
    return '<ac:parameter ac:name="' + name + '">' + value + '</ac:parameter>'


def adf(kind='note', body='<p>Instruction.</p>', extra=''):
    return ('<ac:adf-extension><ac:adf-node type="panel">'
            '<ac:adf-attribute key="panel-type">' + kind + '</ac:adf-attribute>' + extra +
            '<ac:adf-content>' + body + '</ac:adf-content></ac:adf-node>'
            '<ac:adf-fallback><p>Duplicate fallback.</p></ac:adf-fallback></ac:adf-extension>')


def rendered(source):
    source = render_adf_panels(source)
    body = re.search(r'<ac:rich-text-body>(.*?)</ac:rich-text-body>', source, re.S).group(1)
    slots = {}
    result = panel_placeholder('panel', body, source, slots)
    return render_panel_wrappers(result, slots)


class PanelIconTests(unittest.TestCase):
    def test_explicit_emoji_preserves_body_emphasis_and_colour(self):
        result = rendered(panel(param('panelIconText', '🧭') + param('bgColor', '#DEEBFF')))
        self.assertIn('🧭 <strong>Location</strong>', result)
        self.assertIn('argus-confluence-panel-bg-deebff', result)
        self.assertEqual(result.count('🧭'), 1)

    def test_icon_id_fallback(self):
        self.assertIn('🧭', rendered(panel(param('panelIconId', '1f9ed'))))

    def test_shortname_fallback(self):
        self.assertIn('🧭', rendered(panel(param('panelIcon', ':compass:'))))

    def test_precedence_text_over_id_and_name(self):
        result = rendered(panel(param('panelIconText', '📘') + param('panelIconId', '1f9ed') + param('panelIcon', ':warning:')))
        self.assertIn('📘', result)
        self.assertNotIn('🧭', result)
        self.assertNotIn('⚠️', result)

    def test_note_adf_keeps_single_body_no_synthetic_title(self):
        result = rendered(adf())
        self.assertIn('📝 Instruction.', result)
        self.assertIn('argus-confluence-panel-bg-eae6ff', result)
        self.assertEqual(result.count('Instruction.'), 1)
        self.assertNotIn('Duplicate fallback', result)
        self.assertNotIn('Note', result)
        self.assertNotIn('ARGUSPANEL', result)

    def test_all_standard_adf_icons(self):
        for kind, icon in [('info','ℹ️'), ('note','📝'), ('success','✅'), ('warning','⚠️'), ('error','❌')]:
            with self.subTest(kind=kind):
                self.assertIn(icon, rendered(adf(kind)))

    def test_no_icon_is_invented_for_plain_panel(self):
        result = rendered(panel())
        self.assertIn('<strong>Location</strong>', result)
        self.assertNotIn('📝', result)
        self.assertNotIn('🧭', result)

    def test_hidden_icon_stays_hidden(self):
        self.assertNotIn('🧭', rendered(panel(param('icon','false') + param('panelIconText','🧭'))))

    def test_icon_with_title_is_shown_once(self):
        result = rendered(panel(param('title','Source title') + param('panelIconText','🧭')))
        self.assertIn('🧭 Source title', result)
        self.assertEqual(result.count('🧭'), 1)

    def test_lists_are_not_rewritten_into_paragraphs(self):
        result = rendered(panel(param('panelIconText','🧭'), '<ul><li>Keep list.</li></ul>'))
        self.assertIn('<p>🧭</p><ul><li>Keep list.</li></ul>', result)

    def test_nested_metadata_does_not_supply_outer_icon(self):
        inner = panel(param('panelIconText','🧭'))
        source = panel('', '<p>Outer.</p>' + inner)
        slots = {}
        result = panel_placeholder('panel', '<p>Outer.</p>', source, slots)
        self.assertNotIn('🧭', result)

    def test_malicious_or_invalid_text_is_not_emitted(self):
        for value in ['https://example.invalid/icon.svg', '&lt;img src=x onerror=alert(1)&gt;', '🧭 secret', '🧭\u202e', 'x'*100]:
            with self.subTest(value=value):
                result = rendered(panel(param('panelIconText',value)))
                self.assertNotIn('onerror', result)
                self.assertNotIn('secret', result)
                self.assertNotIn('example.invalid', result)
                self.assertNotIn('\u202e', result)
                self.assertNotIn('🧭', result)

    def test_invalid_unicode_ids_are_ignored(self):
        for identifier in ['110000', 'd800', '0061', 'invalid', '1f9ed-0061']:
            self.assertNotIn('🧭', rendered(panel(param('panelIconId',identifier))))

    def test_custom_adf_with_valid_background_and_emoji(self):
        extra = ('<ac:adf-attribute key="panel-color">#ABCDEF</ac:adf-attribute>'
                 '<ac:adf-attribute key="panel-icon">🧭</ac:adf-attribute>')
        result = rendered(adf('custom', extra=extra))
        self.assertIn('🧭', result)
        self.assertIn('argus-confluence-panel-bg-abcdef', result)

    def test_unknown_adf_panel_uses_fallback_without_guessed_icon(self):
        result = render_adf_panels(adf('future'))
        self.assertEqual(result, '<p>Duplicate fallback.</p>')

    def test_normalization_remains_idempotent(self):
        once = render_adf_panels(adf())
        self.assertEqual(render_adf_panels(once), once)

    def test_opaque_code_is_unchanged(self):
        for tag in ['code','pre','ac:plain-text-body']:
            source = '<' + tag + '>' + adf() + '</' + tag + '>'
            self.assertEqual(render_adf_panels(source), source)

    def test_plain_legacy_info_still_has_one_icon(self):
        slots = {}
        result = panel_placeholder('info', '<p>Instruction.</p>', '', slots)
        self.assertEqual(result.count('ℹ️'), 1)


if __name__ == '__main__':
    unittest.main()
