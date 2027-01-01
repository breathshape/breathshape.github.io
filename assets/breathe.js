// The home page: a phone's own store first, and on a computer both the same.
(() => {
  const ua = navigator.userAgent;
  const android = /Android/.test(ua);
  const apple = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  if (android) document.querySelectorAll('.stores').forEach((s) => {
    const [a, b] = s.children;
    s.prepend(b); b.classList.remove('quiet'); a.classList.add('quiet');
  });
  if (!android && !apple) document.querySelectorAll('.stores .quiet').forEach((b) => b.classList.remove('quiet'));
})();
