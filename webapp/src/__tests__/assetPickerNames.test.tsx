import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { Asset } from "../api/types";
import { AssetMultiPicker } from "../components/AssetMultiPicker";
const options = [{uid:"a",name:"10.0.0.1",key:"AP-1",type:"Access Point",attributes:{argus_display_name:"M1 camera"}},
  {uid:"b",name:"Camera two",key:"CAM-2",type:"Camera",attributes:{}}] as Asset[];
describe("asset picker display names",()=>{
  it("finds a local alias while displaying the original source name and returning the UID",()=>{
    const onChange=vi.fn();render(<AssetMultiPicker options={options} value={[]} onChange={onChange} subjectFirst={false} />);
    fireEvent.change(screen.getByRole("textbox"),{target:{value:"M1 camera"}});
    fireEvent.click(screen.getByRole("button",{name:/10.0.0.1 AP-1/}));
    expect(onChange).toHaveBeenCalledWith(["a"]);
  });
  it("does not assign a ticket subject to a document's asset selection",()=>{
    render(<AssetMultiPicker options={options} value={["a","b"]} onChange={()=>{}} subjectFirst={false} />);
    expect(screen.queryByText("subject")).not.toBeInTheDocument();
    expect(screen.queryByText(/ticket's subject/)).not.toBeInTheDocument();
    expect(screen.getByRole("button",{name:"Remove 10.0.0.1"})).toBeInTheDocument();
  });
});
