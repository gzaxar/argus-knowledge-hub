"""Following a Git repository: its chain of increments, imported here as it is published.

The other half of a periodic export (schedules.py). An administrator sets a follow on an import from Git that was
finalized here; each run then lists the repository's increments of that chain (tags `export/increment/<scope>/…`)
and takes every one after the last export applied here from the same origin through the usual steps - fetch into
quarantine, verification, dry run, approval, load in staging, reconciliation, finalization - one after the other,
in the order of their checkpoint numbers. The importer's own chain check (an increment must name, as its base, the
last export applied here) still decides; the follow only chooses which tag comes next.

Setting the follow is the standing approval of its imports, given by an administrator - uninspected files
(pictures, files with no text to scan) included, as far as the instance's policy lets an import carry them.
Nothing else is relaxed:

- a dry run that blocks (a row changed here since the origin wrote it, a reference neither side has) stops the
  run: the import waits on the Portability page for a person, and the next run carries on with it once it can go
  on (its dry run passes again, or a person discarded it);
- a failure (a signature that does not verify, a reconciliation that does not pass) stops the run and is recorded
  on the follow; three in a row switch it off;
- merge and restore imports, and archives carrying restricted classes, are not followed: they need a second person
  or a key each time.

Runs are started by `python -m app.portability scheduled` (the CronJob, every 15 minutes), with the periodic
exports, or by "Run now". A run claims its follow in the database first, so two runners never run it at once.
"""
from __future__ import annotations

import re
import uuid
from datetime import datetime, timedelta, timezone
from typing import Optional

from sqlalchemy import func, or_, select, update
from sqlalchemy.engine import Engine
from sqlalchemy.orm import Session

from app.models.portability import PortabilityChainLink, PortabilityEvent, PortabilityFollow, PortabilityImport
from app.portability import gitrepo, service
from app.portability.service import ServiceError

MODES = ("clone", "selective")
MIN_MINUTES, MAX_MINUTES = 15, 31 * 24 * 60
MAX_FAILURES = 3
MAX_PER_RUN = 20                         # catching up a long chain takes a few runs, not one that never ends
STALE_RUN = timedelta(hours=6)
# Decisions that belong to one archive, not to the chain: each import works them out again.
PER_ARCHIVE = ("document_codes", "catalogue_conflicts")
OVER = ("finalized", "discarded", "invalid")
BUSY = ("fetching", "verifying", "importing", "rebuilding", "reconciling")
CHECKPOINT = re.compile(r"@cp(\d+)-")


def now() -> datetime:
    return datetime.now(timezone.utc)


def _event(db: Session, f: PortabilityFollow, kind: str, actor: str, detail: Optional[dict] = None) -> None:
    db.add(PortabilityEvent(subject_kind="follow", subject_id=f.id, kind=kind, actor=actor, detail=detail))
    db.flush()


def actor_of(f: PortabilityFollow) -> str:
    return f"follow {f.id} (set by {f.created_by})"


def approver_of(f: PortabilityFollow) -> str:
    return f"{f.created_by} (standing approval, follow {f.id})"


def view(f: PortabilityFollow) -> dict:
    iso = lambda v: v.isoformat() if v else None  # noqa: E731
    return {"id": f.id, "source_import_id": f.source_import_id, "repository": f.repository,
            "tag_prefix": f.tag_prefix, "origin": f.origin, "mode": f.mode, "every_minutes": f.every_minutes,
            "enabled": f.enabled, "next_run_at": iso(f.next_run_at), "running": f.running_since is not None,
            "last_run_at": iso(f.last_run_at), "last_outcome": f.last_outcome, "last_message": f.last_message,
            "last_import_id": f.last_import_id, "last_applied_tag": f.last_applied_tag, "failures": f.failures,
            "runs": f.runs, "imported": f.imported, "created_by": f.created_by, "updated_by": f.updated_by,
            "created_at": iso(f.created_at)}


def tag_prefix(tag: str) -> str:
    """Where the increments of the chain a tag belongs to are published: an increment's own folder; for a
    complete export, the folder its increments get (gitrepo.tag_name)."""
    parts = tag.split("/")
    if len(parts) < 3 or parts[0] != "export":
        raise ServiceError(f"{tag!r} is not an export tag", "invalid", 422)
    if parts[1] == "increment":
        return "/".join(parts[:3]) + "/"
    if parts[1] == "full":
        return "export/increment/full/"
    if parts[1] == "workspace":
        return f"export/increment/{parts[2]}/"
    raise ServiceError(f"{tag!r} is not an export tag", "invalid", 422)


def _check_interval(minutes) -> int:
    try:
        minutes = int(minutes)
    except (TypeError, ValueError):
        raise ServiceError("the interval must be a number of minutes", "invalid", 422)
    if not MIN_MINUTES <= minutes <= MAX_MINUTES:
        raise ServiceError("the interval must be between 15 minutes and 31 days", "invalid", 422)
    return minutes


def create(db: Session, imp: PortabilityImport, actor: str, *, every_minutes: int, admin: bool,
           cfg: Optional[service.Config] = None) -> PortabilityFollow:
    """Follow the chain `imp` belongs to: a finalized import from a registered Git repository."""
    cfg = cfg or service.config()
    if not admin:
        raise ServiceError("following a repository needs an instance administrator", "forbidden", 403)
    if imp.state != "finalized":
        raise ServiceError("only a finalized import can be followed: its export is where the chain starts here",
                           "invalid", 409)
    repo = (imp.source or {}).get("repository")
    tag = ((imp.verification or {}).get("git") or {}).get("tag")
    if not repo or not tag:
        raise ServiceError("only an import from a Git repository's export tag can be followed", "invalid", 409)
    if repo not in cfg.repositories:
        raise ServiceError(f"the repository {repo!r} is no longer registered", "invalid", 409)
    if imp.mode not in MODES:
        raise ServiceError(f"a {imp.mode} import is not followed: it needs a second person each time; follow a "
                           "clone or a selective import", "mode_not_followable", 409)
    if (imp.manifest.get("classifications") or {}).get("included"):
        raise ServiceError("an archive carrying restricted classes is not imported automatically", "restricted", 409)
    origin = imp.manifest["argus"]["instance_id"]
    prefix = tag_prefix(tag)
    if db.scalar(select(PortabilityFollow.id).where(PortabilityFollow.repository == repo,
                                                    PortabilityFollow.origin == origin,
                                                    PortabilityFollow.tag_prefix == prefix)):
        raise ServiceError("this chain is followed already: change that follow", "exists", 409)
    minutes = _check_interval(every_minutes)
    f = PortabilityFollow(
        id=f"fol-{uuid.uuid4().hex[:10]}", source_import_id=imp.id, repository=repo, tag_prefix=prefix,
        origin=origin, mode=imp.mode, decisions={k: v for k, v in (imp.decisions or {}).items() if k not in PER_ARCHIVE},
        every_minutes=minutes, enabled=True, next_run_at=now(), last_import_id=imp.id, last_applied_tag=tag,
        created_by=actor)
    db.add(f)
    db.flush()
    _event(db, f, "follow_set", actor, {"import": imp.id, "repository": repo, "tag_prefix": prefix,
                                        "every_minutes": minutes, "standing_approval": "uninspected files included"})
    service.audit(db, imp, "followed", actor, {"follow": f.id, "every_minutes": minutes})
    return f


def change(db: Session, f: PortabilityFollow, actor: str, *, enabled: Optional[bool] = None,
           every_minutes: Optional[int] = None) -> PortabilityFollow:
    changes = {}
    if every_minutes is not None and every_minutes != f.every_minutes:
        f.every_minutes = changes["every_minutes"] = _check_interval(every_minutes)
        f.next_run_at = now() + timedelta(minutes=f.every_minutes)
    if enabled is not None and enabled != f.enabled:
        f.enabled = changes["enabled"] = enabled
        if enabled:
            f.failures = 0
            f.next_run_at = now()
    if changes:
        f.updated_by = actor
        _event(db, f, "follow_changed", actor, changes)
    return f


def remove(db: Session, f: PortabilityFollow, actor: str) -> None:
    _event(db, f, "follow_removed", actor, {"repository": f.repository, "tag_prefix": f.tag_prefix})
    db.delete(f)
    db.flush()


# --------------------------------------------------------------------------- running

def last_applied(db: Session, origin: str) -> int:
    """The checkpoint number of the last export applied here from this origin (0: none)."""
    return int(db.scalar(select(func.coalesce(func.max(PortabilityChainLink.watermark_label), 0))
                         .where(PortabilityChainLink.origin == origin)) or 0)


def remote_tags(f: PortabilityFollow, cfg: service.Config) -> list[tuple[int, str]]:
    """The chain's increments in the repository, by checkpoint number."""
    url = cfg.repositories.get(f.repository)
    if not url:
        raise ServiceError(f"the repository {f.repository!r} is no longer registered", "invalid", 409)
    cfg.root.mkdir(parents=True, exist_ok=True)
    r = gitrepo.git(["ls-remote", "--tags", url, f"refs/tags/{f.tag_prefix}*"], cwd=cfg.root,
                    env=cfg.git_env(f.repository))
    out = {}
    for line in r.stdout.splitlines():
        ref = line.split("\t", 1)[-1].strip()
        if not ref.startswith("refs/tags/") or ref.endswith("^{}"):
            continue
        tag = ref[len("refs/tags/"):]
        m = CHECKPOINT.search(tag)
        if m and tag.startswith(f.tag_prefix):
            out[tag] = int(m.group(1))
    return sorted((n, t) for t, n in out.items())


def claim(db: Session, follow_id: str, *, force: bool = False) -> bool:
    t = now()
    q = update(PortabilityFollow).where(
        PortabilityFollow.id == follow_id,
        or_(PortabilityFollow.running_since.is_(None), PortabilityFollow.running_since < t - STALE_RUN))
    if not force:
        q = q.where(PortabilityFollow.enabled.is_(True), PortabilityFollow.next_run_at <= t)
    taken = db.execute(q.values(running_since=t)).rowcount == 1
    db.commit()
    return taken


def _finish(db: Session, f: PortabilityFollow, outcome: str, message: str, import_id: Optional[str] = None,
            applied: Optional[list] = None) -> dict:
    db.rollback()
    f = db.get(PortabilityFollow, f.id)
    t = now()
    f.last_run_at, f.last_outcome, f.last_message = t, outcome, message[:2000]
    f.runs = (f.runs or 0) + 1
    if import_id:
        f.last_import_id = import_id
    if applied:
        f.imported = (f.imported or 0) + len(applied)
        f.last_applied_tag = applied[-1]
    f.failures = (f.failures or 0) + 1 if outcome == "failed" else 0
    if f.failures >= MAX_FAILURES:
        f.enabled = False
        f.last_message = f"{f.last_message} — switched off after {MAX_FAILURES} failures in a row"
    f.next_run_at = t + timedelta(minutes=f.every_minutes)
    f.running_since = None
    _event(db, f, "follow_run", actor_of(f), {"outcome": outcome, "message": message[:500], "import": import_id,
                                               "applied": applied or []})
    db.commit()
    return {"follow": f.id, "outcome": outcome, "message": message, "import": import_id, "applied": applied or []}


def why_not_ready(report: dict) -> str:
    """What stops a dry run, in a line: its first few reasons."""
    reasons = [f"chain: {b.get('reason')}" if b.get("family") == "chain" else f"{b.get('family')} {b.get('key')}: "
               f"{b.get('reason')}" for b in report.get("blocking") or []]
    reasons += [f"{c.get('family')} {c.get('key')}: {c.get('reason')}" for c in report.get("catalogue_conflicts") or []]
    if report.get("unresolved_references_outcome") == "block" and report.get("unresolved_reference_count"):
        reasons.append(f"{report['unresolved_reference_count']} reference(s) neither here nor in the archive")
    if not reasons:
        return "its dry run is not ready"
    more = len(reasons) - 3
    return "its dry run found what stops it - " + "; ".join(reasons[:3]) + (f" (and {more} more)" if more > 0 else "")


def _advance(engine: Engine, db: Session, f: PortabilityFollow, imp: PortabilityImport, actor: str,
             cfg: service.Config) -> Optional[str]:
    """Take one import of the follow's as far as it goes. None when it is finalized, else why it stopped (it
    waits for a person); a failure raises."""
    if imp.state == "created":
        service.fetch_git(db, imp, actor, cfg)
        db.commit()
    if imp.state == "quarantined":
        service.verify_import(db, imp, actor, cfg)
        db.commit()
    if imp.state == "awaiting_mapping":
        return f"{imp.id} needs its workspaces mapped"
    if imp.state in ("dry_run_ready", "awaiting_approval"):
        imp = service.dry_run(db, imp, actor, cfg)
        db.commit()
        if not (imp.dry_run or {}).get("ready"):
            return f"{imp.id}: {why_not_ready(imp.dry_run or {})}"
        service.approve_import(db, imp, approver_of(f), acknowledge_uninspected=True, cfg=cfg)
        db.commit()
    if imp.state in ("approved", "importing"):
        imp = service.execute(db, imp, actor, cfg)
        db.commit()
    if imp.state == "ready_to_finalize":
        service.finalize(db, imp, actor, cfg)
        db.commit()
        return None
    if imp.state == "finalized":
        return None
    if imp.state == "failed":
        raise ServiceError(f"{imp.id}: its reconciliation did not pass" if (imp.reconciliation or {}).get("passed")
                           is False else f"{imp.id} failed", "import_failed", 409)
    return f"{imp.id} is {imp.state.replace('_', ' ')}"


def run(engine: Engine, db: Session, f: PortabilityFollow, cfg: Optional[service.Config] = None) -> dict:
    """One run of a claimed follow: every increment after the last one applied here, in order, until one needs a
    person. Always releases the claim and says what happened."""
    cfg = cfg or service.config()
    actor = actor_of(f)
    applied: list[str] = []
    imp = db.get(PortabilityImport, f.last_import_id) if f.last_import_id else None
    try:
        # An import of the follow's that stopped last time: carried on first.
        if imp is not None and imp.state not in OVER:
            if imp.state in BUSY:
                return _finish(db, f, "waiting", f"{imp.id} is still {imp.state}", imp.id)
            if imp.state == "failed":
                return _finish(db, f, "waiting", f"{imp.id} failed: resume or discard it on the Portability page "
                                                 "before the next run", imp.id)
            stopped = _advance(engine, db, f, imp, actor, cfg)
            if stopped:
                return _finish(db, f, "waiting", stopped, imp.id)
            applied.append((imp.source or {}).get("ref"))
        while len(applied) < MAX_PER_RUN:
            done = last_applied(db, f.origin)
            nxt = next(((n, t) for n, t in remote_tags(f, cfg) if n > done), None)
            if nxt is None:
                break
            imp = service.create_import(db, actor, mode=f.mode, source={"repository": f.repository, "ref": nxt[1]},
                                        decisions=dict(f.decisions or {}), cfg=cfg)
            db.commit()
            stopped = _advance(engine, db, f, imp, actor, cfg)
            if stopped:
                return _finish(db, f, "waiting", stopped, imp.id, applied)
            applied.append(nxt[1])
    except Exception as e:  # noqa: BLE001 — every failure is recorded on the follow
        return _finish(db, f, "failed", str(e) or e.__class__.__name__, imp.id if imp is not None else None, applied)
    if applied:
        more = len(applied) >= MAX_PER_RUN
        return _finish(db, f, "imported", f"imported {len(applied)}: {', '.join(applied)}"
                       + ("; more next run" if more else ""), imp.id if imp is not None else None, applied)
    return _finish(db, f, "up_to_date", f"nothing published after {f.last_applied_tag or 'the last import'}")


def run_due(engine: Engine, cfg: Optional[service.Config] = None, at: Optional[datetime] = None) -> list[dict]:
    out = []
    with Session(engine) as db:
        due = list(db.scalars(select(PortabilityFollow.id).where(
            PortabilityFollow.enabled.is_(True), PortabilityFollow.next_run_at <= (at or now()))
            .order_by(PortabilityFollow.next_run_at)))
    for fid in due:
        with Session(engine) as db:
            if not claim(db, fid):
                continue
            out.append(run(engine, db, db.get(PortabilityFollow, fid), cfg))
    return out


def run_now(engine: Engine, db: Session, f: PortabilityFollow, cfg: Optional[service.Config] = None) -> dict:
    if not claim(db, f.id, force=True):
        raise ServiceError("this follow is running already", "busy", 409)
    return run(engine, db, db.get(PortabilityFollow, f.id), cfg)
