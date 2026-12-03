"""Pure layout regressions using the two/three-column Laser Activity structure."""
import unittest
from app.services.confluence_layout import prepare_storage_layout, restore_storage_layout
from app.services.confluence_page_layout import prepare_page_layout


class PageLayoutTests(unittest.TestCase):
    def convert(self, source, files=None):
        slots = {}
        prepared = prepare_storage_layout(source, slots)
        prepared = prepare_page_layout(prepared, files or {'image.bmp': '/v1/attachments/existing'}, slots)
        return prepared, restore_storage_layout(prepared, slots)

    def image(self, attrs='ac:width="496" ac:align="center"', caption='VIRTUAL CATHODE'):
        return '<ac:image ' + attrs + '><ri:attachment ri:filename="image.bmp"/>' + (
            '<ac:caption><p>' + caption + '</p></ac:caption>' if caption else '') + '</ac:image>'

    def section(self, kind, contents):
        return '<ac:layout><ac:layout-section ac:type="' + kind + '">' + ''.join(
            '<ac:layout-cell>' + content + '</ac:layout-cell>' for content in contents) + '</ac:layout-section></ac:layout>'

    def test_two_columns_keep_each_image_caption_and_prose_in_its_cell(self):
        _, html = self.convert(self.section('two_equal', [self.image(), '<p>Following context</p>']))
        self.assertIn('argus-confluence-layout-two_equal', html)
        self.assertEqual(html.count('class="argus-confluence-layout-cell"'), 2)
        self.assertIn('argus-rich-w-496px argus-rich-align-center', html)
        self.assertIn('src="/v1/attachments/existing"', html)
        self.assertEqual(html.count('VIRTUAL CATHODE'), 1)
        self.assertLess(html.index('VIRTUAL CATHODE'), html.index('Following context'))
        self.assertNotIn('<ac:caption', html)

    def test_three_columns_keep_order(self):
        _, html = self.convert(self.section('three_equal', [self.image(caption='NF1'), self.image(caption='FF1'), self.image(caption='NF2')]))
        self.assertEqual(html.count('class="argus-confluence-layout-cell"'), 3)
        self.assertIn('argus-confluence-layout-three_equal', html)
        self.assertLess(html.index('>NF1</p>'), html.index('>FF1</p>'))
        self.assertLess(html.index('>FF1</p>'), html.index('>NF2</p>'))

    def test_image_without_resource_keeps_existing_fallback_path(self):
        prepared, _ = self.convert(self.image(), {})
        # An explicit missing mapping is passed separately (convert defaults files).
        slots = {}
        source = self.image(caption='')
        self.assertEqual(prepare_page_layout(source, {}, slots), source)
        self.assertFalse(slots)

    def test_external_image_url_is_preserved(self):
        _, html = self.convert('<ac:image ac:align="right" ac:width="320"><ri:url ri:value="https://example.test/x.png"/></ac:image>')
        self.assertIn('argus-rich-w-320px argus-rich-align-right', html)
        self.assertIn('src="https://example.test/x.png"', html)

    def test_invalid_width_and_alignment_do_not_become_css(self):
        for width in ('0', '4097', '999999', '50%', '-1', 'calc(100%)', '1;position:fixed'):
            _, html = self.convert(self.image('ac:width="' + width + '" ac:align="center"', caption=''))
            self.assertNotIn('argus-rich-w-', html)
            self.assertNotIn('style=', html)
        source = self.image('ac:align="center;position:fixed"', caption='')
        prepared, _ = self.convert(source)
        self.assertEqual(prepared, source)

    def test_unknown_and_malformed_layout_is_not_assigned_guessed_columns(self):
        for kind, cells in [('unknown', ['<p>A</p>']), ('two_equal', ['<p>A</p>'])]:
            _, html = self.convert(self.section(kind, cells))
            self.assertNotIn('class="argus-confluence-layout ', html)
            self.assertIn('<p>A</p>', html)

    def test_single_column_does_not_get_a_grid(self):
        _, html = self.convert(self.section('fixed-width', ['<h2>Section</h2>' + self.image()]))
        self.assertNotIn('class="argus-confluence-layout ', html)
        self.assertIn('<h2>Section</h2>', html)
        self.assertIn('argus-confluence-image', html)

    def test_code_and_plain_text_bodies_are_opaque(self):
        sample = self.section('two_equal', [self.image(caption=''), '<p>Example</p>'])
        for wrapper in ('pre', 'code', 'ac:plain-text-body', 'script', 'style'):
            source = '<' + wrapper + '>' + sample + '</' + wrapper + '>'
            slots = {}
            self.assertEqual(prepare_page_layout(source, {'image.bmp': '/v1/attachments/existing'}, slots), source)
            self.assertFalse(slots)

    def test_url_and_alt_text_are_sanitized(self):
        slots = {}
        source = '<ac:image ac:width="300" ac:alt="&quot; onerror=&quot;bad"><ri:url ri:value="javascript:bad()"/></ac:image>'
        self.assertEqual(prepare_page_layout(source, {}, slots), source)
        self.assertFalse(slots)
        _, html = self.convert(self.image('ac:width="300" ac:alt="&lt;script&gt;bad()&lt;/script&gt;"', caption=''))
        self.assertIn('&lt;script&gt;', html)
        self.assertNotIn('<script>', html)

    def test_existing_table_in_a_cell_keeps_its_source_markup(self):
        source = '<table><tr><th>Setting</th></tr><tr><td>Value</td></tr></table>'
        _, html = self.convert(self.section('two_equal', [self.image(), source]))
        self.assertIn(source, html)

    def test_nested_sections_remain_in_the_parent_cell(self):
        inner = self.section('three_equal', ['<p>A</p>', '<p>B</p>', '<p>C</p>'])
        _, html = self.convert(self.section('two_equal', [inner, '<p>Right</p>']))
        self.assertEqual(html.count('class="argus-confluence-layout-cell"'), 5)
        self.assertLess(html.index('>C</p>'), html.index('>Right</p>'))

    def test_sidebar_layout_types_are_explicitly_supported(self):
        for kind, count in [('two_left_sidebar', 2), ('two_right_sidebar', 2), ('three_with_sidebars', 3)]:
            _, html = self.convert(self.section(kind, ['<p>Text</p>'] * count))
            self.assertIn('argus-confluence-layout-' + kind, html)


if __name__ == '__main__':
    unittest.main()
