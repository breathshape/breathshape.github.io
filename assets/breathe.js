// The live shape: one edge per part of the breath, the dot moving at an even
// pace, like a session in the app. Pauses while the page is hidden.
(() => {
  const ua = navigator.userAgent;
  const android = /Android/.test(ua);
  const apple = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  // Put the visitor's own store first.
  if (android) document.querySelectorAll('.stores').forEach((s) => {
    const [a, b] = s.children;
    s.prepend(b); b.classList.remove('quiet'); a.classList.add('quiet');
  });
  if (!android && !apple) document.querySelectorAll('.stores .quiet').forEach((b) => b.classList.remove('quiet'));

  const stage = document.querySelector('.stage');
  if (!stage) return;
  const phases = JSON.parse(stage.dataset.phases);
  const edges = [...stage.querySelectorAll('.edge')].reverse(); // drawn last to first
  const dot = stage.querySelector('.dot');
  const [start, live, word, count] = ['start', 'live', 'word', 'count'].map((c) => stage.querySelector('.' + c));
  const stop = document.querySelector('.stop');
  const note = document.querySelector('.note');
  const firstNote = note.textContent;
  const lap = phases.reduce((t, p) => t + p.s, 0);
  let t0 = 0, frame = 0, phase = -1, hiddenAt = 0, lock = null;

  const keepAwake = async () => { try { lock = await navigator.wakeLock?.request('screen'); } catch { /* not allowed: fine */ } };

  function draw(now) {
    const t = Math.max(0, (now - t0) / 1000);
    let into = t % lap, i = 0;
    while (into >= phases[i].s) into -= phases[i++].s;
    const path = edges[i];
    const pt = path.getPointAtLength(path.getTotalLength() * (into / phases[i].s));
    dot.setAttribute('cx', pt.x); dot.setAttribute('cy', pt.y);
    if (i !== phase) {
      phase = i;
      edges.forEach((e, k) => e.classList.toggle('now', k === i));
      word.textContent = phases[i].w;
      live.dataset.kind = phases[i].k;
      live.style.color = `var(--${phases[i].k})`;
    }
    count.textContent = Math.ceil(phases[i].s - into);
    frame = requestAnimationFrame(draw);
  }

  start.addEventListener('click', () => {
    phase = -1; t0 = performance.now();
    stage.classList.add('running');
    start.hidden = true; live.hidden = false; stop.hidden = false; note.hidden = true;
    stop.focus({ preventScroll: true });
    keepAwake();
    frame = requestAnimationFrame(draw);
  });

  stop.addEventListener('click', () => {
    cancelAnimationFrame(frame);
    const rounds = Math.floor((performance.now() - t0) / 1000 / lap);
    stage.classList.remove('running');
    start.hidden = false; live.hidden = true; stop.hidden = true; note.hidden = false;
    note.textContent = rounds ? `You did ${rounds} ${rounds === 1 ? 'round' : 'rounds'}.` : firstNote;
    const home = edges[0].getPointAtLength(0);
    dot.setAttribute('cx', home.x); dot.setAttribute('cy', home.y);
    lock?.release(); lock = null;
    start.focus({ preventScroll: true });
  });

  document.addEventListener('visibilitychange', () => {
    if (!stage.classList.contains('running')) return;
    if (document.hidden) { hiddenAt = performance.now(); cancelAnimationFrame(frame); }
    else { t0 += performance.now() - hiddenAt; keepAwake(); frame = requestAnimationFrame(draw); }
  });
})();
