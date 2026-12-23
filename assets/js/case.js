(() => {
  // Reading progress
  const bar = document.querySelector('.progress');
  const draw = () => { bar.style.transform = `scaleX(${scrollY / Math.max(1, document.documentElement.scrollHeight - innerHeight)})`; };
  addEventListener('scroll', draw, { passive: true }); addEventListener('resize', draw); draw();

  // Full-size image viewer
  const zoom = document.querySelector('.zoom'), img = zoom.querySelector('img');
  document.querySelectorAll('[data-zoom]').forEach(b => b.addEventListener('click', () => {
    img.src = b.dataset.zoom; img.alt = b.querySelector('img').alt; zoom.showModal();
    document.documentElement.classList.remove('cur'); // the native cursor is needed above a dialog
  }));
  zoom.addEventListener('click', e => { if (e.target !== img) zoom.close(); });
  zoom.addEventListener('close', () => {
    if (matchMedia('(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)').matches) document.documentElement.classList.add('cur');
  });
})();
