import { CSSProperties, KeyboardEvent, ReactNode, useRef, useState } from "react";
import { joinAnd } from "../../lib/format";
import { ClassPlan, DETAILS, StudentPlan, callName, isTurned, leaverKey } from "../../lib/importPlan";
import { Student } from "../../lib/types";
import Icon from "../Icon";
import { putRight, sayWho, tick, useImportPage } from "./state";

const nameOf = (s: Student) => callName({ first: s.firstName, last: s.lastName });

interface Group {
  id: string;
  title: string;
  hint?: string;
  tools?: ReactNode;
  /** Nothing to see there, unless it's opened. */
  isFolded?: boolean;
  rows: ReactNode[];
}

/** The students on the list for a class, by what happens to them, and those in the class who aren't on it. */
export default function StudentTable({ plan: p, all }: { plan: ClassPlan; all: ClassPlan[] }) {
  const { choices } = useImportPage();
  const [editing, setEditing] = useState<string | null>(null);
  const [folded, setFolded] = useState<Record<string, boolean>>({});
  const box = useRef<HTMLDivElement>(null);
  const name = p.info.name || "this class";

  const everyone = [...p.students.map((s) => s.student), ...p.missing];
  const columns = { adamNo: everyone.some((s) => s.adamNo), gender: everyone.some((s) => s.gender) };
  const width = 4 + Number(columns.adamNo) + Number(columns.gender);
  const cells = (s: Student) => (
    <>
      <td className="last">{s.lastName || (!s.firstName && <span className="muted">No name</span>)}</td>
      <td className="first">{s.firstName}</td>
      {columns.adamNo && <td className="number">{s.adamNo}</td>}
      {columns.gender && <td className="gender">{s.gender}</td>}
    </>
  );

  const doneEditing = (key: string, isByKey: boolean) => {
    setEditing(null);
    if (isByKey) requestAnimationFrame(() => box.current?.querySelector<HTMLElement>(`[data-edit="${key}"]`)?.focus());
  };
  const row = (s: StudentPlan) => {
    const { key } = s.line;
    if (editing === key) return <EditRow key={key} plan={s} columns={columns} onDone={(isByKey) => doneEditing(key, isByKey)} />;
    return (
      <tr key={key} className={`import-${s.what}`}>
        {cells(s.student)}
        <td className="what">
          <div className="import-what">
            <What plan={s} />
          </div>
        </td>
        <td className="actions">
          {s.what !== "skipped" && s.what !== "twice" && (
            <>
              <button className="icon-btn" data-edit={key} aria-label={`Put right ${nameOf(s.student)}`} title="Put it right" onClick={() => setEditing(key)}>
                <Icon name="edit" size={18} />
              </button>
              <button className="icon-btn" aria-label={`Leave out ${nameOf(s.student)}`} title="Leave out" onClick={() => tick("skipped", [key], true)}>
                <Icon name="close" size={18} />
              </button>
            </>
          )}
        </td>
      </tr>
    );
  };

  const of = (...what: Array<StudentPlan["what"]>) => p.students.filter((s) => what.includes(s.what));
  // (Whom the list calls something else is worth a look, although nothing changes by itself.)
  const known = of("changed", "same");
  const isPlain = (s: StudentPlan) => s.what === "same" && !s.otherName;

  const asked = of("ask");
  const sayAll = (id: (s: StudentPlan) => string) => {
    sayWho(Object.fromEntries(asked.map((s) => [s.line.key, id(s)])));
    toNextQuestion();
  };
  const still = of("new").flatMap((s) => s.alsoIn.map((o) => leaverKey(o.className, o.student.id)));
  const stillIn = [...new Set(of("new").flatMap((s) => s.alsoIn.map((o) => o.className)))];
  const leavers = p.missing.map((s) => leaverKey(p.info.name, s.id));
  const isShortList = !p.isTwice && p.missing.length > p.students.length;
  /** Who isn't on the list for this class, but on another one's. */
  const movedTo = new Map(all.filter((q) => !q.isOut).flatMap((q) => q.students.filter((s) => s.what === "new").flatMap((s) => s.alsoIn.map((o) => [leaverKey(o.className, o.student.id), q.info.name]))));

  const others = known.filter((s) => s.otherName).map((s) => s.line.key);

  const tickAll = (what: "leaving" | "renamed", keys: string[], on: string, off: string) => {
    const isOn = keys.every((k) => choices[what].has(k));
    return (
      <button className="small" onClick={() => tick(what, keys, !isOn)}>
        {isOn ? off : on}
      </button>
    );
  };
  const groups: Group[] = [
    {
      id: "ask",
      title: `Is this the same person as in ${name}?`,
      tools: asked.length > 1 && asked.every((s) => s.maybe.length === 1) && (
        <>
          <button className="small" onClick={() => sayAll((s) => s.maybe[0].id)}>
            All the same person
          </button>
          <button className="small" onClick={() => sayAll(() => "")}>
            All someone else
          </button>
        </>
      ),
      rows: asked.map(row),
    },
    { id: "new", title: `New in ${name}`, tools: still.length > 1 && tickAll("leaving", still, `Take all ${still.length} out of ${joinAnd(stillIn)}`, `Leave them in ${joinAnd(stillIn)}`), rows: of("new").map(row) },
    {
      id: "changed",
      title: `In ${name} already, with something new`,
      tools: others.length > 1 && tickAll("renamed", others, `Call all ${others.length} as on the list`, "Keep their names"),
      rows: known.filter((s) => !isPlain(s)).map(row),
    },
    { id: "same", title: `In ${name} already, nothing new`, isFolded: true, rows: known.filter(isPlain).map(row) },
    { id: "twice", title: "On the list twice: they come in once", isFolded: true, rows: of("twice").map(row) },
    { id: "skipped", title: "Left out", rows: of("skipped").map(row) },
    {
      id: "missing",
      title: `In ${name}, but not on this list`,
      hint: "They stay, unless you tick who has left. Marks and notes stay on file.",
      isFolded: isShortList,
      tools: leavers.length > 1 && !isShortList && tickAll("leaving", leavers, "Tick all", "Untick all"),
      rows: p.missing.map((s, i) => (
        <tr key={s.id} className="import-missing">
          {cells(s)}
          <td className="what" colSpan={2}>
            <div className="import-what">
              <label className="import-tick">
                <input type="checkbox" checked={choices.leaving.has(leavers[i])} onChange={(e) => tick("leaving", [leavers[i]], e.target.checked)} />
                Take out of {name}
              </label>
              {movedTo.has(leavers[i]) && <span>On the list for {movedTo.get(leavers[i])}</span>}
            </div>
          </td>
        </tr>
      )),
    },
  ];

  return (
    <div className="import-students" ref={box}>
      <table className="data" style={{ "--number": columns.adamNo ? "76px" : "0px", "--gender": columns.gender ? "60px" : "0px" } as CSSProperties}>
        <thead>
          <tr>
            <th className="last">Surname</th>
            <th className="first">First name</th>
            {columns.adamNo && <th className="number">Adam no.</th>}
            {columns.gender && <th className="gender">Gender</th>}
            <th className="what">What happens</th>
            <th className="actions" aria-label="Put right or leave out" />
          </tr>
        </thead>
        {groups
          .filter((g) => g.rows.length > 0)
          .map((g) => {
            const isFolded = folded[g.id] ?? !!g.isFolded;
            return (
              <tbody key={g.id}>
                <tr className={`import-group ${g.id}`}>
                  <th colSpan={width} scope="rowgroup">
                    <div>
                      {g.id === "ask" ? (
                        <h3>
                          <Icon name="warning" size={20} /> {g.title} <span>{g.rows.length}</span>
                        </h3>
                      ) : (
                        <button aria-expanded={!isFolded} onClick={() => setFolded({ ...folded, [g.id]: !isFolded })}>
                          <Icon name={isFolded ? "chevron_right" : "keyboard_arrow_down"} size={20} /> {g.title} <span>{g.rows.length}</span>
                        </button>
                      )}
                      {!isFolded && g.tools}
                      {!isFolded && g.hint && <small>{g.hint}</small>}
                    </div>
                  </th>
                </tr>
                {!isFolded && g.rows}
              </tbody>
            );
          })}
        {p.students.length === 0 && (
          <tbody>
            <tr>
              <td colSpan={width}>There are no students on the list for this class.</td>
            </tr>
          </tbody>
        )}
      </table>
    </div>
  );
}

/** The next question gets the focus, so that they can all be answered from the keyboard. */
const toNextQuestion = () => requestAnimationFrame(() => document.querySelector<HTMLElement>(".import-ask button, .import-foot .primary")?.focus({ preventScroll: true }));

/** What happens to somebody on the list, and what there is to choose about it. */
function What({ plan: s }: { plan: StudentPlan }) {
  const { choices } = useImportPage();
  const { key } = s.line;
  const small = (label: string, run: () => void, id = label) => (
    <button key={id} className="small" onClick={run}>
      {label}
    </button>
  );
  if (s.what === "skipped") return small("Put back", () => tick("skipped", [key], false));
  if (s.what === "twice") return null;
  if (s.what === "ask") {
    const answer = (id: string) => () => {
      sayWho({ [key]: id });
      toNextQuestion();
    };
    const [only, ...more] = s.maybe;
    const number = (m: Student) => (m.adamNo ? ` (${m.adamNo})` : "");
    // (Two can have the same name, and no numbers.)
    const which = (m: Student) => nameOf(m) + (number(m) || (m.flags && ` (${m.flags})`));
    return (
      <>
        {more.length === 0 && (
          <span>
            {isTurned(s.line, only) ? (
              <>
                First name <b>{only.firstName || "–"}</b>, surname <b>{only.lastName || "–"}</b>
              </>
            ) : (
              <b>{nameOf(only)}</b>
            )}
            {number(only)}
          </span>
        )}
        {more.length === 0 ? small("Same person", answer(only.id)) : s.maybe.map((m) => small(which(m), answer(m.id), m.id))}
        {small("Someone else", answer(""))}
      </>
    );
  }

  const { before, now } = s;
  const news =
    s.what === "new"
      ? [s.line.flags && `Flags: ${s.line.flags}`, s.line.notes && `Notes: ${s.line.notes}`].filter(Boolean)
      : DETAILS.filter(([, label]) => s.changed.includes(label)).map(([k, label]) => `${label}: ${now?.[k] ? `${now[k]} → ` : ""}${s.student[k]}`);
  const isStill = !!before && s.alsoIn.some((o) => o.className === before.className);
  // (Their Adam number and gender are in the row.)
  const things = before?.brought.filter((b) => b === "Flags" || b === "Notes").map((b) => b.toLowerCase()) ?? [];
  return (
    <>
      {news.map((n) => (
        <span key={String(n)}>{n}</span>
      ))}
      {before && (
        <span>
          {isStill ? "In" : "Was in"} <b>{before.className}</b>
          {isStill && " now"}
          {things.length > 0 && `: ${joinAnd(things)} come along`}
        </span>
      )}
      {s.alsoIn.map((o) => (
        <label key={o.className} className="import-tick">
          <input
            type="checkbox"
            checked={choices.leaving.has(leaverKey(o.className, o.student.id))}
            onChange={(e) => tick("leaving", [leaverKey(o.className, o.student.id)], e.target.checked)}
          />
          Take out of {o.className}
        </label>
      ))}
      {choices.strangers.has(key) && (
        <>
          <span>Someone else with the same name</span>
          {small("Undo", () => tick("strangers", [key], false))}
        </>
      )}
      {s.otherName && (
        <label className="import-tick">
          <input type="checkbox" checked={choices.renamed.has(key)} onChange={(e) => tick("renamed", [key], e.target.checked)} />
          <span>
            Call them <b>{s.otherName}</b>, as on the list
          </span>
        </label>
      )}
      {key in choices.who && small("Ask again", () => sayWho({ [key]: null }))}
    </>
  );
}

const BOXES = [
  ["last", "lastName", "Surname"],
  ["first", "firstName", "First name"],
  ["adamNo", "adamNo", "Adam number"],
  ["gender", "gender", "Gender"],
] as const;

/** Somebody on the list, to be put right. It's kept with Enter, or when the row is left. */
function EditRow({ plan: s, columns, onDone }: { plan: StudentPlan; columns: { adamNo: boolean; gender: boolean }; onDone: (isByKey: boolean) => void }) {
  const [typed, setTyped] = useState(() => Object.fromEntries(BOXES.map(([k, of]) => [k, s.student[of]])) as Record<(typeof BOXES)[number][0], string>);
  const isDone = useRef(false);
  const finish = (isKept: boolean, isByKey: boolean) => {
    if (isDone.current) return;
    isDone.current = true;
    const next = Object.fromEntries(BOXES.map(([k]) => [k, typed[k].replace(/\s+/g, " ").trim()])) as typeof typed;
    const changed = BOXES.filter(([k, of]) => next[k] !== s.student[of]).map(([k]) => k);
    if (isKept && changed.length > 0 && (next.last || next.first)) {
      const { key } = s.line;
      // Another name for somebody in the class: it's still them, and that's what they're called from now on.
      if (s.now && (changed.includes("last") || changed.includes("first"))) {
        sayWho({ [key]: s.now.id });
        tick("renamed", [key], true);
        putRight(key, next);
      } else putRight(key, Object.fromEntries(changed.map((k) => [k, next[k]])));
    }
    onDone(isByKey);
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.key !== "Enter" && e.key !== "Escape") return;
    // (On the button, Enter presses it.)
    if (e.key === "Enter" && e.target instanceof HTMLButtonElement) return;
    e.preventDefault();
    finish(e.key === "Enter", true);
  };
  return (
    <tr
      className="import-edit"
      onKeyDown={onKey}
      onBlur={(e) => {
        if (!(e.relatedTarget instanceof Node && e.currentTarget.contains(e.relatedTarget))) finish(true, false);
      }}
    >
      {BOXES.filter(([k]) => (k !== "adamNo" && k !== "gender") || columns[k]).map(([k, , label], i) => (
        <td key={k} className={k === "adamNo" ? "number" : k}>
          <input autoFocus={i === 0} aria-label={label} value={typed[k]} onChange={(e) => setTyped({ ...typed, [k]: e.target.value })} />
        </td>
      ))}
      <td className="what">
        <div className="import-what">
          <span className="muted">Enter keeps it, Esc doesn&rsquo;t.</span>
          {s.before && !s.before.isSure && (
            <button
              className="small"
              onClick={() => {
                tick("strangers", [s.line.key], true);
                finish(true, true);
              }}
            >
              Not the one from {s.before.className}
            </button>
          )}
        </div>
      </td>
      <td className="actions">
        <button className="icon-btn" aria-label="Done" title="Done" onClick={() => finish(true, true)}>
          <Icon name="check" size={20} />
        </button>
      </td>
    </tr>
  );
}
