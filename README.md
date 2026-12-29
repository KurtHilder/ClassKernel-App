# ClassKernel

Fast, offline-first classroom management for teachers. A small Windows desktop app (Tauri 2, ~10 MB):
**no accounts, no server, no internet** (unless you ask it to check for an update). Everything is saved as plain `.csv` and `.md` files in a folder you choose.

![The Lesson page: tap a seat to record behaviour or attendance](docs/images/lesson.png)

**[Read the full documentation and user guide →](docs/README.md)**

## Install

Download the Windows installer (`.exe`) from the [Releases](../../releases) page and run it. On first launch, pick
a folder for your data — ideally inside OneDrive or Google Drive, so it's backed up and synced.

Once installed, it updates itself when you ask: **Settings → General → Updates → Check for updates**.

Nineteen of the teaching tools (Test Timer, Clock, the graph makers, Inclined Plane, Collisions, Trampoline, AC Generator, Faraday's Law, Circuits, Photoelectric Effect, Collision Theory, the two cells, pH Curves, Periodic Table…) also open in any browser, with nothing
to install, grouped under Classroom, Assessment Tools, Physics and Chemistry: **[ClassKernel tools](https://j4ckr4bbit.github.io/ClassKernel/)**.

## What it does

| Page | |
| --- | --- |
| **Home** | Every class as a card in its own colour, with one-tap **Seating**, **Marks** and **Lesson**, plus your switched-on tools. |
| **Attendance** | One-tap Present / Absent / Late / Excused register, with rates and history. |
| **Seats** | Named seating plans. Seat students by hand, or **Randomise** with hidden keep-apart, keep-together and sit-at-the-front rules — once per lesson, then a PIN to reseat. Prints on one landscape A4 page headed with the class, room, plan and date, for cover teachers. |
| **Lesson** | The seating plan is the interface: tap a seat to log behaviour, attendance, a trip **OUTSIDE** the classroom or a note, from a list, a grid of tiles or rings around the seat; behaviour and attendance taps can be undone from their message. Batch entry, a random student picker, a full-screen or side-panel teaching mode, **Start lesson** (marks the class present; Randomise starts it too) and **End lesson** to save the seat history. |
| **Behaviour** | Filterable behaviour log and Outside log. |
| **Notes** | Quick notes from lessons (tagged; Submit, Draft or Escape), detailed notes in sections (*Work ethic*, *Behaviour*, *Assessment*…), and the IEB's **Form F** teacher comment, printed ready to sign. One student's notes can be read by section. |
| **Marks** | Tests as a single mark or per question (tagged by topic and cognitive level), keyboard-first mark entry with a calculator beside it, a read-only **View** and a class **Markbook** (each named in the top bar, with its Back), informal / examination **weighting**, and spreadsheet **templates** to fill in and import. SA levels or symbols. |
| **Class** | Class details, colour and Markdown notes. |
| **Settings** | **General** (privacy mode, display size, Light / Dark / Match Windows and green or St Benedict's navy-and-gold colours, time zone, the parent-report header, classes and students from a spreadsheet, the data folder and backups), **Behaviour** (your behaviour buttons, each with a three-character code and an icon), **Teaching mode** (including the student pop-up style), **Assessments** (topic bank by grade — grades can share one list — cognitive levels, weighting), **Tools** and **.xlsx Export**. For the class chosen in the top bar: **Students** (with Adam numbers), the **room-layout designer** and **seating rules**. |

Made for a classroom touch panel: large buttons, a **privacy mode** that keeps marks and notes covered on the big
screen, and seats and dialogs that also work from the keyboard and with a screen reader. When Windows is set
to show fewer animations, the seat shuffle and the student picker calm down too. A **dark theme** (or Match Windows) and a
**navy-and-gold** colour scheme (St Benedict's College's colours) are chosen on each computer; printing is always in
the light colours.

**Optional tools**, off until switched on in Settings → Tools (or opened from the **Tools** list on the navigation
rail, which switches one on). An open tool keeps running, just as you left it, while you go back to the classroom or
on to another tool: the **switcher** in the top bar brings back the classroom page you were on or any open tool, and
**Ctrl+Tab** flicks between the last two, like switching apps. In the simulations, **Explanations** in the top bar
shows or hides the notes under the settings.

| Tool | |
| --- | --- |
| **Class & student dashboards** | How the class and each student are doing: behaviour, answers, attendance, marks, topic strengths, seating insights. |
| **Parent reports** | One-page A4 reports per student for parent evenings. |
| **Test Timer** | Full-screen countdown with reading and writing phases; keeps running as a pop-up. |
| **Clock** | Full-screen analog or flip clock, any time zone. |
| **Stopwatch** | LED-style lab stopwatch with laps. |
| **Graph Paper** | Grids and axes at an exact mm size, saved as a 300 dpi PNG. |
| **Plot Data** | Readings in; graph, line of best fit, gradient and R² out. |
| **Kinematic Graphs** | x–t, v–t and a–t graphs from one journey, so they always agree. |
| **Free-Body Diagrams** | Forces on up to three objects, for a question or its memo. |
| **Energy Profiles** | Exothermic or endothermic, with E<sub>a</sub>, ΔH and a catalysed path. |
| **Question Variants** | One question, several versions with new numbers, and the memo. |
| **Inclined Plane** | An inclined-plane question run: the block stays put or slides as Fnet = ma says, with its free-body diagrams to scale, a v–t graph and the memo; a hanging mass over a pulley, tilt until it slips, cut the string. |
| **Collisions** | Two trolleys collide (stick, bounce, or a spring pushes them apart): momentum and Eₖ before and after, v–t, p–t and F–t graphs with the impulse shaded, and the memo; compare at double the contact time. |
| **Trampoline** | A child bouncing on a trampoline lets go of a teddy, above the head or at the chest: free fall, the teddy's bounce, x–t, v–t and a–t graphs of both, and the memo; step it a millisecond at a time. |
| **Energy on a Track** | A cart on a track you shape: conserved energy, and friction's work. |
| **AC Generator** | An AC (slip rings) or DC (commutator) generator turned steadily or by hand on a crank, with Φ, ΔΦ/Δt and the emf drawn against time or the angle of rotation as it turns; compare at half speed. |
| **DC Motor** | Forces on a coil, and the split ring that keeps it turning. |
| **Faraday's Law** | A magnet pushed into and pulled out of a coil with a centre-zero galvanometer and Lenz's induced poles; a magnet dropped through 200-, 400- and 800-turn coils with the emf–time trace, three trials per coil and the peak emf against N; two coils on an iron ring with a switch or AC. |
| **Circuits** | Exam-style circuits (IEC symbols) built on a grid and run: the meters read, the lamps glow with their power, the current moves, and with time slowed down or sped up the resistors warm from blue to red; ohmic or non-ohmic, with LEDs; saved as a 300 dpi PNG for a paper. |
| **Photoelectric Effect** | Light on a metal in a photocell: photons in, photoelectrons out (or none below f₀), the Eₖ(max)–f graph and the memo with the data sheet's constants; hydrogen's energy levels and line spectrum, and the discharge tubes' fingerprints. |
| **Fields** | Coulomb's law and Newton's law of gravitation: forces and fields added as vectors, and g on the planets. |
| **Refraction and TIR** | Snell's law, the critical angle and TIR; the semicircular block practical; a fibre and a prism. |
| **Wave Machine** | Waves on a rope: v = fλ, superposition of pulses, reflection, and standing waves. |
| **Collision Theory** | Collision theory in a beaker: acid particles hit a metal, effective only with Eₖ ≥ Eₐ and the right orientation; temperature, concentration, surface area and a catalyst, with the Maxwell–Boltzmann curve and the gas formed against time. |
| **Chemical Equilibrium** | Le Chatelier's principle, K<sub>c</sub>, and the concentration–time and rate–time graphs. |
| **Periodic Table** | The periodic table, colour-coded and tap-for-details (shell and Aufbau diagrams, configurations, ionisation energies…), common substances with their structures, bond enthalpies and polarity, the polyatomic ions with Lewis diagrams, a quiz, the data sheet's tables and an equation balancer. |
| **pH Curves** | A burette, a flask, the usual acids, bases and indicators, and the pH curve as the titrant runs in. |
| **Galvanic Cells** | An animated galvanic cell: electrons, ions, the salt bridge and a voltmeter that follows the Nernst equation, with the memo under it. |
| **Electrolytic Cells** | A DC supply drives the cell: what forms at each electrode and why (by E°, with the concentrated-chloride exception), the ions, bubbles, plating and sludge, and Faraday's law for the current and time. |
| **Particle Model** | G08–G09: the three states, heating and cooling curves, diffusion and gas pressure, as particles. |
| **Limiting Reactants** | G11: which reactant runs out first, as particles, moles or grams. |
| **Gas Laws** | G11: Boyle's law, Charles' law and the pressure law, as a virtual practical. |
| **Molecular Shape** | G11: VSEPR shapes, bond angles and polar molecules, as a model you can turn. |
| **Noise Meter** | Shows the room's noise against a limit and warns the class when it's too loud. |
| **Tilt Meter** | The phone on a ramp: the angle at which a block slips, and μ<sub>s</sub> = tan θ. |
| **Motion Sensor** | The phone's acceleration against time: lifts, free fall and trolleys. |
| **Magnetic Compass** | The phone's compass under a wire: a current swings the needle. |
| **Pitch Meter** | Pitch in hertz; a swung buzzer's highest and lowest pitch give its speed. |

## Your data

One folder of plain files that open in Excel or Notepad — one sub-folder per class. Saves are atomic, a backup of
the whole folder is taken on this computer at every launch (today's all kept, plus the last of each of the 14 days
before; on this computer, so Drive isn't re-uploading it each time), and times are stored in UTC. Changes are saved on this computer at once and sent to the (synced) folder together, every
2 minutes and at natural pauses (End lesson, Done, switching class, closing the app), so Google Drive isn't uploading
after every tap. If Google Drive or OneDrive hasn't started when the app does, it waits, then carries on from its own
copy on this computer and joins the changes back when the folder returns. See
[Your data and backups](docs/user-guide/11-your-data.md) and the [data file reference](docs/data-files.md).

## Development

```bash
npm install
npm run dev            # UI in a browser with an in-memory demo class
npm test               # unit tests
npm run test:e2e       # browser tests (first time: npx playwright install chromium)
npm run docs:screenshots  # retake the user guide's pictures
npm run tauri dev      # desktop app (needs Rust)
npm run tauri build    # Windows installer
npm run build:tools    # the tools website, into dist-tools/
```

React + TypeScript + Vite and Zustand on a minimal Rust (Tauri 2) backend. The screens live in `src/components/`,
with Settings and Marks each in a folder of their own (one file per tab or screen). CI runs the tests and builds the
installer on every push; tagging `v*` publishes a release. See [Development](docs/development.md), and
[`src/plugins/README.md`](src/plugins/README.md) to add a tool.
