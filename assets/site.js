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
      const target = location.hash && document.getElementById(location.hash.slice(1));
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
    theme.dataset.tip = `Switch to ${next} theme`;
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

  const progress = document.getElementById('progress');
  function updateProgress() {
    const travel = root.scrollHeight - root.clientHeight;
    progress.style.transform = `scaleX(${travel > 0 ? Math.min(1, Math.max(0, scrollY / travel)) : 0})`;
  }
  window.addEventListener('scroll', updateProgress, { passive: true });
  window.addEventListener('resize', updateProgress);
  document.addEventListener('toggle', updateProgress, true);
  window.addEventListener('pageshow', updateProgress);
  updateProgress();

  for (const tip of document.querySelectorAll('[data-tip]')) {
    tip.addEventListener('pointerenter', () => tip.classList.remove('dismissed'));
    tip.addEventListener('focus', () => tip.classList.remove('dismissed'));
  }
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape') {
      document.querySelectorAll('[data-tip]:is(:hover, :focus)').forEach(tip => tip.classList.add('dismissed'));
    }
  });

  const copy = document.getElementById('copyEmail');
  if (navigator.clipboard?.writeText) {
    const toast = document.getElementById('toast');
    let timer;
    copy.hidden = false;
    copy.addEventListener('click', async () => {
      const email = copy.previousElementSibling.textContent.trim();
      try {
        await navigator.clipboard.writeText(email);
        toast.textContent = 'Email address copied';
      } catch {
        toast.textContent = `Copy unavailable. Email: ${email}`;
      }
      clearTimeout(timer);
      timer = setTimeout(() => { toast.textContent = ''; }, 3500);
    });
  }

  let updateMotion;
  const dialogs = 'HTMLDialogElement' in window && !!HTMLDialogElement.prototype.showModal;
  if (dialogs) {
    for (const dialog of document.querySelectorAll('dialog')) {
      dialog.querySelector('[data-close]').addEventListener('click', () => dialog.close());
      dialog.addEventListener('click', event => {
        if (event.target !== dialog) return;
        const rect = dialog.getBoundingClientRect();
        if (event.clientX < rect.left || event.clientX > rect.right ||
            event.clientY < rect.top || event.clientY > rect.bottom) dialog.close();
      });
      window.addEventListener('pagehide', () => dialog.close());
    }

    const search = document.getElementById('search');
    const find = document.getElementById('find');
    const query = document.getElementById('query');
    const matches = document.getElementById('matches');
    const results = search.querySelectorAll('[data-kind]');
    function filterSearch() {
      const terms = query.value.toLowerCase().trim().split(/\s+/);
      const scope = search.querySelector(':checked').value;
      let count = 0;
      for (const item of results) {
        const content = `${item.textContent} ${item.dataset.keywords}`.toLowerCase();
        item.hidden = (scope !== 'all' && item.dataset.kind !== scope) || !terms.every(term => content.includes(term));
        if (!item.hidden) count++;
      }
      matches.textContent = count ? `${count} result${count === 1 ? '' : 's'}` : 'No matches. Try a project name or another topic.';
    }
    find.hidden = false;
    find.addEventListener('click', () => {
      filterSearch();
      find.focus({ preventScroll: true });
      search.showModal();
      updateMotion?.();
      query.select();
    });
    search.addEventListener('input', filterSearch);
    query.addEventListener('keydown', event => {
      if (event.key === 'Enter' && !event.isComposing) search.querySelector('[data-kind]:not([hidden])')?.click();
    });
    search.addEventListener('click', event => {
      if (event.target.closest('a')) search.close();
    });
  }

  const previews = [...document.querySelectorAll('.preview')];
  for (const link of previews) {
    const image = link.querySelector('img');
    const ready = () => link.classList.remove('loading');
    image.addEventListener('load', ready, { once: true });
    image.addEventListener('error', ready, { once: true });
    if (!image.complete) link.classList.add('loading');
  }
  const viewer = document.getElementById('viewer');
  if (dialogs && viewer) {
    const slide = viewer.querySelector('.slide');
    const caption = document.getElementById('slide-caption');
    let index = 0;
    function showSlide(next) {
      index = (next + previews.length) % previews.length;
      const link = previews[index];
      const preview = link.querySelector('img');
      const image = new Image();
      image.alt = preview.alt;
      slide.classList.add('loading');
      image.onload = () => {
        if (image.parentNode === slide) slide.classList.remove('loading');
      };
      image.onerror = () => {
        if (image.parentNode !== slide) return;
        slide.classList.remove('loading');
        if (image.src === link.href) image.src = preview.currentSrc || preview.src;
        else slide.textContent = 'This image could not be loaded.';
      };
      slide.replaceChildren(image);
      image.src = link.href;
      document.getElementById('full-size').href = link.href;
      caption.textContent = `${index + 1} / ${previews.length} · ${link.dataset.title}`;
    }
    previews.forEach((link, i) => {
      link.setAttribute('aria-haspopup', 'dialog');
      link.addEventListener('click', event => {
        if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
        event.preventDefault();
        showSlide(i);
        viewer.showModal();
        updateMotion?.();
      });
    });
    document.getElementById('previous').addEventListener('click', () => showSlide(index - 1));
    document.getElementById('next').addEventListener('click', () => showSlide(index + 1));
    viewer.addEventListener('keydown', event => {
      if (event.key === 'ArrowRight') showSlide(index + 1);
      if (event.key === 'ArrowLeft') showSlide(index - 1);
    });
    viewer.addEventListener('close', () => {
      if (!viewer.open) slide.replaceChildren();
    });
  }

  const pointerEffects = matchMedia('(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)');
  for (const item of document.querySelectorAll('.btn, .preview, .project, .yearcard, .flow-board')) {
    item.addEventListener('pointermove', event => {
      if (!pointerEffects.matches || event.pointerType === 'touch') return;
      const rect = item.getBoundingClientRect();
      const x = (event.clientX - rect.left) / rect.width;
      const y = (event.clientY - rect.top) / rect.height;
      const style = item.style;
      style.setProperty('--x', `${x * 100}%`);
      style.setProperty('--y', `${y * 100}%`);
      if (item.classList.contains('preview')) {
        style.setProperty('--rx', `${(0.5 - y) * 4}deg`);
        style.setProperty('--ry', `${(x - 0.5) * 4}deg`);
      } else if (item.classList.contains('btn')) {
        style.setProperty('--mx', `${(x - 0.5) * 8}px`);
        style.setProperty('--my', `${(y - 0.5) * 6}px`);
      }
    });
    item.addEventListener('pointerleave', () => {
      for (const key of ['mx', 'my', 'rx', 'ry', 'x', 'y']) item.style.removeProperty(`--${key}`);
    });
  }

  const landscape = document.getElementById('landscape');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const retryDelivery = document.getElementById('retry-delivery');
  if (retryDelivery) {
    const examples = [...document.querySelectorAll('.services details')];
    const next = document.getElementById('next-flow');
    const upcoming = () => examples[(examples.findIndex(item => item.open) + 1) % examples.length];
    next.hidden = false;
    next.addEventListener('click', () => { upcoming().open = true; });
    document.querySelector('.services').addEventListener('toggle', () => {
      next.setAttribute('aria-label', `Next example: ${upcoming().querySelector('summary').textContent}`);
    }, true);
    const count = document.getElementById('delivery-count');
    const messageId = 42;
    const tasks = new Set([messageId]);
    let deliveries = 1;
    retryDelivery.parentElement.hidden = false;
    for (const event of ['animationend', 'animationcancel']) {
      count.addEventListener(event, () => count.classList.remove('changed'));
    }
    retryDelivery.addEventListener('click', () => {
      tasks.add(messageId);
      count.textContent = `${++deliveries} deliveries · ${tasks.size} task`;
      if (!reduced.matches) count.classList.add('changed');
      for (const animation of document.getElementById('flow-board').getAnimations({ subtree: true })) {
        if (animation.playState === 'running') animation.currentTime = 0;
      }
    });
  }
  if (landscape && 'IntersectionObserver' in window) {
    const motion = document.getElementById('motion');
    const tools = motion.parentElement;
    const controls = document.getElementById('controls');
    const view = document.getElementById('landscape-view');
    const slot = landscape.parentElement;
    const explore = document.getElementById('explore');
    const checklist = document.getElementById('checklist');
    const slider = document.getElementById('viewpoint');
    const unavailable = document.getElementById('unavailable');
    const slow = document.getElementById('slow');
    const stage = landscape.querySelector('.stage');
    const nextDemo = document.getElementById('next-demo');
    const messages = landscape.querySelectorAll('[data-intent]');
    const description = document.getElementById('demo-description');
    const workflow = document.getElementById('workflow');
    const flowMotion = document.getElementById('flow-motion');
    let session, render, playScene;
    let visible = false, flowVisible = false, suspended = false;
    let retry = 0, example = 0;

    function advance(announce = false) {
      messages[example].hidden = true;
      example = (example + 1) % messages.length;
      const message = messages[example];
      message.hidden = false;
      landscape.querySelector('.reading span').textContent = message.dataset.intent;
      landscape.querySelector('.created span').textContent = message.dataset.result;
      description.textContent = `${message.textContent} ${message.dataset.result}.`;
      document.getElementById('demo-announcement').textContent = announce ? description.textContent : '';
      return example;
    }
    nextDemo.hidden = false;
    nextDemo.addEventListener('click', () => {
      advance(true);
      updateMotion();
    });

    function wantsScene() {
      return unavailable.hidden && (playScene ?? !(reduced.matches || navigator.connection?.saveData));
    }

    function dispose() {
      session?.abort();
      session = render = undefined;
      checklist.hidden = slider.disabled = true;
    }

    async function load() {
      const controller = new AbortController();
      session = controller;
      const { signal } = controller;
      checklist.hidden = false;
      for (const item of checklist.children) item.classList.remove('ready');
      function fallback() {
        if (signal.aborted) return;
        dispose();
        unavailable.hidden = false;
        updateMotion();
      }
      function pauseSlowScene() {
        if (playScene) return;
        playScene = false;
        slow.hidden = false;
        updateMotion();
      }
      function failedImport() {
        if (signal.aborted) return;
        retry++;
        fallback();
      }
      const timeout = setTimeout(failedImport, 15000);
      signal.addEventListener('abort', () => clearTimeout(timeout));
      try {
        // A failed module fetch can stay cached for the lifetime of the page.
        const scene = await import(landscape.dataset.module + (retry ? `&retry=${retry}` : ''));
        if (signal.aborted) return;
        checklist.children[0].classList.add('ready');
        render = scene.start(stage, signal, fallback, pauseSlowScene, step => {
          checklist.children[step].classList.add('ready');
        }, advance);
        if (signal.aborted) return;
        clearTimeout(timeout);
        checklist.hidden = true;
        slider.disabled = false;
        updateMotion();
      } catch {
        failedImport();
      }
    }

    updateMotion = () => {
      const active = !suspended && !document.hidden;
      const scene = wantsScene();
      const pageActive = active && !document.querySelector('dialog[open]');
      const onScreen = (active && view.open) || (pageActive && visible);
      flowMotion.hidden = reduced.matches || !!navigator.connection?.saveData;
      workflow.classList.toggle('running', pageActive && flowVisible && !flowMotion.hidden);
      const action = !unavailable.hidden ? 'Retry' : scene ? 'Pause' : 'Play';
      motion.querySelector('span').textContent = action;
      motion.setAttribute('aria-label', `${action} animation`);
      motion.toggleAttribute('data-paused', !scene);
      if (render) render(onScreen, scene, view.open, example);
      else if (onScreen && scene) {
        if (!session) load();
      } else if (session) dispose();
    };

    flowMotion.addEventListener('click', () => {
      const action = flowMotion.toggleAttribute('data-paused') ? 'Play' : 'Pause';
      flowMotion.querySelector('span').textContent = action;
      flowMotion.setAttribute('aria-label', `${action} workflow animation`);
    });
    document.querySelector('.services').addEventListener('toggle', event => {
      if (event.target.open) {
        for (const animation of workflow.getAnimations({ subtree: true })) {
          animation.currentTime = flowMotion.hasAttribute('data-paused') ? 1850 : 0;
        }
      }
    }, true);
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (entry.target === slot) visible = entry.isIntersecting;
        else flowVisible = entry.isIntersecting;
      }
      updateMotion();
    }, { rootMargin: `-${document.querySelector('.site-header').offsetHeight}px 0px 0px` });
    observer.observe(workflow);
    if (location.hash) {
      // Land on the bookmark before deciding whether to load the 3D scene.
      root.style.scrollBehavior = 'auto';
      window.addEventListener('pageshow', () => requestAnimationFrame(() => {
        root.style.scrollBehavior = '';
        observer.observe(slot);
      }), { once: true });
    } else observer.observe(slot);
    tools.hidden = false;
    motion.addEventListener('click', () => {
      playScene = !wantsScene();
      unavailable.hidden = slow.hidden = true;
      updateMotion();
    });
    reduced.addEventListener('change', () => {
      if (reduced.matches && playScene) playScene = undefined;
      updateMotion();
    });
    if (dialogs) {
      explore.hidden = false;
      explore.addEventListener('click', () => {
        explore.focus({ preventScroll: true });
        controls.append(motion);
        view.append(landscape);
        view.showModal();
        updateMotion();
      });
      view.addEventListener('close', () => {
        if (view.open) return;
        slot.append(landscape);
        tools.prepend(motion);
      });
      for (const dialog of document.querySelectorAll('dialog')) dialog.addEventListener('close', updateMotion);
    }
    document.addEventListener('visibilitychange', updateMotion);
    window.addEventListener('pagehide', () => {
      suspended = true;
      dispose();
      updateMotion();
    });
    window.addEventListener('pageshow', () => {
      suspended = false;
      updateMotion();
    });
    updateMotion();
  }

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
