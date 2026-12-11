"""Synthetic Storage task/expand/date regressions; no source account or DB."""
import unittest
from app.services.confluence_tasks_expand import prepare_tasks_expand


def task(body='Check <strong>signal</strong>.', state='incomplete', number='76', uid='internal-uuid'):
    return ('<ac:task><ac:task-id>' + number + '</ac:task-id><ac:task-uuid>' + uid + '</ac:task-uuid>'
            '<ac:task-status>' + state + '</ac:task-status><ac:task-body>' + body + '</ac:task-body></ac:task>')


def expand(title='Resources', body='<ul><li><code>signal:one</code></li></ul>'):
    return ('<ac:structured-macro ac:name="expand"><ac:parameter ac:name="title">' + title + '</ac:parameter>'
            '<ac:rich-text-body>' + body + '</ac:rich-text-body></ac:structured-macro>')


def prepare(source):
    slots = {}
    result = prepare_tasks_expand(source, slots)
    for key, value in slots.items():
        result = result.replace(key, value)
    return result


class TaskExpandTests(unittest.TestCase):
    def test_incomplete_task_hides_metadata_and_keeps_emphasis(self):
        result = prepare('<ac:task-list>' + task() + '</ac:task-list>')
        self.assertIn('<input type="checkbox" disabled />', result)
        self.assertIn('<strong>signal</strong>', result)
        self.assertNotIn('internal-uuid', result)
        self.assertNotIn('76', result)
        self.assertNotIn('incomplete', result)
        self.assertEqual(result.count('<li>'), 1)

    def test_complete_state_is_preserved(self):
        self.assertIn('disabled checked', prepare('<ac:task-list>' + task(state='complete') + '</ac:task-list>'))

    def test_multiple_tasks_keep_their_own_states_and_order(self):
        result = prepare('<ac:task-list>' + task('First.') + task('Second.', 'complete') + '</ac:task-list>')
        self.assertEqual(result.count('<li>'), 2)
        self.assertEqual(result.count('disabled checked'), 1)
        self.assertLess(result.index('First.'), result.index('Second.'))

    def test_unknown_status_keeps_body_without_guessing_checkbox(self):
        result = prepare(task('Instruction.', 'future-state'))
        self.assertIn('Instruction.', result)
        self.assertNotIn('<input', result)
        self.assertNotIn('future-state', result)

    def test_task_paragraph_does_not_get_nested_paragraph(self):
        result = prepare(task('<p>First line.</p><p>Second line.</p>'))
        self.assertNotIn('<p><p>', result)
        self.assertIn('First line.', result)
        self.assertIn('Second line.', result)

    def test_task_without_body_does_not_leak_ids(self):
        result = prepare('<ac:task><ac:task-id>123</ac:task-id><ac:task-status>incomplete</ac:task-status></ac:task>')
        self.assertEqual(result, '')

    def test_expand_keeps_title_body_and_closed_default(self):
        result = prepare(expand())
        self.assertIn('<details class="argus-confluence-expand"><summary>Resources</summary>', result)
        self.assertIn('<code>signal:one</code>', result)
        self.assertIn('</details>', result)
        self.assertNotIn(' open', result)
        self.assertNotIn('ac:parameter', result)

    def test_expand_title_is_text_and_not_active_html(self):
        result = prepare(expand('&lt;img src=x onerror=bad()&gt;'))
        self.assertNotIn('<img', result)
        self.assertIn('&lt;img', result)

    def test_expand_without_title_has_neutral_accessible_label(self):
        self.assertIn('<summary>Details</summary>', prepare(expand('')))

    def test_nested_expands_keep_independent_titles(self):
        result = prepare(expand('Outer', expand('Inner', '<p>Nested.</p>')))
        self.assertEqual(result.count('<details '), 2)
        self.assertEqual(result.count('Nested.'), 1)
        self.assertIn('<summary>Outer</summary>', result)
        self.assertIn('<summary>Inner</summary>', result)

    def test_tasks_inside_expand_are_normalized(self):
        result = prepare(expand(body='<ac:task-list>' + task() + '</ac:task-list>'))
        self.assertIn('<input', result)
        self.assertNotIn('internal-uuid', result)

    def test_unrelated_macros_images_links_are_retained(self):
        source = '<ac:structured-macro ac:name="info"><ac:rich-text-body><p>Keep.</p></ac:rich-text-body></ac:structured-macro><ac:image><ri:attachment ri:filename="Figure.png" /></ac:image>'
        self.assertEqual(prepare(source), source)

    def test_code_and_comments_are_opaque(self):
        for before, after in [('<pre>','</pre>'),('<code>','</code>'),('<ac:plain-text-body>','</ac:plain-text-body>'),('<!--','-->')]:
            source = before + expand(body=task()) + after
            self.assertEqual(prepare(source), source)

    def test_self_closing_date_preserves_exact_iso_value(self):
        self.assertEqual(prepare('<time datetime="2026-06-29" local-id="private-id" />'), '2026-06-29')

    def test_visible_date_label_is_retained(self):
        self.assertEqual(prepare('<time datetime="2026-06-29">Jun 29, 2026</time>'), 'Jun 29, 2026')

    def test_invalid_date_is_not_emitted(self):
        for value in ['2026-02-31', '&lt;img src=x&gt;', 'not-a-date']:
            self.assertEqual(prepare('<time datetime="' + value + '" />'), '')

    def test_task_dates_and_following_prose_remain_in_order(self):
        source = task('Before <time datetime="2026-06-29" /> after.') + '<p>Following.</p>'
        result = prepare(source)
        self.assertIn('Before 2026-06-29 after.', result)
        self.assertTrue(result.endswith('<p>Following.</p>'))

    def test_second_preparation_does_not_duplicate_wrappers(self):
        slots = {}
        once = prepare_tasks_expand(expand(body=task()), slots)
        self.assertEqual(prepare_tasks_expand(once, slots), once)

    def test_unknown_task_fields_are_not_used_as_status(self):
        source = task().replace('<ac:task-status>incomplete</ac:task-status>', '')
        result = prepare(source)
        self.assertNotIn('<input', result)
        self.assertNotIn('internal-uuid', result)


if __name__ == '__main__':
    unittest.main()
