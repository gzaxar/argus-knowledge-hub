"""Streaming retry must also work in model-only calls with no database session."""
import ast
import json
import re
import time
import types
import unittest
from unittest.mock import patch

from app.services.ask_scope import explicit_scope, scoped_arguments
from test_ask_workspace_scope import SERVICES, functions


class NoDatabaseAskTests(unittest.TestCase):
    def test_streaming_retry_without_database_uses_workspace_id(self):
        class Repeating(RuntimeError):
            pass
        tries, sent = [], []

        def stream(endpoint, messages, tools=None, fresh=False):
            tries.append(fresh)
            sent.append(messages[0]['content'])
            if not fresh:
                yield 'reasoning', 'repeating reasoning'
                raise Repeating('auto kept repeating')
            yield 'content', 'Three each.'
            yield 'message', {'role': 'assistant', 'content': 'Three each.'}

        env = dict(json=json, time=time, explicit_scope=explicit_scope, scoped_arguments=scoped_arguments,
                   SYSTEM='Test system', VOICE='', MAX_ROUNDS=8,
                   THINK_BLOCK=re.compile(r'<think>.*?</think>', re.S),
                   UNCLOSED_THINK=re.compile(r'<think>.*$', re.S),
                   _today=lambda: '', _history=lambda history: [], _tool_specs=lambda: [],
                   converse_stream=stream, LLMRepeating=Repeating, LLMError=RuntimeError,
                   log=types.SimpleNamespace(warning=lambda *a: None))
        # Execute the real production streaming filter and loop, with only the model and imports stubbed.
        tree = ast.parse((SERVICES / 'ask.py').read_text())
        klass = next(n for n in tree.body if isinstance(n, ast.ClassDef) and n.name == '_ThinkFilter')
        module = ast.Module(body=[klass], type_ignores=[])
        exec(compile(ast.fix_missing_locations(module), str(SERVICES / 'ask.py'), 'exec'), env)
        loop = functions('ask.py', {'ask_events', '_answer_of'}, env)['ask_events']
        actions = types.ModuleType('app.services.ask_actions')
        workspace = types.ModuleType('app.models.workspace')
        workspace.Workspace = object
        with patch.dict('sys.modules', {'app.services.ask_actions': actions, 'app.models.workspace': workspace}):
            out = list(loop(None, 'ws', None, 'q'))
        self.assertEqual(tries, [False, True])
        self.assertEqual([e['type'] for e in out if e['type'] != 'text'], ['thinking', 'text_reset', 'done'])
        self.assertEqual(out[-1]['answer'], 'Three each.')
        self.assertEqual(out[-1]['stopped'], 'answered')
        self.assertIn('"id": "ws", "name": "ws"', sent[0])


if __name__ == '__main__':
    unittest.main()
