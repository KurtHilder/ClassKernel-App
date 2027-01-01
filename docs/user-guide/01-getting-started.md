# 1. Getting started

[← Contents](../README.md) · Next: [Setting up a class →](02-setting-up-a-class.md)

## Install

ClassKernel is a Windows desktop app. Run its installer (`.exe`); the [README](../../README.md#install) says where to
get it. There is no account to create and nothing to configure, and the app never needs the internet. The one
exception is when you ask it to [check for an update](10-settings.md#updates).

Windows may show a blue **Windows protected your PC** box the first time you run the installer, because the
installer isn't signed with a paid certificate. Choose **More info**, then **Run anyway**.

## First launch: choose a data folder

The first time it opens, ClassKernel asks where to keep your data.

![The welcome screen, asking for a data folder](../images/welcome.png)

- **Choose data folder…** opens the normal Windows folder picker.
- Or type a path in the box and press **Use folder**.

Everything the app records is saved in that folder as plain `.csv` and `.md` files that open in Excel or Notepad.
**Pick a folder inside OneDrive or Google Drive** and the sync client backs it up and carries it to your other
computers. ClassKernel itself never touches the network. More in [Your data and backups](11-your-data.md).

The app remembers the folder. Next time it opens straight onto the Home page, and takes a backup copy of the whole
folder as it starts (kept on this computer: see [Automatic backups](11-your-data.md#automatic-backups)).

## The screen

![The Home page](../images/home.png)

Every page has the same frame:

| Part | Where | What it does |
| --- | --- | --- |
| **Navigation rail** | Down the left | The places you teach from. Settings sits at the foot. |
| **Top bar** | Across the top | The page you're on (left) and the **class menu** (right). While tools are open, the [switcher](09-teaching-tools.md) between them and the classroom is in the middle. |
| **Class colour** | Under the top bar | A coloured line in the class's colour, on that class's pages. |

### The navigation rail

<img src="../images/nav-rail.png" alt="The navigation rail" align="right" height="420">

| Button | Opens |
| --- | --- |
| **Home** | Every class as a card, and the tools you've pinned. |
| **Timetable** | What's on now and what's next, with the way to that lesson. See [Timetable](13-timetable.md). |
| **Attendance** | The register for the chosen class. |
| **Seats** | Seating plans: place students by hand or **Randomise**. |
| **Lesson** | The live lesson: the seating plan you tap to record behaviour. |
| **Behaviour** | The behaviour log and the Outside log. |
| **Notes** | Quick notes from lessons, detailed notes in sections, and Form F. |
| **Marks** | Assessments and mark entry. |
| **Class** | Everything about the class: its students, its room, its seating rules, and its details, colour and notes. |
| **Tools** | The list of every [tool](09-teaching-tools.md), with a search. |
| **Settings** | How the app looks and works, your data folder and backups, and the export to Excel. |

**Alt** with a number goes to a page from the keyboard, counting down the rail: **Alt+1** is Home, **Alt+2**
Attendance, and so on, with **Alt+9** for Settings. Only Timetable is out of the row, on **Alt+0**. **Ctrl+K** opens the
Tools list. Press **F1** on any screen for the list of every [keyboard shortcut](12-keyboard-shortcuts.md).

Press the **☰** button at the top to expand the rail into a drawer with full names. The drawer also lists the
[tools](09-teaching-tools.md) you've pinned. Press it again to collapse it. The app remembers your choice on
this computer. On a small screen the buttons sit closer together. When the list is still too long, it scrolls;
**Settings** stays put at the foot and the list slides away behind it.

<br clear="right">

### The class menu

You choose the class you're working with **once**, from the menu at the top right, and every page follows it:
Attendance, Seats, Lesson, Behaviour, Notes, Marks, Class and the dashboards.

![The class menu, open](../images/class-menu.png)

- Each class shows with its colour dot and its subject and room.
- **New class** creates a class (see [Setting up a class](02-setting-up-a-class.md#create-a-class)).
- Archived classes are tucked under **Archived** at the bottom of the menu.
- **Ctrl+O** opens the menu from the keyboard: **↑** and **↓** choose a class, **Enter** opens it.

Each class starts with a clean page. A date, a filter or a batch you had chosen in the last class isn't carried
over, and a **Randomise** still flashing its names stops without changing either class.

### Home

Home shows every active class as a card.

![A class card on Home](../images/class-card.png)

| Button | What it does |
| --- | --- |
| **Seating** | Opens the class's Seats page, where you randomise or move students. |
| **Marks** | Opens the class's Marks page. |
| **Lesson** (the big button) | Opens the class's live Lesson page. |
| **Open class** | Opens the class's [Class](02-setting-up-a-class.md#the-class-page) page, on its students. |
| **Import class lists** (top right of Home) | Makes your classes, with their students, from the school's lists (see [Setting up a class](02-setting-up-a-class.md#import-your-class-lists)). |
| **New class** (beside it) | Creates a class by hand. |

A class with a colour (set under [Class → Details](02-setting-up-a-class.md#details)) shows it along the top of its card
and in the circle with its initials.

Once your [timetable](13-timetable.md) is in, a strip above the classes shows the lesson that's on and the next one, and
opens it.

Below the classes is the **Tools** section, with a card for each tool you've
[pinned](09-teaching-tools.md#pin-the-tools-you-use). **All tools** opens the list of every tool. Until you pin one, there
is a short note instead of cards.

## Privacy on the big screen

ClassKernel assumes your screen may be on the classroom projector. With **privacy mode** on (the default), pages
that show individual marks, behaviour history, notes or analysis are covered until you press
**Show student details**.

![The privacy cover](../images/privacy-cover.png)

The cover comes back as soon as you leave the page, switch class or enter teaching mode, so a screen of marks can't
be left on show by accident. Register-taking (Attendance) and the live Lesson stay usable in front of the class,
with flags, notes and history kept out of sight. You can change any of this under
[Settings → Screen](10-settings.md#screen), for each computer separately.

## Undo

Most actions show a short message at the bottom of the screen. Where it makes sense, the message has an **Undo**
button for a few seconds. **Ctrl+Z** presses it for you (see [Undo](12-keyboard-shortcuts.md#undo-ctrlz)). Undo
takes back only that one action, and it goes when you open another class.

![A message with Undo](../images/toast-undo.png)

## If a page stops working

If something goes wrong on a page, a message takes its place and the rest of the app carries on. Everything you've
saved is safe. Press **Try again**, or open another page from the navigation rail. In teaching mode, **Exit teaching
mode** takes you back to the app.

## If a save fails

Every change saves to disk at once. If a save fails (for example, the folder is on a drive that has gone offline),
a red banner says *"Couldn't save … to disk — your changes are only in memory"* with a **Try again** button. It names
everything that isn't saved yet, and stays until all of it is. Fix the cause (close the file if it's open in Excel, say)
and press it before closing the app. ClassKernel also tries again by itself with the next change you make, and if you
close it while something still isn't saved, it asks first.
