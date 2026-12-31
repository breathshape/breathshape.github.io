// A timed session on a pattern page: one edge per part of the breath, the dot
// moving at an even pace, like a session in the app. It ends by itself, on a
// full round. Pauses while the page is hidden. With reduced motion the dot
// doesn't travel: it steps from corner to corner.
(() => {
  const script = document.currentScript;
  const $ = (s, el = document) => el.querySelector(s);
  const ua = navigator.userAgent;
  const android = /Android/.test(ua);
  const apple = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);

  // Counts: this page opened, a session started, a session finished, a store
  // button tapped. One random ID per page load, kept only here in memory, so
  // the four can be put together; no cookies, nothing stored. Only the live
  // site sends (not a preview), and never robots. ?test=1 marks our own visits.
  const id = Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => (b + 256).toString(16).slice(1)).join('');
  function count(event, properties) {
    try {
      if (location.hostname !== script.dataset.host || navigator.webdriver || /bot|crawl|spider/i.test(ua)) return;
      fetch('https://us.i.posthog.com/i/v0/e/', {
        method: 'POST', mode: 'no-cors', credentials: 'omit', referrerPolicy: 'no-referrer', keepalive: true,
        body: JSON.stringify({ api_key: script.dataset.key, event, distinct_id: id,
          properties: { page: location.pathname, ...properties, $host: location.host, $process_person_profile: false,
            test: /[?&]test=1(&|$)/.test(location.search) || undefined } }),
      }).catch(() => {});
    } catch { /* never in the way of the page */ }
  }
  count('web_page_viewed');
  document.addEventListener('click', (e) => {
    const a = e.target.closest?.('a[data-store]');
    if (a) count('store_click', { store: a.dataset.store, campaign: a.dataset.campaign });
  });

  // A phone gets its own store, under one "Get the app"; a computer gets both.
  if (android || apple) document.querySelectorAll('.stores').forEach((s) => {
    $(`[data-store=${android ? 'app_store' : 'google_play'}]`, s).remove();
    const a = $('a', s);
    a.textContent = 'Get the app';
    a.classList.remove('quiet');
  });

  const stage = $('.stage');
  const phases = JSON.parse(stage.dataset.phases);
  const edges = [...stage.querySelectorAll('.edge')].reverse(); // drawn last to first
  const [start, live, word, secs] = ['.start', '.live', '.word', '.count'].map((c) => $(c, stage));
  const [section, lengths, stop, round, after, did] = ['.try', '.lengths', '.stop', '.round', '.after', '.did'].map((c) => $(c));
  const lap = phases.reduce((t, p) => t + p.s, 0);
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  let t0 = 0, frame = 0, phase = -1, hiddenAt = 0, lock = null, minutes = 1, rounds = 0;

  const keepAwake = async () => {
    try {
      const got = await navigator.wakeLock?.request('screen');
      if (section.classList.contains('running')) lock = got; else got?.release();
    } catch { /* not allowed: fine */ }
  };

  function place(i, part) {
    const pt = edges[i].getPointAtLength(edges[i].getTotalLength() * part);
    stage.querySelectorAll('.dot, .halo').forEach((c) => { c.setAttribute('cx', pt.x); c.setAttribute('cy', pt.y); });
  }

  function draw(now) {
    const t = Math.max(0, (now - t0) / 1000);
    if (t >= rounds * lap) return end(true);
    let into = t % lap, i = 0;
    while (into >= phases[i].s) into -= phases[i++].s;
    if (i !== phase) {
      phase = i;
      edges.forEach((e, k) => e.classList.toggle('now', k === i));
      word.textContent = phases[i].w;
      stage.dataset.kind = phases[i].k;
      round.textContent = `Round ${Math.floor(t / lap) + 1} of ${rounds}`;
    }
    place(i, still.matches ? 0 : into / phases[i].s);
    secs.textContent = Math.ceil(phases[i].s - into);
    frame = requestAnimationFrame(draw);
  }

  function begin() {
    minutes = Number($('input:checked', lengths).value);
    rounds = Math.ceil(minutes * 60 / lap); // the round under way is finished
    phase = -1; t0 = performance.now();
    section.classList.add('running');
    start.hidden = lengths.hidden = after.hidden = true;
    live.hidden = stop.hidden = round.hidden = false;
    did.textContent = '';
    stop.focus({ preventScroll: true });
    keepAwake();
    count('web_session_started', { minutes });
    frame = requestAnimationFrame(draw);
  }

  function end(finished) {
    cancelAnimationFrame(frame);
    const done = finished ? rounds : Math.floor((performance.now() - t0) / 1000 / lap);
    section.classList.remove('running');
    live.hidden = stop.hidden = round.hidden = true;
    start.hidden = lengths.hidden = false;
    start.textContent = 'Go again';
    delete stage.dataset.kind;
    place(0, 0);
    lock?.release(); lock = null;
    start.focus({ preventScroll: true });
    if (finished) count('web_session_completed', { minutes, rounds });
    if (!done) return;
    after.hidden = false;
    did.textContent = `You did ${done} ${done === 1 ? 'round' : 'rounds'}.`;
    after.scrollIntoView({ block: 'nearest' }); // only moves if it's off the screen
  }

  start.addEventListener('click', begin);
  stop.addEventListener('click', () => end(false));
  document.addEventListener('visibilitychange', () => {
    if (!section.classList.contains('running')) return;
    if (document.hidden) { hiddenAt = performance.now(); cancelAnimationFrame(frame); }
    else { t0 += performance.now() - hiddenAt; keepAwake(); frame = requestAnimationFrame(draw); }
  });
})();
