(() => {
  const timeline = document.querySelector('.timeline');
  if (!timeline) return;
  const menu = timeline.querySelector('.feed-filter');
  const trigger = menu.querySelector('summary');
  const selection = trigger.querySelector('.filter-selection');
  const choices = [...menu.querySelectorAll('[data-category]')];
  const english = menu.querySelector('#english-only');
  const entries = [...timeline.querySelectorAll('.home-entry')];
  const empty = timeline.querySelector('.timeline-empty');
  const reset = empty.querySelector('button');
  const status = timeline.querySelector('#timeline-status');
  let category = 'all';

  function close(focus = false) {
    menu.open = false;
    if (focus) trigger.focus({ preventScroll: true });
  }

  function filter(syncURL) {
    const filtered = category !== 'all' || english.checked;
    timeline.toggleAttribute('data-filtered', filtered);
    timeline.toggleAttribute('data-course', category === 'course' && !english.checked);
    timeline.toggleAttribute('data-topic-selected', category !== 'all');
    let total = 0;
    const labels = [];
    for (const button of choices) {
      const active = button.dataset.category === category;
      button.setAttribute('aria-pressed', String(active));
      if (active && category !== 'all') labels.push(button.textContent);
    }
    if (english.checked) labels.push(english.labels[0].textContent.trim());
    selection.textContent = labels.join(' · ');
    for (const entry of entries) {
      entry.hidden = filtered
        ? (category !== 'all' && entry.dataset.topic !== category) ||
          (english.checked && entry.dataset.language !== 'en')
        : entry.hasAttribute('data-older');
      if (!entry.hidden) total++;
    }
    empty.hidden = total > 0;
    reset.hidden = total > 0 || !entries.length;
    if (!total) {
      empty.querySelector('span').textContent = english.checked
        ? 'No English posts here yet.'
        : 'No posts yet.';
      reset.textContent = english.checked ? 'Show all languages' : 'Show all posts';
    }
    status.textContent = total
      ? total + (total === 1 ? ' post' : ' posts')
      : empty.querySelector('span').textContent;
    if (!syncURL) return;
    const url = new URL(location.href);
    if (category !== 'all') url.searchParams.set('category', category);
    else url.searchParams.delete('category');
    if (english.checked) url.searchParams.set('lang', 'en');
    else url.searchParams.delete('lang');
    if (url.href !== location.href) history.pushState(history.state, '', url);
  }

  function fromURL() {
    const params = new URLSearchParams(location.search);
    const selected = params.get('category');
    category = choices.some((button) => button.dataset.category === selected) ? selected : 'all';
    english.checked = params.get('lang') === 'en';
    close();
    filter(false);
  }
  function apply() {
    filter(true);
    close(true);
    trigger.scrollIntoView({ block: 'nearest' });
  }
  for (const button of choices) {
    button.addEventListener('click', () => {
      category = button.dataset.category;
      apply();
    });
  }
  for (const link of timeline.querySelectorAll('.entry-topic')) {
    link.addEventListener('click', (event) => {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
      event.preventDefault();
      category = link.closest('[data-topic]').dataset.topic;
      apply();
    });
  }
  english.addEventListener('change', apply);
  reset.addEventListener('click', () => {
    if (english.checked) english.checked = false;
    else category = 'all';
    apply();
  });
  document.addEventListener('click', (event) => {
    if (menu.open && !menu.contains(event.target)) close();
  });
  menu.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && menu.open) close(true);
  });
  menu.addEventListener('focusout', (event) => {
    if (event.relatedTarget && !menu.contains(event.relatedTarget)) close();
  });
  window.addEventListener('pageshow', fromURL);
  window.addEventListener('popstate', fromURL);
  fromURL();
})();
