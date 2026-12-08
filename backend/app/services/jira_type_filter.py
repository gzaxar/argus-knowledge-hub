"""Resolve an explicit object-type allowlist before importing source data."""
def selected_object_type_ids(object_types: list[dict], requested: list[str] | None) -> set[str] | None:
    if requested is None or requested == []:
        return None  # Legacy configurations retain the full-schema behavior.
    if not isinstance(requested, list) or not all(isinstance(s, str) and s.strip() for s in requested):
        raise ValueError("Object types must be a non-empty list of names or #IDs")
    if len(requested) > 100:
        raise ValueError("Select at most 100 object types")
    selected: set[str] = set()
    for value in requested:
        token = value.strip()
        if token.startswith("#"):
            matches = [t for t in object_types if str(t.get("id")) == token[1:]]
        else:
            matches = [t for t in object_types if str(t.get("name", "")).strip().casefold() == token.casefold()]
        if len(matches) != 1:
            reason = "not found" if not matches else "ambiguous; use its #ID"
            raise ValueError(f"Object type {token!r}: {reason}. No objects imported.")
        item = matches[0]
        if item.get("abstractObjectType"):
            raise ValueError(f"Object type {token!r} is abstract. Select a concrete type; descendants are not implicit.")
        selected.add(str(item["id"]))
    return selected
