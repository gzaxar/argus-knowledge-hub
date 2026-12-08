import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { DocumentAssetsEditor } from "../components/assets/DocumentAssetsEditor";
import { AssetDocumentLinker } from "../components/assets/AssetDocumentLinker";
import type { Asset } from "../api/types";
const api = vi.hoisted(() => ({listRelations:vi.fn(),addRelation:vi.fn(),list:vi.fn()}));
vi.mock("../api/client", () => ({documentsApi:api}));
vi.mock("../api/useCurrentWorkspaceId", () => ({useCurrentWorkspaceId:()=>"eli"}));
vi.mock("../lib/permissions", () => ({useRights:()=>({can_modify_documents:true})}));
vi.mock("../components/AssetMultiPicker", () => ({ AssetMultiPicker: ({onChange}: {onChange:(v:string[])=>void}) => <button onClick={()=>onChange(["a","b"])}>Choose two</button> }));
vi.mock("../components/RecordPicker", () => ({ RecordPicker: ({onPick,options}: {onPick:(v:string)=>void;options:{uid:string;label:string}[]}) => <div>{options.map((o)=><button key={o.uid} onClick={()=>onPick(o.uid)}>{o.label}</button>)}</div> }));
function wrap(child:React.ReactNode) { return render(<MemoryRouter><QueryClientProvider client={new QueryClient({defaultOptions:{queries:{retry:false},mutations:{retry:false}}})}>{child}</QueryClientProvider></MemoryRouter>); }
beforeEach(()=>{vi.clearAllMocks();api.listRelations.mockResolvedValue([]);api.addRelation.mockResolvedValue({});api.list.mockResolvedValue([]);});
describe("document asset links",()=>{
  it("skips existing links and saves relations by UID",async()=>{
    api.listRelations.mockResolvedValue([{to_type:"asset",to_uid:"a",relation_type:"describes"}]);
    wrap(<DocumentAssetsEditor documentUid="d" assets={[] as Asset[]} linked={[]} />);
    fireEvent.click(screen.getByText("Choose two")); fireEvent.click(screen.getByRole("button",{name:"Link selected assets (2)"}));
    await screen.findByText("Assets linked.");
    expect(api.addRelation).toHaveBeenCalledTimes(1);expect(api.addRelation).toHaveBeenCalledWith("d",{to_type:"asset",to_uid:"b",relation_type:"describes"});
  });
  it("retains only failed choices after a partially successful batch",async()=>{
    api.addRelation.mockImplementation((_d:string,v:{to_uid:string})=>v.to_uid==="b"?Promise.reject(new Error("denied")):Promise.resolve({}));
    wrap(<DocumentAssetsEditor documentUid="d" assets={[]} linked={[]} />);
    fireEvent.click(screen.getByText("Choose two"));fireEvent.click(screen.getByRole("button",{name:"Link selected assets (2)"}));
    await screen.findByRole("alert");expect(screen.getByRole("button",{name:"Link selected assets (1)"})).toBeEnabled();
  });
  it("offers only active documents owned by the current workspace",async()=>{
    api.list.mockResolvedValue([{uid:"d",title:"Own manual",workspace_id:"eli"},{uid:"x",title:"Shared manual",workspace_id:"other"},{uid:"r",title:"Old manual",workspace_id:"eli",retired_at:"2026-01-01"}]);
    wrap(<AssetDocumentLinker assetUid="a" />);fireEvent.click(screen.getByRole("button",{name:"Link existing document"}));
    await screen.findByRole("button",{name:"Own manual"});expect(screen.queryByText("Shared manual")).not.toBeInTheDocument();expect(screen.queryByText("Old manual")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button",{name:"Own manual"}));
    await waitFor(()=>expect(api.addRelation).toHaveBeenCalledWith("d",{to_type:"asset",to_uid:"a",relation_type:"describes"}));
  });
});
