import { useState } from "react";
import { useApp, useAppPick } from "../store/appStore";
import { newId } from "../lib/id";
import { Student } from "../lib/types";
import { attendanceByStudent, behaviourByStudent } from "../lib/stats";
import { ClassGate } from "./PrivacyGate";
import Icon from "./Icon";
import TemplateButton from "./import/TemplateButton";
import { openImportPage } from "./import/state";
import { openSettingsTab } from "./settings/SettingsView";
import { fmtSigned } from "../lib/format";
import { putBack, putBackSeats } from "../lib/undo";

/** The Class page's Students: the class list, to read and change. */
export default function RosterView() {
  const {
    students,
    setStudents,
    setSeating,
    attendance,
    behaviourEvents,
    showToast,
    confirmDialog,
    openStudentDashboard,
    currentClass,
  } = useAppPick(
    "students",
    "setStudents",
    "setSeating",
    "attendance",
    "behaviourEvents",
    "showToast",
    "confirmDialog",
    "openStudentDashboard",
    "currentClass",
  );
  const [flagsHelp, setFlagsHelp] = useState(false);
  const attSummaries = attendanceByStudent(attendance);
  const bhSummaries = behaviourByStudent(behaviourEvents);

  const update = (id: string, patch: Partial<Student>) => {
    void setStudents(students.map((s) => (s.id === id ? { ...s, ...patch } : s)));
  };

  const addStudent = () => {
    void setStudents([...students, { id: newId("s"), firstName: "", lastName: "", adamNo: "", gender: "", flags: "", notes: "" }]);
  };

  const remove = async (id: string) => {
    const s = students.find((s) => s.id === id);
    const ok = await confirmDialog({
      title: `Remove ${s?.firstName} ${s?.lastName}?`,
      body: "Their attendance, behaviour and mark history stays in the CSV files.",
      confirmLabel: "Remove",
      danger: true,
    });
    if (!ok) return;
    // As they are now: another computer's changes may have come in while the question was up.
    const { students: before, seating } = useApp.getState();
    const gone = before.find((s) => s.id === id);
    if (!gone) return;
    void setStudents(before.filter((s) => s.id !== id));
    // Their seat comes free too, in every plan.
    const seats = seating.filter((s) => s.studentId === id);
    if (seats.length) void setSeating(seating.filter((s) => s.studentId !== id));
    showToast("Student removed", {
      label: "Undo",
      run: () => {
        const now = useApp.getState();
        void setStudents(putBack(now.students, gone, before, (s) => s.id));
        if (seats.length) void setSeating(putBackSeats(now.seating, seats));
      },
    });
  };

  return (
    <ClassGate covers="Names, flags and notes are covered.">
      <div className="view-header">
        <b>
          {students.length} {students.length === 1 ? "student" : "students"}
        </b>
        <div className="spacer" />
        {currentClass && (
          <>
            <TemplateButton oneClass={currentClass} />
            <button onClick={() => openImportPage({ name: "Students", go: () => useApp.getState().setView("roster") }, currentClass)}>
              <Icon name="unarchive" size={18} /> Import…
            </button>
          </>
        )}
        <button className="primary" onClick={addStudent}>
          <Icon name="add" size={20} /> Add student
        </button>
      </div>

      {flagsHelp && (
        <p className="muted field-hint" id="flags-help">
          Flags are short tags with a semicolon between them, such as SEN;Medical. The class doesn't see them unless you say so in{" "}
          <button className="link-btn" onClick={() => openSettingsTab("general")}>
            Settings › Screen
          </button>
          .
        </p>
      )}
      <div className="table-scroll">
        <table className="data students-table">
          <thead>
            <tr>
              <th style={{ width: 140 }}>First name</th>
              <th style={{ width: 140 }}>Last name</th>
              <th style={{ width: 100 }} title="The school's number for the student in Adam">
                Adam no.
              </th>
              <th style={{ width: 74 }}>Gender</th>
              <th style={{ width: 130 }}>
                Flags{" "}
                <button className="th-info" aria-expanded={flagsHelp} aria-label="About flags" title="About flags" onClick={() => setFlagsHelp(!flagsHelp)}>
                  <Icon name="info" size={18} />
                </button>
              </th>
              <th>Notes</th>
              <th style={{ width: 104 }}>Attendance</th>
              <th style={{ width: 96 }}>Behaviour</th>
              <th style={{ width: 96 }}></th>
            </tr>
          </thead>
          <tbody>
            {students.map((s) => {
              const att = attSummaries.get(s.id);
              const bh = bhSummaries.get(s.id);
              return (
                <tr key={s.id}>
                  <td>
                    <input value={s.firstName} onChange={(e) => update(s.id, { firstName: e.target.value })} />
                  </td>
                  <td>
                    <input value={s.lastName} onChange={(e) => update(s.id, { lastName: e.target.value })} />
                  </td>
                  <td>
                    <input
                      value={s.adamNo}
                      onChange={(e) => update(s.id, { adamNo: e.target.value })}
                      placeholder="—"
                      aria-label={`Adam number for ${s.firstName} ${s.lastName}`}
                    />
                  </td>
                  <td>
                    <input value={s.gender} onChange={(e) => update(s.id, { gender: e.target.value })} placeholder="—" />
                  </td>
                  <td>
                    <input
                      value={s.flags}
                      onChange={(e) => update(s.id, { flags: e.target.value })}
                      title="Semicolon-separated tags, e.g. SEN;Medical"
                    />
                  </td>
                  <td>
                    <input value={s.notes} onChange={(e) => update(s.id, { notes: e.target.value })} />
                  </td>
                  <td>{att?.rate != null ? `${Math.round(att.rate * 100)}%` : <span className="muted">—</span>}</td>
                  <td>
                    {bh ? (
                      <span title={`${bh.positive} positive, ${bh.negative} negative`}>{fmtSigned(bh.points)}</span>
                    ) : (
                      <span className="muted">—</span>
                    )}
                  </td>
                  <td style={{ whiteSpace: "nowrap" }}>
                    <button
                      className="icon-only small"
                      onClick={() => openStudentDashboard(s.id)}
                      title="Open this student's dashboard"
                      aria-label={`Dashboard for ${s.firstName} ${s.lastName}`}
                    >
                      <Icon name="bar_chart" size={18} />
                    </button>{" "}
                    <button className="icon-only small danger" onClick={() => void remove(s.id)} title="Remove student">
                      <Icon name="close" size={18} />
                    </button>
                  </td>
                </tr>
              );
            })}
            {students.length === 0 && (
              <tr>
                <td colSpan={9} className="empty-row">
                  No students yet — import the class list with “Import…”, or add them one by one.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </ClassGate>
  );
}
