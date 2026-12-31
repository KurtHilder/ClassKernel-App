# 2. Setting up a class

[← Getting started](01-getting-started.md) · [Contents](../README.md) · Next: [Attendance →](03-attendance.md)

Setting up a class takes four steps, all done once: **create the class**, **add students**, **draw the room**, and
(optionally) **set seating rules**. The class-specific setup lives under **Settings**, out of sight of the class.

## Create a class

Press **New class** on Home, or open the class menu (top right) and choose **New class**.

![The New class dialog](../images/new-class-dialog.png)

| Field | Notes |
| --- | --- |
| **Name** | Required. Also the name of the class's folder on disk, so characters Windows doesn't allow in file names (`< > : " / \ \| ? *`) are left out, as are spaces and full stops at the end. Two classes can't have the same name, whatever its capitals (`10a` is taken once there is a `10A`, archived or not). |
| **Grade** | The grade the class is in, as a number: `8`, `10`, `12`. It picks the topic list used when you tag test questions (see [Marks](07-marks.md)) and the grade's weighting, and shows as *G08*, *G10* and so on. Type just the grade: not the year (`2026`) and not a leading zero (`08`), or the class won't match the grade's topic list. |
| **Subject**, **Room** | Shown on the class's Home card and in the class menu. |

Press **Create class**. The new class becomes the one you're working with.

## The Class page: details, colour and notes

Open **Class** in the navigation rail. (Notes about students and lessons are on the [Notes](06-behaviour-log.md#notes)
page.)

![The Class page](../images/class-notes.png)

| Control | What it does |
| --- | --- |
| **Grade / Subject / Room** | Edit, then press **Save**. Type the grade as a plain number, e.g. `10` (see [Create a class](#create-a-class)). |
| **Colour** | Pick a swatch (saves at once) or **None**. The colour shows as a band on the Home card, a dot in the class menu, and a line under the top bar on the class's pages. |
| **Notes box** | Free notes in Markdown (headings with `#`, lists with `-`, links, …). They save when you click away. Tick **show preview** to see them formatted on the right; a link there opens in your browser. |
| **Rename class** | Renames the class and its folder on disk. A name another class already has is refused. |
| **Archive class** | Hides the class from Home and moves it under **Archived** in the class menu. Nothing is deleted; open it from the menu and press **Restore** to bring it back. |

## Students

Go to **Settings → Students**. Like every per-class Settings tab, it works on the class chosen in the top bar
(*"For 7B-Science — change the class from the menu at the top right"*). With privacy mode on, press
**Show student details** first.

![The Students tab](../images/students.png)

- **Add student** adds an empty row; type straight into it. Every change saves as you type.
- **Template** and **Import spreadsheet** set up or update the class from a spreadsheet; **Import list…** pastes a
  list of names (both below).
- **Adam no.** is the student's number in Adam, the school's administration system. It's optional, but with it
  filled in, spreadsheet imports of students and marks recognise the student even after a change of name.
- **Flags** are short tags separated by semicolons, e.g. `SEN;Medical`. They show as amber tags on the register
  and dashboards. **Notes** are free text. Both stay off class-facing screens unless you choose otherwise in
  [Settings → General](10-settings.md#privacy-on-the-big-screen).
- **Attendance** and **Behaviour** show each student's attendance rate and net behaviour points so far.
- **✕** removes a student and frees their seat in every seating plan (with Undo, which gives it back). Their
  attendance, behaviour and marks stay in the class's files.
- With the dashboards tool switched on, a **chart** button opens that student's dashboard.

### Import a list

![Importing a list of students](../images/import-students.png)

Paste one student per line, either as **First Last** or as **Last, First** (as copied from a school report or a
spreadsheet column). The dialog counts the students it found; press **Import** to add them.

### From a spreadsheet

For a class list with Adam numbers, flags and notes — or to update details for the whole class at once — use a
spreadsheet:

1. **Template** saves an Excel workbook of the class (`Students - <class>.xlsx`). Its **Students** sheet has the
   columns *Class, Surname, Name, Adam number, Gender, Flags, Notes, Student ID*, with a row for every student
   already in the class; a **Classes** sheet holds the class's grade, subject and room.
2. Fill it in or correct it in Excel, Google Sheets or LibreOffice: add rows for new students, change details,
   paste a list straight from Adam. Flags may be separated by `;` or `,`.
3. **Import spreadsheet** reads it back (`.xlsx` or `.csv`) and shows what it will do before anything is saved:

   ![The import preview](../images/roster-import-preview.png)

   - new students, and the details that will change for each existing one;
   - anyone in the class who isn't in the file (they stay as they are);
   - every row it **skipped** and why — for example, a row for another class.

   Press **Import** to apply it, or **Cancel**.

Students are recognised by their **Student ID** (ClassKernel's own number, in the last column), then their
**Adam number**, then their surname and name — so keep those columns, and sort the rows any way you like. A blank
cell leaves that detail as it is, and **nobody is ever removed** by an import.

To set up **every class** at once — say from the school's class lists at the start of the year — use
**Settings → General → Classes and students from a spreadsheet**. It works the same way, with all your classes in
one workbook (`Classes and students.xlsx`), and a class named in the file that doesn't exist yet is created
(see [Settings](10-settings.md#classes-and-students-from-a-spreadsheet)).

## Room layout

Draw the room once, the way it really is. The seating plan and the live lesson are drawn on it. Open the page with
**Settings → Room layout**, or with **Edit room** on the [Seats](04-seats.md) page.

![The room page, with a desk picked](../images/room-layout.png)

The top bar says which room this is and which class it is for. Every change is saved at once, and can be
[undone](#undo-and-redo). **Done**, or the arrow at the top left, takes you back to the page you came from.

### Start with an empty room

A class without desks starts with a question: *How are the desks arranged?*

![An empty room: choosing how the desks stand](../images/room-start.png)

1. Choose **Rows**, **Groups**, **Horseshoe** or **Test: one each**. The room shows what you'd get, with dashed edges.
   There is already a seat for everyone in the class.
2. Change the number of rows, desks or seats with **−** and **+**. The line below says whether there are enough seats.
3. Press **Put these desks in**. After that you can still move, add or take out any of them.

Under the button there are two other ways to start:

- **Use a room you've already drawn** lists the rooms of your other classes. Press one to share it with them (see
  [One room for several classes](#one-room-for-several-classes)).
- **Start with an empty room**, to put the desks in one by one.

### Add desks and other things

**Tap** something in the **Add** column to put it in the next free place, or **drag** it to where you want it.

| Button | What it adds |
| --- | --- |
| **Rows of desks** | Several rows at once, in line with the desks that are there. Choose how many, look at them in the room, then press **Put these in**. |
| **Single**, **Double** | A desk for one or two |
| **Group of 4**, **Group of 6** | A table for four or six |
| **Teacher** | Your own desk |
| **Door**, **Window** | They go onto a wall |
| **Label** | A box with your own words, e.g. *Book corner* or *Fume cupboard* |

The seats show who sits there, in the seating plan that Seats opens with. The **seat count** at the top right says
whether there are enough: *24 seats for 24 students*, or else what's wrong, such as *2 too few* or *3 without a seat*.

### Change a desk

**Drag** a desk to move it. A line shows when it lines up with another desk, and *same gap* when it stands as far from
its neighbours as they do from each other.

**Tap** a desk to pick it. What you can do with it shows beside it:

![The bar beside the picked desk](../images/room-desk-bar.png)

| Button | What it does |
| --- | --- |
| *Desk 5* (its name) | Gives the desk a name, e.g. *Front left*. The teaching side panel and the seating insights use it. A desk without a name has a number, which it keeps, even when another desk is taken out. |
| **Turn** | A quarter turn to the right |
| **Copy** | Puts another one beside it, or in the nearest free place |
| **Size** | Wider or narrower, deeper or less deep |
| **Colour** | The colour of the desk, and of the name on it. The crossed-out circle puts back the usual colour, and the last one lets you choose any colour. |
| **Delete** | Takes it out |

If students sit at a desk that you delete, ClassKernel first says who. They then have no seat: the Seats page lists them
under **Unseated** until you give them one. **Undo** brings back the desk, and their seats with it.

### Several desks at once

Press **Select several**, then tap desks one by one, or drag a box round them. With a mouse you can also hold **Shift**
and click.

![Three desks picked, with the choices of Line up](../images/room-line-up.png)

What you do next is for all of them. Drag one and they all move; **Turn**, **Copy**, **Colour** and **Delete** work on
all of them too. **Line up** puts them in neat rows and columns, in one row, in one column, or the same gap apart.

### Undo and redo

The two arrows at the top left take your changes back, one by one, and put them back again: **Ctrl+Z** and **Ctrl+Y**.
They work until you close the app or change another room, even if you've been to another page meanwhile.

You can also arrange the desks with the keyboard alone: see [Keyboard shortcuts](12-keyboard-shortcuts.md#room-layout).

### Zoom and scroll

The room opens zoomed to fit. The zoom buttons sit in the bottom-right corner of the room:

![The zoom buttons](../images/layout-zoom.png)

The keys and mouse work as they do in Adobe's programs (Acrobat, Photoshop, Illustrator), and fingers as on any
touch screen:

| To | Mouse and keyboard | Touch screen |
| --- | --- | --- |
| Zoom in or out | **Ctrl** + wheel (or **Alt** + wheel), **Ctrl +** / **Ctrl −**, a touchpad pinch, or **+** / **−** | Pinch with two fingers |
| Scroll, once you're zoomed in | Mouse wheel (**Shift** + wheel scrolls sideways), or drag the empty floor | Drag the empty floor with one finger; a flick carries on for a moment |
| Pan, even over a desk | Hold **Space** and drag, or drag with the middle mouse button | Move two fingers together |
| Fit the whole room | **Ctrl 0**, or **Fit** | **Fit** |
| Actual size (100%) | **Ctrl 1** | – |

While the whole room fits on the screen there is nothing to scroll. A drag over the empty floor then draws a box, which
picks the desks in it.

### Room options

**Room options** has what you choose once for the whole room:

![Room options](../images/room-options.png)

| Choice | What it does |
| --- | --- |
| **Classes in this room** | Which classes share this room (see [below](#one-room-for-several-classes)). It shows once you have more than one class. |
| **Whiteboard, at the front of the room** | The side with the whiteboard. Randomise fills the front desks first, and *Sit near the front* goes by it too. |
| **Size of the names** | Makes the names of students and desks, and the words on labels, bigger or smaller (50% to 300%), for a large classroom panel, say. |
| **Seats and Lesson show** | **All the desks**, or **Part of the room**: drag the frame, or one of its corners, round the part you teach in, then press **Show this part**. Those two pages then fill the screen with it. |
| **Start again** | Takes everything out, after asking, and starts with *How are the desks arranged?* once more |

![Choosing the part of the room to show](../images/room-part.png)

### One room for several classes

Do several of your classes use the same lab? Draw it once and let them share it. What you change in the room for one
class then changes for all of them. **Each class keeps its own seating plans.**

![Choosing the classes that use this room](../images/room-classes.png)

1. Open the room in the class that you've drawn it for.
2. Press **Room options**, then **Share with other classes…**.
3. Check the room's name, and tick the classes. Beside each one you see what it means for it: *Everyone keeps their
   seat*, say, or how many students lose theirs.
4. Press **Share this room**.

It works the other way round too. In a class that needs another room, press **Room options → Use another room…** and
choose one you've drawn:

![Choosing another room](../images/room-use-another.png)

- **What the classes share:** the desks and everything else in the room, the side with the whiteboard, the size of the
  names, and the part that Seats and Lesson show. Seating plans and seating rules stay each class's own.
- **Who keeps their seat:** every student whose place is there in the shared room. The Seats page lists anyone else under
  **Unseated**.
- **Changed your mind?** Press **Undo** in the message, or **Ctrl+Z**. Every class has its own room and seats back.
- **One class needs it differently?** In that class, press **Room options → Give 10A its own copy** (with that class's
  name). It starts from the room as it is now, and the others keep sharing.
- **Another name, or other classes?** Press **Room options → Classes that use this room…**.
- **A room you no longer need** can be deleted under **Use another room…**, with the bin beside it. The bin shows only
  once no class uses the room.
- **Templates** that you saved in an older version are in that list too, as rooms that no class uses yet.

> **More than one computer?** Update ClassKernel on all of them before you share a room. An older version doesn't know
> about shared rooms: it shows each class the drawing it had before.

If a shared room can't be opened, for example because it's still on its way from your other computer, the class shows
its own earlier drawing and a message says so. Nothing is saved over the shared room, and the class has it back as soon
as it can be opened.

## Seating rules

Go to **Settings → Seating rules**. These rules are applied every time you press **Randomise**. They live here in
Settings, so the class only ever sees the shuffle, never who is being kept apart.

![Random seating rules](../images/seating-rules.png)

- **Keep apart** — pick two students and press **Keep apart**: they won't share a desk.
- **Keep together** — pick two students and press **Keep together**: they will share a desk.
- **Sit near the front** — click students' names to pin them to the front band of the room (useful for SEN or
  eyesight needs). Selected names show a tick.
- Each rule shows as a chip; its **✕** removes it.

If the rules can't all be met (for example, too many front-pinned students for the front desks), Randomise still
seats everyone and says how many rules it couldn't meet.

The [Seating insights](08-dashboards-and-reports.md#seating-insights) can suggest keep-apart pairs from your lesson
history.
