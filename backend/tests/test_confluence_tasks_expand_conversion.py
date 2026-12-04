"""Full converter regressions, executed in backend CI."""
from app.services.confluence_import import storage_to_markdown


def task(body, complete=False):
    return ('<ac:task-list><ac:task><ac:task-id>76</ac:task-id><ac:task-uuid>hidden-uuid</ac:task-uuid>'
            '<ac:task-status>' + ('complete' if complete else 'incomplete') + '</ac:task-status>'
            '<ac:task-body>' + body + '</ac:task-body></ac:task></ac:task-list>')


def test_tasks_have_static_checkboxes_without_metadata():
    result = storage_to_markdown(task('Check <strong>signal</strong> on <time datetime="2026-06-29" />.'))
    assert '<input type="checkbox" disabled />' in result
    assert '**signal**' in result and '2026-06-29' in result
    assert 'hidden-uuid' not in result and 'incomplete' not in result
    assert 'ARGUSCONTROL' not in result and 'ac:task' not in result


def test_completed_task_inside_rich_table_keeps_state():
    result = storage_to_markdown('<table><tr><td colspan="2">' + task('<strong>Instruction.</strong>', True) + '</td></tr></table>')
    assert '<input type="checkbox" disabled checked />' in result
    assert 'colspan="2"' in result and 'Instruction.' in result
    assert 'hidden-uuid' not in result and 'ARGUSCONTROL' not in result


def test_expand_preserves_markdown_body_title_and_nested_macro():
    source = ('<ac:structured-macro ac:name="expand"><ac:parameter ac:name="title">Resources &amp; settings</ac:parameter>'
              '<ac:rich-text-body><ul><li><code>signal:one</code></li></ul>'
              '<ac:structured-macro ac:name="info"><ac:rich-text-body><p>Read once.</p></ac:rich-text-body></ac:structured-macro>'
              '</ac:rich-text-body></ac:structured-macro><p>Following.</p>')
    result = storage_to_markdown(source)
    assert '<summary>Resources &amp; settings</summary>' in result
    assert '`signal:one`' in result and result.count('Read once.') == 1
    assert '<details ' in result and '</details>' in result
    assert result.index('</details>') < result.index('Following.')
    assert 'ARGUSCONTROL' not in result


def test_nested_expands_in_rich_table_remain_balanced():
    def expand(title, body):
        return ('<ac:structured-macro ac:name="expand"><ac:parameter ac:name="title">' + title +
                '</ac:parameter><ac:rich-text-body>' + body + '</ac:rich-text-body></ac:structured-macro>')
    result = storage_to_markdown('<table><tr><td colspan="2">' + expand('Outer', expand('Inner', '<p>Instruction.</p>')) + '</td></tr></table>')
    assert result.count('<details ') == 2 and result.count('</details>') == 2
    assert result.count('Instruction.') == 1 and 'ARGUSCONTROL' not in result
