"""Local display titles are independent of identifiers and source labels.

The Jira importer may replace source attributes, but cannot supply or remove
this ARGUS-only presentation preference. No keys, names or relations change.
"""
DISPLAY_NAME = "argus_display_name"


def preserve_display_name(incoming: dict, existing: dict | None) -> dict:
    out = {k: v for k, v in incoming.items() if k != DISPLAY_NAME}
    value = (existing or {}).get(DISPLAY_NAME)
    if isinstance(value, str) and 0 < len(value.strip()) <= 160 and not any(
        ord(c) < 32 or ord(c) == 127 for c in value
    ):
        out[DISPLAY_NAME] = value.strip()
    return out
