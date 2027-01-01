# Development

[← Contents](README.md)

## Prerequisites

- **Node.js 22** (what CI uses) and npm.
- For the desktop app: **Rust** (stable) and the [Tauri 2 prerequisites](https://v2.tauri.app/start/prerequisites/)
  — on Windows, the WebView2 runtime; on Linux, `webkit2gtk`.

## Commands

```bash
npm install
npm run dev               # the UI in a browser, with an in-memory demo class (no Rust needed)
npm test                  # unit tests (Vitest)
npm run test:e2e          # browser tests: builds the app and clicks through it in Chromium
npm run docs:screenshots  # retakes the README's and the user guide's pictures into docs/images/
npm run tauri dev         # the full desktop app
npm run tauri build       # the Windows installer (NSIS .exe) in src-tauri/target/release/bundle/nsis/
npm run build:tools       # the tools website (the tools without the class pages) in dist-tools/
node scripts/gen-icons.mjs  # regenerates the app icons
```

The first time you run the browser tests or the screenshots, install the browser with
`npx playwright install chromium`.

## Demo mode

Outside the desktop app (`npm run dev`, the browser tests, the screenshots) there is no file system, so the app
starts in **demo mode**: `src/lib/demo.ts` seeds an in-memory data folder with one class, *7B-Science* — 24 students,
a room of double desks, four weeks of attendance, behaviour, trips outside and ended lessons, a topic bank, and four
assessments including one marked per question. A banner says so; nothing is saved.

Open it with `?simulate=folder-missing` (and optionally `&wait=<seconds>`) to try what happens when the data folder
isn't there at launch: the demo folder is copied to "this computer's copy" and hidden. In the browser console,
`__ckDemo.folderBack()` brings it back, and `__ckDemo.editOnDrive(path, text)` changes a file in it meanwhile, as
another computer would (`src/lib/demoMissingFolder.ts`, used by `e2e/offline.e2e.ts`).

## How it fits together

| Layer | Where | Notes |
| --- | --- | --- |
| UI | `src/components/` | React + TypeScript, built with Vite. Material Design 3 styling in `src/styles.css` (colours named by meaning in its `:root`, with dark values under `:root[data-theme="dark"]` for the screen only, so printing stays light, and the navy-and-gold scheme's roles under `:root[data-palette="navy"]` (and with `[data-theme="dark"]`); the theme choice lives in `lib/theme.ts` and `store/theme.ts`; each tool's own styles beside it in `src/plugins/`); dialogs share `components/Modal.tsx`; icons in `components/Icon.tsx`. Settings has a folder of its own (`components/settings/`: see [A setting](#a-setting)), as do the Marks screens (`components/marks/`), the page where the room is arranged (`components/room/`), the one for importing students (`components/import/`) and the timetable (`components/timetable/`). Charts with Recharts, Markdown with marked. |
| State | `src/store/appStore.ts` | One Zustand store: the open class's data, preferences, navigation, dialogs and toasts. Every setter saves to disk straight away. Beside it: `roomEdit.ts` (each change on the room page, with its undo steps), `sharedRooms.ts` (one room for several classes), `importStudents.ts` (carries out an import, and takes it back) and `timetable.ts` (from a lesson to its class, and changes to the timetable with their undo). |
| Hooks | `src/hooks/` | The live lesson (`useLessonSession`), batch entry and the animated seat shuffle, shared by the room plan and the side panel. The keyboard: the keys that work on every screen (`useAppShortcuts`) and a page's single letters (`usePageKeys`), with the list F1 shows and the rules they share in `lib/shortcuts.ts` (a unit test checks the user guide names every key). |
| Domain logic | `src/lib/` | Pure, unit-tested modules: `seating.ts` (seat assigner), `stats.ts` (marks, weighting, ranks) and `insights.ts` (dashboards, reports, written summaries), `lessons.ts` (seating insights), `exporter.ts` + `xlsx.ts` (spreadsheet export, with a small built-in `.xlsx` writer instead of a dependency), `markSheet.ts` (marks templates and their import, read by the built-in `xlsxRead.ts`), `rosterSheet.ts` (the workbook of classes and students), the import of class lists (see [Reading class lists](#reading-class-lists)), the timetable (see [The timetable and the school's calendar](#the-timetable-and-the-schools-calendar)), `questionMarks.ts` (marks moving with their questions, their totals, and the questions' ids), `undo.ts` (taking one change back), `roomGeometry.ts` (where things stand in the room), `roomArrangements.ts` (rows, groups, a horseshoe), `roomHistory.ts` (undo steps on the room page) and `sharedRooms.ts` (who keeps their seat in another room), `format.ts` (SA number formatting), `time.ts` (UTC storage, zone display), `pin.ts`, `privacy.ts`. |
| Storage | `src/lib/repo.ts`, `src/lib/csv.ts`, `src/lib/dataRows.ts`, `src/lib/fs.ts` | `repo.ts` maps everything onto the `.csv` / `.md` files (see [Data file reference](data-files.md)). `fs.ts` is either the Tauri backend or an in-memory file system for demo mode, wrapped in `MirrorFS` (repeats each save in this computer's copy, or works in that copy under the data folder's own paths) and `QueuedFS` (writes to one file in order, a burst collapsed, all held back while something needs the folder to stay as it is). |
| This computer's copy | `src/lib/offline.ts`, `src/lib/batchSync.ts`, `src/lib/merge.ts`, `src/lib/totals.ts`, `src/lib/clashes.ts` | `offline.ts`: the copy itself, its starting point and the marker, and the decision at boot. `batchSync.ts` sends this computer's changes to the data folder, in batches while it's there and all at once when it's back, with a 3-way, row-by-row join (`merge.ts`; `FILE_RULES` in `repo.ts` says how each file joins). `totals.ts` then puts right the totals of tests marked per question and what those tests are out of, and `clashes.ts` says in words what both computers changed. |
| Tools | `src/plugins/` | The teaching tools, compiled in and lazily loaded, opened from the Tools list. See [`src/plugins/README.md`](../src/plugins/README.md) to add one. |
| Desktop shell | `src-tauri/` | Minimal Rust (Tauri 2): `read_text`, `read_text_opt`, `write_atomic`, `write_binary`, `path_exists`, `mkdirs`, `list_dir`, `rename_path`, `snapshot_backup` (which also refreshes this computer's copy), and `copy_folder` / `remove_local` (only inside the app's own local folder), all on the blocking pool; the file operations are in `fsops.rs` with tests (`rustc --edition 2021 --test src-tauri/src/fsops.rs`, likewise `backup_policy.rs` and `links.rs`; CI runs all three). Plus the dialog plugin for folder and save-as pickers, and the single-instance plugin so a second launch focuses the open window. The window opens hidden (`tauri.conf.json`) and the page shows it once its first screen is drawn and the window is painted in the theme's colours (`store/theme.ts`), so a dark theme never flashes white; `lib.rs` shows it anyway after 4 s if the page never gets that far. A strict CSP (`default-src 'self'`); the page makes no network requests. A link that leads out of the app (in a class's notes) is opened in the computer's browser instead of in the window (`links.rs`, with the `open` crate). The updater plugin (Rust side) fetches the release list and installer from GitHub, only when asked (`lib/updates.ts`, Settings → Data). |
| Tools website | `src/tools/`, `.github/workflows/tools-site.yml` | `vite build --mode tools` renders `ToolsApp` instead of `App` (`main.tsx`): the tools whose manifest isn't marked `needsClassData` or `fullToolbox` (`webTools()`; the 17 `fullToolbox` tools are on ClassKernel Science behind its password, and this site has none), each at its own `#/<id>` address, on the app's store started as in demo mode, always in the navy-and-gold palette. The front page (`ToolsHome.tsx`) lists them under the manifest's `group` (`TOOL_GROUPS` in `registry.ts`: Classroom, Assessment Tools, Physics, Chemistry, Phone Sensors; an empty group isn't shown), with a search by topic (`find.ts`); its own styles are in `tools-site.css`, all under `.tools-site`. Published to GitHub Pages only when that workflow is started by hand (this fork doesn't use it), and by this workflow alone (a second Pages workflow would publish the unbuilt files over it: a blank page). |

### A setting

Every setting is an entry in `components/settings/catalogue.ts`: its section, its name, the one short line under it, what
**More** opens, and other words that it may be looked for by. The page and its search box both read that list, so a setting
can't be on the page without being found. To add one:

1. Put it in `UserPrefs` (`lib/types.ts`), and in `loadUserPrefs` and `saveUserPrefs` (`lib/repo.ts`).
2. Add it to the catalogue with `pref(...)`. That alone gives it its row: a drop-down if it has `options`, a box if it has a
   `hint`, and a switch otherwise (`PrefRow` in `Row.tsx`).
3. If it needs more than that, give it a row of its own in `rows.tsx`. A big table is a page of its own (`PAGES` in
   `SettingsView.tsx`), opened by a `PageRow`.

Keep the line short, and a section to what fits on a laptop's screen. `e2e/settings-page.e2e.ts` opens every setting in the
catalogue at 1 280 × 640 and 1 366 × 768, and fails if one isn't in view within two clicks.

The settings under **Screen** belong to the computer: they're in its `localStorage` (`lib/screenPrefs.ts`), and laid over
those of the data folder as they are read (`loadPrefs` in `appStore.ts`). A new one goes in `KEYS` there.

### Reading class lists

A list goes through four steps, each a module of its own in `src/lib/`:

1. **`listFile.ts`** opens it, by what's in the file and not by its name: `.xlsx` (`xlsxRead.ts`), Excel's older `.xls`
   (`xlsRead.ts`), a PDF, a `.csv`, a web page that calls itself `.xls`, or pasted text. Each becomes rows of cells.
   For a PDF, `pdfRead.ts` works out where each piece of text stands, with Mozilla's pdf.js (`pdfjs-dist`), and
   `pdfTable.ts` makes rows and columns of them. pdf.js is only loaded when somebody picks a PDF, and runs on this
   computer like everything else.
2. **`classList.ts`** finds the classes, the headings and the students in those rows, with `listColumns.ts` (what a column
   holds, from its heading or from what's in it), `classTitles.ts` (what the name of a class says) and `names.ts` (first
   names and surnames, and which names may be the same person's).
3. **`importPlan.ts`** works out what an import would do: which class each list goes into, and who is new, changed or not
   on it. It changes nothing. The page shows this plan, and adds what the teacher settles (`Choices`).
4. **`importStudents.ts`** (in `src/store/`) makes the plan again from the files as they are when **Import** is pressed. If
   it's the same as the one on screen, it's saved, and what it changed is kept for **Undo**. If not, nothing is saved and
   the page shows the new one.

A wrong guess must be easy to see and to put right, and what can't be known is asked. So a similar name is never taken
for the same person, and nobody is taken out without a tick. For a list that isn't read well, first add a made-up one of
the same kind to `classList.test.ts` or `listFile.test.ts`: never a real one, as the repository is public.

### The timetable and the school's calendar

A lesson isn't on a date but on a **day of the cycle** (`TimetableEntry`), and dates are turned into those days:

- **`schoolDays.ts`** says which day of the cycle a date is, or why there's no school. It counts from the first day of the
  term, which has the number that the teacher gave it, in one of two ways (`cycleKind`). The public holidays are worked out
  by `publicHolidays.ts` from the Act and the date of Easter: no list to keep up to date.
- **`timetable.ts`** finds what's on now and next (`nowAndNext`), and has the words for it.

A calendar becomes a timetable in steps, like a class list:

1. **`calendarFile.ts`** opens the file, and **`ics.ts`** reads what's in it from half a year ago to a year ahead: time zones,
   also by the names that Outlook gives them, and events that come back, with the dates that were moved or taken out.
2. **`calendarLessons.ts`** puts things with the same name together, decides which are lessons and of which class, and finds
   the lessons of each day of the cycle: what's there on at least half of that day's dates. **`calendarTerms.ts`** looks
   for the terms and the days off.
3. **`calendarPlan.ts`** works out what would come of it, with what the teacher chose (`CalendarChoices`). It changes
   nothing. The page shows this plan, and **Use this timetable** saves it.

A calendar can have anything in it. So what isn't plainly a lesson is left out until the teacher says otherwise, it's never
written to a file, and the page forgets it all when it's closed (`components/timetable/state.ts`).

### Design points worth keeping

- **Plain files, written atomically.** Every write goes to a temporary file, is flushed to the disk, and is then renamed
  over the original, so a sync client never sees half a file and a power cut doesn't leave a damaged one. (Without the
  flush, the rename can reach the disk seconds before the contents do.) A save flushes the rename too, so what's saved
  stays saved. A drive that can't flush, as some network drives can't, works as if it hadn't been asked.
  `snapshot_backup` copies the data folder into a backup at each launch, and keeps all of today's and the last from each
  of the 14 most recent earlier days with one (`backup_policy.rs`). It flushes each file
  only when the backups are on this computer: on a cloud or network drive that could take long, and saves wait for it.
  A file it can't read doesn't stop it: the rest is copied, and the app is told which are missing (`Notice` in
  `appStore.ts`). This computer's first copy isn't worked in without one of its files.
- **A failed save is kept by its file.** `QueuedFS.save` keeps what was to be in a file that couldn't be written, until
  that file is written. Reading the file gives that version, so nothing older is shown or saved over it. The banner
  names all of them, so a save that works doesn't hide one that didn't. Several files saved together go through
  `allSaved`, which tries each of them. A change that needs more than its files written again is `asWhole` in `guarded`.
- **What Excel saved is read as it was meant.** `dataRows.ts` turns decimal commas, slashed dates and words in other
  capitals into what the app itself saves, for `repo.ts` and for `merge.ts`, which would otherwise see a change in every
  row. What can't be read isn't guessed at: it's named (`unreadableIn`). A new column with a number, a date or a fixed
  set of words belongs in its list.
- **UTC on disk, the chosen zone on screen.** Timestamps are stored as ISO 8601 UTC; `time.ts` shows them in the
  zone from Settings.
- **One class at a time.** The store's setters write to the class that is open, so nothing begun in one class may
  finish in the next. `App` gives each class its own copy of a page (its `key`), `openClass` takes an Undo away, and
  whatever finishes later (the seat shuffle, a message after a save) first checks its class is still open.
- **Undo takes back one change.** It works on the data as it is when pressed (`undo.ts`), never by putting an old copy
  of a list back: changes may have come in from another computer since. The room page's steps work in the same way
  (`roomHistory.ts`): each holds what one change did to the desks it touched.
- **A desk keeps its number, and a student their row.** *Desk 5* is written into the lessons that are saved, so a desk
  has its number for good (`withDeskNumbers` in `tables.ts`), and a new one doesn't get a number that a saved lesson
  has. The seats at a desk that is taken out stay in `seating.csv`: they count as empty places (`seatsInRoom` in
  `seating.ts`), and are there again if the desk comes back.
- **A class's own drawing stays while it shares a room.** Its `class.md` names the shared room (`layout`), and that
  room is read and saved instead (`store/sharedRooms.ts`). If the room can't be read, the class shows its own drawing
  and nothing is saved over the shared one.
- **A question's number is for people, its id is for joining.** Taking a question out renumbers the ones after it. In
  memory a mark goes by its question's number; the files also hold the question's id, which never changes, and
  `merge.ts` goes by that. A class's questions get their ids all together, each its number at the time, so two
  computers give the same ones.
- **A question taken out stays out.** When both computers changed a test's questions, they are joined one by one. One
  that either took out isn't brought back, even if the other changed it: its marks went with it, so it would come back
  blank, and a blank counts as 0. The questions page joins in the same way what comes in while it is open.
- **A total goes with the marks it was added up from.** A test's questions, marks and totals are three files, and each
  can come from another computer, or be sent, before the others. So the totals are added up when a class is read
  (`withQuestionTotals`), and joining files leaves a total alone that is ahead of its marks (`totals.ts`). What a test is
  out of is in a fourth file, and goes with its questions in the same way (`withQuestionCounts`).
- **What is typed during a send stays.** The app saves a file as a whole, from what it has in memory. So a send
  (`batchSync.ts`) first works out what each file is to be, and puts what came from another computer in this computer's
  copy only if nothing was saved there since it was read. The base for the next join follows once the app has read it: a
  save from just before that would otherwise look like taking the other computer's change back. A class's test files go
  together, or all wait for the next pause. `sending.test.ts` types a mark at every step of a send.
- **The copy stands in for the folder.** The app opens from this computer's copy and works in it, under the folder's own
  paths (`MirrorFS`), whether the folder is there or not. So what Google Drive shows at that moment doesn't matter,
  nothing is opened again when the folder comes back, and this computer's changes are always sent in the same way. The
  copy, its starting point and the marker stay when the app closes, and the next start goes on from there. The app only
  works in the folder itself until its first copy is made, while a class or a shared room gets another name or a shared
  room is deleted, and with **Copy on this computer** off.
- **Not there isn't removed.** Google Drive may not show a file, a class or most of the folder for a moment, while it
  catches up. So a file the folder held and doesn't show waits, with its class's test files. It counts as removed
  (`findRemoved` in `batchSync.ts`) at a pause, once every look for ten minutes has missed it while the rest of the
  folder was there, or for an hour in any case; a class at once if a new class has the very same class list, as it was
  renamed then. While the app works in the folder itself, `MirrorFS` remembers which files were there, and `readClass`
  (`appStore.ts`) doesn't open a class without them.
- **Empty isn't cleared.** The app always writes a list's column names, so a file with nothing in it is damaged or still
  on its way (`isEmptied` in `dataFiles.ts`). It's treated as one that isn't there: this computer's version stays, and
  goes back only when the teacher presses **Put back**.
- **Closing loses nothing.** Every save is registered (`guarded` in `appStore.ts`), and the window closes once they're
  all on the disk: after the last send, and again at the very end for what was typed during it. `closing.test.ts` types a
  mark at every step. If something still couldn't be saved by then, the teacher is asked first (`mayClose`).
- **A box shows what is saved.** Marks and weights can change while their page is open, when another computer's come in.
  So those boxes are `SavedInput`s, not inputs filled once with `defaultValue`: only the box being typed in shows what
  is typed, until it is left.
- **A fault stays where it is.** Each page and each tool sits in an `ErrorBoundary`, so one that breaks shows a
  message in its place and the rest of the app carries on.
- **Privacy first.** Screens with individual data sit behind `PrivacyGate`, which re-arms on every navigation. So does
  the list after a join (`FolderBanner`) when it names students, as it shows above every page.
- **Per-computer conveniences in `localStorage`**: the data-folder path, the rail state, the once-per-lesson seat
  lock, the lesson start and the picker's no-repeat list (`src/lib/lessonState.ts`).

## Releases and updates

Tagging `v<major>.<minor>.<patch>` builds the installer with that version and attaches it to a GitHub release.
Installed copies find it through `latest.json` on the newest release (`scripts/latest-json.mjs` writes it), and
only accept an installer signed with this project's update key:

- The **public** key is in `src-tauri/tauri.conf.json` (`plugins.updater.pubkey`).
- The **private** key is the repository secret `TAURI_SIGNING_PRIVATE_KEY` (with
  `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` if the key has one). Keep a copy somewhere safe: without it, installed
  copies can never be updated again and everyone has to reinstall by hand. To start over, run
  `npx tauri signer generate`, put the new public key in `tauri.conf.json` and the new private key in the secret.
- Without the secret, CI still builds an installer (with a warning); it just can't be offered as an update.

This fork looks for updates at its own releases, but has no key of its own yet: the public key in `tauri.conf.json` is
still the original project's. So its releases have no `latest.json`, and **Check now** (Settings → Data) says *"No update has been
published yet"*. Once the fork has its own key (generated as above), copies installed before then need the next
installer run by hand once, as they only accept the old key.

Builds from a branch are numbered `<major>.<minor>.<run number>` from the version in `tauri.conf.json`, so give a
release a higher major or minor than that file has, or copies installed from a branch build won't see it as newer.

This signing is Tauri's own and is free. It is separate from a Windows code-signing certificate, which is what
would stop the SmartScreen warning when the installer is first run; the project doesn't have one.

## Tests

- **Unit tests** — `src/**/*.test.ts`, run by Vitest in Node: CSV round-trips, the seat assigner, stats and
  insights, the spreadsheet export, the seat lock, the PIN, table grouping, time zones and the tools' maths (the
  motion graphs are checked by differentiating the position and integrating the velocity back). They run in CI.
- **Browser tests** — `e2e/*.e2e.ts`, run by Playwright against the built app in demo mode, with a fresh demo
  class for every test and a fake microphone for the noise meter. They cover every page and every setting, the timetable
  at set times of a school year (`e2e/calendars.ts` makes the calendars), importing the class lists in `e2e/lists/`
  (made-up names, in files made by the programs that school systems use), a lesson from register to End lesson, changing
  class part-way through something, marking (including the row highlighting) and each tool, and fail if anything reaches
  the browser console as an error (except `page-crash.e2e.ts`, which breaks a page on purpose). `tools-site.e2e.ts` does
  the same for the tools website, served on a second port. They run in CI beside the installer build (a failure shows on
  the pull request but doesn't stop the installer).

## The screenshots

The pictures in [`docs/images/`](images/) come from `scripts/screenshots/`: Playwright scripts that drive the built app
in demo mode (in a 1280 × 800 window, in a South African locale and time zone).

- `guide.shots.ts` takes the user guide's: full-screen shots and close-ups of the buttons the guide describes.
- `readme.shots.ts` takes the README's (`readme-*.png`), at twice the sharpness, with the parts of the page numbered.
  `callouts` in `camera.ts` draws the numbers over the live page, each found by its button or label, so they move with
  the interface. The README explains them in the same order in a list under each picture (the Lesson picture's is under
  *Lesson*): change both together.

Re-run them after a change to the interface so the pictures keep matching the app:

```bash
npm run docs:screenshots
```

It reuses a preview server already running on port 4173, or builds and starts one. To retake one set, add its name:
`npm run docs:screenshots -- -g attendance`. Then reduce the new pictures to 256 colours with any PNG optimiser (e.g.
`pngquant`): it can't be seen, and it makes them about a third of the size.

## CI and releases

`.github/workflows/build.yml` runs on every push and pull request: the unit tests and a production build on Ubuntu,
then the Windows NSIS installer on `windows-latest`, uploaded as a build artifact. Pushing a tag `v*` also attaches
the `.exe` to a GitHub release.

A new fork has none of this running, so it has no installer to download. To start it:

1. Open the repository's **Actions** tab and enable the workflows. From then on every push is tested and builds an
   installer, under **Artifacts** on the run's page.
2. To publish a release, push a tag: `git tag v1.2.0`, then `git push origin v1.2.0`. The installer appears on the
   Releases page.
3. For **Check now** under Settings → Data to work, give the fork an update key of its own (see
   [Releases and updates](#releases-and-updates)).

`.github/workflows/tools-site.yml` can publish the tools website, but this fork doesn't use it: the tools are on
ClassKernel Science instead. It runs only when someone starts it by hand, and needs Pages switched on first
(**Settings → Pages → Source: GitHub Actions**). The site it makes has no password, so the tools on it are open to
everyone.
