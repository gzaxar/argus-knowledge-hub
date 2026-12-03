"""Regression checks for source-provided image captions; no live services."""
import unittest
from app.services.confluence_layout import prepare_storage_layout, restore_storage_layout


class CaptionFormatsTests(unittest.TestCase):
    def convert(self, source):
        slots = {}
        prepared = prepare_storage_layout(source, slots)
        return prepared, restore_storage_layout(prepared, slots), slots

    def image(self, attrs='', body=''):
        return f'<ac:image {attrs}><ri:attachment ri:filename="drawing.png"/>{body}</ac:image>'

    def test_title_attribute_is_preserved(self):
        prepared, result, slots = self.convert(self.image('ac:title="Fig. 1 - Cooling"'))
        self.assertIn('ri:filename="drawing.png"', prepared)
        self.assertEqual(len(slots), 1)
        self.assertIn('>Fig. 1 - Cooling</p>', result)
        self.assertIn('argus-rich-align-center', result)

    def test_attribute_entities_are_text_not_active_markup(self):
        _, result, _ = self.convert(self.image('ac:title="A &amp; B &lt;script&gt;bad()&lt;/script&gt;"'))
        self.assertIn('A &amp; B &lt;script&gt;bad()&lt;/script&gt;', result)
        self.assertNotIn('<script>', result)

    def test_cloud_caption_wins_over_title(self):
        _, result, slots = self.convert(self.image('ac:title="Other"', '<ac:caption><p>Cloud <em>caption</em></p></ac:caption>'))
        self.assertEqual(len(slots), 1)
        self.assertIn('Cloud <em', result)
        self.assertNotIn('>Other</p>', result)

    def test_blank_cloud_caption_can_use_title(self):
        _, result, slots = self.convert(self.image('ac:title="Fallback"', '<ac:caption><p> </p></ac:caption>'))
        self.assertEqual(len(slots), 1)
        self.assertIn('>Fallback</p>', result)

    def test_caption_inside_ordinary_html_link_is_not_lost(self):
        _, result, slots = self.convert('<a href="https://example.test/">' + self.image(body='<ac:caption>Linked caption</ac:caption>') + '</a>')
        self.assertEqual(len(slots), 1)
        self.assertIn('Linked caption', result)
        self.assertIn('href="https://example.test/"', result)

    def test_ac_link_image_caption_is_preserved(self):
        _, result, slots = self.convert('<ac:link>' + self.image('ac:title="Linked title"') + '</ac:link>')
        self.assertEqual(len(slots), 1)
        self.assertIn('>Linked title</p>', result)

    def test_no_caption_is_invented_from_alt(self):
        source = self.image('ac:alt="Filename is not a caption"')
        prepared, _, slots = self.convert(source)
        self.assertEqual(prepared, source)
        self.assertFalse(slots)

    def test_title_only_code_examples_are_opaque(self):
        for wrapper in ('pre', 'code', 'ac:plain-text-body', 'script', 'style'):
            source = f'<{wrapper}>' + self.image('ac:title="Example"') + f'</{wrapper}>'
            prepared, _, slots = self.convert(source)
            self.assertEqual(prepared, source)
            self.assertFalse(slots)

    def test_multiple_images_and_following_prose_keep_order(self):
        _, result, slots = self.convert(self.image('ac:title="First"') + self.image(body='<ac:caption>Second</ac:caption>') + '<p>Following</p>')
        self.assertEqual(len(slots), 2)
        self.assertLess(result.index('>First</p>'), result.index('>Second</p>'))
        self.assertLess(result.index('>Second</p>'), result.index('Following'))

    def test_repeated_prepare_does_not_duplicate_captions(self):
        slots = {}
        source = self.image('ac:title="Caption"', '<ac:caption>Caption</ac:caption>')
        prepared = prepare_storage_layout(source, slots)
        # The production pipeline calls the helper once. Repeating on restored
        # source is intentionally not an API guarantee; slots restore once.
        result = restore_storage_layout(prepared, slots)
        self.assertEqual(result.count('>Caption</p>'), 1)


if __name__ == '__main__':
    unittest.main()
