// Counting with dates as the app writes them: "2027-01-18".

/** The days since 1 January 1970. */
export function dayNumber(date: string): number {
  const [y, m, d] = date.split("-").map(Number);
  return Date.UTC(y, m - 1, d) / 86_400_000;
}

export const dateOf = (days: number): string => new Date(days * 86_400_000).toISOString().slice(0, 10);

/** `days` may be negative. */
export const addDays = (date: string, days: number): string => dateOf(dayNumber(date) + days);

/** 0 for a Monday, up to 6 for a Sunday. */
export const weekdayOf = (date: string): number => (((dayNumber(date) + 3) % 7) + 7) % 7;

/** Whether it's a date, and one that there is: not 30 February. */
export function isDate(text: string): boolean {
  if (!/^\d{4}-\d\d-\d\d$/.test(text)) return false;
  const days = dayNumber(text);
  return Number.isFinite(days) && dateOf(days) === text;
}

/** The minutes since midnight: "08:45" is 525. */
export function minutesOf(time: string): number {
  const [h, m] = time.split(":").map(Number);
  return h * 60 + m;
}

export const timeOf = (minutes: number): string => `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
