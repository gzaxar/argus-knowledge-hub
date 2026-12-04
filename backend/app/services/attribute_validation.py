import re
from typing import Optional, Type, Union

from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.asset import Asset
from app.models.document import Document
from app.models.issue import Issue
from app.models.schema import Schema
from app.models.user import User

AttributeOwner = Union[Type[Asset], Type[Issue], Type[Document]]


def _descendant_schema_uids(db: Session, root_uid: str) -> set[str]:
    children_map: dict[str, list[str]] = {}
    rows = db.execute(select(Schema.uid, Schema.parent_schema_uid)).all()
    for uid, parent_uid in rows:
        if parent_uid:
            children_map.setdefault(parent_uid, []).append(uid)

    result: set[str] = set()
    stack = [root_uid]
    while stack:
        current = stack.pop()
        for child in children_map.get(current, []):
            if child not in result:
                result.add(child)
                stack.append(child)
    return result


def effective_attributes(db: Session, schema: Schema, offered: bool = False) -> list[dict]:
    """A schema's own attributes plus everything inherited from its ancestor
    chain (root-most first). A child redefining an ancestor's key overrides
    it in place rather than duplicating it. `offered`: an enumeration keeps only the options offered to this type
    (an option `for` other types, or `not_for` this one or an ancestor, is left out) — what to propose, not what
    a stored value may be."""
    chain: list[Schema] = []
    seen: set[str] = set()
    current: Optional[Schema] = schema
    while current is not None and current.uid not in seen:
        chain.append(current)
        seen.add(current.uid)
        current = db.get(Schema, current.parent_schema_uid) if current.parent_schema_uid else None
    chain.reverse()  # root-most ancestor first, schema itself last

    merged: dict[str, dict] = {}
    for s in chain:
        for attr in s.attributes or []:
            key = attr.get("key") or attr.get("name")
            if key:
                merged[key] = attr
    if not offered:
        return list(merged.values())
    lineage = {s.name for s in chain}
    return [offered_options(a, lineage) for a in merged.values() if offered_to(a, lineage)]


def offered_to(item: dict, lineage: set) -> bool:
    """Whether an attribute or an option scoped `for` / `not_for` types is offered to a type of this lineage."""
    return (not item.get("for") or bool(lineage & set(item["for"]))) and not lineage & set(item.get("not_for") or [])


def offered_options(attr: dict, lineage: set) -> dict:
    """An enumeration with only the options a type of this lineage (its name and its ancestors') is offered."""
    opts = attr.get("options") or []
    if not any(isinstance(o, dict) and (o.get("for") or o.get("not_for")) for o in opts):
        return attr
    keep = [o for o in opts if isinstance(o, dict) and offered_to(o, lineage)]
    return {**attr, "options": keep}


def _same_shared_type(db: Session, attr: dict, target: Asset) -> bool:
    """A global record of the type the field names, held by another workspace — a Product Model of the shared
    catalogue for a workspace that keeps its own Product Model type: the same type, by name (or one of its
    subtypes, when the field takes them)."""
    want = attr.get("referenceType")
    if not want or not target.is_global:
        return False
    schema = db.get(Schema, target.schema_uid) if target.schema_uid else None
    seen: set[str] = set()
    while schema is not None and schema.uid not in seen:
        if schema.name == want:
            return True
        if not attr.get("includeChildren"):
            return False
        seen.add(schema.uid)
        schema = db.get(Schema, schema.parent_schema_uid) if schema.parent_schema_uid else None
    return False


def _is_reference_visible(db: Session, target: Asset, workspace_id: str) -> bool:
    """Own, global, or a place of the site the workspace is at (services/visibility.reachable_in)."""
    from app.services.visibility import reachable_in
    return reachable_in(target, workspace_id)


def _is_duplicate(
    db: Session,
    owner: AttributeOwner,
    schema_uid: str,
    key: str,
    value: object,
    exclude_uid: Optional[str],
    schema_uid_attr: str,
) -> bool:
    rows = db.scalars(select(owner).where(getattr(owner, schema_uid_attr) == schema_uid)).all()
    for row in rows:
        if exclude_uid is not None and row.uid == exclude_uid:
            continue
        existing = (row.attributes or {}).get(key)
        if existing is not None and str(existing) == str(value):
            return True
    return False


def choice_value(attr: dict, value: object) -> object:
    """An enumeration's answer as it is stored: its option's `value`. A client may name the option by its `id`
    (what a package or the AI drafting calls it, e.g. "service_degraded") or by its value, in any case; anything
    else is left as given, for the check to refuse."""
    options = attr.get("options") or []

    def one(v):
        text = str(v).strip().lower()
        for o in options:
            stored = o.get("value") if o.get("value") is not None else o.get("id")
            if stored is None:
                continue
            if text == str(stored).lower() or (o.get("id") is not None and text == str(o["id"]).lower()):
                return stored
        return v
    if isinstance(value, list):
        return [one(v) for v in value]
    return one(value)


def _check_single_attribute(
    db: Session,
    attr: dict,
    value: object,
    workspace_id: str,
    owner: AttributeOwner,
    schema_uid: str,
    exclude_uid: Optional[str],
    skip_reference: bool,
    schema_uid_attr: str,
    skip_unique: bool,
) -> Optional[str]:
    """Returns a human-readable violation message for this one attribute, or
    None if the value is fine. Never raises."""
    key = attr.get("key") or attr.get("name")
    if not key:
        return None
    name = attr.get("name", key)
    multi = bool(attr.get("multiValue"))
    is_empty = value is None or value == "" or (isinstance(value, list) and len(value) == 0)

    if attr.get("required") and is_empty:
        return f"{name} is required"
    if is_empty:
        return None

    if multi and not isinstance(value, list):
        return f"{name} must be given as a list of values"
    if not multi and isinstance(value, list):
        return f"{name} does not allow multiple values"

    if multi:
        count = len(value)
        min_c = attr.get("minCardinality")
        max_c = attr.get("maxCardinality")
        if min_c is not None and count < min_c:
            return f"{name} requires at least {min_c} value(s)"
        if max_c is not None and count > max_c:
            return f"{name} allows at most {max_c} value(s)"

    values = value if isinstance(value, list) else [value]
    attr_type = attr.get("type")

    regex = attr.get("regex")
    if regex and attr_type in ("string", "text"):
        try:
            pattern = re.compile(regex)
        except re.error:
            pattern = None
        if pattern is not None:
            for v in values:
                if not pattern.search(str(v)):
                    return f"{name} does not match the required format"

    if attr.get("validator"):
        # A check a package names by id and ARGUS implements (app/packages/validators.py). An id this release
        # does not know (a newer package's) is not enforced rather than blocking every save.
        from app.packages.validators import VALIDATORS, check
        if attr["validator"] in VALIDATORS:
            problem = check(attr["validator"], values)
            if problem:
                return f"{name}: {problem}"

    if attr_type == "enumeration":
        options = attr.get("options") or []
        allowed_values = {str(o.get("value") if o.get("value") is not None else o.get("id")).lower()
                          for o in options if o.get("value") is not None or o.get("id") is not None}
        if allowed_values:
            for v in values:
                if str(v).lower() not in allowed_values:
                    return f"{name} must be one of the configured choices"

    if attr_type == "reference" and not skip_reference:
        ref_schema_uid = attr.get("referenceSchemaUid")
        if ref_schema_uid:
            allowed = {ref_schema_uid}
            if attr.get("includeChildren"):
                allowed |= _descendant_schema_uids(db, ref_schema_uid)
            for v in values:
                target = db.get(Asset, v)
                if target is None or (target.schema_uid not in allowed and not _same_shared_type(db, attr, target)):
                    return f"{name} must reference an object of the correct type"
                if not _is_reference_visible(db, target, workspace_id):
                    return f"{name} references an object that is not accessible"

    if attr_type == "user":
        for v in values:
            if db.get(User, v) is None:
                return f"{name} must reference a registered user"

    if attr_type == "group":
        from app.models.group import Group
        for v in values:
            if db.get(Group, v) is None:
                return f"{name} must reference a group"

    if attr.get("unique") and not skip_unique:
        for v in values:
            if _is_duplicate(db, owner, schema_uid, key, v, exclude_uid, schema_uid_attr):
                return f"{name} must be unique: this value is already in use"

    return None


def check_attributes(
    db: Session,
    schema: Optional[Schema],
    attributes: dict,
    workspace_id: str,
    owner: AttributeOwner,
    exclude_uid: Optional[str] = None,
    skip_reference: bool = False,
    schema_uid_attr: str = "schema_uid",
    skip_unique: bool = False,
) -> list[str]:
    """Non-raising validation: returns every violation message found (empty
    list if the value set is fine). `skip_reference` is for bulk-import
    pipelines whose reference-attribute values aren't asset uids (they're
    resolved through a separate relation mechanism instead), so checking them
    here would only produce false positives. `schema_uid_attr` names the
    column on `owner` that holds the type/schema uid — "schema_uid" for
    Asset/Issue. `skip_unique` is for owners (like Document) whose attributes
    don't live on the same row as the type/schema uid, so the built-in
    same-table uniqueness query can't apply — callers handle it themselves.

    An enumeration answered by an option's id is rewritten, in `attributes`, to the option's value — what is
    stored — so every client may send either (choice_value)."""
    if schema is None:
        return []
    violations = []
    for attr in effective_attributes(db, schema):
        key = attr.get("key") or attr.get("name")
        if not key:
            continue
        if attr.get("type") == "enumeration" and attributes.get(key) not in (None, "", []):
            attributes[key] = choice_value(attr, attributes[key])
        if attr.get("validator") and attributes.get(key) not in (None, "", []):
            # A MAC, an address, a name kept one way however it was typed (packages/validators.NORMALIZERS).
            from app.packages.validators import normalize
            attributes[key] = normalize(attr["validator"], attributes[key])
        msg = _check_single_attribute(
            db, attr, attributes.get(key), workspace_id, owner, schema.uid, exclude_uid,
            skip_reference, schema_uid_attr, skip_unique,
        )
        if msg:
            violations.append(msg)
    return violations


def validate_attributes(
    db: Session,
    schema: Optional[Schema],
    attributes: dict,
    workspace_id: str,
    owner: AttributeOwner,
    exclude_uid: Optional[str] = None,
    schema_uid_attr: str = "schema_uid",
    skip_unique: bool = False,
) -> None:
    """Validate a set of attribute values against their schema's per-attribute
    rules (required, cardinality, regex, uniqueness, reference type), raising
    a 422 on the first violation. No-op when the record has no schema (e.g. a
    generic ticket)."""
    violations = check_attributes(
        db, schema, attributes, workspace_id, owner, exclude_uid,
        schema_uid_attr=schema_uid_attr, skip_unique=skip_unique,
    )
    if violations:
        raise HTTPException(status_code=422, detail=violations[0])
