import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ImportWarnings } from "../components/imports/ImportWarnings";
describe("import information and warnings",()=>{
  it("does not report a selected import as a constraint violation",()=>{
    render(<ImportWarnings warnings={["partial_import: Only Camera selected"]}/>);
    expect(screen.getByRole("region",{name:"Import information"})).toHaveTextContent("Only Camera selected");
    expect(screen.queryByRole("region",{name:"Import warnings"})).not.toBeInTheDocument();
    expect(screen.queryByText(/constraint warning/)).not.toBeInTheDocument();
  });
  it("keeps actual import warnings separately",()=>{
    render(<ImportWarnings warnings={["partial_import: Camera","CAM-1: serial is not unique"]}/>);
    expect(screen.getByRole("region",{name:"Import warnings"})).toHaveTextContent("1 import warning");
    expect(screen.getByRole("region",{name:"Import warnings"})).toHaveTextContent("serial is not unique");
  });
});
