import { useQuery } from "@tanstack/react-query";
import { Link, useNavigate } from "react-router-dom";
import { attachmentsApi, iconsApi, indoorApi, racksApi } from "../../api/client";
import type { Asset } from "../../api/types";
import { assetDisplayName } from "../../lib/assetPresentation";
import { AuthenticatedImage } from "../AuthenticatedImage";
import { usePlanImage } from "../PlanView";
import { RackElevation } from "../RackElevation";

/** In a list of results: the object's own picture, else its type's icon, else its first letter. */
export function AssetPicture({ asset, typeIcon }: { asset: Asset; typeIcon?: string | null }) {
  const name = assetDisplayName(asset);
  const box = "h-11 w-11 shrink-0 rounded-md";
  if (asset.avatar_icon_uid) {
    return <AuthenticatedImage key={asset.avatar_icon_uid} uid={asset.avatar_icon_uid} alt={name}
      className={`${box} border border-slate-200 bg-white object-contain`} />;
  }
  if (typeIcon) {
    return <span className={`${box} flex items-center justify-center bg-slate-50`}>
      <AuthenticatedImage key={typeIcon} uid={typeIcon} alt="" fetchBlobUrl={iconsApi.fetchBlobUrl}
        className="h-6 w-6 object-contain" />
    </span>;
  }
  return <div aria-hidden="true" className={`${box} flex items-center justify-center bg-slate-100 text-xl text-slate-400`}>
    {name.slice(0, 1).toUpperCase()}
  </div>;
}

function Figure({ caption, children }: { caption: React.ReactNode; children: React.ReactNode }) {
  return <figure className="w-full">
    {children}
    <figcaption className="mt-1 text-xs text-slate-500">{caption}</figcaption>
  </figure>;
}

function PlanPicture({ uid, name, place }: { uid: string; name: string; place: string }) {
  const img = usePlanImage(uid);
  if (img.isError) return null;
  if (!img.data) return <div className="h-48 w-full animate-pulse rounded-md bg-slate-100" aria-label="Loading the floor plan" />;
  return <Figure caption={<>Floor plan · <Link to={`/assets/${place}`} className="text-indigo-600 hover:underline">{name}</Link></>}>
    <img src={img.data} alt={`Floor plan ${name}`} className="max-h-72 w-full rounded-md border border-slate-200 bg-white object-contain" />
  </Figure>;
}

/** In an object's preview, what best shows it: its own picture; a place's floor plan; what a rack holds; else the
 *  first picture among its attachments. Nothing at all when it has none of them, rather than an empty box. */
export function AssetPreviewPicture({ asset }: { asset: Asset }) {
  const navigate = useNavigate();
  const own = !!asset.avatar_icon_uid;
  const isRack = asset.type === "Rack";
  const levels = useQuery({ queryKey: ["asset-levels", asset.uid], queryFn: () => indoorApi.levels(asset.uid),
    enabled: !own && !isRack, retry: false, staleTime: 60_000 });
  const rack = useQuery({ queryKey: ["rack", asset.uid], queryFn: () => racksApi.get(asset.uid),
    enabled: !own && isRack, retry: false, staleTime: 60_000 });
  const plan = levels.data?.plans[0];
  const mounted = (rack.data?.mountings.length ?? 0) > 0;
  // The attachments are looked at only once nothing before them is there to show.
  const shown = own || (isRack ? rack.isPending || mounted : levels.isPending || !!plan);
  const files = useQuery({ queryKey: ["attachments", asset.uid], queryFn: () => attachmentsApi.list(asset.uid),
    enabled: !shown, retry: false, staleTime: 60_000 });
  const name = assetDisplayName(asset);

  if (own) {
    return <AuthenticatedImage key={asset.avatar_icon_uid!} uid={asset.avatar_icon_uid!} alt={name}
      className="max-h-72 w-full rounded-md border border-slate-200 bg-white object-contain" />;
  }
  if (plan) return <PlanPicture uid={plan.uid} name={plan.name} place={plan.place.uid} />;
  if (rack.data && mounted) {
    return <Figure caption={<>What is mounted · <Link to={`/racks/${asset.uid}`} className="text-indigo-600 hover:underline">open the rack</Link></>}>
      <div className="max-h-96 overflow-auto rounded-md border border-slate-200 bg-white p-2">
        <RackElevation view={rack.data} problems={rack.data.problems}
          onSelect={(m) => m.asset && navigate(`/assets/${m.asset.uid}`)} />
      </div>
    </Figure>;
  }
  const image = files.data?.find((f) => f.mime_type?.startsWith("image/"));
  if (image) {
    return <Figure caption={image.filename}>
      <AuthenticatedImage key={image.uid} uid={image.uid} alt={image.filename}
        className="max-h-72 w-full rounded-md border border-slate-200 bg-white object-contain" />
    </Figure>;
  }
  return null;
}
