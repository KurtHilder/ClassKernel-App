import { useApp, useAppPick } from "../store/appStore";
import { PluginManifest, togglePin } from "../plugins/registry";
import Icon from "./Icon";

/** Keeps a tool on Home, or takes it off. `withUndo`: on Home itself, where the tool's card goes at once. */
export default function PinButton({ tool, withUndo = false }: { tool: PluginManifest; withUndo?: boolean }) {
  const { userPrefs, setUserPrefs, showToast } = useAppPick("userPrefs", "setUserPrefs", "showToast");
  const pinned = userPrefs.pinnedTools.includes(tool.id);

  const toggle = () => {
    void setUserPrefs({ ...userPrefs, pinnedTools: togglePin(userPrefs.pinnedTools, tool.id) });
    if (!pinned || !withUndo) return;
    showToast(`${tool.name} is off Home. It's still under All tools.`, {
      label: "Undo",
      run: () => {
        const now = useApp.getState().userPrefs;
        if (!now.pinnedTools.includes(tool.id)) void setUserPrefs({ ...now, pinnedTools: togglePin(now.pinnedTools, tool.id) });
      },
    });
  };

  return (
    <button
      className={`icon-btn pin-btn ${pinned ? "on" : ""}`}
      onClick={toggle}
      aria-pressed={pinned}
      aria-label={`Keep ${tool.name} on Home`}
      title={pinned ? "Take it off Home" : "Keep it on Home"}
    >
      <Icon name="keep" filled={pinned} size={22} />
    </button>
  );
}
