# 11. Your data and backups

[← Settings](10-settings.md) · [Contents](../README.md) · Next: [Keyboard shortcuts →](12-keyboard-shortcuts.md)

## Where your data lives

Everything ClassKernel records is kept in the **data folder** you chose on first launch, as plain `.csv` and `.md`
files. There is no database, no account and no server.

```
ClassroomData/
  behaviours.csv, topics.csv, cognitive_levels.csv,
  settings.csv, timer_presets.csv,
  note_sections.csv                      app-wide settings and lists
  timetable.csv, school_calendar.csv     your timetable, and the school's cycle, terms and days off
  classes/
    10A Physical Sciences/               one folder per class
      class.md                           details and notes
      students.csv, attendance.csv, behaviour.csv, bathroom.csv,
      desks.csv, room.csv, seating.csv, seating_prefs.csv, lessons.csv,
      assessments.csv, assessment_questions.csv, marks.csv,
      question_marks.csv, report_comments.csv, notes.csv
  layouts/                               rooms that several classes share
  exports/                               spreadsheets from "Save to data folder"
  backups/                               older automatic snapshots (they're now kept on
                                         this computer: see Automatic backups)
```

Every file opens in Excel or Notepad. The [data file reference](../data-files.md) lists what each one holds, column
by column.

- **Dates and times** are saved in UTC, so the files mean the same on any computer. The app shows them in the time
  zone chosen under [Settings → Data](10-settings.md#data).
- **Every save is safe**: the app writes a complete new copy of the file, has the disk store it, and only then swaps it
  in. So a sync client copying the folder mid-save never sees a half-written file, and a power cut leaves the new
  version or the one just before it instead of a damaged file.

## Backup and syncing

**Put the data folder inside OneDrive or Google Drive.** The sync client then keeps a copy in the cloud and on your
other computers. ClassKernel itself never touches the network.

To use the same data on another computer, point ClassKernel there at the same synced folder (on first launch, or
under **Settings → Data → Data folder → Change…**). The first time, wait until the sync client has finished:
ClassKernel can't know there that a file is still on its way. Sync clients copy whole files, so it's safest not to
have the app open on two computers at the same time.

## Sending changes to Google Drive

Every tap that records something (a mark, a behaviour, attendance) changes a file. If each change went straight to
a Google Drive folder, Drive would be uploading all lesson. Instead, ClassKernel saves every change **on this
computer** at once (in its own copy of the data), and sends the changed files to the data folder **together**:

- **every 2 minutes**, if anything has changed;
- at **natural pauses**: **End lesson**, **Done** after marking, switching to another class, the window being
  minimised, and **closing the app**.

The chip at the top of the screen says where things stand:

| Chip | Means |
| --- | --- |
| **Sent 3 min ago** | Everything is in the data folder. |
| **Changes waiting · Send now** | Saved on this computer, not yet sent. |
| **Sending…** | On its way. |
| **Checking…** | Looking in the data folder for changes from your other computers, as at every start. |
| A small grey cloud, crossed out | The folder can't be reached just now (Google Drive signed out, say). Your changes are safe on this computer and go as soon as it's back. |

Press the chip to send at once. That also takes in anything changed on another computer meanwhile.

If the folder can't be reached, a short message says so **once**; after that only the small grey cloud shows (point
at it for the details), and the app keeps trying by itself every few minutes. When the folder is back, a short
message says your changes are in it.

- **Nothing is lost if the computer crashes, the power goes or the app is closed before a send**: the changes are on
  this computer, and they're sent the next time ClassKernel starts. When you close the window, that includes a box you're
  still typing in, such as the class notes. If the power goes, what you typed there since you clicked in it is lost, as
  such a box is saved when you leave it. A mark is saved as you type it.
- **ClassKernel opens from this computer's copy.** It first looks in the data folder, for up to five seconds, for what
  another computer changed in the class it opens. The rest comes in just after that, while the chip says **Checking…**.
- **Only ClassKernel's own files are sent**: the `.csv` and `.md` files it keeps. Anything else you keep in the data
  folder (a PDF, a spreadsheet, Windows' `desktop.ini`) is left alone.
- **A file open in another program** (a CSV open in Excel, say) can't be read until it's closed. That one file waits
  and goes with the next send, and everything else is sent as usual. Point at the chip to see which file it is.
- **If it keeps saying it can't reach the folder** while the folder opens fine in File Explorer,
  **Settings → Data** shows the last problem in ClassKernel's own words, under **Sending changes**. Close whatever has the file open,
  or pass that line on.
- **You can go on typing while changes are sent.** What you type stays, and goes with that send or the next one.
- **Changes made on another computer** are taken in at the next natural pause, or when you press the chip. Marks,
  comments and weights show at once on the page that's open; the box you're typing in waits until you leave it. If the
  same file changed on both computers, the two are joined row by row. Both originals are kept in `backups/.sync/`, and
  a message says what happened if anything needs a look.
- **A class's tests and their marks go together.** If another computer changed any of them, yours wait for the next
  natural pause too, and are joined then. Until then the chip says **Changes waiting**.
- **Files that Google Drive doesn't show for a moment** (while it's catching up, say) don't count as removed. Your
  classes open with all their marks, your changes stay on the screen and on this computer, the chip says **Changes
  waiting**, and they go once the files are back.
- **A file that's empty in the data folder**, though it had something in it, is damaged or still on its way. ClassKernel
  goes on with this computer's version, and a message at the top of the screen names the file. If it stays like that,
  press **Put back** to write this computer's version there again.
- **A class renamed on another computer** is renamed here at the next natural pause. A class (or a file) deleted from
  the data folder is taken away here once it has been missing for ten minutes, or for an hour if a lot is missing at once.
  A message names the class first; if you deleted it yourself, press **Remove now**. If that class was open, another one
  opens and a message says so. Any change you made to it that hadn't been sent is kept in `backups/.sync/`, and the
  message at the top of the screen names the file.
- **Renaming a class**, **renaming or deleting a shared room** and **restoring a backup** change the data folder
  itself, so they send what's waiting first. They need the folder to be reachable.
- **How often** is set under **Settings → Data → Sending changes**: every 2, 5 or 10 minutes, at pauses only, or **with
  every save** (each change by itself, about a second later). It's chosen on each computer, and it needs **Copy on this
  computer** to be on.

## Automatic backups

Each time ClassKernel starts, it copies the whole data folder into a backup named by date and time. Every backup
from today is kept, plus the last one from each of the 14 most recent earlier days you used the app, so you always
have two teaching weeks to go back to, however often you open it (and a holiday doesn't eat into them). The copy
runs in the background while your classes open.

A file that can't be read at that moment (it's open in another program, say) is left out, and everything else is still
backed up. A message names the file, and the backup is listed under Restore with what it's without. That day's last
complete backup is then kept as well. If no backup could be made at all, a message says why.

The backups are kept **on this computer**, in `%LOCALAPPDATA%\com.classkernel.app\backups`, not in your Google
Drive folder. A backup inside Drive would be uploaded in full every time the app starts. Each computer keeps its own
backups of the folder as it was when the app opened there.

- On a computer where **Copy on this computer** is switched off (one other people sign in to), the backups
  hold the same student information, so they're made in the data folder's `backups/` instead, as they used to be.
  Switching that setting off removes this computer's copy and its backups. If your latest changes haven't reached the
  data folder yet, a message says so, and they're removed as soon as they have.
- Backups made before this change are still in the data folder's `backups/`. They're listed under Restore (marked
  *in the data folder*), and nothing new is added there. Once you're happy, you can delete them in File Explorer.

To go back to one, press **Choose…** under **Settings → Data → Restore a backup**, and then **Restore…** beside a backup.
The backup's files replace the current ones (anything created since that backup is kept), and a safety copy of
today's data is taken first, so a restore can itself be undone.

- Only ClassKernel's own files (`.csv` and `.md`) are restored. Anything else in the folder is left alone.
- If a file is open in another program (a CSV open in Excel, say), the safety copy can't be taken, so nothing is
  restored and a message names the file. Close it and try again.
- If one file can't be replaced, the rest are still restored, and the message says which one was missed.

## If Google Drive isn't ready

When Google Drive (or OneDrive) starts after ClassKernel, your data folder isn't there yet at launch. ClassKernel
never asks you to choose it again. Instead it waits:

![Waiting for the data folder](../images/folder-waiting.png)

- If the folder appears within **30 seconds**, it opens as normal.
- Otherwise ClassKernel opens **this computer's copy** of your data (press **Open this computer's copy now** to skip
  the wait). Every save on this computer goes into that copy first, so it's as recent as the last time you used the
  app here. A short message says so once; after that, a small **This computer's copy** chip in the top bar is the
  only reminder (point at it to see how old the copy is):

![Working from this computer's copy](../images/folder-working-from-copy.png)

Teach and record as usual. A few things wait for the folder: renaming a class, renaming or deleting a shared room,
restoring a backup, and **Save to data folder** (Export can still save anywhere).

When the folder is back, and has stayed back for half a minute (so Google Drive has caught up), ClassKernel copies
this computer's changes into it — not mid-lesson in teaching mode, but as soon as you leave it, or straight away by
pressing the chip (it reads **Folder back · Copy back now**). You can go on working meanwhile: the page stays as it is,
and what you type then is copied too. If you close the app first, it happens at the next launch. A short message says
when it's done:

![The changes are back in the data folder](../images/folder-copied-back.png)

- If nothing else changed the files meanwhile, your changes are simply copied across.
- If another computer changed the same file (say you entered marks at home last night), the two are **joined row by
  row**: every register entry, mark, behaviour and comment from both is kept. A mark stays with its question, even if
  you took a question out of the test on one computer while marking on the other, and each total is what the joined
  marks add up to. Changes to a test's questions are joined question by question: a topic typed on one computer and a
  question added on the other are both kept, one taken out on either stays out, and the test is out of what the joined
  questions add up to. Only where both changed the very same thing (the same boy's mark for the same question) does this
  computer's version win. Then a summary stays at the top of the screen until you dismiss it, listing each one: whose
  mark it is, for which test and question, and both values. With privacy mode on, press **Show student details** to see
  the list.
  Seating plans, room layouts and the behaviour buttons are joined as whole units, so a plan never mixes two
  arrangements.
- Both original versions of every file it joined are kept in `backups/.sync/<date and time>/` (`drive/` and
  `this-computer/`), so nothing is lost even then.
- A class renamed or deleted on another computer meanwhile isn't re-created: your changes to it are kept in that folder
  and the summary says so.
- A file that can't be copied just then (open in Excel, say) is left for later; everything else goes, and the app
  carries on sending that file in the background until it's done.

The copy lives in `%LOCALAPPDATA%\com.classkernel.app\local-copy`. It holds the same student information as the
data folder, so on a computer other people sign in to, switch it off under **Settings → Data → Copy on this computer**.
The app then works in the data folder itself, and every save goes straight there. While Google Drive isn't showing all of
a class's files, that class isn't opened, so that nothing is saved over marks you can't see. A message says so: press
**Try again** in a moment.

> **Tip:** Google Drive for desktop's **Mirror files** setting keeps My Drive in an ordinary folder that is there
> before Drive starts, which avoids the wait altogether (if your Drive fits on the computer).

## Editing files by hand

You can correct data in Excel or Notepad. Close ClassKernel first, so it doesn't save over your edit, and keep the
first row (the column names) as it is.

Excel with South African settings saves some things in its own way. ClassKernel reads those as they were meant:

- decimal commas (`12,5`), and semicolons between the columns;
- dates with slashes, if the year comes first (`2026/11/02`);
- register entries in small letters or as a word (`a`, `Absent`);
- letters such as ë and é in a file saved as an ordinary CSV.

What it can't read, it doesn't guess at. A message at the top of the screen names the file, the row (as Excel numbers
it) and the value, such as `sick` in the register or `abs` for a mark. Put it right in the file before you change that
list in ClassKernel: the next save of that file leaves out what couldn't be read.

## What stays on this computer

A few conveniences are remembered by the computer rather than saved in the data folder, so they don't follow you to
another computer:

- where the data folder is, and this computer's copy of it (see [If Google Drive isn't ready](#if-google-drive-isnt-ready)),
  with any changes not yet sent to the folder (see [Sending changes to Google Drive](#sending-changes-to-google-drive));
- the automatic backups (see [Automatic backups](#automatic-backups));
- how often changes are sent to the data folder;
- everything under [Settings → Screen](10-settings.md#screen): text size, colours, privacy mode, and what shows on the seats
  and in pop-ups;
- whether the navigation rail is expanded;
- the **once-per-lesson** seat lock and when the current lesson started;
- Pick a student's **no-repeat** list for the lesson;
- the dashboards' period, the parent-report sections ticked, and the clock's face and options.

## Student information

Names, flags, notes, behaviour and marks are stored as plain, readable text. Treat the folder like a paper mark
book and follow your school's data-handling policy for where it lives and who can open it.

## Troubleshooting

| Problem | What to do |
| --- | --- |
| A red banner says *"Couldn't save … to disk"* | The folder couldn't be written to (e.g. a drive went offline). Fix that, then press **Try again** before closing the app. |
| *"… wasn't opened, as one of its files can't be read"* | The message names the file. Close it if it's open in another program, then press **Try again** or choose the class again. |
| *"This start's backup isn't complete"* | The files it names couldn't be read. Close them if they're open in another program, and start ClassKernel again. |
| A small grey crossed-out cloud stays in the top bar while Google Drive is running | Point at it to see why, or look under **Settings → Data → Sending changes** for the *Last problem* line. A file open in Excel waits until it's closed; your changes are safe on this computer meanwhile. |
| *"Waiting for your data folder…"* at launch | Google Drive or OneDrive hasn't started yet. Wait, or open this computer's copy. If the folder has moved (a new drive letter), press **Choose a different folder…**: any changes made on this computer are copied into it. |
| Randomise shows **🔒 Reseat…** | Seats were already assigned this lesson. Press **End lesson**, or **Reseat…** and your PIN. See [Seats](04-seats.md#once-per-lesson-and-the-reseat-pin). |
| Forgotten the reseat PIN | Close ClassKernel, open `settings.csv` in the data folder with Notepad, delete the value on the `reseat_pin` row (keep `reseat_pin,`), and save. The next unlock asks you to create a new PIN. |
| A page says *No class selected* | Choose a class from the class menu at the top right. |
| One computer shows other colours, bigger text or no privacy cover | [Settings → Screen](10-settings.md#screen) is for each computer separately. Set it on that computer. |
| A test offers no topics to choose from | The class's grade has no topic list. Check that its grade, under **Class → Details**, is a plain number (`10`, not `08` or `2026`) that matches a grade under [Settings → Marks → Topics](10-settings.md#topics), or set that grade to share another grade's list with **Same topics as**. |
| An unexpected grade (e.g. *G2026*) is listed under Settings → Marks | A class has that as its grade. Change it under **Class → Details**. Then open **Topics**, choose the grade and delete it with the **✕** beside it. |
| Lesson says it needs a room layout or seating plan | Draw the room under **Class → Room**, then seat the class on Seats. |
| *"The room … can't be opened just now"* | The room that this class shares may still be on its way from another computer. The class has a drawing of its own until then, and gets the shared one back by itself; **Look again** tries at once. If the room is gone for good, choose another one under **Room options → Use another room…** (see [One room for several classes](02-setting-up-a-class.md#one-room-for-several-classes)). |
| Classes that shared a room have different rooms on another computer | That computer has an older version of ClassKernel. Update it, then share the room once more. |
| The marks or behaviour page shows only a button | That's the privacy cover; press **Show student details**. |
| Pick a student says *No students to pick* | Everyone is marked absent or excused. Untick **Skip absent students**. |
