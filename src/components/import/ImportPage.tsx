import PrivacyGate from "../PrivacyGate";
import Review from "./Review";
import Start from "./Start";
import { useClassesNow, useImportPage } from "./state";

/**
 * Students from a list: a file or pasted text is read (Start), then the
 * teacher sees what it would do, puts right what's wrong and answers what
 * can't be known (Review). Nothing is saved before Import is pressed.
 */
export default function ImportPage() {
  useClassesNow();
  const list = useImportPage((s) => s.list);
  return (
    // (Its own page each, so that it opens at the top.)
    <div className="import-page" key={list ? "review" : "start"}>
      {list ? (
        <PrivacyGate label="names, flags and notes">
          <Review list={list} />
        </PrivacyGate>
      ) : (
        <Start />
      )}
    </div>
  );
}
