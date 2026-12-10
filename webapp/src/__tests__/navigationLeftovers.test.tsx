import { fireEvent, screen } from "@testing-library/react";
import { Link } from "react-router-dom";
import { describe, expect, it } from "vitest";
import { WorkspaceSwitcher } from "../components/WorkspaceSwitcher";
import { NotFound } from "../pages/NotFound";
import { renderWith } from "../test/render";

describe("an address with no page", () => {
  it("says so, instead of an empty screen", () => {
    renderWith(<NotFound />, { path: "/no-such-page" });
    expect(screen.getByTestId("not-found")).toHaveTextContent("There is no page at /no-such-page");
    expect(screen.getByRole("link", { name: "Back to the cockpit" })).toHaveAttribute("href", "/");
  });
});

describe("the workspace switcher", () => {
  const openIt = () => {
    fireEvent.click(screen.getByRole("button", { name: /Change workspace/ }));
    expect(screen.getByRole("button", { name: /Change workspace/ })).toHaveAttribute("aria-expanded", "true");
  };
  const closed = () => expect(screen.getByRole("button", { name: /Change workspace/ })).toHaveAttribute("aria-expanded", "false");

  it("closes with Esc", () => {
    renderWith(<WorkspaceSwitcher />);
    openIt();
    fireEvent.keyDown(window, { key: "Escape" });
    closed();
  });

  it("closes on a click elsewhere, and when the page changes", () => {
    renderWith(<><WorkspaceSwitcher /><Link to="/assets/search">Assets</Link><p>elsewhere</p></>);
    openIt();
    fireEvent.mouseDown(screen.getByText("elsewhere"));
    closed();
    openIt();
    fireEvent.click(screen.getByRole("link", { name: "Assets" }));
    closed();
  });
});
