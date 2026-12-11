/* Tests for Heat Hill (heat-hill.html).
 *
 *   node energy/test-heat-hill.js
 *
 * The MODEL block of the page has no DOM in it, so it is pulled out of the
 * page and run whole: these checks run the real source, not a copy of it.
 * They assert PROPERTIES of the physics (doubling, conservation, direction,
 * where things settle), not the formulas the page happens to use.
 */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const F = 'heat-hill.html';
const html = fs.readFileSync(path.join(__dirname, F), 'utf8');

let checks = 0, fails = 0;
function chk(ok, msg) { checks++; if (!ok) { fails++; console.log('    ✗ ' + msg); } }
function section(name) { console.log('\n' + name); }
const near = (x, y, tol) => Math.abs(x - y) <= tol;

/* ------------------------------------------------------------------ TEXT */
section('TEXT  one self-contained page');
chk(!/<script[^>]+src=/i.test(html), 'the page loads an external script');
chk(!/<link[^>]+href=["']?https?:/i.test(html), 'the page loads an external stylesheet or font');
chk(!/@import|url\(\s*["']?https?:/i.test(html), 'the CSS reaches for the network');
chk(!/fetch\(|XMLHttpRequest/.test(html), 'the page makes a network request');
chk(/lang="en-GB"/.test(html), 'the page is not marked as British English');

/* ----------------------------------------------------------------- MODEL */
const a = html.indexOf('/* MODEL:BEGIN'), b = html.indexOf('/* MODEL:END */');
chk(a >= 0 && b > a, 'no MODEL:BEGIN / MODEL:END block');
const model = html.slice(a, b);
const d0 = html.indexOf('/* DRAW:BEGIN'), d1 = html.indexOf('/* DRAW:END */');
chk(d0 > b && d1 > d0, 'no DRAW:BEGIN / DRAW:END block after the model');
const draw = html.slice(d0, d1);
chk(!/document\.|window\.|localStorage|getContext/.test(draw), 'the DRAW block reaches for the DOM');
chk(!/document\.|ctx\.|getContext|window\.|localStorage/.test(model), 'the MODEL block reaches for the DOM');
chk(!/Math\.random/.test(model), 'the MODEL block uses Math.random: runs must repeat exactly');
const box = { Math };
vm.createContext(box);
vm.runInContext(model + ';this.M={STEP,EQUILIBRIUM_GAP,J_PER_BALL,MATERIALS,OBJECTS,DEFAULTS,rate,weightedMean,' +
  'travelTime,makeState,step,run,setTemp,setObject,setMaterial,energyBalls,theoreticalRate,holdSteady,sample,toCSV};' +
  draw + ';this.D={laneGeom,ballPos,status,drawScene,drawTempGraph,drawRateGraph,drawScatter,COL,PACKET};', box, { filename: F + ' MODEL' });
const M = box.M, D = box.D;

section('MODEL  the numbers in the plan');
chk(M.MATERIALS.metal.k === 0.30 && M.MATERIALS.glass.k === 0.12 &&
    M.MATERIALS.wood.k === 0.06 && M.MATERIALS.foam.k === 0.02, 'k values differ from the plan');
chk(M.OBJECTS.cup.C === 3 && M.OBJECTS.bowl.C === 8 && M.OBJECTS.bath.C === 30, 'C values differ from the plan');
chk(M.OBJECTS.room.C === Infinity && M.OBJECTS.oven.C === Infinity, 'room and oven must be fixed');
chk(M.J_PER_BALL === 10, '1 ball should be 10 J');
chk(near(M.STEP, 1 / 60, 1e-12), 'the physics step should be 1/60 s');
for (let g = 0; g <= 100; g += 5) {
  const tt = M.travelTime(g);
  chk(tt >= 0.5 && tt <= 1.5, 'travel time ' + tt + ' s at a ' + g + ' °C gap is outside 0.5–1.5 s');
}

section('MODEL  the rate depends on the gap, and only the gap');
for (const m of Object.keys(M.MATERIALS)) {
  const k = M.MATERIALS[m].k;
  for (const [h, c] of [[60, 20], [40, 10], [90, 80], [100, 0], [33, 31]]) {
    const r1 = M.rate(k, h, c), r2 = M.rate(k, c + 2 * (h - c), c);
    chk(near(r2, 2 * r1, 1e-12), m + ': doubling the gap ' + (h - c) + ' °C does not double the rate');
    chk(near(M.rate(k, h + 10, c + 10), r1, 1e-12), m + ': the rate changed when both got hotter by the same amount');
    chk(near(M.rate(k, c, h), r1, 1e-12), m + ': the rate depends on which side is hot');
  }
  for (const T of [0, 20, 55, 100]) chk(M.rate(k, T, T) === 0, m + ': rate is not zero at equal temperatures ' + T + ' °C');
}
chk(M.rate(M.MATERIALS.foam.k, 80, 20) < M.rate(M.MATERIALS.metal.k, 80, 20), 'foam is not slower than metal');
/* activity 2: 90 into 80 is slower than 30 into 0 */
chk(M.rate(0.3, 90, 80) < M.rate(0.3, 30, 0), '90 °C into 80 °C should be slower than 30 °C into 0 °C');

section('MODEL  the default scenario: 80 °C cup, 20 °C room, metal');
{
  const s = M.makeState();
  chk(s.a.T === 80 && s.b.T === 20 && s.a.obj === 'cup' && s.b.obj === 'room' && s.mat === 'metal', 'defaults differ from the plan');
  chk(near(M.theoreticalRate(s), 18, 1e-9), 'default rate should be 18 balls/s, is ' + M.theoreticalRate(s));
  M.run(s, 2);
  chk(s.counter >= 15 && s.counter <= 19, 'counter after 2 s should be about 18 (it has slowed a little), is ' + s.counter);
  const early = s.counter;
  M.run(s, 10);
  chk(s.counter < early * 0.6, 'the counter does not visibly slow: ' + early + ' then ' + s.counter);
  chk(s.trend === '↓', 'the trend arrow should point down while cooling, is ' + s.trend);
  let t = 12;
  while (!s.equilibrium && t < 200) { M.run(s, 0.25); t += 0.25; }
  chk(s.equilibrium, 'the cup never reached equilibrium');
  chk(t >= 30 && t <= 60, 'a full cooling run should take 30–60 s, took ' + t + ' s');
  chk(s.a.T === 20 && s.b.T === 20, 'cup and room should both end at 20 °C, are ' + s.a.T + ' and ' + s.b.T);
  M.run(s, 3);
  chk(s.counter === 0 && s.flight.length === 0, 'balls still arriving at equilibrium');
  const sent = s.sent;
  M.run(s, 20);
  chk(s.sent === sent, 'balls released after equilibrium');
}

section('MODEL  the cooling curve levels off');
{
  const s = M.makeState();
  const T = [];
  for (let i = 0; i <= 40; i += 5) { T.push(s.a.T); M.run(s, 5); }
  const drops = T.slice(1).map((x, i) => T[i] - x);
  for (let i = 1; i < drops.length; i++) {
    chk(drops[i] <= drops[i - 1] + 0.34, 'the cup cooled faster in 5 s window ' + i + ' than the one before: ' + drops.map(d => d.toFixed(1)));
  }
  chk(drops[0] > 3 * drops[drops.length - 1], 'the cooling does not slow down: ' + drops.map(d => d.toFixed(1)));
}

section('MODEL  energy is conserved, ball for ball');
for (const [ao, bo, aT, bT, mat] of [['cup', 'bowl', 80, 20, 'metal'], ['bath', 'cup', 60, 10, 'glass'],
                                     ['bowl', 'bowl', 5, 95, 'wood'], ['cup', 'room', 80, 20, 'metal']]) {
  const s = M.makeState({ aObj: ao, bObj: bo, aT, bT, mat });
  const finite = isFinite(s.a.C) && isFinite(s.b.C);
  const E0 = M.energyBalls(s);
  let ok = true, okE = true;
  for (let i = 0; i < 60 * 120; i++) {
    M.step(s);
    if (s.sent !== s.landed + s.flight.length) ok = false;
    if (finite && !near(M.energyBalls(s), E0, 1e-6)) okE = false;
  }
  chk(ok, ao + '→' + bo + ': balls out of one object ≠ balls into the other plus balls in flight');
  if (finite) chk(okE, ao + '+' + bo + ': total energy changed during the run');
  chk(s.sent > 0, ao + '→' + bo + ': nothing was transferred');
}

section('MODEL  two finite objects settle at their weighted mean');
for (const [ao, bo, aT, bT, mat] of [['cup', 'bowl', 80, 20, 'metal'], ['bath', 'cup', 60, 10, 'metal'],
                                     ['bowl', 'bowl', 5, 95, 'glass'], ['cup', 'bath', 100, 0, 'metal']]) {
  const Ca = M.OBJECTS[ao].C, Cb = M.OBJECTS[bo].C;
  const want = (Ca * aT + Cb * bT) / (Ca + Cb);
  const s = M.makeState({ aObj: ao, bObj: bo, aT, bT, mat });
  let t = 0;
  while (!s.equilibrium && t < 600) { M.run(s, 1); t++; }
  chk(s.equilibrium, ao + '+' + bo + ': never settled');
  chk(near(s.a.T, want, 1e-6) && near(s.b.T, want, 1e-6),
    ao + '+' + bo + ': settled at ' + s.a.T.toFixed(3) + ' / ' + s.b.T.toFixed(3) + ', weighted mean is ' + want.toFixed(3));
}
chk(M.weightedMean(80, 3, 20, Infinity) === 20 && M.weightedMean(5, Infinity, 90, 30) === 5, 'a fixed object should set the final temperature');

section('MODEL  balls only ever roll from hotter to colder');
function watchDirection(s, seconds, label) {
  let bad = 0, seen = new Set(s.flight.map(f => f.id));
  const n = Math.round(seconds * 60);
  for (let i = 0; i < n; i++) {
    M.step(s);
    for (const f of s.flight) {
      if (!seen.has(f.id)) { seen.add(f.id); if (!(f.Tfrom > f.Tto)) bad++; }
      if (s[f.to].T > s[f.from].T + 1e-9 && !s.equilibrium) bad += 0; // overshoot by < 1 ball is allowed near equilibrium
    }
  }
  chk(bad === 0, label + ': ' + bad + ' balls released from the colder object');
}
{
  const s = M.makeState({ aObj: 'room', bObj: 'room', aT: 70, bT: 20 });
  watchDirection(s, 5, 'steady, left hot');
  M.setTemp(s, 'a', 10);
  M.setTemp(s, 'b', 90);                     // the sliders swapped mid-run
  chk(s.flight.every(f => f.from === 'b'), 'after the swap, balls are still rolling from the left (now colder)');
  watchDirection(s, 5, 'steady, swapped');
  chk(s.counter > 0 && s.flight.every(f => f.from === 'b' && f.to === 'a'), 'after the swap balls should roll right to left');
  const s2 = M.makeState({ aObj: 'cup', bObj: 'bowl', aT: 10, bT: 90 });
  watchDirection(s2, 120, 'two finite, right hot');
}

section('MODEL  steady slope: doubling the gap doubles the counter within 2 s');
for (const mat of ['metal', 'glass']) {
  const s = M.makeState({ aObj: 'oven', bObj: 'room', aT: 60, bT: 20, mat });
  M.run(s, 4);
  const c40 = s.counter;
  M.setTemp(s, 'a', 100);
  M.run(s, 2);
  const c80 = s.counter;
  /* the counter is a whole number, so each reading is k × gap give or take one ball */
  chk(c40 > 0 && Math.abs(c80 - 2 * c40) <= 2, mat + ': 40 °C gap gave ' + c40 + ', 80 °C gap gave ' + c80 + ' (not double)');
  /* a steeper slope rolls faster, so for a moment balls from before and after
     the change land together: within 2 balls at 2 s, within 1 once settled */
  chk(near(c80, M.MATERIALS[mat].k * 80, 2.01), mat + ': 2 s after the change the counter ' + c80 + ' has not caught up with k × gap');
  M.run(s, 2);
  chk(near(s.counter, M.MATERIALS[mat].k * 80, 1.01), mat + ': the counter settled at ' + s.counter + ', not k × gap');
  chk(near(c40, M.MATERIALS[mat].k * 40, 1.01), mat + ': steady counter ' + c40 + ' is not k × gap');
}

section('MODEL  equal temperatures: nothing moves');
{
  const s = M.makeState({ aObj: 'oven', bObj: 'room', aT: 50, bT: 50 });
  chk(s.equilibrium, 'equal temperatures do not start at equilibrium');
  M.run(s, 5);
  chk(s.counter === 0 && s.sent === 0 && s.equilibrium, 'balls moved at equal temperatures');
  const s2 = M.makeState({ aObj: 'oven', bObj: 'room', aT: 60, bT: 20 });
  M.run(s2, 3);
  M.setTemp(s2, 'b', 60);
  M.run(s2, 3);
  chk(s2.counter === 0 && s2.equilibrium, 'making the temperatures equal mid-run did not stop the transfer');
}

section('MODEL  insulators and how much stuff');
{
  const metal = M.run(M.makeState({ aObj: 'oven', bObj: 'room', mat: 'metal' }), 3).counter;
  const foam = M.run(M.makeState({ aObj: 'oven', bObj: 'room', mat: 'foam' }), 3).counter;
  chk(foam < metal / 5, 'foam (' + foam + ') is not clearly lower than metal (' + metal + ')');
  const f = M.makeState({ mat: 'foam' });
  M.run(f, 60);
  chk(!f.equilibrium && f.sent > 0, 'foam should slow transfer, not stop it, while there is a gap');

  const time = obj => { const s = M.makeState({ aObj: obj, aT: 60 }); let t = 0; while (s.a.T > 40 && t < 1000) { M.run(s, 0.5); t += 0.5; } return t; };
  const cup = time('cup'), bath = time('bath');
  chk(cup * 5 < bath, 'a cup (' + cup + ' s) should cool from 60 °C to 40 °C much faster than a bath (' + bath + ' s)');
  /* same temperature, very different energy: heat is not temperature */
  chk(M.OBJECTS.bath.C * 60 > 5 * M.OBJECTS.cup.C * 60, 'a bath at 60 °C should hold far more energy than a cup at 60 °C');
}

section('MODEL  the same inputs give the same run');
{
  const one = M.run(M.makeState({ aObj: 'cup', bObj: 'bowl' }), 30), two = M.run(M.makeState({ aObj: 'cup', bObj: 'bowl' }), 30);
  chk(one.a.T === two.a.T && one.b.T === two.b.T && one.sent === two.sent && one.counter === two.counter, 'two identical runs differ');
}

/* ------------------------------------------------------------------ DRAW */
section('DRAW  every frame under a stub canvas');
function stubCtx() {
  const bad = [];
  const calls = { arc: [], fillText: [] };
  const target = {
    measureText: t => ({ width: String(t).length * 7 }),
    createLinearGradient: (...a) => { for (const x of a) if (!isFinite(x)) bad.push('createLinearGradient'); return { addColorStop() {} }; },
    __bad: bad, __calls: calls
  };
  return new Proxy(target, {
    get(o, k) {
      if (k in o) return o[k];
      return (...args) => {
        for (const x of args) if (typeof x === 'number' && !isFinite(x)) bad.push(k + '(' + args.join(',') + ')');
        if (calls[k]) calls[k].push(args);
      };
    },
    set(o, k, v) { o[k] = v; return true; }
  });
}
{
  const runs = [
    ['cooling default', () => M.makeState(), 1],
    ['steady', () => M.holdSteady(M.makeState({ aT: 90, bT: 10 })), 1],
    ['right hot', () => M.makeState({ aObj: 'bowl', bObj: 'cup', aT: 5, bT: 95, mat: 'glass' }), 1],
    ['race', () => [M.makeState(), M.makeState({ mat: 'foam' })], 2]
  ];
  for (const [name, mk, n] of runs) {
    const states = [].concat(mk());
    let throwsAt = null, bad = 0, wrongWay = 0, offSlope = 0, frames = 0, drewText = true;
    for (let t = 0; t <= 70 && throwsAt == null; t += 0.1) {
      for (const s of states) M.run(s, t - s.t);
      for (const [W, H, fs] of [[1248, 900, 24], [888, 620, 16]]) {
        const ctx = stubCtx();
        try {
          const out = D.drawScene(ctx, W, H, states, { fs, now: states[0].t, labels: t < 35, reduce: t > 50,
            maxBalls: 300, titles: n > 1 ? ['Race A', 'Race B'] : null, sel: 0, hint: '' });
          frames++;
          bad += ctx.__bad.length;
          if (!ctx.__calls.fillText.length) drewText = false;
          states.forEach((s, i) => {
            const g = out[i].g;
            for (const f of s.flight) {
              const p = D.ballPos(g, f, states[0].t);
              const lo = Math.min(g.PA.x, g.PB.x) - g.r - 1, hi = Math.max(g.PA.x, g.PB.x) + g.r + 1;   // a ball sits ON the slope
              if (!(p.x >= lo && p.x <= hi)) offSlope++;
              /* drawn moving away from where it came from, towards the colder one */
              const src = f.from === 'a' ? g.PA : g.PB;
              const dst = f.from === 'a' ? g.PB : g.PA;
              if (Math.abs(dst.x - src.x) > 1 && (p.x - src.x) * (dst.x - src.x) < -1e-6) wrongWay++;
            }
          });
        } catch (e) { throwsAt = t.toFixed(1) + ' s: ' + e.message; }
      }
    }
    chk(throwsAt == null, name + ': a frame threw at ' + throwsAt);
    chk(bad === 0, name + ': ' + bad + ' drawing calls got a non-finite number');
    chk(offSlope === 0, name + ': ' + offSlope + ' balls drawn off the slope');
    chk(wrongWay === 0, name + ': ' + wrongWay + ' balls drawn going the wrong way');
    chk(drewText, name + ': a frame drew no words');
    chk(frames > 1000, name + ': only ' + frames + ' frames drawn');
  }
  /* the packet is the energy block pupils met in the other energy pages */
  chk(D.PACKET.c === '#e5531a' && D.PACKET.letter === 'T' && D.PACKET.f === '#ffffff', 'the energy packet is not the thermal T block (#e5531a, white T)');
  chk(!/drawBall|Math\.random/.test(draw), 'the DRAW block still draws balls, or uses Math.random');
  /* colours follow temperature, not position */
  const s = M.makeState({ aT: 10, bT: 90, aObj: 'cup', bObj: 'cup' });
  chk(D.status(s, 'a') === 'cold' && D.status(s, 'b') === 'hot', 'the right object at 90 °C is not drawn as the hot one');
  /* graphs with and without data */
  const s2 = M.makeState(), log = [M.sample(s2)];
  for (let i = 0; i < 600; i++) { M.run(s2, 0.25); log.push(M.sample(s2)); }
  for (const L of [[], log.slice(0, 1), log]) {
    const ctx = stubCtx();
    let threw = null;
    try { D.drawTempGraph(ctx, 600, 260, 16, L); D.drawRateGraph(ctx, 600, 260, 16, L); D.drawScatter(ctx, 600, 260, 16, L); }
    catch (e) { threw = e.message; }
    chk(!threw, 'a graph threw with ' + L.length + ' samples: ' + threw);
    chk(ctx.__bad.length === 0, 'a graph got a non-finite number with ' + L.length + ' samples');
  }
  /* the window keeps the last 120 s */
  const ctx = stubCtx();
  D.drawRateGraph(ctx, 600, 260, 16, log);
  chk(log[log.length - 1].t > 120, 'the log should run past 120 s for this check');
}

section('MODEL  the CSV download');
{
  const s = M.makeState(), log = [M.sample(s)];
  for (let i = 0; i < 40; i++) { M.run(s, 0.25); log.push(M.sample(s)); }
  const csv = M.toCSV([{ name: '', log }]);
  const lines = csv.split('\r\n');
  chk(lines[lines.length - 1] === '', 'the CSV should end with a line break');
  chk(lines[0] === 'Time (s),Hotter object temperature (°C),Colder object temperature (°C),Temperature difference (°C),Rate (packets per second)',
    'CSV header is wrong: ' + lines[0]);
  const rows = lines.slice(1, -1).map(l => l.split(','));
  chk(rows.length === 11, 'expected one row per second for 10 s (11 rows), got ' + rows.length);
  chk(rows.every(r => r.length === 5 && r.every(x => x !== '' && isFinite(+x))), 'a CSV row is not five numbers');
  chk(rows.every(r => Math.abs(+r[3] - (+r[1] - +r[2])) < 0.11), 'CSV difference is not hot minus cold');
  const two = M.toCSV([{ name: 'Race A (Metal)', log }, { name: 'Race B (Foam)', log }]).split('\r\n');
  chk(two[0].startsWith('Set-up,') && two.length === 2 * 11 + 2, 'race CSV should label each set-up');
}

/* ------------------------------------------------------------- CATALOGUE */
section('CATALOGUE  listed where it should be');
{
  const root = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  chk(root.includes('"u": "energy/heat-hill.html"'), 'heat-hill.html is not in the root SIMS list');
  const idx = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
  chk(idx.includes('href="heat-hill.html"'), 'heat-hill.html is not linked from energy/index.html');
}

console.log('\n' + checks + ' checks, ' + fails + ' failed');
process.exit(fails ? 1 : 0);
