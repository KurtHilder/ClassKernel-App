import { useState } from "react";
import { useApp, useAppPick } from "../store/appStore";
import { SeatingPrefs, studentName } from "../lib/types";
import Icon from "./Icon";
import { ClassGate } from "./PrivacyGate";
import { SettingCard } from "./settings/SettingRow";

type PairList = "apartPairs" | "togetherPairs";

/**
 * The Class page's Seating rules: who Randomise keeps apart, together or near
 * the front. They are here, covered, rather than on the seating plan, so the
 * class never sees them.
 */
export default function SeatingRulesView() {
  return (
    <ClassGate covers="Who sits apart, together or in front is covered.">
      <SeatingRules />
    </ClassGate>
  );
}

function SeatingRules() {
  const { students, seatingPrefs: rules, setSeatingPrefs, showToast } = useAppPick("students", "seatingPrefs", "setSeatingPrefs", "showToast");
  const [first, setFirst] = useState("");
  const [second, setSecond] = useState("");

  if (students.length === 0) {
    return <p className="muted">Add students to this class first, then set its seating rules here.</p>;
  }

  const byId = new Map(students.map((s) => [s.id, s]));
  const save = (patch: Partial<SeatingPrefs>) => void setSeatingPrefs({ ...useApp.getState().seatingPrefs, ...patch });

  const addPair = (list: PairList) => {
    if (!first || !second || first === second) {
      showToast("Choose two different students first");
      return;
    }
    save({ [list]: [...rules[list], [first, second]] });
    setFirst("");
    setSecond("");
  };

  const removePair = (list: PairList, at: number) => {
    const gone = rules[list][at];
    save({ [list]: rules[list].filter((p) => p !== gone) });
    showToast("Rule removed", {
      label: "Undo",
      run: () => {
        const now = useApp.getState().seatingPrefs[list];
        if (!now.some((p) => String(p) === String(gone))) save({ [list]: [...now.slice(0, at), gone, ...now.slice(at)] });
      },
    });
  };

  const toggleFront = (id: string) =>
    save({ frontIds: rules.frontIds.includes(id) ? rules.frontIds.filter((f) => f !== id) : [...rules.frontIds, id] });

  const choose = (label: string, value: string, set: (id: string) => void) => (
    <select value={value} onChange={(e) => set(e.target.value)} aria-label={label}>
      <option value="">Choose a student</option>
      {students.map((s) => (
        <option key={s.id} value={s.id}>
          {studentName(s)}
        </option>
      ))}
    </select>
  );

  // (A rule about a student who has left the list is kept for if they come back, but not shown.)
  const pairs = (list: PairList, words: string) =>
    rules[list].map(([a, b], i) => {
      const [one, other] = [byId.get(a), byId.get(b)];
      if (!one || !other) return null;
      const rule = `${studentName(one)} ${words} ${studentName(other)}`;
      return (
        <span key={`${list}${i}`} className={`rule-chip ${list === "apartPairs" ? "apart" : ""}`}>
          {rule}
          <button onClick={() => removePair(list, i)} aria-label={`Remove: ${rule}`} title="Remove this rule">
            <Icon name="close" size={16} />
          </button>
        </span>
      );
    });
  const shown = [...pairs("apartPairs", "apart from"), ...pairs("togetherPairs", "with")].filter(Boolean);

  return (
    <div className="set-page">
      <SettingCard>
        <div className="set-block">
          <h3>Keep apart or together</h3>
          <p>Used each time you press Randomise. The class never sees these rules.</p>
          <div className="row">
            {choose("First student", first, setFirst)}
            {choose("Second student", second, setSecond)}
            <button onClick={() => addPair("apartPairs")}>Keep apart</button>
            <button onClick={() => addPair("togetherPairs")}>Keep together</button>
          </div>
          {shown.length > 0 && <div className="rule-chips">{shown}</div>}
        </div>
      </SettingCard>
      <SettingCard>
        <div className="set-block">
          <h3>Near the front</h3>
          <p>Tap the students who must sit in front.</p>
          <div className="roster-chips">
            {students.map((s) => {
              const isFront = rules.frontIds.includes(s.id);
              return (
                <button key={s.id} className={`chip ${isFront ? "selected" : ""}`} aria-pressed={isFront} onClick={() => toggleFront(s.id)}>
                  {studentName(s)}
                </button>
              );
            })}
          </div>
        </div>
      </SettingCard>
    </div>
  );
}
