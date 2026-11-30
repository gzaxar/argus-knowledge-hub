"""Run with ARGUS backend dependencies: full storage-to-Markdown pipeline."""
from app.services.confluence_import import storage_to_markdown


def panel(body, fallback=None):
    return ('<ac:adf-extension><ac:adf-node type="panel">'
            '<ac:adf-attribute key="panel-type">note</ac:adf-attribute>'
            '<ac:adf-attribute key="local-id">internal-panel-id</ac:adf-attribute>'
            '<ac:adf-content>' + body + '</ac:adf-content></ac:adf-node>'
            '<ac:adf-fallback><div>' + (body if fallback is None else fallback) +
            '</div></ac:adf-fallback></ac:adf-extension>')


def test_adf_note_keeps_purple_and_one_instruction_without_metadata():
    result = storage_to_markdown(panel('<p>Execute steps 1 &ndash; 5 for each system.</p>'))
    assert 'argus-confluence-panel-bg-eae6ff' in result
    assert result.count('Execute steps 1 – 5 for each system.') == 1
    assert 'internal-panel-id' not in result
    assert 'ARGUSPANEL' not in result and 'ac:adf-' not in result
    assert '**Note**' not in result


def test_following_legacy_panel_and_image_are_not_consumed():
    source = panel('<p>First.</p>') + (
        '<ac:structured-macro ac:name="panel"><ac:parameter ac:name="bgColor">#DEEBFF</ac:parameter>'
        '<ac:rich-text-body><p><ac:emoticon ac:emoji-shortname=":compass:"/> Rack example</p>'
        '</ac:rich-text-body></ac:structured-macro><ac:image><ri:attachment ri:filename="Figure.png"/></ac:image>')
    result = storage_to_markdown(source, {'Figure.png': '/v1/attachments/example-figure'})
    assert 'argus-confluence-panel-bg-eae6ff' in result
    assert 'argus-confluence-panel-bg-deebff' in result
    assert '🧭 Rack example' in result
    assert '![Figure.png](/v1/attachments/example-figure)' in result
    assert result.count('First.') == 1


def test_adf_panel_inside_rich_table_retains_wrapper_and_merged_cell():
    result = storage_to_markdown('<table><tr><td colspan="2">' + panel('<p>Instruction.</p>') + '</td></tr></table>')
    assert 'argus-confluence-rich-table' in result
    assert 'argus-confluence-panel-bg-eae6ff' in result
    assert 'colspan="2"' in result
    assert result.count('Instruction.') == 1
    assert 'ARGUSPANEL' not in result


def test_unknown_adf_node_keeps_fallback_without_duplicate_metadata():
    source = panel('<p>Primary.</p>', '<p>Fallback.</p>').replace('type="panel"', 'type="future-node"')
    result = storage_to_markdown(source)
    assert 'Fallback.' in result and 'Primary.' not in result
    assert 'internal-panel-id' not in result


def test_nested_adf_panels_preserve_each_body_once():
    result = storage_to_markdown(panel('<p>Outer.</p>' + panel('<p>Inner.</p>')))
    assert result.count('Outer.') == 1 and result.count('Inner.') == 1
    assert result.count('argus-confluence-panel-bg-eae6ff') == 2
    assert 'ARGUSPANEL' not in result
