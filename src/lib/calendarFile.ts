// Opens a calendar file: an .ics, as Outlook, Google and school systems save
// them, or the .zip that Google puts a few of them in. What's in the file says
// what it is, whatever its name.

import { Calendar, readIcs } from "./ics";
import { ListFileError, decoded } from "./listFile";
import { entryBytes, zipEntries } from "./xlsxRead";

/** What an <input type="file"> offers first. */
export const CALENDAR_FILES = ".ics,.ical,.ifb,.zip,text/calendar";

const HOW = "In Outlook or Google Calendar, save or export the calendar itself: that gives an .ics file.";

const startsWith = (bytes: Uint8Array, text: string): boolean => [...text].every((c, i) => bytes[i] === c.charCodeAt(0));
const isCalendar = (text: string): boolean => /^\s*BEGIN:VCALENDAR/im.test(text.slice(0, 2000));

/**
 * The bytes with the lines put together that go on in the next one. Some
 * programs cut a line in the middle of a letter with an accent, which could no
 * longer be read afterwards.
 */
export function unfolded(bytes: Uint8Array): Uint8Array {
  const out = new Uint8Array(bytes.length);
  let n = 0;
  for (let i = 0; i < bytes.length; i++) {
    const at = bytes[i] === 0x0d && bytes[i + 1] === 0x0a ? i + 1 : i;
    if (bytes[at] === 0x0a && (bytes[at + 1] === 0x20 || bytes[at + 1] === 0x09)) i = at + 1;
    else out[n++] = bytes[i];
  }
  return out.subarray(0, n);
}

/** The text of every calendar in a file. */
async function textsIn(bytes: Uint8Array): Promise<string[]> {
  if (startsWith(bytes, "PK\x03\x04")) {
    const entries = zipEntries(bytes);
    const names = [...entries.keys()].filter((name) => /\.ics$/i.test(name));
    if (names.length === 0) throw new ListFileError(`There's no calendar in this .zip file. ${HOW}`);
    return Promise.all(names.map(async (name) => decoded(unfolded((await entryBytes(bytes, entries, name))!))));
  }
  // (A file in UTF-16 has other bytes between its lines.)
  const text = decoded(bytes[0] === 0xff || bytes[0] === 0xfe ? bytes : unfolded(bytes));
  if (isCalendar(text)) return [text];
  if (startsWith(bytes, "%PDF-")) throw new ListFileError(`It's a PDF. A timetable can only be read from a calendar file (.ics). ${HOW}`);
  if (/^\s*<(?:!doctype|html)/i.test(text)) throw new ListFileError("It's a web page, not a calendar. Perhaps you have to sign in first: open the calendar's address in your browser, and save the file that it gives you.");
  throw new ListFileError(`It isn't a calendar file (.ics). ${HOW}`);
}

/** What's in a calendar file from one date to another. A file with several calendars in it gives all of them as one. */
export async function readCalendarFile(file: File, when: Parameters<typeof readIcs>[1]): Promise<Calendar> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (bytes.length === 0) throw new ListFileError("There's nothing in it.");
  try {
    const calendars = (await textsIn(bytes)).map((text) => readIcs(text, when));
    return { name: calendars.length === 1 ? calendars[0].name : "", events: calendars.flatMap((c) => c.events) };
  } catch (e) {
    if (e instanceof ListFileError) throw e;
    console.warn("Couldn't read the calendar", e);
    throw new ListFileError("It can't be opened: it may be damaged. Try saving it again.");
  }
}
