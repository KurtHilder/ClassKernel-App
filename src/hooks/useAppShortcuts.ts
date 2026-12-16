import { useEffect } from "react";
import { useApp } from "../store/appStore";
import { PAGE_KEYS, classViewUp, isTyping, overlayUp } from "../lib/shortcuts";
import { openToolLauncher } from "../components/ToolLauncher";
import { closeShortcuts, openShortcuts, useShortcutsList } from "../components/ShortcutsDialog";
import { toggleClassMenu } from "../components/ClassPicker";

/** The toasts whose button takes a change back (not Update or OK). */
const UNDO_LABELS = new Set(["Undo", "Restore"]);

/**
 * The keys that work on every screen of the app (the shortcuts list has them
 * all, see lib/shortcuts.ts):
 *
 *   F1 or ?      the shortcuts list, from anywhere (teaching mode too)
 *   Alt+1 … 9    the pages on the navigation rail, then Settings
 *   Ctrl+K       the tools list
 *   Ctrl+O       the class menu
 *   Ctrl+Tab     back to whatever was in front before, like Alt+Tab between apps
 *   Ctrl+W       close the tool in front
 *   Ctrl+Z       the toast's Undo, while one is showing
 *
 * A dialog has the keys to itself. Teaching mode keeps to the lesson, so only
 * the list and Ctrl+Z answer there; a tool shown to the class keeps the screen
 * until Esc (or ✕) hands it back.
 */
export function useAppShortcuts(): void {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing || e.metaKey) return;
      const app = useApp.getState();
      // Not before the data is open (the first-run and waiting screens).
      if (!app.booted || !app.dataDir) return;
      const key = e.key.toLowerCase();

      // The list opens over anything but another dialog, and the same key closes it.
      if (!e.ctrlKey && !e.altKey && (e.key === "F1" || (e.key === "?" && !isTyping(e.target)))) {
        if (useShortcutsList.getState().open) closeShortcuts();
        else if (overlayUp()) return;
        else openShortcuts();
        e.preventDefault();
        return;
      }
      if (overlayUp()) return;

      // Ctrl+Z presses the toast's Undo, unless a box has the key (to undo its
      // own typing) or a tool does (the circuit builder has its own undo).
      if (e.ctrlKey && !e.altKey && !e.shiftKey && key === "z") {
        const { toast } = app;
        if (!toast?.onAction || !UNDO_LABELS.has(toast.actionLabel ?? "")) return;
        if (isTyping(e.target) || (app.view === "plugin" && !app.focusMode)) return;
        e.preventDefault();
        toast.onAction();
        useApp.setState({ toast: null });
        return;
      }

      // The rest move about the app: teaching mode leaves them be, and a tool
      // shown to the class keeps the screen.
      if (app.focusMode || classViewUp()) return;

      // Alt with the number keys along the top (Alt with the number pad types a character in Windows).
      if (e.altKey && !e.ctrlKey && /^Digit[1-9]$/.test(e.code)) {
        e.preventDefault();
        leaveField();
        app.setView(PAGE_KEYS[Number(e.code.slice(5)) - 1].view);
        return;
      }
      if (!e.ctrlKey || e.altKey) return;
      if (key === "tab") {
        // With Shift too: back to the screen before is the same either way.
        e.preventDefault();
        leaveField();
        app.switchBack();
      } else if (e.shiftKey) {
        return;
      } else if (key === "k") {
        e.preventDefault();
        openToolLauncher();
      } else if (key === "o") {
        e.preventDefault();
        toggleClassMenu();
      } else if (key === "w" && app.view === "plugin" && app.activePlugin) {
        e.preventDefault();
        leaveField();
        app.closeTool(app.activePlugin);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
}

/**
 * A box being typed in is finished with first, as a click elsewhere would
 * finish it: its change is kept, and the focus doesn't stay behind in a page
 * that is no longer on the screen.
 */
function leaveField() {
  const at = document.activeElement;
  if (at instanceof HTMLElement && at !== document.body) at.blur();
}
