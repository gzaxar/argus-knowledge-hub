import { useQuery } from "@tanstack/react-query";
import { placesApi } from "../api/client";
import type { LatLng } from "./geo";

/** Where a map with nothing of its own to show opens: the workspace's located records, else its site's (the
 *  server falls back to the site). Two corners of the box, south-west and north-east; none when nothing is known. */
export function useMapHome(enabled = true): LatLng[] {
  const q = useQuery({ queryKey: ["map-extent", ""], queryFn: () => placesApi.extent(), enabled, staleTime: 300_000 });
  const b = q.data?.bbox;
  return b ? [[b[1], b[0]], [b[3], b[2]]] : [];
}
