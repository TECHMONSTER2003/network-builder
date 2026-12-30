(function () {
  'use strict';
  const N = window.NB, L = window.NBLive, cfg = window.NB_CONFIG || {};
  const LIMIT = (Number(cfg.minutes) || 14) * 60, KEY = 'network-builder-v1';
  const app = document.getElementById('app'), say = t => { document.getElementById('say').textContent = t; };
  const esc = t => String(t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const wait = ms => new Promise(r => setTimeout(r, ms));

  const NAMES = ['Topology', 'Links', 'Subnets', 'WiFi', 'Access', 'Firewall'];
  let S = null, V = null, sel = null, sure = false, chosen = null, editing = false, liveState = '', tick = null, runId = 0;

  /* ---------- saving ---------- */
  function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* private mode: play on without saving */ } }
  function load() { try { const s = JSON.parse(localStorage.getItem(KEY)); return s && s.v === 1 ? s : null; } catch (e) { return null; } }
  const total = () => S.pts.reduce((a, b) => a + (b || 0), 0) + (S.bonus || 0);
  const secs = () => Math.min(LIMIT, Math.round(((S.buildEnd || Date.now()) - S.start) / 1000));
  const push = L.sender(st => { liveState = st; paintLive(); });
  function sync() { if (S && S.room) push.send(S.room, S.id, { n: S.team, s: total(), g: Math.min(8, S.stage), t: secs(), d: S.stage >= 8 }); }
  function commit() { save(); sync(); }

  function begin(team, room, members) {
    const seed = crypto.getRandomValues(new Uint32Array(1))[0];
    S = { v: 1, id: Array.from(crypto.getRandomValues(new Uint8Array(10)), b => 'abcdefghijklmnopqrstuvwxyz234567'[b % 32]).join(''),
      room: room, team: team, members: members, seed: seed, start: Date.now(), stage: 0, tried: false, locked: false,
      pts: [null, null, null, null, null, null], bonus: null, pick: null, ran: false,
      a: { links: [], sel: {}, subnets: {}, wifi: { aps: [], staff: '', guest: '' }, cards: N.variant(seed).cards, access: [], order: N.variant(seed).order } };
    V = N.variant(seed); commit(); render(true); startClock();
  }

  /* ---------- clock ---------- */
  function startClock() { clearInterval(tick); tick = setInterval(clock, 500); clock(); }
  function clock() {
    if (!S || S.stage > 5) return clearInterval(tick);
    const left = Math.max(0, LIMIT - Math.floor((Date.now() - S.start) / 1000)), el = document.getElementById('clock');
    if (el) { el.textContent = Math.floor(left / 60) + ':' + String(left % 60).padStart(2, '0'); el.classList.toggle('low', left <= 120); }
    if (left === 0) {
      if (S.pts[S.stage] === null) S.pts[S.stage] = results(S.stage).filter(c => c.ok).length;
      S.pts = S.pts.map(p => p || 0); S.timeUp = true; S.buildEnd = S.start + LIMIT * 1000; S.stage = 6; S.past = []; editing = false; sure = false; S.locked = false; S.tried = false; commit(); render(true); say('Time is up. Starting the test run.');
    }
  }

  /* ---------- scoring ---------- */
  function results(i) {
    const a = S.a;
    return [() => N.score1(a.links), () => N.score2(a.sel), () => N.score3(V.needs, a.subnets), () => N.score4(a.wifi, V.neighbour), () => N.score5(V.cards, a.access), () => N.score6(a.order)][i]();
  }
  function missing(i) {                       // what still has to be answered before testing
    const a = S.a;
    if (i === 0) return a.links.length ? '' : 'Join at least two sites first.';
    if (i === 1) { if (N.LINKS.some(l => !a.sel[l.id])) return 'Choose one option in every row.'; return N.cost(a.sel) > N.BUDGET ? 'You are over budget. Change something.' : ''; }
    if (i === 2) return V.needs.some(n => !a.subnets[n.id]) ? 'Pick a size for every row.' : '';
    if (i === 3) return a.wifi.aps.length < 2 ? 'Place both access points.' : (!a.wifi.staff || !a.wifi.guest) ? 'Answer both questions below the plan.' : '';
    if (i === 4) return V.cards.some((c, k) => !a.access[k]) ? 'Decide for every person and device.' : '';
    return '';
  }

  /* ---------- the map ---------- */
  const POS = { dc: [88, 42], dr: [272, 42], ho: [318, 128], home: [42, 128], c1: [62, 214], c2: [180, 214], c3: [298, 214], net: [180, 122], quar: [180, 160] };
  const LABEL = { dc: 'Data centre', dr: 'DR site', ho: 'Head office', home: 'Home', c1: 'Cafe Madurai', c2: 'Cafe Salem', c3: 'Cafe Trichy' };
  const ICON = {
    rack: c => `<g fill="${c}"><rect x="-11" y="-11" width="22" height="6" rx="1.5"/><rect x="-11" y="-3" width="22" height="6" rx="1.5"/><rect x="-11" y="5" width="22" height="6" rx="1.5"/></g>`,
    cup: c => `<path d="M-10-7H7V2a8 8 0 0 1-8 8h-1a8 8 0 0 1-8-8ZM7-4h3a4 4 0 0 1 0 8H7" fill="none" stroke="${c}" stroke-width="3" stroke-linejoin="round"/>`,
    office: c => `<g fill="${c}"><path d="M-10 11V-11H4V11ZM6 11V-3h6V11Z"/></g><g fill="#FBFDFA"><rect x="-7" y="-7" width="3" height="3"/><rect x="-2" y="-7" width="3" height="3"/><rect x="-7" y="-1" width="3" height="3"/><rect x="-2" y="-1" width="3" height="3"/></g>`,
    house: c => `<path d="M-11 0 0-10 11 0M-7-2V10H7V-2" fill="none" stroke="${c}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/>`
  };
  function map() {
    const a = S.a, join = S.stage === 0 && !S.locked;
    const wires = a.links.map(l => { const [p, q] = l.split('-'), core = l === 'dc-dr', second = q[0] === 'c' && p === 'dr'; return `<line class="wire${core ? ' main' : second ? ' second' : ''}" x1="${POS[p][0]}" y1="${POS[p][1]}" x2="${POS[q][0]}" y2="${POS[q][1]}"/>`; }).join('');
    const vpn = S.pts[1] !== null && a.sel.home ? `<line class="wire second" x1="${POS.home[0]}" y1="${POS.home[1]}" x2="${POS.dc[0]}" y2="${POS.dc[1]}"/>` : '';
    const tagOf = id => {
      if (S.pts[2] !== null) { if (id === 'ho') return '/' + a.subnets.ho; if (id === 'dc') return '/' + a.subnets.srv; if (id[0] === 'c') return '/' + a.subnets.cafe; }
      if (S.pts[1] !== null) { const m = { ho: a.sel.hoMain, c1: a.sel.cfMain, c2: a.sel.cfMain, c3: a.sel.cfMain, home: a.sel.home }[id]; return m ? { bb: 'Broadband', ill: 'ILL', mpls: 'MPLS', vpn: 'VPN' }[m] : ''; }
      return '';
    };
    const site = (id, icon) => {
      const [x, y] = POS[id], core = id === 'dc' || id === 'dr', can = join && id !== 'home', t = tagOf(id);
      return `<g class="site${core ? ' core' : ''}${sel === id ? ' sel' : ''}${can ? '' : ' fixed'}" ${can ? `data-act="site" data-id="${id}" role="button" tabindex="0" aria-pressed="${sel === id}" aria-label="${LABEL[id]}${sel && sel !== id ? ', join or remove link' : ''}"` : ''} transform="translate(${x} ${y})">
        <rect class="hit" x="-42" y="-30" width="84" height="66"/><rect class="face" x="-24" y="-20" width="48" height="38" rx="11"/>${ICON[icon](core ? '#A9DDB4' : '#1E3A2C')}
        <text y="${core ? -26 : 32}">${LABEL[id]}</text>${t ? `<text class="tag" x="${id === 'ho' ? -28 : 28}" y="-8" style="text-anchor:${id === 'ho' ? 'end' : 'start'}">${esc(t)}</text>` : ''}</g>`;
    };
    const place = (id, t) => `<g transform="translate(${POS[id][0]} ${POS[id][1]})"><rect x="-38" y="-12" width="76" height="24" rx="12" fill="#FFD166"/><text y="4" style="font:700 12px var(--text);fill:#1E3A2C;text-anchor:middle">${t}</text></g>`;
    return `<div class="mapbox"><svg id="map" viewBox="0 0 360 254" ${join ? 'role="group"' : 'role="img"'} aria-label="Map of the coffee chain with ${a.links.length} links">
      ${wires}${vpn}${site('dc', 'rack')}${site('dr', 'rack')}${site('ho', 'office')}${site('home', 'house')}${site('c1', 'cup')}${site('c2', 'cup')}${site('c3', 'cup')}${S.stage === 6 ? place('net', 'Internet') + place('quar', 'Quarantine') : ''}<g id="fly"></g></svg></div>`;
  }

  /* ---------- small pieces ---------- */
  const leader = i => S.members.length ? S.members[i % S.members.length] : 'Player ' + (i % 4 + 1);
  const bar = () => `<header class="bar"><b>${esc(S.team)}</b>${S.room && L.ready ? '<span class="live" id="live"></span>' : ''}<span class="pts num">${total()} pts</span>${S.stage < 6 ? '<span class="clock" id="clock" role="timer">14:00</span>' : ''}</header>`;
  function paintLive() { const e = document.getElementById('live'); if (!e) return; e.className = 'live' + (liveState === 'off' ? ' off' : ''); e.textContent = { live: 'Live', saving: 'Saving', off: 'Offline, retrying' }[liveState] || ''; }
  const steps = () => `<div class="steps" role="img" aria-label="Mission ${S.stage + 1} of 6">${NAMES.map((n, i) => `<i class="${i < S.stage ? 'done' : i === S.stage ? 'now' : ''}"></i>`).join('')}</div>`;
  const chips = (list, on, act, extra) => `<div class="chips">${list.map(o => `<button type="button" class="chip ${extra || ''}" data-act="${act}" data-v="${o[0]}" aria-pressed="${String(on) === String(o[0])}">${o[1]}</button>`).join('')}</div>`;
  const list = rs => `<ul class="res">${rs.map(r => `<li class="${r.ok ? 'yes' : 'no'}"><span class="m" aria-label="${r.ok ? 'Correct' : 'Wrong'}">${r.ok ? '✓' : '✕'}</span><div><b>${esc(r.t)}</b><span class="small">${esc(r.why)}</span></div></li>`).join('')}</ul>`;

  /* ---------- the six missions ---------- */
  const BRIEF = [
    ['Join the sites', 'Three cafes stand in for all 40. The tills must stay open even if the data centre fails.', 'Tap one site, then another, to join them. Do it again to remove the link.'],
    ['Choose the links', 'You have ' + N.BUDGET + ' coins for the whole company. Prices for cafes cover all 40.', 'Pick one option in each row.'],
    ['Size the subnets', 'Choose the smallest size that fits. Bigger ones waste addresses.', 'Size = 2^(32 − slash). Usable = size − 2.'],
    ['Plan the cafe WiFi', '', 'Tap a white or yellow square to place an access point. Tap it again to change its channel, and past the last channel to remove it.'],
    ['Decide who gets in', 'You are the access control server. Five requests have just arrived.', 'Send each one to the right place.'],
    ['Order the firewall rules', 'The firewall reads from the top and stops at the first rule that matches.', 'Use the arrows to put the rules in a safe order.']
  ];
  const BODY = [
    () => { const n = S.a.links.length; return `<p class="note" aria-live="polite">${sel ? `<b>${LABEL[sel]}</b> is selected. Tap the site to join it to.` : n ? n + (n === 1 ? ' link so far.' : ' links so far.') : 'Tap any site on the map to start.'}</p>`; },
    () => { const c = N.cost(S.a.sel), over = c > N.BUDGET; return `<div><p class="dark" style="display:flex;justify-content:space-between"><span>${over ? 'Over budget' : 'Spent'}</span><span class="num">${c} of ${N.BUDGET} coins</span></p><div class="budget${over ? ' over' : ''}"><i style="width:${Math.min(100, c / N.BUDGET * 100)}%"></i></div></div>` +
      N.LINKS.map(l => `<fieldset class="group" data-row="${l.id}"><legend>${l.t}</legend>${chips(l.opts.map(o => [o[0], `${o[1]}<small class="num">${o[2]} ${o[2] === 1 ? 'coin' : 'coins'}</small>`]), S.a.sel[l.id], 'link')}</fieldset>`).join(''); },
    () => V.needs.map(n => `<fieldset class="group" data-row="${n.id}"><legend><span>${n.t}</span><span class="num">${n.n}</span></legend>${chips(N.SLASHES.map(p => [p, '/' + p]), S.a.subnets[n.id], 'subnet', 'mono')}</fieldset>`).join(''),
    () => {
      const w = S.a.wifi; let h = '';
      N.PLAN.forEach((r, y) => [...r].forEach((t, x) => {
        const ap = w.aps.find(a => a.x === x && a.y === y), sit = t === 'S' || t === 'C';
        h += `<button type="button" class="cell t-${t}${t === 'O' ? ' hot' : ''}${sit && N.covered(w.aps, x, y) ? ' cov' : ''}" ${sit ? `data-act="cell" data-x="${x}" data-y="${y}"` : 'disabled'} aria-label="${{ S: 'Table', C: 'Counter', K: 'Kitchen', O: 'Oven', T: 'Store room' }[t]} row ${y + 1}, column ${x + 1}${ap ? ', access point on channel ' + ap.ch : ''}">${ap ? `<span class="ap">${ap.ch}</span>` : t === 'O' ? 'Oven' : ''}</button>`;
      }));
      return `<p class="note warn">The shop next door already uses <b>channel ${V.neighbour}</b>.</p><div class="plan">${h}</div>
        <div class="key"><span style="--k:#fff">Tables</span><span style="--k:#F7E7BF">Counter</span><span style="--k:#CFDAD2">Kitchen</span><span style="--k:#A8B8AD">Store</span><span style="--k:#8DBC9F">Has signal</span></div>
        <p class="small num">${w.aps.length} of 2 access points placed. The number on each one is its channel.</p>
        <fieldset class="group" data-row="staff"><legend>How do staff join?</legend>${chips([['open', 'No password'], ['psk', 'One shared password'], ['dot1x', 'Own login (802.1X)']], w.staff, 'wifi')}</fieldset>
        <fieldset class="group" data-row="guest"><legend>How do customers join?</legend>${chips([['same', 'Same network as staff'], ['hide', 'Staff network, hidden name'], ['sep', 'Separate guest network']], w.guest, 'wifi')}</fieldset>`;
    },
    () => V.cards.map((c, i) => `<fieldset class="group card" data-row="${i}"><legend>${N.PEOPLE[c][0]}</legend>${chips(N.PLACES, S.a.access[i], 'access')}</fieldset>`).join(''),
    () => `<ol class="rules">${S.a.order.map((id, i) => { const r = N.RULES[id]; return `<li class="rule"><span class="n">${i + 1}</span><span class="w"><b>${r.from}</b>to ${r.to}</span><span class="act ${r.act}">${r.act}</span><button type="button" class="mv" data-act="up" data-i="${i}" aria-label="Move rule ${i + 1} up" ${i ? '' : 'disabled'}>↑</button><button type="button" class="mv" data-act="down" data-i="${i}" aria-label="Move rule ${i + 1} down" ${i < 4 ? '' : 'disabled'}>↓</button></li>`; }).join('')}</ol>`
  ];

  function mission() {
    const i = S.stage, b = BRIEF[i];
    if (S.locked) {
      const rs = results(i), p = S.pts[i], last = i === 5;
      return bar() + `<main class="play">${map()}<section class="panel in">${steps()}<div><p class="dark">Mission ${i + 1}: ${NAMES[i]}</p><h2>${p} of 5 points</h2></div>${list(rs)}<p class="small">Remember the reasons. You will explain some of them to the class.</p></section></main>
        <div class="foot"><button class="btn" data-act="next">${last ? 'Test the whole network' : 'Next: ' + NAMES[i + 1]}</button></div>`;
    }
    const miss = missing(i), past = (S.past || []).length;
    return bar() + `<main class="play${i ? ' solo' : ''}">${map()}<section class="panel">${steps()}
      <p class="lead">Lead engineer: ${esc(leader(i))}</p>
      <div><p class="dark">Mission ${i + 1}: ${NAMES[i]}</p><h2>${b[0]}</h2></div>
      ${b[1] ? `<p>${b[1]}</p>` : ''}<p class="small">${b[2]}</p>
      ${S.tried ? `<p class="note warn in"><b>${S.got} of 5 checks passed</b> on your first try. Discuss it, change what you think is wrong, then lock it in.</p>` : ''}
      ${BODY[i]()}
      <div class="chips"><button type="button" class="quiet" data-act="clear">Clear this mission</button>${i === 0 ? '<button type="button" class="quiet" data-act="details">Change team details</button>' : ''}</div></section></main>
      <div class="foot">${sure && !miss ? '<button class="btn alt" data-act="keep">Keep editing</button><button class="btn" data-act="lock">Yes, lock it for good</button>' : `<button class="btn alt undo" data-act="undo" ${past ? '' : 'disabled'}>Undo</button>` + (miss ? `<button class="btn" disabled>${miss}</button>` : S.tried ? '<button class="btn" data-act="ask">Lock it in</button>' : '<button class="btn" data-act="test">Check our answer</button>')}</div>`;
  }

  /* ---------- test run ---------- */
  function runStage() {
    const js = N.journeys(V, S.a);
    return bar() + `<main class="play">${map()}<section class="panel"><div><p class="dark">${S.timeUp ? 'Time is up' : 'All six missions are done'}</p><h2>Opening day at 40 cafes</h2></div>
      <p>Six real journeys now go through the network you designed.</p><ul class="res" id="trips">${S.ran ? js.map(trip).join('') : ''}</ul></section></main>
      <div class="foot"><button class="btn" data-act="${S.ran ? 'fail' : 'run'}" id="go">${S.ran ? 'Continue' : 'Open the cafes'}</button></div>`;
  }
  const trip = j => `<li class="${j.ok ? 'yes' : 'no'} in"><span class="m" aria-label="${j.ok ? 'Good' : 'Problem'}">${j.ok ? '✓' : '✕'}</span><div><b>${j.t}</b><span class="small">${j.msg}</span></div></li>`;
  async function play() {
    const me = ++runId, js = N.journeys(V, S.a), ul = document.getElementById('trips'), go = document.getElementById('go');
    go.disabled = true; go.textContent = 'Running';
    for (const j of js) {
      if (!calm) await fly(j); if (me !== runId || S.stage !== 6) return;
      ul.insertAdjacentHTML('beforeend', trip(j)); say(j.t + '. ' + j.msg); await wait(calm ? 100 : 650);
    }
    if (me !== runId) return;
    S.ran = true; save(); go.disabled = false; go.textContent = 'Continue'; go.dataset.act = 'fail';
  }
  function fly(j) {
    return new Promise(done => {
      const g = document.getElementById('fly'); if (!g) return done();
      const [a, b] = j.path.map(k => POS[k]); g.innerHTML = '<circle class="packet" r="9"/>'; const c = g.firstChild, t0 = performance.now(), stop = j.ok ? 1 : 0.6;
      (function step(t) {
        const k = Math.min(stop, (t - t0) / 800); c.setAttribute('cx', a[0] + (b[0] - a[0]) * k); c.setAttribute('cy', a[1] + (b[1] - a[1]) * k);
        if (k < stop) requestAnimationFrame(step); else { if (!j.ok) c.classList.add('bad'); setTimeout(() => { g.innerHTML = ''; done(); }, 350); }
      })(t0);
    });
  }

  /* ---------- failure round ---------- */
  function failStage() {
    const f = N.FAILURES[V.failure], live = f.live(S.a), done = S.pick !== null, good = S.pick === f.best;
    return bar() + `<main class="wrap in"><p class="note warn"><b>Alert.</b> Worth up to 5 bonus points.</p><div><h2>${f.t}</h2></div><p>${f.d}</p>
      <div class="card ${live ? 'mint' : ''}">${list([{ ok: live, t: live ? f.yes : f.no, why: live ? 'Your design earns 3 points.' : 'Your design earns no points here.' }])}</div>
      <fieldset class="group"><legend>${f.q}</legend><div class="chips" style="flex-direction:column">${f.opts.map((o, i) => `<button type="button" class="chip" data-act="pick" data-v="${i}" aria-pressed="${(done ? S.pick : chosen) === i}" ${done ? 'disabled' : ''}>${o}</button>`).join('')}</div></fieldset>
      ${done ? `<p class="note in">${good ? '<b>Right call.</b> 2 more points.' : '<b>Not the best first step.</b> The better answer: ' + f.opts[f.best][0].toLowerCase() + f.opts[f.best].slice(1) + '.'}</p>` : ''}</main>
      <div class="foot">${done ? '<button class="btn" data-act="end">See our score</button>' : `<button class="btn" data-act="decide" ${chosen === null ? 'disabled' : ''}>${chosen === null ? 'Choose a response' : 'Confirm this response'}</button>`}</div>`;
  }

  /* ---------- end ---------- */
  function endStage() {
    const order = NAMES.map((n, i) => [i, S.pts[i] || 0]).sort((a, b) => b[1] - a[1] || a[0] - b[0]), top = order[0], low = order[5];
    const ask = [`Which topology did you choose, and why?`, `Your strongest part was ${NAMES[top[0]]}. What made it work?`, low[1] < 5 ? `${NAMES[low[0]]} scored ${low[1]}. What would you change?` : 'You had 10 more coins. Where would you spend them?'];
    const t = secs();
    return bar() + `<main class="wrap in"><div><p class="dark">${esc(S.team)}</p><p class="score num">${total()}<span style="font-size:.4em;letter-spacing:0;color:var(--body)"> / 35</span></p><p class="num">Built in ${Math.floor(t / 60)} min ${t % 60} s</p></div>
      <div class="card">${NAMES.map((n, i) => `<p style="display:flex;justify-content:space-between;padding:5px 0"><span>${n}</span><b class="num dark">${S.pts[i] || 0} / 5</b></p>`).join('')}<p style="display:flex;justify-content:space-between;padding:5px 0"><span>Failure round</span><b class="num dark">${S.bonus || 0} / 5</b></p></div>
      <div class="card mint"><h3>Prepare your 90 seconds</h3><ol style="margin:10px 0 0;padding-left:22px">${ask.map(q => `<li style="padding:4px 0">${q}</li>`).join('')}</ol></div>
      <div class="card"><p class="small">If your score is not on the big screen, read out this code</p><p class="big-code" id="code">${N.makeCode(S.team, total(), t)}</p></div>
      <button class="btn alt wide" data-act="again">Start a new game</button><div id="sure"></div></main>`;
  }

  /* ---------- join ---------- */
  function joinStage() {
    const q = (new URLSearchParams(location.search).get('room') || '').toUpperCase(), room = editing ? S.room : L.roomOk(q) ? q : '', was = editing ? S : { team: '', members: [] };
    return `<main class="wrap" style="padding-top:34px;padding-bottom:40px"><div><p class="dark">Network Builder</p><h1 style="margin-top:6px">Design a network for a growing coffee chain</h1></div>
      <p>One head office, 40 cafes, one data centre and a DR site. Six missions, ${LIMIT / 60} minutes, one device for the whole team.</p>
      <form id="join" class="card" style="display:flex;flex-direction:column;gap:16px" novalidate>
        <div><label for="team">Team name</label><input class="field" id="team" maxlength="20" autocomplete="off" enterkeyhint="next" required value="${esc(was.team)}"></div>
        <div><label for="who">Player names, separated by commas</label><input class="field" id="who" maxlength="120" autocomplete="off" aria-describedby="whoh" value="${esc(was.members.join(', '))}"><p class="small" id="whoh" style="margin-top:6px">Used to take turns. They stay on this device.</p></div>
        ${L.ready ? `<div><label for="room">Room code from the big screen</label><input class="field code" id="room" maxlength="4" autocomplete="off" autocapitalize="characters" value="${room}"></div>` : ''}
        <p id="err" class="note warn" role="alert" hidden></p>${editing ? '<button class="btn wide">Save details</button><button type="button" class="btn alt wide" data-act="back">Cancel</button>' : '<button class="btn wide">Start the clock</button>'}</form></main>`;
  }

  /* ---------- draw ---------- */
  function render(top) {
    if (!S || editing) app.innerHTML = joinStage();
    else app.innerHTML = S.stage < 6 ? mission() : S.stage === 6 ? runStage() : S.stage === 7 ? failStage() : endStage();
    paintLive(); if (S) clock(); if (top) scrollTo(0, 0);
  }
  function redraw(focus) { render(false); if (focus) { const e = app.querySelector(focus); if (e) e.focus({ preventScroll: true }); } }

  /* ---------- undo ---------- */
  // Keeps the last 40 states of this mission. It survives a refresh and empties when an answer is locked.
  function snap() { S.past = (S.past || []).concat(JSON.stringify(S.a)).slice(-40); sure = false; }
  function clearMission() {
    const a = S.a, blank = [() => { a.links = []; }, () => { a.sel = {}; }, () => { a.subnets = {}; }, () => { a.wifi = { aps: [], staff: '', guest: '' }; }, () => { a.access = []; }, () => { a.order = V.order.slice(); }];
    const before = JSON.stringify(a); snap(); blank[S.stage](); if (JSON.stringify(a) === before) S.past.pop();
  }

  /* ---------- input ---------- */
  const ACT = {
    site(e) {
      const id = e.dataset.id;
      if (!sel) sel = id; else if (sel === id) sel = null;
      else { snap(); const k = N.key(sel, id), i = S.a.links.indexOf(k); if (i < 0) S.a.links.push(k); else S.a.links.splice(i, 1); say((i < 0 ? 'Joined ' : 'Removed the link between ') + LABEL[sel] + ' and ' + LABEL[id]); sel = null; }
      save(); redraw(`[data-id="${id}"]`);
    },
    link(e) { const r = e.closest('[data-row]').dataset.row; if (S.a.sel[r] === e.dataset.v) return; snap(); S.a.sel[r] = e.dataset.v; save(); redraw(`[data-row="${r}"] [data-v="${e.dataset.v}"]`); },
    subnet(e) { const r = e.closest('[data-row]').dataset.row; if (S.a.subnets[r] === Number(e.dataset.v)) return; snap(); S.a.subnets[r] = Number(e.dataset.v); save(); redraw(`[data-row="${r}"] [data-v="${e.dataset.v}"]`); },
    wifi(e) { const r = e.closest('[data-row]').dataset.row; if (S.a.wifi[r] === e.dataset.v) return; snap(); S.a.wifi[r] = e.dataset.v; save(); redraw(`[data-row="${r}"] [data-v="${e.dataset.v}"]`); },
    access(e) { const r = e.closest('[data-row]').dataset.row; if (S.a.access[r] === e.dataset.v) return; snap(); S.a.access[r] = e.dataset.v; save(); redraw(`[data-row="${r}"] [data-v="${e.dataset.v}"]`); },
    cell(e) {
      snap(); const x = Number(e.dataset.x), y = Number(e.dataset.y), aps = S.a.wifi.aps, i = aps.findIndex(a => a.x === x && a.y === y);
      if (i >= 0) { const c = N.CHANNELS.indexOf(aps[i].ch); if (c === N.CHANNELS.length - 1) aps.splice(i, 1); else aps[i].ch = N.CHANNELS[c + 1]; }
      else if (aps.length < 2) aps.push({ x: x, y: y, ch: 1 }); else { say('Both access points are placed. Tap one until it disappears to move it.'); aps[1].x = x; aps[1].y = y; }
      save(); redraw(`[data-x="${x}"][data-y="${y}"]`);
    },
    up(e) { move(Number(e.dataset.i), -1); }, down(e) { move(Number(e.dataset.i), 1); },
    test() { const n = results(S.stage).filter(c => c.ok).length; S.tried = true; S.got = n; sure = false; if (n === 5) return lock(); save(); render(true); say(n + ' of 5 checks passed'); },
    ask() { sure = true; redraw('[data-act=lock]'); say('Lock this answer for good?'); },
    keep() { sure = false; redraw('[data-act=ask]'); },
    lock: () => lock(),
    undo() { if (!S.past || !S.past.length) return; S.a = JSON.parse(S.past.pop()); sel = null; sure = false; save(); redraw('[data-act=undo]'); say('Last change undone'); },
    clear() { clearMission(); sel = null; save(); redraw('[data-act=undo]'); say('Mission cleared. Undo brings it back.'); },
    details() { editing = true; render(true); },
    back() { editing = false; render(true); },
    next() { S.stage++; S.past = []; S.tried = false; S.locked = false; sel = null; if (S.stage === 6) S.buildEnd = S.buildEnd || Date.now(); commit(); render(true); },
    run: () => play(),
    fail() { chosen = null; S.stage = 7; commit(); render(true); },
    pick(e) { if (S.pick !== null) return; chosen = Number(e.dataset.v); redraw(`[data-act=pick][data-v="${chosen}"]`); },
    decide() { if (S.pick !== null || chosen === null) return; const f = N.FAILURES[V.failure]; S.pick = chosen; S.bonus = (f.live(S.a) ? 3 : 0) + (S.pick === f.best ? 2 : 0); commit(); redraw(); },
    end() { S.stage = 8; commit(); render(true); },
    again() { document.getElementById('sure').innerHTML = '<div class="note warn"><p><b>This clears your game from this device.</b> Your score stays on the big screen.</p><button class="btn wide" style="margin-top:12px" data-act="wipe">Clear and start again</button></div>'; },
    wipe() { S = null; V = null; try { localStorage.removeItem(KEY); } catch (e) { /* nothing stored */ } render(true); }
  };
  function move(i, d) { snap(); const o = S.a.order, j = i + d; [o[i], o[j]] = [o[j], o[i]]; save(); const dir = d < 0 ? 'up' : 'down', edge = d < 0 ? j === 0 : j === 4; redraw(`[data-act="${edge ? (d < 0 ? 'down' : 'up') : dir}"][data-i="${j}"]`); say('Rule moved to position ' + (j + 1)); }
  function lock() { S.past = []; sure = false; S.pts[S.stage] = results(S.stage).filter(c => c.ok).length; S.locked = true; sel = null; if (S.stage === 5) S.buildEnd = Date.now(); commit(); render(true); say(S.pts[S.stage] + ' of 5 points'); }

  app.addEventListener('click', e => { const b = e.target.closest('[data-act]'); if (b && !b.disabled) ACT[b.dataset.act](b); });
  app.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches && e.target.matches('g[data-act]')) { e.preventDefault(); ACT.site(e.target); } });
  app.addEventListener('submit', e => {
    e.preventDefault(); const v = id => (document.getElementById(id) || { value: '' }).value.trim(), err = document.getElementById('err');
    const team = v('team').replace(/\s+/g, ' ').slice(0, 20), room = v('room').toUpperCase();
    const bad = !team ? 'Give your team a name.' : L.ready && !L.roomOk(room) ? 'Type the 4-character room code from the big screen.' : '';
    if (bad) { err.textContent = bad; err.hidden = false; document.getElementById(team ? 'room' : 'team').focus(); return; }
    const members = v('who').split(',').map(x => x.trim().slice(0, 24)).filter(Boolean).slice(0, 8);
    if (editing) { S.team = team; S.room = room; S.members = members; editing = false; commit(); render(true); } else begin(team, room, members);
  });

  S = load(); if (S) V = N.variant(S.seed);
  render(true); if (S) { sync(); if (S.stage < 6) startClock(); }
})();
