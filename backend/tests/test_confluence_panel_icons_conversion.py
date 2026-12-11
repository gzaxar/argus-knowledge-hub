"""Run in backend CI with the real storage-to-Markdown converter."""
from app.services.confluence_import import storage_to_markdown


def test_custom_panel_icon_text_survives_conversion():
    source = ('<ac:structured-macro ac:name="panel">'
              '<ac:parameter ac:name="panelIconText">🧭</ac:parameter>'
              '<ac:parameter ac:name="bgColor">#DEEBFF</ac:parameter>'
              '<ac:rich-text-body><p><strong>Location</strong></p></ac:rich-text-body>'
              '</ac:structured-macro>')
    result = storage_to_markdown(source)
    assert '🧭' in result and '**Location**' in result
    assert 'argus-confluence-panel-bg-deebff' in result
    assert result.count('🧭') == 1 and 'ARGUSPANEL' not in result


def test_adf_note_icon_and_fallback_are_not_duplicated():
    source = ('<ac:adf-extension><ac:adf-node type="panel">'
              '<ac:adf-attribute key="panel-type">note</ac:adf-attribute>'
              '<ac:adf-content><p>Instruction.</p></ac:adf-content></ac:adf-node>'
              '<ac:adf-fallback><p>Instruction.</p></ac:adf-fallback></ac:adf-extension>')
    result = storage_to_markdown(source)
    assert result.count('Instruction.') == 1 and result.count('📝') == 1
    assert 'argus-confluence-panel-bg-eae6ff' in result
    assert 'ARGUSPANEL' not in result and 'ac:adf-' not in result
    assert '**Note**' not in result


def test_panel_icon_inside_merged_table_cell():
    source = ('<table><tr><td colspan="2"><ac:structured-macro ac:name="panel">'
              '<ac:parameter ac:name="panelIconId">1f9ed</ac:parameter>'
              '<ac:rich-text-body><p>Location.</p></ac:rich-text-body>'
              '</ac:structured-macro></td></tr></table>')
    result = storage_to_markdown(source)
    assert '🧭' in result and 'Location.' in result
    assert 'colspan="2"' in result and 'ARGUSPANEL' not in result
