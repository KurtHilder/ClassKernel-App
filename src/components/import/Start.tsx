import { DragEvent, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { studentsIn } from "../../lib/classList";
import { joinFew } from "../../lib/format";
import { LIST_FILES } from "../../lib/listFile";
import { isTyping } from "../../lib/shortcuts";
import { useAppPick } from "../../store/appStore";
import { takeBackImport, useLastImport } from "../../store/importStudents";
import Icon from "../Icon";
import { modalOpen } from "../Modal";
import TemplateButton from "./TemplateButton";
import { readText, takeFiles, takeText, useImportPage } from "./state";

const EXAMPLE = "Adams, Ben\nBaker, Zoe\nDube, Sipho";

const hasFiles = (e: DragEvent): boolean => e.dataTransfer.types.includes("Files");
const count = (n: number) => `${n} ${n === 1 ? "student" : "students"}`;

/** What's in the box so far: how many students, and how the last one is read. */
function Heard() {
  const { text, now } = useImportPage();
  const typed = useDeferredValue(text);
  const classes = useMemo(() => (typed.trim() ? studentsIn(readText(typed, now)).classes : []), [typed, now]);
  const all = classes.flatMap((c) => c.students);
  const last = all[all.length - 1];
  if (!last) return <>{typed.trim() ? "No names yet." : "One student on each line, or columns copied from Excel, Adam or an e-mail."}</>;
  if (classes.length > 1) return <>{`${count(all.length)} in ${classes.length} classes: ${joinFew(classes.map((c) => c.title || "one without a name"))}.`}</>;
  return (
    <>
      <b>{count(all.length)}</b>
      {all.length > 1 ? ". Last one: " : ": "}
      {last.first && (
        <>
          first name <b>{last.first}</b>
        </>
      )}
      {last.first && last.last && ", "}
      {last.last && (
        <>
          surname <b>{last.last}</b>
        </>
      )}
      .
    </>
  );
}

/** Import students: where is the list? */
export default function Start() {
  const { openClass, text, refused, isReading } = useImportPage();
  const { dataDir, view } = useAppPick("dataDir", "view");
  const last = useLastImport((s) => (s.done?.dataDir === dataDir ? s.done : null));
  const input = useRef<HTMLInputElement>(null);
  const box = useRef<HTMLTextAreaElement>(null);
  const [isOver, setOver] = useState(false);

  // Ctrl+V anywhere on the page: a list goes into the box, and a copied file is opened.
  useEffect(() => {
    if (view !== "import") return;
    const onPaste = (e: ClipboardEvent) => {
      if (e.defaultPrevented || modalOpen()) return;
      const pasted = e.clipboardData?.getData("text/plain") ?? "";
      const files = [...(e.clipboardData?.files ?? [])];
      if (!pasted.trim() && files.length > 0) void takeFiles(files);
      else if (!isTyping(e.target) && pasted.trim()) {
        useImportPage.setState({ text: pasted });
        box.current?.focus();
      } else return;
      e.preventDefault();
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, [view]);

  return (
    <div
      className={`import-start ${isOver ? "over" : ""}`}
      onDragOver={(e) => {
        if (!hasFiles(e)) return;
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={(e) => {
        if (!(e.relatedTarget instanceof Node && e.currentTarget.contains(e.relatedTarget))) setOver(false);
      }}
      onDrop={(e) => {
        if (!hasFiles(e)) return;
        e.preventDefault();
        setOver(false);
        void takeFiles([...e.dataTransfer.files]);
      }}
    >
      {last && (
        <div className="import-note" role="status">
          <Icon name="check" size={20} />
          <span>
            Imported at {last.at.toLocaleTimeString("en-ZA", { hour: "2-digit", minute: "2-digit", hour12: false })}: {last.what}.
          </span>
          <button className="small" onClick={() => void takeBackImport(last)}>
            <Icon name="undo" size={18} /> Take it back
          </button>
        </div>
      )}
      {refused.map((r) => (
        <Refused key={r.file} {...r} />
      ))}
      {openClass && (
        <p className="import-for">
          For <b>{openClass}</b>. If the list is another class&rsquo;s, it goes there: you see everything before it&rsquo;s saved.
        </p>
      )}

      <div className="import-ways">
        <section className="panel">
          <h2>From a file</h2>
          <div className="import-drop">
            <Icon name="description" size={40} />
            <p>
              <b>Drop your class lists here</b>
            </p>
            <button className="primary" disabled={isReading} onClick={() => input.current?.click()}>
              {isReading ? "Reading…" : "Choose files…"}
            </button>
            <p className="muted">Excel, PDF or .csv. One file can hold all your classes.</p>
          </div>
          <input
            ref={input}
            type="file"
            multiple
            hidden
            accept={LIST_FILES}
            data-testid="import-files"
            onChange={(e) => {
              const files = [...(e.target.files ?? [])];
              e.target.value = "";
              if (files.length > 0) void takeFiles(files);
            }}
          />
        </section>

        <section className="panel">
          <h2>
            <label htmlFor="import-text">Paste or type the names</label>
          </h2>
          <textarea
            id="import-text"
            ref={box}
            value={text}
            placeholder={EXAMPLE}
            spellCheck={false}
            aria-describedby="import-heard"
            onChange={(e) => useImportPage.setState({ text: e.target.value })}
            onKeyDown={(e) => {
              if (e.key !== "Enter" || !e.ctrlKey || !text.trim()) return;
              e.preventDefault();
              void takeText();
            }}
          />
          <div className="import-text-foot">
            <p id="import-heard" className="muted" role="status">
              <Heard />
            </p>
            <button className="primary" disabled={isReading || !text.trim()} onClick={() => void takeText()}>
              Read the list
            </button>
          </div>
        </section>
      </div>

      <div className="import-help">
        <details>
          <summary>Where do I find my class lists in Adam?</summary>
          <p>
            Under <b>Classes → Scratch Lists → A teacher&rsquo;s class lists</b>. Saved as an Excel file, it has each of your classes on a tab of
            its own. Choose the file here just as it is: ClassKernel reads all the tabs, and ignores the columns that it doesn&rsquo;t need.
          </p>
        </details>
        <details>
          <summary>Would you rather fill in a spreadsheet?</summary>
          <p>
            The template has your classes with the students as they are now, and columns for the grade, the subject, the room, flags and notes.
            Change it or add to it, save it, and choose it here.
          </p>
          <TemplateButton oneClass={openClass ?? undefined} />
        </details>
      </div>
    </div>
  );
}

export function Refused({ file, why }: { file: string; why: string }) {
  return (
    <div className="import-note warn" role="alert">
      <Icon name="warning" size={20} />
      <span>
        <b>{file}</b>: {why}
      </span>
      <button
        className="icon-btn"
        aria-label={`Close the message about ${file}`}
        onClick={() => useImportPage.setState(({ refused }) => ({ refused: refused.filter((r) => r.file !== file) }))}
      >
        <Icon name="close" size={20} />
      </button>
    </div>
  );
}
