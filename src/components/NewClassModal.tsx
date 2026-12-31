import { useState } from "react";
import { useApp } from "../store/appStore";
import { safeClassName } from "../lib/classNames";
import { ClassInfo } from "../lib/types";
import { openImportPage } from "./import/state";
import Modal from "./Modal";
import { classroomPageTitle } from "./NavRail";

export default function NewClassModal({
  onClose,
  onCreate,
}: {
  onClose: () => void;
  /** Resolves false when the class wasn't created (the app says why); the dialog then stays open. */
  onCreate: (info: ClassInfo) => Promise<boolean>;
}) {
  const [name, setName] = useState("");
  const [year, setYear] = useState("");
  const [subject, setSubject] = useState("");
  const [room, setRoom] = useState("");

  // Class name doubles as its folder name — keep it filesystem-safe.
  const safeName = safeClassName(name);

  const submit = async (isWithStudents: boolean) => {
    if (!safeName) return;
    if (!(await onCreate({ name: safeName, year, subject, room, notes: "", archived: false, color: "" }))) return;
    onClose();
    if (!isWithStudents) return;
    const { classroomView: from, setView } = useApp.getState();
    openImportPage(from === "import" ? undefined : { name: classroomPageTitle(from), go: () => setView(from) }, safeName);
  };

  return (
    <Modal title="New class" onClose={onClose}>
      <div className="form-grid">
        <label>Name</label>
        <input autoFocus placeholder="e.g. 7B-Science" value={name} onChange={(e) => setName(e.target.value)} />
        <label>Grade</label>
        <input value={year} onChange={(e) => setYear(e.target.value)} />
        <label>Subject</label>
        <input value={subject} onChange={(e) => setSubject(e.target.value)} />
        <label>Room</label>
        <input value={room} onChange={(e) => setRoom(e.target.value)} />
      </div>
      <div className="actions">
        <button onClick={onClose}>Cancel</button>
        <button disabled={!safeName} onClick={() => void submit(true)}>
          Create and import students…
        </button>
        <button className="primary" disabled={!safeName} onClick={() => void submit(false)}>
          Create class
        </button>
      </div>
    </Modal>
  );
}
