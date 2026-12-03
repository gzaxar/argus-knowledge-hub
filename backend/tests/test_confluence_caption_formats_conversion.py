"""Full converter regressions, executed by the normal backend pytest suite."""
from app.services.confluence_import import storage_to_markdown


def test_data_center_title_and_attachment_url_survive_full_conversion():
    body = storage_to_markdown('<ac:image ac:title="Fig. 1 - Cooling &amp; ventilation">'
        '<ri:attachment ri:filename="drawing.png"/></ac:image><p>Following.</p>',
        {'drawing.png': '/v1/attachments/existing-image'})
    assert '![drawing.png](/v1/attachments/existing-image)' in body
    assert body.count('Fig. 1 - Cooling &amp; ventilation') == 1
    assert body.index('Fig. 1') < body.index('Following.')
    assert 'argus-rich-align-center' in body
    assert 'ARGUSLAYOUT' not in body


def test_cloud_caption_inside_link_survives_full_conversion():
    body = storage_to_markdown('<a href="https://example.test/diagram"><ac:image>'
        '<ri:attachment ri:filename="drawing.png"/><ac:caption><p>CPU unit front panel</p>'
        '</ac:caption></ac:image></a>', {'drawing.png': '/v1/attachments/existing-image'})
    assert '/v1/attachments/existing-image' in body
    assert body.count('CPU unit front panel') == 1
    assert 'ARGUSLAYOUT' not in body


def test_title_caption_in_rich_table_survives_full_conversion():
    body = storage_to_markdown('<table><tr><th>Figure</th></tr><tr><td>'
        '<ac:image ac:title="Cooling diagram"><ri:attachment ri:filename="drawing.png"/>'
        '</ac:image></td></tr></table>', {'drawing.png': '/v1/attachments/existing-image'})
    assert 'src="/v1/attachments/existing-image"' in body
    assert body.count('Cooling diagram') == 1
    assert 'ARGUSLAYOUT' not in body
