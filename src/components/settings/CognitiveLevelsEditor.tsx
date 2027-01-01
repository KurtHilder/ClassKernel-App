import { useAppPick } from "../../store/appStore";
import { CognitiveLevel } from "../../lib/types";
import Icon from "../Icon";

/** Settings › Cognitive levels: what a question can be tagged with, for every class (cognitive_levels.csv). */
export default function CognitiveLevelsEditor() {
  const { cognitiveLevels: levels, setCognitiveLevels } = useAppPick("cognitiveLevels", "setCognitiveLevels");
  const update = (i: number, patch: Partial<CognitiveLevel>) => void setCognitiveLevels(levels.map((l, j) => (j === i ? { ...l, ...patch } : l)));

  return (
    <div className="set-page">
      <div className="view-header">
        <span className="muted">Offered when you tag a question.</span>
        <div className="spacer" />
        <button onClick={() => void setCognitiveLevels([...levels, { code: `L${levels.length + 1}`, label: "" }])}>
          <Icon name="add" size={20} /> Level
        </button>
      </div>
      <table className="data">
        <thead>
          <tr>
            <th style={{ width: 110 }}>Code</th>
            <th>Label</th>
            <th style={{ width: 48 }}></th>
          </tr>
        </thead>
        <tbody>
          {levels.map((l, i) => (
            <tr key={i}>
              <td>
                <input value={l.code} aria-label={`Code for ${l.label || "a level"}`} onChange={(e) => update(i, { code: e.target.value })} />
              </td>
              <td>
                <input value={l.label} aria-label={`Label for ${l.code}`} onChange={(e) => update(i, { label: e.target.value })} />
              </td>
              <td>
                <button
                  className="icon-only small danger"
                  onClick={() => void setCognitiveLevels(levels.filter((_, j) => j !== i))}
                  title="Delete cognitive level"
                  aria-label={`Delete ${l.label || l.code}`}
                >
                  <Icon name="close" size={18} />
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
