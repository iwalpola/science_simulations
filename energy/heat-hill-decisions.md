# Heat Hill – decisions

Choices made where the plan (PLAN.md, "Heat Hill: KS3 Heat Transfer Simulation") left room, or where it met this repo's conventions.

## Where it lives

- **`energy/heat-hill.html`, not a stand-alone `index.html`.** The plan assumed an empty folder. Here every sim is one self-contained HTML file inside a category folder, and heat transfer belongs in `energy/`. It still opens offline by double-clicking.
- **Tests are a node script, `energy/test-heat-hill.js`.** That is how the repo tests things. The script pulls the page's `MODEL:BEGIN … MODEL:END` block out and runs it, so it checks the real source and not a copy.
- **It is in the catalogue**: a card in `energy/index.html` and an entry in the root `SIMS` list (the test checks both).

## The model (phase 1)

- **The state is stepped, not a pure function of t.** The other energy pages are scripted stories, so they can be written as a function of time. Heat Hill reacts to sliders while it runs, so it can't. It uses a fixed 1/60 s step with no randomness, so the same inputs always give the same run, and a test checks that.
- **When temperature drops and rises.** The source's temperature drops by 1/C as soon as a ball leaves, and the receiver's rises by 1/C when the ball lands. Energy in flight is counted in neither object. The test checks that `sent = landed + in flight` at every step, and that the total energy is constant for two finite objects.
- **Travel time** is 1.5 s on a flat hill, falling to 0.5 s at a 100 °C gap. It is set when each ball leaves. One side effect: right after the gap is made bigger, balls released before and after the change can land in the same second. The counter then reads 1–2 balls high for about half a second before it settles. That is real behaviour of the drawing, not a bug, and the test allows for it.
- **Equilibrium.** When the gap is under 0.5 °C, no more balls leave. Once any balls still in flight have landed, both temperatures snap to the weighted mean. For two finite objects that conserves energy exactly. Against a fixed object (room or oven), the finite one snaps to the fixed temperature. That creates up to 0.5 °C × C of energy, at most 15 balls for a bath, and only at the very end of a run.
- **Balls never roll uphill.** If the pupil makes the receiving object the hotter one, any balls still in flight towards it are taken back to where they came from and not counted. The slider value still wins on the side it set.
- **The counter is a whole number**: arrivals over the last 1 s, updated every 0.25 s. At glass and a 40 °C gap (4.8 balls/s) it flickers between 4 and 5. The trend arrow compares it with the reading from 2 s earlier.
- **Units.** 1 ball = 10 J (plan), so a small cup's C = 3 balls/°C is 30 J/°C. A real cup of tea is nearer 1000 J/°C. The numbers are tuned so a run takes 30–60 s, not to match a real cup. The "Limits of this model" box says so.
- **Ball cap.** With the plan's ranges the most in flight is about 30 balls/s × 1.5 s ≈ 45, well under the 300 cap. Above 300 balls (60 in reduce motion), one drawn ball stands for several, and the scene says so.
- **Foam and vacuum flask** share k = 0.02 as one menu entry, "Foam". The plan's activity 4 calls it a flask.

## The page (phases 2–5)

- **Controls say Left and Right, not Hot and Cold.** The plan names the sliders "Hot object temperature" and "Cold object temperature". But the pupil can make the right object the hotter one, and then a slider called "Cold" would be setting the hot object. So the controls are named by position. The scene's HOT and COLD labels follow the temperatures.
- **Steady slope holds both objects.** In Steady mode both columns are "Kept steady" (C = Infinity), and the object menus are greyed out. Only the temperatures and the material matter there.
- **Settings carry between modes.** The left/right temperatures, objects and material are kept when you switch mode. Reset rebuilds the run from those settings and clears the graphs. It does not go back to 80 °C / 20 °C. Moving the sliders does that.
- **Race** puts two set-ups side by side, A and B. B starts as foam and A as the chosen material, so the flask challenge is one click. A "Controls change: Race A / Race B" switch picks which one the control bar edits, and that lane gets a red frame. Each lane has its own counter, and the graphs show the selected lane.
- **Gate opening** is 2r × (1.25 + 8k). For foam that is just over one ball wide (1.36 ball diameters), and for metal 3.65 ball diameters. Balls always fit through, because foam slows the transfer but never stops it.
- **The second graph is a toggle:** "Rate against time" or "Rate against difference" (the stretch scatter). This keeps the side panel readable at 1366×768.
- **Graphs show the last 120 s.** The axis starts at 0–60 s and grows to 120 s, then scrolls. The log behind them holds 20 minutes.
- **CSV** has one row per whole second for the whole run (up to 20 minutes), not just the 120 s on the graph. It uses commas and CRLF line ends, with a UTF-8 byte order mark so Excel shows the ° sign. In Race mode there is an extra "Set-up" column.
- **Predict first.** A slider only asks once you let go, not while you drag. The "It went" answer compares the rate the counter is heading for (k × gap) just before and just after the change. It does not use the measured counter, because in Cooling mode that drifts down on its own and would mark a correct "stays the same" (for example, changing the cup to a bath) as wrong. The feedback then explains why, and appears 2 s later so the counter has visibly moved. A "Cancel the change" button (or Esc) puts things back.
- **Reduce motion** draws at most 60 balls (one drawn ball standing for several when needed), makes them slide 1.5× slower, and stops the landing ripples. It is on by default if the device asks for reduced motion.
- **Options** (labels, predict first, watts, reduce motion) are in an Options pop-up rather than on the bar, so the bar fits in two rows at 1366 px. They are remembered in localStorage, wrapped in try/catch.
- **Space** plays and pauses when focus is not on a control.
- **The page is a light theme** (the repo's paper colours), which reads better on a whiteboard than dark.
- **Energy packets, not balls.** The plan's balls were replaced, at the teacher's request, by the energy block from the energy resources story: an orange (`#e5531a`) rounded square with a white T for the thermal store, a rim at `shade(colour, 0.5)` and a gloss down the top half. A square does not roll, so each packet slides flat down the slope, turned to its angle, with the T kept upright. Every on-screen "ball" now says "packet" (counter, total, graphs, CSV header, limits box). The words "ball" in the notes above are from before the change; the model's identifiers (`J_PER_BALL`, `ballPos`, `maxBalls`) kept their names. The hot column is Okabe–Ito orange (`#E69F00`) with white stripes, and the cold column Okabe–Ito blue (`#0072B2`). At equilibrium both columns turn purple and say SAME.
- **Not checked in a browser here.** The repo's rule is that the teacher checks the look, so no screenshots were taken. The UI code was smoke-run under jsdom (every mode, the sliders, predict and cancel, race lanes, the CSV button, the options, reset) and threw nothing.
