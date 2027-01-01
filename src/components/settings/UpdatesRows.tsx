import { useEffect, useState } from "react";
import { create } from "zustand";
import { FoundUpdate, appVersion, checkForUpdate, explainUpdateError, readCheckAtLaunch, saveCheckAtLaunch } from "../../lib/updates";
import { mayClose, sendBeforeClosing } from "../../store/appStore";
import { Row, SwitchRow } from "./Row";

type Status =
  | { kind: "idle" }
  | { kind: "checking" }
  | { kind: "latest" }
  | { kind: "found"; update: FoundUpdate }
  | { kind: "downloading"; update: FoundUpdate; share: number | null }
  | { kind: "installing" }
  | { kind: "failed"; message: string };

/** How far the check or the update is. It goes on while another page is open. */
const useUpdate = create<{ status: Status }>(() => ({ status: { kind: "idle" } }));
const setStatus = (status: Status) => useUpdate.setState({ status });

async function check(): Promise<void> {
  const { status } = useUpdate.getState();
  if (status.kind === "found") status.update.dismiss();
  setStatus({ kind: "checking" });
  try {
    const update = await checkForUpdate();
    setStatus(update ? { kind: "found", update } : { kind: "latest" });
  } catch (e) {
    console.warn("Update check failed", e);
    setStatus({ kind: "failed", message: explainUpdateError(e) });
  }
}

async function install(update: FoundUpdate): Promise<void> {
  setStatus({ kind: "downloading", update, share: null });
  try {
    // The slow part first, while the app is still working normally.
    await update.download((share) => setStatus({ kind: "downloading", update, share }));
    setStatus({ kind: "installing" });
    // The installer ends the app without the usual goodbye, so that comes
    // first. If it then fails to start, the app simply carries on.
    await sendBeforeClosing();
    if (!(await mayClose())) {
      setStatus({ kind: "found", update });
      return;
    }
    await update.install();
  } catch (e) {
    console.warn("Update failed", e);
    setStatus({ kind: "failed", message: explainUpdateError(e) });
  }
}

/** How far it is, in words. */
function said(status: Status): string {
  switch (status.kind) {
    case "idle":
      return "";
    case "checking":
      return "Checking…";
    case "latest":
      return "You have the latest version.";
    case "found":
      return `Version ${status.update.version} is available. Installing closes ClassKernel for a moment and opens it again; your data isn't touched.`;
    case "downloading":
      return `Downloading version ${status.update.version}${status.share === null ? "…" : `: ${Math.round(status.share * 100)} %`}`;
    case "installing":
      return "Installing. ClassKernel will close and open again…";
    case "failed":
      return status.message;
  }
}

/** This version, a check for a newer one, and installing that. */
export function UpdatesRow() {
  const { status } = useUpdate();
  const [version, setVersion] = useState("");
  useEffect(() => {
    void appVersion().then(setVersion, () => {});
  }, []);
  const isBusy = status.kind === "checking" || status.kind === "downloading" || status.kind === "installing";
  return (
    <Row
      id="updates"
      line={`This is version ${version || "…"}.`}
      note={
        <>
          {said(status) && <p>{said(status)}</p>}
          {status.kind === "found" && status.update.notes && <pre className="update-notes">{status.update.notes}</pre>}
        </>
      }
    >
      {(nameId) => (
        <>
          <button aria-describedby={nameId} disabled={isBusy} onClick={() => void check()}>
            Check now
          </button>
          {status.kind === "found" && (
            <button className="primary" onClick={() => void install(status.update)}>
              Install and restart
            </button>
          )}
        </>
      )}
    </Row>
  );
}

export function UpdatesAtStartRow() {
  const [isOn, setOn] = useState(readCheckAtLaunch);
  return (
    <SwitchRow
      id="updatesAtStart"
      isOn={isOn}
      onChange={(on) => {
        setOn(on);
        saveCheckAtLaunch(on);
      }}
    />
  );
}
