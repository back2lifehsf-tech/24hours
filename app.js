/* 24 Hours of Prayer: sign-up page, TV board and helper table.
   The same file runs the sample (demo.js) and the real version (live.js).
   Those two files each define window.PRAYER_API; nothing here knows about Google. */
{
  // ---------- The 24 hours ----------
  const START = Date.parse('2027-01-20T21:00:00-04:00'); // Moncton time
  const HALF = 30 * 60e3, SLOTS = 48;
  const THEMES = ['Our church', 'Those who are hurting', 'Our families', 'Our city', 'Those far from God', 'The year ahead'];
  const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

  // January in Moncton is always UTC-4, whatever time zone the phone is in.
  const local = (i) => new Date(START + i * HALF - 4 * 3600e3);
  const clock = (i, period = true) => {
    const d = local(i), h = d.getUTCHours();
    return `${h % 12 || 12}:${String(d.getUTCMinutes()).padStart(2, '0')}${period ? (h < 12 ? ' AM' : ' PM') : ''}`;
  };
  const day = (i) => `${DAYS[local(i).getUTCDay()]}, January ${local(i).getUTCDate()}`;
  const weekday = (i) => DAYS[local(i).getUTCDay()];
  const range = (i) => `${clock(i)} to ${clock(i + 1)}`;
  const theme = (i) => THEMES[Math.floor(i / 8)];
  const overnight = (i) => i >= 6 && i < 18;

  // ---------- The sky: one colour for each half hour, from night to night ----------
  const SKY = [[0, '#4757d6'], [5, '#5a49c4'], [11, '#6a3fb5'], [15, '#a8439f'], [18, '#e0607f'], [21, '#f59b5f'],
    [24, '#f9cb62'], [28, '#8fd0ee'], [33, '#58b7ee'], [37, '#6cc3e6'], [40, '#f6b655'], [42, '#f0805a'], [44, '#c04f8f'], [48, '#4757d6']];
  const rgb = (h) => [1, 3, 5].map((k) => parseInt(h.slice(k, k + 2), 16));
  const sky = (x) => {
    let n = 1;
    while (n < SKY.length - 1 && SKY[n][0] < x) n++;
    const [a, ca] = SKY[n - 1], [b, cb] = SKY[n], t = (x - a) / (b - a), A = rgb(ca), B = rgb(cb);
    return A.map((v, k) => Math.round(v + (B[k] - v) * t));
  };
  const lum = (c) => c.map((v) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
    .reduce((s, v, k) => s + v * [0.2126, 0.7152, 0.0722][k], 0);
  const NIGHT = '#0a1030';
  const paint = (i) => {
    const a = sky(i), b = sky(i + 1);
    const white = Math.min(1.05 / (lum(a) + 0.05), 1.05 / (lum(b) + 0.05));
    const dark = Math.min((lum(a) + 0.05), (lum(b) + 0.05)) / (lum(rgb(NIGHT)) + 0.05);
    return { bg: `linear-gradient(90deg,rgb(${a}),rgb(${b}))`, ink: white >= dark ? '#ffffff' : NIGHT };
  };

  // ---------- Small helpers ----------
  const $ = (s, el = document) => el.querySelector(s);
  const make = (tag, cls, text) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text; // names are always text, never markup
    return e;
  };
  const store = {
    get(k, d) { try { return JSON.parse(localStorage.getItem('24h-' + k)) ?? d; } catch { return d; } },
    set(k, v) { try { localStorage.setItem('24h-' + k, JSON.stringify(v)); } catch { /* private window */ } },
  };
  const newId = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));
  const people = (n) => (n === 1 ? '1 half hour' : `${n} half hours`);

  const api = window.PRAYER_API;
  let state = null;          // { cap, opens, slots:[count], names:[[..]], people:[[{id,name,hide}]] }
  let view = '', stopFeed = () => {};
  let wideMode = '';         // the big screens: '' decides by itself; 'invite', 'count' or 'slide' force one
  let lastGood = 0, picked = null, moving = null, reqId = '', busy = false;

  // ---------- Which page ----------
  // #signup, #tv, #table or #screen. The real version adds a code: #tv=CODE, #table=CODE, #m=YOUR-LINK
  const route = () => {
    const [name, code = ''] = decodeURIComponent(location.hash.slice(1)).split('=');
    if (name === 'm' && code) return { name: 'signup', manage: code };
    if (name === 'screen') return { name, mode: code };
    if (['tv', 'table', 'signup'].includes(name)) return { name, code };
    return { name: api.demo && innerWidth > 900 ? 'tv' : 'signup', code: '' };
  };

  function go() {
    const r = route();
    if (r.code) { store.set(r.name + '-code', r.code); api.setCode(r.name, r.code); }
    else if (r.name === 'tv' || r.name === 'table') api.setCode(r.name, store.get(r.name + '-code', ''));
    if (r.manage) openManaged(r.manage);
    const mode = wideMode; wideMode = r.mode || '';
    if (r.name === view) { if (view === 'screen' && mode !== wideMode) drawWide(); return; }
    stopFeed(); view = r.name; state = null; lastGood = 0; moving = null;
    document.body.dataset.view = view;
    for (const s of document.querySelectorAll('main > section')) s.hidden = s.id !== ({ tv: 'board', screen: 'screen' }[view] || 'choose');
    for (const a of document.querySelectorAll('#samplebar a')) a.toggleAttribute('aria-current', a.hash === '#' + view);
    if (view === 'tv') { startTv(); const old = store.get('board', null); if (old && !api.demo) draw(old, true); }
    else if (view === 'screen') { startWide(); const old = store.get('screen', null); if (old && !api.demo) draw(old, true); }
    else startChoose();
    stopFeed = api.watch(view, (s) => draw(s), (e) => trouble(e));
  }

  function draw(s, old = false) {
    const before = state;
    state = s;
    if (!old) { lastGood = Date.now(); if (view === 'tv') store.set('board', s); if (view === 'screen') store.set('screen', { cap: s.cap, slots: s.slots }); }
    if (view === 'tv') drawTv(before); else if (view === 'screen') drawWide(before); else drawChoose();
  }
  function trouble(code) {
    if (code === 'code') return askCode();
    if (view === 'screen') return; // it keeps the last count, or the invitation: no error in front of everyone
    if (view === 'tv') tvStatus();
    else if (!state) $('#notice').textContent = 'We can’t reach the sign-up list right now. This page keeps trying on its own.';
  }

  // ================= TV =================
  const tvBoxes = [];
  let tvBuilt = false, praise = 0, lastPraying = -1;
  function startTv() {
    if (!tvBuilt) {
      tvBuilt = true;
      const rows = $('#rows');
      THEMES.forEach((t, r) => {
        const row = make('div', 'row'), lab = make('div', 'theme');
        lab.append(make('b', '', t), make('span', '', `${clock(r * 8).replace(':00', '')} to ${clock(r * 8 + 8).replace(':00', '')}`));
        row.append(lab);
        for (let i = r * 8; i < r * 8 + 8; i++) {
          const b = make('div', 'box'), p = paint(i);
          b.style.setProperty('--sky', p.bg); b.style.setProperty('--on', p.ink);
          b.append(make('span', 'time', clock(i)), make('span', 'who'), make('span', 'more'));
          tvBoxes.push(b); row.append(b);
        }
        rows.append(row);
      });
      $('#qr').innerHTML = qr(api.signupUrl());
    }
    fit(); tvHeadline();
    if (navigator.wakeLock) navigator.wakeLock.request('screen').catch(() => {});
  }

  // The board is drawn once at 1920 x 1080 and scaled, so it fits any TV without scrolling.
  function fit() {
    if (view !== 'tv' && view !== 'screen') return;
    const bar = $('#samplebar'), full = !!document.fullscreenElement;
    const w = innerWidth, h = innerHeight - (bar && !full ? bar.offsetHeight : 0);
    const k = Math.min(w / 1920, h / 1080), st = $(view === 'tv' ? '#stage' : '#wide');
    st.style.transform = `translate(${Math.max(0, (w - 1920 * k) / 2)}px,${Math.max(0, (h - 1080 * k) / 2)}px) scale(${k})`;
  }

  const shrink = (lines) => { // long names get smaller instead of being cut
    const n = Math.max(...lines.map((l) => l.length));
    return Math.min(n <= 7 ? 40 : n <= 9 ? 33 : n <= 11 ? 27 : 22, [0, 40, 33, 26][lines.length]);
  };
  function drawTv(before) {
    let covered = 0, places = 0; const arrived = [];
    for (let i = 0; i < SLOTS; i++) {
      const names = state.names?.[i] || [], b = tvBoxes[i], who = $('.who', b), left = Math.max(0, state.cap - names.length);
      if (names.length) covered++;
      places += left;
      const fits = names.length && left ? 2 : 3; // the "open" strip takes the place of a third line
      const lines = names.length <= fits ? names : [...names.slice(0, fits - 1), `+${names.length - fits + 1} more`];
      const text = names.length ? lines.join('\n') : 'Open';
      if (who.textContent !== text) who.textContent = text;
      who.style.fontSize = names.length ? Math.min(shrink(lines), left && lines.length > 1 ? 28 : 40) + 'px' : '';
      $('.more', b).textContent = names.length && left ? `+${left} open` : '';
      b.classList.toggle('on', !!names.length); b.classList.toggle('some', !!names.length && left > 0);
      const was = before?.names?.[i];
      if (before && was && names.length > was.length) arrived.push([i, names.at(-1)]);
    }
    $('#count').textContent = covered;
    $('#full').textContent = 'half hours covered';
    $('#places').textContent = !places ? 'Every place is taken' : `${places} ${places === 1 ? 'place' : 'places'} open`;
    if (arrived.length && arrived.length <= 3) {
      const [i, n] = arrived.at(-1);
      for (const [k] of arrived) { tvBoxes[k].classList.add('new'); setTimeout(() => tvBoxes[k].classList.remove('new'), 7000); }
      praise = Date.now() + 9000;
      $('#line').textContent = `Thank you, ${n}, for ${weekday(i)} at ${clock(i)}.`;
      $('#line').classList.add('praise');
    }
    tvStatus();
  }
  function tvHeadline() {
    if (view !== 'tv' || Date.now() < praise) return;
    const i = Math.floor((Date.now() - START) / HALF), on = i >= 0 && i < SLOTS, line = $('#line');
    line.classList.remove('praise');
    const names = on ? state?.names?.[i] || [] : [];
    line.textContent = on
      ? (names.length ? `Praying now: ${names.slice(0, 3).join(', ')}. ` : '') + `This half hour we pray for ${theme(i)[0].toLowerCase() + theme(i).slice(1)}.`
      : 'Wednesday 9 PM to Thursday 9 PM, January 20 and 21';
    if (i !== lastPraying) { tvBoxes.forEach((b, k) => b.classList.toggle('now', k === i)); lastPraying = i; }
  }
  function tvStatus() {
    const late = Date.now() - lastGood > 60e3, el = $('#lost');
    el.hidden = !late;
    if (late) {
      el.textContent = lastGood
        ? `Reconnecting. Names as of ${new Date(lastGood).toLocaleTimeString('en-CA', { hour: 'numeric', minute: '2-digit' })}.`
        : 'Connecting to the sign-up list.';
    }
  }
  function qr(text, level = 'M') {
    const q = qrcode(0, level); q.addData(text); q.make();
    const n = q.getModuleCount(); let d = '';
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) d += `M${c} ${r}h1v1h-1z`;
    return `<svg viewBox="-2 -2 ${n + 4} ${n + 4}" role="img" aria-label="QR code for the sign-up page" shape-rendering="crispEdges"><path d="${d}"/></svg>`;
  }

  // ================= The big screens in the auditorium: no names, only how many =================
  // A ring of 48 half hours, 9 PM at the top. Each one lights up when somebody takes it.
  const ENOUGH = 12; // the count shows by itself once 12 of the 48 are covered; before that, the invitation
  const wedges = [];
  const wedge = (i, r, R) => {
    const at = (x, d) => { const a = (x / SLOTS) * 2 * Math.PI; return `${(Math.sin(a) * d).toFixed(1)} ${(-Math.cos(a) * d).toFixed(1)}`; };
    const g = (d) => 5 / d * SLOTS / (2 * Math.PI); // the same gap inside and outside
    return `M${at(i + g(r), r)}L${at(i + g(R), R)}A${R} ${R} 0 0 1 ${at(i + 1 - g(R), R)}L${at(i + 1 - g(r), r)}A${r} ${r} 0 0 0 ${at(i + g(r), r)}Z`;
  };
  function startWide() {
    if (!wedges.length) {
      const NS = 'http://www.w3.org/2000/svg', svg = document.createElementNS(NS, 'svg');
      svg.setAttribute('viewBox', '-520 -520 1040 1040'); svg.setAttribute('aria-hidden', 'true');
      for (let i = 0; i < SLOTS; i++) {
        const w = document.createElementNS(NS, 'path');
        w.setAttribute('fill', `rgb(${sky(i + 0.5)})`); w.style.setProperty('--i', i);
        wedges.push(w); svg.append(w);
      }
      $('#ring').prepend(svg);
      ['9 PM', '3 AM', '9 AM', '3 PM'].forEach((t, k) => $('#ring').append(make('span', 'at at' + k, t)));
      $('#qrBig').innerHTML = qr(api.signupUrl(), 'L'); // fewer, bigger squares, to scan from far away
    }
    fit(); drawWide();
    navigator.wakeLock?.request('screen').catch(() => {});
  }
  let just = '', justUntil = 0;
  function drawWide(before) {
    const slots = state?.slots || Array(SLOTS).fill(0), cap = state?.cap || 1;
    const covered = slots.filter(Boolean).length, open = SLOTS - covered, places = slots.reduce((t, n) => t + Math.max(0, cap - n), 0);
    const mode = ['invite', 'count', 'slide'].includes(wideMode) ? wideMode : covered >= ENOUGH ? 'count' : 'invite', all = mode === 'count' && !open;
    $('#wide').dataset.mode = mode;
    const arrived = before?.slots ? slots.flatMap((n, i) => (n > before.slots[i] ? [i] : [])) : [];
    if (arrived.length && arrived.length <= 4) { // somebody just signed up: their half hour flashes, still without a name
      const last = arrived.at(-1);
      just = arrived.length > 1 ? `Just now: ${arrived.length} more half hours` : `Just now: ${weekday(last)}, ${clock(last)}`; justUntil = Date.now() + 9000;
      for (const i of arrived) { wedges[i].classList.add('new'); setTimeout(() => wedges[i].classList.remove('new'), 6000); }
      setTimeout(() => { if (view === 'screen') drawWide(); }, 9100);
    }
    wedges.forEach((w, i) => {
      const on = mode === 'slide' || slots[i] > 0;
      w.setAttribute('d', wedge(i, 306, on ? 452 : 436)); w.setAttribute('fill-opacity', on ? 1 : 0.24); w.classList.toggle('on', on);
    });
    // The sweep of light starts at the same moment for all, also for one that was just cancelled.
    for (const a of $('#ring').getAnimations?.({ subtree: true }) || []) if (a.animationName === 'dawn') a.startTime = 0;
    $('#big').textContent = mode === 'count' ? covered : SLOTS;
    $('#under').textContent = mode === 'count' ? 'of 48 covered' : 'half hours';
    $('#ask').textContent = all ? 'Every half hour is covered.' : 'Which one is yours?';
    $('#left').textContent = Date.now() < justUntil && mode !== 'slide' ? just : mode !== 'count' ? '' : all ? (places ? `${places} ${places === 1 ? 'place' : 'places'} left to join in` : 'Thank you, Hillside.')
      : `${open} half ${open === 1 ? 'hour is' : 'hours are'} still open`;
    $('#scanBig').hidden = all && !places;
  }

  // ================= Sign-up page and helper table =================
  const tiles = [];
  let only = true; // start with the half hours where nobody is praying yet
  let gridBuilt = false;
  function startChoose() {
    if (!gridBuilt) {
      gridBuilt = true;
      const box = $('#groups'), strip = $('#strip');
      THEMES.forEach((t, r) => {
        const g = make('section', 'group'), h = make('h2', '', t);
        const span = make('p', 'when', `${weekday(r * 8)} ${clock(r * 8).replace(':00', '')} to ${r === 0 ? 'Thursday ' : ''}${clock(r * 8 + 8).replace(':00', '')}`);
        const grid = make('div', 'grid');
        for (let i = r * 8; i < r * 8 + 8; i++) {
          const b = make('button', 'tile'), p = paint(i);
          b.type = 'button'; b.id = 'slot-' + i;
          b.style.setProperty('--sky', p.bg); b.style.setProperty('--on', p.ink);
          b.append(make('b', '', clock(i)), make('span'));
          b.onclick = () => pick(i);
          tiles.push(b); grid.append(b);
          const s = make('i'); s.style.setProperty('--sky', p.bg); strip.append(s);
        }
        g.append(h, span, grid); box.append(g);
      });
    }
    $('#title').textContent = view === 'table' ? 'Sign-up table' : '24 Hours of Prayer';
    $('#intro').textContent = view === 'table'
      ? 'Tap an open time to sign someone up. Tap a name to remove it.'
      : 'From Wednesday, January 20 at 9 PM to Thursday, January 21 at 9 PM, someone from Hillside will be praying. Choose the half hour that will be yours.';
    $('#notice').textContent = 'Loading the times.';
    only = view !== 'table';
    drawMine();
  }

  const placesLeft = (n) => (n === 1 ? '1 place left' : `${n} places left`);
  function drawChoose() {
    const table = view === 'table', opens = state.opens && Date.now() < state.opens;
    const empty = state.slots.filter((n) => !n).length, places = state.slots.reduce((t, n) => t + Math.max(0, state.cap - n), 0);
    const filter = only && empty > 0 && !moving && !opens;
    for (let i = 0; i < SLOTS; i++) {
      const n = state.slots[i], left = Math.max(0, state.cap - n), t = tiles[i], who = state.people?.[i] || [];
      t.classList.toggle('on', !left); t.classList.toggle('some', n > 0 && left > 0);
      t.disabled = !table && !!opens;
      t.hidden = filter && n > 0;
      $('span', t).textContent = table && n ? who.map((p) => p.name).join('\n') + (left ? `\n+${left} open` : '') : !left ? 'Full' : n ? `${left} left` : 'Open';
      t.setAttribute('aria-label', `${day(i)}, ${range(i)}, ${table && n ? who.map((p) => p.name).join(', ') + ', ' : ''}${!left ? 'full' : n ? placesLeft(left) : 'nobody yet'}`);
      $('#strip').children[i].classList.toggle('on', n > 0);
    }
    document.querySelectorAll('.group').forEach((g, r) => { g.hidden = filter && state.slots.slice(r * 8, r * 8 + 8).every((n) => n > 0); });
    $('#show').hidden = !empty || !!opens || !!moving;
    $('#showEmpty').textContent = `Nobody yet (${empty})`;
    $('#showEmpty').setAttribute('aria-pressed', filter); $('#showAll').setAttribute('aria-pressed', !filter);
    $('#covered').textContent = !places ? '48 of 48 half hours covered, and every place is taken. Thank you.'
      : `${SLOTS - empty} of 48 half hours covered, ${places} ${places === 1 ? 'place' : 'places'} open`;
    $('#notice').textContent = opens
      ? `Sign-ups open ${new Date(state.opens).toLocaleDateString('en-CA', { weekday: 'long', month: 'long', day: 'numeric', timeZone: 'America/Moncton' })}.`
      : filter ? 'Nobody is praying yet at these times. Could one of them be yours?' : '';
    if (moving) $('#notice').textContent = `Choose the new time to replace ${weekday(moving.slot)} at ${clock(moving.slot)}.`;
    $('#stopmove').hidden = !moving;
  }
  $('#showEmpty').onclick = () => { only = true; drawChoose(); };
  $('#showAll').onclick = () => { only = false; drawChoose(); };

  // ----- The panel that opens when someone taps a time -----
  const dlg = $('#panel'), form = $('#form');
  const step = (name) => { for (const s of dlg.querySelectorAll('[data-step]')) s.hidden = s.dataset.step !== name; $('.crown').hidden = name === 'code' || name === 'find'; };
  function open(name) { step(name); if (!dlg.open) dlg.showModal(); }

  function head(i) {
    for (const e of dlg.querySelectorAll('.slot')) e.textContent = range(i);
    for (const e of dlg.querySelectorAll('.day')) e.textContent = day(i) + (overnight(i) ? ' (the night between Wednesday and Thursday)' : '');
    for (const e of dlg.querySelectorAll('.themeName')) e.textContent = theme(i);
    dlg.style.setProperty('--sky', paint(i).bg); dlg.style.setProperty('--on', paint(i).ink);
  }
  function pick(i) {
    picked = i; reqId = newId();
    head(i);
    const full = state.slots[i] >= state.cap;
    if (full && view !== 'table' && moving?.slot !== i) return showTaken(i);
    if (moving) { $('#moveNow').textContent = `Move to ${clock(i)}`; say('#moveMsg', ''); return open('move'); }
    if (view === 'table' && state.slots[i]) return openPeople(i, full);
    openForm();
  }
  function openForm() {
    const table = view === 'table';
    $('#email').required = !table;
    $('#emailHint').textContent = table
      ? 'Optional. Without an email they won’t get their reminders.'
      : 'We’ll send you your time and remind you. It never shows on the screen.';
    $('#lastLabel').textContent = table ? 'Last name (optional)' : 'Last name';
    const n = state.slots[picked];
    $('#company').textContent = !n ? '' : n === 1 ? 'Someone else has this half hour too, so you’ll be praying together.' : `${n} others have this half hour too, so you’ll be praying together.`;
    say('#formMsg', ''); $('#save').textContent = `Reserve ${clock(picked)}`;
    open('form'); $('#first').focus();
  }
  function openPeople(i, full) {
    const list = $('#people'); list.replaceChildren();
    for (const p of state.people?.[i] || []) {
      const li = make('li', '', [p.name, p.last].filter(Boolean).join(' ') + (p.hide ? ' (hidden on the TV)' : '')), b = make('button', 'quiet', 'Remove');
      b.type = 'button';
      b.onclick = async () => {
        if (b.textContent === 'Remove') { b.textContent = 'Yes, remove'; b.classList.add('sure'); return; }
        const r = await run(b, () => api.remove(p.id, i));
        if (r?.ok) dlg.close(); else say('#peopleMsg', words(r));
      };
      li.append(b); list.append(li);
    }
    say('#peopleMsg', ''); $('#addAnother').hidden = full; open('people');
  }
  const say = (id, text) => { $(id).textContent = text; };

  // Repeats a request that got lost, with the same id, so nobody is booked twice.
  async function run(button, call) {
    if (busy) return null;
    busy = true; const label = button.textContent; button.disabled = true; button.textContent = 'One moment';
    let r = null;
    for (let n = 0, lost = 0; n < 8 && lost < 3; n++) { // "busy" only means that others are signing up at this moment
      try { r = await call(); if (r && r.error !== 'busy') break; } catch { r = null; lost++; }
      if (r) button.textContent = 'Still saving';
      await new Promise((ok) => setTimeout(ok, (r ? 500 : 1200 * lost) + Math.random() * 500));
    }
    busy = false; button.disabled = false; button.textContent = label;
    if (r?.state) draw({ ...state, ...r.state });
    return r;
  }
  function nearest(i) {
    return [...Array(SLOTS).keys()].filter((k) => k !== i && state.slots[k] < state.cap)
      .sort((a, b) => Math.abs(a - i) - Math.abs(b - i) || state.slots[a] - state.slots[b]).slice(0, 3).sort((a, b) => a - b);
  }
  function words(r) {
    if (!r) return 'We couldn’t reach the list, so this isn’t saved yet. Check your connection and try again.';
    return ({
      name: 'Please write your first and last name.',
      none: 'We couldn’t find a half hour with that first name and email. The sign-up table can look for you.',
      wait: 'Please wait ten minutes and try again, or ask at the sign-up table.',
      email: 'That email doesn’t look complete. Could you check it?',
      limit: 'This email already has several half hours. Someone at the table can help you add another.',
      closed: 'Sign-ups aren’t open yet.',
      busy: 'Many people are signing up right now, so this isn’t saved yet. Please try again.',
      over: 'That half hour has already begun.',
      gone: 'This half hour was already cancelled.',
      code: 'The table code isn’t right anymore. Ask for the new link.',
      already: 'You already have this half hour.',
    })[r.error] || 'Something went wrong and this isn’t saved. Please try again.';
  }
  function showTaken(i) {
    const box = $('#others'); box.replaceChildren();
    const near = nearest(i);
    $('#takenText').textContent = near.length ? 'These are the closest open times:' : 'Every other half hour is full too. Thank you for wanting to pray.';
    for (const k of near) { const b = make('button', 'choice', `${weekday(k)} ${clock(k)}, ${state.slots[k] ? placesLeft(state.cap - state.slots[k]) : 'nobody yet'}`); b.type = 'button'; b.onclick = () => pick(k); box.append(b); }
    open('taken');
  }

  form.onsubmit = async (e) => {
    e.preventDefault();
    const name = $('#first').value.trim(), last = $('#last').value.trim(), email = $('#email').value.trim(), hide = $('#hide').checked, i = picked;
    if (!name || (!last && view !== 'table')) { say('#formMsg', words({ error: 'name' })); return $(name ? '#last' : '#first').focus(); }
    if (email ? !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) : view !== 'table') { say('#formMsg', words({ error: 'email' })); return $('#email').focus(); }
    const r = await run($('#save'), () => api.book({ slot: i, name, email, hide, reqId, last, trap: $('#extra-line').value }));
    if (r?.error === 'taken') return showTaken(i);
    if (!r?.ok) return say('#formMsg', words(r));
    const table = view === 'table';
    if (!table) { store.set('mine', [...mine(), { token: r.token, slot: i, name }]); drawMine(); }
    showTime(i, `Thank you, ${name.split(/\s+/)[0]}.`, r.token);
    form.reset();
  };

  // ----- The time, and how to keep it -----
  const apple = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const android = /Android/.test(navigator.userAgent);
  function showTime(i, title, token) {
    picked = i; head(i);
    const table = view === 'table', g = $('#google'), a = $('#apple');
    $('#thanks').textContent = title;
    $('#after').textContent = table ? 'Please write this time down for them, or let them take a picture of this screen.'
      : 'We’re sending it to your email, and we’ll remind you before it’s your turn. You can add it to your calendar too.';
    g.href = calendar(i, token); a.href = api.demo ? '#signup' : `cal/${String(i).padStart(2, '0')}.ics`;
    a.textContent = apple ? 'Add to my iPhone calendar' : 'Apple or Outlook calendar';
    a.onclick = api.demo ? (e) => { e.preventDefault(); $('#alertNote').textContent = 'In the real version, this opens the iPhone calendar with an alert one hour before.'; } : null;
    g.className = apple ? 'quiet' : 'main'; a.className = apple ? 'main' : 'quiet';
    g.style.order = apple ? 2 : 1; a.style.order = apple ? 1 : 2;
    $('#alertNote').textContent = apple ? 'It comes with an alert one hour before.'
      : android ? 'Google Calendar uses your usual alert. To hear from it one hour before, open the event and add that alert.'
        : 'Google Calendar uses your usual alert. The other one comes with an alert one hour before.';
    $('#keep').hidden = $('#alertNote').hidden = $('#later').hidden = table;
    $('#nextPerson').hidden = !table; $('#seeTv').hidden = !api.demo;
    open('done');
  }
  const calendar = (i, token) => {
    const f = (t) => new Date(t).toISOString().replace(/[-:]|\.000/g, '');
    return 'https://calendar.google.com/calendar/render?' + new URLSearchParams({
      action: 'TEMPLATE', text: '24 Hours of Prayer at Hillside', dates: `${f(START + i * HALF)}/${f(START + (i + 1) * HALF)}`,
      details: `Your half hour of prayer: ${theme(i)}.\n\nTo change or cancel it: ${api.signupUrl().split('#')[0]}${api.demo || !token ? '#signup' : '#m=' + token}`,
    });
  };

  // ----- My half hours: change or cancel -----
  const mine = () => store.get('mine', []);
  function drawMine() {
    const list = $('#mine'); list.replaceChildren();
    $('#findOpen').hidden = view === 'table';
    if (view === 'table') return;
    for (const m of mine()) {
      const c = make('div', 'card'), t = make('p');
      t.append(make('b', '', `${weekday(m.slot)}, ${range(m.slot)}`), make('span', '', `Your half hour, ${m.name}`));
      const cal = make('button', 'quiet', 'Calendar'); cal.type = 'button'; cal.onclick = () => showTime(m.slot, 'Your half hour', m.token);
      const ch = make('button', 'quiet', 'Change time'), ca = make('button', 'quiet', 'Cancel');
      ch.type = ca.type = 'button';
      ch.onclick = () => { moving = m; if (state) drawChoose(); $('#notice').scrollIntoView({ block: 'center' }); };
      ca.onclick = async () => {
        if (ca.textContent === 'Cancel') { ca.textContent = 'Yes, cancel it'; ca.classList.add('sure'); return; }
        const r = await run(ca, () => api.cancel(m.token, m.slot));
        if (r?.ok || r?.error === 'gone') { store.set('mine', mine().filter((x) => x.token !== m.token)); if (moving?.token === m.token) moving = null; say('#manageMsg', 'Your place is open for someone else now. If it’s in your calendar, please delete it there.'); drawMine(); if (state) drawChoose(); }
        else t.append(make('span', 'bad', words(r)));
      };
      c.append(t, cal, ch, ca); list.append(c);
    }
  }
  $('#moveNow').onclick = async () => {
    const m = moving, i = picked;
    const r = await run($('#moveNow'), () => api.move(m.token, i, m.slot));
    if (r?.error === 'taken') return showTaken(i);
    if (!r?.ok) return say('#moveMsg', words(r));
    store.set('mine', mine().map((x) => (x.token === m.token ? { ...x, token: r.token || x.token, slot: i } : x)));
    moving = null; drawMine(); drawChoose(); showTime(i, 'This is your new time.', r.token || m.token);
    say('#after', 'If the old time is in your calendar, please delete it there and add this one.');
  };
  $('#stopmove').onclick = () => { moving = null; drawChoose(); };
  async function openManaged(token) { // the link in the email
    if (mine().some((m) => m.token === token)) return;
    try {
      const r = await api.mine(token);
      if (r?.ok) { store.set('mine', [...mine(), { token, slot: r.slot, name: r.name }]); drawMine(); }
      else if (r) say('#manageMsg', words(r));
    } catch { say('#manageMsg', words(null)); }
  }

  // "Find my time": works on any phone, weeks later, if the email got lost.
  $('#findOpen').onclick = () => { say('#findMsg', ''); open('find'); $('#findName').focus(); };
  $('#findForm').onsubmit = async (e) => {
    e.preventDefault();
    const name = $('#findName').value.trim(), email = $('#findEmail').value.trim();
    if (!name || !email) return say('#findMsg', 'Please write your first name and the email you signed up with.');
    const r = await run($('#findGo'), () => api.find(name, email));
    if (!r?.ok) return say('#findMsg', r ? words(r) : 'We couldn’t reach the list. Check your connection and try again.');
    const have = mine().filter((m) => !r.list.some((x) => x.token === m.token));
    store.set('mine', [...have, ...r.list].sort((a, b) => a.slot - b.slot)); drawMine(); e.target.reset(); dlg.close();
    $('#mine').scrollIntoView({ block: 'center' });
  };

  function askCode() {
    stopFeed(); stopFeed = () => {};
    $('#codeText').textContent = view === 'tv' ? 'Type the TV code from the Settings tab of the sheet.' : 'Type the table code from the Settings tab of the sheet.';
    open('code');
  }
  $('#codeForm').onsubmit = (e) => { e.preventDefault(); const c = $('#code').value.trim(), v = view; if (!c) return; dlg.close(); view = ''; location.hash = `${v}=${c}`; go(); };

  for (const b of dlg.querySelectorAll('[data-close]')) b.onclick = () => dlg.close();
  $('#addAnother').onclick = openForm;
  $('#seeTv').onclick = () => { dlg.close(); location.hash = 'tv'; };
  const fs = $('#fullscreen');
  if (fs) fs.onclick = () => { location.hash = 'tv'; document.documentElement.requestFullscreen?.().catch(() => {}); };

  // ---------- Keep the TV alive on its own ----------
  addEventListener('hashchange', go);
  addEventListener('resize', fit);
  document.addEventListener('fullscreenchange', () => { document.body.classList.toggle('fs', !!document.fullscreenElement); setTimeout(fit, 60); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden && (view === 'tv' || view === 'screen')) navigator.wakeLock?.request('screen').catch(() => {}); });
  let still; addEventListener('pointermove', () => { document.body.classList.remove('still'); clearTimeout(still); still = setTimeout(() => document.body.classList.add('still'), 3000); });
  const born = Date.now();
  setInterval(() => {
    if (view !== 'tv' && view !== 'screen') return;
    if (view === 'tv') { tvStatus(); tvHeadline(); }
    // A fresh page every night at 4, and after ten minutes without news. Only when a saved copy can open offline.
    if (api.demo || !navigator.serviceWorker?.controller) return;
    const age = Date.now() - born, quiet = Date.now() - Math.max(lastGood, born);
    if ((new Date().getHours() === 4 && age > 2 * 3600e3) || quiet > 10 * 60e3) location.reload();
  }, 5000);

  // The sample keeps what was typed when its page is updated.
  const hot = window.claude?.hot;
  hot?.snapshot?.(() => ({ i: dlg.open && !$('[data-step=form]').hidden ? picked : null, n: $('#first').value, l: $('#last').value, e: $('#email').value, h: $('#hide').checked }));
  const boot = (d) => { go(); if (d?.i != null) { const t = setInterval(() => { if (!state) return; clearInterval(t); pick(d.i); $('#first').value = d.n; $('#last').value = d.l || ''; $('#email').value = d.e; $('#hide').checked = d.h; }, 100); } };
  hot?.ready ? hot.ready(boot) : boot(hot?.data);
}
