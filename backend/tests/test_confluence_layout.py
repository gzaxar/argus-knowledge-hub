"""Offline source-fidelity and sanitization checks."""
import unittest

from app.services.confluence_layout import prepare_storage_layout, restore_storage_layout
from app.services.confluence_tables import protect_complex_tables, restore_complex_tables


class LayoutTests(unittest.TestCase):
    def caption(self, source):
        slots = {}
        prepared = prepare_storage_layout(source, slots)
        return prepared, restore_storage_layout(prepared, slots), slots

    def test_attachment_caption_keeps_text_emphasis_and_centering(self):
        prepared, result, slots = self.caption('<ac:image ac:align="center"><ri:attachment ri:filename="network.png"/>'
            '<ac:caption><p>Fig. 1 - Servers <em>node00x</em> &amp; DHCP.</p></ac:caption></ac:image>')
        self.assertIn('ri:filename="network.png"', prepared)
        self.assertNotIn('ac:caption', prepared)
        self.assertIn('argus-rich-align-center', result)
        self.assertEqual(result.count('Fig. 1'), 1)
        self.assertIn('>node00x</em>', result)
        self.assertEqual(len(slots), 1)

    def test_caption_removes_active_markup_and_unsafe_links(self):
        _, result, _ = self.caption('<ac:image><ri:attachment ri:filename="x.png"/><ac:caption>'
            '<script>danger()</script><a href="javascript:bad()" onclick="bad()">Caption</a>'
            '<img src="data:text/html,bad" onerror="bad()"/></ac:caption></ac:image>')
        for value in ('danger()', 'javascript:', 'onclick', 'onerror', 'data:text'):
            self.assertNotIn(value, result)
        self.assertIn('Caption', result)

    def test_external_image_caption_and_following_prose_stay_in_order(self):
        _, result, _ = self.caption('<ac:image><ri:url ri:value="https://example.test/x.png"/>'
            '<ac:caption>Caption</ac:caption></ac:image><p>Following.</p>')
        self.assertLess(result.index('Caption'), result.index('Following.'))
        self.assertIn('ri:url', result)

    def test_multiple_captions_have_independent_slots(self):
        _, result, slots = self.caption(''.join('<ac:image><ri:attachment ri:filename="x.png"/>'
            '<ac:caption>Fig. ' + str(i) + '</ac:caption></ac:image>' for i in range(3)))
        self.assertEqual(len(slots), 3)
        for i in range(3):
            self.assertEqual(result.count('Fig. ' + str(i)), 1)

    def test_code_and_plain_text_bodies_are_opaque(self):
        sample = '<ac:image><ri:attachment ri:filename="x.png"/><ac:caption>Example</ac:caption></ac:image>'
        for wrapper in ('pre', 'code', 'ac:plain-text-body'):
            source = '<' + wrapper + '>' + sample + '</' + wrapper + '>'
            prepared, _, slots = self.caption(source)
            self.assertEqual(prepared, source)
            self.assertFalse(slots)

    def test_empty_or_malformed_image_is_not_rewritten(self):
        for source in ('<ac:image><ri:attachment ri:filename="x.png"/></ac:image>',
                       '<ac:image><ac:caption>Unclosed.</ac:caption>',
                       '<ac:image><ac:caption> </ac:caption></ac:image>'):
            prepared, _, slots = self.caption(source)
            self.assertEqual(prepared, source)
            self.assertFalse(slots)

    def test_inline_card_uses_only_explicit_title(self):
        source = '<p><a href="https://example.test/db" data-card-appearance="inline" title="Network address map">https://example.test/db</a> Database description.</p>'
        prepared, _, _ = self.caption(source)
        self.assertIn('>Network address map</a> Database description.', prepared)
        self.assertIn('href="https://example.test/db"', prepared)

    def test_inline_card_keeps_existing_label_and_does_not_guess_missing_title(self):
        for source in ('<a href="https://example.test" data-card-appearance="inline" title="Other">Chosen label</a>',
                       '<a href="https://example.test" data-card-appearance="inline">https://example.test</a>'):
            self.assertEqual(self.caption(source)[0], source)

    def test_rich_header_defaults_and_row_background_do_not_override_cell_colours(self):
        source = '<table><tr style="background-color:#ddeeff"><th>A</th><th bgcolor="#ffffff">B</th></tr>'
        source += '<tr style="background:#abcdef"><td>C</td><td style="background-color:#123456">D</td></tr></table>'
        protected, slots = protect_complex_tables(source)
        result = restore_complex_tables(protected, slots)
        self.assertIn('argus-rich-bg-ddeeff', result)
        self.assertIn('argus-rich-bg-ffffff', result)
        self.assertIn('argus-rich-bg-abcdef', result)
        self.assertIn('argus-rich-bg-123456', result)
        self.assertNotIn('argus-rich-bg-f0f0f0', result)
        self.assertNotIn('style=', result)

    def test_transparent_header_is_not_given_default_grey(self):
        _, slots = protect_complex_tables('<table><tr><th style="background-color:transparent">Heading</th></tr></table>')
        self.assertNotIn('argus-rich-bg-f0f0f0', ''.join(slots.values()))

    def test_nested_table_does_not_inherit_outer_row_colour(self):
        _, slots = protect_complex_tables('<table><tr bgcolor="#abcdef"><td><table><tr><th>Inner</th></tr>'
            '<tr><td>Value</td></tr></table></td></tr></table>')
        result = ''.join(slots.values())
        self.assertEqual(result.count('argus-rich-bg-abcdef'), 2)
        self.assertEqual(result.count('argus-rich-bg-f0f0f0'), 1)


if __name__ == '__main__':
    unittest.main()
