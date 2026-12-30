/* Real version: talks to the Google Sheet through its web app. Emails go up, never down. */
window.PRAYER_API = (() => {
  const URL_ = window.PRAYER_CONFIG.api, codes = {};
  const EVERY = { tv: 8000, screen: 5000, table: 12000, signup: 30000 };

  async function ask(input, options, wait = 25000) {
    const c = new AbortController(), t = setTimeout(() => c.abort(), wait);
    try {
      const r = await fetch(input, { ...options, signal: c.signal, credentials: 'omit', cache: 'no-store', redirect: 'follow' });
      return await r.json();
    } finally { clearTimeout(t); }
  }
  const post = (body) => ask(URL_, { method: 'POST', body: JSON.stringify(body) }); // plain text on purpose: no preflight
  const table = () => (location.hash.startsWith('#table') ? codes.table : '');

  return {
    demo: false,
    setCode(view, code) { codes[view] = code; },
    signupUrl: () => window.PRAYER_CONFIG.signup || location.origin + location.pathname,
    watch(view, next, fail) {
      let dead = false, timer = 0, misses = 0, running = false, seen = false;
      const loop = async () => {
        if (dead || running) return;
        clearTimeout(timer);
        if (document.hidden && view !== 'tv' && view !== 'screen') { timer = setTimeout(loop, 5000); return; }
        running = true;
        try {
          const s = await ask(`${URL_}?a=${view}&k=${encodeURIComponent(codes[view] || '')}&t=${Date.now()}`, {}, 10000);
          if (dead) return;
          if (s.error === 'code') { fail('code'); return; }
          if (!Array.isArray(s.slots)) throw 0;
          misses = 0; seen = true; next(s);
        } catch { if (!dead) { misses++; fail('lost'); } } finally { running = false; }
        // Google sometimes leaves one request hanging: ask again soon, and slow down only if it keeps failing
        const gap = misses && (!seen || misses < 3) ? 2000 * misses : EVERY[view] * (1 + misses);
        if (!dead) timer = setTimeout(loop, Math.min(60000, gap) * (0.9 + Math.random() * 0.2));
      };
      const wake = () => { if (!document.hidden) loop(); };
      addEventListener('online', wake); document.addEventListener('visibilitychange', wake);
      loop();
      return () => { dead = true; clearTimeout(timer); removeEventListener('online', wake); document.removeEventListener('visibilitychange', wake); };
    },
    book: (b) => post({ a: 'book', k: table(), ...b }),
    cancel: (token) => post({ a: 'cancel', token }),
    move: (token, slot) => post({ a: 'move', token, slot }),
    find: (name, email) => post({ a: 'find', name, email }),
    mine: (token) => post({ a: 'mine', token }),
    remove: (id) => post({ a: 'remove', k: table(), id }),
  };
})();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
