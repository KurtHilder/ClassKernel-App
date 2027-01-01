import { useMemo, useState } from "react";
import { create } from "zustand";
import { useAppPick } from "../store/appStore";
import { leaveField } from "../lib/shortcuts";
import { PLUGINS, PluginManifest, TOOL_GROUPS } from "../plugins/registry";
import { findTools } from "../tools/find";
import Modal from "./Modal";
import Icon from "./Icon";
import PinButton from "./PinButton";

// Every tool in one place, a tap away from any screen: the Tools button on the
// navigation rail, All tools on Home and the + at the end of the switcher in the
// top bar open it. A tap opens a tool, so nothing is more than two taps away;
// the pin beside it keeps it on Home.

export const useToolLauncher = create<{ open: boolean }>(() => ({ open: false }));

/** Open the tools list (the rail's Tools button, the switcher's +). */
export function openToolLauncher() {
  useToolLauncher.setState({ open: true });
}

export default function ToolLauncher() {
  const open = useToolLauncher((s) => s.open);
  if (!open) return null;
  return <LauncherDialog onClose={() => useToolLauncher.setState({ open: false })} />;
}

const GROUPS = TOOL_GROUPS.map((g) => ({ ...g, tools: PLUGINS.filter((p) => p.group === g.id) })).filter(
  (g) => g.tools.length > 0,
);

function LauncherDialog({ onClose }: { onClose: () => void }) {
  const { openPlugin, openTools } = useAppPick("openPlugin", "openTools");
  const [query, setQuery] = useState("");
  const groups = useMemo(() => findTools(GROUPS, query), [query]);

  const launch = (p: PluginManifest) => {
    onClose();
    openPlugin(p.id);
    // The closing list hands the focus back to the button that opened it. There,
    // Space would open the list again rather than run the tool.
    setTimeout(leaveField);
  };

  return (
    <Modal title="Tools" onClose={onClose} className="tool-launcher">
      <div className="launcher-search">
        <Icon name="search" size={20} />
        <input
          type="search"
          autoFocus
          placeholder="Find a tool (titration, graph, timer…)"
          aria-label="Find a tool"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            // Enter opens the first tool found.
            const first = groups[0]?.tools[0];
            if (e.key === "Enter" && first) {
              e.preventDefault();
              launch(first);
            }
          }}
        />
      </div>
      <div className="launcher-groups">
        {groups.length === 0 && <p className="muted">No tool matches “{query.trim()}”.</p>}
        {groups.map((g) => (
          <section key={g.id} className="launcher-group" aria-label={g.name}>
            <h3>{g.name}</h3>
            <div className="launcher-grid">
              {g.tools.map((p) => (
                <div key={p.id} className="launcher-tool">
                  <button className="tool-open" onClick={() => launch(p)} title={p.tagline}>
                    <span className="launcher-icon" aria-hidden>
                      <Icon name={p.icon} size={22} />
                    </span>
                    <span className="launcher-name">{p.name}</span>
                    {openTools.includes(p.id) && <span className="tool-running">Open</span>}
                  </button>
                  <PinButton tool={p} />
                </div>
              ))}
            </div>
          </section>
        ))}
      </div>
      <div className="actions">
        <span className="launcher-hint muted">
          <Icon name="keep" filled size={18} /> A pinned tool stays on Home.
        </span>
        <div className="spacer" />
        <button onClick={onClose}>Close</button>
      </div>
    </Modal>
  );
}
