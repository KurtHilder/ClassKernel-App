import { fmtDecimal, parseDecimal } from "../../lib/format";
import SavedInput from "./SavedInput";

/**
 * An assessment's weight, typed with a decimal comma or point. Saved as you
 * type whenever it reads as a number of 0 or more; leaving the box shows the
 * saved value again.
 */
export default function WeightInput({ value, onChange }: { value: number; onChange: (weight: number) => void }) {
  return (
    <SavedInput
      className="weight-input"
      inputMode="decimal"
      aria-label="Weight"
      saved={fmtDecimal(value)}
      onChange={(e) => {
        const w = parseDecimal(e.target.value);
        if (w >= 0) onChange(w);
      }}
    />
  );
}
