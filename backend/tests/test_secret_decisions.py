"""A secret found in a record's text (docs/portability.md): each finding is decided — redacted in the archive, or
let through as it is — and an undecided one still stops the export."""
from app.portability import secret_scan

JWT = "eyJhbGciOiJIUzI1NiJ9xx.eyJzdWIiOiIxMjM0NTY3ODkwIn0.SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJV_adQssw5c"


def rows():
    return [("r1", {"body_markdown": f"Login with {JWT} then go on", "title": "Howto"}),
            ("r2", {"settings": {"api_key": "Zq8rT2vLx9Wm4Kp7Hs3Nd6Fj"}}),
            ("r3", {"body_markdown": "nothing here"})]


def test_an_undecided_secret_is_reported_and_left_as_it_is():
    gen, undecided, redacted, kept = secret_scan.screen_rows("document_revisions", rows(), {})
    out = dict(gen)
    assert [f["where"] for f in undecided] == ["document_revisions[r1].body_markdown",
                                               "document_revisions[r2].settings.api_key"]
    assert out["r1"]["body_markdown"].count(JWT) == 1 and redacted == [] and kept == []


def test_a_redacted_secret_leaves_as_redacted_and_a_kept_one_as_it_is():
    decisions = {"secret:document_revisions[r1].body_markdown": "redact",
                 "secret:document_revisions[r2].settings.api_key": "keep"}
    gen, undecided, redacted, kept = secret_scan.screen_rows("document_revisions", rows(), decisions)
    out = dict(gen)
    assert undecided == []
    assert out["r1"]["body_markdown"] == "Login with [redacted] then go on" and out["r1"]["title"] == "Howto"
    assert out["r2"]["settings"]["api_key"] == "Zq8rT2vLx9Wm4Kp7Hs3Nd6Fj"
    assert [f["where"] for f in redacted] == ["document_revisions[r1].body_markdown"]
    assert [f["where"] for f in kept] == ["document_revisions[r2].settings.api_key"]


def test_one_decision_for_every_secret_found_in_records():
    gen, undecided, _, _ = secret_scan.screen_rows("document_revisions", rows(), {"found_secrets": "redact"})
    out = dict(gen)
    assert undecided == [] and out["r2"]["settings"]["api_key"] == "[redacted]"
    assert JWT not in out["r1"]["body_markdown"]
