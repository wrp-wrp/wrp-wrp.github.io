(() => {
  const theme = document.getElementById('theme-toggle');
  const root = document.documentElement;
  function commentTheme() {
    return root.dataset.theme === 'dark' ? 'dark_dimmed' : 'light';
  }
  function renderTheme() {
    const label = root.dataset.theme === 'dark' ? 'Light mode' : 'Dark mode';
    theme.title = label;
    theme.setAttribute('aria-label', label);
    theme.hidden = false;
    document
      .querySelector('iframe.giscus-frame')
      ?.contentWindow?.postMessage(
        { giscus: { setConfig: { theme: commentTheme() } } },
        'https://giscus.app'
      );
  }
  renderTheme();
  theme.onclick = () => {
    root.dataset.theme = root.dataset.theme === 'dark' ? 'light' : 'dark';
    try {
      localStorage.setItem(root.dataset.themeKey || 'journal.theme', root.dataset.theme);
    } catch {}
    renderTheme();
  };
  // Restore a shared preference even when returning via the back-forward cache.
  function syncTheme() {
    try {
      const saved = localStorage.getItem(root.dataset.themeKey || 'journal.theme');
      if (saved === 'dark' || saved === 'light') root.dataset.theme = saved;
    } catch {}
    renderTheme();
  }
  window.addEventListener('pageshow', syncTheme);
  window.addEventListener('storage', (event) => {
    if (event.key === (root.dataset.themeKey || 'journal.theme')) syncTheme();
  });
  // Site visitors never see author controls. Only the tab started in Studio opts in.
  window.addEventListener('pageshow', () => {
    document.querySelector('.editing-tools')?.remove();
    if (document.body.classList.contains('studio-page')) return;
    try {
      if (sessionStorage.getItem('rprp.pick') !== '1') return;
    } catch {
      return;
    }
    const tools = document.createElement('nav');
    tools.className = 'editing-tools';
    tools.setAttribute('aria-label', 'Editing');
    const slug = document.querySelector('article[data-post-slug]')?.dataset.postSlug;
    const studio = document.createElement('a');
    studio.href = '/studio/';
    studio.textContent = 'Back to Studio';
    if (slug) {
      const edit = document.createElement('a');
      edit.href = '/studio/?edit=' + encodeURIComponent(slug);
      edit.textContent = 'Edit post';
      tools.append(edit);
    } else {
      const hint = document.createElement('span');
      hint.textContent = 'Pick a post to edit';
      tools.append(hint);
    }
    const exit = document.createElement('button');
    exit.type = 'button';
    exit.textContent = 'Exit';
    exit.onclick = () => {
      sessionStorage.removeItem('rprp.pick');
      sessionStorage.removeItem('rprp.return');
      tools.remove();
    };
    tools.append(studio, exit);
    document.querySelector('.site-header').append(tools);
  });
  // Preserve bookmarks from the combined homepage.
  function showSection() {
    const publications = location.hash === '#publications';
    if (location.pathname === '/' && publications) {
      location.replace('/resume/#publications');
      return;
    }
    const link = document.querySelector('.contact [data-copy="publications"]');
    if (link && document.getElementById('publications')) {
      if (publications) link.setAttribute('aria-current', 'location');
      else link.removeAttribute('aria-current');
    }
  }
  showSection();
  window.addEventListener('hashchange', showSection);
  const print = document.getElementById('print-resume');
  if (print) {
    print.hidden = false;
    print.onclick = () => window.print();
  }
  // Opening the guestbook is already a request to read the thread.
  // Regular posts still load the third-party embed only on expansion.
  const comments = document.querySelector('.comments-box, .guestbook-thread');
  function loadDiscussion() {
    const template = comments.querySelector('template');
    if (!template) return;
    const embed = document.importNode(template.content, true);
    const script = embed.querySelector('script[data-theme]');
    if (script) script.dataset.theme = commentTheme();
    template.replaceWith(embed);
  }
  if (comments?.matches('.guestbook-thread')) loadDiscussion();
  else
    comments?.addEventListener('toggle', () => {
      if (comments.open) loadDiscussion();
    });
  const filters = document.querySelector('.post-filters');
  if (filters) {
    const search = document.querySelector('#post-search');
    const tag = document.querySelector('#post-tag');
    const rows = Array.from(document.querySelectorAll('#post-list .post-row'), (row) => {
      const tags = JSON.parse(row.dataset.tags);
      const title = row.querySelector('.writing-title, .post-title').textContent;
      return { row, tags, text: [title, ...tags].join(' ').toLocaleLowerCase() };
    });
    const empty = document.querySelector('#search-empty');

    const result = document.getElementById('result-count');
    let state = 'idle';
    async function loadIndex() {
      if (state !== 'idle') return;
      state = 'loading';
      try {
        const response = await fetch(filters.dataset.index, { signal: AbortSignal.timeout(8000) });
        if (!response.ok) throw new Error();
        const index = await response.json();
        for (const item of rows) {
          item.text += ' ' + (index[item.row.dataset.url] || '').toLocaleLowerCase();
        }
        state = 'ready';
      } catch {
        state = 'failed';
      }
      filterPosts();
    }
    function filterPosts() {
      const query = search.value.trim().toLocaleLowerCase();
      if (query) loadIndex();
      let matches = 0;
      for (const entry of rows) {
        const matchesTag =
          !tag?.value ||
          entry.tags.some((value) => value.toLocaleLowerCase() === tag.value.toLocaleLowerCase());
        entry.row.hidden = !matchesTag || !entry.text.includes(query);
        if (!entry.row.hidden) matches += 1;
      }
      for (const group of document.querySelectorAll('.archive-group')) {
        group.hidden = !group.querySelector('.post-row:not([hidden])');
      }
      const loading = query && state === 'loading';
      const partialResults = query && state === 'failed';
      empty.hidden = matches > 0 || Boolean(loading || partialResults);
      result.hidden = !empty.hidden || (!query && !tag?.value);
      result.textContent = loading
        ? 'Searching…'
        : matches +
          (matches === 1 ? ' post' : ' posts') +
          (partialResults ? ' · Full text unavailable. Searching titles and tags only.' : '');
    }

    filters.hidden = false;
    search.addEventListener('focus', loadIndex);
    if (location.hash === '#post-search') search.focus({ preventScroll: true });
    window.addEventListener('pageshow', filterPosts);
    search.addEventListener('input', filterPosts);
    tag?.addEventListener('change', filterPosts);
    document.addEventListener('keydown', (event) => {
      if (
        event.key === '/' &&
        !event.ctrlKey &&
        !event.metaKey &&
        !document.activeElement.closest('input, textarea, select, [contenteditable]')
      ) {
        event.preventDefault();
        search.focus();
      }
    });
  }

  document.querySelectorAll('.prose pre > code').forEach((code) => {
    if (code.parentElement.classList.contains('mermaid')) return;
    const pre = code.parentElement;
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'copy-code';
    button.textContent = 'Copy';
    button.setAttribute('aria-label', 'Copy code');
    let resetTimer;
    button.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(code.textContent);
        button.textContent = 'Copied';
      } catch {
        button.textContent = 'Select to copy';
      }
      clearTimeout(resetTimer);
      resetTimer = setTimeout(() => {
        button.textContent = 'Copy';
      }, 1800);
    });
    pre.append(button);
  });
})();
