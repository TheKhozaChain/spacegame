/* Everything you hear is synthesised live. The score is a step sequencer whose layers follow the action,
   and pick-ups, grazes and kills play notes from the current chord, so good play sounds musical. */
const A = (() => {
  let ac, master, music, sfx, lp, duck, rev, dly, dl, noise, next = 0, step = 0, timer, ready = false;
  let vol = { music: .7, sfx: .8 }, muted = false, slow = 1, vibe = false, boss = false, sector = 0, intensity = 0, beatAt = 0;
  const TEMPO = [110, 114, 116, 112, 124, 120, 126, 132]; let S16 = 60 / 110 / 4; const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);
  const PROG = [ // four bars per sector: [bass root, chord tones]
    [[33, [57, 60, 64, 71]], [29, [57, 60, 65, 72]], [36, [55, 60, 64, 71]], [31, [55, 59, 62, 69]]],
    [[38, [57, 62, 65, 72]], [34, [58, 62, 65, 69]], [41, [57, 60, 65, 72]], [36, [55, 60, 64, 70]]],
    [[28, [55, 59, 64, 66]], [36, [55, 60, 64, 71]], [33, [57, 60, 64, 71]], [35, [54, 59, 63, 69]]],
    [[30, [57, 61, 66, 68]], [26, [57, 62, 66, 69]], [35, [59, 62, 66, 73]], [25, [56, 61, 64, 71]]],
    [[36, [55, 60, 63, 70]], [32, [56, 60, 63, 67]], [29, [56, 60, 65, 68]], [31, [55, 58, 62, 65]]],
    [[33, [57, 60, 64, 69]], [33, [57, 60, 65, 69]], [32, [56, 59, 64, 68]], [31, [55, 59, 62, 67]]],
    [[31, [58, 62, 65, 70]], [27, [58, 63, 67, 70]], [34, [58, 62, 65, 72]], [29, [57, 60, 65, 69]]],
    [[28, [55, 59, 64, 67]], [29, [57, 60, 65, 69]], [28, [55, 59, 64, 71]], [27, [54, 58, 63, 66]]],
  ];
  const LEAD = [[0, 3], [3, 2], [6, 1], [8, 2], [11, 3], [14, 0]], LEAD2 = [[0, 2], [4, 3], [6, 2], [8, 1], [12, 0], [14, 1]];
  const G = (v, to) => { const g = ac.createGain(); g.gain.value = v; if (to) g.connect(to); return g; };

  function start() {
    if (ready) { if (ac.state === 'suspended') ac.resume(); return; }
    const C = window.AudioContext || window.webkitAudioContext; if (!C) return;
    ac = new C({ latencyHint: 'interactive' }); ready = true;
    const comp = ac.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 5; comp.release.value = .16; comp.connect(ac.destination);
    master = G(muted ? 0 : .85, comp); lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 20000; lp.Q.value = .8; lp.connect(master);
    music = G(vol.music * .55, lp); duck = G(1, music); sfx = G(vol.sfx * .8, master);
    noise = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const ir = ac.createBuffer(2, ac.sampleRate * 2.6, ac.sampleRate); for (let c = 0; c < 2; c++) { const x = ir.getChannelData(c); for (let i = 0; i < x.length; i++) x[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / x.length, 3.2); }
    const cv = ac.createConvolver(); cv.buffer = ir; cv.connect(G(.55, lp)); rev = G(1, cv);
    dl = ac.createDelay(1); const fb = G(.42), f = ac.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1900; f.Q.value = .5; dl.delayTime.value = S16 * 3; dly = G(1, dl); dl.connect(f); f.connect(fb); fb.connect(dl); f.connect(duck); f.connect(rev);
    next = ac.currentTime + .08; timer = setInterval(tick, 25);
  }
  function env(g, t, a, peak, d, end = .0001) { g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(end, t + a + d); }
  function osc(type, f, t, len, peak, out, { a = .004, to, det = 0, cut, cutTo, q = 1, pan } = {}) {
    const o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + len); o.detune.value = det; env(g, t, a, peak, len);
    let n = o; if (cut) { const b = ac.createBiquadFilter(); b.type = 'lowpass'; b.Q.value = q; b.frequency.setValueAtTime(cut, t); if (cutTo) b.frequency.exponentialRampToValueAtTime(cutTo, t + len); o.connect(b); n = b; }
    n.connect(g); let last = g; if (pan !== undefined && ac.createStereoPanner) { const p = ac.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan)); g.connect(p); last = p; }
    for (const x of [].concat(out)) last.connect(x); o.start(t); o.stop(t + a + len + .05);
  }
  function nz(t, len, peak, type, f, out, { to, q = 1, a = .002, pan } = {}) {
    const s = ac.createBufferSource(), b = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = noise; b.type = type; b.Q.value = q; b.frequency.setValueAtTime(f, t); if (to) b.frequency.exponentialRampToValueAtTime(to, t + len);
    env(g, t, a, peak, len); s.connect(b); b.connect(g); let last = g; if (pan !== undefined && ac.createStereoPanner) { const p = ac.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan)); g.connect(p); last = p; }
    for (const x of [].concat(out)) last.connect(x); s.start(t, Math.random()); s.stop(t + a + len + .05);
  }
  const chord = () => PROG[sector % 8][Math.floor(step / 16) % 4];

  function tick() {
    if (ac.state !== 'running') { next = ac.currentTime + .05; return; }
    if (next < ac.currentTime - .3) next = ac.currentTime + .02;             // tab was in the background
    while (next < ac.currentTime + .14) { play(step, next); next += S16 / (.55 + .45 * slow) * (step % 2 ? .94 : 1.06); step++; }
  }
  function play(s, t) {
    const b = s % 16, bar = Math.floor(s / 16), [root, ch] = chord(), I = intensity;
    if (b % 4 === 0) beatAt = t;
    if (b === 0) for (const [i, m] of ch.entries()) { // pad
      osc('sawtooth', hz(m - 12), t, S16 * 17, .030, [duck, rev], { a: .35, det: i * 5 - 8, cut: 380 + 900 * I, cutTo: 300 + 500 * I, pan: i / 2 - .75 }); osc('sawtooth', hz(m), t, S16 * 17, .014, [duck, rev], { a: .5, det: 9 - i * 5, cut: 900, pan: .75 - i / 2 }); }
    const an = ch[[0, 2, 1, 3, 2, 3, 1, 2][s % 8]] + (b > 11 ? 12 : 0);          // arpeggio
    if (I > .05 || b % 2 === 0) osc(vibe ? 'square' : 'triangle', hz(an + 12), t, S16 * 1.6, .030 + .022 * I, [duck, dly], { cut: 1400 + 4200 * I, cutTo: 500, pan: Math.sin(s * .7) * .6 });
    if (I > .12) { // bass
      const on = boss ? b % 2 === 0 || b % 8 === 7 : b % 4 !== 0; if (on) { const n = root + (boss && b % 8 === 6 ? 1 : 0) + (b % 8 === 7 ? 12 : 0);
        osc('sawtooth', hz(n), t, S16 * 1.5, .17, duck, { cut: 260 + 1100 * I, cutTo: 120, q: 7 }); osc('sine', hz(n), t, S16 * 1.7, .16, duck); } }
    if (I > .2 && (b % 4 === 0 || (boss && b === 14))) { // kick, with sidechain duck
      osc('sine', 150, t, .24, .62, music, { to: 38, a: .002 }); nz(t, .012, .16, 'highpass', 3000, music); duck.gain.cancelScheduledValues(t); duck.gain.setValueAtTime(.42, t); duck.gain.linearRampToValueAtTime(1, t + S16 * 3.4); }
    if (I > .34 && b % 8 === 4) { nz(t, .17, .24, 'bandpass', 1900, [music, rev], { q: .6 }); osc('triangle', 210, t, .1, .2, music, { to: 120 }); }
    if (I > .28) nz(t, b % 4 === 2 ? .09 : .025, b % 4 === 2 ? .085 : .04, 'highpass', 8200, music, { pan: .2 });
    if (I > .55 && bar % 8 > 3) for (const [p, i] of bar % 2 ? LEAD2 : LEAD) if (p === b) { const f = hz(ch[i] + 12); osc('sawtooth', f, t, S16 * 3, .042, [duck, dly, rev], { cut: 3400, cutTo: 900, det: 7, a: .02 }); osc('square', f, t, S16 * 3, .022, [duck, dly], { cut: 2600, det: -7, a: .02 }); }
    if (boss && b % 16 === 0 && bar % 2 === 0) osc('sawtooth', hz(root - 12), t, 1.4, .12, [duck, rev], { cut: 240, cutTo: 90, q: 9 });
  }

  /* ---- effects: name -> recipe(time, pan, power) ---- */
  let combo = 0; const lim = {};
  const FX = {
    shoot: (t, p, k) => { osc('square', 900 + k * 90, t, .07, .040, sfx, { to: 210, cut: 3800, pan: p }); nz(t, .03, .028, 'highpass', 5000, sfx, { pan: p }); },
    missile: (t, p) => nz(t, .34, .07, 'bandpass', 500, sfx, { to: 2600, q: 2, a: .03, pan: p }),
    hit: (t, p) => nz(t, .035, .07, 'bandpass', 3400, sfx, { q: 3, pan: p }),
    tink: (t, p) => osc('triangle', 2300, t, .06, .05, sfx, { to: 1500, pan: p }),
    kill: (t, p, k) => { const c = chord()[1], n = c[combo++ % 4] + 12 + 12 * (Math.floor(combo / 4) % 2); osc('triangle', hz(n), t, .30, .10, [sfx, rev], { pan: p });
      nz(t, .20 + .10 * k, .20 + .05 * k, 'lowpass', 2600, sfx, { to: 160, pan: p }); osc('sine', 170, t, .2 + .1 * k, .24, sfx, { to: 42, pan: p }); },
    big: (t, p) => { nz(t, 1.3, .50, 'lowpass', 3200, [sfx, rev], { to: 70, pan: p }); osc('sine', 120, t, 1.1, .62, sfx, { to: 24 }); osc('sawtooth', 75, t, .7, .18, [sfx, rev], { to: 28, cut: 500 }); },
    boom: (t) => { nz(t, 3.0, .62, 'lowpass', 5200, [sfx, rev], { to: 50, a: .01 }); osc('sine', 92, t, 2.8, .72, sfx, { to: 18 }); for (let i = 0; i < 6; i++) nz(t + .12 + i * .13, .4, .20, 'bandpass', 900 - i * 90, [sfx, rev], { pan: i % 2 ? .6 : -.6 }); },
    hurt: (t) => { nz(t, .5, .4, 'bandpass', 700, sfx, { to: 120, q: 1 }); osc('sawtooth', 330, t, .5, .20, [sfx, rev], { to: 55, cut: 1800 }); },
    leak: (t, p) => { osc('sine', 82, t, .9, .42, sfx, { to: 30, pan: p }); nz(t, .8, .16, 'lowpass', 900, [sfx, rev], { to: 80, pan: p }); },
    graze: (t, p) => { const n = chord()[1][Math.floor(Math.random() * 4)] + 24; osc('sine', hz(n), t, .09, .040, [sfx, dly], { pan: p }); },
    shard: (t, p) => osc('sine', hz(chord()[1][Math.floor(Math.random() * 4)] + 36), t, .06, .018, sfx, { pan: p }),
    power: (t) => chord()[1].forEach((n, i) => osc('triangle', hz(n + 12), t + i * .055, .30, .12, [sfx, rev, dly])),
    vibe: (t) => { for (let i = 0; i < 16; i++) osc('square', hz(chord()[1][i % 4] + 12 * Math.floor(i / 4)), t + i * .04, .22, .06, [sfx, dly, rev], { cut: 4000, pan: Math.sin(i) }); },
    pick: (t) => chord()[1].forEach((n, i) => osc('sawtooth', hz(n), t + i * .02, .8, .06, [sfx, rev], { cut: 2600, cutTo: 400 })),
    ui: (t) => osc('sine', hz(chord()[1][3] + 12), t, .07, .06, sfx), type: (t) => osc('square', 1400 + Math.random() * 500, t, .014, .010, sfx),
    charge: (t, p) => osc('sawtooth', 110, t, 1.0, .06, sfx, { to: 880, a: .3, cut: 2200, pan: p }), beam: (t, p) => { osc('sawtooth', 95, t, .6, .20, sfx, { to: 70, cut: 1500, pan: p }); nz(t, .55, .20, 'bandpass', 1700, sfx, { to: 600, pan: p }); },
    nova: (t) => { osc('sine', 40, t, 1.6, .7, sfx, { to: 160, a: .01 }); nz(t, 1.8, .42, 'bandpass', 200, [sfx, rev], { to: 5200, q: .7, a: .02 }); FX.big(t + .05, 0); },
    slowOn: (t) => { osc('sawtooth', 700, t, .7, .10, [sfx, rev], { to: 60, cut: 2200 }); nz(t, .7, .12, 'bandpass', 3800, sfx, { to: 200, q: 2 }); },
    slowOff: (t) => osc('sawtooth', 70, t, .35, .09, [sfx, rev], { to: 700, cut: 2200 }),
    warn: (t) => { for (let i = 0; i < 4; i++) { osc('sawtooth', 233, t + i * .5, .34, .13, [sfx, rev], { cut: 1300 }); osc('sawtooth', 165, t + i * .5 + .17, .3, .11, [sfx, rev], { cut: 1100 }); } },
    zap: (t, p) => { nz(t, .28, .34, 'highpass', 1500, [sfx, rev], { to: 5000, pan: p }); osc('sawtooth', 1500, t, .22, .13, sfx, { to: 70, cut: 5000, pan: p }); },
    crack: (t, p) => { nz(t, .3, .30, 'bandpass', 900, sfx, { to: 160, q: .8, pan: p }); osc('triangle', 95, t, .22, .30, sfx, { to: 38, pan: p }); },
    glass: (t, p) => { for (let i = 0; i < 7; i++) osc('sine', hz(chord()[1][i % 4] + 24 + 12 * (i > 3)), t + i * .025, .5, .05, [sfx, rev, dly], { pan: p }); nz(t, .5, .2, 'highpass', 4200, [sfx, rev], { pan: p }); },
    star: (t, p, k) => { osc('triangle', hz(69 + k * 5), t, .7, .16, [sfx, rev, dly]); osc('sine', hz(81 + k * 5), t, .5, .08, [sfx, rev]); },
    clear: (t) => [0, 1, 2, 3, 2, 3].forEach((c, i) => osc('sawtooth', hz(chord()[1][c] + (i > 3 ? 12 : 0)), t + i * S16, .5, .075, [sfx, rev, dly], { cut: 3000, cutTo: 600 })),
    warp: (t) => { nz(t, 2.6, .24, 'bandpass', 180, [sfx, rev], { to: 5200, q: 1.4, a: 1.2 }); osc('sawtooth', 45, t, 2.6, .16, [sfx, rev], { to: 360, a: 1, cut: 700, cutTo: 3000 }); },
    // A machine voice: buzzing vowels shaped by two formants, with noise for the consonants. The rhythm follows the text.
    speak: (t, p, text) => { const V = { a: [730, 1090], e: [530, 1840], i: [300, 2250], o: [570, 840], u: [330, 870], y: [300, 2100] }, s = String(text).toLowerCase(), end = t + 4.4; let n = 0;
      for (const ch of s) { if (t > end) break; const v = V[ch]; if (v) { const f = 74 - 14 * (n / s.length) + Math.random() * 7, o = ac.createOscillator(), o2 = ac.createOscillator(), g = ac.createGain(); o.type = o2.type = 'sawtooth'; o.frequency.setValueAtTime(f, t); o2.frequency.setValueAtTime(f * 1.012, t); o.frequency.linearRampToValueAtTime(f * .93, t + .14); env(g, t, .012, .34, .15);
          for (const [i, h] of v.entries()) { const b = ac.createBiquadFilter(); b.type = 'bandpass'; b.frequency.value = h * .86; b.Q.value = 7; o.connect(b); o2.connect(b); const q = G(i ? .55 : 1, g); b.connect(q); } g.connect(sfx); g.connect(rev); for (const x of [o, o2]) { x.start(t); x.stop(t + .2); } t += .078; }
        else if ('stkpcfxz'.includes(ch)) { nz(t, .028, .07, 'highpass', ch === 's' || ch === 'z' ? 5200 : 2600, sfx); t += .034; } else t += ch === ' ' ? .03 : '.,?'.includes(ch) ? .15 : .024; n++; } },
    dash: (t, p) => { nz(t, .24, .26, 'bandpass', 700, [sfx, rev], { to: 4600, q: 1.4, pan: p }); osc('sawtooth', 210, t, .18, .10, sfx, { to: 900, cut: 3000, pan: p }); },
    voice: (t) => { for (let i = 0; i < 5; i++) osc('sawtooth', 58 + Math.random() * 46, t + i * .09, .12, .10, [sfx, rev], { cut: 900 + Math.random() * 900, q: 9 }); },
  };
  function fx(name, x = 0, k = 1) { if (!ready || muted || ac.state !== 'running') return; const t = ac.currentTime, gap = { shoot: .045, hit: .03, graze: .045, shard: .03, kill: .025, tink: .05, big: .08, type: .03 }[name] || 0;
    if (gap && t - (lim[name] || 0) < gap) return; lim[name] = t; FX[name](t, Math.max(-.8, Math.min(.8, x)), k); }

  return { start, fx,
    set(o) { if (o.boss !== undefined) boss = o.boss; if (o.vibe !== undefined) vibe = o.vibe; if (o.sector !== undefined && o.sector !== sector) { sector = o.sector; S16 = 60 / TEMPO[sector % 8] / 4; if (ready) dl.delayTime.setTargetAtTime(S16 * 3, ac.currentTime, .2); } if (o.intensity !== undefined) intensity += (o.intensity - intensity) * .03;
      if (o.slow !== undefined && ready && o.slow !== slow) { slow = o.slow; lp.frequency.cancelScheduledValues(ac.currentTime); lp.frequency.setTargetAtTime(slow < 1 ? 620 : 20000, ac.currentTime, .10); } },
    volume(m, s) { vol = { music: m, sfx: s }; if (ready) { music.gain.value = m * .55; sfx.gain.value = s * .8; } },
    mute(m) { muted = m; if (ready) master.gain.setTargetAtTime(m ? 0 : .85, ac.currentTime, .02); }, get muted() { return muted; },
    suspend() { if (ready) ac.suspend(); }, resume() { if (ready) ac.resume(); }, resetCombo() { combo = 0; },
    get beat() { return ready && ac.state === 'running' ? Math.max(0, 1 - (ac.currentTime - beatAt) / (S16 * 4)) : 0; } };
})();
