import type { Asset } from "../../api/types";
import { assetDisplayName } from "../../lib/assetPresentation";
import { AuthenticatedImage } from "../AuthenticatedImage";

export function AssetPicture({ asset, large = false }: { asset: Asset; large?: boolean }) {
  const name = assetDisplayName(asset);
  const size = large ? "h-48 w-full" : "h-11 w-11 shrink-0";
  return asset.avatar_icon_uid
    ? <AuthenticatedImage key={asset.avatar_icon_uid} uid={asset.avatar_icon_uid} alt={name}
        className={`${size} rounded-md border border-slate-200 bg-white object-contain`} />
    : <div aria-hidden="true" className={`${size} flex items-center justify-center rounded-md bg-slate-100 text-xl text-slate-400`}>
        {name.slice(0, 1).toUpperCase()}
      </div>;
}
