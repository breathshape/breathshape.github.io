// The home page and the guides: a phone gets its own store, and the shape at the
// top plays by itself. Nothing is counted here (taps on a store are, in the page).
(() => {
  const ua = navigator.userAgent;
  const android = /Android/.test(ua);
  const apple = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  if (android || apple) {
    document.querySelectorAll('.stores').forEach((s) => {
      s.querySelector(`[data-store=${android ? 'app_store' : 'google_play'}]`).remove();
      s.querySelector('a').textContent = android ? 'Get it on Google Play' : 'Get it on the App Store';
    });
    document.querySelectorAll('.stores .button').forEach((b) => { b.style.maxWidth = '18rem'; });
    // The button that stays at the top goes straight to the store.
    const own = document.querySelector('.stores a'), top = document.querySelector('.get-app');
    top.href = own.href;
    top.dataset.store = own.dataset.store;
    top.dataset.campaign = own.dataset.campaign;
  }

  const demo = document.querySelector('.demo');
  if (!demo || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const phases = JSON.parse(demo.dataset.phases);
  const edges = [...demo.querySelectorAll('.track')].map((e) => [e, e.getTotalLength()]);
  const marks = demo.querySelectorAll('.dot, .core, .halo');
  const word = demo.querySelector('.word'), lungs = demo.querySelector('.lungs'), line = demo.querySelector('#lung-line');
  const unit = Number(lungs.dataset.unit), circle = demo.dataset.shape === 'circle';
  const lap = phases.reduce((t, p) => t + p.s, 0);
  const inhale = phases.reduce((t, p) => t + (p.k === 'in' ? p.s : 0), 0);
  let phase = -1, t0 = performance.now(), frame = 0, left = 0;

  function draw(now) {
    let into = Math.max(0, (now - t0) / 1000) % lap, i = 0;
    while (into >= phases[i].s) into -= phases[i++].s;
    const p = phases[i], t = into / p.s;
    if (i !== phase) { phase = i; word.textContent = p.w; demo.dataset.kind = p.k; word.className = 'word'; }
    // As in timer.js: the dot slows into each corner; a circle has none.
    const e = Math.min(0.2 / p.s, 1 / 6), v = 1 / (1 - e);
    const along = circle ? t : t < e ? v * t * t / (2 * e) : t > 1 - e ? 1 - v * (1 - t) * (1 - t) / (2 * e) : v * (t - e / 2);
    const at = edges[i][0].getPointAtLength(edges[i][1] * along);
    marks.forEach((m) => { m.setAttribute('cx', at.x); m.setAttribute('cy', at.y); });
    // Two breaths in on top of each other fill the lungs together; a hold keeps them.
    const ease = 0.5 - 0.5 * Math.cos(Math.PI * t);
    let full = 0;
    for (let j = 0; j < i; j++) { if (phases[j].k === 'in') full += phases[j].s / inhale; if (phases[j].k === 'out') full = 0; }
    if (p.k === 'in') full += ease * p.s / inhale;
    if (p.k === 'out') full = 1 - ease;
    const scale = unit * (0.62 + 0.38 * full);
    lungs.setAttribute('transform', `scale(${scale})`);
    line.setAttribute('gradientTransform', `scale(${1 / scale})`);
    frame = requestAnimationFrame(draw);
  }
  // Only while it can be seen.
  new IntersectionObserver(([e]) => {
    cancelAnimationFrame(frame);
    if (e.isIntersecting) { if (left) t0 += performance.now() - left; left = 0; frame = requestAnimationFrame(draw); }
    else left = performance.now();
  }).observe(demo);
})();
