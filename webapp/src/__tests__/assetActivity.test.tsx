import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AssetActivity } from "../components/assets/AssetActivity";
const api=vi.hoisted(()=>({comments:vi.fn(),history:vi.fn(),addComment:vi.fn()}));
vi.mock("../api/client",()=>({assetSubresourcesApi:api}));
vi.mock("../components/assets/AssetDescription",()=>({AssetDescription:({value}:{value:string})=><p>{value}</p>}));
function view(modify=true){return render(<QueryClientProvider client={new QueryClient({defaultOptions:{queries:{retry:false}}})}><AssetActivity assetUid="camera-uid" canModify={modify}/></QueryClientProvider>);}
beforeEach(()=>{vi.clearAllMocks();api.comments.mockResolvedValue([]);api.history.mockResolvedValue([{uid:"h",timestamp:"2025-06-12T10:38:00Z",type:"Change Reference",author:"Riccardo",details:"Location: AB1"}]);api.addComment.mockResolvedValue({});});
describe("asset comments and imported history",()=>{
  it("shows source history details, not just provenance events",async()=>{
    view();fireEvent.click(screen.getByRole("button",{name:"Imported & local history"}));
    expect(await screen.findByText("Location: AB1")).toBeInTheDocument();expect(screen.getByText("Riccardo")).toBeInTheDocument();
    expect(api.history).toHaveBeenCalledWith("camera-uid");
  });
  it("writes a comment for the selected UID",async()=>{
    view();fireEvent.change(screen.getByLabelText("Comment author"),{target:{value:"Georgios"}});
    fireEvent.change(screen.getByLabelText("Comment"),{target:{value:"Camera checked"}});fireEvent.click(screen.getByRole("button",{name:"Add comment"}));
    await waitFor(()=>expect(api.addComment).toHaveBeenCalledWith("camera-uid","Georgios","Camera checked"));
  });
  it("does not show the write form for read-only access",()=>{view(false);expect(screen.queryByLabelText("Comment")).not.toBeInTheDocument();});
});
