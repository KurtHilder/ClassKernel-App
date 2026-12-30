import { ReactNode, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useAppPick } from "../../store/appStore";
import Icon from "../../components/Icon";
import { HeadingReading, MotionReading, SensorKind, askForSensors, keepScreenOn, listenToHeading, listenToMotion, looksLikeAPhone } from "./sensors";
import { phoneAddress, qrPicture } from "./qr";
import { useToolActive } from "./toolActive";
import "./sensor-tool.css";

// The pieces the phone-sensor tools share: starting and stopping a sensor (with
// an iPhone's permission, the screen kept on, and a word when nothing arrives),
// the QR code that sends a laptop's page to a phone, and the page around them.

/**
 * idle: not started. asking: an iPhone's pop-up is up. waiting: started, no
 * reading yet. running: readings arriving. silent: started, but nothing came
 * (a laptop). denied / unsupported: the browser said no, or can't.
 */
export type SensorState = "idle" | "asking" | "waiting" | "running" | "silent" | "denied" | "unsupported";

type ReadingOf<K extends SensorKind> = K extends "motion" ? MotionReading : HeadingReading;

/** How long to wait for a first reading before saying this device has no sensor. */
export const SILENT_AFTER_MS = 2500;

/**
 * Start and stop one of the phone's sensors. `start` must be called from a tap
 * (an iPhone only asks then). Readings go to `onReading`, outside React's
 * rendering; the tool decides how often to show them.
 */
export function useSensor<K extends SensorKind>(kind: K, onReading: (r: ReadingOf<K>) => void) {
  const [state, setState] = useState<SensorState>("idle");
  const callback = useRef(onReading);
  callback.current = onReading;
  const stopRef = useRef<(() => void) | null>(null);

  const halt = () => {
    stopRef.current?.();
    stopRef.current = null;
  };

  const stop = useCallback(() => {
    halt();
    setState("idle");
  }, []);

  const start = useCallback(async () => {
    halt();
    let left = false;
    stopRef.current = () => {
      left = true;
    };
    setState("asking");
    const answer = await askForSensors(kind);
    if (left) return; // stopped, or gone to another tool, while the phone was asking
    if (answer !== "granted") {
      setState(answer);
      return;
    }
    let got = false;
    const arrive = (r: MotionReading | HeadingReading) => {
      if ("withGravity" in r && !r.withGravity && !r.linear) return; // a laptop's empty event
      if (!got) {
        got = true;
        setState("running");
      }
      callback.current(r as ReadingOf<K>);
    };
    const unlisten = kind === "motion" ? listenToMotion(arrive) : listenToHeading(arrive);
    const release = keepScreenOn();
    const timer = window.setTimeout(() => {
      if (!got) setState("silent");
    }, SILENT_AFTER_MS);
    stopRef.current = () => {
      unlisten();
      release();
      window.clearTimeout(timer);
    };
    setState((s) => (s === "asking" ? "waiting" : s));
  }, [kind]);

  // Leaving the tool stops the sensor and lets the screen sleep again.
  useEffect(() => halt, []);
  // So does hiding it behind the classroom or another tool.
  const inFront = useToolActive();
  useEffect(() => {
    if (!inFront) stop();
  }, [inFront, stop]);

  const on = state === "waiting" || state === "running" || state === "silent";
  return { state, on, start, stop };
}

const WHAT: Record<SensorKind, string> = { motion: "motion sensors", heading: "compass" };

/** What to do when a sensor won't start, or sends nothing: a few laptops and tablets have one, most don't. */
export function SensorMessage({ state, kind }: { state: SensorState; kind: SensorKind }) {
  if (state === "denied") {
    return (
      <p className="sensor-problem" role="alert">
        ClassKernel isn't allowed to read this computer's {WHAT[kind]}. Scan the QR code to open the tool on a phone.
      </p>
    );
  }
  if (state === "silent" || state === "unsupported") {
    return (
      <p className="sensor-problem" role="alert">
        No readings are coming in: this computer doesn't seem to have {kind === "heading" ? "a compass" : WHAT[kind]} (most don't). Scan the QR code to open the
        tool on a phone.
      </p>
    );
  }
  return null;
}

/** The QR code of a tool on ClassKernel Science, to open it on a phone. */
export function OpenOnPhone({ tool, why }: { tool: string; why: string }) {
  const { showToast } = useAppPick("showToast");
  const url = phoneAddress(tool);
  const qr = useMemo(() => qrPicture(url), [url]);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      showToast("Address copied");
    } catch {
      showToast("Couldn't copy it: select the address and copy it instead");
    }
  };
  return (
    <div className="sensor-qr">
      <svg className="sensor-qr-code" viewBox={`0 0 ${qr.size} ${qr.size}`} role="img" aria-label={`QR code for ${url}`} shapeRendering="crispEdges">
        <rect width={qr.size} height={qr.size} fill="#fff" />
        <path d={qr.path} fill="#000" />
      </svg>
      <p className="sensor-note">Point a phone's camera at the code and tap the link. {why}</p>
      <div className="sensor-address">
        <span>{url}</span>
        <button className="small" onClick={copy}>
          <Icon name="content_copy" size={16} /> Copy
        </button>
      </div>
      <p className="muted sensor-note">
        It opens on the ClassKernel Science website. It's part of the full toolbox there, so the phone asks for the access
        password the first time.
      </p>
    </div>
  );
}

/**
 * The page of a phone-sensor tool. On a phone: the tool, then its notes, then
 * the QR code folded away (to pass it to another phone). On a laptop: the QR
 * code first, beside the tool, since that's where it will be used.
 */
export function SensorLayout({ tool, className, why, notes, children }: { tool: string; className: string; why: string; notes: ReactNode; children: ReactNode }) {
  const phone = useMemo(looksLikeAPhone, []);
  if (phone) {
    return (
      <div className={`sensor-tool is-phone ${className}`}>
        <div className="sensor-main">{children}</div>
        <div className="panel sensor-notes">{notes}</div>
        <details className="panel sensor-share">
          <summary>
            <Icon name="qr_code_2" size={20} /> Open it on another phone
          </summary>
          <OpenOnPhone tool={tool} why={why} />
        </details>
      </div>
    );
  }
  return (
    <div className={`sensor-tool is-desktop ${className}`}>
      <div className="sensor-side">
        <div className="panel">
          <h3 className="sensor-qr-head">
            <Icon name="qr_code_2" size={20} /> Open it on a phone
          </h3>
          <OpenOnPhone tool={tool} why={why} />
        </div>
        <div className="panel sensor-notes">{notes}</div>
      </div>
      <div className="sensor-main">{children}</div>
    </div>
  );
}

/** A big Start / Stop button, the first thing on a phone. */
export function StartStop({ on, busy, onStart, onStop, startLabel = "Start" }: { on: boolean; busy?: boolean; onStart: () => void; onStop: () => void; startLabel?: string }) {
  return on ? (
    <button className="sensor-start" onClick={onStop}>
      <Icon name="pause" size={22} /> Stop
    </button>
  ) : (
    <button className="primary sensor-start" onClick={onStart} disabled={busy}>
      <Icon name="play_arrow" size={22} /> {busy ? "Starting…" : startLabel}
    </button>
  );
}
