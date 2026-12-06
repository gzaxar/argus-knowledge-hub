import "leaflet/dist/leaflet.css";
import L from "leaflet";
import { useQuery } from "@tanstack/react-query";
import { useEffect } from "react";
import { CircleMarker, ImageOverlay, MapContainer, Marker, Polygon, Polyline, Tooltip, useMap, useMapEvents } from "react-leaflet";
import { indoorApi } from "../api/client";

/** The plan's picture, fetched signed in; the URL is let go when the plan is no longer shown. */
export function usePlanImage(uid: string | null | undefined) {
  const q = useQuery({ queryKey: ["plan-image", uid], queryFn: () => indoorApi.planImageUrl(uid!), enabled: !!uid,
                       staleTime: 60 * 60 * 1000, gcTime: 5 * 60 * 1000 });
  return q;
}

export interface PlanPin { id: string; x: number; y: number; label: string; colour?: string; to?: string;
  /** The record being looked for: a ring around it and its label always shown. */
  highlight?: boolean;
  /** Drawn as a square (a rack: one point, whatever it holds). */
  square?: boolean;
  /** Small counters next to the point (open tickets, activities). */
  badges?: { n: number; colour: string; title: string }[];
  onClick?: () => void }

/** A shape over the drawing, in plan pixels: an outline (a room, a zone) or a route (a cable, a pipe). */
export interface PlanShape { id: string; points: [number, number][]; closed: boolean; label: string; colour: string;
  dashed?: boolean; onClick?: () => void;
  /** A name always shown at a point of the shape (a route: along its longest stretch), centred on it or beside it. */
  tag?: { x: number; y: number; text: string; direction: "center" | "left" | "right" | "top" | "bottom" };
  /** Where a route arrives: a dot. */
  end?: [number, number] }

function squareIcon(colour: string, big: boolean) {
  const s = big ? 18 : 14;
  return L.divIcon({ className: "", iconSize: [s, s], iconAnchor: [s / 2, s / 2],
    html: `<div style="width:${s}px;height:${s}px;background:${colour};border:2px solid #fff;box-shadow:0 0 0 1px #1e293b;border-radius:2px"></div>` });
}

function badgeIcon(badges: { n: number; colour: string }[]) {
  const html = badges.map((b) => `<span style="display:inline-block;min-width:16px;padding:0 4px;margin-left:2px;border-radius:8px;background:${b.colour};color:#fff;font:600 10px/16px sans-serif;text-align:center">${b.n}</span>`).join("");
  return L.divIcon({ className: "", iconSize: [40, 16], iconAnchor: [-6, 22], html: `<div style="white-space:nowrap">${html}</div>` });
}

/** Plan pixels (x right, y down) to Leaflet's flat coordinates (y up) and back. */
const toLL = (h: number, x: number, y: number): [number, number] => [h - y, x];

function Clicks({ height, onPick }: { height: number; onPick: (x: number, y: number) => void }) {
  useMapEvents({ click: (e) => onPick(e.latlng.lng, height - e.latlng.lat) });
  return null;
}

/** [lo, hi] widened about its middle to at least half of `size`, then moved to lie inside 0..size. */
export function span(lo: number, hi: number, size: number): [number, number] {
  const want = Math.min(size, Math.max(hi - lo, size * 0.7));
  const mid = (lo + hi) / 2;
  const start = Math.min(Math.max(0, mid - want / 2), size - want);
  return [start, start + want];
}

/** The picture where its pixels are. A plan opened in a full page grows after Leaflet measured it: the view moved but
 *  the picture stayed where it was first drawn, so a click on the beam axis of ELI-NP's AB1 layout was taken ~90 px
 *  lower (and a point saved there drawn below it). On every change of size, and after each move or zoom, the map
 *  measures itself again and the picture is drawn again from its bounds, like the points and clicks are. */
function KeepAligned() {
  const map = useMap();
  useEffect(() => {
    const redraw = () => map.eachLayer((l) => { if (l instanceof L.ImageOverlay) (l as unknown as { _reset: () => void })._reset(); });
    const resized = () => { map.invalidateSize({ pan: false }); redraw(); };
    const seen = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(resized);
    seen?.observe(map.getContainer());
    map.on("moveend zoomend viewreset", redraw);
    return () => { seen?.disconnect(); map.off("moveend zoomend viewreset", redraw); };
  }, [map]);
  return null;
}

function Fit({ width, height, focus }: { width: number; height: number; focus?: { x: number; y: number }[] }) {
  const map = useMap();
  const key = (focus ?? []).map((p) => `${p.x},${p.y}`).join(";");
  useEffect(() => {
    map.invalidateSize({ pan: false });                     // its size now, not the one it had when it was made
    if (focus && focus.length > 0) {
      // Around the records looked for, with room to see what is next to them: a plan full of labels is unreadable
      // at its whole size.
      // Never less than 70% of the plan each way, so a single record still shows its room, its corner and its
      // neighbours rather than filling the screen with its own label (half was still too close on a wide page).
      const pad = Math.max(40, 0.12 * Math.max(width, height));
      const xs = focus.map((p) => p.x), ys = focus.map((p) => p.y);
      const [x0, x1] = span(Math.min(...xs) - pad, Math.max(...xs) + pad, width);
      const [y0, y1] = span(Math.min(...ys) - pad, Math.max(...ys) + pad, height);
      map.fitBounds([toLL(height, x0, y1), toLL(height, x1, y0)]);
    } else {
      map.fitBounds([[0, 0], [height, width]]);
    }
  }, [width, height, key]); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}

/** A floor plan in its own pixels: zoom and pan it, its pins (the records placed on it, the control points), and
 *  — with `onPick` — a click gives the pixel clicked. */
/** True north on a plan placed on the map: an arrow turned as the drawing has north. */
export function NorthArrow({ deg, className = "" }: { deg: number; className?: string }) {
  return (
    <div role="img" aria-label={`North: ${Math.round(deg)}° clockwise from the plan's top`} title="True north"
         className={`pointer-events-none flex h-10 w-10 items-center justify-center rounded-full border border-slate-300 bg-white/90 shadow-sm ${className}`}>
      <svg viewBox="-12 -12 24 24" width="30" height="30" style={{ transform: `rotate(${deg}deg)` }} aria-hidden="true">
        <polygon points="0,-10 5,4 0,1 -5,4" fill="#dc2626" />
        <polygon points="0,10 5,4 0,1 -5,4" fill="#94a3b8" />
        <text x="0" y="-3.5" textAnchor="middle" fontSize="6" fontWeight="700" fill="#fff">N</text>
      </svg>
    </div>
  );
}

export interface PlanLine { id: string; from: { x: number; y: number }; to: { x: number; y: number }; label?: string }

export function PlanView({ planUid, width, height, pins = [], lines = [], shapes = [], pick, onPick, className = "h-80", northDeg, focus }: {
  planUid: string; width: number; height: number; pins?: PlanPin[];
  /** Outlines and routes drawn over the drawing, under the points. */
  shapes?: PlanShape[];
  /** Points to zoom to when the plan opens (the records looked for); the whole plan when not given. */
  focus?: { x: number; y: number }[];
  /** Dashed lines between points, with a label (a distance). */
  lines?: PlanLine[];
  pick?: { x: number; y: number } | null; onPick?: (x: number, y: number) => void; className?: string;
  /** Where true north points on the picture (a plan placed on the map); shown as an arrow. */
  northDeg?: number | null;
}) {
  const image = usePlanImage(planUid);
  const bounds: [[number, number], [number, number]] = [[0, 0], [height, width]];
  return (
    <div className={`${className} relative isolate overflow-hidden rounded border border-slate-200 bg-slate-50`}>
      {northDeg != null && <NorthArrow deg={northDeg} className="absolute right-2 top-2 z-10" />}
      {image.isError ? <p className="p-3 text-xs text-red-600">The plan could not be loaded.</p> : (
        <MapContainer crs={L.CRS.Simple} bounds={bounds} minZoom={-6} maxZoom={4} zoomSnap={0.25} className="h-full w-full"
                      attributionControl={false}>
          <KeepAligned />
          <Fit width={width} height={height} focus={focus} />
          {image.data && <ImageOverlay url={image.data} bounds={bounds} />}
          {shapes.map((sh) => {
            const pos = sh.points.map(([x, y]) => toLL(height, x, y));
            const opts = { color: sh.colour, weight: sh.closed ? 1.5 : 3, dashArray: sh.dashed ? "6 5" : undefined,
                           fillOpacity: sh.closed ? 0.12 : 0 };
            const events = sh.onClick ? { click: sh.onClick } : undefined;
            return sh.closed
              ? <Polygon key={sh.id} positions={pos} pathOptions={opts} eventHandlers={events}><Tooltip sticky>{sh.label}</Tooltip></Polygon>
              : <Polyline key={sh.id} positions={pos} pathOptions={opts} eventHandlers={events}><Tooltip sticky>{sh.label}</Tooltip></Polyline>;
          })}
          {shapes.filter((sh) => sh.end).map((sh) => (
            <CircleMarker key={`${sh.id}-end`} center={toLL(height, sh.end![0], sh.end![1])} radius={4}
                          eventHandlers={sh.onClick ? { click: sh.onClick } : undefined}
                          pathOptions={{ color: "#fff", weight: 1.5, fillColor: sh.colour, fillOpacity: 1 }} />
          ))}
          {shapes.filter((sh) => sh.tag).map((sh) => (
            <CircleMarker key={`${sh.id}-tag`} center={toLL(height, sh.tag!.x, sh.tag!.y)} radius={0} interactive={false}
                          pathOptions={{ opacity: 0, fillOpacity: 0 }}>
              <Tooltip permanent direction={sh.tag!.direction} offset={[0, 0]}
                       className="!rounded !border-0 !bg-white/85 !px-1 !py-0 !text-[10px] !shadow-none"
                       ><span style={{ color: sh.colour }}>{sh.tag!.text}</span></Tooltip>
            </CircleMarker>
          ))}
          {lines.map((l) => (
            <Polyline key={l.id} positions={[toLL(height, l.from.x, l.from.y), toLL(height, l.to.x, l.to.y)]}
                      pathOptions={{ color: "#475569", weight: 2, dashArray: "6 6" }}>
              {l.label && <Tooltip permanent direction="center" className="!text-[11px]">{l.label}</Tooltip>}
            </Polyline>
          ))}
          {pins.filter((p) => p.highlight).map((p) => (
            <CircleMarker key={`${p.id}-ring`} center={toLL(height, p.x, p.y)} radius={16} interactive={false}
                          pathOptions={{ color: p.colour ?? "#2563eb", weight: 3, fillOpacity: 0.12, className: "animate-pulse" }} />
          ))}
          {pins.map((p) => p.square ? (
            <Marker key={p.id} position={toLL(height, p.x, p.y)} icon={squareIcon(p.colour ?? "#4f46e5", !!p.highlight)}
                    eventHandlers={p.onClick ? { click: p.onClick } : undefined} keyboard={!!p.onClick} title={p.label}>
              <Tooltip permanent={!!p.highlight} direction="top" offset={[0, -10]}>{p.label}</Tooltip>
            </Marker>
          ) : (
            <CircleMarker key={p.id} center={toLL(height, p.x, p.y)} radius={p.highlight ? 8 : 6}
                          eventHandlers={p.onClick ? { click: p.onClick } : undefined}
                          pathOptions={{ color: "#fff", weight: 2, fillColor: p.colour ?? "#2563eb", fillOpacity: 0.95 }}>
              <Tooltip permanent={!!p.highlight} direction="top" offset={[0, -10]}>{p.label}</Tooltip>
            </CircleMarker>
          ))}
          {pins.filter((p) => p.badges && p.badges.some((b) => b.n > 0)).map((p) => (
            <Marker key={`${p.id}-badges`} position={toLL(height, p.x, p.y)} interactive={false}
                    icon={badgeIcon(p.badges!.filter((b) => b.n > 0))} />
          ))}
          {pick && <CircleMarker center={toLL(height, pick.x, pick.y)} radius={8} pathOptions={{ color: "#16a34a", fillOpacity: 0.5 }} />}
          {onPick && <Clicks height={height} onPick={(x, y) => {
            if (x >= 0 && y >= 0 && x <= width && y <= height) onPick(Math.round(x * 10) / 10, Math.round(y * 10) / 10);
          }} />}
        </MapContainer>
      )}
    </div>
  );
}
