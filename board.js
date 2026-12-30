(function () {
  'use strict';
  const N = window.NB, L = window.NBLive, $ = id => document.getElementById(id), LEN = (Number((window.NB_CONFIG || {}).minutes) || 14) * 60;
  const STAGE = ['Mission 1: Topology', 'Mission 2: Links', 'Mission 3: Subnets', 'Mission 4: WiFi', 'Mission 5: Access', 'Mission 6: Firewall', 'Testing the network', 'Failure round', 'Finished'];
  const get = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) || d; } catch (e) { return d; } };
  const set = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* not stored */ } };
  let room = '', live = {}, extra = { byHand: {}, talk: {}, endAt: 0 }, stop = () => {}, judging = false;
  const num = (v, lo, hi) => Math.min(hi, Math.max(lo, Math.round(Number(v)) || 0));

  function open(code) {
    stop(); room = code; live = {}; set('nb-board-room', room); extra = Object.assign({ byHand: {}, talk: {}, endAt: 0 }, get('nb-board-' + room, {}));
    const url = new URL('index.html', location.href); url.search = L.ready ? '?room=' + room : ''; url.hash = '';
    const q = qrcode(0, 'M'); q.addData(url.href); q.make(); $('qr').innerHTML = q.createSvgTag({ cellSize: 4, margin: 0, scalable: true });
    const svg = $('qr').firstChild; svg.setAttribute('role', 'img'); svg.setAttribute('aria-label', 'QR code to join the game');
    $('room').textContent = L.ready ? room : ''; $('roomlabel').textContent = L.ready ? 'Room code' : 'Scan to play';
    $('url').textContent = url.href.replace(/^https?:\/\//, '').replace(/index\.html.*$/, '');
    $('state').textContent = L.ready ? 'Connecting' : 'Live scores are not set up. Add each team’s score code by hand.'; $('state').className = 'live' + (L.ready ? '' : ' off');
    stop = L.watch(room, t => { live = t; draw(); }, s => { $('state').textContent = s === 'live' ? 'Live' : 'Connection lost. Retrying'; $('state').className = 'live' + (s === 'live' ? '' : ' off'); });
    draw();
  }
  const fresh = () => Array.from(crypto.getRandomValues(new Uint8Array(4)), b => 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'[b % 31]).join('');
  const keep = () => set('nb-board-' + room, extra);

  function teams() {
    const list = Object.keys(live).filter(id => live[id] && typeof live[id].n === 'string').map(id => {
      const t = live[id]; return { id: id, n: t.n.slice(0, 20), s: num(t.s, 0, 35), g: num(t.g, 0, 8), t: num(t.t, 0, 5400), d: !!t.d };
    });
    Object.keys(extra.byHand).forEach(name => {           // a code replaces an unfinished live row of the same name
      const h = extra.byHand[name], i = list.findIndex(t => t.n.trim().toLowerCase() === name);
      const row = { id: i >= 0 ? list[i].id : 'hand-' + name, n: h.n, s: h.s, g: 8, t: h.t, d: true };
      if (i < 0) list.push(row); else if (!list[i].d) list[i] = row;
    });
    list.forEach(t => { t.x = num(extra.talk[t.id], 0, 5); t.all = t.s + t.x; });
    return list.sort((a, b) => b.all - a.all || a.t - b.t || a.n.localeCompare(b.n));
  }
  function make(id) {
    const li = document.createElement('li'); li.className = 'team'; li.dataset.id = id;
    li.innerHTML = '<div><span class="r"></span><span class="n"></span><span class="p"><span class="pips">' + '<i></i>'.repeat(6) + '</span><small></small></span><span style="display:flex;align-items:center;gap:1em"><span class="judge" hidden><button type="button" data-d="-1" aria-label="Remove a presentation point">−</button><span></span><button type="button" data-d="1" aria-label="Add a presentation point">+</button></span><span class="s"></span></span></div>';
    li.addEventListener('click', e => { const b = e.target.closest('[data-d]'); if (!b) return; extra.talk[id] = num((extra.talk[id] || 0) + Number(b.dataset.d), 0, 5); keep(); draw(); });
    return li;
  }
  function draw() {
    const list = teams(), ul = $('rows'), have = {}; [...ul.children].forEach(li => { have[li.dataset.id] = li; });
    $('empty').hidden = list.length > 0;
    if (!list.length) $('empty').innerHTML = '<h2>Waiting for the first team</h2><p>One device for each team. Scan the code, choose a team name and start.</p>';
    const h = Math.max(74, Math.min(104, (innerHeight - 190) / Math.max(5, list.length))); ul.style.setProperty('--h', h + 'px'); ul.style.height = h * list.length + 'px';
    list.forEach((t, i) => {
      const li = have[t.id] || ul.appendChild(make(t.id)); delete have[t.id];
      li.style.transform = 'translateY(' + i * h + 'px)'; li.classList.toggle('first', i === 0 && t.all > 0);
      const q = s => li.querySelector(s); q('.r').textContent = i + 1; q('.n').textContent = t.n; q('.s').textContent = t.all;
      li.querySelectorAll('.pips i').forEach((p, k) => p.classList.toggle('on', k < t.g));
      q('small').textContent = STAGE[t.g] + (t.d ? ' in ' + Math.floor(t.t / 60) + ' min ' + t.t % 60 + ' s' : '') + (t.x ? ', plus ' + t.x + ' for presenting' : '');
      q('.judge').hidden = !judging; q('.judge span').textContent = t.x;
    });
    Object.values(have).forEach(li => li.remove());
  }

  function time() {
    const left = extra.endAt ? Math.max(0, Math.ceil((extra.endAt - Date.now()) / 1000)) : LEN;
    $('time').textContent = extra.endAt && !left ? 'Time' : Math.floor(left / 60) + ':' + String(left % 60).padStart(2, '0'); $('start').textContent = extra.endAt ? 'Reset' : 'Start';
  }
  $('start').onclick = () => { extra.endAt = extra.endAt ? 0 : Date.now() + LEN * 1000; keep(); time(); };
  $('judge').onclick = e => { judging = !judging; e.currentTarget.setAttribute('aria-pressed', judging); draw(); };
  $('addbtn').onclick = e => { const f = $('add'); f.hidden = !f.hidden; e.currentTarget.setAttribute('aria-expanded', !f.hidden); if (!f.hidden) $('an').focus(); };
  $('new').onclick = () => { $('confirm').hidden = false; $('no').focus(); };
  $('no').onclick = () => { $('confirm').hidden = true; };
  $('yes').onclick = () => { $('confirm').hidden = true; open(fresh()); time(); };
  $('add').onsubmit = e => {
    e.preventDefault(); const n = $('an').value.trim().replace(/\s+/g, ' '), r = n && N.readCode(n, $('ac').value), err = $('ae'); err.hidden = !!r;
    if (!r) { err.textContent = 'That code does not match that team name. Check both and try again.'; return; }
    extra.byHand[n.toLowerCase()] = { n: n, s: r.score, t: r.secs }; keep(); draw(); $('an').value = $('ac').value = ''; $('an').focus();
  };
  addEventListener('resize', draw); setInterval(time, 500);
  const asked = (new URLSearchParams(location.search).get('room') || '').toUpperCase(), old = get('nb-board-room', '');
  open(L.roomOk(asked) ? asked : L.roomOk(old) ? old : fresh()); time();
})();
