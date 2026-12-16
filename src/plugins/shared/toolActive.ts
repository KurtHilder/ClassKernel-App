import { createContext, useContext } from "react";

// In the desktop app a tool stays open behind the classroom pages and the
// other tools (src/lib/toolSwitch.ts), hidden but still mounted, so it is just
// as it was left when the teacher comes back to it. A hidden tool must not
// answer the keyboard: a tool that listens on the whole window for its keys
// (the stopwatch's Space, the circuit builder's Delete, the step keys) checks
// this first. Nor should it keep the computer busy: the simulations' animation
// loops, the clock's ticking and the titration's open tap wait until it is back
// in front. Everywhere else (the tools website, a test) a tool is always in front.

/** Whether this tool is the one in front. */
export const ToolActiveContext = createContext(true);

/** Whether this tool is the one in front: keys on the whole window are only for it then, and it animates. */
export function useToolActive(): boolean {
  return useContext(ToolActiveContext);
}
