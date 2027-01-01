# ClassKernel documentation

ClassKernel is an offline classroom manager for teachers: your timetable, the register, seating plans, a live lesson you
run from the seating plan, behaviour, marks, dashboards and parent reports, plus optional teaching tools. Everything is
saved as plain files in a folder you choose.

![ClassKernel's Home page](images/home.png)

For a short tour with numbered pictures, see the [README](../README.md).

## User guide

1. [Getting started](user-guide/01-getting-started.md) — install, choose a data folder, find your way around, privacy on the big screen
2. [Setting up a class](user-guide/02-setting-up-a-class.md) — the Class page: import your class lists (or create a class yourself), draw the room, seating rules, and the class's details
3. [Attendance](user-guide/03-attendance.md) — take the register
4. [Seats](user-guide/04-seats.md) — seating plans, Randomise, the once-per-lesson lock and reseat PIN
5. [Lesson](user-guide/05-lesson.md) — record behaviour and attendance from the seating plan (list, grid or round pop-up), trips outside, notes, Pick a student, batch entry, teaching mode, Start and End lesson
6. [Behaviour log and notes](user-guide/06-behaviour-log.md) — filter and correct behaviour entries, the Outside log; quick notes, detailed notes in sections, Form F
7. [Marks](user-guide/07-marks.md) — assessments, quick marking, the per-question grid, the calculator, viewing results, the markbook, weighting, marks from a spreadsheet, levels and symbols
8. [Dashboards and parent reports](user-guide/08-dashboards-and-reports.md) — class and student dashboards, seating insights, printed reports
9. [Teaching tools](user-guide/09-teaching-tools.md) — timers, a clock and a noise meter; graph paper, graphs, free-body diagrams, energy profiles and question variants for papers; the Physics and Chemistry simulations and the periodic table; and practicals with a phone's sensors
10. [Settings](user-guide/10-settings.md) — every setting, in six sections (Screen, Lesson, Marks, Notes, Data and Timetable), the search that finds them, and the export to Excel
11. [Your data and backups](user-guide/11-your-data.md) — where data lives, syncing, sending changes to Google Drive in batches, backups and restore, if Google Drive isn't ready, troubleshooting
12. [Keyboard shortcuts](user-guide/12-keyboard-shortcuts.md) — every key: F1 for the list, Alt and a number for the pages, Ctrl+K for the tools, the register and the lesson from the keyboard, Space for the simulations, and undo
13. [Timetable](user-guide/13-timetable.md) — what's on now and next, with the way to that lesson; read your timetable from a calendar (.ics) or type it; the school's cycle, terms, holidays and public holidays

## Quick start

1. **Install** it (see [Install](../README.md#install) for where to get the installer) and choose a data folder (ideally
   inside OneDrive or Google Drive).
2. **Import class lists** on Home: choose the school's Excel file or PDF, or paste the names. It makes your classes with
   their students.
3. Draw the room under **Class → Room**. Classes in the same lab can share it.
4. **Seating** on the class's Home card, then **Randomise**. This starts the lesson and marks the class present.
5. Mark any absences on **Attendance**, then teach from **Lesson**: tap a seat to record behaviour.
6. Press **End lesson** at the end.

**Timetable → Read it from a calendar** takes your timetable from Adam, Outlook or Google Calendar. From then on, Home and
the [Timetable](user-guide/13-timetable.md) page show the next lesson, one click away.

## Reference

- [Data file reference](data-files.md) — every file in the data folder, column by column
- [Development](development.md) — building, testing, architecture, retaking the screenshots
- [Adding a tool](../src/plugins/README.md) — how the optional tools (plugins) are written
