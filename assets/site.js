(() => {
  const more = document.getElementById('moreBtn');
  const panel = document.getElementById('mega');
  const theme = document.getElementById('themeToggle');
  const root = document.documentElement;

  function setOpen(open) {
    panel.hidden = !open;
    more.setAttribute('aria-expanded', String(open));
    if (open) panel.scrollTop = 0;
  }

  more.addEventListener('click', () => setOpen(panel.hidden));
  panel.addEventListener('click', event => {
    if (event.target.closest('a')) setOpen(false);
  });
  function closeOutside(event) {
    if (!panel.hidden && !event.target.closest('.more')) setOpen(false);
  }
  document.addEventListener('click', closeOutside);
  document.addEventListener('focusin', closeOutside);
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !panel.hidden) {
      setOpen(false);
      more.focus();
    }
  });
  window.addEventListener('pageshow', () => setOpen(false));
  document.getElementById('moreFallback').hidden = true;
  more.hidden = false;

  const projects = document.getElementById('projects');
  if (projects) {
    function indicateSection() {
      const target = document.getElementById(location.hash.slice(1));
      const onProject = target && projects.contains(target);
      for (const link of document.querySelectorAll('.link-home, .link-projects')) {
        link.removeAttribute('aria-current');
        if (link.classList.contains(onProject ? 'link-projects' : 'link-home')) {
          link.setAttribute('aria-current', onProject ? 'location' : 'page');
        }
      }
    }
    window.addEventListener('hashchange', indicateSection);
    indicateSection();
  }

  function labelTheme() {
    const next = root.dataset.theme === 'dark' ? 'light' : 'dark';
    theme.setAttribute('aria-label', `Switch to ${next} theme`);
  }
  theme.addEventListener('click', () => {
    root.dataset.theme = root.dataset.theme === 'dark' ? 'light' : 'dark';
    labelTheme();
    try {
      localStorage.setItem('theme', root.dataset.theme);
    } catch { /* The current page still works without storage. */ }
  });
  labelTheme();
  theme.hidden = false;

  const category = document.getElementById('sample-category');
  if (category) {
    const items = document.querySelectorAll('#sample-list li');
    const result = document.getElementById('sample-count');
    function filterExamples() {
      let visible = 0;
      for (const item of items) {
        item.hidden = category.value !== 'all' && item.dataset.category !== category.value;
        if (!item.hidden) visible++;
      }
      result.textContent = `${visible} of ${items.length} sample items`;
    }
    category.addEventListener('change', filterExamples);
    document.getElementById('sample-controls').hidden = false;
    filterExamples();
  }
})();
