"""Scope preferences and search filters without an LLM or database server.

The AST loader runs the real search functions with a small query/session adapter; it checks filtering,
counts and pagination, not PostgreSQL or pgvector integration. Database regressions are in the sibling
module test_ask_workspace_scope_db.py.
"""
import ast
import json
import re
import time
from collections import Counter
from pathlib import Path
import types
import unittest
from unittest.mock import patch

from app.services.ask_scope import explicit_scope, scoped_arguments, validate_scope

SERVICES = Path(__file__).resolve().parents[1] / 'app/services'


def functions(filename, names, env):
    tree = ast.parse((SERVICES / filename).read_text())
    nodes = [n for n in tree.body if isinstance(n, (ast.FunctionDef, ast.AsyncFunctionDef)) and n.name in names]
    module = ast.Module(body=[ast.ImportFrom(module='__future__', names=[ast.alias(name='annotations')], level=0), *nodes], type_ignores=[])
    ast.fix_missing_locations(module)
    exec(compile(module, str(SERVICES / filename), 'exec'), env)
    return env


class Field:
    def __init__(self, name): self.name = name
    def __eq__(self, value): return lambda row: getattr(row, self.name) == value
    def is_(self, value): return self == value
    def in_(self, values): return lambda row: getattr(row, self.name) in values


class Asset:
    workspace_id = Field('workspace_id')
    deleted_at = Field('deleted_at')
    type = Field('type')


class Query:
    def __init__(self): self.filters = []
    def where(self, *filters): self.filters.extend(filters); return self


class Session:
    def __init__(self, rows): self.rows = rows
    def scalars(self, statement):
        return [r for r in self.rows if all(f(r) for f in statement.filters)]


def asset(uid, owner, shared=False, status='Active', restricted=False):
    return types.SimpleNamespace(uid=uid, key=uid, name='MOXA ' + uid, type='Serial Converter',
        workspace_id=owner, is_global=shared, deleted_at=None, record_status=status,
        restricted=restricted, attributes={})


def search_env():
    catalogue = [dict(name='Serial Converter', path=['Asset', 'Serial Converter'], records=5,
                      records_with_subtypes=5, description='Serial networking', abstract=False)]
    env = dict(Asset=Asset, select=lambda model: Query(), Counter=Counter,
        validate_scope=validate_scope, DEFAULT_LIMIT=20, MAX_LIMIT=100,
        visible_assets_clause=lambda w: lambda a: (a.workspace_id == w or a.is_global) and not a.restricted,
        live_assets_clause=lambda: lambda a: a.record_status not in ('Retired', 'Merged'),
        _types=lambda *args: catalogue,
        _named=lambda *args: set(), _with_subtypes=lambda types, names: names,
        _singular=lambda word: word, _search_words=lambda word: [], _mentioning=lambda *args: [],
        redacted_attributes=lambda db, a: a.attributes, _first_sentence=lambda x: x)
    return functions('mcp_tools.py', {'_asset_summary', '_owned_type_counts', 'search_objects', 'list_types'}, env)


class ScopePreferenceTests(unittest.TestCase):
    def test_explicit_project_in_english_and_italian_and_punctuation(self):
        for question in ('I want the MOXA of ELI-NP project', 'Le MOXA del progetto ELI-NP',
                         'MOXA in ELI NP', 'Le MOXA di eli', 'Only the current workspace',
                         'Solo nel workspace corrente', 'MOXA senza oggetti condivisi',
                         'MOXA of this project', 'MOXA di questo progetto'):
            with self.subTest(question=question):
                self.assertEqual(explicit_scope(question, 'eli', 'ELI-NP'), 'workspace')

    def test_not_hardcoded_to_eli(self):
        self.assertEqual(explicit_scope('Cameras in Valmora', 'vm', 'Valmora'), 'workspace')
        self.assertIsNone(explicit_scope('Cameras in ELI-NP', 'vm', 'Valmora'))

    def test_visible_search_requires_no_ownership_or_explicit_broadening(self):
        self.assertIsNone(explicit_scope('Find MOXA', 'eli', 'ELI-NP'))
        for question in ('Compare ELI-NP and BTF MOXA', 'Confronta ELI-NP e SPARC',
                         'MOXA of ELI-NP including shared records', 'MOXA in all workspaces',
                         'Difference between ELI-NP and BTF MOXA', 'Differenze tra ELI-NP e BTF'):
            self.assertEqual(explicit_scope(question, 'eli', 'ELI-NP'), 'visible')

    def test_attachments_do_not_choose_scope(self):
        self.assertIsNone(explicit_scope('Find MOXA\n<file name="x">ELI-NP</file>', 'eli', 'ELI-NP'))
        self.assertIsNone(explicit_scope('Find MOXA\nThe person attached these files: ELI-NP', 'eli', 'ELI-NP'))

    def test_substrings_and_negation_do_not_choose_workspace(self):
        self.assertIsNone(explicit_scope('Find reliability equipment', 'eli', 'ELI-NP'))
        self.assertIsNone(explicit_scope('MOXA not ELI-NP', 'eli', 'ELI-NP'))

    def test_model_cannot_widen_explicit_scope_and_arguments_are_not_mutated(self):
        for name in ('search_objects', 'list_types', 'search_knowledge'):
            original = {'query': 'MOXA', 'scope': 'visible'}
            self.assertEqual(scoped_arguments(name, original, 'workspace')['scope'], 'workspace')
            self.assertEqual(original['scope'], 'visible')
        self.assertEqual(scoped_arguments('get_object', {'uid_or_key': 'model'}, 'workspace'),
                         {'uid_or_key': 'model'})

    def test_wide_or_unset_request_keeps_tool_choice(self):
        for scope in (None, 'visible'):
            self.assertEqual(scoped_arguments('search_objects', {'scope': 'workspace'}, scope),
                             {'scope': 'workspace'})

    def test_bad_scope_is_rejected(self):
        with self.assertRaises(ValueError): validate_scope('other-workspace')


class SearchScopeTests(unittest.TestCase):
    def setUp(self):
        self.env = search_env()
        self.db = Session([asset('local-1', 'eli'), asset('local-shared', 'eli', True),
            asset('btf-shared', 'btf', True), asset('sparc-shared', 'sparc', True),
            asset('btf-private', 'btf'), asset('restricted', 'eli', restricted=True),
            asset('retired', 'eli', status='Retired')])

    def test_ownership_filter_totals_counts_and_origin(self):
        out = self.env['search_objects'](self.db, 'eli', query='MOXA', scope='workspace')
        self.assertEqual(out['total'], 2)
        self.assertEqual(out['by_type'], {'Serial Converter': 2})
        self.assertEqual({r['key'] for r in out['objects']}, {'local-1', 'local-shared'})
        self.assertTrue(all(r['workspace_id'] == 'eli' for r in out['objects']))
        self.assertTrue(next(r for r in out['objects'] if r['key']=='local-shared')['is_global'])

    def test_default_preserves_visible_shared_and_excludes_private_or_restricted(self):
        out = self.env['search_objects'](self.db, 'eli', query='MOXA')
        self.assertEqual(out['total'], 4)
        self.assertEqual([x['workspace_id'] for x in out['objects'][:2]], ['eli', 'eli'])

    def test_filter_precedes_pagination(self):
        out = self.env['search_objects'](self.db, 'eli', scope='workspace', offset=1, limit=1)
        self.assertEqual(out['total'], 2)
        self.assertEqual(len(out['objects']), 1)
        self.assertEqual(out['objects'][0]['workspace_id'], 'eli')

    def test_no_local_match_does_not_fall_back_to_shared(self):
        out = self.env['search_objects'](Session([asset('btf', 'btf', True)]), 'eli', scope='workspace')
        self.assertEqual(out['total'], 0)
        self.assertEqual(out['objects'], [])

    def test_type_counts_are_also_scoped(self):
        out = self.env['list_types'](self.db, 'eli', scope='workspace')
        self.assertEqual(out['types'][0]['records'], 2)


class AskLoopScopeTests(unittest.TestCase):
    def run_question(self, question):
        env = search_env()
        class DB(Session):
            def get(self, model, uid): return types.SimpleNamespace(name='ELI-NP')
        db = DB([asset('local', 'eli'), asset('shared', 'btf', True)])
        replies = [dict(role='assistant', content='', tool_calls=[dict(id='call', type='function',
            function=dict(name='search_objects', arguments=json.dumps(dict(query='MOXA', scope='visible'))))]),
            dict(role='assistant', content='Done.')]
        env.update(json=json, time=time, explicit_scope=explicit_scope, scoped_arguments=scoped_arguments,
            SYSTEM='Test system', VOICE='', MAX_ROUNDS=8, MAX_TOOL_CHARS=12000,
            THINK_BLOCK=re.compile(r'<think>.*?</think>', re.S), UNCLOSED_THINK=re.compile(r'<think>.*$', re.S),
            _today=lambda: '', _history=lambda history: [], _tool_specs=lambda: [],
            converse=lambda *args, **kwargs: replies.pop(0))
        env['BY_NAME'] = {'search_objects': dict(handler=env['search_objects'],
            inputSchema=dict(properties=dict(query={}, scope={}))) }
        loop = functions('ask.py', {'ask_events', '_run_tool', '_arguments_of', '_answer_of', '_summary'}, env)['ask_events']
        actions = types.ModuleType('app.services.ask_actions')
        workspace = types.ModuleType('app.models.workspace'); workspace.Workspace = object
        with patch.dict('sys.modules', {'app.services.ask_actions': actions, 'app.models.workspace': workspace}):
            events = list(loop(db, 'eli', None, question, stream=False))
        return events[-1]

    def test_real_ask_loop_traces_and_executes_forced_scope(self):
        done = self.run_question('I want the MOXA of ELI-NP project')
        self.assertEqual(done['steps'][0]['arguments']['scope'], 'workspace')
        data = json.loads(done['steps'][0]['result'])
        self.assertEqual(data['total'], 1)
        self.assertEqual(data['objects'][0]['key'], 'local')

    def test_real_ask_loop_keeps_explicit_shared_search(self):
        done = self.run_question('MOXA of ELI-NP including shared records')
        self.assertEqual(done['steps'][0]['arguments']['scope'], 'visible')
        self.assertEqual(json.loads(done['steps'][0]['result'])['total'], 2)


class KnowledgeScopeTests(unittest.TestCase):
    def test_text_and_vector_queries_filter_before_ranking(self):
        calls = []
        class Result:
            def mappings(self): return []
        class DB:
            def execute(self, sql, params): calls.append(str(sql)); return Result()
        class Endpoint:
            embedding_model = 'model'
            rerank_model = None
        env = dict(store_ready=lambda db: True, KINDS=('asset_comment',), text=lambda sql: sql,
                   embed=lambda *args: [[0.1]], QUERY_INSTRUCTION='', _vector=lambda v: str(v),
                   LLMError=RuntimeError)
        search = functions('knowledge_index.py', {'search'}, env)['search']
        search(DB(), 'eli', Endpoint(), 'MOXA', workspace_only=True)
        self.assertEqual(len(calls), 2)
        self.assertTrue(all('WHERE workspace_id = :w AND' in q and 'OR shared' not in q for q in calls))
        calls.clear()
        search(DB(), 'eli', Endpoint(), 'MOXA')
        self.assertTrue(all('(workspace_id = :w OR shared)' in q for q in calls))

    def test_moved_shared_asset_is_rechecked_against_live_owner(self):
        # A stale chunk still indexed under ELI must not reintroduce a now-foreign shared asset.
        class DB:
            def get(self, model, uid): return asset('moved', 'btf', True)
        visibility = types.ModuleType('app.services.visibility')
        visibility.asset_visible_in = lambda *a: True
        visibility.can_see = lambda *a: True
        env = dict(Asset=Asset)
        visible = functions('knowledge_index.py', {'_visible'}, env)['_visible']
        row = dict(source_kind='asset_comment', parent_kind='asset', parent_uid='moved')
        with patch.dict('sys.modules', {'app.services.visibility': visibility}):
            self.assertIsNone(visible(DB(), 'eli', row, False, workspace_only=True))
            self.assertEqual(visible(DB(), 'eli', row, False)['key'], 'moved')


if __name__ == '__main__':
    unittest.main()
