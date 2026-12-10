vi.mock("../components/assets/AssetPreviewActions", () => ({AssetPreviewActions:()=>null}));
vi.mock("../components/assets/AssetActivity", () => ({AssetActivity:()=>null}));
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import type { Asset } from "../api/types";
import { AssetSplitView } from "../components/assets/AssetSplitView";
vi.mock("../components/hub/ContextPanels", () => ({ AssetContextPanel: ({assetUid, initialTab}: {assetUid:string;initialTab:string}) => <p>{assetUid}:{initialTab}</p> }));
vi.mock("../components/assets/AssetPicture", async (load) => ({ ...(await load<typeof import("../components/assets/AssetPicture")>()), AssetPreviewPicture: () => null }));
vi.mock("../api/client", () => ({ schemasApi: { list: () => Promise.resolve([]) } }));
vi.mock("../components/AuthenticatedImage", () => ({ AuthenticatedImage: ({alt}: {alt:string}) => <img alt={alt} /> }));
const rows = [{uid:"a",name:"10.0.0.1",type:"Access Point",key:"AP-1",attributes:{hostname:"10.0.0.1"}},
  {uid:"b",name:"Camera two",type:"Camera",key:"CAM-2",attributes:{},avatar_icon_uid:"photo"}] as Asset[];
const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
function view(scope = "cameras", data = rows) { return <QueryClientProvider client={client}><MemoryRouter><AssetSplitView rows={data} allAssets={rows} scope={scope} canModify /></MemoryRouter></QueryClientProvider>; }
describe("asset results and preview", () => {
  it("opens the first result and switches without leaving the browser", () => {
    const {rerender} = render(view());
    const preview = screen.getByRole("region", {name:"Asset preview"});
    expect(within(preview).getByRole("heading", {name:"10.0.0.1"})).toBeInTheDocument();
    fireEvent.click(within(screen.getByRole("navigation", {name:"Asset results"})).getByRole("button", {name:/Camera two/}));
    expect(within(preview).getByRole("heading", {name:"Camera two"})).toBeInTheDocument();
    expect(within(preview).getByRole("link", {name:"Full record"})).toHaveAttribute("href", "/assets/b");
    rerender(view("new category"));
    expect(within(preview).getByRole("heading", {name:"10.0.0.1"})).toBeInTheDocument();
  });
  it("shows documents for the selected UID", () => {
    render(view()); fireEvent.click(screen.getByRole("button", {name:"Documents"}));
    expect(screen.getByText("a:knowledge")).toBeInTheDocument();
  });
  it("handles an empty filtered category", () => { render(view("empty", [])); expect(screen.getByText("No objects match.")).toBeInTheDocument(); });
});
