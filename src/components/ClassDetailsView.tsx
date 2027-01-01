import { useState } from "react";
import { marked } from "marked";
import { NEEDS_DATA_FOLDER, useApp, useAppPick, useWorkingFromCopy } from "../store/appStore";
import { BEHAVIOUR_COLOURS } from "../lib/behaviourColours";
import { safeClassName } from "../lib/classNames";
import { ClassInfo } from "../lib/types";
import SavedInput from "./marks/SavedInput";
import SettingRow, { SettingCard } from "./settings/SettingRow";

const FIELDS: Array<{ key: "year" | "subject" | "room"; label: string; width: number }> = [
  { key: "year", label: "Grade", width: 58 },
  { key: "subject", label: "Subject", width: 170 },
  { key: "room", label: "Room", width: 84 },
];

/** The Class page's Details: the class's name, grade, subject, room and colour, its notes (Markdown, kept in class.md), and archiving it. */
export default function ClassDetailsView() {
  const fromCopy = useWorkingFromCopy();
  const { renameClass, showToast, promptDialog } = useAppPick("renameClass", "showToast", "promptDialog");
  const info = useApp((s) => s.classes.find((c) => c.name === s.currentClass));
  // The notes while they are being typed. Otherwise the box shows what is saved, also when that comes in from another computer.
  const [typed, setTyped] = useState<string | null>(null);
  if (!info) return null;

  const save = async (patch: Partial<ClassInfo>, said: string) => {
    const { classes, updateClassInfo } = useApp.getState();
    const now = classes.find((c) => c.name === info.name);
    if (!now || !(await updateClassInfo({ ...now, ...patch }))) return false;
    showToast(said);
    return true;
  };

  const rename = async () => {
    const name = await promptDialog({ title: "Rename class", body: "Also renames the class's folder on disk.", initial: info.name });
    const next = safeClassName(name ?? "");
    if (!next || next === info.name) return;
    if (await renameClass(info.name, next)) showToast("Class renamed");
  };

  const saveNotes = async (notes: string) => {
    if (notes === info.notes || (await save({ notes }, "Saved"))) setTyped((now) => (now === notes ? null : now)); // typed on meanwhile: still to be saved
  };

  const notes = typed ?? info.notes;
  return (
    <div className="set-page">
      <SettingCard>
        <SettingRow name="Class name" line={fromCopy ? NEEDS_DATA_FOLDER : "Renames its folder too."}>
          {() => (
            <>
              <b>{info.name}</b>
              <button onClick={() => void rename()} disabled={fromCopy}>
                Rename…
              </button>
            </>
          )}
        </SettingRow>
        <SettingRow name="Grade, subject and room" line="The grade sets its topics and its exam weighting." isTall>
          {() => (
            <div className="set-fields">
              {FIELDS.map(({ key, label, width }) => (
                <label key={key}>
                  {label}
                  <SavedInput
                    saved={info[key]}
                    style={{ width }}
                    onLeave={(text) => {
                      if (text.trim() !== info[key]) void save({ [key]: text.trim() }, "Saved");
                    }}
                  />
                </label>
              ))}
            </div>
          )}
        </SettingRow>
        <SettingRow name="Colour" line="On its Home card and in the class menu." isTall>
          {(nameId) => (
            <>
              <div className="swatch-row bh-swatches" role="group" aria-labelledby={nameId}>
                {BEHAVIOUR_COLOURS.map((c) => (
                  <button
                    key={c.hex}
                    className={`swatch ${info.color === c.hex ? "on" : ""}`}
                    style={{ background: c.hex }}
                    title={c.name}
                    aria-label={c.name}
                    aria-pressed={info.color === c.hex}
                    onClick={() => void save({ color: c.hex }, "Class colour saved")}
                  />
                ))}
              </div>
              <button className={`small ${info.color ? "" : "tonal"}`} aria-pressed={!info.color} onClick={() => void save({ color: "" }, "Class colour removed")}>
                None
              </button>
            </>
          )}
        </SettingRow>
      </SettingCard>

      <SettingCard>
        <div className="set-block">
          <h3 id="class-notes">Notes</h3>
          <p>Anything you like: plans, links, reminders.</p>
          <div className="class-notes">
            <textarea
              value={notes}
              onChange={(e) => setTyped(e.target.value)}
              onBlur={() => typed !== null && void saveNotes(typed)}
              aria-labelledby="class-notes"
              placeholder={"# A heading\n\n- and a list, in plain Markdown"}
            />
            <div className="class-notes-shown" dangerouslySetInnerHTML={{ __html: marked.parse(notes || "*Nothing yet*") as string }} />
          </div>
        </div>
      </SettingCard>

      <SettingCard>
        {info.archived ? (
          <SettingRow name="This class is archived" line="It's off Home, and under Archived in the class menu.">
            {() => <button onClick={() => void save({ archived: false }, "Class restored")}>Restore</button>}
          </SettingRow>
        ) : (
          <SettingRow name="Archive this class" line="Takes it off Home. Nothing is deleted, and you can bring it back.">
            {() => <button onClick={() => void save({ archived: true }, "Class archived (now under Archived in the class menu)")}>Archive</button>}
          </SettingRow>
        )}
      </SettingCard>
    </div>
  );
}
