import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { Asset } from "../api/types";
import { AssetPreviewActions } from "../components/assets/AssetPreviewActions";
vi.mock("../components/RelationGraph",()=>({RelationGraph:({assetUid}:{assetUid:string})=><p>Graph: {assetUid}</p>}));
vi.mock("../components/FollowButton",()=>({FollowButton:()=>null}));
vi.mock("../components/ExportMenu",()=>({ExportMenu:()=>null}));
vi.mock("../components/FullPage",()=>({FullPage:({children}:{children:React.ReactNode})=><section>{children}</section>}));
vi.mock("../components/IndoorCard",()=>({IndoorCard:({uid}:{uid:string})=><p>Placement: {uid}</p>}));
vi.mock("../components/LabelCode",()=>({LabelCode:({value}:{value:string})=><div data-testid="qr-value">{value}</div>,printLabel:vi.fn()}));
const asset={uid:"camera-uid",key:"LNFELINP-128744",name:"ccelicam06",type:"Camera",attributes:{}} as Asset;
describe("asset preview actions",()=>{
  it("opens graph, placement and QR for the selected UID",()=>{
    render(<AssetPreviewActions asset={asset} canModify onComment={()=>{}}/>);
    fireEvent.click(screen.getByRole("button",{name:"Object graph"}));expect(screen.getByText("Graph: camera-uid")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button",{name:"QR code"}));expect(screen.getByTestId("qr-value")).toHaveTextContent(`${window.location.origin}/assets/camera-uid`);
    fireEvent.click(screen.getByRole("button",{name:"Place / show on plan"}));expect(screen.getByText("Placement: camera-uid")).toBeInTheDocument();
  });
  it("opens the comment editor without posting to Jira",()=>{
    const onComment=vi.fn();render(<AssetPreviewActions asset={asset} canModify onComment={onComment}/>);
    fireEvent.click(screen.getByRole("button",{name:"Add comment"}));expect(onComment).toHaveBeenCalledOnce();
  });
  it("does not offer comment creation without that permission",()=>{
    render(<AssetPreviewActions asset={asset} canModify={false} canComment={false} onComment={()=>{}}/>);
    expect(screen.queryByRole("button",{name:"Add comment"})).not.toBeInTheDocument();
  });
});
