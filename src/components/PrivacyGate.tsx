import { ReactNode } from "react";
import { useAppPick } from "../store/appStore";
import Icon from "./Icon";

/**
 * Covers a screen containing individual student information until the teacher
 * explicitly reveals it. The reveal is per-visit: navigating away (or
 * switching class / entering teaching mode) re-arms the cover, so a screen
 * full of marks can't be left showing to the class by accident. Turning
 * privacy mode off in Settings removes the gate entirely.
 */
export default function PrivacyGate({ label, children }: { label: string; children: ReactNode }) {
  return (
    <Cover says={`This screen shows ${label} for individual students.`} until="It will be covered again when you leave this screen.">
      {children}
    </Cover>
  );
}

/** The same cover on the Class page's tabs. One tap uncovers Students and Seating rules both, until the teacher leaves Class (see setView in appStore). */
export function ClassGate({ covers, children }: { covers: string; children: ReactNode }) {
  return (
    <Cover says={covers} until="Covered again when you leave Class.">
      {children}
    </Cover>
  );
}

function Cover({ says, until, children }: { says: string; until: string; children: ReactNode }) {
  const { userPrefs, sensitiveRevealed, revealSensitive } = useAppPick(
    "userPrefs",
    "sensitiveRevealed",
    "revealSensitive",
  );
  if (!userPrefs.privacyMode || sensitiveRevealed) return <>{children}</>;
  return (
    <div className="privacy-gate">
      <div className="privacy-gate-icon">
        <Icon name="visibility" size={32} />
      </div>
      <p>{says}</p>
      <button className="primary privacy-gate-btn" onClick={revealSensitive}>
        Show student details
      </button>
      <p className="muted">{until}</p>
    </div>
  );
}
