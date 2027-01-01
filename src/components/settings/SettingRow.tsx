import { ReactNode, useId, useState } from "react";
import Icon from "../Icon";

/** Rows that belong together, in one box. */
export function SettingCard({ children }: { children: ReactNode }) {
  return <div className="set-card">{children}</div>;
}

/**
 * One setting: its name and a short line on the left, its control on the right.
 * Whatever else there is to say opens with More.
 */
export default function SettingRow({
  id,
  name,
  line,
  more,
  isOff = false,
  isTall = false,
  isList = false,
  children,
}: {
  id?: string;
  name: string;
  line: ReactNode;
  more?: string;
  /** It does nothing just now (the line says why), so its control is switched off too. */
  isOff?: boolean;
  /** A wide control: on a narrow window it goes under the words. */
  isTall?: boolean;
  /** Its control is a list, several rows high. */
  isList?: boolean;
  /** The control. It is given the id of the name, for its aria-labelledby. */
  children: (nameId: string) => ReactNode;
}) {
  const [isOpen, setOpen] = useState(false);
  const nameId = useId();
  const rest = isOpen && more && !isOff ? <p className="set-rest">{more}</p> : null;
  return (
    <div id={id} className={`set-row ${isTall || isList ? "tall" : ""} ${isList ? "list" : ""} ${isOff ? "off" : ""}`}>
      <div>
        <h3 id={nameId}>{name}</h3>
        <p>
          {line}
          {more && !isOff && (
            <>
              {" "}
              <button className="set-more" aria-expanded={isOpen} aria-label={`${isOpen ? "Less" : "More"} about ${name}`} onClick={() => setOpen(!isOpen)}>
                {isOpen ? "Less" : "More"}
                <Icon name="keyboard_arrow_down" size={18} />
              </button>
            </>
          )}
        </p>
        {isList && rest}
      </div>
      <div className="set-control">{children(nameId)}</div>
      {!isList && rest}
    </div>
  );
}
