/* Online leaderboard on the project's existing Supabase table, with local scores as the fallback.
   Players enter a callsign, never an email. The table's text column is called player_email, so a callsign is stored as
   NAME@v2.example.com: example.com is reserved and can never be a real inbox, it passes the README's optional email
   trigger, and the suffix keeps these scores apart from the 2025 game, whose points were on a different scale. */
const LB = (() => {
  const URL_ = 'https://gnhtszddvxzszcipcydh.supabase.co/rest/v1/leaderboard', TAG = '@v2.example.com', STORE = 'overmind.scores';
  const KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImduaHRzemRkdnh6c3pjaXBjeWRoIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NDA1NTAxMTksImV4cCI6MjA1NjEyNjExOX0.cF8U1uJxRt1nuoBax6K8PTs5kZGYMEfeRN77bzi9thE'; // public anon key, limited by row-level security
  const H = { apikey: KEY, Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json' };
  const call = (u, o = {}) => { const c = new AbortController(), t = setTimeout(() => c.abort(), 6000); return fetch(u, { ...o, headers: { ...H, ...o.headers }, signal: c.signal }).finally(() => clearTimeout(t)); };
  const local = () => { try { return JSON.parse(localStorage.getItem(STORE)) || []; } catch { return []; } };
  const clean = (s) => String(s).toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 12);
  const best = (rows) => { const m = new Map(); for (const r of rows) if (!m.has(r.name) || m.get(r.name).score < r.score) m.set(r.name, r); return [...m.values()].sort((a, b) => b.score - a.score); };
  return { clean,
    async top() {
      try { const r = await call(`${URL_}?select=player_email,score,level_reached,enemies_destroyed&player_email=like.*${encodeURIComponent(TAG)}&order=score.desc&limit=200`); if (!r.ok) throw new Error(r.status);
        const d = await r.json(); return { online: true, rows: best(d.map((x) => ({ name: clean(String(x.player_email).split('@')[0]), score: +x.score || 0, wave: +x.level_reached || 0, kills: +x.enemies_destroyed || 0 }))) }; }
      catch { return { online: false, rows: best(local()) }; } },
    async add(name, score, wave, kills) {
      name = clean(name); try { const l = local(); l.push({ name, score, wave, kills }); localStorage.setItem(STORE, JSON.stringify(best(l).slice(0, 50))); } catch { /* storage may be off */ }
      try { const r = await call(URL_, { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ player_email: name + TAG, score, level_reached: wave, enemies_destroyed: kills }) }); return r.ok; } catch { return false; } } };
})();
