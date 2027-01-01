import { useMemo, useState } from "react";
import { useApp, useAppPick } from "../../store/appStore";
import { newId } from "../../lib/id";
import { joinWithPage, moveQuestionMarks, withOverallMarks, withQuestionIds, withQuestionTotals } from "../../lib/questionMarks";
import { Assessment, AssessmentQuestion } from "../../lib/types";
import { subtopicsForGrade } from "../../lib/topics";
import Icon from "../Icon";

interface QRow {
  /** The question's id, for its marks to go with it. Empty while a new test is set up: its questions get their numbers. */
  id: string;
  topic: string;
  marks: string;
  cognitiveLevel: string;
}

const asRows = (questions: AssessmentQuestion[]): QRow[] =>
  questions.map((q) => ({ id: q.id, topic: q.topic, marks: String(q.marks), cognitiveLevel: q.cognitiveLevel }));

/**
 * Define the questions of a multi-question test: each question's topic (from the
 * grade's topic bank, filtered to the test's content area), marks and cognitive
 * level. Saving writes the question list and sets the test's total to their sum;
 * marks already entered move with their questions.
 */
export default function QuestionSetup({ assessment, grade, onStart }: { assessment: Assessment; grade: string; onStart: () => void }) {
  const {
    topics,
    cognitiveLevels,
    assessmentQuestions,
    setAssessmentQuestions,
    assessments,
    setAssessments,
    questionMarks,
    marks,
    confirmDialog,
  } = useAppPick(
    "topics",
    "cognitiveLevels",
    "assessmentQuestions",
    "setAssessmentQuestions",
    "assessments",
    "setAssessments",
    "questionMarks",
    "marks",
    "confirmDialog",
  );
  const existing = useMemo(
    () => withQuestionIds(assessmentQuestions.filter((q) => q.assessmentId === assessment.id)).sort((a, b) => a.number - b.number),
    [assessmentQuestions, assessment.id],
  );
  const subtopics = useMemo(
    () => subtopicsForGrade(topics, grade, assessment.contentArea || undefined),
    [topics, grade, assessment.contentArea],
  );

  const blank = (): QRow => ({ id: existing.length ? newId("q") : "", topic: "", marks: "", cognitiveLevel: cognitiveLevels[0]?.code ?? "" });
  const [rows, setRows] = useState<QRow[]>(() => (existing.length ? asRows(existing) : Array.from({ length: assessment.questionCount }, blank)));
  // Changed on another computer as well, and joined while this page is open: saving mustn't put the old ones back.
  const [saved, setSaved] = useState(existing);
  if (saved !== existing) {
    setSaved(existing);
    setRows(joinWithPage(asRows(saved), rows, asRows(existing)));
  }

  const update = (i: number, patch: Partial<QRow>) => setRows(rows.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  const addRow = () => setRows([...rows, blank()]);
  const removeRow = async (i: number) => {
    // A question takes its marks with it, so ask first if it has any.
    const was = existing.find((q) => q.id === rows[i].id);
    const entered = withOverallMarks(assessment, assessmentQuestions, questionMarks, marks);
    const n = was ? entered.filter((m) => m.assessmentId === assessment.id && m.number === was.number && m.mark !== null).length : 0;
    if (n > 0) {
      const ok = await confirmDialog({
        title: `Remove question ${i + 1}?`,
        body: `The marks entered for it (${n} student${n === 1 ? "" : "s"}) are deleted, and the totals worked out again, when you press Start marking.`,
        confirmLabel: "Remove",
        danger: true,
      });
      if (!ok) return;
    }
    // As they are now: another computer's changes may have come in while the question was up.
    setRows((now) => now.filter((r, j) => (was ? r.id !== was.id : j !== i)));
  };

  const total = rows.reduce((s, r) => s + (Number(r.marks) || 0), 0);
  const valid = rows.length > 0 && rows.every((r) => Number(r.marks) > 0);

  const save = () => {
    const questions: AssessmentQuestion[] = rows.map((r, i) => ({
      assessmentId: assessment.id,
      id: r.id,
      number: i + 1,
      topic: r.topic,
      marks: Number(r.marks) || 0,
      cognitiveLevel: r.cognitiveLevel,
    }));
    // Where each question there was is now, for its marks to go with it.
    const moved = new Map(existing.map((q) => [q.number, rows.findIndex((r) => r.id === q.id) + 1 || null]));
    const now = useApp.getState();
    const entered = withOverallMarks(assessment, now.assessmentQuestions, now.questionMarks, now.marks);
    const next = moveQuestionMarks(assessment.id, moved, entered, now.marks);
    const nextMarks = withQuestionTotals([{ ...assessment, questionCount: questions.length }], next.questionMarks, next.marks);
    void setAssessmentQuestions([...assessmentQuestions.filter((q) => q.assessmentId !== assessment.id), ...questions], next.questionMarks);
    if (nextMarks !== now.marks) void now.setMarks(nextMarks);
    void setAssessments(assessments.map((a) => (a.id === assessment.id ? { ...a, totalMarks: total, questionCount: questions.length } : a)));
    onStart();
  };

  return (
    <div>
      <div className="view-header">
        <div className="spacer" />
        <span className="muted">Total: {total} marks</span>
      </div>

      {subtopics.length === 0 && (
        <p className="muted">
          No topics defined for {grade ? `grade ${grade}` : "this grade"}
          {assessment.contentArea ? ` in ${assessment.contentArea}` : ""} yet — add them under Settings › Marks › Topics, or type a topic below.
        </p>
      )}

      <table className="data">
        <thead>
          <tr>
            <th style={{ width: 50 }}>Q</th>
            <th>Topic</th>
            <th style={{ width: 110 }}>Marks</th>
            <th style={{ width: 170 }}>Cognitive level</th>
            <th style={{ width: 50 }}></th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i}>
              <td>
                <b>{i + 1}</b>
              </td>
              <td>
                <input
                  list={`topics-${assessment.id}`}
                  value={r.topic}
                  onChange={(e) => update(i, { topic: e.target.value })}
                  placeholder="topic"
                />
              </td>
              <td>
                <input type="number" min={0} style={{ width: 70 }} value={r.marks} onChange={(e) => update(i, { marks: e.target.value })} />
              </td>
              <td>
                <select value={r.cognitiveLevel} onChange={(e) => update(i, { cognitiveLevel: e.target.value })}>
                  <option value="">—</option>
                  {cognitiveLevels.map((l) => (
                    <option key={l.code} value={l.code}>
                      {l.code} — {l.label}
                    </option>
                  ))}
                </select>
              </td>
              <td>
                <button
                  className="icon-only small danger"
                  onClick={() => void removeRow(i)}
                  disabled={rows.length <= 1}
                  title="Remove question"
                >
                  <Icon name="close" size={18} />
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <datalist id={`topics-${assessment.id}`}>
        {subtopics.map((s) => (
          <option key={`${s.area}:${s.subtopic}`} value={s.subtopic}>
            {assessment.contentArea ? s.subtopic : `${s.area} · ${s.subtopic}`}
          </option>
        ))}
      </datalist>

      <div className="row button-row">
        <button onClick={addRow}>
          <Icon name="add" size={20} /> Add question
        </button>
        <div className="spacer" />
        <button className="primary" disabled={!valid} onClick={save}>
          Start marking <Icon name="chevron_right" size={20} />
        </button>
      </div>
    </div>
  );
}
