import { useEffect, useMemo, useState } from "react";
import { Layout, Listed, ReadTables, studentsIn } from "../../lib/classList";
import { aboutClass } from "../../lib/classTitles";
import { ClassPlan, changesOf, inWords, questionsIn } from "../../lib/importPlan";
import { swapped } from "../../lib/listColumns";
import { useApp } from "../../store/appStore";
import { importStudents, planFor } from "../../store/importStudents";
import { useSubPage } from "../../store/subPage";
import Icon from "../Icon";
import ClassReview from "./ClassReview";
import ListTools from "./ListTools";
import { Refused } from "./Start";
import { chooseForClass, closeImportPage, setLayout, setWithYear, startAgain, useImportPage } from "./state";

const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const how = (p: ClassPlan, what: string) => p.students.filter((s) => s.what === what).length;

/** What happens to a class, in a few words. */
function gist(p: ClassPlan): string {
  if (p.isOut) return "Not imported";
  if (p.isNew) return `New class, ${count(p.students.length, "student")}`;
  const [added, changed, missing] = [how(p, "new"), how(p, "changed"), p.missing.length];
  return [added > 0 && `${added} new`, changed > 0 && `${changed} changed`, missing > 0 && `${missing} not on the list`].filter(Boolean).join(", ") || "Nothing new";
}

/** Import students: what the list would do, before it's done. */
export default function Review({ list }: { list: ReadTables & { name: string } }) {
  const { choices, now, openClass, refused, shown } = useImportPage();
  const [isSaving, setSaving] = useState(false);
  useSubPage(list.name, startAgain);

  const found = useMemo(() => studentsIn(list), [list]);
  const what = useMemo(() => ({ lists: found.classes, choices, isExact: found.isOwn, openClass }), [found, choices, openClass]);
  const plan = useMemo(() => planFor(what, now), [what, now]);
  const changes = useMemo(() => changesOf(plan, now, choices.leaving), [plan, now, choices.leaving]);

  const isStuck = (p: ClassPlan) => !p.isOut && (!!p.problem || how(p, "ask") > 0);
  const current = plan.find((p) => p.list.key === shown) ?? plan.find(isStuck) ?? plan[0];
  // (Kept, so that it doesn't go on to the next one by itself when the last question is answered.)
  useEffect(() => {
    if (current && current.list.key !== shown) useImportPage.setState({ shown: current.list.key });
  }, [current, shown]);

  const unsure = useMemo(() => list.layouts.flatMap((layout, index) => (layout.isSure ? [] : [{ layout, index }])).filter(({ layout }) => exampleIn(layout)), [list]);
  const newOnes = plan.filter((p) => p.isNew && !p.isOut);
  const leftOut = [...list.leftOut, ...found.leftOut];

  // What has to be settled first, and in which class.
  const questions = questionsIn(plan);
  const stuck = plan.find((p) => !p.isOut && p.problem) ?? plan.find(isStuck);
  const hurdle =
    unsure.length > 0 ? "First say which the surnames are."
    : stuck?.problem ? `First put right ${plan.length > 1 ? stuck.info.name || "the class without a name" : "what's marked"}.`
    : questions > 0 ? `${count(questions, "question")} to answer first.`
    : "";
  const summary = inWords(changes);

  const run = async () => {
    setSaving(true);
    const { showToast } = useApp.getState();
    try {
      const changed = await importStudents(what, plan);
      if (!changed) return closeImportPage();
      useImportPage.setState({ now: changed });
      showToast("Your classes have changed meanwhile, so nothing is imported yet. Look at the list again.", { label: "OK", run: () => {} });
    } catch (e) {
      console.error("Couldn't import", e);
      showToast("Nothing was imported: your classes can't be read just now. Try again in a moment.", { label: "OK", run: () => {} });
    }
    setSaving(false);
  };

  return (
    <div className={`import-review ${plan.length > 1 ? "several" : ""}`}>
      <div className="import-notes">
        {refused.map((r) => (
          <Refused key={r.file} {...r} />
        ))}
        {unsure.map(({ layout, index }) => (
          <WhichIsWhich key={index} layout={layout} index={index} />
        ))}
      </div>

      {plan.length > 1 && (
        <nav className="import-classes" aria-label="Classes on the list">
          <ul>
            {plan.map((p) => {
              const name = p.info.name || "No name yet";
              return (
                <li key={p.list.key} className={`${p === current ? "on" : ""} ${p.isOut ? "out" : ""}`}>
                  <input type="checkbox" checked={!p.isOut} aria-label={`Import ${name}`} onChange={(e) => chooseForClass(p.list.key, { isOut: !e.target.checked })} />
                  <button aria-current={p === current} onClick={() => useImportPage.setState({ shown: p.list.key })}>
                    <span>
                      <b>{name}</b>
                      <small>{gist(p)}</small>
                    </span>
                    {isStuck(p) && <Icon name="warning" size={20} label={p.problem ? "Something has to be put right" : "There are questions to answer"} />}
                  </button>
                </li>
              );
            })}
          </ul>
          {newOnes.length > 1 && !found.isOwn && (
            <label className="import-tick">
              <input type="checkbox" checked={newOnes.some((p) => !!aboutClass(p.info.name).forYear)} onChange={(e) => setWithYear(e.target.checked)} />
              Year in the new names
            </label>
          )}
        </nav>
      )}

      {current ? (
        <ClassReview key={current.list.key} plan={current} all={plan} leftOut={leftOut} />
      ) : (
        <section className="import-class">
          <div className="import-about">
            <p>No column holds the names. Choose which ones do under Columns.</p>
            <ListTools leftOut={leftOut} />
          </div>
        </section>
      )}

      <div className="import-foot">
        {hurdle ? (
          <button className="import-hurdle" onClick={() => showHurdle(unsure.length > 0 ? null : (stuck?.list.key ?? null))}>
            <Icon name="warning" size={20} /> {hurdle}
          </button>
        ) : (
          <p role="status">
            {summary ? (
              <>
                <b>{summary}.</b>
                <span className="muted"> Nothing is saved until you press Import.</span>
              </>
            ) : plan.some((p) => !p.isOut) ? (
              "Nothing to import: everyone on the list is in already."
            ) : (
              plan.length > 0 && "No class is ticked."
            )}
          </p>
        )}
        <button onClick={closeImportPage}>Cancel</button>
        <button className="primary" disabled={isSaving || !!hurdle || changes.length === 0} onClick={() => void run()}>
          {isSaving ? "Importing…" : "Import"}
        </button>
      </div>
    </div>
  );
}

/** Go to what has to be settled first. */
function showHurdle(classKey: string | null) {
  if (classKey !== null) useImportPage.setState({ shown: classKey });
  requestAnimationFrame(() => {
    const at = document.querySelector<HTMLElement>(classKey === null ? ".import-which button" : ".import-class [aria-invalid=true], .import-ask button");
    at?.scrollIntoView({ block: "nearest" });
    at?.focus();
  });
}

/** Somebody on the list whose name could be either way round: not "Baker, Ben". */
function exampleIn(layout: Layout): Listed | undefined {
  const whole = layout.fields.indexOf("name");
  const tables = layout.tables.map((t) => ({ ...t, rows: t.rows.filter((r) => !r.cells[whole]?.includes(",")) })).filter((t) => t.rows.length > 0);
  return studentsIn({ layouts: [{ ...layout, tables }], details: [] })
    .classes.flatMap((c) => c.students)
    .find((s) => s.last && s.first);
}

/** Where it isn't plain which are the first names: asked before anything else, as it's the same for all of them. */
function WhichIsWhich({ layout, index }: { layout: Layout; index: number }) {
  const example = exampleIn(layout)!;
  return (
    <div className="import-note warn import-which" role="group" aria-label="First name and surname">
      <Icon name="swap_horiz" size={20} />
      <span>
        Is <b>{example.first}</b> the first name, and <b>{example.last}</b> the surname?
      </span>
      <button className="small" onClick={() => setLayout(index, { isSure: true })}>
        Yes
      </button>
      <button className="small" onClick={() => setLayout(index, swapped(layout))}>
        No, the other way round
      </button>
    </div>
  );
}
