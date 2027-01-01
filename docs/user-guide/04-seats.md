# 4. Seats

[← Attendance](03-attendance.md) · [Contents](../README.md) · Next: [Lesson →](05-lesson.md)

Open **Seats** in the navigation rail. The seating plan is shown in
[the room you've drawn](02-setting-up-a-class.md#room), with the front of the room marked.

![The Seats page](../images/seats.png)

## The toolbar

![The Seats toolbar](../images/seats-toolbar.png)

| Control | What it does |
| --- | --- |
| **Plan menu** (e.g. *Default*) | Switches between the class's seating plans. |
| **New plan** | Starts another named plan, e.g. a *Test* layout beside a *Group work* layout. |
| **Delete plan** | Deletes the plan shown (asks first). |
| **Edit room** | Opens the page where you [draw the room](02-setting-up-a-class.md#room), to move, add or take out desks. **Done** brings you back. |
| **Clear seats** | Empties every seat in the plan (with Undo). |
| **Randomise** | Rerolls the seating, honouring your [seating rules](02-setting-up-a-class.md#seating-rules). Once per lesson — see below. |
| **Print** | Prints the plan on one landscape A4 page, headed with the class, room, plan and date — e.g. for a cover teacher. |

The panel under the toolbar lists **Unseated** students and the room's **capacity** (seats for students). A student whose
desk has been taken out of the room is listed there too.

## Seating students by hand

- **Place a student:** click their name chip under *Unseated*, then click an empty seat.
- **Move a student:** click their seat to pick them up (their chip appears, ticked, and empty seats get a dashed
  outline), then click the seat they should move to. Dropping onto an occupied seat sends that student back to
  *Unseated*.
- **Cancel:** click the ticked chip again.

![Moving a student: the picked-up chip and the empty seat waiting for them](../images/seats-move.png)

Moving students by hand is never locked.

## Randomise

Press **Randomise** (**Seating** on the class's Home card brings you here). Names flash across the seats for about a
second so the class can see it really is a shuffle, then settle (slowly, and only a few times, if Windows is set to
show fewer animations). If the lesson hasn't been started yet, Randomise
starts it and marks the class present (see [Start lesson](05-lesson.md#start-lesson)).

![Randomise in progress](../images/seats-randomising.png)

How it seats the class:

- Students are spread **evenly** over the desks, front desks filled first.
- It follows the class's [seating rules](02-setting-up-a-class.md#seating-rules): who sits apart, together or near the
  front. If they can't all be met, everyone is still seated and a message says how many rules were missed.

## Once per lesson, and the reseat PIN

Seats are assigned **once per lesson**, whether you press Randomise on Seats or Lesson. After that the button
becomes **🔒 Reseat…**, so nobody reshuffles the class by accident.

![The toolbar after seats have been assigned](../images/seats-toolbar-locked.png)

The lock lifts when you **End lesson** (see [Lesson](05-lesson.md#end-lesson)) or on the next day. To assign seats
again within the same lesson, press **Reseat…** and enter your **reseat PIN**.

The first time you unlock, the app asks you to **create** a PIN (4–6 digits, typed twice). From then on that PIN is
needed every time. Change or remove it under [Settings → Lesson](10-settings.md#lesson).

![Creating a reseat PIN](../images/reseat-pin-create.png)

The PIN is stored only as a scrambled hash in `settings.csv`, never as the digits themselves.
