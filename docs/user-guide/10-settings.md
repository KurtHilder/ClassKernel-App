# 10. Settings

[← Teaching tools](09-teaching-tools.md) · [Contents](../README.md) · Next: [Your data and backups →](11-your-data.md)

Open **Settings** at the foot of the navigation rail. The list on the left has six sections. Beside it are the settings
of the section you choose, one on each row.

![Settings: the sections on the left, and the settings of Screen beside them](../images/settings-screen.png)

| Section | What you set there |
| --- | --- |
| [Screen](#screen) | Text size, light or dark, colours, and what your class may see. Only for this computer. |
| [Lesson](#lesson) | Teaching mode, the student pop-up, the reseat PIN and your behaviour buttons |
| [Marks](#marks) | Which way Enter moves, levels or symbols, exam weighting, topics, cognitive levels, and the names on parent reports |
| [Notes](#notes) | The size of the writing, and the sections of a detailed note |
| [Data](#data) | Your data folder, backups, the export to Excel, updates and the time zone |
| [Timetable](#timetable) | Your school's cycle, terms and holidays |

- **More** opens the rest of the explanation under a row.
- **Every change is saved at once.** What you type in a box is saved when you leave the box.
- **Edit ›** and **Open ›** open a page of their own. The arrow at the top left takes you back.
- Settings opens where you left it.
- **Shortcuts**, under the list, shows every [keyboard shortcut](12-keyboard-shortcuts.md). So does **F1**, on any page.

## Find a setting

Type a word in **Find a setting**, such as `pin`, `dark` or `backup`. The cursor is there when Settings opens, so you
don't have to click first. You can change what it finds straight away, without going to its section.

![Looking for "seat": settings from two sections, and two pages that are somewhere else](../images/settings-search.png)

The search also finds what has its own place somewhere else, and **Open ›** takes you there:

| Looking for | Where it is |
| --- | --- |
| The students, the room, the seating rules, a class's grade or colour | The [Class](02-setting-up-a-class.md#the-class-page) page |
| Importing class lists, and the spreadsheet to fill in | [Home](02-setting-up-a-class.md#import-your-class-lists), or **Class → Students** for one class |
| Switching a tool on or off | Not needed: every tool opens from **Tools**. [Pin](09-teaching-tools.md#pin-the-tools-you-use) one to keep it on Home. |
| Your lessons | The [Timetable](13-timetable.md) page |

## Screen

These settings belong to **this computer** only. So the computer at the board can have big text and privacy mode on, while
your laptop has neither. They aren't saved in your data folder.

| Setting | At first | What it does |
| --- | --- | --- |
| **Text size** | 100% | **125%**, **150%** or **175%** makes everything bigger, for a board or a touch panel. |
| **Light or dark** | Light | **Dark** is easier on the eyes in a dim room. **Match Windows** follows Windows' own setting (Settings → Personalisation → Colours) and changes when it does. |
| **Colours** | Green | **Navy and gold** are St Benedict's College's colours. |
| **Privacy mode** | On | Covers the pages with marks, behaviour or notes until you press **Show student details**, and keeps names, flags and notes out of lesson pop-ups and messages. Switch it off only on a screen that nobody else sees. |
| **Names on seats** | First and last name | Or **First name + initial** (*Amelia A.*), or **First name only**. For Seats, Lesson, the side panel and Pick a student. |
| **Points on seats** | Off | Each student's behaviour points during the lesson, for the whole class to see. |
| **Flags in pop-ups** | Off | For when safety information, such as *Medical*, must be one tap away in a lesson. |
| **Notes in pop-ups** | Off | The student's notes, in the same place. |

While privacy mode is off, the last three always show, so their rows are grey.

**About the colours:**

- Printing always uses the light colours, and the graph tools' sheets and saved pictures stay white.
- With **Navy and gold**, parent reports are printed with navy headings.
- Colours that mean something stay the same: red for absent, amber for late, green and red for good and bad behaviour, and
  the charts on the dashboards.

![The room plan in Dark](../images/lesson-dark.png)

![The room plan in navy and gold](../images/lesson-navy.png)

## Lesson

![Settings → Lesson](../images/settings-lesson.png)

| Setting | What it does |
| --- | --- |
| **Teaching mode** | What the **Teaching mode** button opens: **Room plan**, which fills the screen, or **Side panel**, a narrow list of tables beside your slides. You can switch between them during a lesson. |
| **Student pop-up** | What opens when you tap a student on the room plan: **List** (labelled buttons), **Grid** (tiles) or **Round** (rings around the seat). See [Grid and round pop-ups](05-lesson.md#grid-and-round-pop-ups). |
| **Side panel edge** | Left or right. |
| **Room plan buttons** | The edge of the full-screen room plan that the lesson's buttons sit on. Put them within reach of where you stand. |
| **Reseat PIN** | **Set PIN**, **Change** or **Remove**. Changing or removing it asks for the PIN you have, so a student at the board can't clear it. See [Seats](04-seats.md#once-per-lesson-and-the-reseat-pin). |
| **Behaviour buttons** | **Edit ›** opens their page. |

### Behaviour buttons

The buttons you tap during a lesson. They are **shared by all your classes** (stored in `behaviours.csv`).

![The behaviour buttons](../images/settings-behaviour-buttons.png)

| Column | What it does |
| --- | --- |
| **⠿** | Drag it to move the button up or down, or press **↑** and **↓** on it. The order here is the order in a lesson. |
| **Code** | Up to **three** characters (e.g. `+HW`): what the [grid and round pop-ups](05-lesson.md#grid-and-round-pop-ups) show on each tile. A new code goes into every class's behaviour log too, so the history keeps its labels. |
| **Icon** | Tap to choose an icon (or **No icon**). It shows on the list buttons, the tiles and the rings. |
| **Label** | The text on the button, shown in the button's own colour. |
| **Type** | Positive or negative. |
| **Points** | e.g. `+2`, `-1`. |
| **Colour** | A fixed set of deep shades that all carry white text. |
| **✕** | Removes the button. What was already recorded keeps its points. |

![Choosing a behaviour's icon](../images/behaviour-icon-picker.png)

The icons are grouped: classroom and learning, rewards and praise, consequences, science, maths, humanities and
languages, and arts, technology and sport.

**+ Positive** and **+ Negative** add a button. *Asked and answered* and *Unable to answer* are the buttons that
[Pick a student](05-lesson.md#pick-a-student) uses; you can rename or recolour them like any other.

**Codes from before.** Codes used to be any length. The first time the app opens your data folder after the update,
any code longer than three characters is shortened to its sign and two letters (*TALK* becomes *-TA*, *HELP* becomes
*+HE*; if that's taken, other letters, then a digit). Every class's behaviour log is changed to match, and a
message lists what changed. Rename any of them here if you'd like something else.

## Marks

![Settings → Marks](../images/settings-marks.png)

| Setting | What it does |
| --- | --- |
| **Enter moves** | In the grid where you mark question by question: **Across** to the next question, or **Down** to the next student. **Tab** always goes the other way. |
| **Results as** | **Levels** (7 = 80%+ … 1 = below 30%) or **Symbols** (A = 80%+ … F = below 40%). Used in the marking grid, the markbook, the dashboards, parent reports and exports. See [Levels or symbols](07-marks.md#levels-or-symbols). |
| **Exam weighting** | What the examinations count in each grade, in %. The informal tasks are the rest. See [below](#exam-weighting). |
| **Topics** | **Edit ›** opens the [topics](#topics) for tagging questions. |
| **Cognitive levels** | **Edit ›** opens the [levels](#cognitive-levels) for tagging questions. |
| **School on reports**, **Your name on reports** | Printed at the top of each [parent report](08-dashboards-and-reports.md#parent-reports). [Form F](06-behaviour-log.md#form-f) uses your name too. Leave a box empty to leave it off. |

### Exam weighting

Each grade starts at 50: half for the examinations, half for the informal tasks. A student who hasn't written an
examination yet is marked on their informal tasks alone.

The grades in the row are those of your classes (each class's grade is under **Class → Details**) and of the topic list.
Each task's own weight, and whether it counts as informal or as an examination, is set on the Marks page. See
[Weighting](07-marks.md#weighting).

### Topics

The topics that you can tag a test's questions with, grade by grade, for all your classes (stored in `topics.csv`).

![Settings → Topics, for two grades that share one list](../images/settings-topics.png)

- Choose the **Grade**, or **+ Grade** to add one. A new grade starts with the content areas *Chemistry*, *Physics*
  and *Science Skills*.
- **Same topics as** lets several grades share one list: pick *G10* for G11, and G11's classes tag questions from
  G10's topics. A note shows which grades share the list, and a change made from any of them changes it for all of
  them. If the grade had subtopics of its own, you're asked first, because its own list is replaced. Choose
  **Its own list** to stop sharing: the grade keeps a copy of the topics to change on its own.
- The **✕** beside the grade deletes it with its topics. Grades that shared its list keep it. A grade that a class
  still has stays in the list until you change that class's grade under **Class → Details**.
- Each **content area** has a table of topics, each with an optional **short label** (e.g. *Nrg* for
  *Energy*) used as the column heading in the marking grid.
- Type a topic in the bottom row and press **Enter**, or **paste a whole column from a spreadsheet** into it.
  A second column fills in the short labels.
- **+ Content area** adds an area. The **✕** beside an area's name removes it with its topics.

### Cognitive levels

The codes and labels that you can tag a question with: at first L1 *Recall*, L2 *Comprehension*, L3 *Analysis /
Application* and L4 *Evaluation / Synthesis*. Change them, add one with **+ Level**, or take one out with its **✕**. They
are the same for all your classes, and stored in `cognitive_levels.csv`.

## Notes

![Settings → Notes](../images/settings-notes.png)

- **Text size in notes** is how big the writing is in the boxes where you type a note. **A−** and **A+** in such a box
  change it too.
- **Sections** is one list: the sections of a [detailed note](06-behaviour-log.md#detailed-notes), which are also the tags
  of a quick note. It's the same for all your classes.
  - Drag **⠿** to move a section up or down, or press **↑** and **↓** on it.
  - Change a name and leave the box to rename it. That renames it in every note too.
  - **✕** takes it off the list. Notes already written keep it.
  - Type a name in the last box and press **Enter** to add one.

**Notes settings**, at the top right of the Notes page, opens this section.

## Data

![Settings → Data](../images/settings-data.png)

| Setting | What it does |
| --- | --- |
| **Data folder** | Where everything is saved. **Change…** switches to another folder, for example on a new computer. |
| **Copy on this computer** | On unless you switch it off. ClassKernel opens from this copy and works in it, also when the data folder isn't there at the start, and keeps its backups with it. Switch it off on a computer that other people sign in to. See [If Google Drive isn't ready](11-your-data.md#if-google-drive-isnt-ready). |
| **Sending changes** | How often your changes go to the data folder: every **2**, **5** or **10 minutes**, **at pauses only** or **with every save**. They're always saved on this computer at once. See [Sending changes to Google Drive](11-your-data.md#sending-changes-to-google-drive). |
| **Restore a backup** | **Choose…** lists the newest backups on this computer, then any older ones still in the data folder. **Restore…** puts a backup's files back, after saving a copy of today's. See [Automatic backups](11-your-data.md#automatic-backups). |
| **Export to Excel** | **Open ›** opens the [export](#export-to-excel). |
| **Updates**, **Check for updates at each start** | See [Updates](#updates). Only in the installed app. |
| **Time zone** | The dates and times you see are in this zone: at first the computer's own. Your records are saved in UTC, so they don't change. |

If something needs your attention, its row says so. While ClassKernel works from this computer's copy, **Data folder** says
that the folder isn't there, and **It's somewhere else…** takes the place of **Change…**. If your changes don't get through,
**Last problem** under **Sending changes** says why, in the app's own words.

### Export to Excel

Turns what you've collected into one Excel workbook (`.xlsx`) that also opens in LibreOffice or Google Sheets.

![Settings → Export to Excel](../images/settings-export.png)

1. **Classes** — tap one or more classes (archived ones too). **All active classes** and **None** are short cuts. Every
   sheet has a **Class** column, so several classes go in one workbook and can be pivoted.
2. **Dates** (optional) — only the register, behaviour log, lessons and assessments of a term, for example.
3. **Sheets** — tick what you want. The number beside each is how many rows it has. **Select all**, **Reset** (back to the
   usual set) and **None** are short cuts.
4. Press **Export spreadsheet (.xlsx)** and choose where to save it, or **Save to data folder** to put it in the
   `exports/` folder beside your class files.

| Sheet | Contains | Ticked to start |
| --- | --- | --- |
| Class overview | One row per class: roll, attendance rate, behaviour points, mean mark | ✓ |
| Students | Roster with Adam number, gender, flags and notes | ✓ |
| Attendance log | Every register mark, one row per student per date | ✓ |
| Attendance summary | Per student: present, absent, late, excused and rate | ✓ |
| Behaviour log | Every behaviour event with its points | ✓ |
| Behaviour summary | Per student: positives, negatives and net points | ✓ |
| Outside log | Every timed trip outside the classroom | ✓ |
| Assessments | Each test with whether it counts as informal or an examination, its weight, and its mean, median, range and spread | ✓ |
| Marks | Per student per assessment (with the Adam number): mark, % and level or symbol | ✓ |
| Question marks | Per-question marks with topic and cognitive level (large) | |
| Topic performance | Per student per topic: marks gained out of marks available | ✓ |
| Seating plans | Which student sits at which desk seat | |
| Lesson history | Per lesson: where each student sat and how they behaved | |
| Seating insights | Desk-by-desk behaviour per student, and pairings that turn disruptive (two sheets) | |

Changing the spreadsheet never changes what's in ClassKernel.

### Updates

The row says which version you have. **Check now** asks GitHub whether there's a newer one. If there is, **Install and
restart** downloads it, closes ClassKernel for a moment and opens the new version. Your data isn't touched, and changes
waiting to go to your data folder are sent first.

This is the only time ClassKernel uses the internet, and none of your data is sent. Switch on **Check for updates at each
start** (chosen on each computer, off at first) and a message tells you when there is one. Its **Update** button brings
you here.

For now the check says *"No update has been published yet"*, even when there is a newer version, because this copy's
releases aren't signed for it yet. Until they are, update by downloading the newest installer and running it over the
old one (see [Install](../../README.md#install)).

## Timetable

![Settings → Timetable](../images/settings-timetable.png)

How your school counts its days. The [Timetable](13-timetable.md) page and the strip on Home go by it.

| Setting | At first | What it does |
| --- | --- | --- |
| **Days in the cycle** | 10 | After how many school days the timetable starts again. Two different weeks are 10 days. |
| **After a day off** | Day 2 off, then Day 3 | *Then Day 3*: the day is lost, and every second Monday stays Day 1 (in a cycle of 10). *Then Day 2*: the count waits, and goes on after the day off. |
| **Public holidays** | On | South Africa's are days off. **More** lists them, year by year. |
| **Terms and days off** | None yet | **Edit ›** opens the page for the first and last day of each term, and your school's own days off. |

The month on the right has the day of the cycle on every date, so you can see whether it's right. More under
[The cycle, the terms and the holidays](13-timetable.md#the-cycle-the-terms-and-the-holidays).
