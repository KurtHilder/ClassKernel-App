import { Page } from "@playwright/test";
import { schoolCalendarFile, teacherCalendar } from "./calendars";
import { expect, nav, setting, settingPage, test } from "./fixtures";

// The timetable: read from a calendar or typed, by the day of the school's
// cycle, with the way to each lesson. How calendars are read and the days are
// counted is tested in src/lib (ics, calendarLessons, calendarPlan, schoolDays);
// here it's the pages, at set times of a school year.

test.use({ timezoneId: "Africa/Johannesburg" });

const MONDAY = "2027-01-18T08:52"; // Day 6, in the second period.

/** The clock on the wall. (The app looks at it every second.) */
const at = (page: Page, time: string) => page.clock.setFixedTime(new Date(`${time}:00+02:00`));
/** What's on now, and what's next. */
const now = (page: Page) => page.getByRole("region", { name: "Now", exact: true });
const next = (page: Page) => page.getByRole("region", { name: "Next", exact: true });
/** The lessons of a day, beside them. */
const day = (page: Page) => page.locator(".tt-list");
const lessons = (page: Page) => day(page).locator(".tt-lesson");
const toast = (page: Page) => page.locator(".toast");
const title = (page: Page) => page.locator(".top-bar-title");

async function addClasses(page: Page, ...names: string[]) {
  for (const name of names) {
    await page.locator(".top-bar .class-picker-btn").click();
    await page.locator(".top-bar .menu .menu-item", { hasText: "New class" }).click();
    await page.locator(".modal input").first().fill(name);
    await page.locator(".modal button.primary").click();
    await expect(page.locator(".top-bar .class-picker-name")).toHaveText(name);
  }
}

const MINE = { name: "my-calendar.ics", text: teacherCalendar() };
const SCHOOLS = { name: "school-2027.ics", text: schoolCalendarFile() };
const choose = (page: Page, ...files: Array<{ name: string; text: string }>) =>
  page.getByTestId("calendar-files").setInputFiles(files.map(({ name, text }) => ({ name, mimeType: "text/calendar", buffer: Buffer.from(text) })));

/** Read calendars from the empty Timetable page, and look at what's in them. */
async function read(page: Page, ...files: Array<{ name: string; text: string }>) {
  await nav(page, "Timetable");
  await page.getByRole("button", { name: "Read it from a calendar" }).click();
  await choose(page, ...files);
  await expect(page.locator(".tt-review")).toBeVisible();
}

const use = (page: Page) => page.getByRole("button", { name: "Use this timetable" }).click();

test("a calendar's lessons make the timetable, and go to the Lesson page of their class", async ({ page }) => {
  await at(page, MONDAY);
  await addClasses(page, "10A-Science", "10F-Science", "11B-Science", "12C-Science");
  await read(page, MINE);

  // Each lesson has its class, and what isn't a lesson is left out.
  await expect(page.getByLabel("Class of 10F PHSC")).toHaveValue("class 10F-Science");
  await expect(page.getByLabel("Class of 9E NS")).toHaveValue("class ");
  await expect(page.locator("summary")).toHaveText("4 other things left out");
  await page.locator("summary").click();
  await expect(page.getByLabel("Class of Dentist")).toHaveValue("out");
  // The day of the cycle is asked: every second Monday is Day 1.
  await expect(page.locator(".tt-ask")).toContainText("Monday 18 Jan, today, is");
  await expect(page.locator(".tt-ask select")).toHaveValue("6");
  await expect(page.locator(".tt-ask")).toContainText("Then Monday 25 Jan is Day 1, and every second Monday after it.");
  await use(page);

  await expect(toast(page)).toContainText("Your timetable is in: 39 lessons in a cycle of 10 days");
  await expect(now(page)).toContainText("10F-Science");
  await expect(now(page)).toContainText("23 min left");
  await expect(now(page)).toContainText("08:30–09:15 · Period 2 · Lab 4");
  await expect(next(page)).toContainText("10A-Science");
  await expect(next(page)).toContainText("in 1 h 33 min");
  await expect(day(page)).toContainText("Monday 18 Jan");
  await expect(lessons(page)).toHaveCount(4);
  await expect(page.getByText("Dentist")).toHaveCount(0);

  await now(page).getByRole("button", { name: "Open the lesson" }).click();
  await expect(title(page)).toHaveText("Lesson");
  await expect(page.locator(".top-bar .class-picker-name")).toHaveText("10F-Science");

  // From the day's list too. At 9:20 it's a free period.
  await nav(page, "Timetable");
  await at(page, "2027-01-18T09:20");
  await expect(now(page)).toContainText("Free until 10:25");
  await lessons(page).filter({ hasText: "12C-Science" }).locator(".tt-open").click();
  await expect(title(page)).toHaveText("Lesson");
  await expect(page.locator(".top-bar .class-picker-name")).toHaveText("12C-Science");
});

test("Undo takes a calendar back; Cancel never takes it over; and it stays open while another page is", async ({ page }) => {
  await at(page, MONDAY);
  await read(page, MINE);
  await nav(page, "Home");
  await nav(page, "Timetable");
  await expect(page.locator(".tt-review")).toContainText("my-calendar.ics");
  await page.getByRole("button", { name: "Cancel" }).click();
  await expect(page.getByRole("heading", { name: "Your timetable isn't here yet" })).toBeVisible();

  await read(page, MINE);
  // Something that isn't a lesson, kept after all.
  await page.locator("summary").click();
  await page.getByLabel("Class of Break duty").selectOption({ label: "Keep it, no class" });
  await use(page);
  await expect(toast(page)).toContainText("40 lessons");
  await toast(page).getByRole("button", { name: "Undo" }).click();
  await expect(page.getByRole("heading", { name: "Your timetable isn't here yet" })).toBeVisible();
});

test("the school's calendar gives the terms and the days off, and the holidays are known", async ({ page }) => {
  await at(page, MONDAY);
  await addClasses(page, "12C-Science");
  await read(page, MINE, SCHOOLS);
  const review = page.locator(".tt-review");
  await expect(review.getByLabel("First day of Term 2")).toHaveValue("2027-04-06");
  await expect(review.getByLabel("Name of Mid-term break")).toHaveValue("Mid-term break");
  // The lessons say which day the second term starts on, once the first is known.
  const startsOn = (term: string) => page.getByLabel(`The day of the cycle that ${term} starts with`);
  const row = (term: string) => review.locator("tr").filter({ has: startsOn(term) });
  await expect(startsOn("Term 2")).toHaveValue("7");
  await expect(row("Term 1")).toContainText("A guess: check it");
  await expect(row("Term 2")).not.toContainText("A guess");
  await startsOn("Term 1").selectOption("8");
  await expect(startsOn("Term 2")).toHaveValue("2");
  await expect(row("Term 1")).not.toContainText("A guess");
  await startsOn("Term 2").selectOption("5");
  await expect(review).toContainText("The lessons in the calendar fit better if Term 2 starts on Day 2.");
  await review.getByRole("button", { name: "Make it Day 2" }).click();
  await expect(startsOn("Term 2")).toHaveValue("2");
  await startsOn("Term 1").selectOption("3");
  await expect(startsOn("Term 2")).toHaveValue("7");
  // What was found can be put right, or not be used: then it's asked which day it is.
  await review.getByLabel("Name of Mid-term break").fill("Half-term");
  await review.getByLabel("Use the school’s dates that are in this calendar").uncheck();
  await expect(page.locator(".tt-ask")).toBeVisible();
  await review.getByLabel("Use the school’s dates that are in this calendar").check();
  await expect(page.locator(".tt-ask")).toHaveCount(0);
  await expect(startsOn("Term 1")).toHaveValue("3");
  await review.getByRole("button", { name: "Remove Term 4" }).click();
  await expect(startsOn("Term 4")).toHaveCount(0);
  await use(page);

  for (const [time, what, back] of [
    ["2027-02-19T09:00", "Half-term", "School is back on Tuesday: Day 2."],
    ["2027-03-30T09:00", "School holidays", "School is back on Tuesday 6 Apr: Day 7."],
    ["2027-04-27T09:00", "Freedom Day", "School is back tomorrow: Day 3."],
  ]) {
    await at(page, time);
    await expect(now(page)).toContainText(what);
    await expect(now(page)).toContainText(back);
  }
  // On a day off, the next school day's lessons are there. The arrows go along the school days.
  await expect(day(page)).toContainText("Wednesday 28 Apr");
  await day(page).getByRole("button", { name: "The day before" }).click();
  await expect(day(page)).toContainText("Tuesday 27 Apr");
  await expect(day(page)).toContainText("Freedom Day");
  await day(page).getByRole("button", { name: "The day before" }).click();
  await expect(day(page)).toContainText("Monday 26 Apr");
  await expect(day(page).getByRole("button", { name: "Day 1", exact: true })).toBeVisible();
  await day(page).getByRole("button", { name: "Next school day" }).click();
  await expect(day(page)).toContainText("Wednesday 28 Apr");

  // At the end of the year it asks for the next dates.
  await at(page, "2027-12-06T09:00");
  await expect(page.locator(".import-note.warn")).toContainText("The last term that has dates ended on 1 Oct.");
});

test("a timetable can be typed: the day is asked, and a lesson is changed and removed", async ({ page }) => {
  await at(page, MONDAY);
  await nav(page, "Timetable");
  await page.getByRole("button", { name: "Type it yourself" }).click();
  const dialog = page.getByRole("dialog");
  const add = async (on: number, name: string, start: string, end: string) => {
    await page.getByRole("button", { name: `Add a lesson on Day ${on}`, exact: true }).click();
    if (name === "7B-Science") await dialog.getByLabel("Class").selectOption({ label: name });
    else {
      await dialog.getByLabel("Class").selectOption({ label: "Something else, without a class" });
      await dialog.getByLabel("What it is").fill(name);
    }
    await dialog.getByLabel("Starts at").fill(start);
    await dialog.getByLabel("Ends at").fill(end);
    await dialog.getByRole("button", { name: "Add" }).click();
    await expect(dialog).toHaveCount(0);
  };
  await page.getByRole("button", { name: "Add a lesson on Day 1", exact: true }).click();
  await dialog.getByRole("button", { name: "Add" }).click();
  await expect(dialog.getByRole("alert")).toHaveText("Choose the class.");
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await add(1, "7B-Science", "08:30", "09:15");
  await add(1, "Break duty", "10:00", "10:25");
  await add(6, "7B-Science", "10:25", "11:10");

  await page.getByRole("button", { name: "Day", exact: true }).click();
  await expect(now(page)).toContainText("Which day is it?");
  await now(page).getByRole("combobox").selectOption("1");
  await expect(now(page)).toContainText("7B-Science");
  await expect(next(page)).toContainText("Break duty");
  // (A duty has no class to link it to.)
  await expect(next(page).getByRole("button")).toHaveCount(0);

  // The usual times are a click, and Undo brings back what was removed.
  await lessons(page).filter({ hasText: "7B-Science" }).getByRole("button", { name: "Change 7B-Science at 08:30" }).click();
  await dialog.getByRole("button", { name: "10:25–11:10" }).click();
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(lessons(page).filter({ hasText: "7B-Science" })).toContainText("10:25");
  await lessons(page).filter({ hasText: "Break duty" }).getByRole("button", { name: /Change/ }).click();
  await dialog.getByRole("button", { name: "Remove" }).click();
  await expect(lessons(page)).toHaveCount(1);
  await toast(page).getByRole("button", { name: "Undo" }).click();
  await expect(lessons(page)).toHaveCount(2);

  // Today turns out to be Day 6: the other lessons are on.
  await day(page).getByRole("button", { name: "Day 1", exact: true }).click();
  await page.getByLabel("The day of the cycle that Monday 18 Jan is").selectOption("6");
  await expect(lessons(page)).toHaveCount(1);
  await expect(toast(page)).toContainText("Monday 18 Jan is Day 6");
});

test("lessons of a class that comes later are linked to it, all at once", async ({ page }) => {
  await at(page, "2027-01-19T08:40");
  await read(page, MINE);
  await use(page);
  await expect(now(page)).toContainText("9E NS");
  await expect(page.locator(".tt-loose")).toHaveCount(0);

  await addClasses(page, "9E-Science");
  await nav(page, "Timetable");
  const loose = page.locator(".tt-loose");
  await expect(loose).toContainText("9E NS, 4 in the cycle:");
  await expect(loose.getByRole("combobox")).toHaveValue("class 9E-Science");
  await loose.getByRole("button", { name: "Link it" }).click();
  await expect(loose).toHaveCount(0);
  await expect(now(page)).toContainText("9E-Science");

  // Or from one of the lessons, with the others of its name.
  await next(page).getByRole("button", { name: "Link it to a class" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Class", { exact: true }).selectOption({ label: "7B-Science" });
  await expect(dialog.getByLabel("The other 8 lessons called 12C PHSC too")).toBeChecked();
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(toast(page)).toContainText("12C PHSC is 7B-Science now, in all 9 lessons");
  await expect(next(page)).toContainText("7B-Science");
});

test("the settings have the cycle, the terms, the days off and the public holidays, with a month to see them in", async ({ page }) => {
  await at(page, MONDAY);
  await settingPage(page, "Timetable", "Terms and days off");
  const month = page.getByRole("region", { name: "A month with the days of the cycle" });
  const date = (n: number) => month.locator("td:not(.other)").filter({ hasText: new RegExp(`^${n}(Day|$)`) });
  await expect(month).toContainText("There’s no term in this month.");

  // A term that starts on Day 3: every second Monday is Day 1.
  await page.getByLabel("First day of a new term").fill("2027-01-13");
  await page.getByLabel("Last day of a new term").fill("2027-03-19");
  await page.getByRole("button", { name: "Add" }).first().click();
  await expect(page.getByLabel("Name of Term 1")).toHaveValue("Term 1");
  await expect(date(18)).toHaveText("18Day 6");
  await expect(date(25)).toHaveText("25Day 1");
  await expect(date(12)).toHaveText("12");
  // The school starts with another day.
  await page.getByLabel("The day of the cycle that Term 1 starts with").selectOption("8");
  await expect(date(18)).toHaveText("18Day 1");

  // A day off takes its own day with it, or the count waits for it.
  await page.getByLabel("Name of a new day off").fill("Sports day");
  await page.getByLabel("First day of a new day off").fill("2027-01-19");
  await page.getByRole("button", { name: "Add" }).last().click();
  await expect(date(19)).toHaveText("19");
  await expect(month).toContainText("19 Sports day");
  await expect(date(20)).toHaveText("20Day 3");
  await page.getByRole("button", { name: "Back to Settings" }).click();
  await expect(setting(page, "Terms and days off")).toContainText("1 term, and 1 other day or break.");
  await page.getByLabel("After a day off", { exact: true }).selectOption("Day 2 off, then Day 2");
  await expect(date(20)).toHaveText("20Day 2");

  // In a cycle of six, the eighth day is the second one. (13, 14, 15, 18 and 20 January are Days 2 to 6.)
  await page.getByLabel("Days in the cycle", { exact: true }).selectOption("6 days");
  await expect(date(21)).toHaveText("21Day 1");

  // The public holidays, worked out by ClassKernel.
  await page.getByRole("button", { name: "More about Public holidays" }).click();
  await expect(page.locator(".tt-holidays li")).toHaveCount(14);
  await expect(page.locator(".tt-holidays")).toContainText("Mon 22 Mar Human Rights Day (observed)");
  for (const _ of ["February", "March"]) await month.getByRole("button", { name: "The next month" }).click();
  await expect(date(22)).toHaveClass(/public/);
  await page.getByRole("checkbox", { name: "Public holidays" }).click();
  await expect(date(22)).not.toHaveClass(/public/);
});

test("the term dates are opened from the timetable too, can be read from the school's calendar, and lead back to it", async ({ page }) => {
  await at(page, MONDAY);
  await addClasses(page, "10F-Science", "10A-Science");
  await read(page, MINE);
  await use(page);
  await nav(page, "Timetable");
  await page.getByRole("button", { name: "Add the term dates" }).first().click();
  await expect(title(page)).toHaveText("Settings›Terms and days off");

  await page.getByRole("button", { name: "Read the school’s calendar" }).click();
  await choose(page, SCHOOLS);
  await page.getByRole("button", { name: "Use these dates" }).click();
  await expect(toast(page)).toContainText("The school’s dates are in");
  await expect(page.getByLabel("Name of Term 4")).toHaveValue("Term 4");
  await page.getByRole("button", { name: "Back to Timetable" }).click();
  await expect(title(page)).toHaveText("Timetable");
});

test("Home shows what's on and next, with the way to it, once there's a timetable", async ({ page }) => {
  await at(page, MONDAY);
  await expect(page.locator(".tt-strip")).toHaveCount(0);
  await addClasses(page, "10F-Science", "10A-Science");
  await read(page, MINE);
  await use(page);

  await nav(page, "Home");
  const strip = page.getByRole("region", { name: "Your timetable today" });
  await expect(strip).toContainText("Day 6");
  await expect(strip).toContainText("Now10F-Scienceuntil 09:15 · Lab 4");
  await expect(strip).toContainText("Next10A-Scienceat 10:25 · Lab 4");
  await strip.getByRole("button", { name: "Open the lesson" }).click();
  await expect(title(page)).toHaveText("Lesson");
  await expect(page.locator(".top-bar .class-picker-name")).toHaveText("10F-Science");

  // On a Friday afternoon, it's Monday's first lesson.
  await at(page, "2027-01-22T15:00");
  await nav(page, "Home");
  await expect(strip).toContainText("Next10A-Scienceon Monday at 07:45, Day 1");
  await strip.getByTitle("Open the timetable (Alt+0)").click();
  await expect(title(page)).toHaveText("Timetable");
});

test("a file that isn't a calendar is refused, and says why; one without details says what to do", async ({ page }) => {
  await at(page, MONDAY);
  await nav(page, "Timetable");
  await page.getByRole("button", { name: "Read it from a calendar" }).click();
  await choose(page, { name: "class list.csv", text: "Surname,Name\nAdams,Ben" });
  await expect(page.getByRole("alert")).toContainText("class list.csv");
  // With a good one, the other is still mentioned.
  const busy = MINE.text.replace(/SUMMARY:.*/g, "SUMMARY:Busy").replace(/(LOCATION|DESCRIPTION):.*\r\n/g, "");
  await choose(page, { name: "busy.ics", text: busy }, { name: "notes.txt", text: "Hello" });
  await expect(page.getByRole("alert")).toContainText("notes.txt");
  await expect(page.locator(".tt-review")).toContainText("This calendar was saved without its details");
  await expect(page.getByRole("button", { name: "Use this timetable" })).toBeDisabled();
  // The right one goes with it.
  await choose(page, MINE);
  await expect(page.getByLabel("Class of 10F PHSC")).toBeVisible();
});
