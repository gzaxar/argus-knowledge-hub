import { Suspense, lazy, useEffect } from "react";
import { MemoryRouter, Route, Routes, useNavigate, useParams } from "react-router-dom";

const Plan3DPage = lazy(() => import("./Plan3DPage"));

/** Tells ARGUS Field (its JavaScript channel) what the page wants: to open a record, to close. */
export function toApp(message: Record<string, unknown>): void {
  const channel = (window as unknown as { ArgusApp?: { postMessage: (m: string) => void } }).ArgusApp;
  channel?.postMessage(JSON.stringify(message));
}

/** A link of the 3D view, inside the app: the app opens the record itself, and the view stays as it was. */
function ToApp({ close }: { close?: boolean }) {
  const { uid = "" } = useParams();
  const navigate = useNavigate();
  useEffect(() => {
    toApp(close ? { close: true } : { open: uid });
    navigate(-1);
  }, [uid, close, navigate]);
  return null;
}

/** The 3D view of a plan inside ARGUS Field (/embed/plans/:uid/3d): the web's own view, signed in with the app's
 *  session, its links handed to the app. */
export function Plan3DEmbed({ path }: { path: string }) {
  return (
    <MemoryRouter initialEntries={[path]}>
      <Suspense fallback={<p className="p-4 text-sm text-slate-500">Loading the 3D view…</p>}>
        <Routes>
          <Route path="/plans/:uid/3d" element={<Plan3DPage />} />
          <Route path="/assets/:uid" element={<ToApp />} />
          <Route path="/racks/:uid" element={<ToApp />} />
          <Route path="/plans/:uid" element={<ToApp close />} />
        </Routes>
      </Suspense>
    </MemoryRouter>
  );
}
