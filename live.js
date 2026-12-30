/* Talks to the live scoreboard over plain web requests. A team device holds no open connection. */
(function (root) {
  'use strict';
  const cfg = root.NB_CONFIG || {};
  const base = String(cfg.databaseUrl || '').trim().replace(/\/+$/, '');
  const ready = /^https?:\/\/[^\s/]+(:\d+)?$/.test(base);
  const roomOk = r => /^[A-Z0-9]{4}$/.test(r);
  const teamsUrl = room => base + '/rooms/' + room + '/teams';

  // Keeps trying until the newest score has been saved.
  function sender(onState) {
    let next = null, busy = false, wait = 1500, timer = null;
    async function go() {
      if (busy || !next) return;
      busy = true; const job = next; onState('saving');
      const stop = new AbortController(), limit = setTimeout(() => stop.abort(), 8000);
      try {
        const res = await fetch(teamsUrl(job.room) + '/' + job.id + '.json', { method: 'PUT', body: JSON.stringify(job.data), signal: stop.signal });
        if (!res.ok) throw new Error('HTTP ' + res.status);
        if (next === job) next = null;
        wait = 1500; onState('live');
      } catch (e) {
        onState('off'); clearTimeout(timer); timer = setTimeout(go, wait); wait = Math.min(wait * 2, 15000);
      } finally { clearTimeout(limit); busy = false; }
      if (next && next !== job) go();
    }
    addEventListener('online', go);
    return { send(room, id, data) { if (!ready || !roomOk(room)) return; next = { room, id, data: Object.assign({}, data, { u: { '.sv': 'timestamp' } }) }; go(); } };
  }

  // The scoreboard's one open connection. Falls back to asking every few seconds.
  function watch(room, onTeams, onState) {
    if (!ready) return () => {};
    let teams = {}, src = null, poll = null, closed = false, again = null;
    const put = (path, data) => {
      const parts = path.split('/').filter(Boolean);
      if (!parts.length) teams = data || {};
      else if (parts.length === 1) { if (data === null) delete teams[parts[0]]; else teams[parts[0]] = data; }
      else { const t = teams[parts[0]] = teams[parts[0]] || {}; t[parts[1]] = data; }
      onTeams(teams);
    };
    async function ask() {
      try { const r = await fetch(teamsUrl(room) + '.json'); if (!r.ok) throw 0; teams = (await r.json()) || {}; if (!closed) { onTeams(teams); onState('live'); } }
      catch (e) { if (!closed) onState('off'); }
    }
    function open() {
      if (closed) return;
      src = new EventSource(teamsUrl(room) + '.json');
      src.addEventListener('put', e => { const m = JSON.parse(e.data); put(m.path, m.data); onState('live'); clearInterval(poll); poll = null; });
      src.addEventListener('patch', e => { const m = JSON.parse(e.data); Object.keys(m.data || {}).forEach(k => put(m.path.replace(/\/$/, '') + '/' + k, m.data[k])); });
      const fail = () => { src.close(); if (!poll) { ask(); poll = setInterval(ask, 4000); } clearTimeout(again); again = setTimeout(open, 15000); };
      src.addEventListener('cancel', fail); src.onerror = fail;
    }
    open();
    return () => { closed = true; clearInterval(poll); clearTimeout(again); if (src) src.close(); };
  }
  root.NBLive = { ready, roomOk, sender, watch };
})(window);
