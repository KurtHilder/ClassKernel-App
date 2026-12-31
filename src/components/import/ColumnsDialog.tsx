import { Layout } from "../../lib/classList";
import { joinFew } from "../../lib/format";
import { Field, withField } from "../../lib/listColumns";
import Modal from "../Modal";
import { setLayout, useImportPage } from "./state";

const HOLDS: Array<[Field | "", string]> = [
  ["", "Leave it out"],
  ["last", "Surname"],
  ["first", "First name"],
  ["name", "Whole name"],
  ["adam", "Adam number"],
  ["gender", "Gender"],
  ["class", "Class"],
  ["flags", "Flags"],
  ["notes", "Notes"],
];

/** What each column of the list holds, as ClassKernel read it: to be put right, if it isn't. The page behind follows at once. */
export default function ColumnsDialog({ onClose }: { onClose: () => void }) {
  const { list } = useImportPage();
  const layouts = list?.layouts ?? [];
  return (
    <Modal title="Columns on the list" className="columns-dialog" onClose={onClose}>
      <p className="muted lead">ClassKernel worked out what each column holds. Put it right here if it&rsquo;s wrong.</p>
      {layouts.map((layout, i) => (
        <LayoutColumns key={i} layout={layout} index={i} isOnly={layouts.length === 1} />
      ))}
      <div className="actions">
        <button className="primary" onClick={onClose}>
          Done
        </button>
      </div>
    </Modal>
  );
}

function LayoutColumns({ layout, index, isOnly }: { layout: Layout; index: number; isOnly: boolean }) {
  const { fields, headings, tables, spare, order } = layout;
  const titles = [...new Set(tables.map((t) => t.title).filter(Boolean))];
  const inColumn = (k: number) => [...new Set(tables.flatMap((t) => t.rows.map((r) => r.cells[k])).filter(Boolean))].slice(0, 4);
  return (
    <section>
      {!isOnly && <h3>{titles.length > 0 ? joinFew(titles) : `Table ${index + 1}`}</h3>}
      <ul className="import-columns">
        {fields.map((field, k) => (
          <li key={k}>
            <label>
              <span>
                <b>{headings[k] || `Column ${k + 1}`}</b>
                <small>{inColumn(k).join(", ") || "Empty"}</small>
              </span>
              <select
                value={field || (spare.includes(k) ? "spare" : "")}
                onChange={(e) => setLayout(index, withField(layout, k, e.target.value as Field | ""))}
              >
                {spare.includes(k) && !field && <option value="spare">First name, if there&rsquo;s no other</option>}
                {HOLDS.map(([value, says]) => (
                  <option key={value} value={value}>
                    {says}
                  </option>
                ))}
                {field === "id" && <option value="id">Student ID</option>}
              </select>
            </label>
          </li>
        ))}
        {fields.includes("name") && (
          <li>
            <label>
              <span>
                <b>Whole names</b>
                <small>How they&rsquo;re written, where there&rsquo;s no comma</small>
              </span>
              <select value={order} onChange={(e) => setLayout(index, { order: e.target.value as Layout["order"], isSure: true })}>
                <option value="last-first">Surname first</option>
                <option value="first-last">First name first</option>
              </select>
            </label>
          </li>
        )}
      </ul>
    </section>
  );
}
