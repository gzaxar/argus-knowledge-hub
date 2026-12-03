"""A floor plan with records marked on it, as a page a chat shows to the person (an MCP-UI ui:// resource).

where_is answers in words: "SC-DH1 is in rack R-A01, on the Hub ground floor; UPS-01 is 50 m east of it". A chat
that shows ui:// pages (LibreChat) can show the plan itself too, beneath the answer, with each record marked
where the hub's own floor-plan page marks it. The picture is the plan's, scaled down and put inside the page
(a data: URL): the chat's frame has no sign-in to the hub, so it could not fetch it.

Nothing here decides who may see what: it is given the records where_is already found visible, and draws only
plans indoor.show reaches through places the person may see.
"""
from __future__ import annotations

import base64
import html
import io
import logging
import os
import uuid
from urllib.parse import quote
from typing import Callable, Optional

from sqlalchemy.orm import Session

from app.models.indoor import FloorPlan

log = logging.getLogger(__name__)

MAX_PLANS = 2                 # "where is X with respect to Y" spans two floors at most, in practice
MAX_WIDTH_PX = 1000           # the chat column is narrower; a phone's is much narrower
MAX_SVG_BYTES = 1_500_000     # a drawing that large is a CAD export: not worth putting in a chat message
MIME = "text/html"

# Tells the chat the page's height, so it shows all of it (MCP-UI "ui-size-change"): LibreChat starts a frame at
# 150 px and listens only after it has mounted, so the page says it more than once.
_SIZE_SCRIPT = """<script>
function size(){try{parent.postMessage({type:"ui-size-change",payload:{height:Math.ceil(document.body.getBoundingClientRect().height)}},"*")}catch(e){}}
size();window.addEventListener("load",size);[100,400,1200,3000].forEach(function(t){setTimeout(size,t)});
if(window.ResizeObserver){new ResizeObserver(size).observe(document.body)}
</script>"""


def picture(plan: FloorPlan) -> Optional[tuple[str, str]]:
    """The plan's picture as (mime type, base64), small enough for a chat message; None when it cannot be read
    or is too large to send."""
    path = plan.storage_path
    if not path or not os.path.isfile(path):
        return None
    try:
        if plan.mime_type == "image/svg+xml":
            if os.path.getsize(path) > MAX_SVG_BYTES:
                return None
            with open(path, "rb") as f:
                return "image/svg+xml", base64.b64encode(f.read()).decode()
        from PIL import Image
        with Image.open(path) as img:
            img.thumbnail((MAX_WIDTH_PX, MAX_WIDTH_PX * 4))
            if img.mode in ("RGBA", "LA", "P"):
                img = img.convert("RGBA")
                flat = Image.new("RGB", img.size, "white")
                flat.paste(img, mask=img.getchannel("A"))
                img = flat
            elif img.mode != "RGB":
                img = img.convert("RGB")
            out = io.BytesIO()
            img.save(out, format="JPEG", quality=82, optimize=True)
            return "image/jpeg", base64.b64encode(out.getvalue()).decode()
    except Exception:  # a plan that cannot be drawn still has its answer in words
        log.warning("floor plan %s: the picture could not be read", plan.uid, exc_info=True)
        return None


def _label(rec: dict) -> str:
    return rec.get("key") or rec.get("name") or rec.get("uid") or "?"


def _plan_html(plan: dict, image: tuple[str, str], marks: list[dict]) -> str:
    w, h = float(plan["width_px"] or 1), float(plan["height_px"] or 1)
    pins = []
    for i, m in enumerate(marks):
        left, top = 100 * m["x"] / w, 100 * m["y"] / h
        if not (0 <= left <= 100 and 0 <= top <= 100):
            continue
        cls = ("m first" if m["first"] else "m") + (" r" if left > 70 else "")   # a label near the right edge goes left
        via = f" (its {html.escape(m['via'])})" if m.get("via") else ""
        pins.append(f'<div class="{cls}" style="left:{left:.3f}%;top:{top:.3f}%" '
                    f'title="{html.escape(_label(m))}{via}"><span>{html.escape(_label(m))}</span></div>')
    floor = (plan.get("level") or {}).get("name")
    north = plan.get("north_deg")
    compass = (f'<div class="n" style="transform:rotate({north}deg)" title="north">N<br>&#x2191;</div>'
               if north is not None else "")
    return (f'<figure><figcaption>{html.escape(plan["name"])}'
            f'{" · " + html.escape(floor) if floor else ""}</figcaption>'
            f'<div class="p"><img alt="{html.escape(plan["name"])}" src="data:{image[0]};base64,{image[1]}">'
            f'{"".join(pins)}{compass}</div></figure>')


def _page(shown: dict, lines: list[str], link: Optional[str], pictures: dict) -> Optional[str]:
    """Each plan the records are on (indoor.show's `plans`, at most MAX_PLANS) that has a picture, its records
    marked - the first in red - and beneath, the answer's distances in words. None when no plan can be drawn."""
    figures = []
    first_uid = next((r["uid"] for r in shown.get("records", []) if r.get("spot")), None)
    for plan in shown.get("plans", [])[:MAX_PLANS]:
        image = pictures.get(plan["uid"])
        if image is None:
            continue
        marks = [{"uid": r["uid"], "key": r.get("key"), "name": r.get("name"),
                  "x": r["spot"]["x"], "y": r["spot"]["y"], "first": r["uid"] == first_uid,
                  "via": (r["spot"]["via"] or {}).get("key") or (r["spot"]["via"] or {}).get("name")
                  if r["spot"].get("via") else None}
                 for r in shown.get("records", [])
                 if r.get("spot") and r["spot"]["plan"]["uid"] == plan["uid"]]
        figures.append(_plan_html(plan, image, marks))
    if not figures:
        return None
    notes = "".join(f"<li>{html.escape(t)}</li>" for t in lines if t)
    more = (f'<a href="{html.escape(link)}" target="_blank" rel="noopener">Open in ARGUS</a>' if link else "")
    return f"""<!doctype html>
<html><head><meta charset="utf-8"><title>Floor plan</title>
<style>body{{margin:0;font-family:system-ui,sans-serif;color:#222;background:#fff}}
figure{{margin:0 0 8px}}figcaption{{font-size:13px;font-weight:600;padding:6px 10px}}
.p{{position:relative;line-height:0}}.p img{{width:100%;height:auto;display:block}}
.m{{position:absolute;width:12px;height:12px;margin:-6px 0 0 -6px;border-radius:50%;background:#1d6fd8;
border:2px solid #fff;box-shadow:0 0 0 1px #0006;line-height:1}}
.m.first{{background:#d62828;width:16px;height:16px;margin:-8px 0 0 -8px}}
.m span{{position:absolute;left:14px;top:-4px;white-space:nowrap;font:600 11px system-ui,sans-serif;
background:#fffd;padding:1px 4px;border-radius:3px;box-shadow:0 0 0 1px #0002}}
.m.r span{{left:auto;right:14px}}
.n{{position:absolute;right:10px;top:10px;font:700 11px system-ui;text-align:center;line-height:1.1;
background:#fffd;border-radius:50%;width:26px;height:26px;padding-top:2px;box-sizing:border-box}}
ul{{margin:4px 0 8px;padding:0 10px 0 28px;font-size:13px;line-height:1.4}}
a{{display:inline-block;margin:0 10px 8px;font-size:13px}}</style></head>
<body>{"".join(figures)}{f"<ul>{notes}</ul>" if notes else ""}{more}{_SIZE_SCRIPT}</body></html>"""


def for_where_is(db: Session, workspace_id: str, result: dict, may: Callable,
                 web_base: str = "") -> Optional[dict]:
    """The MCP content part for a where_is result: the records it found, on their plans. None when nothing it
    found is on a plan, or no plan's picture can be sent."""
    from app.services import indoor
    query = result.get("show_on_plan") or ""
    uids = [u for u in query.partition("show=")[2].split(",") if u]
    if not result.get("found") or not uids:
        return None
    shown = indoor.show(db, uids, may)
    pictures = {}
    for plan in shown["plans"][:MAX_PLANS]:
        rec = db.get(FloorPlan, plan["uid"])
        image = picture(rec) if rec is not None else None
        if image is not None:
            pictures[plan["uid"]] = image
    lines = []
    for other in result.get("relative_to") or []:
        if other.get("from_it"):
            lines.append(other["from_it"])
    shown_at = (result.get("floor_plan") or {}).get("shown_at") or ""
    if shown_at.startswith("the point of"):
        lines.insert(0, f"{_label(result)} is shown at {shown_at}.")
    link = f"{web_base}{query}&ws={quote(workspace_id, safe='')}" if web_base else None
    page = _page(shown, lines, link, pictures)
    if page is None:
        return None
    return {"type": "resource", "resource": {"uri": f"ui://argus-hub/floor-plan/{uuid.uuid4().hex}",
                                             "mimeType": MIME, "text": page}}
