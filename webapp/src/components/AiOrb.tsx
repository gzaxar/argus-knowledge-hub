import { useEffect, useRef, useState } from "react";

/** The AI at work, shown the same way everywhere (GuidedEntry, Ask, the rack builder, document rework…): a
 * pulsing orb whose colour and motion say what it is doing, the words for it, and — after a few seconds — how long
 * it has been at it, so a long reading never looks like a page that froze.
 *
 * - `starting`  sending the request; a soft grey-indigo breath.
 * - `reading`   a photo, a file or a text being read; indigo, slow breathing with a turning sheen.
 * - `looking`   looking things up in ARGUS (Ask's tools); sky blue, rings rippling out.
 * - `thinking`  reasoning; violet, a quicker pulse.
 * - `writing`   the answer arriving; emerald, a light shimmer.
 * - `done` / `error`  still, with a mark.
 * A working state that lasts longer than `slowAfter` seconds turns amber and says it is still working: the model
 * is slow, not stuck. Reduced motion keeps the colours and drops the movement. */
export type AiOrbState = "starting" | "reading" | "looking" | "thinking" | "writing" | "done" | "error";

const WORKING: AiOrbState[] = ["starting", "reading", "looking", "thinking", "writing"];

const DEFAULT_LABEL: Record<AiOrbState, string> = {
  starting: "Starting",
  reading: "Reading",
  looking: "Looking it up",
  thinking: "Thinking",
  writing: "Writing",
  done: "Done",
  error: "It did not work",
};

function useElapsed(running: boolean): number {
  const started = useRef<number | null>(null);
  const [now, setNow] = useState(() => Date.now());
  if (running && started.current === null) started.current = Date.now();
  if (!running) started.current = null;
  useEffect(() => {
    if (!running) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [running]);
  return running && started.current !== null ? Math.max(0, Math.floor((now - started.current) / 1000)) : 0;
}

function clock(s: number): string {
  return s < 60 ? `${s} s` : `${Math.floor(s / 60)} min ${String(s % 60).padStart(2, "0")} s`;
}

export function AiOrb({
  state,
  label,
  hint,
  size = "sm",
  slowAfter = 20,
  className = "",
  testid,
}: {
  state: AiOrbState;
  /** What it is doing, in the page's words: "Reading the photo and your description". */
  label?: string;
  /** A line under it, e.g. "a whole rack can take a minute or two". */
  hint?: string;
  size?: "sm" | "md";
  /** Seconds after which a working state says it is still working. */
  slowAfter?: number;
  className?: string;
  testid?: string;
}) {
  const working = WORKING.includes(state);
  const elapsed = useElapsed(working);
  const slow = working && elapsed >= slowAfter;
  const shown = slow ? "slow" : state;
  const dot = size === "md" ? "h-5 w-5" : "h-3.5 w-3.5";
  return (
    <div role="status" aria-live="polite" data-testid={testid ?? "ai-orb"} data-state={shown}
         className={`flex items-start gap-2 ${size === "md" ? "text-sm" : "text-xs"} text-slate-600 ${className}`}>
      <span className={`ai-orb ai-orb--${shown} ${dot} mt-0.5 shrink-0`} aria-hidden="true">
        {state === "done" && <span className="ai-orb__mark">✓</span>}
        {state === "error" && <span className="ai-orb__mark">!</span>}
      </span>
      <span className="min-w-0">
        <span className={state === "error" ? "text-red-700" : ""}>
          {label ?? DEFAULT_LABEL[state]}
          {working ? "…" : ""}
        </span>
        {working && elapsed >= 3 && <span className="ml-1 tabular-nums text-slate-400">{clock(elapsed)}</span>}
        {slow && <span className="block text-amber-700">Still working — the model is slow, not stuck.</span>}
        {hint && <span className="block text-slate-400">{hint}</span>}
      </span>
    </div>
  );
}

/** The orb while `active`, nothing otherwise: for a button's pending request. */
export function AiWorking({ active, ...rest }: { active: boolean } & Parameters<typeof AiOrb>[0]) {
  return active ? <AiOrb {...rest} /> : null;
}
