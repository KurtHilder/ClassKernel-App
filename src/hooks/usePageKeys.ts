import { useEffect, useRef } from "react";
import { letterKey } from "../lib/shortcuts";

/** What each letter does on a page; false or null while it can't (its button is disabled just now). */
export type PageKeys = Partial<Record<string, (() => void) | false | null>>;

/**
 * A page's single-letter shortcuts, while `active` (the page is on the screen,
 * not hidden behind a tool): a letter runs its action, unless it is typed into
 * a field, held down, pressed with Ctrl, Alt or ⌘, or a dialog is up (see
 * lib/shortcuts.ts). The shortcuts list (F1) names them.
 */
export function usePageKeys(active: boolean, keys: PageKeys): void {
  // The latest actions, so the listener needn't be added again on every render.
  const latest = useRef(keys);
  latest.current = keys;
  useEffect(() => {
    if (!active) return;
    const onKey = (e: KeyboardEvent) => {
      const letter = letterKey(e);
      const run = letter ? latest.current[letter] : null;
      if (!run) return;
      e.preventDefault();
      run();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [active]);
}
