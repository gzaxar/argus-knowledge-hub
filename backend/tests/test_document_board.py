"""The documents board (docs/documents.md): the list says where each document stands in its review — its newest
revision's state, beside the published one."""
import uuid

from tests.test_document_control import client, published, ws  # noqa: F401  (ws is a fixture)


def listed(headers, uid):
    return next(d for d in client.get("/v1/documents", headers=headers).json() if d["uid"] == uid)


def test_the_list_gives_each_document_its_newest_revision(ws):
    _ws, headers = ws
    draft = client.post("/v1/documents", headers=headers, json={"uid": str(uuid.uuid4()), "title": "Draft"}).json()
    row = listed(headers, draft["uid"])
    assert row["latest_revision"]["state"] == "draft" and row["latest_revision"]["revision_number"] == 1
    assert row["current_revision_uid"] is None

    rev = row["latest_revision"]["uid"]
    assert client.post(f"/v1/documents/{draft['uid']}/revisions/{rev}/submit", headers=headers).status_code == 200
    assert listed(headers, draft["uid"])["latest_revision"]["state"] == "in_review"

    # Published, then a second revision started: the board shows the new draft; the published one stays current.
    uid = published(headers)
    first = listed(headers, uid)
    assert first["latest_revision"]["state"] == "published" and first["latest_revision"]["published_at"]
    second = client.post(f"/v1/documents/{uid}/revisions", headers=headers, json={"body_markdown": "v2"})
    assert second.status_code == 201, second.text
    row = listed(headers, uid)
    assert row["latest_revision"]["state"] == "draft" and row["latest_revision"]["revision_number"] == 2
    assert row["current_revision_uid"] == first["current_revision_uid"]
    # The single document is unchanged: the list alone fills it.
    assert client.get(f"/v1/documents/{uid}", headers=headers).json()["latest_revision"] is None


def test_the_list_finds_documents_by_their_text(ws):
    _ws, headers = ws
    uid = published(headers, title="Pump maintenance")          # its text: "Steps"
    draft = client.post("/v1/documents", headers=headers, json={"uid": str(uuid.uuid4()), "title": "Notes",
                                                                 "body_markdown": "Check the turbo pump bearings"}).json()
    found = lambda q: {d["uid"] for d in client.get("/v1/documents", headers=headers, params={"q": q}).json()}
    assert uid in found("maintenance") and uid in found("steps") and uid not in found("bearings")
    assert draft["uid"] in found("TURBO bearings") and draft["uid"] not in found("turbo valve")


def test_the_list_gives_when_the_published_revision_is_due_for_review(ws):
    _ws, headers = ws
    uid = published(headers)
    rev = listed(headers, uid)["current_revision_uid"]
    from app.db import SessionLocal
    from app.models.document import DocumentRevision
    from datetime import date
    with SessionLocal() as db:
        db.get(DocumentRevision, rev).next_review_due = date(2020, 1, 1)
        db.commit()
    assert listed(headers, uid)["next_review_due"] == "2020-01-01"
