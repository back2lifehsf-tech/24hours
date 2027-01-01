/* 24 Hours of Prayer: sign-up page, TV board and helper table.
   The same file runs the sample (demo.js) and the real version (live.js).
   Those two files each define window.PRAYER_API; nothing here knows about Google. */
{
  // ---------- The 24 hours ----------
  const START = Date.parse('2027-01-20T21:00:00-04:00'); // Moncton time
  const HALF = 30 * 60e3, SLOTS = 48;
  const FIRST = ['Our church', 'Those who are hurting', 'Our families', 'Our city', 'Those far from God', 'The year ahead'];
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
  // The six themes come from the Settings tab of the sheet, with the count. Text only, and one may be empty.
  let themes = null;
  const theme = (i) => themes?.[Math.floor(i / 8)] ?? '';
  const inside = (t) => t.replace(/^(pray(ing)? )?for /i, '').replace(/^(our|those|the|all|every|everyone|each|a|an|my|your|this|these|people|families|children)\b/i, (w) => w.toLowerCase());
  const hour = (i) => clock(i).replace(':00', '').replace(' ', '\u00a0');
  // "Wed 9 PM to Thu 1 AM", then "Thu 1 AM to 5 AM"
  const span = (r, long) => { const d = (i) => (long ? weekday(i) : weekday(i).slice(0, 3)) + '\u00a0', a = r * 8, b = a + 8; return `${d(a)}${hour(a)} to ${weekday(a) === weekday(b) ? '' : d(b)}${hour(b)}`; };
  const overnight = (i) => i >= 6 && i < 18;

  // ---------- Three colours, and each one says in words what it means ----------
  const COLOR = { someone: '#0072bb', open: '#141c49', now: '#f9cb62' }; // praying, nobody yet, praying now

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
  const people = (n) => (n === 1 ? '1 person' : `${n} people`);
  const total = () => state?.total ?? (state?.slots || []).reduce((t, n) => t + n, 0); // the sheet counts each person once

  const api = window.PRAYER_API, GUIDE = $('#guide') && window.PRAYER_GUIDE; // the guides are only words: without them, everything else works the same
  const time = () => api.now?.() ?? Date.now(); // only the sample moves the clock
  const current = () => { const i = Math.floor((time() - START) / HALF); return i >= 0 && i < SLOTS ? i : -1; };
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
    if (GUIDE && (name === 'guide' || name === 'family')) return { name: 'guide', slot: /^\d+$/.test(code) && +code < SLOTS ? +code : null, who: name === 'family' ? 'fam' : 'me' };
    if (['tv', 'table', 'signup'].includes(name)) return { name, code };
    return { name: api.demo && innerWidth > 900 ? 'tv' : 'signup', code: '' };
  };

  function go() {
    const r = route();
    if (r.code) { store.set(r.name + '-code', r.code); api.setCode(r.name, r.code); }
    else if (r.name === 'tv' || r.name === 'table') api.setCode(r.name, store.get(r.name + '-code', ''));
    if (r.manage) openManaged(r.manage);
    const mode = wideMode; wideMode = r.mode || '';
    if (r.name === 'guide') { gSlot = r.slot; gWho = r.who; began = 0; }
    if (r.name === view) { if (view === 'guide') { drawGuide(); scrollTo(0, 0); } if (view === 'screen' && mode !== wideMode) drawWide(); return; }
    themes ??= store.get('themes', null); // the ones this screen saw last, until the list answers
    stopFeed(); view = r.name; state = null; lastGood = 0; moving = null;
    document.body.dataset.view = view;
    for (const s of document.querySelectorAll('main > section')) s.hidden = s.id !== ({ tv: 'board', screen: 'screen', guide: 'guide' }[view] || 'choose');
    for (const a of document.querySelectorAll('#samplebar a')) a.toggleAttribute('aria-current', a.hash === '#' + view);
    if (view === 'tv') { startTv(); const old = store.get('board', null); if (old && !api.demo) draw(old, true); }
    else if (view === 'screen') { startWide(); const old = store.get('screen', null); if (old && !api.demo) draw(old, true); }
    else if (view === 'guide') { drawGuide(); scrollTo(0, 0); }
    else startChoose();
    stopFeed = api.watch(view === 'guide' ? 'signup' : view, (s) => draw(s), (e) => trouble(e));
  }

  function draw(s, old = false) {
    const before = s.jump ? null : state; // in the sample, a change of example isn't somebody signing up
    state = s;
    const t = Array.isArray(s.themes) && s.themes.length === 6 ? s.themes.map((x) => String(x ?? '').slice(0, 60)) : FIRST;
    if (JSON.stringify(t) !== JSON.stringify(themes)) { themes = t; if (!api.demo) store.set('themes', t); if (view === 'guide') drawGuide(); }
    if (view === 'guide') return;
    drawThemes();
    if (!old) { lastGood = Date.now(); if (view === 'tv') store.set('board', s); if (view === 'screen') store.set('screen', { cap: s.cap, slots: s.slots, total: s.total }); }
    if (view === 'tv') { drawTv(before); tvHeadline(); } else if (view === 'screen') drawWide(before); else drawChoose();
  }
  // The themes, everywhere they show. They can change at any moment, also during the 24 hours.
  function drawThemes() {
    document.querySelectorAll('#rows .theme').forEach((lab, r) => {
      const t = theme(r * 8), b = $('b', lab); if (b.textContent === t && lab.dataset.r) return;
      lab.dataset.r = r; b.textContent = t; b.hidden = !t; b.style.fontSize = size(t) + 'px'; lab.classList.toggle('bare', !t);
    });
    document.querySelectorAll('.group').forEach((g, r) => { const h = $('h2', g); h.textContent = theme(r * 8); h.hidden = !theme(r * 8); });
    for (const p of document.querySelectorAll('.card .for')) forTheme(p, theme(p.dataset.slot));
    if (picked != null) for (const p of dlg.querySelectorAll('.for')) forTheme(p, theme(picked));
  }
  function forTheme(p, t) { p.hidden = !t; p.replaceChildren('We’ll be praying for: ', make('b', 'themeName', t)); }
  // The biggest letters that fit in the 290 px column, with the day and time under them.
  function size(t) {
    for (const px of [31, 28, 25, 22]) {
      const max = 276 / (px * 0.57); let lines = 1, at = 0, long = false;
      for (const w of t.split(' ')) { if (w.length > max) long = true; if (at && at + 1 + w.length > max) { lines++; at = w.length; } else at += (at ? 1 : 0) + w.length; }
      if (!long && lines * px * 1.1 <= 90) return px;
    }
    return 20;
  }
  function trouble(code) {
    if (code === 'code') return askCode();
    if (view === 'screen') return; // it keeps the last count, or the invitation: no error in front of everyone
    if (view === 'tv') tvStatus();
    else if (!state) $('#notice').textContent = 'We can’t reach the sign-up list right now. This page keeps trying on its own.';
  }

  // ================= TV =================
  const tvBoxes = [];
  let tvBuilt = false, praise = 0, lastPraying = -2;
  function startTv() {
    if (!tvBuilt) {
      tvBuilt = true;
      const rows = $('#rows');
      FIRST.forEach((t, r) => {
        const row = make('div', 'row'), lab = make('div', 'theme');
        lab.append(make('b'), make('span', '', span(r)));
        row.append(lab);
        for (let i = r * 8; i < r * 8 + 8; i++) {
          const b = make('div', 'box'), num = make('span', 'num'); num.append(make('b'), make('small', '', 'praying'));
          b.append(make('span', 'time', clock(i)), num, make('span', 'who'));
          tvBoxes.push(b); row.append(b);
        }
        rows.append(row);
      });
      $('#qr').innerHTML = qr(api.signupUrl());
    }
    fit(); drawThemes(); tvHeadline();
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

  const few = (names) => { // the newest first, as many as fit in one small line
    const l = [...names].reverse(), out = [];
    for (const n of l) { if (out.length && out.join(', ').length + n.length > (l.length > out.length + 1 ? 9 : 14)) break; out.push(n); }
    return out.join(', ') + (l.length > out.length ? ` +${l.length - out.length}` : '');
  };
  function drawTv(before) {
    let covered = 0, places = 0; const arrived = [], now = current(); lastPraying = now;
    for (let i = 0; i < SLOTS; i++) {
      const names = state.names?.[i] || [], b = tvBoxes[i], who = $('.who', b);
      if (names.length) covered++;
      places += Math.max(0, state.cap - names.length);
      const text = i === now ? (names.length ? 'Praying now' : 'Open now') : names.length ? few(names) : 'Open';
      if (who.textContent !== text) who.textContent = text;
      who.style.fontSize = i === now || !names.length ? '' : Math.min(20, 172 / (text.length * 0.6)) + 'px';
      $('.num b', b).textContent = names.length || ''; $('.num small', b).textContent = i !== now ? 'praying' : names.length === 1 ? 'person' : 'people';
      b.classList.toggle('on', !!names.length); b.classList.toggle('now', i === now);
      const was = before?.names?.[i];
      if (before && was && names.length > was.length) arrived.push([i, names.at(-1)]);
    }
    $('#count').textContent = covered;
    $('#total').textContent = total(); $('#totalWord').textContent = total() === 1 ? 'person praying' : 'people praying';
    $('#places').textContent = !places ? 'Every place is taken' : covered < SLOTS ? stillOpen(SLOTS - covered) : 'Every half hour is covered, and you can still join in';
    if (arrived.length && arrived.length <= 3) {
      const [i, n] = arrived.at(-1);
      for (const [k] of arrived) { tvBoxes[k].classList.add('new'); setTimeout(() => tvBoxes[k].classList.remove('new'), 7000); }
      praise = Date.now() + 9000;
      $('#line').textContent = `Thank you, ${n}, for ${weekday(i)} at ${clock(i)}.`;
      $('#line').classList.add('praise');
    }
    tvStatus();
  }
  const stillOpen = (n) => `${n} half ${n === 1 ? 'hour is' : 'hours are'} still open`;
  function tvHeadline() {
    if (view !== 'tv' || Date.now() < praise) return;
    const i = current(), on = i >= 0, line = $('#line');
    if (i !== lastPraying && state) drawTv(state); // the next half hour begins
    line.classList.remove('praise');
    const names = on ? state?.names?.[i] || [] : [];
    const about = on ? inside(theme(i)) : '';
    const say = (n) => `Praying now${about ? ' for ' + about : ''}: ${names.slice(0, n).join(', ')}${names.length > n ? ` and ${names.length - n} more` : ''}`;
    let show = 3; while (show > 1 && say(show).length > 54) show--; // one line when it can be
    line.textContent = !on ? '' : names.length ? say(show) : about ? `This half hour we pray for ${about}` : '';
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
        w.style.setProperty('--i', i);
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
    const hour = mode === 'slide' ? -1 : current();
    wedges.forEach((w, i) => {
      const on = mode !== 'slide' && slots[i] > 0;
      const now = i === hour; // yellow: full of light when somebody is praying, only the outline when it's still open
      w.setAttribute('d', wedge(i, 306, on || now ? 452 : 436)); w.classList.toggle('on', on || now);
      w.setAttribute('fill', !on ? COLOR.open : now ? COLOR.now : COLOR.someone); w.setAttribute('stroke', on ? 'none' : now ? COLOR.now : '#6677c4');
      w.setAttribute('stroke-width', now ? 9 : 4);
    });
    // The sweep of light starts at the same moment for all, also for one that was just cancelled.
    for (const a of $('#ring').getAnimations?.({ subtree: true }) || []) if (a.animationName === 'dawn') a.startTime = 0;
    $('#big').textContent = mode === 'count' ? covered : SLOTS;
    $('#under').textContent = mode === 'count' ? 'of 48 covered' : 'half hours';
    $('#crowd').hidden = mode !== 'count'; $('#crowd').textContent = people(total()); $('#wide').toggleAttribute('data-people', mode === 'count');
    $('#ask').textContent = all ? 'Every half hour is covered.' : 'Which one is yours?';
    const fresh = Date.now() < justUntil && mode !== 'slide'; $('#left').classList.toggle('now', !fresh && hour >= 0);
    $('#left').textContent = fresh ? just : hour >= 0 ? `${slots[hour] ? 'Praying' : 'Open'} now: ${clock(hour)}` : mode !== 'count' ? '' : all ? (!places ? 'Thank you, Hillside.' : 'You can still join in.') : stillOpen(open);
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
      FIRST.forEach((t, r) => {
        const g = make('section', 'group'), h = make('h2');
        const when = make('p', 'when', span(r, true));
        const grid = make('div', 'grid');
        for (let i = r * 8; i < r * 8 + 8; i++) {
          const b = make('button', 'tile');
          b.type = 'button'; b.id = 'slot-' + i;
          b.append(make('b', '', clock(i)), make('span'));
          b.onclick = () => pick(i);
          tiles.push(b); grid.append(b);
          strip.append(make('i'));
        }
        g.append(h, when, grid); box.append(g);
      });
      if (themes) drawThemes();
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
  const company = (n, short) => { const left = state.cap - n; return state.cap > 3 && left <= 3 ? (short ? `${left} left` : placesLeft(left)) : `${n} praying`; };
  const roll = (who) => { const names = who.map((p) => p.name); return (names.length > 4 ? [...names.slice(-3), `and ${names.length - 3} more`] : names).join('\n'); };
  function drawChoose() {
    const table = view === 'table', opens = state.opens && Date.now() < state.opens;
    const empty = state.slots.filter((n) => !n).length, places = state.slots.reduce((t, n) => t + Math.max(0, state.cap - n), 0);
    const now = current(), filter = only && empty > 0 && !moving && !opens;
    for (let i = 0; i < SLOTS; i++) {
      const n = state.slots[i], left = Math.max(0, state.cap - n), t = tiles[i], who = state.people?.[i] || [];
      t.classList.toggle('on', n > 0); t.classList.toggle('now', i === now);
      t.disabled = !table && !!opens;
      t.hidden = filter && n > 0;
      $('span', t).textContent = table && n ? roll(who) + (left ? `\n+${left} open` : '') : i === now ? (n ? 'Praying now' : 'Open now') : !left ? 'Full' : n ? company(n, true) : 'Open';
      t.setAttribute('aria-label', `${day(i)}, ${range(i)}, ${table && n ? who.map((p) => p.name).join(', ') + ', ' : ''}${!left ? 'full' : n ? company(n) : 'nobody yet'}`);
      $('#strip').children[i].className = i === now ? 'now' : n ? 'on' : '';
    }
    document.querySelectorAll('.group').forEach((g, r) => { g.hidden = filter && state.slots.slice(r * 8, r * 8 + 8).every((n) => n > 0); });
    $('#show').hidden = !empty || !!opens || !!moving;
    $('#showEmpty').textContent = `Nobody yet (${empty})`;
    $('#showEmpty').setAttribute('aria-pressed', filter); $('#showAll').setAttribute('aria-pressed', !filter);
    $('#covered').textContent = !places ? '48 of 48 half hours covered, and every place is taken. Thank you.'
      : `${SLOTS - empty} of 48 half hours covered, ${people(total())} praying`;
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
    for (const p of dlg.querySelectorAll('.for')) forTheme(p, theme(i));
  }
  function pick(i) {
    if (!state) return;
    picked = i; reqId = newId();
    head(i);
    const full = state.slots[i] >= state.cap, own = view === 'table' || moving || !$('#another') ? [] : ahead(), here = own.filter((m) => m.slot === i);
    if (here.length) return openHave(here, full);
    if (full && view !== 'table' && moving?.slot !== i) return showTaken(i);
    if (moving) { $('#moveNow').textContent = `Move to ${clock(i)}`; say('#moveMsg', ''); return open('move'); }
    if (view === 'table' && state.slots[i]) return openPeople(i, full);
    if (own.length) return openHave(own, full);
    openForm();
  }
  // Someone who already has a half hour taps another one: most likely they want to change, not to have two.
  const ahead = () => mine().filter((m) => time() < START + (m.slot + 1) * HALF);
  function openHave(own, full) {
    const i = picked, here = own[0].slot === i, one = own.length === 1, box = $('#haveList'); box.replaceChildren(); say('#haveMsg', '');
    $('#haveTitle').textContent = here ? 'You already have this half hour.' : 'Change to this time?';
    const p = $('#haveText'); p.replaceChildren();
    if (!here) p.append('You have ', make('b', '', own.slice(0, 4).map((m) => `${weekday(m.slot)}, ${range(m.slot)}` + (one ? '' : ` (${m.name})`)).join(' and ')), '. ', one ? 'If you change, that place opens up for someone else.' : 'Which one would you like to change?');
    p.hidden = here;
    for (const m of own.slice(0, 4)) {
      const b = make('button', one || here ? 'main' : 'choice', here ? (one ? 'See my half hour' : `See it, ${m.name}`) : one ? `Change to ${clock(i)}` : `Change ${weekday(m.slot)} ${clock(m.slot)} (${m.name})`);
      b.type = 'button'; b.onclick = here ? () => showTime(i, 'Your half hour', m.token) : () => moveTo(m, b, '#haveMsg'); box.append(b);
    }
    $('#another').hidden = full; $('#haveClose').textContent = here ? 'Close' : one ? 'Keep my time' : 'Keep them as they are';
    open('have');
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
    for (const k of near) { const b = make('button', 'choice', `${weekday(k)} ${clock(k)}, ${state.slots[k] ? company(state.slots[k]) : 'nobody yet'}`); b.type = 'button'; b.onclick = () => pick(k); box.append(b); }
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
    $('#nextPerson').hidden = !table; if (GUIDE) $('#doneGuide').hidden = table; $('#seeTv').hidden = !api.demo;
    open('done');
  }
  const calendar = (i, token) => {
    const f = (t) => new Date(t).toISOString().replace(/[-:]|\.000/g, '');
    return 'https://calendar.google.com/calendar/render?' + new URLSearchParams({
      action: 'TEMPLATE', text: '24 Hours of Prayer at Hillside', dates: `${f(START + i * HALF)}/${f(START + (i + 1) * HALF)}`,
      details: `Your half hour of prayer.\n\nTo see what we’re praying for, or to change or cancel it: ${api.signupUrl().split('#')[0]}${api.demo || !token ? '#signup' : '#m=' + token}`,
    });
  };

  // ----- My half hours: change or cancel -----
  const mine = () => store.get('mine', []);
  function drawMine() {
    const list = $('#mine'); list.replaceChildren();
    $('#findOpen').hidden = view === 'table'; if (GUIDE) $('#guideOpen').hidden = view === 'table';
    if (view === 'table') return;
    for (const m of mine()) {
      const c = make('div', 'card'), t = make('p');
      t.append(make('b', '', `${weekday(m.slot)}, ${range(m.slot)}`), make('span', '', `Your half hour, ${m.name}`));
      const f = make('span', 'for'); f.dataset.slot = m.slot; forTheme(f, theme(m.slot)); t.append(f);
      const cal = make('button', 'quiet', 'Add to calendar'); cal.type = 'button'; cal.onclick = () => showTime(m.slot, 'Your half hour', m.token);
      const ch = make('button', 'quiet', 'Change time'), ca = make('button', 'quiet', 'Cancel');
      ch.type = ca.type = 'button';
      ch.onclick = () => { moving = m; if (state) drawChoose(); $('#notice').scrollIntoView({ block: 'center' }); };
      ca.onclick = async () => {
        if (ca.textContent === 'Cancel') { ca.textContent = 'Yes, cancel it'; ca.classList.add('sure'); return; }
        const r = await run(ca, () => api.cancel(m.token, m.slot));
        if (r?.ok || r?.error === 'gone') { store.set('mine', mine().filter((x) => x.token !== m.token)); if (moving?.token === m.token) moving = null; say('#manageMsg', 'Your place is open for someone else now. If it’s in your calendar, please delete it there.'); drawMine(); if (state) drawChoose(); }
        else t.append(make('span', 'bad', words(r)));
      };
      const gu = make('button', 'quiet', 'How to pray this half hour'); gu.type = 'button'; gu.onclick = () => openGuide(m.slot);
      c.append(t, ...(GUIDE ? [gu] : []), cal, ch, ca); list.append(c);
    }
  }
  $('#moveNow').onclick = () => moveTo(moving, $('#moveNow'), '#moveMsg');
  async function moveTo(m, button, msg) {
    const i = picked, r = await run(button, () => api.move(m.token, i, m.slot));
    if (r?.error === 'taken') return showTaken(i);
    if (r?.error === 'gone') { // cancelled from another phone, or taken off the list
      store.set('mine', mine().filter((x) => x.token !== m.token)); moving = null; drawMine(); drawChoose(); openForm();
      return say('#formMsg', 'Your earlier half hour isn’t on the list anymore. You can sign up for this one here.');
    }
    if (!r?.ok) return say(msg, words(r));
    store.set('mine', mine().map((x) => (x.token === m.token ? { ...x, token: r.token || x.token, slot: i } : x)));
    moving = null; drawMine(); drawChoose(); showTime(i, 'This is your new time.', r.token || m.token);
    say('#after', 'If the old time is in your calendar, please delete it there and add this one.');
  }
  $('#stopmove').onclick = () => { moving = null; drawChoose(); };
  async function openManaged(token) { // the link in the email
    const seen = () => { if (view === 'signup') $('#manageMsg').scrollIntoView({ block: 'start' }); }; // their time and its Change button, at the top
    if (mine().some((m) => m.token === token)) { setTimeout(seen); setTimeout(seen, 900); }
    try {
      const r = await api.mine(token), rest = mine().filter((m) => m.token !== token); // the list knows best: it may have changed on another phone
      if (r?.ok) store.set('mine', [{ token, slot: r.slot, name: r.name }, ...rest]); else if (r?.error === 'gone') store.set('mine', rest);
      if (r) { drawMine(); say('#manageMsg', r.ok ? '' : words(r)); seen(); }
    } catch { if (!mine().some((m) => m.token === token)) say('#manageMsg', words(null)); }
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

  // ================= The guides: half an hour in six parts, or a family =================
  let gSlot = null, gWho = 'me', began = 0;
  const openGuide = (slot) => { if (dlg.open) dlg.close(); location.hash = 'guide' + (slot == null ? '' : '=' + slot); };
  const gParts = () => { let at = 0; return GUIDE[gWho].parts.map((p) => ({ ...p, a: at, b: (at += p.m) })); };
  function drawGuide() {
    const g = GUIDE[gWho], fam = gWho === 'fam', slot = gSlot, parts = gParts(), about = slot == null ? '' : inside(theme(slot)), late = !fam && slot != null && overnight(slot);
    $('#gTitle').textContent = fam ? 'Praying as a family' : 'Your half hour';
    $('#gWhen').textContent = fam ? `About ${parts.at(-1).b} minutes, with children` : slot == null ? 'For your half hour, or any quiet moment' : `${day(slot)}, ${range(slot).replace(/ (?=[AP]M)/g, '\u00a0')}`;
    $('#gMe').setAttribute('aria-pressed', !fam); $('#gFam').setAttribute('aria-pressed', fam);
    $('#gIntro').replaceChildren(...(late ? [make('p', '', g.night), verse(...g.nightVerse)] : []), make('p', '', g.intro)); $('#gNote').textContent = GUIDE.note;
    $('#gParts').replaceChildren(...parts.map((p) => {
      const li = make('li'); li.append(make('p', 'when', `Minutes ${p.a} to ${p.b}`), make('h2', '', p.t));
      for (const t of p.x.split('\n\n')) if (about || !t.includes('{theme}')) li.append(make('p', '', t.replace('{theme}', about)));
      if (p.v) li.append(verse(p.v, p.ref));
      return li;
    }));
    tickGuide();
  }
  function verse(text, ref) { const q = make('blockquote', '', text); q.append(make('cite', '', ref)); return q; }
  // The part of right now: by the clock of their half hour (and a thank you for a while after), or from the moment they press the button.
  function tickGuide() {
    if (view !== 'guide') return;
    const past = gWho === 'me' && gSlot != null ? time() - START - gSlot * HALF : -1, mineNow = past >= 0 && past < 2 * HALF, from = began || (mineNow ? START + gSlot * HALF : 0), parts = gParts(), min = (time() - from) / 60e3, k = from ? parts.findIndex((p) => min < p.b) : -1;
    [...$('#gParts').children].forEach((li, i) => { li.classList.toggle('here', i === k); if (i === k) li.setAttribute('aria-current', 'step'); else li.removeAttribute('aria-current'); });
    const left = k < 0 ? 0 : Math.ceil(parts[k].b - min), text = !from ? '' : k < 0 ? GUIDE[gWho].end : `${parts[k].t}: ${left === 1 ? '1 minute' : left + ' minutes'} left`;
    if ($('#gClock').textContent !== text) say('#gClock', text);
    $('#gStart').textContent = began ? 'Stop the timer' : mineNow ? 'Start again from the beginning' : 'Start the timer';
  }
  if (GUIDE) {
    $('#guideOpen').onclick = () => openGuide(null); $('#doneGuide').onclick = () => openGuide(picked);
    $('#gMe').onclick = () => { gWho = 'me'; began = 0; drawGuide(); }; $('#gFam').onclick = () => { gWho = 'fam'; began = 0; drawGuide(); };
    $('#gStart').onclick = () => { began = began ? 0 : time(); tickGuide(); if (began) { navigator.wakeLock?.request('screen').catch(() => {}); $('#gClock').scrollIntoView({ block: 'start' }); } };
    $('#gBack').onclick = () => { location.hash = 'signup'; scrollTo(0, 0); };
    setInterval(tickGuide, 1000);
  }

  function askCode() {
    stopFeed(); stopFeed = () => {};
    $('#codeText').textContent = view === 'tv' ? 'Type the TV code from the Settings tab of the sheet.' : 'Type the table code from the Settings tab of the sheet.';
    open('code');
  }
  $('#codeForm').onsubmit = (e) => { e.preventDefault(); const c = $('#code').value.trim(), v = view; if (!c) return; dlg.close(); view = ''; location.hash = `${v}=${c}`; go(); };

  for (const b of dlg.querySelectorAll('[data-close]')) b.onclick = () => dlg.close();
  $('#addAnother').onclick = openForm; if ($('#another')) $('#another').onclick = openForm;
  $('#seeTv').onclick = () => { dlg.close(); location.hash = 'tv'; };
  const fs = $('#fullscreen');
  if (fs) fs.onclick = () => { if (view !== 'screen') location.hash = 'tv'; document.documentElement.requestFullscreen?.().catch(() => {}); };

  // ---------- Keep the TV alive on its own ----------
  addEventListener('hashchange', go);
  addEventListener('resize', fit);
  document.addEventListener('fullscreenchange', () => { document.body.classList.toggle('fs', !!document.fullscreenElement); setTimeout(fit, 60); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden && (view === 'tv' || view === 'screen' || began)) navigator.wakeLock?.request('screen').catch(() => {}); });
  let still; addEventListener('pointermove', () => { document.body.classList.remove('still'); clearTimeout(still); still = setTimeout(() => document.body.classList.add('still'), 3000); });
  const born = Date.now();
  setInterval(() => {
    if (view !== 'tv' && view !== 'screen') return;
    if (view === 'tv') { tvStatus(); tvHeadline(); } else if (state && wedges.length && $('#left').classList.contains('now') !== current() >= 0) drawWide(state);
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
