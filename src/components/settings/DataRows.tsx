import { useMemo, useState } from "react";
import { createPortal, flushSync } from "react-dom";
import { create } from "zustand";
import { useSchoolClock } from "../../hooks/useSchoolClock";
import { backupStamp } from "../../lib/id";
import { localPaths } from "../../lib/offline";
import * as repo from "../../lib/repo";
import { listTimeZones } from "../../lib/time";
import { backupsFor, keepLocalCopy, sendEvery, useApp, useAppPick, useWorkingFromCopy } from "../../store/appStore";
import Modal from "../Modal";
import { ChoiceRow, Row, SwitchRow } from "./Row";

export function FolderRow() {
  const { dataDir, pickAndSetDataDir } = useAppPick("dataDir", "pickAndSetDataDir");
  const isAway = useWorkingFromCopy();
  return (
    <Row
      id="folder"
      line={
        <>
          <code>{dataDir}</code>
          {isAway && " isn't there just now. You're working from this computer's copy."}
        </>
      }
    >
      {(nameId) => (
        <button
          aria-describedby={nameId}
          onClick={() => void pickAndSetDataDir()}
          title={isAway ? "If your data folder has moved (say, to another drive letter), choose it: this computer's changes are copied into it" : undefined}
        >
          {isAway ? "It's somewhere else…" : "Change…"}
        </button>
      )}
    </Row>
  );
}

/** Two choices that this computer remembers by itself. Sending changes together needs the copy. */
const useOwnCopy = create(() => ({ isKept: keepLocalCopy(), every: sendEvery() }));

/** This computer's own copy of the data folder, for when the folder isn't there at the start (lib/offline.ts). */
export function CopyRow() {
  const { isKept } = useOwnCopy();
  const isAway = useWorkingFromCopy();
  const { setKeepLocalCopy, confirmDialog } = useAppPick("setKeepLocalCopy", "confirmDialog");
  const change = async (on: boolean) => {
    if (!on) {
      const ok = await confirmDialog({
        title: "Remove this computer's copy and backups?",
        body: "This computer's copy of your data and its backups are removed; backups are made in your data folder again from the next start. If your data folder isn't there when ClassKernel starts, you'll be asked to choose it again instead of carrying on from the copy.",
        confirmLabel: "Remove",
        danger: true,
      });
      if (!ok) return;
    }
    useOwnCopy.setState({ isKept: on });
    await setKeepLocalCopy(on);
  };
  return <SwitchRow id="copy" isOn={isKept} isOff={isAway} line={isAway ? "You're working from it now." : undefined} onChange={(on) => void change(on)} />;
}

export function SendRow() {
  const { isKept, every } = useOwnCopy();
  const { folderStatus, setSendEvery } = useAppPick("folderStatus", "setSendEvery");
  const isAway = folderStatus?.kind === "copy";
  // Why the last send didn't (all) go, word for word: what to pass on if it keeps happening.
  const problem = folderStatus?.kind === "batched" ? folderStatus.lastError : null;
  return (
    <ChoiceRow
      id="send"
      value={isKept ? every : "now"}
      isOff={!isKept || isAway}
      line={isAway ? "They go across when your data folder is back." : isKept ? undefined : "Every save goes straight to the data folder while the copy is off."}
      onChange={(next) => {
        useOwnCopy.setState({ every: next });
        void setSendEvery(next);
      }}
      note={
        problem && (
          <p className="send-problem">
            <b>Last problem:</b> <code>{problem}</code>. Your changes are safe on this computer and it tries again by itself. If this keeps showing while the
            folder opens fine in File Explorer, close any program that has the file open, or pass this line on.
          </p>
        )
      }
    />
  );
}

/** The backups to offer: this computer's newest, then a few of the older ones still in the data folder. */
async function backupsToOffer(dataDir: string): Promise<repo.BackupRef[]> {
  const all = await repo.listBackups(dataDir, backupsFor(await localPaths()) ?? null);
  return [...all.filter((b) => b.onThisComputer).slice(0, 8), ...all.filter((b) => !b.onThisComputer).slice(0, 4)];
}

export function RestoreRow() {
  const isAway = useWorkingFromCopy();
  const { dataDir, confirmDialog, chooseDataDir, showToast, stopBatching } = useAppPick("dataDir", "confirmDialog", "chooseDataDir", "showToast", "stopBatching");
  const [offered, setOffered] = useState<repo.BackupRef[] | null>(null);
  const [isBusy, setBusy] = useState(false);

  const restore = async (from: repo.BackupRef) => {
    flushSync(() => setOffered(null)); // One dialog at a time.
    const ok = await confirmDialog({
      title: `Restore the backup from ${from.stamp.replace("_", " at ").replace(/(\d{2})(\d{2})(\d{2})$/, "$1:$2")}?`,
      body: `All current files are replaced with the backup's copies (anything created since the backup is kept). A safety copy of today's data is made first.${
        from.missing.length > 0 ? ` This backup isn't complete: ${from.missing.join(", ")} couldn't be read when it was made, and stays as it is now.` : ""
      }`,
      confirmLabel: "Restore backup",
      danger: true,
    });
    if (!ok || !dataDir) return;
    setBusy(true);
    try {
      // A restore replaces files in the data folder itself: this computer's changes go there first.
      if (!(await stopBatching())) {
        showToast("This computer's latest changes haven't reached your data folder yet — try again once Google Drive is back");
        return;
      }
      const safetyIn = backupsFor(await localPaths()) ?? `${dataDir}/backups`;
      const { notRestored } = await repo.restoreBackup(dataDir, from, `${safetyIn}/pre-restore-${backupStamp()}`);
      await chooseDataDir(dataDir);
      showToast(
        notRestored.length
          ? `Backup restored, except ${notRestored.join(", ")} (open in another program?) — close it and restore again to bring it back too`
          : "Backup restored",
      );
    } catch (e) {
      console.error("Restore failed", e);
      showToast(e instanceof repo.RestoreBlocked ? `Nothing was restored: ${e.message}` : "Restore failed — the backup files may be missing");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Row id="restore" isOff={isAway} line={isAway ? "Available again once your data folder is back." : undefined}>
      {(nameId) => (
        <>
          <button aria-describedby={nameId} disabled={isAway || isBusy} onClick={() => dataDir && void backupsToOffer(dataDir).then(setOffered)}>
            {isBusy ? "Restoring…" : "Choose…"}
          </button>
          {offered && createPortal(<Backups backups={offered} onRestore={(b) => void restore(b)} onClose={() => setOffered(null)} />, document.body)}
        </>
      )}
    </Row>
  );
}

function Backups({ backups, onRestore, onClose }: { backups: repo.BackupRef[]; onRestore: (from: repo.BackupRef) => void; onClose: () => void }) {
  return (
    <Modal title="Restore a backup" onClose={onClose}>
      <p className="muted dialog-body">
        {backups.length > 0
          ? "Your files go back to how they were then. A safety copy of today's is made first."
          : "There isn't one yet. One is made every time ClassKernel starts."}
      </p>
      <ul className="backup-list">
        {backups.map((b) => (
          <li key={`${b.onThisComputer ? "here" : "folder"}/${b.stamp}`}>
            <span>
              {b.stamp.replace("_", " · ")}
              {!b.onThisComputer && " · in the data folder"}
              {b.missing.length > 0 && ` · without ${b.missing.length === 1 ? b.missing[0] : `${b.missing.length} files`}`}
            </span>
            <button className="small" onClick={() => onRestore(b)}>
              Restore…
            </button>
          </li>
        ))}
      </ul>
      <div className="actions">
        <button onClick={onClose}>Close</button>
      </div>
    </Modal>
  );
}

/** The zone that every date and time is shown and exported in. They're saved in UTC. */
export function ZoneRow() {
  const { userPrefs, setUserPrefs } = useAppPick("userPrefs", "setUserPrefs");
  const { time } = useSchoolClock();
  const zones = useMemo(() => [["", "This computer's own"] as const, ...listTimeZones().map((z) => [z, z.replace(/_/g, " ")] as const)], []);
  return (
    <ChoiceRow
      id="zone"
      value={userPrefs.timeZone}
      options={zones}
      line={`It's ${time} now, for the dates and times you see. Your records don't change.`}
      onChange={(timeZone) => void setUserPrefs({ ...useApp.getState().userPrefs, timeZone })}
    />
  );
}
