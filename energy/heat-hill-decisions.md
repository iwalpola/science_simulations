# Heat Hill – decisions

Choices made where the plan (PLAN.md, "Heat Hill: KS3 Heat Transfer Simulation") left room, or where it met this repo's conventions.

## Where it lives

- **`energy/heat-hill.html`, not a stand-alone `index.html`.** The plan assumed an empty folder. Here every sim is one self-contained HTML file inside a category folder, and heat transfer belongs in `energy/`. It still opens offline by double-clicking.
- **Tests are a node script, `energy/test-heat-hill.js`.** That is how the repo tests things. The script pulls the page's `MODEL:BEGIN … MODEL:END` block out and runs it, so it checks the real source and not a copy.
- **It is left out of the catalogue until there is a scene to look at** (phase 2). After that it goes in `energy/index.html` and the root `SIMS` list.

## The model (phase 1)

- **The state is stepped, not a pure function of t.** The other energy pages are scripted stories, so they can be written as a function of time. Heat Hill reacts to sliders while it runs, so it can't. It uses a fixed 1/60 s step with no randomness, so the same inputs always give the same run, and a test checks that.
- **When temperature drops and rises.** The source's temperature drops by 1/C as soon as a ball leaves, and the receiver's rises by 1/C when the ball lands. Energy in flight is counted in neither object. The test checks that `sent = landed + in flight` at every step, and that the total energy is constant for two finite objects.
- **Travel time** is 1.5 s on a flat hill, falling to 0.5 s at a 100 °C gap. It is set when each ball leaves. One side effect: right after the gap is made bigger, balls released before and after the change can land in the same second. The counter then reads 1–2 balls high for about half a second before it settles. That is real behaviour of the drawing, not a bug, and the test allows for it.
- **Equilibrium.** When the gap is under 0.5 °C, no more balls leave. Once any balls still in flight have landed, both temperatures snap to the weighted mean. For two finite objects that conserves energy exactly. Against a fixed object (room or oven), the finite one snaps to the fixed temperature. That creates up to 0.5 °C × C of energy, at most 15 balls for a bath, and only at the very end of a run.
- **Balls never roll uphill.** If the pupil makes the receiving object the hotter one, any balls still in flight towards it are taken back to where they came from and not counted. The slider value still wins on the side it set.
- **The counter is a whole number**: arrivals over the last 1 s, updated every 0.25 s. At glass and a 40 °C gap (4.8 balls/s) it flickers between 4 and 5. The trend arrow compares it with the reading from 2 s earlier.
- **Units.** 1 ball = 10 J (plan), so a small cup's C = 3 balls/°C is 30 J/°C. A real cup of tea is nearer 1000 J/°C. The numbers are tuned so a run takes 30–60 s, not to match a real cup. The "Limits of this model" box (phase 5) should say so.
- **Ball cap.** With the plan's ranges the most in flight is about 30 balls/s × 1.5 s ≈ 45, well under the 300 cap. Drawing several units as one ball is still in the plan for phase 2, as a safeguard.
- **Foam and vacuum flask** share k = 0.02 as one menu entry, "Foam". The plan's activity 4 calls it a flask.
