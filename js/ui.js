/* Menus, HUD, input and start-up. */
const $ = (id) => document.getElementById(id), fmt = (n) => Math.round(n).toLocaleString('en');
const store = { get(k, d) { try { return JSON.parse(localStorage.getItem('overmind.' + k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem('overmind.' + k, JSON.stringify(v)); } catch { /* storage may be off */ } } };
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const SET = Object.assign({ music: .7, sfx: .8, shake: calm ? 0 : 1, flash: calm ? .2 : 1, auto: false }, store.get('settings', {}));

const ICON = { missiles: 'M12 2c3 3 3 8 3 11H9c0-3 0-8 3-11zM9 13l-4 5h4M15 13l4 5h-4M12 17v5', wing: 'M7 4l4 12H3zM18 9l3 8h-6zM7 20v2M18 20v2', arc: 'M13 2L6 13h5l-2 9 9-13h-6z', pierce: 'M12 22V2M8 6l4-4 4 4M5 11h14M5 16h14', crit: 'M12 5a7 7 0 100 14 7 7 0 000-14zM12 1v6M12 17v6M1 12h6M17 12h6', rate: 'M6 20V9l2-4 2 4v11zM14 20V9l2-4 2 4v11zM3 22h18',
  cap: 'M12 3a9 9 0 109 9M12 7v5l4 3M16 2l5 1-1 5', blades: 'M12 9a3 3 0 100 6 3 3 0 000-6zM12 2l2 4h-4zM21 17l-4-1 2-3zM3 17l4-1-2-3z', aegis: 'M12 2l8 3v7c0 5-4 8-8 10-4-2-8-5-8-10V5z', nova: 'M12 8a4 4 0 100 8 4 4 0 000-8zM12 1v4M12 19v4M1 12h4M19 12h4M4 4l3 3M17 17l3 3M20 4l-3 3M7 17l-3 3', hull: 'M12 2l9 5v10l-9 5-9-5V7zM12 8v8M8 12h8', magnet: 'M5 3v9a7 7 0 0014 0V3h-4v9a3 3 0 01-6 0V3zM5 7h4M15 7h4' };

const UI = (() => {
  const screens = ['title', 'draft', 'pause', 'over', 'hud']; let popI = 0, sayT = 0, sayText = '', back = null, cards = [], hintT = 0, shown = 0, canPick = 0; const memo = {};
  const pops = Array.from({ length: 26 }, () => $('pops').appendChild(document.createElement('span')));
  const put = (id, v) => { if (memo[id] !== v) { memo[id] = v; $(id).textContent = v; } }, sx = (id, v) => { const r = v.toFixed(3); if (memo[id] !== r) { memo[id] = r; $(id).style.transform = `scaleX(${r})`; } };
  const HINTS = ['Move with arrow keys, WASD or the mouse. Hold Space or click to fire.', 'Skim past enemy shots to charge Overclock.', 'Overclock is ready. Press Shift to slow time.', 'In trouble? Press X for a nova bomb.']; const seen = store.get('hints', {});
  const THINTS = ['Drag anywhere to fly. Your guns fire on their own.', HINTS[1], 'Overclock is ready. Tap Slow.', 'In trouble? Tap Nova.'];
  function hint(i) { if (seen[i] || G.demo) return; seen[i] = 1; store.set('hints', seen); $('hint').textContent = (ptr.touch ? THINTS : HINTS)[i]; $('hint').classList.add('on'); hintT = 5; }
  function show(id) { for (const s of screens) $(s).hidden = !(s === id || (s === 'hud' && (id === 'hud' || id === 'pause'))); document.body.classList.toggle('play', id === 'hud'); if (id !== 'hud') { $('banner').classList.remove('on'); $('hint').classList.remove('on'); } }
  function restart(el, c) { el.classList.remove(c); void el.offsetWidth; el.classList.add(c); }
  const U = { dirty: true, show,
    banner(a, b) { const e = $('banner'); e.children[0].textContent = a; e.children[1].textContent = b || ''; restart(e, 'on'); if (G.wave === 1 && a === 'Wave 1') setTimeout(() => hint(0), 1200); },
    warn(d) { const e = $('warn'); e.hidden = true; void e.offsetWidth; e.children[1].textContent = d.name; e.children[2].textContent = d.sub; e.hidden = false; setTimeout(() => { e.hidden = true; }, 2650); },
    boss(b) { $('bossbar').hidden = !b; if (b) $('bossname').textContent = b.name; },
    say(t) { sayText = t; sayT = 0; }, mult(m) { $('multi').textContent = m > 1 ? `×${m}` : ''; if (m > 1) restart($('multi'), 'bump'); },
    pop(x, y, v, big, c) { const e = pops[popI = (popI + 1) % pops.length], [px, py] = R.toScreen(x, y); e.textContent = typeof v === 'number' ? fmt(v) : v; e.className = big ? 'big' : ''; e.style.color = c ? `rgb(${c.map((q) => 90 + q * 165).join()})` : '';
      e.getAnimations?.().forEach((a) => a.cancel()); e.animate([{ transform: `translate(${px}px,${py}px) translate(-50%,-50%) scale(1.5)`, opacity: 1 }, { transform: `translate(${px}px,${py - 26}px) translate(-50%,-50%) scale(1)`, opacity: 1, offset: .5 }, { transform: `translate(${px}px,${py - 48}px) translate(-50%,-50%) scale(1)`, opacity: 0 }], { duration: big ? 1300 : 800, easing: 'ease-out' }); },
    earthHit() { restart(document.querySelector('.bc'), 'hit'); },
    draft(lines, list) { const p = $('read').children; p[0].textContent = lines[0]; p[1].textContent = lines[1]; cards = list; canPick = performance.now() + 450;
      $('cards').innerHTML = list.map((c, i) => `<button data-k="${c.k}" style="animation-delay:${i * 80}ms"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${ICON[c.k]}"/></svg><kbd>${i + 1}</kbd><b>${c.n}</b><span>${c.d}</span><em>${Array.from({ length: c.max }, (_, j) => `<i${j < c.lv ? ' class="y"' : ''}></i>`).join('')}</em></button>`).join(''); show('draft'); A.fx('voice'); if (G.demo) setTimeout(() => choose(list[0].k), 900); },
    over(win) { const best = store.get('best', 0), rec = S.score > best && !S.demo; if (rec) store.set('best', S.score); $('why').textContent = win ? 'Earth stands. The Overmind is silent.' : S.why; shown = 0; $('endless').hidden = !win; $('again').hidden = !!win;
      const acc = S.shots ? Math.round(100 * Math.min(1, S.landed / S.shots)) : 0; $('stats').innerHTML = [['Wave', G.wave], ['Destroyed', fmt(S.kills)], ['Best chain', S.bestChain], ['Shots grazed', fmt(S.grazes)], ['Accuracy', acc + '%'], ['Earth', Math.ceil(S.earth) + '%'], [rec ? 'New best' : 'Your best', fmt(Math.max(best, S.score))]].map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join('');
      $('submit').hidden = S.demo || S.posted || S.score < 1; $('sent').textContent = ''; $('send').disabled = false; const url = /claude/.test(location.hostname) ? 'https://spacepieter.com' : location.origin + location.pathname; $('share').href = `https://twitter.com/intent/tweet?text=${encodeURIComponent(`I scored ${fmt(S.score)} and reached wave ${G.wave} in AI SPACE DEFENDER. Beat that.`)}&url=${encodeURIComponent(url)}`; show('over'); },
    pauseKey() { if (back) return closePanel(); if (G.mode === 'play' && !P.dead) { G.mode = 'pause'; show('pause'); A.set({ slow: 1 }); setTimeout(() => G.mode === 'pause' && A.suspend(), 120); } else if (G.mode === 'pause') resume(); },
    pick(i) { if (cards[i] && G.mode === 'upgrade' && performance.now() > canPick) choose(cards[i].k); },
    tick(dt) {
      if (G.mode === 'over') { shown = S.score - shown < 2 ? S.score : shown + (S.score - shown) * Math.min(1, dt * 5); put('final', fmt(shown)); return; } if (G.mode !== 'play') return;
      put('score', fmt(S.score)); put('wave', G.wave > LAST_WAVE ? `Wave ${G.wave}, endless` : `Wave ${G.wave} of ${LAST_WAVE}`); sx('chain', Math.max(0, S.chainT / 3.2) * (S.chain > 1)); sx('earth', S.earth / 100); put('earthn', Math.ceil(S.earth)); document.querySelector('.bc').classList.toggle('low', S.earth < 35); sx('oc', P.oc); $('ocwrap').classList.toggle('full', P.oc > .99); $('ocwrap').classList.toggle('on', P.ocOn);
      const h = `${P.hull}/${P.maxHull}`; if (memo.h !== h) { memo.h = h; $('hull').innerHTML = Array.from({ length: P.maxHull }, (_, i) => `<i${i < P.hull ? '' : ' class="x"'}></i>`).join(''); } if (memo.b !== P.bombs) { memo.b = P.bombs; $('bombs').innerHTML = '<i></i>'.repeat(Math.max(0, Math.min(12, P.bombs))); }
      const tm = [['shield', 'Shield'], ['rapid', 'Rapid fire'], ['triple', 'Triple shot'], ['vibe', 'VIBE ×2']].filter(([k]) => P[k] > 0).map(([k, n]) => `${n} ${Math.ceil(P[k])}`).join('|'); if (memo.tm !== tm) { memo.tm = tm; $('timers').innerHTML = tm ? tm.split('|').map((x) => `<span>${x}</span>`).join('') : ''; }
      if (boss) sx('bosshp', boss.dying ? 0 : Math.max(0, boss.hp / boss.max)); if (sayText) { const n = Math.floor((sayT += dt) * 42); const s = sayText.slice(0, n); if (memo.say !== s) { if (n < sayText.length && n % 3 === 0) A.fx('type'); put('say', s); } if (sayT > 2.6 + sayText.length / 42) { sayText = ''; put('say', ''); } }
      if (hintT > 0 && (hintT -= dt) <= 0) $('hint').classList.remove('on'); if (hintT <= 0 && G.phase === 'fight') { if (P.oc > .95) hint(2); else if (P.hull === 1) hint(3); else if (G.wave === 1 && G.pt > 9) hint(1); } } };
  function resume() { A.resume(); G.mode = 'play'; show('hud'); }
  function openPanel(id) { back = id; $(id).hidden = false; A.fx('ui'); if (id === 'board') loadBoard(); $(id).querySelector('[data-close]').focus(); } function closePanel() { if (back) $(back).hidden = true; back = null; A.fx('ui'); }
  async function loadBoard() { $('lbnote').textContent = 'Loading scores…'; $('lb').replaceChildren(); const { online, rows } = await LB.top(); $('lbnote').textContent = !rows.length ? (online ? 'No scores yet. Be the first.' : 'The online board can’t be reached, and there are no scores on this device yet.') : online ? '' : 'The online board can’t be reached. These are scores from this device.';
    const me = store.get('callsign', ''); $('lb').replaceChildren(...rows.slice(0, 20).map((r, i) => { const li = document.createElement('li'); if (r.name === me) li.className = 'me'; for (const [t, v] of [['span', i + 1], ['span', r.name], ['b', fmt(r.score)], ['span', `Wave ${r.wave}`]]) { const e = document.createElement(t); e.textContent = v; li.append(e); } return li; })); }
  function goTitle() { A.resume(); G.mode = 'title'; G.demo = false; E = []; EB = []; PB = []; ITEMS = []; BEAMS = []; MISS = []; portal = boss = nova = null; P.dead = false; P.shield = P.vibe = P.inv = 0; P.aegis = false; P.ocOn = false; P.bl = null; P.up = {}; R.clearFires(); R.setSector(0); A.set({ sector: 0, boss: false, slow: 1 }); show('title'); const b = store.get('best', 0); $('best').textContent = b ? `Your best: ${fmt(b)}` : ''; }
  function launch() { A.start(); G.demo = false; newRun(); }

  document.addEventListener('click', (e) => { const o = e.target.closest('[data-open]'), c = e.target.closest('[data-close]'), k = e.target.closest('#cards button'); A.start(); if (o) openPanel(o.dataset.open); if (c) closePanel(); if (k && performance.now() > canPick) choose(k.dataset.k); });
  $('play').onclick = $('again').onclick = launch; $('resume').onclick = resume; $('quit').onclick = $('home').onclick = goTitle; $('pauseBtn').onclick = () => U.pauseKey(); $('endless').onclick = () => { S.earth = 100; S.posted = false; G.mode = 'play'; draft(); };
  $('submit').onsubmit = async (e) => { e.preventDefault(); const n = LB.clean($('callsign').value); if (n.length < 2) { $('sent').textContent = 'Use at least 2 letters or numbers.'; return; } store.set('callsign', n); $('send').disabled = true; $('sent').textContent = 'Posting…'; const run = S, ok = await LB.add(n, run.score, G.wave, run.kills); run.posted = true; if (S !== run || G.mode !== 'over') return; $('submit').hidden = true; $('sent').textContent = ok ? `Posted as ${n}.` : `The online board can’t be reached. Saved on this device as ${n}.`; };
  for (const [id, k] of [['sMusic', 'music'], ['sSfx', 'sfx'], ['sShake', 'shake'], ['sFlash', 'flash']]) { $(id).value = SET[k]; $(id).oninput = () => { SET[k] = +$(id).value; A.volume(SET.music, SET.sfx); store.set('settings', SET); }; } $('sAuto').checked = SET.auto; $('sAuto').onchange = () => { SET.auto = $('sAuto').checked; store.set('settings', SET); };

  addEventListener('keydown', (e) => { if (e.target.id === 'callsign') return; const c = e.code; if (G.mode === 'play' && /Arrow|Space/.test(c)) e.preventDefault(); if (e.repeat || e.ctrlKey || e.metaKey) return; keys[c] = true;
    if (c === 'KeyM') { A.start(); A.mute(!A.muted); } if (c === 'Escape' || c === 'KeyP') U.pauseKey(); if (G.mode === 'title' && !back && c === 'Space' && !e.target.closest('button,a,input')) { e.preventDefault(); launch(); }
    if (G.mode === 'play') { if (/^Shift|KeyE$/.test(c)) toggleOC(); if (c === 'KeyX' || c === 'KeyB') fireNova(); } if (G.mode === 'upgrade' && /^(Digit|Numpad)[123]$/.test(c)) U.pick(+c.slice(-1) - 1); if (G.mode === 'over' && c === 'KeyR' && !$('again').hidden) launch(); });
  addEventListener('keyup', (e) => { keys[e.code] = false; }); addEventListener('blur', () => { for (const k in keys) keys[k] = false; ptr.fire = false; if (!G.demo && G.mode === 'play' && !P.dead) U.pauseKey(); });
  const c = $('c'); let tid = null, lx = 0, ly = 0;
  c.addEventListener('pointerdown', (e) => { A.start(); if (e.pointerType === 'touch') { ptr.touch = true; document.body.classList.add('touching'); if (tid === null) { tid = e.pointerId; lx = e.clientX; ly = e.clientY; } ptr.fire = true; } else { ptr.touch = false; if (e.button === 2) toggleOC(); else ptr.fire = true; ptr.on = true; ptr.x = e.clientX; ptr.y = e.clientY; ptr.moved = G.real; } });
  addEventListener('pointermove', (e) => { if (e.pointerType === 'touch') { if (e.pointerId !== tid) return; const a = R.toWorld(lx, ly), b = R.toWorld(e.clientX, e.clientY); ptr.dx += (b[0] - a[0]) * 1.3; ptr.dy += (b[1] - a[1]) * 1.3; lx = e.clientX; ly = e.clientY; } else if (e.movementX || e.movementY) { ptr.touch = false; ptr.on = true; ptr.x = e.clientX; ptr.y = e.clientY; ptr.moved = G.real; } });
  const up = (e) => { if (e.pointerType === 'touch') { if (e.pointerId === tid) { tid = null; ptr.fire = false; } } else if (e.button !== 2) ptr.fire = false; }; addEventListener('pointerup', up); addEventListener('pointercancel', up); addEventListener('contextmenu', (e) => { if (e.target === c) e.preventDefault(); });
  $('tNova').onpointerdown = (e) => { e.stopPropagation(); fireNova(); }; $('tOC').onpointerdown = (e) => { e.stopPropagation(); toggleOC(); };
  U.title = goTitle; return U;
})();

(function boot() {
  requestAnimationFrame(() => setTimeout(() => {
    try { R.init($('c'), MODELS.defs, MODELS.icons()); } catch (e) { console.error(e); $('boot').className = 'err'; $('boot').textContent = 'This game needs WebGL 2. Turn on hardware acceleration in your browser, or try another browser.'; return; }
    $('boot').remove(); layout(); addEventListener('resize', layout); A.volume(SET.music, SET.sfx); Object.assign(P, { x: 0, y: 0, vx: 0, vy: 0, bank: 0, up: {}, inv: 0 }); $('callsign').value = store.get('callsign', ''); UI.title();
    const q = new URLSearchParams(location.search); // Vibeverse portal hand-off, as in the original game
    if (q.get('portal') === 'true') { if (q.get('username') && !$('callsign').value) $('callsign').value = LB.clean(q.get('username')); if (/^https?:\/\//.test(q.get('ref') || '')) { $('back').href = q.get('ref'); $('back').hidden = false; } newRun(); }
    if (q.has('demo')) { G.demo = true; newRun(Math.max(1, +q.get('wave') || 1)); }
    last = performance.now(); requestAnimationFrame(frame);
  }, 30));
})();
