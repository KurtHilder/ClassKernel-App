import { deflateRawSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { readCalendarFile, unfolded } from "./calendarFile";

const WHEN = { from: "2027-01-01", to: "2027-12-31", zone: "Africa/Johannesburg" };
const calendar = (title: string) => `BEGIN:VCALENDAR\r\nX-WR-CALNAME:${title} calendar\r\nBEGIN:VEVENT\r\nDTSTART:20270118T080000\r\nDTEND:20270118T084500\r\nSUMMARY:${title}\r\nEND:VEVENT\r\nEND:VCALENDAR\r\n`;
const read = (bytes: Uint8Array | string, name = "calendar.ics") => readCalendarFile(new File([bytes as BlobPart], name), WHEN);
const utf8 = (text: string) => new TextEncoder().encode(text);
const joined = (parts: Uint8Array[]) => new Uint8Array(Buffer.concat(parts));

/** A .zip with these files in it, packed as Google's is. */
function zip(files: Array<[string, string]>): Uint8Array {
  const local: Buffer[] = [];
  const list: Buffer[] = [];
  let at = 0;
  for (const [name, text] of files) {
    const [n, data, packed] = [Buffer.from(name), Buffer.from(text), deflateRawSync(Buffer.from(text))];
    const head = Buffer.alloc(30);
    head.writeUInt32LE(0x04034b50, 0);
    head.writeUInt16LE(8, 8);
    head.writeUInt32LE(packed.length, 18);
    head.writeUInt32LE(data.length, 22);
    head.writeUInt16LE(n.length, 26);
    const entry = Buffer.alloc(46);
    entry.writeUInt32LE(0x02014b50, 0);
    entry.writeUInt16LE(8, 10);
    entry.writeUInt32LE(packed.length, 20);
    entry.writeUInt32LE(data.length, 24);
    entry.writeUInt16LE(n.length, 28);
    entry.writeUInt32LE(at, 42);
    local.push(head, n, packed);
    list.push(entry, n);
    at += 30 + n.length + packed.length;
  }
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(files.length, 8);
  end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(Buffer.concat(list).length, 12);
  end.writeUInt32LE(at, 16);
  return joined([...local, ...list, end]);
}

describe("opening a calendar file", () => {
  it("reads an .ics, whatever the file is called", async () => {
    const { name, events } = await read(calendar("10A"), "export.txt");
    expect(name).toBe("10A calendar");
    expect(events.map((e) => [e.date, e.start, e.title])).toEqual([["2027-01-18", "08:00", "10A"]]);
    expect((await read("\ufeff" + calendar("10A"))).events).toHaveLength(1);
    const utf16 = new Uint8Array(Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from(calendar("10A"), "utf16le")]));
    expect((await read(utf16)).events).toHaveLength(1);
  });

  it("reads every calendar in Google's .zip", async () => {
    const file = zip([
      ["Work_abc@group.calendar.google.com.ics", calendar("10A")],
      ["Private.ics", calendar("Dentist")],
      ["readme.txt", "x"],
    ]);
    expect((await read(file, "me.ical.zip")).events.map((e) => e.title)).toEqual(["10A", "Dentist"]);
  });

  it("puts a letter together that a line was cut in the middle of", async () => {
    // Every é is two bytes here, with the end of a line between them.
    const cut = Buffer.from(utf8(calendar("Désirée")).reduce<number[]>((all, byte) => [...all, byte, ...(byte === 0xc3 ? [13, 10, 32] : [])], []));
    expect(await read(new Uint8Array(cut))).toMatchObject({ name: "Désirée calendar", events: [{ title: "Désirée" }] });
    expect(new TextDecoder().decode(unfolded(utf8("a\r\n b\n\tc\r\nd\n")))).toBe("abc\r\nd\n");
  });

  it("says what's wrong with a file that it can't use", async () => {
    await expect(read("")).rejects.toThrow("There's nothing in it.");
    await expect(read("%PDF-1.7 …")).rejects.toThrow("It's a PDF.");
    await expect(read("<!DOCTYPE html><html><body>Sign in</body></html>")).rejects.toThrow("It's a web page");
    await expect(read("Subject,Start Date\n10A,2027/01/18")).rejects.toThrow("It isn't a calendar file (.ics).");
    await expect(read(zip([["marks.csv", "x"]]))).rejects.toThrow("no calendar in this .zip");
  });
});
