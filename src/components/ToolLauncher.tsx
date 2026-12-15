import { useMemo, useState } from "react";
import { create } from "zustand";
import { useAppPick } from "../store/appStore";
import { PLUGINS, PluginManifest, TOOL_GROUPS, togglePluginId } from "../plugins/registry";
import { findTools } from "../tools/find";
import Modal from "./Modal";
import Icon from "./Icon";
import { openSettingsTab } from "./settings/SettingsView";

// Every tool in one place, a tap away from any screen: the Tools button on the
// navigation rail and the + at the end of the switcher in the top bar open it.
// The tools stay switched off until a teacher wants them (Settings → Tools);
// here, opening one that is off switches it on first, so nothing is more than
// two taps away.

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
  const { userPrefs, setUserPrefs, openPlugin, openTools, showToast } = useAppPick(
    "userPrefs",
    "setUserPrefs",
    "openPlugin",
    "openTools",
    "showToast",
  );
  const [query, setQuery] = useState("");
  const groups = useMemo(() => findTools(GROUPS, query), [query]);
  const enabled = userPrefs.enabledPlugins;

  const launch = (p: PluginManifest) => {
    if (!enabled.includes(p.id)) {
      void setUserPrefs({ ...userPrefs, enabledPlugins: togglePluginId(enabled, p.id) });
      showToast(`${p.name} is switched on: Settings → Tools switches it off again`);
    }
    onClose();
    openPlugin(p.id);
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
              {g.tools.map((p) => {
                const on = enabled.includes(p.id);
                const running = on && openTools.includes(p.id);
                return (
                  <button
                    key={p.id}
                    className={`launcher-tool ${on ? "" : "off"}`}
                    onClick={() => launch(p)}
                    title={p.tagline}
                  >
                    <span className="launcher-icon" aria-hidden>
                      <Icon name={p.icon} size={24} />
                    </span>
                    <span className="launcher-name">{p.name}</span>
                    {running && <span className="launcher-badge running">Open</span>}
                    {!on && <span className="launcher-badge">Off</span>}
                  </button>
                );
              })}
            </div>
          </section>
        ))}
      </div>
      <div className="actions">
        <button
          className="text"
          onClick={() => {
            onClose();
            openSettingsTab("tools");
          }}
        >
          <Icon name="tune" size={18} /> Switch tools on or off in Settings
        </button>
        <div className="spacer" />
        <button onClick={onClose}>Close</button>
      </div>
    </Modal>
  );
}
