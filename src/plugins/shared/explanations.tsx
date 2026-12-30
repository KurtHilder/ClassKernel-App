import { create } from "zustand";
import Icon from "../../components/Icon";
import "./explanations.css";

// The Explanations switch in the top bar: the grey notes under a simulation's
// settings that explain them, shown or hidden in every simulation at once, and
// remembered on this computer. The notes stay in the tools' own code;
// explanations.css hides them by the tools' class names while the shell
// around them (the app, the tools website) carries the class `no-explain`.

/** The simulations with explanations under their settings: the switch is in the top bar while one is open. */
export const EXPLAINED_TOOLS: ReadonlySet<string> = new Set([
  "slope-simulator",
  "collisions",
  "trampoline",
  "generator",
  "dc-motor",
  "induction",
  "circuit-builder",
  "photoelectric",
  "fields",
  "reaction-rates",
  "chemical-equilibrium",
  "titration",
  "galvanic-cell",
  "electrolytic-cell",
  "particle-model",
  "limiting-reactants",
  "gas-laws",
  "molecular-shape",
  "energy-track",
  "refraction",
  "wave-machine",
]);

const KEY = "classkernel.explanations";

function shownAtFirst(): boolean {
  try {
    return localStorage.getItem(KEY) !== "hidden";
  } catch {
    return true;
  }
}

interface ExplanationsState {
  shown: boolean;
  setShown(shown: boolean): void;
}

/** Whether the explanations are shown (they are, until the switch is turned off), and the way to change it. */
export const useExplanations = create<ExplanationsState>((set) => ({
  shown: shownAtFirst(),
  setShown(shown) {
    set({ shown });
    try {
      if (shown) localStorage.removeItem(KEY);
      else localStorage.setItem(KEY, "hidden");
    } catch {
      // Not remembered on this computer; it still works until the app closes.
    }
  },
}));

/** The switch: a pill with the word and an on/off track. */
export function ExplanationsSwitch({ onChange }: { onChange?: (shown: boolean) => void }) {
  const { shown, setShown } = useExplanations();
  return (
    <button
      type="button"
      className="explain-switch"
      role="switch"
      aria-checked={shown}
      aria-label="Explanations"
      title={shown ? "Hide the explanations under the settings" : "Show the explanations under the settings"}
      onClick={() => {
        setShown(!shown);
        onChange?.(!shown);
      }}
    >
      <Icon name="info" size={20} />
      <span className="explain-switch-word">Explanations</span>
      <span className="explain-switch-track" aria-hidden>
        <span className="explain-switch-knob" />
      </span>
    </button>
  );
}
