import { Link, useLocation } from "react-router-dom";
import { useCurrentWorkspaceId } from "../api/useCurrentWorkspaceId";

/** The pages each workspace has under /workspaces/<id>/…: an /admin/<page> address names one of them. */
export const WORKSPACE_PAGES = ["imports", "ai", "robot-tokens", "access", "access-reviews", "members", "integrity",
  "storage", "quotas", "keys", "groups", "packages", "glpi", "icons", "transfer", "transfers"];

/** An address ARGUS has no page for: said, instead of an empty screen, with the page it probably meant. */
export function NotFound() {
  const { pathname } = useLocation();
  const ws = useCurrentWorkspaceId();
  const page = pathname.match(/^\/admin\/([a-z-]+)\/?$/)?.[1];
  const meant = ws && page && WORKSPACE_PAGES.includes(page) ? `/workspaces/${encodeURIComponent(ws)}/${page}` : null;
  return (
    <div className="mx-auto max-w-xl space-y-3 p-6" data-testid="not-found">
      <h1 className="text-xl font-semibold">Page not found</h1>
      <p className="text-sm text-slate-600">There is no page at <code className="font-mono">{pathname}</code>.</p>
      {meant && (
        <p className="text-sm">This workspace's page is here: <Link to={meant} className="text-indigo-700 underline">{meant}</Link></p>
      )}
      <p className="text-sm"><Link to="/" className="text-indigo-700 underline">Back to the cockpit</Link></p>
    </div>
  );
}
