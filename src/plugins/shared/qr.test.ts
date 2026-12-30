import { describe, expect, it } from "vitest";
import jsQR from "jsqr";
import { phoneAddress, qrPicture } from "./qr";

/** Paint the code's dark modules into an RGBA image, `px` pixels a module, and read it back as a scanner would. */
function scan(dark: boolean[][], px = 4): string | null {
  const n = dark.length * px;
  const rgba = new Uint8ClampedArray(n * n * 4).fill(255);
  dark.forEach((row, y) =>
    row.forEach((on, x) => {
      if (!on) return;
      for (let dy = 0; dy < px; dy++)
        for (let dx = 0; dx < px; dx++) {
          const i = ((y * px + dy) * n + x * px + dx) * 4;
          rgba[i] = rgba[i + 1] = rgba[i + 2] = 0;
        }
    }),
  );
  return jsQR(rgba, n, n)?.data ?? null;
}

const addresses = [
  "https://kurthilder.github.io/ClassKernel-Science/#/tilt-meter",
  "https://kurthilder.github.io/ClassKernel-Science/#/motion-sensor",
  "https://kurthilder.github.io/ClassKernel-Science/#/magnetic-compass",
  "https://kurthilder.github.io/ClassKernel-Science/#/pitch-meter",
];

describe("the QR code that sends a tool to a phone", () => {
  it.each(addresses)("scans back to %s", (url) => {
    const qr = qrPicture(url);
    expect(scan(qr.dark)).toBe(url);
  });

  it("is square, with the four-module quiet zone, and a path with one rectangle per run of dark modules", () => {
    const qr = qrPicture(addresses[0]);
    expect(qr.dark.length).toBe(qr.size);
    qr.dark.forEach((row) => expect(row.length).toBe(qr.size));
    for (let i = 0; i < 4; i++) {
      expect(qr.dark[i].some(Boolean)).toBe(false);
      expect(qr.dark[qr.size - 1 - i].some(Boolean)).toBe(false);
    }
    let runs = 0;
    for (const row of qr.dark) row.forEach((on, x) => on && !row[x - 1] && runs++);
    expect(qr.path.match(/M/g)?.length).toBe(runs);
    // Small enough to scan from the back of a room: version 4 or 5 holds these addresses.
    expect(qr.size - 8).toBeLessThanOrEqual(37);
  });
});

describe("the address put in the code", () => {
  it("is the tool's own on the website, as the app has no address that a phone could open", () => {
    expect(["tilt-meter", "motion-sensor", "magnetic-compass", "pitch-meter"].map(phoneAddress)).toEqual(addresses);
  });
});
