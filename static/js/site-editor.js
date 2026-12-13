// Page settings and static pages have their own drafts. They never enter the article publisher.
function splitPage(text) {
  const header = text.match(/^\uFEFF?\+\+\+\r?\n[\s\S]*?\r?\n\+\+\+(?:\r?\n)+/);
  if (!header) throw new Error('页面头部格式已改变，请手动检查原文件。');
  return { header: header[0], body: text.slice(header[0].length).replaceAll('\r\n', '\n') };
}

function formatPage(header, body) {
  return header + (header.includes('\r\n') ? body.replaceAll('\n', '\r\n') : body);
}

function canonicalSettings(value) {
  // This file is flat except for the ordered navigation list.
  return (
    JSON.stringify(
      Object.fromEntries(
        Object.keys(value)
          .sort()
          .map((k) => [k, value[k]])
      ),
      null,
      2
    ) + '\n'
  );
}

async function writeSiteFile(handle, name, original, updated) {
  if (handle.name !== name) throw new Error('请选择 ' + name + ' 原文件。');
  const text = await (await handle.getFile()).text();
  const current = name === 'sitecopy.json' ? canonicalSettings(JSON.parse(text)) : text;
  if (current !== original) throw new Error('原文件有新修改，未覆盖。请导出草稿后刷新核对。');
  const stream = await handle.createWritable();
  await stream.write(updated);
  await stream.close();
}

if (typeof module !== 'undefined')
  module.exports = { splitPage, formatPage, canonicalSettings, writeSiteFile };

function initSiteEditor({ persist, download, converter }) {
  const $ = (id) => document.getElementById(id);
  const dialog = $('site-dialog'),
    frame = dialog.querySelector('iframe'),
    status = $('site-state');
  const edition = $('home-edition');
  const previews = new Map();
  const paths = JSON.parse(dialog.dataset.paths);
  const settings = JSON.parse(dialog.dataset.settings);
  const copy = { name: 'data/sitecopy.json', original: canonicalSettings(settings) };
  const pages = new Map();
  const navNames = {
    home: '首页',
    archive: '文章归档',
    tags: '标签',
    publications: '论文',
    resources: '资源',
    about: '关于',
    resume: '简历',
    guestbook: '留言板',
  };
  const fields = dialog.querySelector('.site-fields');
  const tabs = Array.from(dialog.querySelectorAll('[data-panel]'));
  const rows = $('nav-items');
  let current,
    draft,
    busy = false,
    sequence = 0,
    resetPending = false;

  function restore(file) {
    file.value = file.original;
    file.key = 'journal.site.draft:' + file.name;
    try {
      file.stored = localStorage.getItem(file.key);
      if (file.stored) {
        const item = JSON.parse(file.stored);
        if (item.original === file.original) file.value = item.value;
        else if (item.value === file.original) localStorage.removeItem(file.key);
        else {
          // Keep an old draft recoverable without treating the updated file as its base.
          file.conflict = true;
          file.value = item.value;
        }
      }
      file.stored = localStorage.getItem(file.key);
    } catch {
      file.memoryOnly = true;
    }
    return file;
  }

  function describe() {
    $('site-filename').textContent = current?.name || '正在读取页面…';
    $('site-write').disabled = !current || busy || !!current.conflict || current.value === current.original;
    $('site-download').disabled = !current || busy;
    $('site-reset').disabled = !current || busy || current.value === current.original;
    $('site-reset').textContent = resetPending ? '确认恢复' : '恢复原文';
    status.textContent = !current
      ? ''
      : current.conflict
        ? '文件或另一标签页有更新，请先导出这份草稿。'
        : current.value === current.original
          ? '与原文一致'
          : current.memoryOnly
            ? '草稿仅在此页，请导出备份。'
            : '草稿保存在此浏览器，尚未写入文件';
  }

  function storeDraft(file) {
    if (!file.memoryOnly && !file.conflict) {
      try {
        if (localStorage.getItem(file.key) !== file.stored) file.conflict = true;
        else {
          if (file.value === file.original) localStorage.removeItem(file.key);
          else localStorage.setItem(file.key, JSON.stringify({ original: file.original, value: file.value }));
          file.stored = localStorage.getItem(file.key);
        }
      } catch {
        file.memoryOnly = true;
      }
    }
    resetPending = false;
    describe();
  }

  function navOrder() {
    return Array.from(rows.querySelectorAll('input:checked'), (box) => box.value);
  }
  function renderControls() {
    draft = { ...settings, ...JSON.parse(copy.value) };
    if (edition) edition.value = draft.edition || 'classic';
    rows.replaceChildren();
    for (const id of new Set([...draft.navigation, ...Object.keys(navNames)])) {
      if (!Object.hasOwn(paths, id)) continue;
      const row = $('nav-row').content.firstElementChild.cloneNode(true);
      const [box, label] = row.querySelectorAll('input');
      box.checked = draft.navigation.includes(id);
      box.value = id;
      box.setAttribute('aria-label', '显示' + navNames[id]);
      label.dataset.key = id;
      row.querySelector('span').textContent = navNames[id];
      for (const button of row.querySelectorAll('button')) {
        button.setAttribute('aria-label', (button.dataset.step === '1' ? '下移' : '上移') + navNames[id]);
        button.onclick = () => {
          const down = button.dataset.step === '1';
          const sibling = down ? row.nextElementSibling : row.previousElementSibling;
          if (!sibling) return;
          if (down) sibling.after(row);
          else sibling.before(row);
          button.focus();
          changed();
        };
      }
      rows.append(row);
    }
    for (const input of fields.querySelectorAll('[data-key]')) input.value = draft[input.dataset.key];
  }

  function changed() {
    if (!current || busy) return;
    if (current === copy) {
      for (const input of fields.querySelectorAll('[data-key]')) draft[input.dataset.key] = input.value;
      draft.navigation = navOrder();
      if (edition) {
        if (edition.value === 'classic' && !settings.edition) delete draft.edition;
        else draft.edition = edition.value;
      }
      current.value = canonicalSettings(draft);
    } else current.value = formatPage(current.header, $('page-body').value);
    storeDraft(current);
    renderPreview();
  }
  fields.addEventListener('input', (e) => {
    if (e.target !== $('site-page')) changed();
  });

  function renderPreview() {
    const doc = frame.contentDocument;
    const nav = doc?.querySelector('.primary-nav');
    if (!nav || !current) return;
    if (
      edition &&
      frame.dataset.url === '/' &&
      previews.has(edition.value) &&
      doc.body.dataset.preview !== edition.value
    ) {
      doc.querySelector('main').replaceChildren(previews.get(edition.value).cloneNode(true));
      doc.body.dataset.preview = edition.value;
    }
    const timeline = (draft.edition || 'classic') === 'timeline';
    if ($('banner-field')) {
      $('banner-field').hidden = !timeline;
      const feed = doc.querySelector('.timeline');
      const banner = feed?.querySelector('.home-banner');
      if (feed && (banner?.dataset.banner || 'none') !== draft.banner) {
        banner?.remove();
        const template = $('banner-' + draft.banner);
        if (template) feed.prepend(doc.importNode(template.content, true));
      }
    }
    doc.documentElement.dataset.design = draft.edition || 'classic';
    if (timeline && typeof paintTwigs === 'function') {
      const canvas = doc.querySelector('.twigs');
      if (canvas && !canvas.dataset.drawn) {
        paintTwigs(canvas);
        canvas.dataset.drawn = 'true';
      }
    }
    $('timeline-fields').hidden = !timeline && !$('timeline-fields').querySelector('input:invalid');
    let theme = timeline ? 'dark' : 'light';
    try {
      theme = localStorage.getItem(timeline ? 'journal.timeline.theme' : 'journal.theme') || theme;
    } catch {}
    doc.documentElement.dataset.theme = theme;
    doc.querySelector('.wordmark')?.setAttribute('aria-label', draft.brand + ' home');
    nav.replaceChildren();
    for (const id of draft.navigation) {
      if (!Object.hasOwn(paths, id)) continue;
      const link = doc.createElement('a');
      link.href = paths[id];
      link.dataset.copy = id;
      if (
        paths[id] === frame.dataset.url ||
        (id === 'resume' && frame.dataset.url === '/about/' && !draft.navigation.includes('about'))
      )
        link.setAttribute('aria-current', 'page');
      nav.append(link);
    }
    const shortcut = doc.querySelector('.archive-link');
    if (shortcut) shortcut.hidden = draft.navigation.includes('archive');
    for (const link of doc.querySelectorAll(
      '.site-footer nav > a[data-copy], .contact a[data-copy]:not([data-print])'
    )) {
      link.hidden = draft.navigation.includes(link.dataset.copy);
    }
    const resources = doc.querySelector('.course-resources');
    if (resources) resources.hidden = draft.navigation.includes('resources');
    for (const node of doc.querySelectorAll('[data-copy]')) {
      const key = node.dataset.copy;
      node.textContent = draft[key];
    }
    for (const icon of doc.querySelectorAll('[data-icon-label]')) {
      const label = draft[icon.dataset.iconLabel];
      icon.setAttribute('aria-label', label);
      icon.title = label;
    }
    if (current !== copy && frame.dataset.url === '/' + $('site-page').value + '/') {
      const article = doc.querySelector('.about-copy, #post-content');
      if (article)
        article.innerHTML = DOMPurify.sanitize(converter.makeHtml($('page-body').value), {
          FORBID_TAGS: [
            'style',
            'form',
            'iframe',
            'object',
            'embed',
            'script',
            'img',
            'video',
            'audio',
            'link',
            'base',
          ],
          FORBID_ATTR: ['style'],
          SANITIZE_NAMED_PROPS: true,
        });
    }
  }
  if (typeof ResizeObserver !== 'undefined' && typeof paintTwigs === 'function') {
    new ResizeObserver(() => paintTwigs(frame.contentDocument?.querySelector('.twigs'))).observe(frame);
  }
  frame.onload = () => {
    const doc = frame.contentDocument;
    doc.addEventListener('click', (event) => {
      event.preventDefault();
      if (current !== copy) return;
      const target = event.target.closest('[data-copy], [data-banner], [data-icon-label]');
      const key = target?.hasAttribute('data-banner')
        ? 'banner'
        : target?.dataset.copy || target?.dataset.iconLabel;
      if (!key) return;
      const field = Array.from(fields.querySelectorAll('[data-key]')).find((el) => el.dataset.key === key);
      if (field) {
        setPanel(field.closest('[id^=panel-]').id.slice(6), frame.dataset.url);
        field.focus();
        field.select?.();
      }
    });
    renderPreview();
  };
  async function loadPreview(url, id) {
    if (frame.dataset.url === url) return renderPreview();
    const response = await fetch(url, { cache: 'no-store' });
    if (!response.ok) throw new Error('预览加载失败，请刷新后重试。');
    const html = await response.text();
    if (id !== sequence) return;
    const doc = new DOMParser().parseFromString(html, 'text/html');
    if (url === '/' && edition) {
      previews.clear();
      for (const layout of doc.querySelectorAll('template[data-edition]')) {
        layout.content.querySelectorAll('noscript').forEach((node) => node.remove());
        previews.set(layout.dataset.edition, layout.content);
      }
    }
    doc
      .querySelectorAll('script,noscript,template,iframe,form,link[rel=preload]')
      .forEach((el) => el.remove());
    for (const control of doc.querySelectorAll('#theme-toggle, #print-resume')) control.hidden = false;
    frame.dataset.url = url;
    frame.srcdoc = '<!doctype html>' + doc.documentElement.outerHTML;
  }
  async function setPanel(panel, previewUrl) {
    const id = ++sequence;
    if (busy) return;
    resetPending = false;
    for (const tab of tabs) {
      tab.setAttribute('aria-pressed', String(tab.dataset.panel === panel));
      $('panel-' + tab.dataset.panel).hidden = tab.dataset.panel !== panel;
    }
    fields.scrollTop = 0;
    const editingPage = panel === 'pages';
    $('site-preview-note').textContent = editingPage ? 'Markdown 预览' : '点预览中的文字可定位到输入框';
    let url = previewUrl || (panel === 'profile' ? '/resume/' : '/');
    try {
      if (editingPage) {
        const option = $('site-page').selectedOptions[0];
        url = '/' + option.value + '/';
        current = null;
        describe();
        $('page-body').disabled = true;
        $('page-body').value = '';
        if (!pages.has(url)) {
          const result = await fetch(option.dataset.src);
          if (!result.ok) throw new Error('无法读取原文件，请刷新后重试。');
          const original = await result.text();
          if (sequence !== id) return;
          pages.set(
            url,
            restore({ name: 'content/' + option.value + '.md', original, header: splitPage(original).header })
          );
        }
        current = pages.get(url);
        $('page-body').value = splitPage(current.value).body;
        $('page-body').disabled = false;
      } else current = copy;
      describe();
      await loadPreview(url, id);
    } catch (err) {
      if (sequence === id) status.textContent = err.message;
    }
  }

  for (const tab of tabs) tab.onclick = () => setPanel(tab.dataset.panel);
  if ($('site-page')) $('site-page').onchange = () => setPanel('pages');
  if ($('edit-cv-body'))
    $('edit-cv-body').onclick = () => {
      $('site-page').value = 'resume';
      setPanel('pages');
    };
  $('site-open').onclick = () => {
    if (!persist()) return;
    if (!draft) {
      restore(copy);
      renderControls();
    }
    dialog.showModal();
    setPanel(location.hash === '#resume' ? 'profile' : 'copy');
  };
  $('site-close').onclick = () => dialog.close();
  dialog.addEventListener('cancel', (e) => {
    if (busy) e.preventDefault();
  });
  dialog.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
      e.preventDefault();
      if (current) storeDraft(current);
    }
  });
  $('site-reset').onclick = () => {
    if (!resetPending) {
      resetPending = true;
      describe();
      return;
    }
    if (current.conflict && localStorage.getItem(current.key) === current.stored) {
      current.conflict = false;
    }
    current.value = current.original;
    if (current === copy) renderControls();
    else $('page-body').value = splitPage(current.original).body;
    storeDraft(current);
    renderPreview();
  };
  function validate() {
    if (current !== copy) return true;
    const bad = Array.from(fields.querySelectorAll('[data-key][required]')).find((el) => !el.value.trim());
    if (bad || !draft.navigation.length) {
      setPanel(bad ? bad.closest('[id^=panel-]').id.slice(6) : 'nav');
      (bad || rows.querySelector('input')).focus();
      status.textContent = bad ? '请填写名称。' : '请至少保留一个选项卡。';
      return false;
    }
    return true;
  }
  $('site-download').onclick = () => {
    if (validate())
      download(
        current.name.split('/').pop(),
        current.value,
        current === copy ? 'application/json' : 'text/markdown'
      );
  };
  $('site-write').hidden = !window.showOpenFilePicker;
  $('site-write').onclick = async () => {
    if (!validate()) return;
    const file = current;
    const name = file.name.split('/').pop();
    busy = true;
    $('site-close').disabled = true;
    dialog.querySelector('.site-workspace').inert = true;
    describe();
    status.textContent = '请选择仓库中的 ' + file.name;
    try {
      const [handle] = await window.showOpenFilePicker({ id: 'journal-site', multiple: false });
      await writeSiteFile(handle, name, file.original, file.value);
      file.original = file.value;
      storeDraft(file);
      status.textContent = '已写入本机文件，刷新站点即可查看。';
    } catch (err) {
      status.textContent = err.name === 'AbortError' ? '已取消，草稿仍保留。' : err.message;
    } finally {
      busy = false;
      $('site-close').disabled = false;
      dialog.querySelector('.site-workspace').inert = false;
      const message = status.textContent;
      describe();
      status.textContent = message;
    }
  };
  function openFromHash() {
    if (!['#site', '#resume'].includes(location.hash)) return;
    if (!dialog.open) $('site-open').click();
    else setPanel(location.hash === '#resume' ? 'profile' : 'copy');
  }
  dialog.addEventListener('close', () => {
    if (['#site', '#resume'].includes(location.hash))
      history.replaceState(null, '', location.pathname + location.search);
  });
  window.addEventListener('hashchange', openFromHash);
  openFromHash();
}
