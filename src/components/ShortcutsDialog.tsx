import { Fragment } from "react";
import { create } from "zustand";
import { Combo, SHORTCUT_GROUPS } from "../lib/shortcuts";
import Modal from "./Modal";

// Every keyboard shortcut on one screen: F1 (or ?) opens it from anywhere,
// teaching mode included, and so does Settings → General → Keyboard shortcuts.
// The keys themselves are listed in lib/shortcuts.ts.

export const useShortcutsList = create<{ open: boolean }>(() => ({ open: false }));

export function openShortcuts() {
  useShortcutsList.setState({ open: true });
}

export function closeShortcuts() {
  useShortcutsList.setState({ open: false });
}

export default function ShortcutsDialog() {
  const open = useShortcutsList((s) => s.open);
  if (!open) return null;
  return (
    <Modal title="Keyboard shortcuts" onClose={closeShortcuts} className="shortcuts-dialog">
      <p className="muted lead">
        Press <kbd>F1</kbd> or <kbd>?</kbd> on any screen to see this list. Single letters wait while you type in a box, so
        they never get in the way of a name or a mark.
      </p>
      {/* Scrolls on its own, between the words above and the Close button, and
          takes the focus first, so the arrow keys and Page Down scroll it. */}
      <div className="shortcut-scroll" tabIndex={0} role="region" aria-label="Every shortcut">
        <div className="shortcut-groups">
          {SHORTCUT_GROUPS.map((g) => (
            <section key={g.id} className="shortcut-group">
              <h3>{g.title}</h3>
              <p className="muted">{g.where}</p>
              <dl>
                {g.items.map((item) => (
                  <Fragment key={`${item.keys.map((c) => c.join("+")).join(" ")} ${item.does}`}>
                    <dt>
                      <Keys keys={item.keys} />
                    </dt>
                    <dd>{item.does}</dd>
                  </Fragment>
                ))}
              </dl>
            </section>
          ))}
        </div>
      </div>
      <div className="actions">
        <button className="primary" onClick={closeShortcuts}>
          Close
        </button>
      </div>
    </Modal>
  );
}

/** Ctrl+K as key caps; a choice of keys (F1 or ?) side by side, with a slash between. */
export function Keys({ keys }: { keys: readonly Combo[] }) {
  return (
    <>
      {keys.map((combo, i) => (
        <Fragment key={combo.join("+")}>
          {i > 0 && <span className="key-or"> / </span>}
          <span className="key-combo">
            {combo.map((key, j) => (
              <Fragment key={key}>
                {j > 0 && <span className="key-plus">+</span>}
                <kbd>{key}</kbd>
              </Fragment>
            ))}
          </span>
        </Fragment>
      ))}
    </>
  );
}
