"""Full converter checks; run with the pinned backend markdownify version."""
from app.services.confluence_import import storage_to_markdown


def test_native_image_caption_and_attachment_route_survive_together():
    result = storage_to_markdown('<ac:image><ri:attachment ri:filename="network.png"/>'
        '<ac:caption><p>Fig. 1 - <em>Network</em>.</p></ac:caption></ac:image><p>After.</p>',
        {'network.png': '/v1/attachments/network-image'})
    assert '![network.png](/v1/attachments/network-image)' in result
    assert result.count('Fig. 1') == 1
    assert 'argus-rich-align-center' in result
    assert 'ARGUSLAYOUT' not in result
    assert result.index('Fig. 1') < result.index('After.')


def test_caption_inside_rich_cell_is_not_nested_in_another_paragraph():
    result = storage_to_markdown('<table><tr><th>Figure</th></tr><tr><td><ac:image>'
        '<ri:attachment ri:filename="network.png"/><ac:caption>Fig. 1</ac:caption></ac:image></td></tr></table>',
        {'network.png': '/v1/attachments/network-image'})
    assert 'src="/v1/attachments/network-image"' in result
    assert result.count('Fig. 1') == 1
    assert 'ARGUSLAYOUT' not in result
    assert '<p class="argus-confluence-rich-node"><p' not in result


def test_table_headers_and_nested_vlan_header_keep_grey():
    result = storage_to_markdown('<table><tr><th>Network</th><th>Use</th></tr><tr><td>VLAN</td>'
        '<td><table><tr><th>Globals | vlan camera</th></tr><tr><td>cam-171</td></tr></table></td></tr></table>')
    assert result.count('<table ') == 2
    assert result.count('argus-rich-bg-f0f0f0') == 3
    assert 'cam-171' in result


def test_inline_resource_link_and_description_remain_one_paragraph():
    result = storage_to_markdown('<p><ac:link><ri:attachment ri:filename="Manual.pdf"/></ac:link>'
        ' Controller User Manual</p>', {'Manual.pdf': '/v1/attachments/manual'})
    assert '[Manual.pdf](/v1/attachments/manual) Controller User Manual' in result


def test_smart_link_title_is_used_without_fetching_remote_pages():
    result = storage_to_markdown('<p><a href="https://example.test/db" title="Network address map" '
        'data-card-appearance="inline">https://example.test/db</a> Database description.</p>')
    assert '[Network address map](https://example.test/db) Database description.' in result


def test_independent_resource_paragraphs_are_not_automatically_joined():
    result = storage_to_markdown('<p><a href="https://example.test">Link</a></p><p>Independent text.</p>')
    assert '[Link](https://example.test)\n\nIndependent text.' in result
