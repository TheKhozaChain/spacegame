/* AI SPACE DEFENDER: rules, enemies, player and the frame loop. World units: the field is about 60 tall, centred on 0,0. */
const { sin, cos, atan2, hypot, min, max, abs, floor, ceil, round, sign, PI, sqrt, exp, random: rnd } = Math;
const TAU = PI * 2, rr = (a, b) => a + rnd() * (b - a), pickOf = (a) => a[floor(rnd() * a.length)], clamp = (v, a, b) => max(a, min(b, v)), mixf = (a, b, k) => a + (b - a) * k;
const ease = (t) => t < .5 ? 4 * t * t * t : 1 - pow3(-2 * t + 2) / 2, pow3 = (x) => x * x * x, damp = (a, b, k, dt) => b + (a - b) * exp(-k * dt);
const COL = { cyan: [.2, .8, 1], white: [1, 1, 1], coral: [1, .22, .08], gold: [1, .58, .12], violet: [.62, .28, 1], green: [.25, 1, .5], pink: [1, .25, .62], ice: [.65, .92, 1] };
const LAST_WAVE = 32;

const F = { w: 46, h: 30 };                                                    // half-size of the play field
const G = { mode: 'title', phase: '', wave: 0, pt: 0, camK: 0, shake: 0, stop: 0, t: 0, real: 0, slow: 1, demo: false };
const P = {}; let S = {}, W = {};                                              // player, run stats, this wave's stats
let E = [], EB = [], PB = [], ITEMS = [], BEAMS = [], DEBRIS = [], MISS = [], ARCS = [], DEFER = [], nova = null, portal = null, script = [], boss = null, mut = {}, lastMut = [];
const keys = {}, ptr = { x: 0, y: 0, on: false, fire: false, moved: -9, touch: false, dx: 0, dy: 0 }; let padBtn = {};

/* ---------- upgrades the player drafts between waves ---------- */
const UP = {
  missiles: { n: 'Seeker rack', max: 3, d: ['Launch 2 homing missiles every 1.4 seconds.', 'Launch 4 missiles at a time.', 'Launch 6 missiles, reloading faster.'] },
  wing: { n: 'Wingman', max: 2, d: ['An escort drone flies and fires beside you.', 'A second escort joins the other wing.'] },
  arc: { n: 'Arc coil', max: 3, d: ['1 hit in 6 throws lightning to 2 nearby enemies.', 'Lightning jumps to 4 enemies.', 'Arcs trigger twice as often.'] },
  pierce: { n: 'Rail core', max: 2, d: ['Shots pass through 1 enemy.', 'Shots pass through 3 enemies.'] },
  crit: { n: 'Weak-point scan', max: 3, d: ['12% of shots deal triple damage.', '24% of shots deal triple damage.', '36% of shots deal triple damage.'] },
  rate: { n: 'Hot reactor', max: 3, d: ['Fire 18% faster.', 'Fire 36% faster.', 'Fire 54% faster.'] },
  cap: { n: 'Capacitor', max: 3, d: ['Overclock lasts 35% longer.', 'Overclock lasts 70% longer.', 'Overclock lasts twice as long.'] },
  blades: { n: 'Orbit blades', max: 3, d: ['2 blades circle you, cutting enemies and shots.', '3 blades.', '5 blades, on a wider orbit.'] },
  aegis: { n: 'Aegis', max: 2, d: ['Regrow a one-hit shield every 18 seconds.', 'Regrow it every 10 seconds.'] },
  nova: { n: 'Nova cell', max: 3, d: ['Gain 2 nova bombs. Novas hit 50% harder.', 'Gain 2 more, harder again.', 'Gain 3 more, harder again.'] },
  hull: { n: 'Spare hull', max: 3, d: ['Add a hull segment and repair fully.', 'Add another segment and repair fully.', 'Add another segment and repair fully.'] },
  magnet: { n: 'Tractor field', max: 2, d: ['Pull data shards from twice as far. Better drops.', 'Pull shards from the whole field.'] },
};
const POWER = [ // the original six pick-ups, same meanings, plus a nova cell
  { k: 'weapon', n: 'Weapon up', c: [1, .3, .3] }, { k: 'shield', n: 'Shield', c: [.3, .5, 1] }, { k: 'life', n: 'Hull repair', c: [.3, 1, .4] }, { k: 'rapid', n: 'Rapid fire', c: [1, .6, .1] },
  { k: 'triple', n: 'Triple shot', c: [.8, .3, 1] }, { k: 'vibe', n: 'VIBE', c: [1, 1, 1] }, { k: 'nova', n: 'Nova +1', c: [.4, .95, 1] } ];

/* ---------- how the Overmind reads you: every line quotes something you really did ---------- */
const READS = [
  { id: 'flank', s: () => (max(W.left, W.right) / max(1, W.left + W.right) - .6) * 3.2, t: () => { const l = W.left > W.right; mut.side = l ? -1 : 1; return [`You spent ${round(100 * max(W.left, W.right) / (W.left + W.right))}% of that wave on the ${l ? 'left' : 'right'} side.`, `Flankers will come from the ${l ? 'left' : 'right'}.`]; } },
  { id: 'evade', s: () => W.shots > 40 ? (W.hits / W.shots - .32) * 2.6 : 0, t: () => [`${round(min(99, 100 * W.hits / W.shots))}% of your shots landed.`, 'My drones will sidestep.'] },
  { id: 'armor', s: () => W.shots > 40 ? (.17 - W.hits / W.shots) * 5 : 0, t: () => [`${round(100 - 100 * W.hits / W.shots)}% of your shots hit nothing.`, 'I can afford heavier armour.'] },
  { id: 'snipe', s: () => (16 - W.dist / max(1, W.t)) / 14, t: () => [`You flew only ${round(W.dist / 6.5)} ship-lengths in ${round(W.t)} seconds.`, 'Lancers will take aim.'] },
  { id: 'divers', s: () => (-W.ySum / max(1, W.t) / F.h - .55) * 2, t: () => ['You hid at the bottom of the field.', 'Mites will dive on you there.'] },
  { id: 'dense', s: () => W.hurt ? 0 : .34, t: () => ['You took no hits.', 'I will fire 25% more often.'] },
  { id: 'mercy', s: () => W.hurt >= 2 ? .9 : 0, t: () => [`You took ${W.hurt} hits. You are no longer a priority.`, 'I will fire 25% less often.'] },
  { id: 'swarm', s: () => .12, t: () => [`You destroyed ${W.kills} of my units.`, 'I have built more.'] },
];

/* ---------- effects ---------- */
const shakeBy = (a) => { G.shake = min(1.4, G.shake + a * SET.shake); };
function burst(x, y, n, col, sp, life, size, o = {}) { for (let i = 0; i < n; i++) { const a = rnd() * TAU, v = sp * (.15 + rnd() * rnd() * 1.1), u = rr(-.5, .7); R.particle(x, y, o.z || 0, cos(a) * v + (o.vx || 0), sin(a) * v + (o.vy || 0), v * u, life * rr(.45, 1.1), size * rr(.5, 1.2), col, o.b || 2.2, o.drag ?? 2.4, o.st ?? .035, o.grow || 0); } }
function boom(x, y, s, col = COL.coral, own = false) {
  burst(x, y, 16 + 16 * s, col, 24 + 16 * s, .75 + .2 * s, .42 + .06 * s, { b: 3 }); burst(x, y, 8 + 6 * s, COL.gold, 12 + 6 * s, .9, .7 + .3 * s, { st: 0, b: 1.6 }); burst(x, y, 5 + 5 * s, COL.white, 44 + 22 * s, .4, .22, { st: .06, b: 3 });
  burst(x, y, 4 + 3 * s, [.5, .2, .14], 6 * s, 1.5, 1.4 * s, { st: 0, b: .35, grow: 1.6, drag: 1.4 }); G.flashes.push({ x, y, s: 1.8 + s * 1.5, t: 0, d: .2 + .05 * s, c: col });
  for (let i = 0; i < 2 + s * 3.4; i++) if (DEBRIS.length < 200) { const a = rnd() * TAU, v = rr(4, 18 + 5 * s); DEBRIS.push({ x, y, z: 0, vx: cos(a) * v, vy: sin(a) * v, vz: rr(-14, 12), a: rnd() * 6, b: rnd() * 6, va: rr(-7, 7), s: rr(.4, .9) * (.6 + s * .28), t: 0, d: rr(.9, 2.1), m: own ? 'shardP' : 'shard' }); }
}
const later = (t, f) => { const src = G.src; DEFER.push({ t, f: () => { G.src = src; f(); } }); }; // keeps track of who is shooting

/* ---------- shooting ---------- */
function eb(x, y, a, sp, o = {}) { if (EB.length > 900) return; const v = sp * (1 + min(.35, S.loop * .12)) * LV().spd; EB.push({ x, y, vx: cos(a) * v, vy: sin(a) * v, r: o.r || .62, w: o.w || .95, h: o.h || .95, c: o.c || COL.coral, t: 0, g: false, by: G.src }); }
const aim = (e, dx = 0, dy = 0) => atan2(P.y - e.y - dy, P.x - e.x - dx);
const fan = (e, n, spread, sp, o, a = aim(e)) => { for (let i = 0; i < n; i++) eb(e.x + (o?.ox || 0), e.y + (o?.oy || 0), a + (n > 1 ? (i / (n - 1) - .5) * spread : 0), sp, o); };
const ringOf = (e, n, sp, off, o) => { for (let i = 0; i < n; i++) eb(e.x + (o?.ox || 0), e.y + (o?.oy || 0), off + i * TAU / n, sp, o); };
function beam(o) { BEAMS.push(Object.assign({ t: 0, tele: 1, dur: .6, w: 1.1, len: 130, c: COL.coral, spin: 0, a: -PI / 2, dx: 0, dy: 0, by: G.src }, o)); A.fx('charge', o.e.x / F.w); }
const cad = () => (mut.id === 'dense' ? .8 : mut.id === 'mercy' ? 1.33 : 1) * LV().fire / (1 + .016 * min(30, G.th)) / (1 + .1 * S.loop);

/* ---------- enemies ---------- */
const T = {
  drone: { r: 2.0, hp: 2.4, pts: 100, s: 1.3, size: 1 }, mite: { r: 1.25, hp: 1, pts: 40, s: 1.35, size: .5, dmg: 2 }, hunter: { r: 2.3, hp: 7, pts: 250, s: 1.25, size: 1.4 }, lancer: { r: 2.1, hp: 12, pts: 400, s: 1.25, size: 1.5 },
  weaver: { r: 3.0, hp: 26, pts: 700, s: 1.25, size: 2.2 }, bulwark: { r: 3.6, hp: 52, pts: 1200, s: 1.25, size: 3, dmg: 12 }, turret: { r: 2.0, hp: 60, pts: 800, s: 1, size: 2 } };
const hpScale = () => (1 + .13 * (G.th - 1)) * LV().hp * (mut.id === 'armor' ? 1.4 : 1) * (1 + S.loop * .5);
function spawn(type, x, y, brain, o = {}) { const d = T[type], hp = d.hp * hpScale(); const e = Object.assign({ type, x, y, vx: 0, vy: 0, r: d.r, hp, max: hp, pts: d.pts, s: d.s, size: d.size, dmg: d.dmg || 4, t: 0, cd: rr(.5, 1.9), rot: PI, bank: 0, flash: 0, brain, spin: 0, dodge: 0 }, o); E.push(e); return e; }
const face = (e, a, dt, k = 6) => { let d = a - PI / 2 - e.rot; d = atan2(sin(d), cos(d)); e.rot += d * min(1, k * dt); e.bank = damp(e.bank, clamp(d * 2.4, -1, 1), 5, dt); };
const topY = () => F.h + 5;
const B = { // brains
  // glide in on a curve, hold formation, then peel off and dive for Earth
  form(e, dt) { if (e.t < e.in) { const k = ease(clamp(e.t / e.in, 0, 1)), q = 1 - k; const nx = q * q * e.x0 + 2 * q * k * e.cx + k * k * e.sx, ny = q * q * e.y0 + 2 * q * k * e.cy + k * k * e.sy; face(e, e.t > e.in * .8 ? -PI / 2 : atan2(ny - e.y, nx - e.x), dt); e.x = nx; e.y = ny; }
    else if (e.t < e.in + e.hold) { const s = e.t - e.in; e.x = e.sx + sin(s * 1.1 + e.sy) * 2.2; e.y = e.sy + sin(s * 1.7) * .7; face(e, -PI / 2, dt); shootTimer(e, dt, 2.6, () => { fan(e, 1, 0, 21, { h: 1.0 }); }); }
    else { if (!e.dv) { e.dv = true; e.vy = 5; e.vx = 0; } e.vy = max(e.vy - 34 * dt, -30); e.vx = damp(e.vx, clamp(P.x - e.x, -14, 14), 1.3, dt); e.x += e.vx * dt; e.y += e.vy * dt; face(e, atan2(e.vy, e.vx), dt, 9); } },
  snake(e, dt) { const u = e.t * e.sp; const ny = F.h + 4 - u * 5.2, nx = e.side * -cos(u * .95) * F.w * .82; face(e, atan2(ny - e.y, nx - e.x), dt, 9); e.x = nx; e.y = ny; shootTimer(e, dt, 3.4, () => fan(e, 1, 0, 19)); },
  flank(e, dt) { const u = e.t; e.x = e.side * (F.w + 5) - e.side * (u * 19); e.y = e.y0 + sin(u * 1.9) * 5 - u * 4.2; face(e, atan2(cos(u * 1.9) * 9.5 - 4.2, -e.side * 19), dt, 8); shootTimer(e, dt, 1.7, () => eb(e.x, e.y, -PI / 2, 22)); },
  dive(e, dt) { e.vy = damp(e.vy, -e.sp, 1.4, dt); e.vx = damp(e.vx, clamp((P.x - e.x) * e.home, -13, 13), 1.6, dt); e.x += e.vx * dt + sin(e.t * 5 + e.ph) * 3 * dt; e.y += e.vy * dt; e.rot += dt * 4 * sign(e.ph - 3); },
  hunt(e, dt) { const a = aim(e), far = hypot(P.x - e.x, P.y - e.y); const go = far > 17 || e.t > 13 ? 1 : -.35; e.vx = damp(e.vx, cos(a) * 17 * go + cos(a + PI / 2) * 9 * e.side, 1.5, dt); e.vy = damp(e.vy, sin(a) * 15 * go - 2, 1.5, dt); e.x += e.vx * dt; e.y += e.vy * dt; if (e.t < 13) e.y = max(e.y, -F.h * .45); face(e, a, dt, 5); shootTimer(e, dt, 2.1, () => { fan(e, 3, .30, 24, { w: .55, h: 1.25, c: COL.coral }); }); },
  lance(e, dt) { if (e.t < 1.5) { e.y = damp(e.y, e.sy, 3, dt); face(e, -PI / 2, dt); return; }
    e.k = (e.k || 0) - dt; if (e.k <= 0 && !e.fire) { if ((e.n = (e.n || 0) + 1) > 4) { e.brain = B.dive; e.sp = 30; e.home = .5; e.ph = 2; return; } e.fire = 1.55; beam({ e, tele: 1.0, dur: .45, w: .9, a: e.rot + PI / 2 }); }
    if (e.fire > 0) { e.fire -= dt; if (e.fire <= 0) { e.fire = 0; e.k = 1.5 * cad(); } } else { e.x = damp(e.x, clamp(P.x + e.off, -F.w + 3, F.w - 3), 1.1, dt); face(e, aim(e), dt, 4); } },
  weave(e, dt) { e.y = e.t < 2 ? damp(e.y, e.sy, 2, dt) : e.y - 1.5 * dt; e.x = e.sx + sin(e.t * .6) * 7; e.rot += dt * 1.7; e.f = (e.f || 0) - dt; if (e.t > 1.6 && e.y > -F.h * .6 && e.f <= 0) { e.f = .15 * cad(); for (let i = 0; i < 3; i++) eb(e.x, e.y, e.rot + i * TAU / 3, 13.5, { c: COL.violet, w: .82, h: .82, r: .55 }); } },
  wall(e, dt) { e.y -= (e.t < 1.5 ? 9 : 2.6) * dt; e.x = e.sx + sin(e.t * .45) * 4; face(e, -PI / 2, dt); shootTimer(e, dt, 2.3, () => { fan(e, 7, 1.25, 17, { c: COL.gold, w: 1.1, h: 1.1, r: .75 }, -PI / 2 + clamp(P.x - e.x, -9, 9) * .03); }); },
};
function shootTimer(e, dt, every, f) { e.cd -= dt; if (e.cd <= 0 && e.y < F.h && e.y > -F.h * .5) { e.cd = every * rr(.75, 1.25) * cad(); f(); } }

/* ---------- squads and wave scripts ---------- */
const Q = {
  vee(n) { const cx = rr(-.45, .45) * F.w, yy = F.h * rr(.45, .72), sd = pickOf([-1, 1]), gap = min(5.2, F.w * 1.7 / n); for (let i = 0; i < n; i++) { const k = i - (n - 1) / 2; const sx = clamp(cx + k * gap, -F.w + 3, F.w - 3);
    spawn('drone', sd * F.w * 1.2, topY() + abs(k) * 2, B.form, { x0: sd * F.w * 1.2 + k * 2, y0: topY() + abs(k) * 3, cx: -sd * F.w * .7, cy: F.h * .1, sx, sy: yy - abs(k) * 2.1, in: 1.9 + abs(k) * .12, hold: rr(2.4, 3.2) + i * .32 }); } },
  snake(n) { const sd = pickOf([-1, 1]), sp = rr(.95, 1.2); for (let i = 0; i < n; i++) spawn('drone', sd * F.w, topY() + 9, B.snake, { t: -i * .26, side: sd, sp }); },
  flank(n, side = pickOf([-1, 1])) { for (let i = 0; i < n; i++) spawn('drone', side * (F.w + 5), F.h * .5, B.flank, { t: -i * .3, side, y0: F.h * rr(.25, .7) }); },
  rain(n) { const cx = rr(-.6, .6) * F.w; for (let i = 0; i < n; i++) spawn('mite', clamp(cx + rr(-14, 14), -F.w + 2, F.w - 2), topY() + rr(0, 14), B.dive, { sp: rr(14, 21), home: rr(.1, .7), ph: rr(0, 6) }); },
  hunters(n) { for (let i = 0; i < n; i++) spawn('hunter', rr(-.8, .8) * F.w, topY() + i * 3, B.hunt, { side: i % 2 ? 1 : -1 }); },
  lancers(n) { for (let i = 0; i < n; i++) spawn('lancer', ((i + .5) / n * 2 - 1) * F.w * .7, topY() + 3, B.lance, { sy: F.h * rr(.62, .84), off: (i - (n - 1) / 2) * 9 }); },
  weaver(n) { for (let i = 0; i < n; i++) { const sx = n > 1 ? (i ? 1 : -1) * F.w * .45 : rr(-.4, .4) * F.w; spawn('weaver', sx, topY(), B.weave, { sx, sy: F.h * .52 }); } },
  wall(n) { for (let i = 0; i < n; i++) { const sx = n > 1 ? (i / (n - 1) - .5) * F.w * 1.1 : rr(-.35, .35) * F.w; spawn('bulwark', sx, topY() + 2, B.wall, { sx }); } },
};

/* ---------- bosses ---------- */
const BOSS = [
  { name: 'DESCENT', sub: 'Carrier. Break the turrets to open the core.', hp: 300, pts: 12000, make() {
    const b = bossBase('descent', 3.2, F.h * .52); b.hit = () => [[b.x, b.y + 1, 3.4], [b.x - 6.2, b.y + .5, 2.6], [b.x + 6.2, b.y + .5, 2.6]]; b.parts = [];
    for (const s of [-1, 1]) { const t = spawn('turret', 0, 60, (e, dt) => { e.x = b.x + s * 7.4; e.y = b.y - .5; face(e, aim(e), dt, 3); if (b.t > 2.4) shootTimer(e, dt, 1.25, () => { for (let i = 0; i < 3; i++) later(i * .11, () => e.hp > 0 && eb(e.x + cos(e.rot + PI / 2) * 2.6, e.y + sin(e.rot + PI / 2) * 2.6, e.rot + PI / 2, 27, { w: .5, h: 1.3 })); }); }, { part: true, z: 1.4 }); t.hp = t.max = 46; b.parts.push(t); }
    b.armor = () => b.parts.some((p) => p.hp > 0) ? .4 : 1;
    b.act = (dt) => { b.x = sin(b.t * .5) * F.w * .42; const p2 = b.hp < b.max * .5; every(b, 'fan', p2 ? 1.7 : 2.3, dt, () => fan(b, p2 ? 11 : 7, 1.7, 16, { oy: -2, c: COL.gold }, -PI / 2)); every(b, 'aim', 3.1, dt, () => { for (let i = 0; i < 4; i++) later(i * .12, () => fan(b, 3, .5, 23)); });
      if (p2) every(b, 'beam', 5.6, dt, () => { for (const s of [-1, 1]) beam({ e: b, dx: s * 7.4, dy: -3, a: -PI / 2 + s * .75, spin: -s * .55, tele: 1.1, dur: 2.3, w: 1.0 }); }); every(b, 'mites', p2 ? 7 : 10, dt, () => { for (const s of [-1, 1]) for (let i = 0; i < 3; i++) spawn('mite', b.x + s * (8 + i * 2), b.y - 2, B.dive, { sp: 17, home: .6, ph: rr(0, 6), vy: 6 }); }); }; return b; } },
  { name: 'LATTICE', sub: 'Shoot through the gaps in its armour.', hp: 900, pts: 20000, make() {
    const b = bossBase('lattice', 3.4, F.h * .40); b.hit = () => [[b.x, b.y, 3.5]]; b.spinning = 1; b.plates = Array.from({ length: 9 }, (_, i) => ({ i, hp: 16, max: 16, back: 0, flash: 0 })); b.pr = 7.6; b.pa = 0;
    b.act = (dt) => { const p2 = b.hp < b.max * .55; b.x = sin(b.t * .37) * F.w * .4; b.y = F.h * .40 + sin(b.t * .8) * 3; b.pa += dt * (p2 ? 1.25 : .8); b.pr = 7.6 + (p2 ? sin(b.t * 1.2) * 1.8 : 0); for (const p of b.plates) { p.flash = max(0, p.flash - dt * 7); if (p.hp <= 0 && (p.back -= dt) <= 0) p.hp = p.max; }
      b.sa = (b.sa || 0) + dt * (p2 ? 1.5 : .95); every(b, 'spiral', p2 ? .135 : .17, dt, () => { for (let i = 0; i < (p2 ? 4 : 3); i++) eb(b.x, b.y, b.sa + i * TAU / (p2 ? 4 : 3), 14, { c: COL.gold, w: .85, h: .85, r: .56 }); });
      every(b, 'ring', p2 ? 3.4 : 4.6, dt, () => { const g = floor(rnd() * 22); for (let i = 0; i < 26; i++) if ((i - g + 26) % 26 > 3) eb(b.x, b.y, i * TAU / 26, 18); }); if (p2) every(b, 'throw', 4.2, dt, () => { const p = b.plates.find((q) => q.hp > 0); if (p) { p.hp = 0; p.back = 5; const a = b.pa + p.i * TAU / 9; const x = b.x + cos(a) * b.pr, y = b.y + sin(a) * b.pr; for (let i = 0; i < 9; i++) eb(x, y, atan2(P.y - y, P.x - x) + rr(-.22, .22), rr(16, 27), { w: .5, h: 1.25 }); boom(x, y, .7, COL.gold); A.fx('kill', x / F.w); } }); };
    b.block = (x, y) => { const d = hypot(x - b.x, y - b.y); if (abs(d - b.pr) > 1.1) return false; const a = atan2(y - b.y, x - b.x); for (const p of b.plates) { if (p.hp <= 0) continue; const q = b.pa + p.i * TAU / 9, df = abs(atan2(sin(a - q), cos(a - q))); if (df * b.pr < 2.1) { p.hp -= 1; p.flash = 1; if (p.hp <= 0) { p.back = 9; boom(x, y, .9, COL.gold); A.fx('kill', x / F.w); } return true; } } return false; }; return b; } },
  { name: 'HALLUCINATION', sub: 'Only the real one leaves an engine trail.', hp: 1550, pts: 30000, make() {
    const b = bossBase('halluc', 3.4, F.h * .5); b.hit = () => [[b.x, b.y, 3.4], [b.x - 4, b.y + .5, 2], [b.x + 4, b.y + .5, 2]]; b.slot = 1; b.n = 3; b.ghosts = [{ slot: 0 }, { slot: 2 }]; const at = (s) => [(b.n === 1 ? 0 : (s / (b.n - 1) * 2 - 1)) * F.w * .66, F.h * (.5 + .13 * (s % 2))]; b.x = at(1)[0];
    b.act = (dt) => { const p2 = b.hp < b.max * .5; if (p2 && b.n === 3) { b.n = 5; b.ghosts.push({ slot: 3, x: b.x, y: b.y }, { slot: 4, x: b.x, y: b.y }); shuffle(); }
      function shuffle() { const s = [...Array(b.n).keys()].sort(() => rnd() - .5); b.slot = s[0]; b.ghosts.forEach((g, i) => { g.slot = s[i + 1] ?? 0; }); b.shuf = 1; A.fx('slowOn'); R.shock(b.x, b.y, .8, 60); }
      every(b, 'shuf', p2 ? 6 : 7.5, dt, shuffle); b.shuf = max(0, (b.shuf || 0) - dt); const k = b.shuf > 0 ? 5 : 2.2; const [tx, ty] = at(b.slot); b.x = damp(b.x, tx + sin(b.t) * 2, k, dt); b.y = damp(b.y, ty + sin(b.t * 1.4) * 1.5, k, dt); b.ghosts.forEach((g, i) => { const [gx, gy] = at(g.slot); g.x = damp(g.x ?? b.x, gx + sin(b.t + i + 1) * 2, k, dt); g.y = damp(g.y ?? b.y, gy + sin(b.t * 1.4 + i) * 1.5, k, dt); });
      if (b.shuf > 0) return; const all = [b, ...b.ghosts]; every(b, 'vol', p2 ? 1.15 : 1.25, dt, () => { const g = all[(b.vi = (b.vi || 0) + 1) % all.length]; fan(g, 5, .8, 20, { c: COL.violet }); });
      every(b, 'ring', 3.2, dt, () => all.forEach((g, i) => later(i * .25, () => ringOf(g, p2 ? 10 : 12, 13, rnd() * 3, { c: COL.pink, w: .8, h: .8, r: .52 })))); if (p2) every(b, 'beam', 6.5, dt, () => all.forEach((g, i) => i % 2 === 0 && beam({ e: g, a: -PI / 2, tele: 1.2, dur: .7, w: 1.1, c: COL.violet }))); };
    b.decoy = (x, y) => b.ghosts.some((g) => hypot(x - g.x, y - g.y) < 3.4 && (g.f = 1)); return b; } },
  { name: 'OVERMIND', sub: 'It has been watching you. Shoot the eye.', hp: 3100, pts: 80000, make() {
    const b = bossBase('overmind', 6, F.h * .50); b.hit = () => [[b.x, b.y, 5.4]]; b.lid = 0; b.ix = b.iy = 0; b.stage = 0;
    b.armor = () => b.lid > .5 ? 0 : 1; b.act = (dt) => { const k = b.hp / b.max, st = k > .68 ? 0 : k > .34 ? 1 : 2; if (st !== b.stage) { b.stage = st; b.shut = 6.5; BEAMS = []; EB.forEach((q) => pop(q)); EB = []; R.shock(b.x, b.y, 1.6, 55); A.fx('big'); shakeBy(.8); say(['', 'You hurt me. Noted. Filed. Hated.', 'I am the last thing you will ever teach.'][st]); Q.hunters(2 + st); Q.rain(14); if (st === 2) Q.lancers(2); }
      b.shut = max(0, (b.shut || 0) - dt); if (b.shut > 0 && !E.some((e) => !e.boss)) b.shut = min(b.shut, .3); b.lid = damp(b.lid, b.shut > 0 ? 1 : 0, 7, dt); b.x = sin(b.t * .3) * F.w * .3; b.y = F.h * .5 + sin(b.t * .7) * 1.4; const a = aim(b); b.ix = damp(b.ix, cos(a) * 2.5, 4, dt); b.iy = damp(b.iy, sin(a) * 2.5, 4, dt);
      const g = 3.2 + st * 1.6; P.x += clamp(b.x - P.x, -1, 1) * g * dt; P.y += clamp(b.y - P.y, -1, 1) * g * .7 * dt; if (b.shut > 0) return; b.sa = (b.sa || 0) + dt * (st === 1 ? -1.15 : .8);
      if (st !== 1) every(b, 'sp', .17, dt, () => { for (let i = 0; i < 4 + st / 2; i++) eb(b.x, b.y, b.sa + i * TAU / (4 + st / 2), 14.5, { c: st ? COL.pink : COL.coral, w: .85, h: .85, r: .56 }); }); if (st === 1) every(b, 'cross', 5.2, dt, () => { const o = rnd() * TAU, d = pickOf([-1, 1]); for (let i = 0; i < 4; i++) beam({ e: b, a: o + i * PI / 2, spin: d * .42, tele: 1.2, dur: 3, w: 1.1 }); });
      every(b, 'aim', st ? 1.5 : 2.1, dt, () => { for (let i = 0; i < 3 + st; i++) later(i * .09, () => fan(b, 3, .42, 25, { w: .55, h: 1.3, c: COL.gold }, aim(b))); }); every(b, 'ring', 4.4 - st * .5, dt, () => { const g2 = floor(rnd() * 30); for (let i = 0; i < 32; i++) if ((i - g2 + 32) % 32 > 3) eb(b.x, b.y, i * TAU / 32, 17, { c: COL.violet }); }); }; return b; } },
];
function every(o, k, sec, dt, f) { const T2 = o.tm || (o.tm = {}); if (T2[k] === undefined) T2[k] = sec * .55; T2[k] -= dt / cad() * .8; if (T2[k] <= 0) { T2[k] += sec; if (T2[k] < 0) T2[k] = sec; f(); } }
function bossBase(type, r, sy) { return { type, boss: true, x: 0, y: topY() + 14, vx: 0, vy: 0, r, t: 0, flash: 0, rot: PI, bank: 0, s: 1, size: 6, armor: () => 1, sy, brain(e, dt) { if (e.t < 2.4) { e.y = damp(e.y, sy, 1.9, dt); return; } if (e.dead) return; e.act(dt); } }; }
function startBoss() { const d = BOSS.find((q) => q.name === LV().boss); boss = d.make(); boss.name = d.name; boss.pts = d.pts * (1 + S.loop); boss.hp = boss.max = d.hp * (1 + S.loop * 1.1); E.push(boss); A.set({ boss: true }); A.fx('boom'); shakeBy(.6); UI.boss(boss); }

/* ---------- damage ---------- */
function hurtEnemy(e, dmg, x, y, src) {
  if (e.dead || e.broken || e.t < 0) return; if (e.boss) { const k = e.armor(); if (k === 0) { A.fx('tink', x / F.w); burst(x, y, 3, COL.white, 18, .25, .2); return; } dmg *= k; }
  e.hp -= dmg; e.flash = min(1, e.flash + (e.boss ? .10 : .7)); if (src !== 'arc' && P.up.arc && rnd() < (P.up.arc > 2 ? .34 : .17)) arc(e, P.up.arc > 1 ? 4 : 2, dmg);
  if (e.hp <= 0) killEnemy(e, x, y); else A.fx('hit', x / F.w);
}
function arc(from, n, dmg) { let a = from; const seen = new Set([from]); for (let i = 0; i < n; i++) { let best = null, bd = 17; for (const e of E) if (!seen.has(e) && !e.dead && e.t > 0) { const d = hypot(e.x - a.x, e.y - a.y); if (d < bd) { bd = d; best = e; } } if (!best) break; seen.add(best); ARCS.push({ x1: a.x, y1: a.y, x2: best.x, y2: best.y, t: .16 }); hurtEnemy(best, dmg * .8, best.x, best.y, 'arc'); a = best; } }
const mult = () => min(8, 1 + floor(S.chain / 6)), vibeX = () => P.vibe > 0 ? 2 : 1;
function addScore(n) { S.score += round(n * (1 + .05 * grudge())); }
function killEnemy(e) {
  e.dead = true; if (e.boss) return startFinisher(e); S.kills++; W.kills++; const m0 = mult(); S.chain++; S.chainT = 3.2; S.bestChain = max(S.bestChain, S.chain); if (mult() > m0) UI.mult(mult());
  if (e.type === 'brood') hatch(e);
  const pts = e.pts * mult() * vibeX(); addScore(pts); const c = e.type === 'weaver' ? COL.violet : e.type === 'bulwark' ? COL.gold : COL.coral; boom(e.x, e.y, e.size, c); A.fx(e.size > 1.9 ? 'big' : 'kill', e.x / F.w, e.size); P.oc = min(1, P.oc + .012 * e.size + .008);
  if (e.size > 1.2) { R.shock(e.x, e.y, .25 + e.size * .24, 34); shakeBy(.07 * e.size); UI.pop(e.x, e.y, pts, e.size > 1.9); if (e.size > 1.9) G.stop = .05; } else if (mult() > 3) UI.pop(e.x, e.y, pts);
  for (let i = 0; i < ceil(e.size * 1.6); i++) item(e.x, e.y, 'data'); if (rnd() < (.012 + .02 * e.size) * (P.up.magnet ? 1.4 : 1) || S.dry > (P.weapon < 2 ? (G.li ? 18 : 7) : G.li ? 42 : 24)) { S.dry = 0; item(e.x, e.y, dropKind()); } else S.dry++;
}
function dropKind() { if (P.weapon < 2) return 'weapon'; const w = [P.weapon < 1.5 + G.wave / 3.5 ? 2.6 : P.weapon < 4 ? .6 : 0, 1.6, P.hull < P.maxHull ? 1.5 : .1, 1.7, 1.7, .75, .7]; let t = rnd() * w.reduce((a, b) => a + b); for (let i = 0; i < w.length; i++) if ((t -= w[i]) <= 0) return POWER[i].k; return 'shield'; }
function killBoss(b) {
  A.set({ boss: false }); boss = null; UI.boss(null); BEAMS = []; for (const q of EB) pop(q); EB = []; P.inv = 6; for (const e of E) if (!e.boss && !e.dead) later(rnd() * .9, () => !e.dead && killEnemy(e));
  E.push(Object.assign(b, { brain(e, dt) { e.y -= 1.2 * dt; e.rot += dt * .08; if (rnd() < dt * 11) { const x = e.x + rr(-8, 8), y = e.y + rr(-5, 5); boom(x, y, rr(.8, 2)); A.fx('kill', 0, 2); shakeBy(.1); } if (e.end !== undefined && (e.end -= dt) <= 0) { e.gone = true; finale(e); } }, end: 1.9, dead: false, dying: true, act: () => {} })); b.hp = 1e9; b.hit = () => []; G.stop = .22; A.fx('big');
}
function finale(b) {
  const p = b.pts * mult() * vibeX(); addScore(p); S.kills++; S.bosses++; for (let i = 0; i < 5; i++) later(i * .07, () => boom(b.x + rr(-6, 6), b.y + rr(-4, 4), 4)); boom(b.x, b.y, 6, COL.gold); burst(b.x, b.y, 420, COL.gold, 95, 1.9, .5, { b: 3.4, drag: 1.6, st: .05 }); burst(b.x, b.y, 220, COL.coral, 55, 2.6, .8, { b: 2.4, drag: 1.1 });
  R.shock(b.x, b.y, 2.6, 62); later(.18, () => R.shock(b.x, b.y, 1.8, 38)); R.env.flash = .75 * SET.flash; A.fx('boom'); shakeBy(1.3); UI.pop(b.x, b.y, p, true); G.slowmo = 1.1; S.earth = min(100, S.earth + 15); for (let i = 0; i < 46; i++) item(b.x + rr(-6, 6), b.y + rr(-5, 5), 'data', 30); item(b.x - 4, b.y, 'weapon'); item(b.x + 4, b.y, 'life');
}
function pop(q) { burst(q.x, q.y, 2, q.c, 12, .35, .3); if (rnd() < .22) item(q.x, q.y, 'data'); }
function item(x, y, k, sp = 12) { const a = rnd() * TAU, v = rr(.3, 1) * sp; ITEMS.push({ x, y, k, vx: cos(a) * v, vy: sin(a) * v + (k === 'data' ? 0 : 5), t: 0, a: rnd() * 6 }); }

function hurtPlayer(by) {
  if (P.inv > 0 || P.ghost > 0 || G.fin || P.dead || G.phase === 'bonus') return; if (P.shield > 0 || P.aegis) { if (P.aegis) { P.aegis = false; P.aegisT = P.up.aegis > 1 ? 10 : 18; } else P.shield = max(0, P.shield - 4); P.inv = 1; P.hitShield = 1; R.shock(P.x, P.y, .7, 40); A.fx('tink'); clearNear(9); return; }
  P.by = by; P.hull--; W.hurt++; S.hits++; P.inv = 2.4; if (P.weapon > 1 && G.li) P.weapon--; S.chain = floor(S.chain / 2); R.env.hit = 1; G.stop = .13; shakeBy(.9); A.fx('hurt'); boom(P.x, P.y, 1.6, COL.cyan, true); R.shock(P.x, P.y, 1.4, 46); clearNear(17); UI.dirty = true;
  if (P.hull <= 0) die(by); else if (P.hull === 1 && G.li && !G.mem?.taunt) { if (G.mem) G.mem.taunt = true; later(.4, () => say(pickOf(['One more.', 'I can see your engine burning.', 'Almost.']), 'smug', true)); }
}
function clearNear(r) { EB = EB.filter((q) => { if (hypot(q.x - P.x, q.y - P.y) < r) { burst(q.x, q.y, 2, q.c, 10, .3, .25); return false; } return true; }); }
function leak(e) { S.earth = max(0, S.earth - e.dmg * LV().leak); G.lv.earth = min(G.lv.earth, S.earth); S.leaks++; W.leaks++; const at = R.burnEarth(clamp(e.x * 1.1, -70, 70), e.dmg > 3 ? 1.2 : .7); burst(at.x, at.y, 26, COL.coral, 24, 1.1, 1.6, { z: at.z, b: 2.4 }); burst(at.x, at.y, 10, COL.gold, 8, 1.6, 3.2, { z: at.z, st: 0 }); A.fx('leak', e.x / F.w, 1); shakeBy(.16); UI.earthHit(); if (S.earth <= 0) die('earth'); }
function die(by) { if (P.dead || G.mode !== 'play') return; P.dead = true; S.by = by; S.why = by === 'earth' ? 'Earth has fallen.' : `${cap1(nameOf(by))} brought you down.`; RIVAL.died(by); resetAbility(); G.slowmo = 1.7; A.fx('boom'); A.set({ boss: false }); for (let i = 0; i < 6; i++) later(i * .12, () => boom(P.x + rr(-2, 2), P.y + rr(-2, 2), 2.4, COL.cyan, true)); burst(P.x, P.y, 260, COL.cyan, 70, 1.8, .4, { b: 3, st: .05 }); R.shock(P.x, P.y, 2.4, 50); R.env.flash = .6 * SET.flash; shakeBy(1.2); G.over = 2.6; }
function fireNova() { if (P.bombs <= 0 || nova || P.dead || G.mode !== 'play' || G.phase === 'bonus') return; P.bombs--; S.novas++; nova = { x: P.x, y: P.y, r: 0, hit: new Set() }; P.inv = max(P.inv, 1.6); A.fx('nova'); R.shock(P.x, P.y, 2.8, 74); R.env.flash = .5 * SET.flash; shakeBy(.9); burst(P.x, P.y, 200, COL.ice, 90, 1.1, .5, { b: 3, st: .05 }); }
function toggleOC() { if (P.ocOn) { P.ocOn = false; A.fx('slowOff'); } else if (P.oc > .2 && !P.dead && G.mode === 'play') { P.ocOn = true; W.oc++; A.fx('slowOn'); R.shock(P.x, P.y, .8, 80); } }

function takePower(k) {
  const p = POWER.find((q) => q.k === k); UI.pop(P.x, P.y + 3, p.n, false, p.c); burst(P.x, P.y, 40, p.c, 30, .8, .4, { b: 3 }); R.shock(P.x, P.y, .5, 40); addScore(200 * mult()); A.fx(k === 'vibe' ? 'vibe' : 'power');
  if (k === 'weapon') P.weapon = min(4, P.weapon + 1); if (k === 'shield') P.shield = 10; if (k === 'life') { if (P.hull < P.maxHull) P.hull++; else S.earth = min(100, S.earth + 10); } if (k === 'rapid') P.rapid = 10; if (k === 'triple') P.triple = 10; if (k === 'nova') P.bombs++;
  if (k === 'vibe') { P.vibe = 9; P.oc = 1; R.env.flash = .6 * SET.flash; R.shock(P.x, P.y, 2, 80); for (const q of EB) { burst(q.x, q.y, 2, [rnd(), rnd(), 1], 14, .5, .4); item(q.x, q.y, 'data'); } EB = []; for (const e of E) if (!e.boss && !e.dead && e.t > 0) hurtEnemy(e, 14 * hpScale(), e.x, e.y, 'arc'); }
}

/* ---------- run flow ---------- */
function newRun(level = 1) {
  Object.assign(P, { x: 0, y: -F.h * .55, vx: 0, vy: 0, hull: 3, maxHull: 3, bombs: 2, weapon: 1, rapid: 0, triple: 0, shield: 0, vibe: 0, inv: 2, oc: .35, ocOn: false, up: {}, cd: 0, mcd: 0, dead: false, aegis: false, aegisT: 0, bank: 0, pitch: 0, hitShield: 0, side: 1 });
  S = { score: 0, kills: 0, chain: 0, chainT: 0, bestChain: 0, earth: 100, leaks: 0, hits: 0, grazes: 0, novas: 0, bosses: 0, shots: 0, landed: 0, time: 0, loop: 0, dry: 0, demo: G.demo };
  E = []; EB = []; PB = []; ITEMS = []; BEAMS = []; DEBRIS = []; MISS = []; ARCS = []; DEFER = []; nova = portal = boss = null; mut = {}; lastMut = []; R.clearFires(); G.slowmo = 0; G.over = 0; G.stop = 0; A.set({ boss: false, vibe: false, slow: 1 }); A.resetCombo(); UI.boss(null); clearHazards(); const kit = loadout(level); if (kit) Object.assign(P, { up: { ...kit.up }, weapon: kit.weapon, maxHull: kit.maxHull, hull: kit.maxHull, bombs: max(2, kit.bombs) }); else P.shield = 8; P.maxHull = ship().hull + (P.up.hull || 0); P.hull = P.maxHull; resetAbility(); endEvent(); P.face = 0; RIVAL.begin(); G.mode = 'play'; startWave((level - 1) * PER + 1); UI.show('hud');
}
function startWave(n) {
  G.wave = n; G.level = floor((n - 1) / PER) + 1; G.sub = (n - 1) % PER + 1; G.li = (G.level - 1) % 8; S.loop = floor((G.level - 1) / 8); G.th = 1 + G.li * 2.6 + (G.sub - 1) * .7 + S.loop * 14; // th is the overall threat, 1 to about 21
  W = { t: 0, left: 0, right: 0, shots: 0, hits: 0, dist: 0, ySum: 0, hurt: 0, kills: 0, leaks: 0, oc: 0 }; R.setSector(G.li); A.set({ sector: G.li }); G.phase = 'intro'; G.pt = 0; HZ = {}; const L = LV(), isBoss = G.sub === PER;
  if (G.sub === 1) { S.earth = 100; P.hull = P.maxHull; P.dead = false; clearHazards(); G.lv = { hits: S.hits, score: S.score, earth: 100 }; if (!S.demo && !S.loop) { SAVE.open = max(SAVE.open, G.li + 1); SAVE.cp[G.li + 1] = { up: { ...P.up }, weapon: P.weapon, maxHull: P.maxHull, bombs: P.bombs }; keepSave(); } }
  script = isBoss ? [] : writeWave(); G.src = ''; const nem = !isBoss && G.li && G.sub > 1 && RIVAL.nemesis(); if (nem) for (const at of [3, 13]) script.push([at, () => Q[nem.squad](nem.type === 'mite' ? 8 : nem.type === 'drone' ? 5 : 1 + floor(G.li / 4))]); script.sort((a, b) => a[0] - b[0]); if (P.up.aegis) P.aegis = true;
  if (isBoss) { UI.warn(BOSS.find((q) => q.name === L.boss)); A.fx('warn'); } else if (G.sub === 1) UI.card(G.level, L.n, L.hint); else UI.banner(`Wave ${G.sub}`, ''); later(isBoss ? 2.4 : G.sub === 1 ? 3.4 : 1.3, () => { const m = RIVAL.line(); say(m || L.say[G.sub - 1], m ? 'smug' : isBoss ? 'angry' : 'cold', G.sub === 1); });
}
function waveClear() {
  G.phase = 'clear'; G.pt = 0; const bonus = (W.leaks ? 0 : 1000 * G.wave) + (W.hurt ? 0 : 500 * G.wave); addScore(bonus); S.earth = min(100, S.earth + (G.li ? 4 : 8)); A.fx('clear');
  UI.banner('Wave clear', !W.leaks && !W.hurt ? `Flawless defence. +${bonus.toLocaleString('en')}` : !W.leaks ? `No leaks. +${bonus.toLocaleString('en')}` : !W.hurt ? `No hits taken. +${bonus.toLocaleString('en')}` : `${W.leaks} got through to Earth.`); for (const i of ITEMS) i.pull = true;
}
function report() { // choose the strongest reading of the wave just played, and avoid repeating the last two
  mut = {}; const r = READS.filter((q) => G.li || !['snipe', 'divers', 'evade'].includes(q.id)).map((q) => [q.s() * (q.id === lastMut[0] ? .1 : q.id === lastMut[1] ? .45 : 1), q]).sort((a, b) => b[0] - a[0])[0][1]; const lines = r.t(); mut.id = r.id; lastMut = [r.id, lastMut[0]]; return lines; }
function draft() { const pool = Object.keys(UP).filter((k) => (P.up[k] || 0) < UP[k].max).sort(() => rnd() - .5).slice(0, 3); const boss5 = G.sub === PER; const lines = boss5 ? (mut = {}, [`You broke ${LV().boss}.`, 'I am rebuilding. So should you.']) : report();
  if (!pool.length) return startWave(G.wave + 1); G.mode = 'upgrade'; ptr.fire = false; UI.draft(lines, pool.map((k) => ({ k, n: UP[k].n, lv: (P.up[k] || 0) + 1, max: UP[k].max, d: UP[k].d[P.up[k] || 0] }))); }
function choose(k) { if (G.mode !== 'upgrade') return; const l = P.up[k] = (P.up[k] || 0) + 1; if (k === 'hull') { P.maxHull++; P.hull = P.maxHull; } if (k === 'nova') P.bombs += l > 2 ? 3 : 2; if (k === 'aegis') P.aegis = true; A.fx('pick'); G.mode = 'play'; UI.show('hud'); R.shock(P.x, P.y, .8, 50); burst(P.x, P.y, 60, COL.cyan, 34, .9, .4, { b: 3 }); P.inv = 1.5; startWave(G.wave + 1); }
function endRun(win) { G.mode = 'over'; P.ocOn = false; A.set({ slow: 1, vibe: false }); UI.over(win); }

function director(dt) {
  G.pt += dt; W.t += dt; S.time += dt;
  if (G.phase === 'intro') { if (G.pt > (G.sub === 1 ? 3.5 : G.sub === PER ? 2.6 : 1.5)) { G.phase = 'fight'; G.pt = 0; if (G.sub === PER) startBoss(); } }
  else if (G.phase === 'fight') { if (G.sub < PER) { while (script.length && script[0][0] <= G.pt) script.shift()[1](); if (script.length && !E.length && script[0][0] - G.pt > .5) G.pt = script[0][0] - .5; if (!script.length && !E.length) waveClear(); } else if (!E.length && !boss && G.pt > 3 && !DEFER.length) waveClear(); }
  else if (G.phase === 'clear') { if (G.pt > 2.3) { if (G.wave % LAST_WAVE === 0) levelDone(); else if (G.sub === PER) { G.phase = 'portal'; G.pt = 0; portal = { x: 0, y: F.h * .35, t: 0 }; A.fx('power'); UI.banner('Vibeverse portal', 'Fly in'); } else if (G.sub === 2) startEvent(); else draft(); } }
  else if (G.phase === 'event') stepEvent(dt);
  else if (G.phase === 'after') { if (G.pt > 1.7) draft(); }
  else if (G.phase === 'portal') { portal.t += dt; const d = hypot(P.x - portal.x, P.y - portal.y); const pull = 5 + G.pt * 3.5; P.x += (portal.x - P.x) / max(d, 1) * pull * dt; P.y += (portal.y - P.y) / max(d, 1) * pull * dt; if (d < 5) { portal = null; G.phase = 'bonus'; G.pt = 0; A.fx('warp'); R.shock(P.x, P.y, 2.4, 60); R.env.flash = .7 * SET.flash; UI.banner('Hyperspace', 'Grab everything'); G.bi = 0; R.setSector(G.level % 8); clearHazards(); } }
  else if (G.phase === 'bonus') { R.env.warp = damp(R.env.warp, G.pt < 8.2 ? 1 : 0, 2.2, dt); P.inv = 1; G.bi -= dt; if (G.bi <= 0 && G.pt < 7.6) { G.bi = .075; const x = sin(G.pt * 1.7) * F.w * .55 + sin(G.pt * 3.9) * F.w * .2; for (const o of [-1.4, 1.4]) ITEMS.push({ x: x + o, y: F.h + 3, k: 'data', vx: 0, vy: -30, t: 0, a: 0, rail: true }); if (rnd() < .012) ITEMS.push({ x, y: F.h + 3, k: dropKind(), vx: 0, vy: -26, t: 0, a: 0, rail: true }); } if (G.pt > 9.6) { R.env.warp = 0; levelDone(); } }
}

/* ---------- player ---------- */
function readPad() { const g = navigator.getGamepads && [...navigator.getGamepads()].find(Boolean); if (!g) return null; const b = (i) => g.buttons[i]?.pressed, dz = (v) => abs(v) > .16 ? v : 0; const edge = (n, v) => { const was = padBtn[n]; padBtn[n] = v; return v && !was; };
  if (edge('oc', b(4) || b(5) || b(2))) toggleOC(); if (edge('nova', b(1) || b(3))) fireNova(); P.padAb = b(6); if (edge('start', b(9))) UI.pauseKey(); return { x: dz(g.axes[0]) + (b(15) ? 1 : 0) - (b(14) ? 1 : 0), y: -dz(g.axes[1]) + (b(12) ? 1 : 0) - (b(13) ? 1 : 0), fire: b(0) || b(7) }; }
function movePlayer(dt) {
  let ax = 0, ay = 0, fire = SET.auto || keys.Space || ptr.fire; const pad = readPad(), ox = P.x, oy = P.y;
  if (keys.ArrowLeft || keys.KeyA) ax--; if (keys.ArrowRight || keys.KeyD) ax++; if (keys.ArrowUp || keys.KeyW) ay++; if (keys.ArrowDown || keys.KeyS) ay--; if (pad) { ax += pad.x; ay += pad.y; fire = fire || pad.fire; }
  const spd = 46 * ship().speed * (P.ach > 0 && G.ship === 'anvil' ? .62 : 1); if (G.demo) { const m = botMove(); ax = m[0]; ay = m[1]; fire = true; }
  const l = hypot(ax, ay); if (l > .01) { ptr.moved = -9; const k = min(1, l) / l; P.vx = damp(P.vx, ax * k * spd, 13, dt); P.vy = damp(P.vy, ay * k * spd, 13, dt); }
  else if (ptr.touch && (ptr.dx || ptr.dy)) { const far = hypot(ptr.dx, ptr.dy), lim = min(1, spd * 2.6 * dt / max(far, .001)); ptr.dx *= lim; ptr.dy *= lim; P.x += ptr.dx; P.y += ptr.dy; P.vx = damp(P.vx, clamp(ptr.dx / max(dt, .001), -60, 60), 14, dt); P.vy = 0; ptr.dx = ptr.dy = 0; }
  else if (!ptr.touch && G.real - ptr.moved < 60 && ptr.on) { const [wx, wy] = R.toWorld(ptr.x, ptr.y); const dx = wx - P.x, dy = wy - P.y, d = hypot(dx, dy), v = min(spd * 1.45, d * 13); P.vx = damp(P.vx, d > .02 ? dx / d * v : 0, 22, dt); P.vy = damp(P.vy, d > .02 ? dy / d * v : 0, 22, dt); }
  else { P.vx = damp(P.vx, 0, 13, dt); P.vy = damp(P.vy, 0, 13, dt); }
  if (!ptr.touch || l > .01) { P.x += P.vx * dt; P.y += P.vy * dt; } P.x = clamp(P.x, -F.w + 2, F.w - 2); P.y = clamp(P.y, -F.h + 6, F.h - 3);
  P.bank = damp(P.bank, clamp(P.vx / 42, -1.1, 1.1), 9, dt); P.pitch = damp(P.pitch, clamp(P.vy / 60, -.5, .5), 8, dt); W.dist += hypot(P.x - ox, P.y - oy); W[P.x < 0 ? 'left' : 'right'] += dt; W.ySum += P.y * dt; return fire;
}
function pshot(x, y, a, dmg, o = {}) { PB.push({ x, y, vx: cos(a) * 98, vy: sin(a) * 98, d: dmg * ship().dmg, n: P.up.pierce ? (P.up.pierce > 1 ? 3 : 1) : 0, last: null, crit: rnd() < (P.up.crit || 0) * .12, s: o.s || 1 }); }
function shootPlayer(dt) {
  P.cd -= dt; if (P.cd > 0) return; const rate = 8.2 * ship().rate * (1 + .18 * (P.up.rate || 0)) * (P.rapid > 0 ? 1.7 : 1) * (P.vibe > 0 ? 1.35 : 1); P.cd = max(P.cd + 1 / rate, 0); const u = PI / 2, w = P.weapon, y = P.y + 2;
  const g = [[0, 0, 1.15]]; if (w >= 2) g.splice(0, 1, [-1.55, 0, 1], [1.55, 0, 1]); if (w >= 3) g.push([0, 0, 1.2]); if (w >= 4) g.push([-2.6, .07, .8], [2.6, -.07, .8]); if (P.triple > 0) g.push([-1.2, .24, .9], [1.2, -.24, .9], [-1.2, .13, .7], [1.2, -.13, .7]);
  for (const [dx, a, d] of g) { pshot(P.x + dx, y - abs(dx) * .7, u + a, d); W.shots++; S.shots++; } if (P.up.wing) for (let i = 0; i < P.up.wing; i++) { const [wx, wy] = wingPos(i); pshot(wx, wy + 1, u, .75, { s: .8 }); }
  A.fx('shoot', P.x / F.w * .6, w); G.muzzle = 1;
}
const wingPos = (i) => { const s = i ? -1 : 1; return [P.x + s * (5.4 + sin(G.t * 2 + i) * .5) - P.vx * .03, P.y - 1.8 + sin(G.t * 2.6 + i * 2) * .5]; };
const target = (x, y, used) => { let b = null, bd = 1e9; for (const e of E) { if (e.dead || e.dying || e.t < 0 || e.y > F.h + 2) continue; const d = hypot(e.x - x, e.y - y) + (used && used.has(e) ? 40 : 0) - (e.boss ? 6 : 0); if (d < bd) { bd = d; b = e; } } return b; };

function botMove() { // autopilot for ?demo and for play-testing: dodge first, then line up a shot
  let best = -1e9, out = [0, 0]; const t = target(P.x, P.y); for (let i = 0; i < 17; i++) { const a = i * TAU / 16, m = i === 16 ? 0 : 1, dx = cos(a) * m, dy = sin(a) * m; let s = 0;
    for (const h of [.10, .22, .38]) { const x = clamp(P.x + dx * 40 * h, -F.w + 2, F.w - 2), y = clamp(P.y + dy * 40 * h, -F.h + 3, F.h - 3); for (const q of EB) { const d = hypot(q.x + q.vx * h - x, q.y + q.vy * h - y); if (d < 3.4) s -= (3.4 - d) * 9; } for (const e of E) { const d = hypot(e.x + e.vx * h - x, e.y + e.vy * h - y); if (d < e.r + 4) s -= 25; } for (const b of BEAMS) if (beamDist(b, x, y) < 3) s -= 40; }
    const x = clamp(P.x + dx * 9, -F.w, F.w), y = clamp(P.y + dy * 9, -F.h, F.h); s -= abs(y + F.h * .55) * .35; if (t) s -= abs(x - t.x) * .5; for (const it of ITEMS) if (it.k !== 'data') s -= hypot(it.x - x, it.y - y) * .25; if (portal) s -= hypot(portal.x - x, portal.y - y) * 3; if (s > best) { best = s; out = [dx, dy]; } }
  if (P.hull <= 1 && EB.length > 40 && P.bombs && rnd() < .02) fireNova(); if (P.oc > .95 && !P.ocOn && EB.length > 30) toggleOC(); return out; }

const beamDist = (b, x, y) => { const ex = b.e.x + b.dx, ey = b.e.y + b.dy, c = cos(b.a), s = sin(b.a), px = x - ex, py = y - ey, t = px * c + py * s; return t < 0 ? 99 : abs(-px * s + py * c); };

/* ---------- one simulation step ---------- */
function step(dtReal) {
  let k = 1; if (G.stop > 0) { G.stop -= dtReal; k = .04; } if (G.slowmo > 0) { G.slowmo -= dtReal; k = min(k, .28); } if (G.fin) k = .05;
  const drain = 1 / (3.6 * (1 + .35 * (P.up.cap || 0))); if (P.ocOn) { P.oc -= dtReal * drain * k; if (P.oc <= 0) { P.oc = 0; toggleOC(); } } G.slow = damp(G.slow, P.ocOn ? .28 : 1, 10, dtReal);
  const dt = dtReal * k * G.slow, pdt = dtReal * k * mixf(1, G.slow, .2); G.t += dt; R.begin(dt); if (G.mode !== 'play') return dt;
  if (G.fin) stepFinisher(dtReal); if (G.mode !== 'play') return dt;
  for (let i = DEFER.length; i--;) if (DEFER[i] && (DEFER[i].t -= dt) <= 0) DEFER.splice(i, 1)[0].f();
  if (P.dead) { G.over -= dtReal; if (G.over <= 0) return endRun(false), dt; } else director(dt); if (G.mode !== 'play') return dt;
  for (const t of ['rapid', 'triple', 'shield', 'vibe', 'inv']) P[t] = max(0, P[t] - dt); P.hitShield = max(0, P.hitShield - dt * 3); if (S.chainT > 0 && (S.chainT -= dt) <= 0) { S.chain = 0; A.resetCombo(); UI.mult(1); }
  if (P.up.aegis && !P.aegis && (P.aegisT -= dt) <= 0) { P.aegis = true; A.fx('power'); }
  if (!P.dead) {
    const fire = !G.fin && movePlayer(pdt); if (!G.fin) ability(dt, pdt); if (fire && G.phase !== 'bonus' && !(G.ship === 'anvil' && (P.ach > 0 || P.beam > 0))) shootPlayer(pdt); G.muzzle = max(0, (G.muzzle || 0) - pdt * 14);
    for (const s of [-1, 1]) if (rnd() < pdt * 70) R.particle(P.x + s * .72 * cos(P.bank), P.y - 2.6, 0, P.vx * .15 + rr(-1, 1), -20 + rr(-6, 2), 0, .34, .34, P.vibe > 0 ? [rnd(), rnd(), 1] : COL.cyan, 1.7, 2, .02);
    if (P.up.missiles) { P.mcd -= pdt; if (P.mcd <= 0 && target(P.x, P.y)) { P.mcd = P.up.missiles > 2 ? 1.1 : 1.4; const used = new Set(); for (let i = 0; i < P.up.missiles * 2; i++) { const s = i % 2 ? 1 : -1, t = target(P.x, P.y, used); used.add(t); MISS.push({ x: P.x + s * 2, y: P.y, a: PI / 2 + s * rr(1.1, 1.8), v: 24, t: 0, tg: t }); } A.fx('missile', P.x / F.w); } }
  }
  hazards(dt);
  // player shots
  for (const b of PB) { b.x += b.vx * dt; b.y += b.vy * dt; if (b.y > F.h + 4 || abs(b.x) > F.w + 6) { b.x = 1e4; continue; } if (ROCKS.length && rockHit(b)) { b.x = 1e4; W.hits++; S.landed++; continue; } if (boss && !boss.dying) { if (boss.block && boss.block(b.x, b.y)) { A.fx('tink', b.x / F.w); burst(b.x, b.y, 3, COL.gold, 20, .25, .2); b.x = 1e4; continue; } if (boss.decoy && boss.decoy(b.x, b.y)) { A.fx('tink', b.x / F.w); burst(b.x, b.y, 2, COL.violet, 14, .25, .25); b.x = 1e4; continue; } }
    for (const e of E) { if (e.dead || e.t < 0 || e === b.last) continue; let h = false; let hm = 1; if (e.boss) { for (const c of e.hit()) if (hypot(b.x - c[0], b.y - c[1]) < c[2]) { h = true; hm = c[3] || 1; break; } } else h = abs(b.x - e.x) < e.r + .5 && abs(b.y - e.y) < e.r + 1.2; if (!h) continue; W.hits++; S.landed++; hurtEnemy(e, b.d * hm * (b.crit ? 3 : 1), b.x, b.y); burst(b.x, b.y, b.crit ? 8 : 3, b.crit ? COL.gold : COL.ice, b.crit ? 32 : 22, .26, .22, { vy: 6 }); if (b.n-- > 0) b.last = e; else { b.x = 1e4; break; } } }
  PB = PB.filter((b) => b.x < 9e3);
  for (const m of MISS) { m.t += dt; if (!m.tg || m.tg.dead || m.tg.dying) m.tg = target(m.x, m.y); if (m.tg) { let d = atan2(m.tg.y - m.y, m.tg.x - m.x) - m.a; d = atan2(sin(d), cos(d)); m.a += clamp(d, -1, 1) * min(1, 3 + m.t * 9) * dt * 4; } m.v = min(66, m.v + 70 * dt); m.x += cos(m.a) * m.v * dt; m.y += sin(m.a) * m.v * dt; if (rnd() < dt * 60) R.particle(m.x, m.y, 0, 0, 0, 0, .4, .32, COL.cyan, 1.2, 1, 0); if (m.t > 4) m.x = 1e4;
    else if (m.tg && hypot(m.x - m.tg.x, m.y - m.tg.y) < m.tg.r + .8) { hurtEnemy(m.tg, m.d || 3.4, m.x, m.y, 'arc'); burst(m.x, m.y, 14, COL.cyan, 26, .4, .4, { b: 3 }); G.flashes.push({ x: m.x, y: m.y, s: 2.6, t: 0, d: .16, c: COL.cyan }); m.x = 1e4; } } MISS = MISS.filter((m) => m.x < 9e3);
  // enemies
  for (const e of E) { e.t += dt; e.flash = max(0, e.flash - dt * 7); if (e.t < 0) continue; if (e.broken) continue; const ox = e.x, oy = e.y; G.src = e.type; e.brain(e, dt); if (e.gone || e.dead) continue;
    if (mut.id === 'evade' && e.type === 'drone' && !e.dv) { for (const b of PB) if (b.y < e.y && e.y - b.y < 15 && abs(b.x - e.x) < 2) { e.dodge = damp(e.dodge, (e.x >= b.x ? 1 : -1) * 3.6, 9, dt); break; } e.dodge = damp(e.dodge, 0, 1.4, dt); e.x += e.dodge * dt * 5; }
    if (dt > 0) { e.vx = e.brain === B.dive || e.brain === B.hunt ? e.vx : (e.x - ox) / dt; if (e.brain !== B.form && e.brain !== B.dive && e.brain !== B.hunt) e.vy = (e.y - oy) / dt; }
    if (!e.part && !e.boss && (e.y < -F.h - 4)) { e.dead = true; leak(e); } else if (e.brain === B.flank && e.x * e.side < -F.w - 6) e.dead = true;
    if (!P.dead && !e.dead && !e.dying) { let d; if (e.boss) d = min(99, ...e.hit().map((c) => hypot(P.x - c[0], P.y - c[1]) - c[2])); else d = hypot(P.x - e.x, P.y - e.y) - e.r; if (d < .9) { hurtPlayer(e.type); if (!e.boss && !e.part) hurtEnemy(e, 20, e.x, e.y, 'arc'); } } }
  E = E.filter((e) => !(e.gone || (e.dead && !e.dying)));
  // enemy shots, with graze
  for (const q of EB) { q.t += dt; q.x += q.vx * dt; q.y += q.vy * dt; if (abs(q.x) > F.w + 4 || abs(q.y) > F.h + 5) { q.x = 1e4; continue; } if (P.dead) continue; const d = hypot(q.x - P.x, q.y - P.y); if (d < q.r + .42) { q.x = 1e4; hurtPlayer(q.by); if (G.mode !== 'play') break; } else if (d < 3.1 && !q.g) { q.g = true; S.grazes++; addScore(20 * mult() * vibeX()); if (!P.ocOn) P.oc = min(1, P.oc + .026); A.fx('graze', q.x / F.w); burst((q.x + P.x) / 2, (q.y + P.y) / 2, 4, COL.ice, 18, .3, .18, { b: 3 }); } } EB = EB.filter((q) => q.x < 9e3);
  for (const b of BEAMS) { b.t += dt; if (b.e.dead || b.e.dying || (b.zig && G.phase !== 'fight' && G.phase !== 'event') || (b.e.hp !== undefined && b.e.hp <= 0)) { b.t = 99; continue; } if (b.t > b.tele * .75) b.a += b.spin * dt; if (b.t >= b.tele && !b.on) { b.on = true; A.fx(b.zig ? 'zap' : 'beam', b.e.x / F.w); shakeBy(.12); } if (b.on && !P.dead && beamDist(b, P.x, P.y) < b.w * .62 + .35) hurtPlayer(b.by); } BEAMS = BEAMS.filter((b) => b.t < b.tele + b.dur);
  if (P.up.blades && !P.dead) { const n = [0, 2, 3, 5][P.up.blades], rad = P.up.blades > 2 ? 7 : 5.2; P.bl = Array.from({ length: n }, (_, i) => { const a = G.t * 3.6 + i * TAU / n; return [P.x + cos(a) * rad, P.y + sin(a) * rad, a]; }); for (const [x, y] of P.bl) { for (const q of EB) if (hypot(q.x - x, q.y - y) < 1.5) { burst(q.x, q.y, 3, COL.cyan, 14, .25, .25); q.x = 1e4; } for (const e of E) if (!e.dead && e.t > 0 && !e.dying && hypot(e.x - x, e.y - y) < e.r + 1) hurtEnemy(e, 16 * dt, x, y, 'arc'); } EB = EB.filter((q) => q.x < 9e3); } else P.bl = null;
  if (nova) { nova.r += 78 * dt; const dm = 34 * (1 + .5 * (P.up.nova || 0)); EB = EB.filter((q) => { if (hypot(q.x - nova.x, q.y - nova.y) < nova.r) { pop(q); return false; } return true; }); for (const e of [...E]) if (!nova.hit.has(e) && !e.dead && !e.dying && e.t > 0 && hypot(e.x - nova.x, e.y - nova.y) < nova.r + e.r) { nova.hit.add(e); hurtEnemy(e, dm * (e.boss ? 1.6 : 1), e.x, e.y, 'arc'); } if (nova.r > 110) nova = null; }
  // pick-ups
  const reach = (P.up.magnet > 1 ? 200 : P.up.magnet ? 24 : 12); for (const i of ITEMS) { i.t += dt; i.a += dt * 3; const d = hypot(P.x - i.x, P.y - i.y), data = i.k === 'data'; if (!P.dead && (i.pull || (d < (data ? reach : 7)) && i.t > .3)) { const v = i.pull ? 70 : 46; i.vx = damp(i.vx, (P.x - i.x) / d * v, 8, dt); i.vy = damp(i.vy, (P.y - i.y) / d * v, 8, dt); } else if (!i.rail) { i.vx = damp(i.vx, 0, 2, dt); i.vy = damp(i.vy, data ? -5 : -6.5, 1.6, dt); if (abs(i.x) > F.w - 2) i.vx = -sign(i.x) * 5; }
    i.x += i.vx * dt; i.y += i.vy * dt; if (!P.dead && d < (data ? 2 : 3)) { if (data) { addScore(25 * mult() * vibeX()); if (!P.ocOn) P.oc = min(1, P.oc + .004); A.fx('shard', i.x / F.w); burst(i.x, i.y, 2, COL.gold, 9, .25, .2); } else takePower(i.k); i.y = -1e4; } } ITEMS = ITEMS.filter((i) => i.y > -F.h - 6);
  for (const d of DEBRIS) { d.t += dt; d.x += d.vx * dt; d.y += d.vy * dt; d.z += d.vz * dt; d.a += d.va * dt; d.b += d.va * .7 * dt; if (rnd() < dt * 9) R.particle(d.x, d.y, d.z, 0, 0, 0, .5, .3, COL.gold, 1, 1, 0); } DEBRIS = DEBRIS.filter((d) => d.t < d.d); for (const f of G.flashes) f.t += dt; G.flashes = G.flashes.filter((f) => f.t < f.d); for (const a of ARCS) a.t -= dt; ARCS = ARCS.filter((a) => a.t > 0);
  return dt;
}

/* ---------- drawing ---------- */
G.flashes = [];
function draw(dt) {
  const t = G.t, beat = A.beat, play = G.mode !== 'title';
  if (!P.dead && (!P.inv || G.phase === 'bonus' || floor(G.real * 16) % 3 || G.mode !== 'play')) { const x = P.x, y = P.y, pw = P.bank || 0; drawShip(x, y, (P.pitch || 0) * .5, pw * .85, -pw * .12, (P.ocOn ? 1 : 0) + (G.muzzle || 0) * .3, play, t); if (G.muzzle > 0) R.sprite('glow', x, y + 3, 2.2, 2.6, 0, COL.ice, G.muzzle * .6); if (P.ocOn || S.showCore) R.sprite('orb', x, y, .5, .5, 0, COL.cyan, .95, 0, 1.2);
    if (!G.fin && (P.shield > 0 || P.aegis || P.hitShield > 0)) { const low = P.shield > 0 && P.shield < 2 && floor(t * 8) % 2; if (!low) R.sprite('hex', x, y, 4.6 + P.hitShield, 4.6 + P.hitShield, t * .3, P.aegis && !P.shield ? COL.cyan : [.3, .5, 1], .85, P.hitShield, .6); }
    if (play && P.up?.wing) for (let i = 0; i < P.up.wing; i++) { const [wx, wy] = wingPos(i); R.model('wing', wx, wy, 0, 0, pw, 0, 1); R.sprite('flame', wx, wy - 1.5, .3, .9, 0, COL.cyan); } if (P.bl && !G.fin) for (const [bx, by, a] of P.bl) { R.model('blade', bx, by, 0, 0, 0, a, 1.2); R.sprite('glow', bx, by, 2.4, 2.4, 0, COL.cyan, .4); } }
  drawHazards(dt); if (ev && G.phase === 'event') ev.draw?.(t); drawFinisher(t);
  for (const e of E) { if (e.t < 0) continue; if (e.boss) { drawBoss(e, t, beat); continue; } R.model(e.type, e.x, e.y, e.z || 0, 0, e.type === 'weaver' || e.type === 'mite' ? 0 : -e.bank * .8, e.rot, e.s, e.flash, beat * .5 + e.flash, (e.hid || 0) * .97); if (e.hid > .4) continue; if (e.type !== 'brood' && e.type !== 'mite' && e.type !== 'turret' && e.type !== 'weaver') { const bx = cos(e.rot - PI / 2), by = sin(e.rot - PI / 2); R.sprite('flame', e.x + bx * 2.0, e.y + by * 2.0, .42, 1.1 + rnd() * .3, e.rot, e.type === 'bulwark' ? COL.gold : COL.coral, .8); } R.sprite('glow', e.x, e.y, e.r * 2, e.r * 2, 0, e.type === 'weaver' ? COL.violet : COL.coral, .16 + beat * .1, 0, .5); if (e.max > 20 && e.hp < e.max) bar(e.x, e.y + e.r + 1.6, 2.6, e.hp / e.max); }
  for (const b of PB) R.sprite('bolt', b.x, b.y, (b.crit ? .62 : .42) * b.s, (b.crit ? 2.5 : 1.9) * b.s, atan2(-b.vx, b.vy), b.crit ? COL.gold : P.vibe > 0 ? [.5 + .5 * sin(b.y * .2), .5 + .5 * sin(b.y * .2 + 2.1), .5 + .5 * sin(b.y * .2 + 4.2)] : COL.cyan);
  for (const m of MISS) { R.model('missile', m.x, m.y, 0, 0, 0, m.a - PI / 2, 1.1); R.sprite('flame', m.x - cos(m.a) * 1.1, m.y - sin(m.a) * 1.1, .24, .7, m.a - PI / 2, COL.cyan); }
  for (const b of BEAMS) { const x = b.e.x + b.dx, y = b.e.y + b.dy, x2 = x + cos(b.a) * b.len, y2 = y + sin(b.a) * b.len; if (!b.on) { const k = b.t / b.tele; if (b.col) R.line('glow', x, y * 1.6, x, -y * 1.6, b.col * 1.25, b.c, .15 + k * .4); R.line('tele', x, y, x2, y2, .5, b.c, .35 + k * .65); R.sprite('glow', x, y, 1 + k * 3.4, 1 + k * 3.4, 0, b.c, k); if (rnd() < .5) { const a = rnd() * TAU; R.particle(x + cos(a) * 5, y + sin(a) * 5, 0, -cos(a) * 14, -sin(a) * 14, 0, .34, .24, b.c, 2, 0, .03); } } else if (b.zig) { let px = x, py = y; const n = 13; for (let i = 1; i <= n; i++) { const q = i / n, j = i < n ? 2.2 : 0, nx = mixf(x, x + cos(b.a) * 90, q) + rr(-j, j), ny = mixf(y, y + sin(b.a) * 90, q) + rr(-j, j); R.line('beam', px, py, nx, ny, .9, b.c, 1.2); if (rnd() < .12) R.line('beam', nx, ny, nx + rr(-9, 9), ny - rr(2, 9), .35, b.c, .8); px = nx; py = ny; } R.env.flash = max(R.env.flash, .07 * SET.flash); } else { const k = min(1, (b.t - b.tele) * 12, (b.tele + b.dur - b.t) * 9); R.line('beam', x, y, x2, y2, b.w * 1.7 * max(.05, k), b.c, 1); R.sprite('glow', x, y, 5, 5, 0, b.c, 1.3 * k); } }
  for (const q of EB) { const g = min(1, .4 + q.t * 7) * (1 + .1 * beat); R.sprite('orb', q.x, q.y, q.w * g, q.h * g, atan2(-q.vx, q.vy), q.c, 1, 0, .3); }
  for (const i of ITEMS) { if (i.k === 'data') R.sprite('shard', i.x, i.y, .42, .68, i.a, COL.gold, 1.05); else { const n = POWER.findIndex((p) => p.k === i.k), c = i.k === 'vibe' ? [.5 + .5 * sin(t * 6), .5 + .5 * sin(t * 6 + 2.1), .5 + .5 * sin(t * 6 + 4.2)] : POWER[n].c, s = 1.9 + .12 * sin(t * 6); R.sprite('glow', i.x, i.y, 5, 5, 0, c, .45); R.sprite('icon', i.x, i.y, s, s, 0, c, 1, n); } }
  for (const a of ARCS) { let x = a.x1, y = a.y1; const n = 6; for (let i = 1; i <= n; i++) { const k = i / n, j = i < n ? 1.5 : 0, nx = mixf(a.x1, a.x2, k) + rr(-j, j), ny = mixf(a.y1, a.y2, k) + rr(-j, j); R.line('beam', x, y, nx, ny, .34, COL.ice, a.t * 6); x = nx; y = ny; } }
  if (nova) { R.sprite('ring', nova.x, nova.y, nova.r, nova.r, 0, COL.ice, 1.5 * (1 - nova.r / 115), .16); R.sprite('ring', nova.x, nova.y, nova.r * .86, nova.r * .86, 0, COL.cyan, .8 * (1 - nova.r / 115), .3); }
  if (portal) { const g = min(1, portal.t * 1.6); for (let i = 0; i < 6; i++) R.sprite('ring', portal.x, portal.y, (6.6 - i * .85) * g, (7.4 - i * .95) * g, t * (1 + i * .4), i % 2 ? COL.pink : COL.cyan, 1.1, .18); R.sprite('glow', portal.x, portal.y, 15 * g, 15 * g, 0, COL.violet, .8); for (let i = 0; i < 2; i++) { const a = rnd() * TAU; R.particle(portal.x + cos(a) * 13, portal.y + sin(a) * 13, 0, -cos(a) * 18 - sin(a) * 14, -sin(a) * 18 + cos(a) * 14, 0, .7, .32, i ? COL.pink : COL.cyan, 2.4, .4, .03); } }
  for (const d of DEBRIS) R.model(d.m, d.x, d.y, d.z, d.a, d.b, d.a * .5, d.s, 0, 0, max(0, (d.t / d.d - .5) * 1.6)); for (const f of G.flashes) { const k = 1 - f.t / f.d; if (k > 0) { R.sprite('glow', f.x, f.y, f.s * (1.5 - k * .5), f.s * (1.5 - k * .5), 0, [1, .85, .7], k * 1.5); R.sprite('ring', f.x, f.y, f.s * (1.5 - k), f.s * (1.5 - k), 0, f.c, k * .9, .14); } }
}
function bar(x, y, w, k) { R.line('bolt', x - w, y, x + w, y, .16, [.25, .10, .08], .8, 0, 1); R.line('bolt', x - w, y, x - w + 2 * w * max(.02, k), y, .2, COL.coral, 1, 0, 1.1); }
function drawBoss(b, t, beat) {
  if (b.draw) return b.draw(t, beat * .6 + b.flash);
  const g = beat * .6 + b.flash, ds = b.dying ? clamp(1 - b.end / 1.9, 0, 1) * .45 : 0; const f = b.flash * .22;
  if (b.type === 'descent') { R.model('descent', b.x, b.y, 0, 0, sin(b.t * .5 + 1.5) * .22, PI, 1, f, g, ds); for (const s of [-1, 1]) R.sprite('flame', b.x + s * 1.5, b.y + 8.2, 1.2, 2.8 + rnd() * .5, PI, COL.coral, 1); if (b.armor() < 1 && !b.dying) R.sprite('hex', b.x, b.y - .6, 4, 4, t * .4, COL.gold, .55, b.flash, 3); }
  if (b.type === 'lattice') { R.model('lattice', b.x, b.y, 0, .3 * sin(t), .3 * cos(t * .8), t * .7, 1, f, g, ds); if (!b.dying) for (const p of b.plates) if (p.hp > 0) { const a = b.pa + p.i * TAU / 9; R.model('plate', b.x + cos(a) * b.pr, b.y + sin(a) * b.pr, 0, 0, 0, a - PI / 2, 1, p.flash * .6, beat); } R.sprite('ring', b.x, b.y, b.pr + 1.4, b.pr + 1.4, 0, COL.gold, .14, .1, -1); }
  if (b.type === 'halluc') { R.model('halluc', b.x, b.y, 0, 0, sin(t) * .2, PI, 1, f, g, ds); for (const s of [-1, 1]) R.sprite('flame', b.x + s * .65, b.y + 5.8, .75, 2 + rnd() * .4, PI, COL.violet, 1.2); if (rnd() < .6) R.particle(b.x + rr(-1, 1), b.y + 5, 0, rr(-2, 2), 9, 0, .8, .4, COL.violet, 2, 1, .02); if (!b.dying) for (const q of b.ghosts) if (q.x !== undefined) { q.f = max(0, (q.f || 0) - .08); R.model('halluc', q.x, q.y, 0, 0, sin(t + q.slot) * .2, PI, 1, q.f * .12, g, 0, sin(t * 1.3 + q.slot * 2) > .93 ? .9 : .001); } }
  if (b.type === 'overmind') { R.model('overmind', b.x, b.y, 0, 0, 0, t * .16, 1, f * .5, g, ds); R.model('iris', b.x + b.ix, b.y + b.iy, 3.1, -b.iy * .11, b.ix * .11, t * .5, 1 + .05 * beat, f, .4 + g, ds); if (b.lid > .02) { R.model('lid', b.x, b.y, 0, (1 - b.lid) * 1.6 - .02, 0, 0, 1, 0, 0); R.model('lid', b.x, b.y, 0, (1 - b.lid) * 1.6 - .02, 0, PI, 1, 0, 0); } R.sprite('glow', b.x, b.y, 19, 19, 0, COL.coral, .35 + beat * .15, 0, -4); for (let i = 0; i < 7; i++) { const a = -t * .2 + i * TAU / 7; let x = b.x + cos(a) * 9, y = b.y + sin(a) * 9; for (let j = 1; j < 5; j++) { const q = a + sin(t * 1.6 + j * .7 + i) * .16 * j, nx = b.x + cos(q) * (9 + j * 2.4), ny = b.y + sin(q) * (9 + j * 2.4); R.line('bolt', x, y, nx, ny, .5 - j * .08, COL.coral, .55, 0, -1); x = nx; y = ny; } } }
}

/* ---------- camera: a hero shot on the title, swinging overhead for play ---------- */
let camDist = 90; const TILT = .27; const camA = new THREE.Vector3(), camB = new THREE.Vector3(), lookA = new THREE.Vector3(), lookB = new THREE.Vector3(), upA = new THREE.Vector3(), upB = new THREE.Vector3(0, 1, 0), tmp = new THREE.Vector3();
function layout() { const a = innerWidth / innerHeight; F.h = 30; F.w = clamp(30 * a, 21, 47); if (30 * a < 21) F.h = min(42, 21 / a * .94); const c = R.camera; c.fov = 40; c.aspect = a; c.updateProjectionMatrix();
  for (camDist = 60; camDist < 220; camDist += 2) { c.position.set(0, -sin(TILT) * camDist, cos(TILT) * camDist); c.up.set(0, 1, 0); c.lookAt(0, 0, 0); c.updateMatrixWorld(); if ([[F.w, F.h], [F.w, -F.h]].every(([x, y]) => { tmp.set(x, y, 0).project(c); return abs(tmp.x) < 1.02 && abs(tmp.y) < 1.0; })) break; } }
function moveCamera(dt) {
  const c = R.camera, title = G.mode === 'title'; G.camK = clamp(G.camK + (title ? -dt / 1.6 : dt / 2.2), 0, 1); const k = ease(G.camK), t = G.real, narrow = innerWidth < innerHeight; const kick = P.ocOn ? .95 : 1; G.zoom = damp(G.zoom || 1, kick, 6, dt);
  const ph = t * .06; const r = narrow ? 27 : 16.5; camA.set(P.x + sin(.75 + sin(ph) * .22) * r, P.y + cos(.75 + sin(ph) * .22) * r, 3.4 + sin(t * .11) * .8); lookA.set(P.x + (narrow ? 0 : 3.0), P.y - (narrow ? 2 : 3.4), narrow ? .4 : 1.0); upA.set(-.10, 0, 1);
  camB.set(P.x * .055, -sin(TILT) * camDist * G.zoom + P.y * .03, cos(TILT) * camDist * G.zoom); lookB.set(P.x * .035, 0, 0); c.position.lerpVectors(camA, camB, k); tmp.lerpVectors(lookA, lookB, k); c.up.lerpVectors(upA, upB, k).normalize(); finisherCam(c, dt, tmp); c.lookAt(tmp);
  G.shake = max(0, G.shake - dt * 1.7); const s = G.shake * G.shake; if (s > 0) { c.position.x += sin(t * 71) * s * 1.7; c.position.y += sin(t * 83 + 2) * s * 1.7; c.rotateZ(sin(t * 59) * s * .022); }
}
/* ---------- frame ---------- */
let last = 0, slowFrames = 0, frames = 0;
function frame(now) {
  requestAnimationFrame(frame); const raw = (now - last) / 1000; last = now; if (document.hidden) return; const dt = clamp(raw, .001, .034); G.real += dt;
  if (G.mode !== 'pause' && G.mode !== 'upgrade' && G.mode !== 'level') { const n = G.demo ? DEMO_SPEED : 1; for (let i = 0; i < n; i++) step(dt); } else R.begin(G.mode !== 'pause' ? dt * .3 : 0); if (G.mode === 'title' || G.mode === 'map') { const mp = G.mode === 'map'; P.x = damp(P.x, mp && innerWidth > 700 ? F.w * .3 : 0, 3, dt); P.y = damp(P.y, mp ? -F.h * (innerWidth > 700 ? .15 : .42) : 0, 3, dt); P.bank = sin(G.real * .7) * .10; P.pitch = 0; }
  const v = R.env, m = G.mode; R.mixRate = m === 'map' ? 2.2 : .45; v.slow = damp(v.slow, P.ocOn ? 1 : 0, 9, dt); v.hit = max(0, v.hit - dt * 2.6); v.flash = max(0, v.flash - dt * 2.4); v.vibe = damp(v.vibe, P.vibe > 0 ? 1 : 0, 4, dt); v.hurt = damp(v.hurt, m === 'title' ? 0 : 1 - (S.earth ?? 100) / 100, 2, dt); v.dim = damp(v.dim, m === 'pause' ? .8 : m === 'upgrade' || m === 'over' || m === 'level' ? .62 : 0, 8, dt); v.aberr = .0006 + v.warp * .003 + G.shake * .004; if (G.phase !== 'bonus') v.warp = damp(v.warp, m === 'play' ? G.wt || 0 : 0, 3, dt); v.amb = damp(v.amb, m === 'title' ? 1 : .60, 2, dt); v.speed = m === 'title' ? 12 : 9;
  const heat = m === 'title' ? 0 : m === 'play' ? clamp(.34 + .02 * min(G.th, 14) + E.length * .012 + EB.length * .0012 + (boss ? .3 : 0) + (mult() - 1) * .03, 0, 1) : .22; A.set({ intensity: G.phase === 'bonus' ? .9 : heat, slow: P.ocOn ? .3 : 1, vibe: P.vibe > 0 }); moveCamera(dt); draw(m === 'pause' ? 0 : dt * G.slow); R.render(G.real); UI.tick(dt); FACE.draw();
  if (++frames > 90 && !G.noScale && m === 'play') { slowFrames = damp(slowFrames, raw > .0225 && raw < .2 ? 1 : 0, 1.2, dt); if (slowFrames > .75 && R.scale > .5) { R.scale = R.scale - .15; layout(); slowFrames = 0; frames = 0; } } // drop resolution before dropping frames
}
let DEMO_SPEED = 1;
