import { useMemo } from "react";
import { fmtDecimal, gradeLabel, parseDecimal } from "../../lib/format";
import { gradesInTopics } from "../../lib/topics";
import { examWeightFor } from "../../lib/types";
import { useApp, useAppPick } from "../../store/appStore";
import SavedInput from "../marks/SavedInput";
import { PageRow, Row } from "./Row";

/** Every grade that a class has, or that has a list of topics. */
export function useGrades(): string[] {
  const { classes, topics, userPrefs } = useAppPick("classes", "topics", "userPrefs");
  const links = userPrefs.topicLinks;
  return useMemo(
    () => [...new Set([...classes.map((c) => c.year).filter(Boolean), ...gradesInTopics(topics), ...Object.keys(links)])].sort(),
    [classes, topics, links],
  );
}

/** How much of a student's mark the examinations are, grade by grade. Each task's own weight is on the Marks page. */
export function WeightsRow() {
  const { userPrefs, setUserPrefs } = useAppPick("userPrefs", "setUserPrefs");
  const grades = useGrades();
  const save = (grade: string, text: string) => {
    const pct = parseDecimal(text);
    const now = useApp.getState().userPrefs;
    if (pct >= 0 && pct <= 100) void setUserPrefs({ ...now, examWeights: { ...now.examWeights, [grade]: pct } });
  };
  return (
    <Row id="weights" isTall line={grades.length === 0 ? "Give a class its grade first, under Class › Details." : undefined}>
      {() => (
        <div className="set-fields grade-fields">
          {grades.map((g) => (
            <label key={g}>
              {gradeLabel(g)}
              <SavedInput
                aria-label={`Examinations' share for ${gradeLabel(g)}, in %`}
                inputMode="decimal"
                saved={fmtDecimal(examWeightFor(userPrefs, g), 1)}
                onLeave={(text) => save(g, text)}
                onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
              />
            </label>
          ))}
        </div>
      )}
    </Row>
  );
}

export function LevelsRow() {
  const { cognitiveLevels: levels } = useAppPick("cognitiveLevels");
  return <PageRow id="levels" line={`${levels.length === 1 ? "1 level" : `${levels.length} levels`}, for tagging questions.`} />;
}
