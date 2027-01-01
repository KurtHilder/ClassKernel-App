import { DragEvent, useRef, useState } from "react";
import { CALENDAR_FILES } from "../../lib/calendarFile";
import { useSubPage } from "../../store/subPage";
import Icon from "../Icon";
import CalendarReview from "./CalendarReview";
import { closeCalendarPage, takeCalendars, useCalendarPage } from "./state";

const hasFiles = (e: DragEvent): boolean => e.dataTransfer.types.includes("Files");

/**
 * A calendar is read (the lessons in it, and the school's dates), and the
 * teacher sees what would come of it. Nothing is saved before that's agreed to.
 */
export default function CalendarPage() {
  const { files, goBack } = useCalendarPage();
  useSubPage("From a calendar", closeCalendarPage, undefined, goBack ? "Settings" : undefined);
  return files.length > 0 ? <CalendarReview /> : <Start />;
}

/** The button that opens the computer's own window to choose files in. */
export function ChooseFiles({ label, className }: { label: string; className?: string }) {
  const isReading = useCalendarPage((s) => s.isReading);
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <button className={className} disabled={isReading} onClick={() => input.current?.click()}>
        {isReading ? "Reading…" : label}
      </button>
      <input
        ref={input}
        type="file"
        multiple
        hidden
        accept={CALENDAR_FILES}
        data-testid="calendar-files"
        onChange={(e) => {
          const files = [...(e.target.files ?? [])];
          e.target.value = "";
          if (files.length > 0) void takeCalendars(files);
        }}
      />
    </>
  );
}

/** What was said of the files that can't be used. */
export function RefusedFiles() {
  const refused = useCalendarPage((s) => s.refused);
  return refused.map(({ file, why }) => (
    <div key={file} className="import-note warn" role="alert">
      <Icon name="warning" size={20} />
      <span>
        <b>{file}</b>: {why}
      </span>
      <button className="icon-btn" aria-label={`Close the message about ${file}`} onClick={() => useCalendarPage.setState({ refused: refused.filter((r) => r.file !== file) })}>
        <Icon name="close" size={20} />
      </button>
    </div>
  ));
}

/** Where is the calendar? */
function Start() {
  const [isOver, setOver] = useState(false);
  return (
    <div
      className={`import-start tt-read ${isOver ? "over" : ""}`}
      onDragOver={(e) => {
        if (!hasFiles(e)) return;
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={(e) => {
        if (!(e.relatedTarget instanceof Node && e.currentTarget.contains(e.relatedTarget))) setOver(false);
      }}
      onDrop={(e) => {
        if (!hasFiles(e)) return;
        e.preventDefault();
        setOver(false);
        void takeCalendars([...e.dataTransfer.files]);
      }}
    >
      <RefusedFiles />
      <div className="import-ways">
        <section className="panel">
          <h2>Choose the calendar</h2>
          <div className="import-drop">
            <Icon name="event" size={40} />
            <p>
              <b>Drop your calendar here</b>
            </p>
            <ChooseFiles label="Choose a file…" className="primary" />
            <p className="muted">An .ics file, or the .zip that Google Calendar gives you. You can take the school&rsquo;s year calendar as well, for the term dates.</p>
          </div>
        </section>
        <section className="panel tt-where">
          <h2>Where do I get that file?</h2>
          <h3>Your school&rsquo;s system (Adam, for one)</h3>
          <p>Where it has your timetable, it can give you that as a calendar (.ics). If it only shows a link, open that in your browser: it saves the file.</p>
          <h3>Outlook on your computer</h3>
          <p>
            Open your calendar, then <b>File → Save Calendar</b>. Before you save it, press <b>More Options</b> and choose this year&rsquo;s dates with
            <b> Full details</b>.
          </p>
          <h3>The new Outlook, or Outlook in the browser</h3>
          <p>
            <b>Settings → Calendar → Shared calendars → Publish a calendar</b>, with all details. Open the ICS link in your browser to save the file, then
            unpublish it: until you do, anybody who has the link can see your calendar.
          </p>
          <h3>Google Calendar</h3>
          <p>
            In the browser: <b>Settings → Import &amp; export → Export</b>. It saves a .zip: choose that as it is.
          </p>
          <p className="import-note">
            <Icon name="lock" size={20} />
            <span>The file is read on this computer only. ClassKernel takes the lessons and the school&rsquo;s dates from it, and keeps nothing of your other appointments.</span>
          </p>
        </section>
      </div>
    </div>
  );
}
