/* Best scores on this device, kept in the browser's localStorage. Nothing is sent anywhere. */
const LB = (() => {
  const STORE = 'overmind.scores';
  const read = () => { try { const l = JSON.parse(localStorage.getItem(STORE)); return Array.isArray(l) ? l : []; } catch { return []; } };
  const clean = (s) => String(s).toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 12);
  const best = (rows) => { const m = new Map(); for (const r of rows) if (!m.has(r.name) || m.get(r.name).score < r.score) m.set(r.name, r); return [...m.values()].sort((a, b) => b.score - a.score); };
  try { for (const k of ['spaceGameApiLeaderboard', 'spaceGameLeaderboard']) localStorage.removeItem(k); } catch { /* storage may be off */ } // the 2025 game cached other players' emails here
  return { clean, top: () => best(read()),
    add(name, score, wave, kills) { try { localStorage.setItem(STORE, JSON.stringify(best([...read(), { name: clean(name), score, wave, kills }]).slice(0, 50))); return true; } catch { return false; } } };
})();
