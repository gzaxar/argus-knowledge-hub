import { fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { sitesApi, workspacesApi } from "../api/client";
import { NewWorkspace } from "../pages/admin/NewWorkspace";
import { renderWith } from "../test/render";

vi.mock("../api/useCurrentWorkspaceId", () => ({ useCurrentWorkspaceId: () => "main" }));
vi.mock("../api/session", async (original) => ({ ...(await original<typeof import("../api/session")>()), openInWorkspace: () => true }));
afterEach(() => vi.restoreAllMocks());

describe("a new workspace", () => {
  it("starts from what it is for, and is put at its site", async () => {
    vi.spyOn(workspacesApi, "idRule").mockResolvedValue({ prefix: "", case: "lower", separator: "-" } as never);
    vi.spyOn(workspacesApi, "suggestId").mockResolvedValue({ id: "servizi-it", base: "servizi-it", taken: false } as never);
    vi.spyOn(workspacesApi, "listMine").mockResolvedValue([{ id: "lnf", name: "LNF", role: "site" }] as never);
    const create = vi.spyOn(workspacesApi, "create").mockResolvedValue({ id: "servizi-it" } as never);
    const setSite = vi.spyOn(sitesApi, "setSite").mockResolvedValue({} as never);
    renderWith(<NewWorkspace />, { path: "/admin/new-workspace" });
    fireEvent.change(screen.getByPlaceholderText(/Divisione Acceleratori/), { target: { value: "Servizi IT" } });
    fireEvent.click(screen.getByRole("radio", { name: /IT services/ }));
    expect(screen.getByText(/Packages: it/)).toBeInTheDocument();
    fireEvent.change(await screen.findByLabelText("Site"), { target: { value: "lnf" } });
    await waitFor(() => expect(screen.getByRole("button", { name: "Create workspace" })).toBeEnabled());
    fireEvent.click(screen.getByRole("button", { name: "Create workspace" }));
    await waitFor(() => expect(create).toHaveBeenCalledWith("Servizi IT", undefined, ["it"], undefined));
    await waitFor(() => expect(setSite).toHaveBeenCalledWith("servizi-it", "lnf", true));
  });
});
