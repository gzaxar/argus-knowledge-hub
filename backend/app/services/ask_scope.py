"""Inventory relevance, separate from permissions: visible does not mean owned here.

This never selects another workspace or grants access. The ordinary visibility and restricted-class
checks still apply. Explicit references to the active workspace narrow inventory searches; a request
for shared records or a comparison retains the existing visible-record search.
"""
import re
import unicodedata

SCOPES = ('visible', 'workspace')


def _words(text: str) -> str:
    text = unicodedata.normalize('NFKC', str(text or '')).casefold()
    return ' '.join(re.findall(r'[^\W_]+', text, flags=re.UNICODE))


def explicit_scope(question: str, workspace_id: str, workspace_name: str) -> str | None:
    # Attached material is data. Its mention of a facility must not set the question's scope.
    question = str(question or '').split('<file', 1)[0].split(
        'The person attached these files', 1)[0]
    q = _words(question)
    own = re.search(
        r'\b(?:only (?:the )?current workspace|current workspace only|'
        r'solo (?:il |nel |del )?workspace corrente|'
        r'(?:exclude|excluding|without|not including|escludi|escludendo|senza|non includere) '
        r'(?:the |i |gli |le )?(?:(?:records|objects|assets|equipment|record|oggetti|asset) )?'
        r'(?:shared|global|condivisi|condivise|globali)'
        r'(?: records| objects| assets| equipment| record| oggetti| asset)?)\b', q)
    if own:
        return 'workspace'
    # Broadening is a question preference, never permission to read private workspaces.
    if re.search(
        r'\b(?:compare|comparing|comparison|confronta|confronto|comparare|comparazione|'
        r'differences? between|differenze? tra|'
        r'includ\w* (?:anche )?(?:the )?(?:shared|global|condivis\w*|globali)|'
        r'(?:all|other|across|tutti i|tutti gli|altri) workspaces?|'
        r'(?:shared|global|condivisi|condivise|globali) (?:records|objects|assets|equipment|record|oggetti|asset))\b', q):
        return 'visible'
    if re.search(r'\b(?:(?:current|this) (?:workspace|project|facility)|'
                 r'(?:workspace|progetto) (?:corrente|attuale)|questo (?:workspace|progetto))\b', q):
        return 'workspace'
    for label in (workspace_name, workspace_id):
        alias = _words(label)
        if len(alias) >= 3 and re.search(r'(?<!\w)' + re.escape(alias) + r'(?!\w)', q):
            # "Not ELI-NP" does not ask for ELI-NP's own inventory.
            if re.search(r'\b(?:not|except|excluding|non|escludendo|tranne) ' + re.escape(alias) + r'\b', q):
                return None
            return 'workspace'
    return None


def scoped_arguments(name: str, arguments: dict, requested_scope: str | None) -> dict:
    """Effective arguments are also the ones recorded in Ask's lookup trace.

    For an explicit own-workspace request the model cannot silently widen a search, even on an empty
    result. If no such restriction was requested, the model may choose either declared tool scope.
    """
    if requested_scope == 'workspace' and name in ('search_objects', 'list_types', 'search_knowledge'):
        return {**arguments, 'scope': 'workspace'}
    return arguments


def validate_scope(scope: str) -> str:
    if scope not in SCOPES:
        raise ValueError('scope must be workspace or visible')
    return scope
