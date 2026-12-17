import { RefObject, useEffect } from "react";
import { isTyping, overlayUp } from "../../lib/shortcuts";

// Space runs and pauses a simulation, as it starts and pauses the stopwatch.
// A tool marks its run button (Run / Pause, Drop it, Open tap, Light on…)
// with these props; the frame every tool sits in (PluginPane) does the rest,
// in the app and on the tools website alike.

/** On a tool's run button: Space presses it, and the tooltip says so. */
export const SPACE_RUNS = { "aria-keyshortcuts": "Space", title: "Or press Space" } as const;

/** Controls that Space presses itself, when they were reached with the keyboard. */
const SPACE_CONTROLS =
  "button, summary, select, a[href], input[type='checkbox'], input[type='radio'], [role='button'], [role='checkbox'], [role='radio'], [role='switch'], [role='tab'], [role='menuitem'], [role='option']";

/**
 * Space presses the run button of the tool in `box`: the first one marked
 * SPACE_RUNS that is on the screen and can be pressed (in a Show to class
 * view, its copy there). Only while `on` (the tool is in front); not while
 * typing or a dialog is up, nor on a control reached with Tab, which Space
 * presses as it always does. A button clicked a moment ago keeps the focus but
 * not the key: Space still runs and pauses, as on the stopwatch. A tool with
 * keys of its own for Space (the stopwatch, the quiz) marks no button.
 */
export function useSpaceRuns(box: RefObject<HTMLElement | null>, on: boolean): void {
  useEffect(() => {
    if (!on) return;
    // A press taken here, so its release doesn't press the focused button too.
    let taken = false;
    const runButton = () =>
      [...(box.current?.querySelectorAll<HTMLButtonElement>('button[aria-keyshortcuts~="Space"]') ?? [])].find(
        (b) => !b.disabled && b.getClientRects().length > 0,
      );
    const onDown = (e: KeyboardEvent) => {
      if (e.key !== " " || e.ctrlKey || e.altKey || e.metaKey || e.shiftKey || e.defaultPrevented) return;
      const at = e.target;
      if (isTyping(at) || overlayUp()) return;
      if (at instanceof Element && at.matches(":focus-visible") && at.closest(SPACE_CONTROLS)) return;
      const button = runButton();
      if (!button) return;
      e.preventDefault();
      taken = true;
      if (!e.repeat) button.click();
    };
    const onUp = (e: KeyboardEvent) => {
      if (e.key !== " " || !taken) return;
      taken = false;
      e.preventDefault();
    };
    window.addEventListener("keydown", onDown);
    window.addEventListener("keyup", onUp);
    return () => {
      window.removeEventListener("keydown", onDown);
      window.removeEventListener("keyup", onUp);
    };
  }, [box, on]);
}
