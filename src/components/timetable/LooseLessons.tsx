import { useMemo, useState } from "react";
import { linkLessons, looseLessons } from "../../lib/calendarLessons";
import { useAppPick } from "../../store/appStore";
import { changeTimetable } from "../../store/timetable";
import Icon from "../Icon";

/** Lessons that aren't linked to a class, though they seem to be of one: which class is it? */
export default function LooseLessons({ today }: { today: string }) {
  const { timetable, classes } = useAppPick("timetable", "classes");
  const loose = useMemo(() => looseLessons(timetable, classes, today), [timetable, classes, today]);
  // (A class; "" for none of them.)
  const [said, setSaid] = useState<Record<string, string>>({});
  if (loose.length === 0) return null;

  const links = new Map(loose.flatMap(({ title, className }): Array<[string, string]> => (said[title] !== undefined ? [[title, said[title]]] : className ? [[title, className]] : [])));
  const link = () => void changeTimetable({ timetable: linkLessons(timetable, links) }, "Linked: these lessons go to their class now");
  return (
    <div className="import-note tt-loose">
      <Icon name="info" size={20} />
      <span>
        {loose.length === 1 ? "These lessons aren’t linked to a class that you have now." : "Some lessons aren’t linked to a class that you have now."}
        {loose.map(({ title, lessons }) => (
          <label key={title}>
            <span>
              <b>{title}</b>, {lessons} in the cycle:
            </span>
            <select value={links.has(title) ? `class ${links.get(title)}` : ""} onChange={(e) => setSaid({ ...said, [title]: e.target.value.slice(6) })}>
              {!links.has(title) && (
                <option value="" disabled>
                  Choose the class
                </option>
              )}
              {classes
                .filter((c) => !c.archived)
                .map((c) => (
                  <option key={c.name} value={`class ${c.name}`}>
                    {c.name}
                  </option>
                ))}
              <option value="class ">None of my classes</option>
            </select>
          </label>
        ))}
      </span>
      <button className="small" disabled={links.size === 0} onClick={link}>
        Link {loose.length === 1 ? "it" : "them"}
      </button>
    </div>
  );
}
