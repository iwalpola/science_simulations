/* test-ionic-metallic.js — run with:  node test-ionic-metallic.js

   ionic-vs-metallic.html pushes the top half of two crystals one ion along
   and lets the charges decide what happens. Nothing in the model is told to
   break or to hold, so this suite checks that the outcome the captions teach
   is the outcome the physics actually produces:

     - the salt starts with every ion facing an opposite charge, ends up with
       like charges facing each other, and the layers spring apart;
     - the metal slides one ion along and stays in one piece, with electrons
       between the sliding layers the whole time;
     - both crystals get the same push, and the two outcomes are robust to
       the random seed rather than a lucky run;
     - the run is deterministic, and the stepper the page uses gives exactly
       the run the test makes in one go;
     - the verdicts are read off the run, so neither can appear for a run
       that did not do it;
     - every chapter draws, every button can be pressed, nothing non-finite
       reaches the canvas, and no text leaves the stage;
     - the catalogue lists it and its search entry resolves. */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

let fails = 0, checks = 0;
function chk(ok, msg){ checks++; if(!ok){ fails++; console.log('  FAIL ' + msg); } }
function section(s){ console.log('\n' + s); }

const FILE = 'ionic-vs-metallic.html';
const html = fs.readFileSync(path.join(__dirname, FILE), 'utf8');
const js = html.slice(html.indexOf('<script>') + 8, html.lastIndexOf('</script>'));

/* ------------------------------------------------------------------ model */
section('The model block');
const a = js.indexOf('/* MODEL:BEGIN */'), b = js.indexOf('/* MODEL:END */');
chk(a >= 0 && b > a, 'no MODEL:BEGIN / MODEL:END block');
const model = js.slice(a, b);
chk(!/document\.|ctx\.|getContext|window\.|requestAnimationFrame/.test(model), 'the MODEL block reaches for the DOM or the canvas');
chk(!/Math\.random/.test(model), 'the MODEL block uses Math.random: runs must be seeded');
/* run in this realm rather than a vm sandbox: the runs are long, and a
   sandbox's global lookups make them several times slower */
const M = new Function(model + '\n;return {KINDS,PUSH,buildCrystal,makeRun,runAll,measure,verdict,neighbours,SPLIT};')();
console.log('  MODEL block runs under node');

/* charges and sizes */
section('Charges, sizes and colours');
const ionic0 = M.buildCrystal('ionic'), metal0 = M.buildCrystal('metal');
const sumQ = S => { let q = 0; for(let i=0;i<S.n;i++) q += S.q[i]; return q; };
chk(Math.abs(sumQ(ionic0)) < 1e-9, 'the salt is not neutral: total charge ' + sumQ(ionic0));
chk(Math.abs(sumQ(metal0)) < 1e-9, 'the metal is not neutral: total charge ' + sumQ(metal0));
/* each half of the salt neutral too, or the halves would attract or repel as wholes */
['upper','held'].forEach(k=>{
  let q = 0; for(let i=0;i<ionic0.n;i++) if(ionic0[k][i]) q += ionic0.q[i];
  chk(Math.abs(q) < 1e-9, 'the ' + k + ' half of the salt carries a net charge of ' + q);
});
let nIon = 0, nE = 0; for(let i=0;i<metal0.n;i++) metal0.el[i] ? nE++ : nIon++;
chk(nE === nIon, 'copper should give one electron per ion: ' + nIon + ' ions, ' + nE + ' electrons');
const ions = M.KINDS.ionic.ions;
const Na = ions.find(i=>i.el==='Na'), Cl = ions.find(i=>i.el==='Cl');
chk(Na.q > 0 && Cl.q < 0, 'sodium should be the positive ion and chloride the negative one');
chk(Cl.s > Na.s, 'the anion Cl- should be bigger than the cation Na+');
chk(Math.abs(Cl.s / Na.s - 181/102) < 0.1, 'Cl-/Na+ size ratio ' + (Cl.s/Na.s).toFixed(2) + ' should be the ionic radii 181/102');
/* a slice of rock salt: four oppositely charged neighbours each */
chk(M.neighbours(ionic0) === 4, 'an ion inside a rock-salt slice should have 4 opposite neighbours, got ' + M.neighbours(ionic0));
/* the palette everyone else uses */
[['Na','#d9cbb0'],['Cl','#4fbf72'],['Cu','#c8763c'],['Zn','#9fb0c2'],['e','#ffe070']].forEach(([k,c])=>{
  chk(new RegExp('\\b' + k + ":'" + c + "'").test(js), k + ' should be ' + c + ' as in the rest of the repo');
});
chk(/Zn: \{sym:'Zn'[^}]*col:0x9fb0c2/.test(fs.readFileSync(path.join(__dirname, '..', '3dreactionscenes', 'metal-displacement.html'), 'utf8')), 'zinc has changed colour in the displacement scene');
chk(/0xd9cbb0/.test(fs.readFileSync(path.join(__dirname, 'alkali-strength-3d-story.html'), 'utf8')), 'sodium has changed colour in the alkali story');
console.log('  neutral, ' + nIon + ' Cu+ and ' + nE + ' electrons; Cl- ' + (Cl.s/Na.s).toFixed(2) + 'x Na+');

/* ------------------------------------------------------------------ runs */
function summary(r){
  const m = r.meas, o = r.opt, at = t => m[Math.min(m.length-1, Math.round(t / r.rdt))];
  let maxLike = 0, maxGap = 0, minGap = 9, minBand = 1e9;
  m.forEach(x=>{
    maxLike = Math.max(maxLike, x.like); maxGap = Math.max(maxGap, x.gap); minGap = Math.min(minGap, x.gap);
    if(x.t >= o.settle) minBand = Math.min(minBand, x.band);
  });
  return {pre:at(o.settle - 0.2), push:at(o.settle + o.push), end:m[m.length-1], maxLike, maxGap, minGap, minBand};
}

section('The salt: like charges meet and the layers spring apart');
const seeds = [M.PUSH.seed, 1, 2];
const t0 = Date.now();
const ionicRuns = seeds.map(seed => M.runAll('ionic', {seed}));
ionicRuns.forEach((r, k)=>{
  const s = summary(r), tag = 'salt (seed ' + seeds[k] + ')';
  chk(s.pre.like === 0 && s.pre.unlike >= 8, tag + ': before the push every ion should face an opposite charge (' + s.pre.unlike + ' unlike, ' + s.pre.like + ' like)');
  chk(Math.abs(s.pre.gap - 1) < 0.1, tag + ': the layers should sit at their usual gap before the push, not ' + s.pre.gap.toFixed(2));
  chk(s.push.slip > 0.9 && s.push.slip < 1.15, tag + ': the top half should have gone one ion along, went ' + s.push.slip.toFixed(2));
  chk(s.maxLike >= 5, tag + ': like charges should come to face each other across the slip (most at once: ' + s.maxLike + ')');
  chk(s.end.gap >= M.SPLIT, tag + ': the layers should have sprung apart (gap x' + s.end.gap.toFixed(2) + ')');
  /* it is the like charges that do it: apart only once they face */
  const firstLike = r.meas.findIndex(x=>x.like >= 3), firstSplit = r.meas.findIndex(x=>x.gap >= 1.25);
  chk(firstLike >= 0 && firstSplit > firstLike, tag + ': the gap opened before like charges faced each other');
  if(k === 0) console.log('  pushed ' + s.push.slip.toFixed(2) + ' ions, up to ' + s.maxLike + ' like pairs face to face, gap x' + s.end.gap.toFixed(2) + ' at the end');
});

section('The metal: the layers slide and it holds together');
const metalRuns = seeds.map(seed => M.runAll('metal', {seed}));
metalRuns.forEach((r, k)=>{
  const s = summary(r), tag = 'metal (seed ' + seeds[k] + ')', S = r.S;
  chk(s.push.slip > 0.9 && s.push.slip < 1.15, tag + ': the top half should have gone one ion along, went ' + s.push.slip.toFixed(2));
  chk(s.end.slip > 0.8, tag + ': it should STAY slid when let go (a metal deforms for good), ended at ' + s.end.slip.toFixed(2));
  chk(s.maxGap < 1.3 && s.minGap > 0.8, tag + ': the gap between the layers should stay near its usual size, ranged x' + s.minGap.toFixed(2) + '-x' + s.maxGap.toFixed(2));
  chk(s.minBand >= 2, tag + ': there should always be electrons between the sliding layers, fewest ' + s.minBand);
  /* every electron still inside the metal at the end, and every ion with neighbours */
  const f = r.frames[r.frames.length-1];
  let stray = 0, lost = 0;
  for(let i=0;i<S.n;i++){
    let dmin = 1e9, nb = 0;
    for(let j=0;j<S.n;j++){
      if(j===i || S.el[j]) continue;
      const d = Math.hypot(f[2*i]-f[2*j], f[2*i+1]-f[2*j+1]);
      dmin = Math.min(dmin, d); if(d < 1.3*S.a) nb++;
    }
    if(S.el[i] && dmin > 1.0) stray++;
    if(!S.el[i] && nb < 2) lost++;
  }
  chk(stray === 0, tag + ': ' + stray + ' electrons left the metal');
  chk(lost === 0, tag + ': ' + lost + ' ions came away from the metal');
  if(k === 0) console.log('  pushed ' + s.push.slip.toFixed(2) + ' ions, gap stayed x' + s.minGap.toFixed(2) + '-x' + s.maxGap.toFixed(2) + ', never fewer than ' + s.minBand + ' electrons between the layers');
});

section('A sea, not a second lattice');
{
  const r = metalRuns[0], S = r.S, L = Math.round(r.opt.settle / r.rdt), A = r.frames[0], B = r.frames[L];
  let e2 = 0, ne = 0, i2 = 0, ni = 0;
  for(let i=0;i<S.n;i++){
    const d2 = (A[2*i]-B[2*i])**2 + (A[2*i+1]-B[2*i+1])**2;
    if(S.el[i]){ e2 += d2; ne++; } else if(S.held[i]){ i2 += d2; ni++; }
  }
  const re = Math.sqrt(e2/ne)/S.a, ri = Math.sqrt(i2/ni)/S.a;
  chk(re > 1, 'electrons should wander more than one ion spacing while the metal sits still, went ' + re.toFixed(2));
  chk(ri < 0.15, 'the ions should only vibrate about their places, moved ' + ri.toFixed(2));
  /* the still chapter swings back and forth over the settle: it has to be in the record */
  chk(r.opt.settle - 0.3 > 0 && r.T > r.opt.settle, 'the settle is too short to show');
  console.log('  electrons wander ' + re.toFixed(2) + ' spacings in the settle, ions ' + ri.toFixed(3));
}

section('Same push, same rule');
chk(ionicRuns[0].opt.stroke === metalRuns[0].opt.stroke && ionicRuns[0].opt.push === metalRuns[0].opt.push &&
    ionicRuns[0].opt.settle === metalRuns[0].opt.settle && ionicRuns[0].opt.after === metalRuns[0].opt.after,
    'the two crystals should get the same push over the same time');
chk(ionicRuns[0].T === metalRuns[0].T, 'the two runs should last the same time, so the side-by-side lines up');
chk(Math.abs(ionicRuns[0].stroke/ionicRuns[0].S.a - 1) < 1e-9 && Math.abs(metalRuns[0].stroke/metalRuns[0].S.a - 1) < 1e-9,
    'each should be pushed exactly one of its own ion spacings');
/* the push is along only: nothing in the model pulls the halves apart */
chk(/else if\(kd>0&&S\.upper\[i\]&&!el\[i\]\)\{const f=-kd\*\(x\[i\]-S\.hx\[i\]-shift\);fx\[i\]\+=f;/.test(model),
    'the push should act along the layers only (fx), never up or down');
console.log('  stroke 1 ion, ' + metalRuns[0].opt.push + ' units of push, both');

section('Determinism and the stepper');
{
  const again = M.runAll('ionic');
  const A = ionicRuns[0].frames, B = again.frames;
  let same = A.length === B.length;
  for(let f=0; same && f<A.length; f++) for(let k=0;k<A[f].length;k++) if(A[f][k] !== B[f][k]){ same = false; break; }
  chk(same, 'two runs with the same seed differ');
  /* the page advances in small chunks; that must change nothing */
  const st = M.makeRun('metal'); let guard = 0;
  while(!st.advance(90) && guard++ < 1e5);
  const C = metalRuns[0].frames, D = st.frames;
  let same2 = C.length === D.length;
  for(let f=0; same2 && f<C.length; f++) for(let k=0;k<C[f].length;k++) if(C[f][k] !== D[f][k]){ same2 = false; break; }
  chk(same2, 'stepping the metal 90 steps at a time does not give the same run as one go');
  console.log('  identical on a rerun, and in chunks of 90 steps');
}

section('Verdicts come from the run');
{
  const ri = ionicRuns[0], rm = metalRuns[0];
  const vi = M.verdict(ri, ri.T), vm_ = M.verdict(rm, rm.T);
  chk(vi.split && !vi.holds, 'the salt should be called split, and not holding');
  chk(vm_.holds && !vm_.split, 'the metal should be called holding, and not split');
  chk(!M.verdict(ri, ri.opt.settle - 0.5).split && !M.verdict(rm, rm.opt.settle - 0.5).holds, 'a verdict shows before anything has been pushed');
  /* a run doctored to break must lose its verdict */
  const fake = Object.assign({}, rm, {meas: rm.meas.map(x=>Object.assign({}, x, {gap: x.t > rm.opt.settle + 4 ? 2 : x.gap}))});
  chk(!M.verdict(fake, fake.T).holds, 'a metal that came apart would still be called malleable');
  /* the captions name what the verdicts decide */
  chk(/SHATTERS[^']*brittle/.test(js) && /malleable/.test(js), 'the captions should say brittle and malleable');
  chk(/if\(ionic&&v\.split\)verdictPill/.test(js) && /if\(!ionic&&v\.holds\)verdictPill/.test(js), 'each verdict pill should be gated on its verdict');
  console.log('  salt splits at t=' + ri.meas.find(x=>x.gap >= M.SPLIT).t.toFixed(1) + ', metal holds');
}
console.log('  model runs took ' + ((Date.now() - t0)/1000).toFixed(1) + ' s');

/* ----------------------------------------------------------------- alloy */
section('The alloy diagram: sizes decide where it sticks');
{
  const da = js.indexOf('/* DIAGRAM:BEGIN'), db = js.indexOf('/* DIAGRAM:END */');
  chk(da >= 0 && db > da, 'no DIAGRAM:BEGIN / DIAGRAM:END block');
  const diag = js.slice(da, db);
  chk(!/document\.|ctx\.|getContext|window\.|requestAnimationFrame|Math\.random/.test(diag), 'the DIAGRAM block reaches for the DOM or Math.random');
  const D = new Function(model + '\n' + diag + '\n;return {ALLOY,alloyPush,alloyJam,alloyShift,alloyLayout};')();
  const A = D.ALLOY, jam = D.alloyJam(), end = A.t0 + A.push;
  chk(A.zr > 1, 'the zinc atoms should be drawn bigger than the copper ones');
  chk(Math.abs(D.alloyShift('copper', end) - 1) < 1e-9, 'pure copper should slide one ion along under the push');
  chk(jam > 0.1 && jam < 0.6, 'brass should move a visible way and then stick well short of one ion, stops at ' + jam.toFixed(2));
  chk(Math.abs(D.alloyShift('brass', end) - jam) < 1e-9, 'brass should stop where its zinc atoms meet');
  /* same push: the copper follows the push the whole way, the brass until it sticks */
  for(let t = 0; t < A.L; t += 0.05){
    chk(Math.abs(D.alloyShift('copper', t) - D.alloyPush(t)) < 1e-12, 'copper should follow the push at t=' + t.toFixed(2));
    chk(D.alloyShift('brass', t) <= D.alloyPush(t) + 1e-12, 'brass got ahead of the push at t=' + t.toFixed(2));
  }
  function worst(kind, s){
    const L = D.alloyLayout(kind, s); let w = -Infinity, pair = '';
    for(let p = 0; p < L.length; p++) for(let q = p + 1; q < L.length; q++){
      const P = L[p], Q = L[q], ov = P.r + Q.r - Math.hypot(P.x - Q.x, P.y - Q.y);
      if(ov > w){ w = ov; pair = P.el + ' row ' + P.row + ' / ' + Q.el + ' row ' + Q.row; }
    }
    return {w, pair, L};
  }
  /* nothing overlaps on the way, and the stop is the two zinc atoms touching */
  let clash = '';
  for(const kind of ['copper', 'brass']){
    const top = kind === 'copper' ? 1 : jam;
    for(let k = 0; k <= 40; k++){ const r = worst(kind, top * k / 40); if(r.w > 1e-6 && !clash) clash = kind + ' at ' + (top*k/40).toFixed(3) + ': ' + r.pair; }
  }
  chk(!clash, 'ions overlap on the way: ' + clash);
  const Z = D.alloyLayout('brass', jam).filter(o => o.el === 'Zn');
  chk(Z.length === 2 && Z[0].up !== Z[1].up, 'brass should have one zinc atom each side of the slip');
  if(Z.length === 2) chk(Math.abs(Math.hypot(Z[0].x - Z[1].x, Z[0].y - Z[1].y) - Z[0].r - Z[1].r) < 1e-6, 'at the stop the two zinc atoms should just touch');
  chk(worst('brass', jam + 0.05).w > 1, 'going further than the stop should drive the zinc atoms into each other');
  /* the layers are distorted round the zinc, and only in the brass */
  const offLine = L => Math.max(...L.map(o => Math.abs(o.y - o.row * A.a)));
  chk(offLine(D.alloyLayout('copper', 0)) < 1e-9, 'pure copper should be undistorted');
  chk(offLine(D.alloyLayout('brass', 0)) > 3, 'the zinc atoms should visibly distort the brass layers');
  /* honest about it, and the verdicts follow the geometry */
  chk(/A diagram, not the simulation/.test(js), 'the alloy chapter should say it is a diagram, not the simulation');
  chk(/Zinc atoms are only a little bigger than copper ones: drawn much bigger here/.test(js), 'the alloy chapter should say the zinc is drawn too big');
  chk(/if\(jam\)\{[^]*?STUCK/.test(js) && !/STUCK[^]*?if\(jam\)/.test(js.slice(js.indexOf('function alloyPanel'))), 'STUCK should only be drawn for a brass layer that has stuck');
  chk(/else if\(s>=1-1e-9\)\{\s*pill\('SLID/.test(js), 'SLID should only be drawn once the layer has gone the whole way');
  console.log('  copper slides 1 ion along; brass sticks at ' + jam.toFixed(2) + ' where the zinc atoms meet; no overlaps on the way');
}

/* ------------------------------------------------------------------ render */
section('Headless render');
(function render(){
  const bad = [], stray = [], junk = [];
  let drawCalls = 0;
  const DRAW = new Set(['fill','stroke','fillRect','strokeRect','fillText','strokeText','clearRect']);
  const dim = js.match(/const SW=(\d+),SH=(\d+);/);
  const SW = dim ? +dim[1] : 0, SH = dim ? +dim[2] : 0;
  chk(SW > 0 && SH > 0, 'could not find the stage size');
  /* text is measured against the stage; the stub ignores the transform, so
     every coordinate the page passes is already in stage space */
  const MARGIN = 4;
  function watchText(s, x, y){
    if(Number.isFinite(x) && Number.isFinite(y) && (x < -MARGIN || x > SW + MARGIN || y < -MARGIN || y > SH + MARGIN))
      stray.push(JSON.stringify(String(s).slice(0, 34)) + ' at ' + Math.round(x) + ',' + Math.round(y));
    if(/\[native code\]|\bundefined\b|NaN|\[object |function \w*\(/.test(String(s))) junk.push(JSON.stringify(String(s).slice(0, 60)));
  }
  function El(sel){
    this.sel = sel; this.children = []; this.style = {}; this.dataset = {};
    this.textContent = ''; this.innerHTML = ''; this.disabled = false; this.className = ''; this.offsetHeight = 60;
    this.classList = { add(){}, remove(){}, toggle(){}, contains: () => false };
  }
  El.prototype.appendChild = function(c){ this.children.push(c); return c; };
  El.prototype.setAttribute = function(){};
  El.prototype.addEventListener = function(){};
  const raw = {
    save(){}, restore(){}, translate(){}, scale(){}, rotate(){}, setTransform(){},
    beginPath(){}, closePath(){}, moveTo(){}, lineTo(){}, arc(){}, arcTo(){}, rect(){}, clip(){},
    setLineDash(){}, fill(){}, stroke(){}, fillRect(){}, strokeRect(){}, clearRect(){}, fillText(){}, strokeText(){},
    measureText(s){ return { width: String(s).length * 7.5 }; },
    createLinearGradient(){ return { addColorStop(){} }; },
    createRadialGradient(){ return { addColorStop(){} }; }
  };
  const ctx = new Proxy(raw, {
    get(t, k){
      const v = t[k];
      if(typeof v !== 'function') return v;
      return function(...args){
        args.forEach((x, i)=>{ if(typeof x === 'number' && !Number.isFinite(x)) bad.push(k + ' arg ' + i + ' = ' + x); });
        if(k === 'fillText') watchText(args[0], args[1], args[2]);
        if(DRAW.has(k)) drawCalls++;
        return v.apply(t, args);
      };
    },
    set(t, k, v){
      if(typeof v === 'number' && !Number.isFinite(v)) bad.push(k + ' = ' + v);
      if(typeof v === 'string' && /NaN|undefined/.test(v)) bad.push(k + ' = ' + v);
      t[k] = v; return true;
    }
  });
  const els = new Map();
  function get(sel){
    if(!els.has(sel)){ const e = new El(sel); if(sel === '#c') e.getContext = () => ctx; els.set(sel, e); }
    return els.get(sel);
  }
  /* #ctrl's innerHTML makes the slow-motion button; hand it back when asked */
  let rafCb = null, now = 0;
  const sandbox = {
    console,
    document: { querySelector: get, createElement: tag => new El(tag), addEventListener(){} },
    matchMedia: () => ({ matches: false }),
    requestAnimationFrame: cb => { rafCb = cb; return 1; },
    performance: { now: () => now },
    addEventListener(){},
    innerWidth: 1600, innerHeight: 900, devicePixelRatio: 2,
    Math, Date, JSON, Set, Map, Object, Array, Float32Array, Float64Array, Uint8Array, Int16Array, isFinite, parseInt, parseFloat, String, Number
  };
  sandbox.window = sandbox;
  vm.createContext(sandbox);
  let threw = null;
  try { vm.runInContext(js, sandbox, {filename: FILE}); } catch(e){ threw = e; }
  chk(!threw, 'threw on load: ' + (threw && (threw.stack || '').split('\n').slice(0, 2).join(' | ')));
  if(threw || typeof rafCb !== 'function'){ chk(false, 'never asked for an animation frame'); return; }

  function run(label, seconds){
    const before0 = drawCalls; let empty = 0;
    const step = 1000/30, n = Math.round(seconds*30);
    for(let i=0;i<n;i++){
      const before = drawCalls;
      now += step;
      try { rafCb(now); }
      catch(e){ chk(false, label + ': frame ' + i + ' threw: ' + (e.stack || String(e)).split('\n').slice(0, 2).join(' | ')); return false; }
      if(drawCalls === before) empty++;
    }
    chk(drawCalls - before0 > 0, label + ': drew nothing');
    chk(empty === 0, label + ': ' + empty + ' of ' + n + ' frames drew nothing');
    return true;
  }

  const next = get('#next');
  let n = 0;
  for(;;){
    if(!run('chapter ' + (n+1), 16)) break;
    const sb = els.get('#slowBtn');
    if(sb && typeof sb.onclick === 'function' && /slowBtn/.test(get('#ctrl').innerHTML)){
      let t = null; try { sb.onclick(); } catch(e){ t = e; }
      chk(!t, 'chapter ' + (n+1) + ': slow motion threw: ' + (t && t.message));
      if(!t){ run('chapter ' + (n+1) + ' slow', 6); sb.onclick(); }
    }
    get('#replay').onclick(); run('chapter ' + (n+1) + ' replayed', 2);
    if(/again/i.test(String(next.textContent))) break;
    if(n > 12){ chk(false, 'Next never reached the last chapter'); break; }
    next.onclick(); n++;
  }
  chk(n + 1 === 6, 'expected 6 chapters, walked ' + (n + 1));
  get('#prev').onclick(); run('back', 2);

  const u = [...new Set(bad)];
  chk(u.length === 0, 'non-finite values reached the canvas: ' + u.slice(0, 6).join(', '));
  const s = [...new Set(stray)];
  chk(s.length === 0, 'text drawn outside the ' + SW + 'x' + SH + ' stage: ' + s.slice(0, 5).join('; '));
  const j = [...new Set(junk)];
  chk(j.length === 0, 'a caption came out as a value rather than words: ' + j.slice(0, 5).join('; '));
  console.log('  ' + (n + 1) + ' chapters, ' + drawCalls.toLocaleString() + ' draw calls');
})();

/* --------------------------------------------------------------- catalogue */
section('Catalogue');
{
  const idx = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
  chk(idx.includes('href="./' + FILE + '"'), 'particles/index.html does not link ' + FILE);
  const root = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  const m = root.match(/const SIMS = \[([\s\S]*?)\n\s*\];/);
  chk(!!m, 'could not find SIMS in the root index.html');
  if(m){
    const entry = m[1].split('\n').find(l => l.includes('"particles/' + FILE + '"'));
    chk(!!entry, 'no SIMS entry for particles/' + FILE);
    if(entry){
      chk(/"c": \["chemistry"\]/.test(entry), 'the SIMS entry should be filed under chemistry');
      chk(fs.existsSync(path.join(__dirname, '..', 'particles', FILE)), 'the SIMS entry does not resolve to a file');
    }
  }
  console.log('  listed in particles/index.html and the main search');
}

console.log('\n' + checks + ' checks, ' + fails + ' failure' + (fails === 1 ? '' : 's'));
process.exit(fails ? 1 : 0);
