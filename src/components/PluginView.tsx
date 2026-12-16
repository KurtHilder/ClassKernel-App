import { Component, ReactNode, RefObject, Suspense, lazy, memo, useEffect, useMemo, useRef } from "react";
import { useAppPick } from "../store/appStore";
import { PluginManifest, enabledPlugins, pluginById } from "../plugins/registry";
import { ToolActiveContext, useToolActive } from "../plugins/shared/toolActive";
import { useSpaceRuns } from "../plugins/shared/spaceRuns";
import Icon from "./Icon";
// How the simulations fit each screen, after the app's own styles.
import "../plugins/shared/simulations.css";

/**
 * Keeps a broken plugin to itself. Without this, one bad render would blank the
 * whole app mid-lesson; with it, the teacher gets a message and the rest of
 * ClassKernel carries on.
 */
class PluginBoundary extends Component<{ name: string; children: ReactNode }, { error: Error | null }> {
  state: { error: Error | null } = { error: null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidCatch(error: Error) {
    console.error("Plugin crashed", error);
  }

  render() {
    if (this.state.error) {
      return (
        <div className="panel muted">
          <b>{this.props.name}</b> stopped working: {this.state.error.message}. Everything else in ClassKernel is
          unaffected — switch the tool off under Settings → Tools if it keeps happening.
        </div>
      );
    }
    return this.props.children;
  }
}

/**
 * The open tools, each kept running in its own pane (see lib/toolSwitch.ts):
 * the one in front is shown, the others are hidden but keep their state —
 * a simulation part-way through, a half-built circuit, the timer — until the
 * teacher closes them from the switcher in the top bar.
 *
 * Plugins are compiled into the app rather than loaded from disk: they are
 * ordinary views, styled like the rest of ClassKernel, and they save files
 * through the same Rust commands (see src/plugins/host.ts).
 */
export function ToolDeck({ hidden }: { hidden?: boolean }) {
  const { view, activePlugin, openTools, userPrefs } = useAppPick("view", "activePlugin", "openTools", "userPrefs");
  const on = enabledPlugins(userPrefs.enabledPlugins);
  // A tool switched off while open is closed with it.
  const open = openTools.map((id) => on.find((p) => p.id === id)).filter((p): p is PluginManifest => !!p);
  const front = !hidden && view === "plugin" ? activePlugin : null;

  // A tool's pictures are sized to their box, which has no size while hidden:
  // once one is back in front, let it measure again.
  useEffect(() => {
    if (!front) return;
    const raf = requestAnimationFrame(() => window.dispatchEvent(new Event("resize")));
    return () => cancelAnimationFrame(raf);
  }, [front]);

  return (
    <>
      {open.map((p) => (
        <div key={p.id} className="tool-pane" hidden={p.id !== front} data-tool={p.id}>
          <ToolActiveContext.Provider value={p.id === front}>
            <PluginPane plugin={p} />
          </ToolActiveContext.Provider>
        </div>
      ))}
      {front && !open.some((p) => p.id === front) && <ToolUnavailable />}
    </>
  );
}

/** In place of a tool that is switched off, or not in this version. */
function ToolUnavailable() {
  const { activePlugin, goToClassroom, setView } = useAppPick("activePlugin", "goToClassroom", "setView");
  const plugin = activePlugin ? pluginById(activePlugin) : undefined;
  return (
    <div>
      <div className="panel muted">
        {plugin
          ? `"${plugin.name}" is switched off. Turn it back on under Settings → Tools.`
          : "That tool isn't part of this version of the app."}
        <div className="row button-row">
          <button onClick={goToClassroom}>
            <Icon name="arrow_back" size={20} /> Back
          </button>
          <button onClick={() => setView("settings")}>Open Settings</button>
        </div>
      </div>
    </div>
  );
}

// The app bar above carries the plugin's name, the switcher and the way back
// to the classroom. Also used by the tools website, which shows one tool at a time.
// Memoised: switching tools re-renders only the two whose place changes (through
// useToolActive), not every tool open behind them.
export const PluginPane = memo(function PluginPane({ plugin }: { plugin: PluginManifest }) {
  // lazy() wants a module; the manifest hands back the component itself.
  const View = useMemo(() => lazy(() => plugin.load().then((c) => ({ default: c }))), [plugin]);
  const box = useRef<HTMLDivElement>(null);

  return (
    <div className="plugin-view" ref={box}>
      <SpaceRuns box={box} />
      <div className="plugin-body">
        <PluginBoundary name={plugin.name}>
          <Suspense fallback={<div className="plugin-loading muted">Loading {plugin.name}…</div>}>
            <View />
          </Suspense>
        </PluginBoundary>
      </div>
    </div>
  );
});

/**
 * Space presses the tool's run button while it is in front (see
 * plugins/shared/spaceRuns.ts). On its own, so bringing a tool to the front
 * re-renders this, not the whole tool.
 */
function SpaceRuns({ box }: { box: RefObject<HTMLDivElement | null> }) {
  useSpaceRuns(box, useToolActive());
  return null;
}
