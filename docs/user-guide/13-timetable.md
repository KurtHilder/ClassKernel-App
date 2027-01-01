# 13. Timetable

[← Keyboard shortcuts](12-keyboard-shortcuts.md) · [Contents](../README.md)

Open **Timetable** in the navigation rail, or press **Alt+0**. It shows which day of your school's cycle it is, the
lesson that's on, the next one, and the rest of the day. One click takes you to that class's [Lesson](05-lesson.md)
page.

![The Timetable page in the second lesson of a Monday](../images/timetable.png)

- **Now** is the lesson that's on, with the minutes that are left. Between lessons it says until when you're free.
  **Open the lesson** goes to the Lesson page of that class, and makes it the class in the top bar.
- **Next** is the lesson after it, today or on the next school day. The one you have to go to is in gold.
- **The day's lessons** are beside them. Press a lesson to open its Lesson page, or its pencil to
  [change it](#change-or-add-a-lesson). The arrows go to the school day before or after, and **Today** comes back.
- **Day 6** is the day of the cycle. Does your school have another number for it? Press it and choose the right one: the
  other days of that term follow.

Once you have a timetable, **Home** starts with a strip that says the same in one line:

![The strip at the top of Home, with the lesson that's on and the next one](../images/timetable-home.png)

There are two ways to get your timetable in: [read it from your calendar](#read-it-from-your-calendar), or
[type it](#type-it-yourself).

## Read it from your calendar

Press **Read it from a calendar**. Later, when there is a timetable, the button is **Read a calendar** at the top right.

![The page that asks for a calendar, and says where to get one](../images/timetable-read.png)

### Get the file

ClassKernel reads calendar files. They end in **.ics**.

| Your timetable is in | How to get the file |
| --- | --- |
| **Adam**, or another school system | Look for a calendar or an .ics file where it shows your timetable. If it only gives you a link, open that in your browser: it saves the file. |
| **Outlook on your computer** | Open your calendar, then choose **File → Save Calendar**. Before you save it, press **More Options** and choose this year's dates with **Full details**. |
| **The new Outlook**, or Outlook in the browser | Choose **Settings → Calendar → Shared calendars → Publish a calendar**, with all details. Open the **ICS** link in your browser to save the file. Then **unpublish** the calendar: until you do, anybody who has the link can see it. (A school can switch this off. Then use one of the other ways.) |
| **Google Calendar** | In the browser on a computer, choose **Settings → Import & export → Export**. It saves a .zip: give that to ClassKernel as it is. |

Drop the file on the page, or press **Choose a file…**. If your school has its year calendar as an .ics file too, give
that as well: then the terms and holidays come along.

The file is read on this computer only. Your calendar can have private appointments in it, so ClassKernel takes only
the lessons and the school's dates, and keeps nothing of the rest.

### Check what's in it

Nothing is saved yet. First you see what ClassKernel makes of it:

![The lessons and the terms that were found in two calendars](../images/timetable-review.png)

1. **Your lessons** are the things that have the name of a class, each with its class in ClassKernel. Choose another one
   if it's wrong. **No class here yet** keeps the lessons under their own name, and you can
   [link them later](#lessons-without-a-class). **Leave it out** if it isn't a lesson.
2. **Other things left out** are meetings, duties and your own appointments. Would you like one of them in the timetable,
   such as a break duty? Open the list and choose **Keep it, no class**.
3. **Which day of the cycle is it?** A calendar seldom says so. Look at your school's timetable and choose the right day.
   All the others follow from it.
   - If the calendar has the school's terms, you see those instead, each with the day it starts on. Once the first one is
     right, the lessons mostly show what the other terms start on. Where it says **A guess: check it**, nothing does.
4. **Your timetable, as it will be**, further down, shows the whole cycle.

Then press **Use this timetable**. **Undo** takes it back.

The timetable has the lessons that come back on the same day of the cycle. One that was moved for once keeps its usual
place.

**A new term or a new year?** Read the new calendar in the same way. Its lessons take the place of those from the old
one, and your classes stay linked. Lessons that you typed yourself stay too, unless there's one from the calendar at the
same time.

## Type it yourself

Press **Type it yourself**, and then **+** under each day to add its lessons. Later you find the same page under
**Whole cycle**.

![The whole cycle: ten days, each with its lessons](../images/timetable-cycle.png)

The colours are those of your classes (set under [Class → Details](02-setting-up-a-class.md#details)). A grey lesson has
no class in ClassKernel.

### Change or add a lesson

Press a lesson in **Whole cycle**, or its pencil in **Day**:

<img src="../images/timetable-lesson.png" alt="The box to change a lesson: class, day, time, period and room" width="480">

- **Class**: one of yours, or **Something else, without a class** for a break duty or a meeting.
- **Time**: type it, or press one of the times that your other lessons have.
- **Period** and **Room** are optional.

A change is for every cycle from then on, not for one date only.

### Lessons without a class

A lesson can be there before its class is, for example when you read your timetable first and
[import the class lists](02-setting-up-a-class.md#import-your-class-lists) later. As soon as you have a class with that
name, the Timetable page asks whether to link them: press **Link it**.

Does your class have quite another name? Press **Link it to a class** or the lesson's pencil, and choose the class. Keep
the tick at **The other lessons … too**, and you only have to do it once.

If you rename a class, its lessons go along.

## The cycle, the terms and the holidays

**Cycle and term dates** on the Timetable page opens **Settings → Timetable**.

![Settings, Timetable: the cycle, the terms, and a month with the days of the cycle](../images/settings-timetable.png)

### The cycle

- **Days in the cycle**: after how many school days the timetable starts again. It's **10** for a school with two
  different weeks.
- **After a day off** is about which day comes next:
  - **Day 2 off, then Day 3**: the day is simply lost, and the days keep to the week. In a cycle of 10, every second Monday
    is Day 1.
  - **Day 2 off, then Day 2**: the count waits for the day off and goes on where it stopped, so the days move along the
    week.
- **Public holidays**: South Africa's are days off. ClassKernel works them out for every year, with the Monday after one
  that falls on a Sunday. **More** lists them, year by year. Switch them off if your school doesn't follow them.

### Terms and school holidays

**Edit ›** beside **Terms and days off** opens their page.

![The page for terms and days off: the terms, other days off, and a month with the days of the cycle](../images/settings-terms.png)

Type each term's first and last day in the last row, and press **Add**. What's between two terms is a holiday.

Then choose under **The first day is** which day of the cycle the term starts on, as the school gives it. Below it you see
what the first Monday is. ClassKernel can't know this by itself: after a holiday some schools start again on Day 1, and
others go on counting.

Does your school have its year calendar as an .ics file? Press **Read the school's calendar**, and ClassKernel looks for
the terms, mid-term breaks and other days off in it. You see them first, and can put them right.

### Other days off

Add your school's own days off in the table below the terms: a mid-term break, a sports day. Add a public holiday that's
declared for one year only there too, such as an election day.

### Is it right?

The **month** beside the settings has the day of the cycle on every date. Compare one week of each term with your school's
timetable. If those are right, so are the others.

## On a day without school

The page says what day off it is and when school is back, and shows the lessons of that day:

![Freedom Day: school is back tomorrow, with tomorrow's lessons](../images/timetable-day-off.png)

After the last term that has dates, the page asks for the next ones.

## If something isn't right

| What you see | What to do |
| --- | --- |
| The days have other numbers than at school | Press the day (**Day 6**) on the Timetable page, and choose the right one. |
| *"This calendar was saved without its details"* | The file only says when you're busy. Save it again with the full details. |
| *"Many of the lessons don't come back on the same day…"* | Your cycle has another number of days, or there were days off that ClassKernel doesn't know of. Put that right under **Settings → Timetable** and go back to **Timetable**: the page waits for you. |
| A lesson is missing | It may not be in the calendar on most of its days. Add it with **+** under **Whole cycle**. |
| A lesson is at another time now | Press its pencil, or read the newer calendar. |
| *"It's a web page, not a calendar"* | The link asked you to sign in, and that page was saved. Sign in first, then open the link once more. |
| **Now** is an hour or more out | Check the clock of the computer, and **Settings → Data → Time zone**. |

## Where it's kept

The timetable and the school's dates are two files in your data folder, [`timetable.csv`](../data-files.md#timetablecsv)
and [`school_calendar.csv`](../data-files.md#school_calendarcsv), so your other computers have them too.
