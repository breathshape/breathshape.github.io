// A session on a pattern page, moving like one in the app: one edge per
// part of the breath, the dot slowing into each corner, the lungs filling and
// emptying behind the countdown (either can be switched off). With lengths to pick
// from it ends by itself, on a full round; without, it goes on until Stop. Pauses while the page is hidden. With reduced motion the dot
// doesn't travel: it steps from corner to corner, and the lungs step with it.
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
  // Only on a timer page, which gives the key: the privacy policy says so. The
  // others count store taps alone, in the page itself (CLICK_JS in build.py).
  const id = Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => (b + 256).toString(16).slice(1)).join('');
  function count(event, properties) {
    try {
      if (!script.dataset.key || location.hostname !== script.dataset.host || navigator.webdriver || /bot|crawl|spider/i.test(ua)) return;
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
  const edges = [...stage.querySelectorAll('.track')];
  const [section, word, secs, before, start, stop, round, after, did, line] =
    ['.try', '.word', '.count', '.before', '.start', '.stop', '.round', '.after', '.did', '.line'].map((c) => $(c));
  const [lungs, lungLine, lungSwitch, countSwitch] = ['.lungs', '#lung-line', '.show-lungs', '.show-count'].map((c) => $(c));
  const unit = Number(lungs.dataset.unit);
  const lap = phases.reduce((t, p) => t + p.s, 0);
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  let t0 = 0, frame = 0, phase = -1, hiddenAt = 0, lock = null, minutes = 0, rounds = 0;

  const keepAwake = async () => {
    try {
      const got = await navigator.wakeLock?.request('screen');
      if (section.classList.contains('running')) lock = got; else got?.release();
    } catch { /* not allowed: fine */ }
  };

  // How far along its edge the dot is, [t] of the way through the part in time:
  // over 0.2 seconds at each end it slows to a stop on the corner and picks up
  // again (walkedAlong in the app's breathing_pattern.dart).
  // A circle has no corners, and the dot keeps one speed.
  function walked(i, t) {
    if (stage.dataset.shape === 'circle') return t;
    const e = Math.min(0.2 / phases[i].s, 1 / 6), speed = 1 / (1 - e);
    if (t < e) return speed * t * t / (2 * e);
    if (t > 1 - e) return 1 - speed * (1 - t) * (1 - t) / (2 * e);
    return speed * (t - e / 2);
  }

  // How full the lungs are, 0 to 1 (lungFullness in the same file). Parts of
  // the same kind in a row share one breath; a hold stays where the last one ended.
  function fullness(i, t) {
    const at = (k) => phases[(k + phases.length) % phases.length];
    let k = i;
    while (at(k).k === 'hold') k--;
    if (k !== i) return at(k).k === 'in' ? 1 : 0;
    let before = 0, total = 0, first = i;
    while (first > 0 && phases[first - 1].k === phases[i].k) first--;
    for (let j = first; j < phases.length && phases[j].k === phases[i].k; j++) {
      if (j < i) before += phases[j].s;
      total += phases[j].s;
    }
    const full = (before + phases[i].s * (0.5 - 0.5 * Math.cos(Math.PI * t))) / total;
    return phases[i].k === 'in' ? full : 1 - full;
  }

  // Empty lungs are 62% of full ones, and a little fainter (lung_glyph.dart).
  function breathe(full) {
    const scale = unit * (0.62 + 0.38 * full);
    lungs.setAttribute('transform', `scale(${scale})`);
    lungs.setAttribute('stroke-opacity', (130 + 50 * full) / 255);
    lungLine.setAttribute('gradientTransform', `scale(${1 / scale})`); // the colors stay put
  }

  function place(i, part) {
    const pt = edges[i].getPointAtLength(edges[i].getTotalLength() * part);
    stage.querySelectorAll('.dot, .core, .halo').forEach((c) => { c.setAttribute('cx', pt.x); c.setAttribute('cy', pt.y); });
  }

  function draw(now) {
    const t = Math.max(0, (now - t0) / 1000);
    if (t >= rounds * lap) return end(true);
    let into = t % lap, i = 0;
    while (into >= phases[i].s) into -= phases[i++].s;
    if (i !== phase) {
      phase = i;
      word.textContent = phases[i].w;
      section.dataset.kind = phases[i].k;
      round.textContent = `Round ${Math.floor(t / lap) + 1}` + (minutes ? ` of ${rounds}` : '');
    }
    const part = into / phases[i].s;
    place(i, still.matches ? 0 : walked(i, part));
    breathe(fullness(i, still.matches ? 1 : part));
    secs.textContent = Math.ceil(phases[i].s - into);
    frame = requestAnimationFrame(draw);
  }

  function begin() {
    minutes = Number($('input:checked', before)?.value ?? 0);
    rounds = minutes ? Math.ceil(minutes * 60 / lap) : Infinity; // the round under way is finished
    phase = -1; t0 = performance.now();
    section.classList.add('running');
    start.hidden = before.hidden = line.hidden = true;
    after.classList.remove('done');
    stop.hidden = round.hidden = false;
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
    stop.hidden = round.hidden = true;
    start.hidden = before.hidden = false;
    start.textContent = 'Go again';
    delete section.dataset.kind;
    word.textContent = '';
    secs.textContent = phases[0].s;
    place(0, 0);
    breathe(0);
    lock?.release(); lock = null;
    start.focus({ preventScroll: true });
    if (finished) count('web_session_completed', { minutes, rounds });
    if (!done) return;
    line.hidden = false;
    after.classList.add('done');
    did.textContent = `You did ${done} ${done === 1 ? 'round' : 'rounds'}.`;
    after.scrollIntoView({ block: 'nearest' }); // only moves if it's off the screen
  }

  // Not remembered: the page keeps nothing in the browser.
  for (const [input, shown] of [[lungSwitch, lungs], [countSwitch, secs]]) {
    const show = () => shown.toggleAttribute('hidden', !input.checked);
    input.addEventListener('change', show);
    show(); // a browser can bring a switch back as it was left
  }
  breathe(0);

  start.addEventListener('click', begin);
  stop.addEventListener('click', () => end(false));
  document.addEventListener('visibilitychange', () => {
    if (!section.classList.contains('running')) return;
    if (document.hidden) { hiddenAt = performance.now(); cancelAnimationFrame(frame); }
    else { t0 += performance.now() - hiddenAt; keepAwake(); frame = requestAnimationFrame(draw); }
  });
})();
