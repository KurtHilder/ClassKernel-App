# 2. Setting up a class

[← Getting started](01-getting-started.md) · [Contents](../README.md) · Next: [Attendance →](03-attendance.md)

Setting up takes three steps, all done once: **import your class lists**, which makes the classes with their students,
**draw the room**, and (optionally) **set seating rules**. You can also [create a class](#create-a-class) yourself and
add its students by hand.

## The Class page

Everything about a class is on its **Class** page, one click away in the navigation rail (or **Alt+8**). It's about the
class chosen at the top right, and has four tabs:

| Tab | What's there |
| --- | --- |
| [Students](#students) | The class list: names, Adam numbers, flags and notes |
| [Room](#room) | Where the desks are |
| [Seating rules](#seating-rules) | Who sits apart, together or near the front |
| [Details](#details) | The class's grade, subject, room, colour and notes, and a way to rename or archive it |

With privacy mode on, **Students** and **Seating rules** are covered until you press **Show student details**. One press
uncovers both. They're covered again when you leave the Class page, change to another class or enter teaching mode.

## Import your class lists

Press **Import class lists** on Home. One import can set up all your classes. Later in the year, a newer list brings
them up to date: who is new, who has left and who has changed classes.

For one class, **Class → Students → Import…** opens the same page. A list that doesn't say which class it is then goes
into that one.

### Give ClassKernel the list

![The Import students page: a file on the left, pasted or typed names on the right](../images/import-start.png)

Use the list just as you have it. The headings, the order of the columns and any extra columns don't matter.

| Your list is | Do this |
| --- | --- |
| **An Excel file or a PDF**, for example from Adam | Drop it on the page, or press **Choose files…**. One file can hold all your classes, each on its own tab or page, and you can choose more than one file. |
| **On the screen**, in Adam, an e-mail, Word or Excel | Copy it, press `Ctrl`+`V` on this page, then **Read the list**. If you copy columns, copy their headings too. |
| **On paper** | Type one student on each line, as `Adams, Ben` or `Ben Adams`, then press **Read the list**. As you type, the line under the box shows how each name is read. |

If the list doesn't say which class it is, type the class above the names (`10A`). You can put several classes under each
other in this way.

Excel's older files (`.xls`) and `.csv` files work too. A scan or a photo doesn't: there is only a picture in it, so ask
for the Excel file or type the names. If a file can't be read, the page says why, and what to do instead.

### Check what will happen

![Three new classes on a list, before they are imported](../images/import-review.png)

Nothing is saved yet. The page shows each class on the list, and what will happen to every student:

- **Goes into** is the class that the list is for: one you have, or **A new class**. ClassKernel goes by who is on the
  list, then by the class's name. For a new class you can change the name, grade, subject and room.
- New classes have the year in their names (*10A 2027*) from November to February, so that next year's 10A isn't mixed up
  with this year's. From November on, that's the next year. At other times they only have it if your other classes do.
  Untick **Year in the new names**, or change the name, if you don't want it.
- Untick a class on the left to leave it out.
- The **pencil** puts a student's details right, and **✕** leaves a student out.
- **Columns…** shows what ClassKernel took each column for, so you can change one that's wrong:

  ![Columns on the list, each with what it holds](../images/import-columns.png)

- **3 lines left out** (only there if there are any) shows the lines that weren't taken as students, such as a teacher's
  name or a total.

If it isn't plain which part of a name is the surname, the page asks once, for the whole list: *Is Tyler the first name,
and Jordan the surname?*

**Import** saves all of it. **Cancel** saves nothing. If you open another page first, the list waits for you until you
close ClassKernel.

### A newer list for a class you have

![A newer list of 10A: one question, three new students, and two who aren't on it](../images/import-changes.png)

You can import a list again at any time. Nobody comes in twice, and nobody is taken out unless you say so:

| Under this heading | What it means |
| --- | --- |
| **Is this the same person as in 10A?** | Two names are nearly the same, such as *Matt* and *Matthew Pillay*. Choose **Same person** or **Someone else**: ClassKernel never decides this for you. |
| **New in 10A** | They come into the class. If a student is still in another of your classes for that grade, tick **Take out of 10B** to move them. |
| **In 10A already, with something new** | The list has something else, such as an Adam number that was missing. A different name is only used if you tick **Call them …, as on the list**. |
| **In 10A already, nothing new** | Nothing changes. Press the heading to see who they are. |
| **In 10A, but not on this list** | They stay, unless you tick **Take out of 10A**. Their seat becomes free. Their marks, attendance and notes stay in the class's files. |

Students are recognised by their **Adam number**, or by their name if there's no number to go by. An empty cell on the
list never clears anything.

**Are first names and surnames mixed up in a class**, or is everybody in it twice? Older versions could do that with some
lists. Import the class's list again: press **All the same person**, then **Call all … as on the list**. If they're in it
twice, the page says so, and you can take the second ones out.

### Next year's classes

Import next year's lists in the same way. A student who was in one of your classes before is recognised, and their Adam
number, gender, flags and notes come along into the new class. The list says which class they were in (*Was in 10A 2026:
flags and notes come along*). If it's somebody else with the same name, press the pencil and choose **Not the one from
10A 2026**.

This year's class stays as it is, with its marks. [Archive it](#details) when you're done with it.

### Take an import back

**Undo** on the message takes back the whole import. New classes go, and anyone who was taken out is back in their seat.
Once the message has gone, **Take it back** on the import page does the same, until you close ClassKernel. What you
changed after the import stays.

### Fill in a spreadsheet instead

For flags and notes, or to correct many details at once, use ClassKernel's own workbook:

1. **Template** saves it with everyone who is in now. For one class, it's on the class's **Students** tab
   (`Students - 10A.xlsx`). For all your classes, press **Import class lists** on Home, and then **Would you rather fill in
   a spreadsheet?** (`Classes and students.xlsx`). Its **Classes** sheet has *Class, Grade, Subject, Room*. Its
   **Students** sheet has *Class, Surname, Name, Adam number, Gender, Flags, Notes, Student ID*.
2. Change it in Excel, Google Sheets or LibreOffice, and add rows for new students. Flags may be separated by `;` or `,`.
   Leave the last column as it is: it's how ClassKernel knows who is who, even if you change a name.
3. Save it, and import it like any other list.

## Create a class

To make a class yourself, press **New class** on Home, or open the class menu (top right) and choose **New class**.

![The New class dialog](../images/new-class-dialog.png)

| Field | Notes |
| --- | --- |
| **Name** | Required. Also the name of the class's folder on disk, so characters Windows doesn't allow in file names (`< > : " / \ \| ? *`) are left out, as are spaces and full stops at the end. Two classes can't have the same name, whatever its capitals (`10a` is taken once there is a `10A`, archived or not). |
| **Grade** | The grade the class is in, as a number: `8`, `10`, `12`. It picks the topic list used when you tag test questions (see [Marks](07-marks.md)) and the grade's weighting, and shows as *G08*, *G10* and so on. Type just the grade: not the year (`2026`) and not a leading zero (`08`), or the class won't match the grade's topic list. |
| **Subject**, **Room** | Shown on the class's Home card and in the class menu. |

Press **Create class**, or **Create and import students…** to go straight on to its [class list](#import-your-class-lists).
The new class becomes the one you're working with.

## Students

**Class** in the navigation rail opens on **Students**. With privacy mode on, press **Show student details** first.

![The Class page's Students tab](../images/students.png)

- **Import…** reads a list of the class, or a newer one (see [Import your class lists](#import-your-class-lists)).
  **Template** saves the class as a [spreadsheet to fill in](#fill-in-a-spreadsheet-instead).
- **Add student** adds an empty row; type straight into it. Every change saves as you type.
- **Adam no.** is the student's number in Adam, the school's administration system. It's optional, but with it
  filled in, imports of students and marks recognise the student even after a change of name.
- **Flags** are short tags separated by semicolons, e.g. `SEN;Medical`. They show as amber tags on the register
  and dashboards. **Notes** are free text. Both stay off class-facing screens unless you choose otherwise under
  [Settings → Screen](10-settings.md#screen).
- **Attendance** and **Behaviour** show each student's attendance rate and net behaviour points so far.
- **✕** removes a student and frees their seat in every seating plan (with Undo, which gives it back). Their
  attendance, behaviour and marks stay in the class's files.
- The **chart** button opens that student's [dashboard](08-dashboards-and-reports.md#student-tab).

## Room

Draw the room once, the way it really is. The seating plan and the live lesson are drawn on it. It's the **Room** tab of
the Class page, and **Edit room** on the [Seats](04-seats.md) page opens it too.

![The Room tab, with a desk picked](../images/room-layout.png)

Every change is saved at once, and can be [undone](#undo-and-redo). If you came from Seats or Lesson, **Done**, or the
arrow at the top left, takes you back there.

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

These rules are used every time you press **Randomise**. They're on a tab of the Class page, which is covered in privacy
mode, so the class only ever sees the shuffle, never who is being kept apart.

![The Class page's Seating rules tab](../images/seating-rules.png)

- **Keep apart** — choose two students and press **Keep apart**: they won't share a desk.
- **Keep together** — choose two students and press **Keep together**: they will share a desk.
- **Near the front** — tap the students who must sit in the front of the room (useful for SEN or eyesight needs). Tap a
  name again to let it go.
- Each pair shows as a chip; its **✕** removes the rule (with Undo).

If the rules can't all be met (for example, too many front-pinned students for the front desks), Randomise still
seats everyone and says how many rules it couldn't meet.

The [Seating insights](08-dashboards-and-reports.md#seating-insights) can suggest keep-apart pairs from your lesson
history.

## Details

![The Class page's Details tab](../images/class-details.png)

| Row | What it does |
| --- | --- |
| **Class name** | **Rename…** renames the class and its folder on disk. A name another class already has is refused. |
| **Grade, subject and room** | Saved when you leave the box. Type the grade as a plain number, e.g. `10` (see [Create a class](#create-a-class)). |
| **Colour** | Choose one, or **None**. It shows as a band on the Home card, a dot in the class menu, and a line under the top bar on the class's pages. |
| **Notes** | Anything you like about the class, in Markdown (headings with `#`, lists with `-`, links, …). They save when you click away, and show formatted on the right; a link there opens in your browser. |
| **Archive this class** | Takes the class off Home and moves it under **Archived** in the class menu. Nothing is deleted. To bring it back, open it from that menu and press **Restore** here. |

Notes about students and lessons are on the [Notes](06-behaviour-log.md#notes) page.
