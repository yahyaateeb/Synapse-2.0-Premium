(() => {
  const root = document.documentElement;
  const buttons = document.querySelectorAll('[data-theme-toggle]');
  const metaTheme = document.querySelector('meta[name="theme-color"]');

  const applyTheme = (theme, persist = true) => {
    const next = theme === 'dark' ? 'dark' : 'light';
    root.setAttribute('data-theme', next);
    if (metaTheme) metaTheme.setAttribute('content', next === 'dark' ? '#100D10' : '#FAF7F8');
    if (persist) {
      try { localStorage.setItem('synapse-theme', next); } catch (error) { /* storage may be disabled */ }
    }
    buttons.forEach((button) => {
      const label = next === 'dark' ? 'Switch to light mode' : 'Switch to dark mode';
      button.setAttribute('aria-label', label);
      button.setAttribute('title', label);
      button.setAttribute('aria-pressed', String(next === 'dark'));
    });
  };

  applyTheme(root.getAttribute('data-theme') || 'light', false);
  buttons.forEach((button) => {
    button.addEventListener('click', () => {
      applyTheme(root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark');
    });
  });
})();
