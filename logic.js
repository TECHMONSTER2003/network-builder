/* Game rules and scoring. No page code in here, so it can be tested on its own. */
(function (root) {
  'use strict';

  function rng(seed) {                       // small repeatable random generator
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function pick(r, list) { return list[Math.floor(r() * list.length)]; }
  function shuffle(r, list) {
    const a = list.slice();
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  }

  /* ---------- 1. topology ---------- */
  const SITES = ['dc', 'dr', 'ho', 'c1', 'c2', 'c3'];
  const CAFES = ['c1', 'c2', 'c3'];
  function key(a, b) { return SITES.indexOf(a) < SITES.indexOf(b) ? a + '-' + b : b + '-' + a; }
  function score1(links) {
    const has = (a, b) => links.includes(key(a, b));
    const main = CAFES.every(c => has(c, 'dc')), second = CAFES.every(c => has(c, 'dr'));
    const waste = links.filter(l => { const [a, b] = l.split('-'); return !['dc', 'dr'].includes(a) && !['dc', 'dr'].includes(b); });
    return [
      { ok: has('dc', 'dr'), t: 'Data centre and DR site are joined', why: 'The DR site needs a live copy of the billing data.' },
      { ok: has('ho', 'dc') && has('ho', 'dr'), t: 'Head office reaches both of them', why: 'Head office must keep working if the data centre fails.' },
      { ok: main, t: 'Every cafe reaches the data centre', why: 'Each payment is recorded there.' },
      { ok: second, t: 'Every cafe has a second path to the DR site', why: 'This is what keeps the tills open on a bad day.' },
      { ok: main && waste.length === 0, t: 'No wasted links', why: 'Cafes and head office do not need direct links to each other. This is hub and spoke with two hubs.' }
    ];
  }

  /* ---------- 2. links ---------- */
  const BUDGET = 25;
  const LINKS = [
    { id: 'hoMain', t: 'Head office, main link', opts: [['bb', 'Broadband', 1], ['ill', 'ILL', 5], ['mpls', 'MPLS', 6]] },
    { id: 'hoBack', t: 'Head office, backup', opts: [['none', 'None', 0], ['bb', 'Broadband, second provider', 1], ['5g', '4G or 5G', 2]] },
    { id: 'cfMain', t: '40 cafes, main link', opts: [['bb', 'Broadband', 4], ['mpls', 'MPLS', 16], ['ill', 'ILL', 20]] },
    { id: 'cfBack', t: '40 cafes, backup', opts: [['none', 'None', 0], ['5g', '4G or 5G', 6], ['ill', 'ILL', 20]] },
    { id: 'home', t: 'Two accountants at home', opts: [['bb', 'Home broadband only', 1], ['vpn', 'IPsec VPN over broadband', 2], ['mpls', 'MPLS to each home', 6]] },
    { id: 'mgmt', t: 'Managing 41 sites', opts: [['hand', 'Set up each site by hand', 0], ['sdwan', 'SD-WAN', 5]] }
  ];
  function cost(sel) {
    return LINKS.reduce((n, l) => { const o = l.opts.find(x => x[0] === sel[l.id]); return n + (o ? o[2] : 0); }, 0);
  }
  function score2(s) {
    return [
      { ok: s.hoMain === 'ill', t: 'Head office uses an ILL', why: '200 people need guaranteed speed, the same up and down.' },
      { ok: !!s.hoBack && s.hoBack !== 'none' && s.hoBack !== s.hoMain, t: 'Head office has a different backup', why: 'One fibre cut should not stop the office.' },
      { ok: s.cfMain === 'bb' && s.cfBack === '5g', t: 'Cafes use broadband with 4G or 5G backup', why: 'Cheap enough for 40 sites, with a second path over the air.' },
      { ok: s.home === 'vpn', t: 'Accountants use a VPN', why: 'Home broadband alone does not protect billing data.' },
      { ok: s.mgmt === 'sdwan', t: 'SD-WAN manages the sites', why: 'One policy for 41 sites, and it picks the working link by itself.' }
    ];
  }

  /* ---------- 3. subnets ---------- */
  const SLASHES = [24, 25, 26, 27, 28, 30];
  function usable(p) { return Math.pow(2, 32 - p) - 2; }
  function bestSlash(n) { return SLASHES.slice().reverse().find(p => usable(p) >= n); }
  function score3(needs, sel) {
    return needs.map(n => {
      const b = bestSlash(n.n);
      return { ok: sel[n.id] === b, t: n.t + ': /' + b, why: 'Needs ' + n.n + '. A /' + b + ' holds ' + usable(b) + (b === 30 ? '.' : ', and the next size down holds only ' + usable(b + 1) + '.') };
    });
  }

  /* ---------- 4. wifi ---------- */
  // S = tables, C = counter, K = kitchen, O = oven, T = store room
  const PLAN = ['SSSSSCKO', 'SSSSSCKK', 'SSSSSCKK', 'SSSSSCTT', 'SSSSSSTT', 'SSSSSSTT'];
  const RADIUS = 3.65, OVEN = [7, 0], CHANNELS = [1, 3, 6, 9, 11];
  function dist(a, b) { return Math.hypot(a[0] - b[0], a[1] - b[1]); }
  function covered(aps, x, y) { return aps.some(a => dist([a.x, a.y], [x, y]) <= RADIUS); }
  function people() {
    const c = []; PLAN.forEach((r, y) => [...r].forEach((t, x) => { if (t === 'S' || t === 'C') c.push([x, y]); })); return c;
  }
  function score4(w, neighbour) {
    const aps = w.aps || [], two = aps.length === 2, clean = [1, 6, 11].filter(c => c !== neighbour);
    const miss = people().filter(p => !covered(aps, p[0], p[1])).length;
    return [
      { ok: two && miss === 0, t: 'Every table and the counter has signal', why: miss ? miss + ' squares were left without signal.' : 'No dead spots for customers or tills.' },
      { ok: two && aps[0].ch !== aps[1].ch && aps.every(a => clean.includes(a.ch)), t: 'Channels ' + clean.join(' and ') + ' are used', why: 'The shop next door is on channel ' + neighbour + '. Channels 1, 6 and 11 do not overlap.' },
      { ok: two && aps.every(a => dist([a.x, a.y], OVEN) >= 2.5), t: 'Access points are away from the oven', why: 'Microwave ovens disturb the 2.4 GHz band.' },
      { ok: w.staff === 'dot1x', t: 'Staff log in with 802.1X', why: 'Each person has their own login, so one leaver does not mean a new password for everyone.' },
      { ok: w.guest === 'sep', t: 'Customers get their own network', why: 'Guests must never share a network with the billing system.' }
    ];
  }

  /* ---------- 5. access ---------- */
  const PLACES = [['staff', 'Staff'], ['guest', 'Guest'], ['device', 'Devices'], ['quar', 'Quarantine'], ['block', 'Block']];
  const PEOPLE = [
    ['A cashier with a company tablet and a valid certificate', 'staff', 'Known person, known device.'],
    ['The cafe manager, logged in on an updated company laptop', 'staff', 'Valid login and a healthy device.'],
    ['A customer with a phone', 'guest', 'Internet only.'],
    ['A supplier who needs internet for ten minutes', 'guest', 'A visitor, so internet only.'],
    ['The billing printer, which cannot type a password', 'device', 'Recognised by its MAC address and kept in a limited network.'],
    ['A CCTV camera above the door', 'device', 'No person logs in, so it goes to the devices network.'],
    ['A staff laptop with its antivirus switched off', 'quar', 'Right person, unhealthy device. Fix it, then retry.'],
    ['A manager’s laptop that has missed six months of updates', 'quar', 'It must update before it joins.'],
    ['An unknown laptop plugged in behind the counter', 'block', 'Nobody knows it. Block it and raise an alert.'],
    ['A device copying the name of the billing server', 'block', 'This is an attack. Block it.']
  ];
  function score5(cards, sel) {
    return cards.map((c, i) => {
      const p = PEOPLE[c];
      return { ok: sel[i] === p[1], t: p[0] + ': ' + PLACES.find(x => x[0] === p[1])[1], why: p[2] };
    });
  }

  /* ---------- 6. firewall ---------- */
  const RULES = {
    till: { from: 'Tills', to: 'Billing server', act: 'Allow', m: p => p.s === 'till' && p.d === 'billing' },
    gint: { from: 'Guests', to: 'Company network', act: 'Deny', m: p => p.s === 'guest' && p.d === 'billing' },
    gany: { from: 'Guests', to: 'Anywhere', act: 'Allow', m: p => p.s === 'guest' },
    sweb: { from: 'Staff', to: 'Internet', act: 'Allow', m: p => p.s === 'staff' && p.d === 'web' },
    rest: { from: 'Anyone', to: 'Anywhere', act: 'Deny', m: () => true }
  };
  const PACKETS = [
    { s: 'till', d: 'billing', want: 'Allow', t: 'A till reaches the billing server' },
    { s: 'guest', d: 'billing', want: 'Deny', t: 'A guest cannot reach the billing server' },
    { s: 'guest', d: 'web', want: 'Allow', t: 'A guest can open a website' },
    { s: 'staff', d: 'web', want: 'Allow', t: 'Staff can open a website' },
    { s: 'outside', d: 'billing', want: 'Deny', t: 'A stranger on the internet is stopped' }
  ];
  function decide(order, p) { const i = order.findIndex(r => RULES[r].m(p)); return { i: i, act: RULES[order[i]].act }; }
  function score6(order) {
    return PACKETS.map(p => {
      const r = decide(order, p);
      return { ok: r.act === p.want, t: p.t, why: 'Rule ' + (r.i + 1) + ' matched first and said ' + r.act.toLowerCase() + '.' };
    });
  }

  /* ---------- what each team gets ---------- */
  function variant(seed) {
    const r = rng(seed);
    const guests = pick(r, [28, 50, 100]), servers = pick(r, [12, 20, 55]);
    const needs = shuffle(r, [
      { id: 'ho', t: 'Head office staff', n: 200 },
      { id: 'cafe', t: 'Devices in one cafe', n: 10 },
      { id: 'guest', t: 'Customer WiFi in one cafe', n: guests },
      { id: 'srv', t: 'Billing servers', n: servers },
      { id: 'link', t: 'Link between two routers', n: 2 }
    ]);
    const cards = shuffle(r, [0, 2, 4, 6, 8].map(i => i + (r() < 0.5 ? 0 : 1)));
    let order; do { order = shuffle(r, Object.keys(RULES)); } while (score6(order).filter(c => c.ok).length > 3);
    return { needs: needs, neighbour: pick(r, [1, 6, 11]), cards: cards, order: order, failure: Math.floor(r() * 3) };
  }

  /* ---------- test run ---------- */
  function journeys(v, a) {
    const s1 = score1(a.links), s4 = score4(a.wifi, v.neighbour), s6 = score6(a.order);
    const okSub = id => { const n = v.needs.find(x => x.id === id), p = a.subnets[id]; return !!p && usable(p) >= n.n; };
    const quarCard = a.cards.findIndex(c => PEOPLE[c][1] === 'quar');
    const out = [];
    const add = (t, path, checks, good) => {
      const bad = checks.find(c => !c[0]);
      out.push({ t: t, path: path, ok: !bad, msg: bad ? bad[1] : good });
    };
    add('A customer pays at a cafe', ['c1', 'dc'], [
      [s1[2].ok, 'No path from every cafe to the data centre.'], [!!a.sel.cfMain, 'The cafe has no main link.'],
      [okSub('cafe'), 'The cafe subnet has too few addresses for the tills.'], [s6[0].ok, 'The firewall blocked the till.']], 'Payment recorded in the data centre.');
    add('A customer opens a video site', ['c2', 'net'], [
      [s4[0].ok, 'The customer sat in a dead spot.'], [okSub('guest'), 'The guest network ran out of addresses.'], [s6[2].ok, 'The firewall blocked guest browsing.']], 'The video plays.');
    add('A curious customer tries the billing server', ['c3', 'dc'], [
      [a.wifi.guest === 'sep', 'Guests share the staff network. They got in.'], [s6[1].ok, 'The firewall let the guest in.']], 'Stopped, as it should be.');
    add('An accountant works from home', ['home', 'dc'], [
      [a.sel.home === 'vpn' || a.sel.home === 'mpls', 'Billing data crossed the internet without protection.']], a.sel.home === 'mpls' ? 'Safe, but each home now has a costly private line.' : 'Safe inside the VPN.');
    add('200 staff join a video call', ['ho', 'net'], [
      [okSub('ho'), 'The head office subnet has too few addresses.'], [a.sel.hoMain === 'ill' || a.sel.hoMain === 'mpls', 'Shared broadband could not keep up.'], [s6[3].ok, 'The firewall blocked staff browsing.']], a.sel.hoMain === 'mpls' ? 'It works, but MPLS is a costly way to reach the internet.' : 'Clear picture and sound.');
    add('A laptop with no antivirus joins', ['c1', 'quar'], [
      [quarCard >= 0 && a.access[quarCard] === 'quar', 'It was not sent to quarantine.']], 'Held in quarantine until it is fixed.');
    return out;
  }

  const FAILURES = [
    { t: 'Fibre cut at head office', d: 'Roadwork cuts the main fibre at 11 AM. 200 people are at work.',
      live: a => !!a.sel.hoBack && a.sel.hoBack !== 'none' && a.sel.hoBack !== a.sel.hoMain,
      yes: 'Your backup link took over.', no: 'There was no working backup. Head office is offline.',
      q: 'What do you do first?', opts: ['Restart every switch', 'Confirm traffic moved to the backup, then log a fault with the provider', 'Change the WiFi password', 'Wait and see if it returns'], best: 1 },
    { t: 'Power failure at the data centre', d: 'The data centre loses power on a Saturday evening, the busiest time of the week.',
      live: a => { const s = score1(a.links); return s[0].ok && s[3].ok; },
      yes: 'Every cafe moved to the DR site. The tills stayed open.', no: 'The cafes could not reach a live copy of the billing system.',
      q: 'What do you check first?', opts: ['That the DR site has the latest billing data', 'The colour of the server lights', 'How many customers are on WiFi', 'The firewall rule names'], best: 0 },
    { t: 'A guest finds the billing server', d: 'Someone on the free WiFi scans the network and finds an address that answers.',
      live: a => a.wifi.guest === 'sep' && score6(a.order)[1].ok,
      yes: 'The separate network and the deny rule stopped them.', no: 'They reached the billing server.',
      q: 'What do you do next?', opts: ['Turn off WiFi in all 40 cafes', 'Ignore it, because nothing broke', 'Read the firewall log, block the device and record what happened', 'Delete the firewall log'], best: 2 }
  ];

  /* ---------- score code, for when the network is down ---------- */
  function check(name, n) {
    let h = 7; const s = name.trim().toLowerCase() + '|' + n;
    for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 1296;
    return h.toString(36).padStart(2, '0');
  }
  function makeCode(name, score, secs) {
    const n = score * 8192 + Math.min(8191, Math.max(0, Math.round(secs)));
    return (n.toString(36).padStart(4, '0') + check(name, n)).toUpperCase();
  }
  function readCode(name, code) {
    const c = String(code).toLowerCase().replace(/[^a-z0-9]/g, '');
    if (c.length !== 6) return null;
    const n = parseInt(c.slice(0, 4), 36);
    if (check(name, n) !== c.slice(4)) return null;
    const score = Math.floor(n / 8192);
    return score > 35 ? null : { score: score, secs: n % 8192 };
  }

  const api = { rng, SITES, CAFES, key, score1, BUDGET, LINKS, cost, score2, SLASHES, usable, bestSlash, score3, PLAN, RADIUS, OVEN, CHANNELS, dist, covered, people, score4, PLACES, PEOPLE, score5, RULES, PACKETS, decide, score6, variant, journeys, FAILURES, makeCode, readCode };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.NB = api;
})(typeof self !== 'undefined' ? self : this);
