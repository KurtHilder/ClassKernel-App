import { useState } from "react";
import { marked } from "marked";
import { NEEDS_DATA_FOLDER, useAppPick, useWorkingFromCopy } from "../store/appStore";
import { BEHAVIOUR_COLOURS } from "../lib/behaviourColours";
import { safeClassName } from "../lib/classNames";
import { ClassInfo } from "../lib/types";

/** Class details + free-form markdown notes (stored as class.md). */
export default function ClassNotesView() {
  const fromCopy = useWorkingFromCopy();
  const { currentClass, classes, updateClassInfo, renameClass, showToast, promptDialog } = useAppPick(
    "currentClass",
    "classes",
    "updateClassInfo",
    "renameClass",
    "showToast",
    "promptDialog",
  );
  const info = classes.find((c) => c.name === currentClass);
  // Typed and not saved yet. Every other box shows what is saved, also when that comes in from another computer.
  const [typed, setTyped] = useState<Partial<Pick<ClassInfo, "year" | "subject" | "room" | "notes">>>({});
  const [preview, setPreview] = useState(true);

  if (!info) return null;
  const { year, subject, room, notes } = { ...info, ...typed };

  const save = async () => {
    if (!(await updateClassInfo({ ...info, ...typed }))) return;
    setTyped((now) => (now === typed ? {} : now)); // what was typed meanwhile is still to be saved
    showToast("Class details saved");
  };

  const rename = async () => {
    const typed = await promptDialog({ title: "Rename class", body: "Also renames the class's folder on disk.", initial: info.name });
    const next = safeClassName(typed ?? "");
    if (!next || next === info.name) return;
    if (await renameClass(info.name, next)) showToast("Class renamed");
  };

  // The colour saves straight away, like a toggle; the text fields wait for Save.
  const setColour = async (color: string) => {
    if (await updateClassInfo({ ...info, color })) showToast(color ? "Class colour saved" : "Class colour removed");
  };

  const toggleArchive = async () => {
    if (!(await updateClassInfo({ ...info, archived: !info.archived }))) return;
    showToast(info.archived ? "Class restored" : "Class archived (now under Archived in the class menu)");
  };

  return (
    <div>
      <div className="view-header">
        <div className="spacer" />
        <button onClick={() => void rename()} disabled={fromCopy} title={fromCopy ? NEEDS_DATA_FOLDER : undefined}>
          Rename class
        </button>
        <button onClick={() => void toggleArchive()}>{info.archived ? "Restore" : "Archive class"}</button>
        <button className="primary" onClick={() => void save()}>
          Save
        </button>
      </div>

      <div className="panel">
        <div className="row">
          <label>Grade</label>
          <input style={{ width: 80 }} value={year} onChange={(e) => setTyped({ ...typed, year: e.target.value })} />
          <label>Subject</label>
          <input style={{ width: 160 }} value={subject} onChange={(e) => setTyped({ ...typed, subject: e.target.value })} />
          <label>Room</label>
          <input style={{ width: 120 }} value={room} onChange={(e) => setTyped({ ...typed, room: e.target.value })} />
        </div>
        <div className="row class-colour-row">
          <label>Colour</label>
          <div className="swatch-row bh-swatches" role="group" aria-label="Class colour">
            {BEHAVIOUR_COLOURS.map((c) => (
              <button
                key={c.hex}
                className={`swatch ${info.color === c.hex ? "on" : ""}`}
                style={{ background: c.hex }}
                title={c.name}
                aria-label={c.name}
                aria-pressed={info.color === c.hex}
                onClick={() => void setColour(c.hex)}
              />
            ))}
          </div>
          <button className={`small ${info.color ? "" : "primary"}`} onClick={() => void setColour("")} aria-pressed={!info.color}>
            None
          </button>
          <span className="muted">Shows on the Home card and beside the class in the menu.</span>
        </div>
      </div>

      <div className="row" style={{ alignItems: "stretch" }}>
        <div className="grow" style={{ minWidth: 320 }}>
          <textarea
            style={{ width: "100%", minHeight: 380, fontFamily: "Consolas, monospace", fontSize: 13 }}
            value={notes}
            onChange={(e) => setTyped({ ...typed, notes: e.target.value })}
            onBlur={() => {
              if (Object.keys(typed).length > 0) void save();
            }}
            placeholder={"# Notes\n\nAnything you like — schemes of work, links, reminders. Plain markdown, stored in class.md."}
          />
        </div>
        {preview && (
          <div className="panel grow" style={{ minWidth: 320, marginBottom: 0 }}>
            <div dangerouslySetInnerHTML={{ __html: marked.parse(notes || "*Nothing yet*") as string }} />
          </div>
        )}
      </div>
      <p className="muted">
        <label>
          <input type="checkbox" checked={preview} onChange={(e) => setPreview(e.target.checked)} /> show preview
        </label>{" "}
        · Notes auto-save when you click away.
      </p>
    </div>
  );
}
