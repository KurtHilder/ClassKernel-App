import { useState } from "react";
import { useRowReorder } from "../../hooks/useRowReorder";
import { useAppPick } from "../../store/appStore";
import Icon from "../Icon";
import SavedInput from "../marks/SavedInput";
import { Row } from "./Row";

/** The sections of a detailed note, which are also the tags of a quick one (note_sections.csv). */
export default function NoteSectionsRow() {
  const { noteSections: sections, setNoteSections, renameNoteSection, showToast, confirmDialog } = useAppPick(
    "noteSections",
    "setNoteSections",
    "renameNoteSection",
    "showToast",
    "confirmDialog",
  );
  const [adding, setAdding] = useState("");

  const reorder = useRowReorder<HTMLLIElement>((from, to) => {
    const next = [...sections];
    next.splice(to, 0, ...next.splice(from, 1));
    void setNoteSections(next);
  });

  const isFree = (name: string) => {
    if (!sections.includes(name)) return true;
    showToast(`There's already a section called "${name}"`);
    return false;
  };

  const rename = (from: string, typed: string) => {
    const to = typed.trim();
    if (to && to !== from && isFree(to)) void renameNoteSection(from, to);
  };

  const add = () => {
    const name = adding.trim();
    if (!name || !isFree(name)) return;
    void setNoteSections([...sections, name]);
    setAdding("");
  };

  const remove = async (name: string) => {
    const ok = await confirmDialog({
      title: `Remove the section "${name}"?`,
      body: "Notes already written keep it; it just isn't offered for new ones.",
      confirmLabel: "Remove",
      danger: true,
    });
    if (ok) void setNoteSections(sections.filter((s) => s !== name));
  };

  return (
    <Row id="sections" isList>
      {(nameId) => (
        <ul className="set-list" aria-labelledby={nameId}>
          {sections.map((s, i) => (
            <li key={s} ref={reorder.rowRef(i)} className={reorder.rowClass(i)}>
              <button {...reorder.handle(i, s)}>⠿</button>
              <SavedInput saved={s} aria-label={`Section ${s}`} onLeave={(typed) => rename(s, typed)} onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()} />
              <button className="icon-only small danger" onClick={() => void remove(s)} title="Remove section" aria-label={`Remove ${s}`}>
                <Icon name="close" size={18} />
              </button>
            </li>
          ))}
          <li>
            <input
              value={adding}
              placeholder="New section, e.g. Practical work"
              aria-label="New section"
              onChange={(e) => setAdding(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && add()}
            />
            <button className="icon-only small" onClick={add} disabled={!adding.trim()} title="Add the section" aria-label="Add the section">
              <Icon name="add" size={18} />
            </button>
          </li>
        </ul>
      )}
    </Row>
  );
}
