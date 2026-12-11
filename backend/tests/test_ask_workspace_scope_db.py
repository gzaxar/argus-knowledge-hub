"""PostgreSQL regressions: run with the project's isolated test-database configuration."""
import json
import secrets

import pytest
from app.db import Base, SessionLocal, engine
from app.models.asset import Asset
from app.models.schema import Schema
from app.models.workspace import Workspace
from app.services.ask import ask
from app.services.llm import Endpoint
from app.services.mcp_tools import list_types, search_objects


@pytest.fixture()
def scope_inventory():
    Base.metadata.create_all(engine)
    suffix = secrets.token_hex(5)
    own, other = 'eli-scope-' + suffix, 'other-scope-' + suffix
    with SessionLocal() as db:
        db.add_all([Workspace(id=own, name='ELI-NP'), Workspace(id=other, name='BTF')])
        db.flush()
        schema = Schema(uid='scope-schema-' + suffix, workspace_id=own,
                        name='Scope Serial Converter ' + suffix, applies_to='objects')
        db.add(schema)
        db.flush()
        keys = {}
        for label, owner, shared in [('local', own, False), ('local-shared', own, True),
                                     ('foreign-shared', other, True), ('foreign-private', other, False)]:
            key = 'SCOPE-' + suffix + '-' + label
            keys[label] = key
            db.add(Asset(uid=key, key=key, name='MOXA ' + suffix, workspace_id=owner,
                         schema_uid=schema.uid, type=schema.name, is_global=shared))
        db.commit()
    return own, suffix, keys


def test_owned_filter_counts_before_pagination_and_keeps_owned_global(scope_inventory):
    own, suffix, keys = scope_inventory
    with SessionLocal() as db:
        local = search_objects(db, own, query=suffix, scope='workspace', limit=1, offset=1)
        assert local['total'] == 2
        assert sum(local['by_type'].values()) == 2
        assert len(local['objects']) == 1
        assert local['objects'][0]['workspace_id'] == own
        all_local = search_objects(db, own, query=suffix, scope='workspace')['objects']
        assert {a['key'] for a in all_local} == {keys['local'], keys['local-shared']}
        visible = search_objects(db, own, query=suffix)
        assert visible['total'] == 3
        assert keys['foreign-private'] not in {a['key'] for a in visible['objects']}


def test_ask_for_project_forces_local_even_if_model_asks_for_visible(scope_inventory, monkeypatch):
    own, suffix, keys = scope_inventory
    replies = [dict(role='assistant', content='', tool_calls=[dict(id='c1', type='function',
        function=dict(name='search_objects', arguments=json.dumps(dict(query=suffix, scope='visible'))))]),
        dict(role='assistant', content='Done.')]
    monkeypatch.setattr('app.services.ask.converse', lambda *args, **kwargs: replies.pop(0))
    with SessionLocal() as db:
        result = ask(db, own, Endpoint('https://example.invalid/v1', 'fake'),
                     'I want the MOXA of ELI-NP project')
    step = result['steps'][0]
    assert step['arguments']['scope'] == 'workspace'
    data = json.loads(step['result'])
    assert data['total'] == 2
    assert {a['key'] for a in data['objects']} == {keys['local'], keys['local-shared']}


def test_type_inventory_uses_owned_counts(scope_inventory):
    own, suffix, keys = scope_inventory
    with SessionLocal() as db:
        out = list_types(db, own, query='Scope Serial Converter ' + suffix, scope='workspace')
    assert out['types']
    assert all(t['records'] == 2 for t in out['types'])
