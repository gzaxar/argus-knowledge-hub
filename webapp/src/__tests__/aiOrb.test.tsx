import { act, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AiOrb, AiWorking } from "../components/AiOrb";

afterEach(() => vi.useRealTimers());

describe("the AI at work", () => {
  it("says what it is doing, how long it has been at it, and that a slow model is not stuck", () => {
    vi.useFakeTimers();
    render(<AiOrb state="reading" label="Reading the photo" slowAfter={20} />);
    const orb = screen.getByRole("status");
    expect(orb).toHaveAttribute("data-state", "reading");
    expect(orb).toHaveTextContent("Reading the photo…");
    expect(orb).not.toHaveTextContent(/\d+ s/);                    // no clock for a quick answer
    act(() => { vi.advanceTimersByTime(5000); });
    expect(orb).toHaveTextContent("5 s");
    act(() => { vi.advanceTimersByTime(20000); });
    expect(orb).toHaveAttribute("data-state", "slow");
    expect(orb).toHaveTextContent("Still working — the model is slow, not stuck.");
    act(() => { vi.advanceTimersByTime(60000); });
    expect(orb).toHaveTextContent("1 min 25 s");
  });

  it("has a look of its own for each state, and none while nothing runs", () => {
    const { rerender } = render(<AiOrb state="looking" />);
    expect(screen.getByRole("status")).toHaveTextContent("Looking it up…");
    rerender(<AiOrb state="error" label="The photo could not be read" />);
    expect(screen.getByRole("status")).toHaveAttribute("data-state", "error");
    expect(screen.getByRole("status")).not.toHaveTextContent("…");
    rerender(<AiWorking active={false} state="thinking" />);
    expect(screen.queryByRole("status")).toBeNull();
  });
});
