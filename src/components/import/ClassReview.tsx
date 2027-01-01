import { ReactNode, useId } from "react";
import { LeftOut } from "../../lib/classList";
import { gradeLabel, joinAnd } from "../../lib/format";
import { today } from "../../lib/id";
import { schoolYear } from "../../lib/classTitles";
import { ClassPlan } from "../../lib/importPlan";
import Icon from "../Icon";
import ListTools from "./ListTools";
import StudentTable from "./StudentTable";
import { chooseForClass, useImportPage } from "./state";

/** One class on the list: where it goes, and what happens to each of its students. */
export default function ClassReview({ plan: p, all, leftOut }: { plan: ClassPlan; all: ClassPlan[]; leftOut: LeftOut[] }) {
  const { now, choices } = useImportPage();
  const { key, title, students } = p.list;
  const choice = choices.lists[key] ?? {};
  const change = (patch: typeof choice) => chooseForClass(key, patch);
  const problemId = useId();
  const active = now.classes.filter((c) => !c.archived);
  const archived = now.classes.filter((c) => c.archived);
  const inClass = p.isNew ? 0 : (now.students.get(p.info.name)?.length ?? 0);
  const isBadName = p.isNew && !!p.problem;
  const count = `${students.length} ${students.length === 1 ? "student" : "students"} on the list`;

  const field = (label: string, what: "name" | "grade" | "subject" | "room", value: string, more: Record<string, unknown> = {}): ReactNode => (
    <label className={`import-field ${what}`}>
      {label}
      <input value={choice[what] ?? value} onChange={(e) => change({ [what]: e.target.value })} {...more} />
    </label>
  );

  return (
    <section className={`import-class ${p.isOut ? "out" : ""}`} aria-label={p.info.name || "A class without a name"}>
      <div className="import-into">
        <label className="import-field into">
          Goes into
          <select value={p.isNew ? "" : p.info.name} onChange={(e) => change({ into: e.target.value })}>
            <option value="">A new class</option>
            {active.map((c) => (
              <option key={c.name} value={c.name}>
                {c.name}
              </option>
            ))}
            {archived.length > 0 && (
              <optgroup label="Archived">
                {archived.map((c) => (
                  <option key={c.name} value={c.name}>
                    {c.name}
                  </option>
                ))}
              </optgroup>
            )}
          </select>
        </label>
        {p.isNew ? (
          <>
            {field("Name", "name", p.info.name, {
              placeholder: `10A ${schoolYear(today())}`,
              autoFocus: !p.info.name,
              ...(isBadName && { "aria-invalid": true, "aria-describedby": problemId }),
            })}
            {field("Grade", "grade", p.info.year)}
            {field("Subject", "subject", p.info.subject)}
            {field("Room", "room", p.info.room)}
          </>
        ) : (
          <p>{[p.info.subject, p.info.year && gradeLabel(p.info.year), p.info.room].filter(Boolean).join(" · ")}</p>
        )}
      </div>
      {p.problem && !p.isOut && (
        <div className="import-note warn" id={problemId} role="alert">
          <Icon name="warning" size={20} />
          <span>{p.problem}</span>
        </div>
      )}
      {p.warning && !p.isOut && (
        <div className="import-note warn" role="alert">
          <Icon name="warning" size={20} />
          <span>{p.warning}</span>
        </div>
      )}
      <div className="import-about">
        <p>
          {count}
          {title && title !== p.info.name && (
            <>
              , where it&rsquo;s called <b>{title}</b>
            </>
          )}
          .
          {!p.isNew && (inClass === 0 ? ` There's nobody in ${p.info.name} yet.` : ` ${p.info.name} has ${inClass} now${p.missing.length > 0 ? `, ${p.missing.length} of them not on the list` : ""}.`)}
          {p.changed.length > 0 && ` The class's ${joinAnd(p.changed).toLowerCase()} ${p.changed.length === 1 ? "changes" : "change"} too.`}
        </p>
        <ListTools leftOut={leftOut} />
      </div>
      <StudentTable plan={p} all={all} />
    </section>
  );
}
