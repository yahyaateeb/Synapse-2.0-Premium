(() => {
  // "/" jumps to search (or focuses the page's own search box); skip while typing.
  document.addEventListener('keydown', (e) => {
    if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey) return;
    const t = e.target;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return;
    e.preventDefault();
    const box = document.querySelector('input[name="q"]');
    if (box) { box.focus(); box.select(); } else { window.location.href = '/search'; }
  });

  // Back-to-top button.
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.setAttribute('aria-label', 'Back to top');
  btn.innerHTML = '&uarr;';
  btn.style.cssText = 'position:fixed;right:18px;bottom:18px;width:42px;height:42px;border-radius:50%;border:0;' +
    'background:#b3315b;color:#fff;font-size:20px;line-height:1;box-shadow:0 6px 18px rgba(0,0,0,.25);' +
    'display:none;z-index:1030;cursor:pointer';
  btn.addEventListener('click', () => window.scrollTo({ top: 0, behavior: 'smooth' }));
  document.body.appendChild(btn);
  window.addEventListener('scroll', () => { btn.style.display = window.scrollY > 500 ? 'block' : 'none'; }, { passive: true });
})();
