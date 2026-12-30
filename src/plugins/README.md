# Plugins

A plugin is an extra teaching tool that **ships with the app but is off until a
teacher switches it on** in *Settings → Tools*. Enabled plugins appear as
cards in a **Tools** section on the Home page and in the expanded navigation
drawer; nothing else about the app changes when one is off.

Teachers only ever see the word **tool**. "Plugin" is the name in the code and
in the saved settings (`plugins_enabled`), and stays there so existing settings
keep working.

## The shape of a plugin

**An ordinary React view, compiled into the app and loaded on demand.** It gets
the app's stylesheet, the app's store, and the same audited Rust file commands
as every other view.

> **Why not a standalone HTML page in an iframe?** That was the first design and
> it does not survive contact with the desktop build. The app ships a strict
> CSP (`default-src 'self'` — see `src-tauri/tauri.conf.json`), so the inline
> `<script>` that a self-contained HTML tool is made of never runs: the page
> loads, renders its controls, and sits there dead. Loosening the CSP to fix one
> tool would weaken the whole app, and a sandboxed frame can't reach the file
> commands anyway. Porting the tool to a component costs an afternoon and gets
> the app's look, its save dialog and its tests for free.

## Writing one

Put it in `src/plugins/<your-plugin>/` and export a default component that takes
no props:

```tsx
export default function MyTool() {
  return <div className="panel">…</div>;
}
```

Conventions worth keeping to:

- **Split the logic out of the component.** The graph paper keeps its geometry
  in `drawing.ts`, the plotter its fitting in `plot.ts`, the motion builder its
  kinematics in `motion.ts` — with only the UI in the `.tsx`, so the maths is
  unit-tested in Node without a browser. It also lets a test assert the physics
  rather than the pixels: the motion graphs are checked by differentiating the
  position numerically and integrating the velocity back.
- **Reach for the shared modules** before writing your own: `png.ts` turns a
  canvas into a 300 dpi PNG tagged so Word inserts it at its true size,
  `numbers.ts` writes values the way a South African classroom does (decimal
  comma, significant figures, superscript exponents), and
  `shared/FlipDigits.tsx` is the split-flap display the timer and the clock
  share.
- **Don't let two files differ only in case.** `GraphPaper.tsx` beside a
  `graphPaper.ts` builds here and fails on Windows, where they are the same
  name. A test in `registry.test.ts` guards the whole of `src/` against it.
- **Use the app's classes** — `panel`, `row`, `muted`, `primary`, `small` — so
  the tool looks like the rest of ClassKernel rather than a foreign page.
- **Styles of your own go in a `.css` beside the view**, imported from it
  (`import "./clock.css"`). Vite puts it in the plugin's chunk, so it costs
  nothing until the plugin is opened. Prefix the class names with the plugin's.
- **State that must outlive the tool goes in a store.** In the desktop app an
  open tool stays mounted, hidden, while the teacher is on the classroom pages
  or another tool (`src/lib/toolSwitch.ts`), so its `useState` is kept until
  the tool is closed from the switcher, or the app closes. On the tools website
  a tool unmounts when the teacher goes back to the front page. The
  test timer and the stopwatch keep theirs in a small zustand store in their own
  folder (`timerStore.ts`, `stopwatchStore.ts`), so a countdown or a timing
  carries on in the background. Store timestamps rather than counting ticks —
  the elapsed time is then worked out from `Date.now()` and can't drift.

## Registering it

Add an entry to `PLUGINS` in `registry.ts`:

```ts
{
  id: "graph-paper",              // stable — it is written into settings.csv
  name: "Graph Paper",
  tagline: "Printable axes and grids",       // a short plain phrase, no full stop
  description: "…what it does, and what it saves.",
  icon: "grid_on",                // a Material Symbol from components/Icon.tsx
  load: () => import("./graph-paper/GraphPaper").then((m) => m.default),
}
```

That is the whole registration. (`fullToolbox: true` keeps a tool off this
repository's own tools website: ClassKernel Science, the site many of the tools
come from, has it behind a password, and this one has none.) `load` is a dynamic import, so each plugin sits
in its own chunk and costs nothing until it is opened.

Never change an `id` after release: the enabled list in `settings.csv` is keyed
by it, so a rename reads as "switched off" on every machine that had it on.

## Saving files

Use the host helper rather than reaching for the filesystem yourself. It opens
the native *save as* dialog on the desktop and falls back to a browser download
in demo mode, and it never throws:

```ts
import { savePluginFile } from "../host";

const outcome = await savePluginFile({
  name: "graph_paper_10x8.png",   // suggested file name
  extension: "png",               // for the dialog's file filter
  label: "PNG image",             // human name for that filter
  bytes,                          // Uint8Array
});
// outcome.ok      → true when the file was written
// outcome.message → "Saved to …", "Save cancelled", or the error
```

- **Keys on the whole window are for the tool in front only.** A hidden tool is
  still mounted, so a `keydown` listener on `window` would still hear the keys
  pressed on the Lesson page or in another tool. Check `useToolActive()` (from
  `shared/toolActive.ts`) first, as the stopwatch, the circuit builder, the quiz
  and the step keys (`useStepKeys`) do. Listeners that only run while the tool
  is shown to the class need nothing: the class view covers the switcher.
- **Animation stands still while the tool is hidden.** An animation loop
  (`requestAnimationFrame`) or a ticking timer (`setInterval`) in a hidden tool
  would keep the computer busy for nothing. Leave it out while `useToolActive()`
  is false: `if (!inFront) return;` at the top of the effect, with `inFront` in
  its dependencies, as every simulation's loop does. Anything the loop must carry
  across the pause belongs in a ref or the tool's store, not in the effect, so it
  carries on from where it was when the tool is back (see the slope's
  `runClock`). Time that is measured, not simulated, keeps going by the clock: the
  stopwatch works out its time from when it started, so it is right again the
  moment it is shown. On the tools website a tool is always in front.
- **A sensor or the microphone stops when the tool is hidden** (`useSensor` in
  `shared/SensorKit.tsx`, the Pitch Meter). The noise meter is the exception: it
  goes on as a pop-up that says it is listening.
- **What is typed or measured goes through `useKept`** (`shared/useKept.ts`),
  under the tool's id: a tool closed from the switcher and opened again is as it
  was left, until the app closes. Give such a tool a **Reset**.
- **Show to class opens teacher mode** in a simulation (`shared/TeacherMode.tsx`):
  hand it the tool's own canvases, readouts, controls and buttons. It covers the
  switcher, holds the app's keys and lets the tool's own (Space, ← and →) through.
- **Space presses the run button.** Spread `SPACE_RUNS` (from
  `shared/spaceRuns.ts`) on a simulation's main button — Run / Pause, Drop it,
  Open tap — and Space presses it while the tool is in front, in its class view
  too; the frame every tool sits in (`PluginPane`) does the listening. Don't
  mark a button in a tool that has its own Space key (the stopwatch, the quiz),
  or both would answer. The app's other keys, and the list F1 shows, are in
  `src/lib/shortcuts.ts`; a single-letter key a tool adds belongs in that list
  too, so the shortcuts list and the user guide name it.
- **Measure your box again on a `resize`.** A hidden tool's box has no size; when
  it comes back to the front, the app sends `resize` so a canvas sized to its
  box can measure again (a `ResizeObserver` sees the change by itself).
- **Explain the settings in grey notes** (`<p className="muted sim-note">`, or
  the tool's own note class) under the setting they explain, and add the tool's
  id to `EXPLAINED_TOOLS` in `shared/explanations.tsx`: the top bar's
  **Explanations** switch then hides them for a teacher who knows the tool. A
  note that reports something the teacher did needs an exception in
  `shared/explanations.css`. A simulation laid out like the others (two columns,
  a memo, **Show to class**) also gets its classes added to
  `shared/simulations.css`, so its pictures fit the window.

## What the app does around your view

- **Lazy loading** with a "Loading …" fallback while the chunk arrives.
- **An error boundary** per plugin: a crash shows a message inside the pane
  instead of blanking the app mid-lesson.
- **Keeping it open** in the background, hidden, until it is closed from the
  switcher in the top bar (see above).
- **The top app bar** — a back arrow to the classroom page the teacher came
  from, the tool's name, the switcher between the classroom and the open
  tools, the **Explanations** switch for a simulation, and the class menu on
  the right. A tool that works on the open class reads it from
  the store and follows that menu; it doesn't need a class picker of its own.
  Your component gets the rest of the pane; it is laid out with `height: 100%`
  available, so a two-column tool can fill it.

## Where the pieces live

| File | What it does |
| --- | --- |
| `registry.ts` | The catalogue: one manifest per plugin. |
| `host.ts` | The save helper (native dialog / download). |
| `png.ts` | Canvas → 300 dpi PNG, and the millimetre conversion. |
| `numbers.ts` | Classroom number formatting. |
| `scale.ts` | Axis scales on round values, and their tick labels. |
| `shared/FlipDigits.tsx` | The split-flap digits the timer and the clock share (styles in `shared/flip-digits.css`). |
| `shared/canvas.ts` | Sizing a canvas to its box, the print canvas, lines, arrows, text with subscripts, and a seeded random-number generator — for the simulations. |
| `shared/graph.ts` | Graph axes the way a paper draws them (arrows, the x-axis through zero, labels with units) and plotting on them. |
| `shared/SimControls.tsx` | The simulations' number fields (decimal comma, optional slider) and memo layout; styles and the shared two-pane layout in `shared/sim-controls.css`. |
| `shared/TimeControls.tsx`, `shared/timeSteps.ts` | The time under a simulation's pictures, to choose a moment (a step back, a slider, a step on, the step size; the ← and → keys) and the step arithmetic — for the collisions, the magnet drop, the trampoline, the wave machine and the motor (styles in `shared/time-controls.css`). |
| `shared/toolActive.ts` | Whether a tool is the one in front (`useToolActive`): a hidden tool leaves the window's keys alone and its animation stands still. |
| `shared/spaceRuns.ts` | Space for a simulation's run button (`SPACE_RUNS`, and `useSpaceRuns` for the frame around every tool). |
| `shared/explanations.tsx` | The **Explanations** switch and the list of simulations it applies to (`shared/explanations.css` hides the notes). |
| `shared/simulations.css` | How the simulations fit each screen: each picture no taller than the window, the readings big enough for the back of the room. |
| `shared/TeacherMode.tsx`, `shared/teacher-layout.ts` | Teacher mode: the picture, a live graph, big readings and sliders, in two layouts (styles in `shared/teacher-mode.css`). |
| `shared/useKept.ts` | What is typed into a tool, kept until the app closes. |
| `shared/useRedraw.ts` | Draw only when something has changed. |
| `shared/SensorKit.tsx`, `shared/sensors.ts`, `shared/qr.ts` | The phone-sensor tools: starting and stopping a sensor, and the QR code that opens the tool on ClassKernel Science on a phone. |
| `shared/tool-layout.css` | The two-pane layout the graph tools and the noise meter share: controls left, sheet right. |
| `src/components/TimerMini.tsx` | The test timer's corner pop-up — the one plugin with a piece outside the plugin pane. |
| `src/components/PluginView.tsx` | Lazy loading, the error boundary, the deck of open tools (`ToolDeck`), and Space for the tool in front. |
| `src/components/AppSwitcher.tsx`, `src/lib/toolSwitch.ts` | The switcher in the top bar, and which tools are open, in what order (Ctrl+Tab, closing the one used longest ago). |
| `src/components/ToolLauncher.tsx` | The **Tools** list of every tool, from the navigation rail, Home and the switcher's **+**. |
| `src/components/settings/PluginSettings.tsx` | The Tools tab in Settings, where they are switched on. |
| `src/components/HomeView.tsx` | The Tools section listing the enabled ones. |
| `settings.csv` (`plugins_enabled`) | The teacher's choice, as a `;`-separated list of ids. |
