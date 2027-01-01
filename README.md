# ClassKernel

ClassKernel is a Windows app for running your classes: your timetable, the register, seating plans, behaviour, notes, marks
and parent reports, with 36 teaching tools and simulations for Physical Sciences built in.

There are **no accounts, no server and no internet needed**. Everything is saved as plain `.csv` and `.md` files in a
folder you choose, which open in Excel or Notepad.

![The Lesson page with one student's pop-up open and its parts numbered 1 to 7](docs/images/readme-lesson.png)

*The Lesson page. Tap a seat and record what happened; the numbers are explained under [Lesson](#lesson).*

**New here?** [Install it](#install), then follow [Your first lesson](#your-first-lesson). The
**[user guide](docs/README.md)** explains every button.

## Contents

- [Install](#install)
- [Your first lesson](#your-first-lesson)
- [Find your way around](#find-your-way-around)
- **The pages:** [Timetable](#timetable) · [Attendance](#attendance) · [Seats](#seats) · [Lesson](#lesson) ·
  [Behaviour](#behaviour) · [Notes](#notes) · [Marks](#marks) ·
  [Dashboards and parent reports](#dashboards-and-parent-reports) · [Settings](#settings)
- [Teaching tools](#teaching-tools) · [Show a tool to the class](#show-a-tool-to-the-class) ·
  [Phone sensors](#phone-sensors) · [In a browser](#in-a-browser)
- [Your data](#your-data) · [Privacy](#privacy)
- [Keyboard shortcuts](#keyboard-shortcuts)
- [If something goes wrong](#if-something-goes-wrong)
- [For developers](#for-developers) · [About this copy](#about-this-copy)

## Install

ClassKernel runs on Windows. Try these in order:

1. **Download it.** Open this repository's [Releases](../../releases) page. If there is a release, download its
   installer (`.exe`) and run it.
2. **If the Releases page is empty, take a test build.** Open the [Actions](../../actions/workflows/build.yml) tab,
   choose the newest run with a green tick, and download **classkernel-…-windows-installer** under **Artifacts**. Unzip
   it and run the `.exe`. You need to be signed in to GitHub, and GitHub deletes these builds after a while.
3. **If there are no runs either, build it yourself.** See [Build the installer](#build-the-installer).

Windows may show a blue **Windows protected your PC** box, because the installer has no paid certificate. Choose
**More info**, then **Run anyway**.

> [!IMPORTANT]
> Two things to know about this copy of ClassKernel:
>
> - Don't take the installer from the [original project](#about-this-copy). It is older and has far fewer tools.
> - To update, download the newest installer from here and run it over the old one. Your data stays where it is.
>   **Check now**, under **Settings → Data**, can't do this for you yet: it says *"No update has been published yet"*.

## Your first lesson

| | Do this | Where |
| --- | --- | --- |
| **1** | Choose a **data folder**, ideally inside OneDrive or Google Drive so it is backed up. | The welcome screen, the first time you open the app |
| **2** | Press **Import class lists** and give it the school's list: an Excel file, a PDF, or names you paste or type. This makes your classes, with their students. | **Home** |
| **3** | Check that everyone is there. Add a student, flags or notes if you need to. | **Class → Students** |
| **4** | Draw the room: choose how the desks stand, then change what you like. | **Class → Room** |
| **5** | Press **Randomise**. This seats everyone, starts the lesson and marks the class present. | **Seats** |
| **6** | Mark who is absent or late. | **Attendance** |
| **7** | Teach. Tap a seat to record behaviour. | **Lesson** |
| **8** | Press **End lesson**. | **Lesson** |

Steps 1 to 4 are only needed once. Is your timetable in Adam, Outlook or Google Calendar? [Read it in](#timetable) too, and
your next lesson is always one click away.

### Import your class lists

On **Home**, press **Import class lists**. Then drop in the school's list as it is, for example the Excel file or the PDF
from Adam with all your classes in it. You can also paste names from Adam, an e-mail, Word or Excel, or type them from a
printed list.

ClassKernel reads the list and shows what will happen. Here it's a newer list for two classes that are there already:

![The import page, with its parts numbered 1 to 6](docs/images/readme-import.png)

1. The **classes on the list**. Press one to see its students, or untick it to leave it out.
2. **Goes into** says which class the list is for: one you have, or a new one.
3. **Questions**. ClassKernel asks when two names are nearly the same. It never decides that for you.
4. **New students**. One of them is still in 10B: with a tick, they're taken out there.
5. **Not on this list**. They stay in the class, unless you tick who has left. Their marks stay on file.
6. **Import** saves it all, once every question is answered. **Undo** takes it all back.

Next year, import the new lists in the same way. The students you know bring their Adam numbers, flags and notes along.

### Check the students

Everything about a class is on its **Class** page, one click away on the left. It opens on **Students**:

![The Class page's Students tab, with its parts numbered 1 to 6](docs/images/readme-students.png)

1. The Class page's **tabs**: the students, the room, the seating rules, and the class's details. They are about the class
   chosen at the top right.
2. **Template** saves the class as a spreadsheet. Fill it in and import it, for example to add flags and notes for everyone.
3. **Import…** reads that spreadsheet, or a newer list of this class.
4. **Add student** adds an empty row to type in.
5. **Adam no.** is optional. With it, imports recognise a student even after a change of name.
6. **Flags** (such as `SEN;Medical`) and **Notes** stay off the screens the class sees.

More: [Setting up a class](docs/user-guide/02-setting-up-a-class.md#import-your-class-lists).

### Draw the room

That's the next tab, **Room**. A new class starts with the question *How are the desks arranged?* Choose **Rows**,
**Groups**, **Horseshoe** or **Test: one each**, and there is a seat for everyone straight away. Then make it match
your room:

![The Class page's Room tab, with its parts numbered 1 to 6](docs/images/readme-room.png)

1. **Add** desks, tables, your own desk, doors, windows and labels. Tap one, or drag it to where you want it.
2. **Tap a desk** to pick it: you can then name, turn, copy, size, colour or delete it. **Drag** it to move it.
3. **Select several** desks to move, copy or line them up together.
4. **Undo** takes back anything you've done on this page, step by step. Redo puts it back.
5. The **seat count** says whether there is a seat for everyone.
6. **Room options**: which side the whiteboard is on, how big the names are, and which classes share the room.

Do several of your classes use the same lab? Press **Room options → Share with other classes…**, and you only draw it
once. Each class keeps its own seating plan.

More: [Setting up a class](docs/user-guide/02-setting-up-a-class.md#room).

## Find your way around

![The Home page with its parts numbered 1 to 6](docs/images/readme-home.png)

1. The **navigation rail** opens each page. **☰** at the top widens it to show full names.
2. The **class menu**. Choose a class here once, and every page follows it.
3. A **class card**, with short cuts to its seating, marks and lesson. **Open class** has all there is about the class: its
   students, its room, its seating rules and its details.
4. **Import class lists** makes your classes from the school's list. **New class** makes one by hand.
5. The **tools** you have pinned.
6. **Tools** lists every tool.

**Made a mistake?** Most actions show a message with an **Undo** button for a few seconds. **Ctrl+Z** presses it.

More: [Getting started](docs/user-guide/01-getting-started.md).

## The pages

### Timetable

![The Timetable page with its parts numbered 1 to 7](docs/images/readme-timetable.png)

1. **Now** is the lesson that's on. **Open the lesson** takes you to its Lesson page.
2. **Next** is the lesson after it, today or on the next school day.
3. The **day of your school's cycle**. If the school has another number for it, press it and choose the right one.
4. The **day's lessons**. Press one to open its Lesson page, or its pencil to change it.
5. **Whole cycle** shows every day, and is where you type lessons yourself.
6. **Read a calendar** takes your lessons from an .ics file, from Adam, Outlook or Google Calendar. You see what was found
   before anything is saved, and your other appointments are left out.
7. **Cycle and term dates** opens the settings: the days in the cycle, which day each term starts on, the school holidays and
   South Africa's public holidays.

Home starts with the same in one line:

![The strip at the top of Home, with the day of the cycle, the lesson that's on and the next one](docs/images/timetable-home.png)

More: [Timetable](docs/user-guide/13-timetable.md).

### Attendance

![The Attendance page with its parts numbered 1 to 5](docs/images/readme-attendance.png)

1. **All present** marks everyone present. Then change only the exceptions.
2. **P A L E**: present, absent, late or excused.
3. The **counts** for the class.
4. The **date**, to fill in or correct another day.
5. **From the keyboard**: type one letter per student and the next student is chosen for you.

**Show details**, under the list, uncovers flags, attendance rates, absences and lates.
More: [Attendance](docs/user-guide/03-attendance.md).

### Seats

![The Seats page with its parts numbered 1 to 5](docs/images/readme-seats.png)

1. **Randomise** shuffles the class once per lesson. After that it needs your PIN, so nobody reshuffles by accident.
2. Keep several **seating plans**, such as one for tests and one for group work.
3. Click a **seat** to pick that student up, then click where they should go.
4. **Unseated** lists anyone without a seat.
5. **Print** the plan on one A4 page, for a cover teacher.

Randomise follows your **seating rules**: who to keep apart, who to keep together and who sits near the front. They're on
the Class page, under a cover, so the class never sees them. More: [Seats](docs/user-guide/04-seats.md).

### Lesson

The numbers match the [picture at the top](#classkernel).

1. **Tap a seat** to open that student's pop-up.
2. Mark **attendance** for today.
3. **OUTSIDE** times a trip out of the classroom. **Note** writes a note about the student.
4. Your **behaviour buttons**, positive and negative. Set up your own under **Settings → Lesson**.
5. **Batch entry** records one behaviour for several students. **Pick a student** chooses someone at random to answer.
   **Quick note** is about the whole lesson.
6. **Start lesson** marks the class present and becomes **End lesson**, which saves the lesson to the class's history.
7. **Teaching mode** fills the screen with the room plan. **Side panel** shrinks the app to a narrow strip beside your
   slides.

| Pick a student | The side panel, beside your slides |
| :---: | :---: |
| <img src="docs/images/pick-a-student.png" alt="Pick a student, showing one name in large letters with buttons for answered and unable to answer" width="560"> | <img src="docs/images/teaching-side-panel.png" alt="The side panel, listing students by table" height="350"> |

More: [Lesson](docs/user-guide/05-lesson.md).

### Behaviour

The **behaviour log** lists every entry, and you can filter it by student, behaviour and date or delete a mistake. The
**Outside log** below it shows who left the room, when and for how long.
More: [Behaviour log](docs/user-guide/06-behaviour-log.md).

### Notes

![The Notes page with its parts numbered 1 to 4](docs/images/readme-notes.png)

1. Write a **Quick note**, a **Detailed note** in sections, or a **Form F** (the IEB teacher comment form, printed ready
   to sign).
2. **Find notes** by student, section, kind or words.
3. **Timeline** shows the newest first. **By section** gathers one student's notes under each heading.
4. A **detailed note**, with buttons to edit or delete it.

More: [Notes](docs/user-guide/06-behaviour-log.md#notes).

### Marks

Create an assessment with a single mark, or with questions that each have a topic and a cognitive level. Then press
**Enter marks**:

![The marking grid with its parts numbered 1 to 7](docs/images/readme-marking.png)

1. The **row you are typing in** is yellow. A finished row turns grey.
2. Each **question** with its maximum and topic. **Enter** moves to the next box.
3. **Total, %, level and rank** fill in as you type.
4. A **comment** on that student's paper. A filled bubble means there is one.
5. **Calculator** adds up part marks and puts the answer in the box.
6. **Template** and **Import marks** let you, or a colleague, fill the marks in with a spreadsheet instead.
7. The **averages** show how each question went.

The **Markbook** puts the whole class's results on one page:

![The markbook with its parts numbered 1 to 4](docs/images/readme-markbook.png)

1. Each **assessment**, newest first, with its share of the final mark. Tap its name to see the results.
2. Each student's **informal** and **examination** averages.
3. Their final **mark, level and rank**. You choose the split between informal tasks and examinations for each grade.
4. The **class** at a glance.

More: [Marks](docs/user-guide/07-marks.md).

### Dashboards and parent reports

Open these two from **Tools**.

![The class dashboard with its parts numbered 1 to 5](docs/images/readme-dashboard.png)

1. Look at the whole **class** or one **student**.
2. Choose the **period**.
3. A short **summary** in words.
4. The **main numbers**. Further down are graphs, students to watch, and pairs who behave worse together.
5. **Print all reports** makes a parent report for every student.

![A parent report with its parts numbered 1 to 6](docs/images/readme-report.png)

1. The **whole class** or one student.
2. What to **include**.
3. A **summary** written for parents, with no class rank.
4. **Marks** against the class average.
5. Your **comment**, saved for next time.
6. **Print**, or save as a PDF. Each report is one A4 page.

More: [Dashboards and parent reports](docs/user-guide/08-dashboards-and-reports.md).

### Settings

![The Settings page with its parts numbered 1 to 5](docs/images/readme-settings.png)

1. **Find a setting**: type a word, such as *PIN* or *dark*, and change it straight away.
2. The six **sections**.
3. Each **row** is one setting, with its control on the right. It's saved as soon as you change it.
4. **More** opens the rest of the explanation.
5. **Screen** is for this computer only, so the board and your laptop can differ.

| Section | What you set there |
| --- | --- |
| **Screen** | Text size, light or dark, colours, privacy, and what shows on the seats |
| **Lesson** | Teaching mode, the student pop-up, the reseat PIN, and your behaviour buttons with their points, colours and icons |
| **Marks** | Levels or symbols, the informal / examination split, topics for each grade, cognitive levels, and the parent-report heading |
| **Notes** | The size of the writing, and the sections of a detailed note |
| **Data** | Your data folder and backups, updates, the time zone, and the export of registers, behaviour, marks and more to Excel |
| **Timetable** | How your school's cycle works, the terms, the school holidays and the public holidays |

| Dark | Navy and gold |
| :---: | :---: |
| ![The Lesson page in the dark theme](docs/images/lesson-dark.png) | ![The Lesson page in navy and gold](docs/images/lesson-navy.png) |

More: [Settings](docs/user-guide/10-settings.md).

## Teaching tools

All 36 tools are built in and work offline. Open them from **Tools**, and pin the ones you use.

<img src="docs/images/readme-tools.png" alt="The Tools list with its parts numbered 1 to 4" width="760">

1. **Search** by name or topic, such as *titration*. **Ctrl+K** opens this list from any screen.
2. Press a **tool** to open it.
3. **Open** means the tool is running now.
4. The **pin** keeps a tool on Home.

### What each tool is for

Each name links to its section in the guide.

**Classroom**

| Tool | What it does |
| --- | --- |
| [Test Timer](docs/user-guide/09-teaching-tools.md#test-timer) | Big countdown with reading and writing time |
| [Clock](docs/user-guide/09-teaching-tools.md#clock) | Full-screen classroom clock |
| [Stopwatch](docs/user-guide/09-teaching-tools.md#stopwatch) | Lab stopwatch with laps |
| [Noise Meter](docs/user-guide/09-teaching-tools.md#noise-meter) | Warns the class when it is too loud |

**Assessment Tools** (for setting papers and memos)

| Tool | What it does |
| --- | --- |
| [Graph Paper](docs/user-guide/09-teaching-tools.md#graph-paper) | Grids and axes at an exact size in mm |
| [Plot Data](docs/user-guide/09-teaching-tools.md#plot-data) | Turns readings into a graph with its gradient |
| [Kinematic Graphs](docs/user-guide/09-teaching-tools.md#kinematic-graphs) | x–t, v–t and a–t graphs that always agree |
| [Free-Body Diagrams](docs/user-guide/09-teaching-tools.md#free-body-diagrams) | Forces on up to three objects, for a question or its memo |
| [Energy Profiles](docs/user-guide/09-teaching-tools.md#energy-profiles) | Exothermic or endothermic, with E<sub>a</sub>, ΔH and a catalyst |
| [Question Variants](docs/user-guide/09-teaching-tools.md#question-variants) | One question in several versions with new numbers, and the memo |

**Physics**

| Tool | What it does |
| --- | --- |
| [Inclined Plane](docs/user-guide/09-teaching-tools.md#inclined-plane) | Whether a block slides, with its free-body diagrams and memo |
| [Collisions](docs/user-guide/09-teaching-tools.md#collisions) | Momentum, kinetic energy and impulse when two trolleys collide |
| [Trampoline](docs/user-guide/09-teaching-tools.md#trampoline) | Free fall: a child lets go of a teddy in mid-bounce |
| [Energy on a Track](docs/user-guide/09-teaching-tools.md#energy-on-a-track) | Conservation of energy, and the work done by friction |
| [AC Generator](docs/user-guide/09-teaching-tools.md#ac-generator) | Flux and emf as the coil turns, AC or DC |
| [DC Motor](docs/user-guide/09-teaching-tools.md#dc-motor) | Forces on the coil, and why it needs a split ring |
| [Faraday's Law](docs/user-guide/09-teaching-tools.md#faradays-law) | Magnets and coils, and the emf they induce |
| [Circuits](docs/user-guide/09-teaching-tools.md#circuits) | Build an exam-style circuit, run it and read the meters |
| [Photoelectric Effect](docs/user-guide/09-teaching-tools.md#photoelectric-effect) | Photons in, photoelectrons out, and line spectra |
| [Fields](docs/user-guide/09-teaching-tools.md#fields) | Coulomb's law and Newton's law of gravitation |
| [Refraction and TIR](docs/user-guide/09-teaching-tools.md#refraction-and-tir) | Snell's law, the critical angle, a fibre and a prism |
| [Wave Machine](docs/user-guide/09-teaching-tools.md#wave-machine) | v = fλ, superposition, reflection and standing waves |

**Chemistry**

| Tool | What it does |
| --- | --- |
| [Periodic Table](docs/user-guide/09-teaching-tools.md#periodic-table) | Element details, common substances, ions, a quiz and an equation balancer |
| [Collision Theory](docs/user-guide/09-teaching-tools.md#collision-theory) | What makes a reaction faster, with the Maxwell–Boltzmann curve |
| [Chemical Equilibrium](docs/user-guide/09-teaching-tools.md#chemical-equilibrium) | Le Chatelier's principle, K<sub>c</sub> and the graphs |
| [pH Curves](docs/user-guide/09-teaching-tools.md#ph-curves) | A titration with its indicator and pH curve |
| [Galvanic Cells](docs/user-guide/09-teaching-tools.md#galvanic-cells) | Electrons, ions, the salt bridge and the cell's emf |
| [Electrolytic Cells](docs/user-guide/09-teaching-tools.md#electrolytic-cells) | What forms at each electrode, why, and how much |
| [Particle Model](docs/user-guide/09-teaching-tools.md#particle-model) | G08–G09: states of matter, heating curves, diffusion and gas pressure |
| [Limiting Reactants](docs/user-guide/09-teaching-tools.md#limiting-reactants) | G11: which reactant runs out first |
| [Gas Laws](docs/user-guide/09-teaching-tools.md#gas-laws) | G11: Boyle's law, Charles' law and the pressure law as a practical |
| [Molecular Shape](docs/user-guide/09-teaching-tools.md#molecular-shape) | G11: shapes, bond angles and polarity, on a model you can turn |

**Phone Sensors**

| Tool | What it does |
| --- | --- |
| [Tilt Meter](docs/user-guide/09-teaching-tools.md#tilt-meter) | The angle at which a block slips, for μ<sub>s</sub> = tan θ |
| [Motion Sensor](docs/user-guide/09-teaching-tools.md#motion-sensor) | Acceleration against time, in a lift or on a trolley |
| [Magnetic Compass](docs/user-guide/09-teaching-tools.md#magnetic-compass) | The magnetic field around a wire |
| [Pitch Meter](docs/user-guide/09-teaching-tools.md#pitch-meter) | Pitch in hertz, and the Doppler effect with a swung buzzer |

### A few of them

| | | |
| :---: | :---: | :---: |
| ![The Collisions tool](docs/images/collisions.png)<br>Collisions | ![The Circuits tool](docs/images/circuit-builder.png)<br>Circuits | ![The AC Generator tool](docs/images/generator.png)<br>AC Generator |
| ![The Periodic Table tool](docs/images/periodic-table.png)<br>Periodic Table | ![The pH Curves tool](docs/images/titration.png)<br>pH Curves | ![The Galvanic Cells tool](docs/images/galvanic-cell.png)<br>Galvanic Cells |
| ![The Chemical Equilibrium tool](docs/images/chemical-equilibrium.png)<br>Chemical Equilibrium | ![The Particle Model tool](docs/images/particle-model.png)<br>Particle Model | ![The Photoelectric Effect tool](docs/images/photoelectric.png)<br>Photoelectric Effect |

### Using a simulation

![The Inclined Plane tool with its parts numbered 1 to 7](docs/images/readme-simulation.png)

1. The **switcher**. Your classroom page and every open tool stay as you left them; tap to go back. **Ctrl+Tab** flicks
   between the last two.
2. **Run** starts it. **Space** runs and pauses.
3. **Show to class** makes it fill the screen.
4. **Examples** are ready-made set-ups.
5. Change the **set-up** with the sliders, or type a number.
6. The **picture**, with the readings and diagrams below it.
7. **Explanations** shows or hides the short notes under the settings.

## Show a tool to the class

**Show to class** opens teacher mode in every Physics and Chemistry simulation:

![Teacher mode in the DC Motor tool, with its parts numbered 1 to 7](docs/images/readme-teacher-mode.png)

1. The **animation**, as big as the screen allows.
2. One live **graph**. Choose which one above it.
3. Big **readings**, for the back row.
4. The simulation's own **buttons**. When it is paused you can step it with the bar above them.
5. **Question mode** hides the answers, so the class can predict first.
6. Keep the graph and controls in a **side panel**, or let them **float** over the animation.
7. **Close**, or press **Esc**.

More: [Teacher mode](docs/user-guide/09-teaching-tools.md#teacher-mode).

## Phone sensors

Four tools use a phone's sensors for practicals. Here is the Tilt Meter:

![The Tilt Meter with its parts numbered 1 to 5](docs/images/readme-phone-sensor.png)

1. Scan the **QR code** with a phone to open the same tool there.
2. Or copy the **address** and send it.
3. **How to do** the practical.
4. The live **reading**. Laptops don't have this sensor, so do the practical on the phone.
5. **Keep this trial** adds the reading to the table and works out the average.

The phone needs the internet and the website's password the first time, and then asks to use its sensors: tap **Allow**.
The readings stay on the phone. More: [Teaching tools](docs/user-guide/09-teaching-tools.md).

## In a browser

All 36 tools are also on the **[ClassKernel Science](https://kurthilder.github.io/ClassKernel-Science/)** website, for a
computer without the app.

- **Free to use (12):** Test Timer, Clock, Stopwatch, Graph Paper, Plot Data, Kinematic Graphs, Inclined Plane, Collisions,
  AC Generator, Periodic Table, Collision Theory and pH Curves.
- **With the access password (24):** all the others.

The class pages (registers, seats, marks and so on) are only in the app.

## Your data

![Settings, Data, with four of its rows numbered 1 to 4](docs/images/readme-data.png)

1. **Where your data is.** One folder of plain files, with a sub-folder for each class.
2. The **copy on this computer**, so you can carry on if Google Drive or OneDrive hasn't started. Switch it off on a
   computer other people sign in to.
3. **How often changes are sent** to your data folder. Every change is saved on this computer straight away.
4. **Restore a backup** puts your files back as they were on another day.

What keeps it safe:

- **Backups.** The whole folder is backed up every time the app starts. All of today's backups are kept, plus the last one
  from each of the 14 days before that you used the app.
- **Two computers.** If you change things on both, the changes are joined row by row.
- **No internet?** You can keep working. Your changes are sent when the folder is back.

More: [Your data and backups](docs/user-guide/11-your-data.md) and the [data file reference](docs/data-files.md).

## Privacy

- **On the big screen:** marks, notes and behaviour history stay covered until you press **Show student details**. They are
  covered again when you leave the page.
- **On the internet:** the app sends nothing about you or your students. It only goes online to check for an update or
  download one. It does that when you ask, or at each start if you switch that on.
- **On your computer:** the files are plain text that anyone who can open the folder can read. Treat the folder like a paper
  mark book, and follow your school's rules on where it is kept.

## Keyboard shortcuts

Press **F1** on any screen for the full list.

| Keys | What they do |
| --- | --- |
| **Alt+1** to **Alt+9** | Go to a page, counting down the rail from Home (**Alt+9** is Settings). **Alt+0** is Timetable. |
| **Ctrl+O** | Choose a class |
| **Ctrl+K** | Find and open a tool |
| **Ctrl+Tab** | Back to the screen before, and again to return |
| **Ctrl+Z** | Undo, while the **Undo** button is showing |
| **P**, **A**, **L**, **E** | On Attendance: mark the next student |
| **P**, **N**, **B**, **T** | On Lesson: pick a student, quick note, batch entry, teaching mode |
| **Space** | Run or pause a simulation |
| **Esc** | Close or go back |

More: [Keyboard shortcuts](docs/user-guide/12-keyboard-shortcuts.md).

## If something goes wrong

| What you see | What to do |
| --- | --- |
| *"Waiting for your data folder…"* | Google Drive or OneDrive is still starting. Wait, or press **Open this computer's copy now**. |
| A red *"Couldn't save…"* banner | Close the file if it is open in Excel, then press **Try again** before you close the app. |
| A page with only **Show student details** on it | That is the privacy cover. Press the button. |
| **Reseat…** instead of **Randomise** | Seats were already assigned this lesson. Press **End lesson**, or **Reseat…** and enter your PIN. |
| The Timetable page has another day than your school | Press the day, such as **Day 6**, and choose the right one. |
| Lesson asks for a room layout or seating plan | Draw the room under **Class → Room**, then seat the class on **Seats**. |
| You can't find a tool | Press **Ctrl+K** and type its name or topic. |

There are more in [Troubleshooting](docs/user-guide/11-your-data.md#troubleshooting).

## For developers

React, TypeScript, Vite and Zustand, on a small Rust ([Tauri 2](https://v2.tauri.app/)) backend. You need Node.js 22.

```bash
npm install
npm run dev               # the app in a browser, with an invented demo class; nothing is saved
npm test                  # unit tests
npm run test:e2e          # browser tests (first time: npx playwright install chromium)
npm run docs:screenshots  # retake the pictures in this README and the guide
npm run build:tools       # the tools-only website, into dist-tools/
```

### Build the installer

On Windows, also install [Rust](https://rustup.rs/) and
[Tauri's Windows requirements](https://v2.tauri.app/start/prerequisites/). Then:

```bash
npm install
npm run tauri build
```

The installer is saved in `src-tauri/target/release/bundle/nsis/`. Use `npm run tauri dev` to run the desktop app without
building an installer.

### Where things are

| Folder | What is in it |
| --- | --- |
| `src/components/` | The pages |
| `src/plugins/` | The tools, one folder each ([how to add one](src/plugins/README.md)) |
| `src/lib/` | Saving, joining changes, marks and seating |
| `src-tauri/` | The Windows app |
| `e2e/` | Browser tests |
| `docs/` | The user guide and its pictures |

GitHub Actions is set up to test every push and build the installer, and a tag such as `v1.2.0` publishes a release. A new
copy of the repository needs Actions switched on first: see [Development](docs/development.md#ci-and-releases).

**Never put student data in this repository.** The demo class and its students are invented.

## About this copy

This repository is a copy (fork) of [J4ckR4bbit/ClassKernel](https://github.com/J4ckR4bbit/ClassKernel), where ClassKernel
began. It adds 18 tools, teacher mode and stronger protection against losing data.
