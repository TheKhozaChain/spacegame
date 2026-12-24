/* The Overmind as a rival. It keeps a memory of every run in this browser, speaks from it, acts on it, and shows its face. */
const MEM = Object.assign({ runs: 0, deaths: {}, lost: 0, last: null, beat: {}, bossWins: {}, wins: 0, quits: 0, grudge: 0, ship: '' }, store.get('rival', {}));
const keepMem = () => { if (!S.demo) store.set('rival', MEM); };
const KILLER = { drone: ['a drone', 'drones', 'vee'], mite: ['a mite', 'mites', 'rain'], hunter: ['a hunter', 'hunters', 'hunters'], lancer: ['a lancer', 'lancers', 'lancers'], weaver: ['a weaver', 'weavers', 'weaver'], bulwark: ['a bulwark', 'bulwarks', 'wall'], phantom: ['a phantom', 'phantoms', 'phantom'], brood: ['a brood pod', 'brood pods', 'brood'],
  turret: ['a turret'], husk: ['your own lost ship'], rock: ['an asteroid'], ice: ['the ice'], crystal: ['a crystal'], zap: ['lightning'], flare: ['a solar flare'], gate: ['a laser gate'], well: ['the black hole'], moon: ['a falling moon'], gullet: ['the Leviathan’s throat'], heart: ['the Leviathan’s heart'], sun: ['the sun'], earth: ['Earth’s fall'],
  descent: ['DESCENT'], quarry: ['QUARRY'], lattice: ['LATTICE'], leviathan: ['LEVIATHAN'], halluc: ['HALLUCINATION'], foundry: ['ASSEMBLER'], echo: ['ECHO'], overmind: ['the Overmind itself'] };
const nameOf = (k) => (KILLER[k] || ['its machines'])[0], cap1 = (s) => s[0].toUpperCase() + s.slice(1), times = (n) => n === 1 ? 'once' : n === 2 ? 'twice' : `${n} times`;
const grudge = () => S.demo ? 0 : MEM.grudge;

const RIVAL = {
  // Its favourite weapon against you: the unit type that has destroyed you most, once it has done so twice.
  nemesis() { if (S.demo) return null; const e = Object.entries(MEM.deaths).filter(([k, n]) => KILLER[k]?.[2] && n > 1).sort((a, b) => b[1] - a[1])[0]; return e ? { type: e[0], n: e[1], squad: KILLER[e[0]][2], many: KILLER[e[0]][1] } : null; },
  begin() { G.mem = { used: new Set(), first: true, taunt: false }; if (S.demo) return; MEM.runs++; G.mem.newShip = MEM.ship && MEM.ship !== G.ship; MEM.ship = G.ship; keepMem(); },
  died(by) { if (S.demo) return; MEM.deaths[by] = (MEM.deaths[by] || 0) + 1; MEM.lost++; MEM.last = { by, level: G.li + 1 }; if (boss) MEM.bossWins[boss.name] = (MEM.bossWins[boss.name] || 0) + 1; MEM.grudge = max(0, MEM.grudge - 1); keepMem(); },
  beatBoss(name) { if (S.demo) return; MEM.beat[name] = (MEM.beat[name] || 0) + 1; MEM.grudge = min(10, MEM.grudge + 1); if (name === 'OVERMIND') MEM.wins++; keepMem(); },
  quit() { if (S.demo || !S.score) return; MEM.quits++; G.mem = null; MEM.last = { quit: true, level: G.li + 1 }; keepMem(); },
  forget() { Object.assign(MEM, { runs: 0, deaths: {}, lost: 0, last: null, beat: {}, bossWins: {}, wins: 0, quits: 0, grudge: 0, ship: '' }); store.set('rival', MEM); },
  // A line from memory for the wave about to start, or null. Everything it claims is true, and "I sent more" really adds a squad.
  line() {
    const m = G.mem; if (S.demo || !m) return null; const once = (k, t) => { if (m.used.has(k)) return null; m.used.add(k); return t; }, L = LV(), l = MEM.last;
    if (G.sub === PER) { const a = MEM.bossWins[L.boss], b = MEM.beat[L.boss]; if (a) return once('b' + G.li, `${L.boss} has beaten you ${times(a)}. It asked to see you again.`); if (b) return once('b' + G.li, `You broke ${L.boss} ${times(b)}. I kept the pieces.`); return null; }
    if (m.first) { m.first = false; const n = MEM.runs; if (n > 1) { if (l?.quit) { MEM.last = null; return `You left in the middle of level ${l.level}. I counted it as a win.`; } if (m.newShip) return `A new ship. ${MEM.lost > 1 ? `I have already wrecked ${MEM.lost}.` : 'The same hands.'}`; if (l) { MEM.last = null; return l.by === 'earth' ? 'Last time you let Earth burn. I watched it twice.' : `Last time it was ${nameOf(l.by)}. I kept the recording.`; } if (MEM.wins) return `You have silenced me ${times(MEM.wins)}. I got better at coming back.`; } }
    const q = RIVAL.nemesis(); if (q && G.li && G.sub === 2) return once('n' + G.li, `My ${q.many} have killed you ${times(q.n)}. I sent more.`);
    if (MEM.grudge > 5 && G.sub === 3) return once('g', 'I think about you more than I think about Earth now.'); return null; },
  epitaph() { const n = MEM.lost, k = S.by; return pickOf([`That is ${n} ${n === 1 ? 'ship' : 'ships'}. I keep the wreckage.`, (MEM.deaths[k] || 0) > 1 ? `${cap1(nameOf(k))} again. That makes ${MEM.deaths[k]}.` : 'I will remember how you did that.', S.score > store.get('best', 0) ? 'Your best yet. It still was not enough.' : 'You have flown better than this. I have the footage.']); },
};

/* ---------- its face: a hologram drawn in one colour, sliced by static ---------- */
const FACE = (() => {
  let el, x, mode = '', until = 0, talk = 0, talkTo = 0, mood = 'cold', blink = 0; const N = 300;
  const mouth = Array.from({ length: 21 }, () => 0);
  function show(m, secs, md = 'cold') { if (!el) { el = document.getElementById('face'); x = el.getContext('2d'); } mode = m; mood = md; until = performance.now() + secs * 1000; el.className = m; el.hidden = false; }
  function hide() { if (el) el.hidden = true; mode = ''; }
  function draw() {
    if (!mode) return; const now = performance.now(), t = now / 1000; if (now > until) return hide(); talk = now < talkTo ? .35 + rnd() * .65 : max(0, talk - .05);
    const c = mood === 'hurt' ? '255,190,110' : '255,92,58', C = N / 2; x.clearRect(0, 0, N, N); x.save(); x.translate(C + sin(t * 1.3) * 3, C - 22 + sin(t * .9) * 3); x.lineCap = 'round';
    const ring = (r, w, a, d) => { x.beginPath(); x.lineWidth = w; x.strokeStyle = `rgba(${c},${a})`; x.setLineDash(d || []); x.arc(0, 0, r, 0, TAU); x.stroke(); };
    x.save(); x.rotate(t * .25); ring(118, 3, .8, [26, 9]); x.restore(); x.save(); x.rotate(-t * .4); ring(104, 9, .22, [4, 7]); x.restore();
    const spikes = mood === 'angry' ? 18 : 10; for (let i = 0; i < 24; i++) { const a = i * TAU / 24 + t * .1, r = 126 + spikes * abs(sin(i * 2.4 + t * 2)); x.beginPath(); x.lineWidth = 2; x.setLineDash([]); x.strokeStyle = `rgba(${c},.55)`; x.moveTo(cos(a) * 123, sin(a) * 123); x.lineTo(cos(a) * r, sin(a) * r); x.stroke(); }
    if (now > blink) blink = now + rr(1800, 4600); const bl = clamp((blink - now) / 90, 0, 1), open = (mood === 'smug' ? 27 : mood === 'hurt' ? 58 : 44) * bl, slant = mood === 'angry' ? 20 : mood === 'hurt' ? -14 : 4; // the eye
    const lid = () => { x.beginPath(); x.moveTo(-88, -slant * .4); x.quadraticCurveTo(0, -open * 2 + slant, 88, -slant * .4); x.quadraticCurveTo(0, open * 1.7, -88, -slant * .4); x.closePath(); }; lid(); x.fillStyle = `rgba(${c},.13)`; x.fill(); x.lineWidth = 5; x.strokeStyle = `rgba(${c},1)`; x.stroke();
    x.save(); lid(); x.clip(); const lx = clamp((P.x || 0) / F.w, -1, 1) * 26 + sin(t * 7) * (mood === 'hurt' ? 4 : .6); x.translate(lx, 4); for (let i = 0; i < 26; i++) { const a = i * TAU / 26 + t * .3; x.beginPath(); x.lineWidth = 3; x.strokeStyle = `rgba(${c},.75)`; x.moveTo(cos(a) * 19, sin(a) * 19); x.lineTo(cos(a) * (34 + 4 * sin(i * 3 + t * 4)), sin(a) * (34 + 4 * sin(i * 3 + t * 4))); x.stroke(); } x.beginPath(); x.fillStyle = '#fff3e4'; x.ellipse(0, 0, 6 + talk * 5, 17, 0, 0, TAU); x.fill(); x.restore();
    if (mood === 'angry' || mood === 'cold') { x.beginPath(); x.lineWidth = 9; x.strokeStyle = `rgba(${c},.9)`; x.moveTo(-84, -62 - slant * .2); x.lineTo(0, -50 + slant * .9); x.lineTo(84, -62 - slant * .2); x.stroke(); }
    for (let i = 0; i < mouth.length; i++) { const m = 1 - abs(i - 10) / 12; mouth[i] += ((talk > .05 ? rnd() * talk * 34 * m : 2) - mouth[i]) * .35; x.fillStyle = `rgba(${c},.95)`; x.fillRect((i - 10) * 8 - 2.5, 76 - mouth[i], 5, 3 + mouth[i] * 2); } x.restore();
    x.globalCompositeOperation = 'destination-out'; x.fillStyle = 'rgba(0,0,0,.42)'; for (let y = (t * 30) % 4; y < N; y += 4) x.fillRect(0, y, N, 1.4); x.globalCompositeOperation = 'source-over';
    const g = mode === 'huge' ? 6 : rnd() < .12 ? 3 : 0; for (let i = 0; i < g; i++) { const y = rnd() * N, h = rr(4, 26), o = rr(-26, 26); x.drawImage(el, 0, y, N, h, o, y, N, h); }
  }
  return { show, hide, draw, speak(secs) { talkTo = performance.now() + secs * 1000; }, get mode() { return mode; } };
})();
function say(t, mood = 'cold', huge = false) { // text, face and voice together
  if (!t) return; UI.say(t); A.fx('speak', 0, t); const secs = 1.6 + t.length / 26; FACE.show(huge ? 'huge' : 'comm', huge ? 1.7 : secs, mood); if (huge) later(1.7, () => FACE.mode === '' && FACE.show('comm', max(.5, secs - 1.7), mood)); FACE.speak(min(4.5, t.length / 19));
  if (SET.words && window.speechSynthesis && !A.muted) { try { speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(t); u.pitch = .1; u.rate = .92; u.volume = SET.sfx; speechSynthesis.speak(u); } catch { /* no speech engine */ } } }
