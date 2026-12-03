"""Full converter checks in the normal backend pytest environment."""
from app.services.confluence_import import storage_to_markdown


def test_two_columns_keep_images_captions_and_markdown_content():
    source = '<ac:layout><ac:layout-section ac:type="two_equal"><ac:layout-cell>'
    source += '<ac:image ac:align="center" ac:width="496"><ri:attachment ri:filename="image.bmp"/>'
    source += '<ac:caption><p>VIRTUAL CATHODE</p></ac:caption></ac:image></ac:layout-cell>'
    source += '<ac:layout-cell><h2>Details</h2><p><strong>Important</strong> context.</p>'
    source += '<table><tr><th>Setting</th></tr><tr><td>Value</td></tr></table>'
    source += '</ac:layout-cell></ac:layout-section></ac:layout>'
    body = storage_to_markdown(source, {'image.bmp': '/v1/attachments/existing'})
    assert body.count('argus-confluence-layout-cell') == 2
    assert body.count('VIRTUAL CATHODE') == 1
    assert 'src="/v1/attachments/existing"' in body
    assert 'argus-rich-w-496px' in body
    assert '## Details' in body
    assert '**Important**' in body
    assert 'Value' in body
    assert 'ARGUSLAYOUT' not in body
    assert '<ac:' not in body


def test_layout_images_in_rich_table_restore_all_slots():
    source = '<table><tr><th>Photo</th></tr><tr><td><ac:image ac:width="320" ac:align="right">'
    source += '<ri:attachment ri:filename="image.bmp"/><ac:caption>CPU</ac:caption></ac:image></td></tr></table>'
    body = storage_to_markdown(source, {'image.bmp': '/v1/attachments/existing'})
    assert body.count('src="/v1/attachments/existing"') == 1
    assert body.count('CPU') == 1
    assert 'argus-rich-align-right' in body
    assert 'ARGUSLAYOUT' not in body
