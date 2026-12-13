(() => {
  'use strict';
  const C = StudioCore,
    $ = (id) => document.getElementById(id),
    PREFIX = 'rprp-studio-v1:';
  const layout = document.querySelector('.studio-layout');
  const mode = () => document.querySelector('.editor-body').dataset.mode;
  function fold(value) {
    layout.classList.toggle('folded', value);
    $('library-toggle').setAttribute('aria-expanded', String(!value));
  }
  const mobile = window.matchMedia('(max-width:890px)');
  fold(mobile.matches);
  mobile.addEventListener('change', (event) => fold(event.matches));
  $('library-toggle').onclick = () => fold(!layout.classList.contains('folded'));
  const converter = new showdown.Converter({
    tables: true,
    tasklists: true,
    strikethrough: true,
    simplifiedAutoLink: true,
    literalMidWordUnderscores: true,
  });
  let docs = [],
    active = null,
    saveTimer,
    previewTimer,
    toastTimer,
    token = '',
    branch = 'master',
    unsaved = false,
    revision = null,
    connectionAction = null;
  function toast(message) {
    $('studio-toast').textContent = message;
    $('studio-toast').hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => ($('studio-toast').hidden = true), 4500);
  }
  function failure(e) {
    return e.name === 'TimeoutError'
      ? '请求超时，草稿仍在本地，请稍后重试。'
      : e.message === 'Failed to fetch'
        ? '网络连接失败，草稿仍在本地。'
        : e.message;
  }
  function readAll() {
    const list = [];
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key.startsWith(PREFIX)) continue;
      try {
        const d = JSON.parse(localStorage.getItem(key));
        if (
          typeof d.id === 'string' &&
          typeof d.title === 'string' &&
          typeof d.body === 'string' &&
          Array.isArray(d.tags)
        )
          list.push(d);
      } catch {
        toast('有一份本地草稿无法读取，原始数据已保留。');
      }
    }
    return list.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }
  function list() {
    $('draft-count').textContent = docs.length;
    $('draft-list').replaceChildren();
    for (const d of docs) {
      const b = document.createElement('button');
      b.className = 'draft-item' + (d.id === active?.id ? ' selected' : '');
      b.setAttribute('aria-current', d.id === active?.id ? 'true' : 'false');
      const title = document.createElement('strong');
      title.textContent = d.title || '未命名文章';
      const meta = document.createElement('small');
      meta.textContent =
        (d.date || C.today()).slice(0, 10) +
        ' · ' +
        (d.modified
          ? '本地草稿'
          : d.gitSha
            ? 'GitHub · ' + d.gitBranch
            : d.diskHash
              ? '本机文件'
              : '本地草稿');
      b.append(title, meta);
      b.onclick = () => {
        if (persist()) {
          select(d.id);
        }
      };
      $('draft-list').append(b);
    }
  }
  function persist() {
    clearTimeout(saveTimer);
    if (!active || !unsaved) return true;
    try {
      const raw = localStorage.getItem(PREFIX + active.id);
      if (raw !== revision) {
        const copy = {
          ...active,
          id: crypto.randomUUID(),
          gitSha: null,
          gitPath: null,
          diskHash: null,
          diskBase: null,
          diskPath: null,
          slug: active.slug + '-copy',
          title: active.title + '（本地副本）',
        };
        docs.unshift(copy);
        active = copy;
        $('article-title').value = copy.title;
        $('article-slug').value = copy.slug;
        $('article-slug').readOnly = false;
        toast('另一标签页修改了原稿，已将这次编辑保存为副本。');
      }
      active.updatedAt = new Date().toISOString();
      const text = JSON.stringify(active);
      localStorage.setItem(PREFIX + active.id, text);
      revision = text;
      unsaved = false;
      $('save-status').textContent =
        '已保存到此浏览器 · ' +
        new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' });
      $('save-status').classList.remove('save-error');
      list();
      return true;
    } catch {
      $('save-status').textContent = '本地保存失败，请导出备份';
      $('save-status').classList.add('save-error');
      return false;
    }
  }
  function preview() {
    if (!active) return;
    const body = active.body;
    $('meta-summary').textContent = [active.date.slice(0, 10), ...active.tags].join(' · ');
    const chars =
      (body.match(/[\u3400-\u9fff]/g) || []).length +
      (body.replace(/[\u3400-\u9fff]/g, ' ').match(/\b[\w'-]+\b/g) || []).length;
    $('word-count').textContent =
      chars + ' 字 / 词 · 约 ' + Math.max(1, Math.ceil(chars / 300)) + ' 分钟阅读';
    if (mode() === 'write') return;
    $('article-preview').lang = active.language || 'zh-CN';
    $('article-preview').innerHTML = DOMPurify.sanitize(converter.makeHtml(body), {
      SANITIZE_NAMED_PROPS: true,
      FORBID_TAGS: ['style', 'iframe', 'object', 'embed', 'form', 'input', 'button', 'textarea', 'select'],
      FORBID_ATTR: ['style'],
    });
    $('article-preview')
      .querySelectorAll('a')
      .forEach((a) => {
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
      });
    if (active.gitPath || active.diskPath) {
      for (const img of $('article-preview').querySelectorAll('img[src]')) {
        const src = img.getAttribute('src');
        if (!/^(?:[a-z]+:|\/)/i.test(src)) img.src = '/posts/' + active.slug.toLowerCase() + '/' + src;
      }
    }
    if (window.renderMathInElement && active.math !== false) {
      try {
        renderMathInElement($('article-preview'), {
          delimiters: [
            { left: '$$', right: '$$', display: true },
            { left: '\\[', right: '\\]', display: true },
            { left: '$', right: '$', display: false },
            { left: '\\(', right: '\\)', display: false },
          ],
          throwOnError: false,
          trust: false,
        });
      } catch {}
    }
    if (!body.trim()) {
      const p = document.createElement('p');
      p.className = 'muted';
      p.textContent = '正文为空。';
      $('article-preview').append(p);
    }
  }
  function changed() {
    active.modified = true;
    unsaved = true;
    $('save-status').textContent = '正在保存…';
    clearTimeout(saveTimer);
    saveTimer = setTimeout(persist, 250);
    clearTimeout(previewTimer);
    previewTimer = setTimeout(preview, 110);
  }
  function prependDraft(draft) {
    // Discard only the temporary, untouched start page. Never remove saved drafts.
    if (active && !revision && !unsaved && !active.title && !active.body) {
      docs = docs.filter((doc) => doc !== active);
    }
    docs.unshift(draft);
    select(draft.id);
    unsaved = true;
    persist();
  }
  function select(id) {
    if (active?.id !== id) clearRelease();
    active = docs.find((d) => d.id === id);
    $('article-body').scrollTop = 0;
    document.querySelector('.preview-pane').scrollTop = 0;
    try {
      revision = localStorage.getItem(PREFIX + id);
    } catch {
      revision = null;
    }
    unsaved = false;
    $('article-category').value = active.category || 'research';
    if (window.matchMedia('(max-width:890px)').matches) fold(true);
    $('article-title').value = active.title;
    $('article-summary').value = active.summary || '';
    $('article-body').value = active.body;
    $('article-date').value = active.date.slice(0, 10);
    $('article-tags').value = '';
    renderTags();
    $('article-slug').value = active.slug;
    $('article-slug').readOnly = Boolean(active.gitSha || active.diskHash);
    $('article-language').value = active.language || 'zh-CN';
    $('article-hidden').checked = !!active.hidden;
    $('save-status').textContent = revision ? '已保存到此浏览器' : '尚未保存';
    list();
    preview();
  }
  const mapping = {
    'article-category': 'category',
    'article-title': 'title',
    'article-summary': 'summary',
    'article-body': 'body',
    'article-slug': 'slug',
    'article-language': 'language',
  };
  Object.entries(mapping).forEach(([id, field]) =>
    $(id).addEventListener('input', () => {
      active[field] = $(id).value;
      changed();
    })
  );
  $('article-date').addEventListener('change', (event) => {
    active.date = event.target.value ? event.target.value + active.date.slice(10) : '';
    changed();
  });

  function renderTags() {
    const selected = $('selected-tags');
    selected.replaceChildren();
    for (const tag of active.tags) {
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.textContent = tag + ' ×';
      remove.setAttribute('aria-label', '移除标签 ' + tag);
      remove.onclick = () => {
        active.tags = active.tags.filter((value) => value !== tag);
        renderTags();
        changed();
        $('article-tags').focus();
      };
      selected.append(remove);
    }
  }

  function addTags() {
    const input = $('article-tags');
    const incoming = input.value
      .split(/[,，\n]/)
      .map((tag) => tag.trim())
      .filter(Boolean);
    if (!incoming.length) return;
    const seen = new Set(active.tags.map((tag) => tag.toLocaleLowerCase()));
    for (const tag of incoming) {
      const key = tag.toLocaleLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      active.tags.push(tag);
    }
    input.value = '';
    renderTags();
    changed();
  }

  $('article-tags').addEventListener('keydown', (event) => {
    if (event.isComposing || event.key !== 'Enter') return;
    event.preventDefault();
    addTags();
  });
  $('article-tags').addEventListener('blur', addTags);
  $('add-tag').onclick = () => {
    addTags();
    $('article-tags').focus();
  };
  $('article-hidden').addEventListener('change', () => {
    active.hidden = $('article-hidden').checked;
    changed();
  });
  document.querySelectorAll('[data-view]').forEach(
    (b) =>
      (b.onclick = () => {
        document.querySelector('.editor-body').dataset.mode = b.dataset.view;
        document.querySelectorAll('[data-view]').forEach((x) => {
          x.classList.toggle('active', x === b);
          x.setAttribute('aria-pressed', String(x === b));
        });
        preview();
      })
  );
  document.querySelectorAll('[data-format]').forEach(
    (b) =>
      (b.onclick = () => {
        if (mode() === 'preview') document.querySelector('[data-view="write"]').click();
        const t = $('article-body'),
          selected = t.value.slice(t.selectionStart, t.selectionEnd),
          fence = String.fromCharCode(96).repeat(3);
        const snippets = {
          list: '\n- ' + (selected || '列表项') + '\n',
          heading: '\n## ' + (selected || '小标题') + '\n',
          bold: '**' + (selected || '重点') + '**',
          quote: '\n> ' + (selected || '引用内容') + '\n',
          code: '\n' + fence + 'cpp\n' + (selected || '// 代码') + '\n' + fence + '\n',
          link: '[' + (selected || '链接文字') + '](https://example.com)',
          image: '![' + (selected || '图片描述') + '](https://example.com/image.jpg)',
        };
        t.setRangeText(snippets[b.dataset.format], t.selectionStart, t.selectionEnd, 'end');
        t.focus();
        t.dispatchEvent(new Event('input'));
      })
  );
  $('new-draft').onclick = () => {
    if (!persist()) return;
    const draft = C.newDraft();
    if (mode() === 'preview') document.querySelector('[data-view="write"]').click();
    prependDraft(draft);
    $('article-title').focus();
  };
  function download(name, text, type = 'text/plain') {
    const url = URL.createObjectURL(new Blob([text], { type })),
      a = document.createElement('a');
    a.href = url;
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  $('export-md').onclick = () => {
    try {
      persist();
      download(active.slug.replaceAll('/', '-') + '.md', C.serialize(active, true), 'text/markdown');
      toast('已导出 Markdown，文件默认为草稿。');
    } catch (e) {
      toast(failure(e));
    }
  };
  $('backup-drafts').onclick = () => {
    persist();
    download(
      'rprp-drafts-' + C.today() + '.json',
      JSON.stringify({ version: 1, drafts: docs }, null, 2),
      'application/json'
    );
    toast('已导出所有草稿。');
  };
  $('import-md').onclick = () => $('md-file').click();
  $('md-file').onchange = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    try {
      if (file.size > 2000000) throw new Error('请导入小于 2 MB 的 Markdown 文件。');
      if (!persist()) return;
      const d = C.parse(await file.text(), file.name);
      if (unsaved && !persist()) return;
      prependDraft(d);
      toast('已导入为新草稿。相对图片路径请随文章一同上传。');
    } catch (e) {
      toast(failure(e));
    } finally {
      e.target.value = '';
    }
  };
  $('restore-drafts').onclick = () => $('backup-file').click();
  $('backup-file').onchange = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    try {
      if (file.size > 20000000) throw new Error('备份文件超过 20 MB。');
      if (!persist()) return;
      const imported = C.safeBackup(await file.text());
      for (const d of imported) localStorage.setItem(PREFIX + d.id, JSON.stringify(d));
      docs = readAll();
      if (imported.length) select(imported[0].id);
      toast('已恢复 ' + imported.length + ' 份草稿，现有草稿保持不变。');
    } catch (e) {
      toast(failure(e));
    } finally {
      e.target.value = '';
    }
  };
  $('delete-draft').onclick = () => $('delete-dialog').showModal();
  $('delete-cancel').onclick = () => $('delete-dialog').close();
  $('delete-confirm').onclick = () => {
    clearTimeout(saveTimer);
    try {
      localStorage.removeItem(PREFIX + active.id);
      docs = docs.filter((d) => d.id !== active.id);
      unsaved = false;
      if (!docs.length) docs = [C.newDraft()];
      select(docs[0].id);
      $('delete-dialog').close();
      toast('本地草稿已删除。');
    } catch {
      toast('删除失败，草稿仍保留。');
    }
  };
  let connectionId = 0;
  function connectThen(action = null, publishing = false) {
    connectionId++;
    connectionAction = action;
    $('github-branch').readOnly = publishing;
    $('github-branch').value = publishing ? 'master' : token ? branch : active.gitBranch || 'master';
    $('publish-hint').hidden = !publishing;
    $('publish-hint').textContent = publishing ? '连接后将立即公开发布《' + active.title + '》。' : '';
    $('github-form').querySelector('[type=submit]').textContent = publishing ? '连接并发布' : '验证连接';
    $('github-status').textContent = token ? '已连接 ' + branch + '。刷新页面后需重新连接。' : '';
    $('github-dialog').showModal();
  }
  $('github-open').onclick = () => connectThen();
  $('github-dialog').addEventListener('close', () => {
    $('github-token').value = '';
    connectionAction = null;
    connectionId++;
    $('github-form').querySelector('[type=submit]').disabled = false;
  });
  $('github-form').onsubmit = async (e) => {
    e.preventDefault();
    const button = e.target.querySelector('[type=submit]');
    const request = ++connectionId;
    const current = () => $('github-dialog').open && request === connectionId;
    button.disabled = true;
    $('github-status').textContent = '正在验证…';
    try {
      const candidate = $('github-token').value.trim(),
        target = $('github-branch').value.trim();
      if (!candidate) throw new Error('请填写访问令牌。');
      C.checkBranch(target);
      const info = await C.github(candidate, '');
      if (!current()) return;
      if (!info.permissions?.push) throw new Error('此账户没有该仓库的写入权限。');
      await C.github(candidate, 'branches/' + encodeURIComponent(target));
      if (!current()) return;
      token = candidate;
      branch = target;
      $('github-token').value = '';
      $('github-open').querySelector('span').textContent = '已连接 · ' + branch;
      $('disconnect-github').hidden = false;
      const action = connectionAction;
      $('github-dialog').close();
      if (action) await action();
      else toast('已连接 GitHub · ' + branch);
    } catch (e) {
      if (current()) $('github-status').textContent = failure(e);
    } finally {
      if (current()) button.disabled = false;
    }
  };
  $('disconnect-github').onclick = () => {
    connectionId++;
    $('github-form').querySelector('[type=submit]').disabled = false;
    token = '';
    $('github-token').value = '';
    branch = 'master';
    $('github-branch').value = branch;
    $('github-open').querySelector('span').textContent = '连接 GitHub';
    $('github-status').textContent = '已断开连接。';
    $('disconnect-github').hidden = true;
  };
  $('pick-post').onclick = () => {
    if (!persist()) return;
    try {
      sessionStorage.setItem('rprp.pick', '1');
      sessionStorage.setItem('rprp.return', active.id);
    } catch {
      return toast('浏览器未开启会话存储，请直接在侧栏打开文章。');
    }
    location.assign('/archive/');
  };

  const published = Array.from($('published-titles').content.querySelectorAll('span'));
  async function returnFromSite() {
    const slug = new URLSearchParams(location.search).get('edit');
    if (slug) history.replaceState(null, '', location.pathname);
    let previous;
    try {
      if (sessionStorage.getItem('rprp.pick') !== '1') return;
      previous = sessionStorage.getItem('rprp.return');
      sessionStorage.removeItem('rprp.pick');
      sessionStorage.removeItem('rprp.return');
    } catch {
      return;
    }
    if (docs.some((d) => d.id === previous)) select(previous);
    if (!slug) return;
    const post = published.find((item) => item.dataset.slug === slug);
    if (!post) return toast('文章列表已变更，请从侧栏重新打开。');
    const source = post.dataset.source;
    const saved = docs.find((d) =>
      source ? d.diskPath === slug : d.gitPath === slug && d.gitBranch === branch
    );
    if (saved) {
      select(saved.id);
      return toast('已打开这篇文章的本地编辑。');
    }
    const dialog = $('existing-dialog');
    $('existing-post').replaceChildren(new Option(post.textContent, slug));
    $('existing-title').textContent = source ? '打开本机文章' : '打开仓库文章 · ' + branch;
    $('existing-status').textContent = '正在读取文章…';
    $('existing-fresh').checked = false;
    dialog.showModal();
    if (!source) {
      $('existing-form').requestSubmit();
      return;
    }
    // Only a loopback Hugo server includes a read-only source URL.
    const form = $('existing-form');
    form.hidden = true;
    try {
      const response = await fetch(source, { signal: AbortSignal.timeout(6000) });
      if (!response.ok) throw new Error('无法打开本机文章，请刷新后重试。');
      const draft = await StudioDisk.fromText(slug, await response.text());
      if (!dialog.open || !form.hidden) return;
      prependDraft(draft);
      dialog.close();
      if (!unsaved) toast('已读取本机文章。修改自动保存为浏览器草稿。');
    } catch (error) {
      if (dialog.open && form.hidden) $('existing-status').textContent = failure(error);
    }
  }
  $('existing-dialog').addEventListener('close', () => {
    $('existing-form').hidden = false;
  });

  async function browseExisting() {
    if (!persist()) return;
    const dialog = $('existing-dialog');
    const options = $('existing-post');
    $('existing-title').textContent = '打开仓库文章 · ' + branch;
    const load = $('existing-load');
    const status = $('existing-status');
    options.replaceChildren();
    $('existing-fresh').checked = false;
    load.disabled = true;
    status.textContent = '正在读取文章列表…';
    dialog.showModal();
    try {
      const result = await C.github(token, 'git/trees/' + encodeURIComponent(branch) + '?recursive=1');
      if (result.truncated) throw new Error('仓库未返回完整文章列表，请导入 Markdown 文件。');
      const paths = result.tree.filter(
        (item) => item.type === 'blob' && /^content\/posts\/.+\/index\.md$/.test(item.path)
      );
      const titles = new Map(published.map((element) => [element.dataset.slug, element.textContent]));
      for (const { path } of paths) {
        const slug = path.slice('content/posts/'.length, -'/index.md'.length);
        options.add(new Option(titles.get(slug) || slug, slug));
      }
      status.textContent = paths.length ? '' : '这个分支没有文章。';
      load.disabled = !paths.length;
    } catch (error) {
      status.textContent = failure(error);
    }
  }

  $('existing-open').onclick = browseExisting;
  $('existing-form').onsubmit = async (event) => {
    event.preventDefault();
    const button = $('existing-load');
    const status = $('existing-status');
    const slug = $('existing-post').value;
    if (!slug || button.disabled) return;
    const localDraft = docs.find((draft) => draft.gitPath === slug && draft.gitBranch === branch);
    if (localDraft && !$('existing-fresh').checked) {
      select(localDraft.id);
      $('existing-dialog').close();
      toast('已打开这篇文章的本地编辑。');
      return;
    }
    button.disabled = true;
    status.textContent = '正在读取文章…';
    try {
      const remote = await C.github(token, C.contentPath({ slug }) + '?ref=' + encodeURIComponent(branch));
      if (!$('existing-dialog').open || $('existing-post').value !== slug) return;
      const draft = C.parse(C.fromBase64(remote.content), slug.split('/').pop() + '.md');
      Object.assign(draft, { slug, gitSha: remote.sha, gitBranch: branch, gitPath: slug });
      prependDraft(draft);
      $('existing-dialog').close();
      $('article-title').focus();
    } catch (error) {
      status.textContent = failure(error);
    } finally {
      button.disabled = false;
    }
  };

  let releaseId = 0;
  function clearRelease() {
    releaseId++;
    $('release').hidden = true;
  }
  $('release-close').onclick = clearRelease;
  function releaseMessage(message, href, label, error = false) {
    $('release').dataset.state = error ? 'error' : 'normal';
    $('release-status').textContent = message;
    const link = $('release-link');
    link.hidden = !href;
    link.href = href || '';
    link.textContent = label || '';
    $('release').hidden = false;
  }
  async function watchRelease(title, hash, commit) {
    const id = ++releaseId;
    const actions = 'https://github.com/' + C.repo + '/actions/workflows/hugo.yml?query=branch%3Amaster';
    const name = '《' + title + '》';
    releaseMessage(name + '已提交，正在更新博客…', actions, '查看部署进度');
    for (let count = 0; count < 24; count++) {
      await new Promise((resolve) => setTimeout(resolve, 8000));
      if (id !== releaseId) return;
      // A temporary network or CDN failure should not trigger another commit.
      const url = await C.liveArticle(hash).catch(() => null);
      if (id !== releaseId) return;
      if (url) {
        releaseMessage(name + '已上线', url, '查看文章');
        return;
      }
      if (count === 4 || count === 12 || count === 23) {
        const runs = await C.github(
          '',
          'actions/workflows/hugo.yml/runs?branch=master&head_sha=' + commit.sha
        ).catch(() => null);
        if (id !== releaseId) return;
        const run = runs?.workflow_runs?.[0];
        if (run?.conclusion === 'failure') {
          releaseMessage(name + '已提交，但部署失败。请查看构建日志。', run.html_url, '查看详情', true);
          return;
        }
      }
    }
    releaseMessage(name + '已提交，暂未确认上线。请查看部署进度，无需重复提交。', actions, '查看部署进度');
  }
  async function submitPost(draft, live) {
    const tracked = live && branch === 'master' && !draft.hidden;
    const hash = tracked ? await C.revisionHash(C.serialize(draft, false)) : null;
    const result = await C.publish(token, branch, draft, live);
    Object.assign(draft, {
      modified: false,
      gitSha: result.content.sha,
      gitBranch: branch,
      gitPath: draft.slug,
      wasDraft: !live,
    });
    unsaved = true;
    persist();
    $('article-slug').readOnly = !!(active.gitSha || active.diskHash);
    if (tracked) watchRelease(draft.title, hash, result.commit);
    return result;
  }
  $('sending').addEventListener('cancel', (event) => event.preventDefault());
  async function quickPublish() {
    const draft = active;
    if (!persist() || draft !== active) return;
    clearRelease();
    try {
      C.validateRelease(draft, branch);
      if (!token) return connectThen(quickPublish, true);
      $('sending').showModal();
      await submitPost(draft, true);
    } catch (error) {
      releaseMessage(failure(error), null, null, true);
    } finally {
      if ($('sending').open) $('sending').close();
    }
  }
  $('publish-now').onclick = quickPublish;

  function openPublish() {
    if (!persist()) return;
    try {
      C.validate(active);
    } catch (error) {
      toast(failure(error));
      return;
    }
    if (!token) {
      return connectThen(openPublish);
    }
    if (active.gitSha && active.gitBranch !== branch) {
      toast('这篇文章来自 ' + active.gitBranch + '，请连接对应分支。');
      return;
    }
    const review = 'writing/' + active.slug + '-' + crypto.randomUUID().slice(0, 6);
    $('review-mode').checked = false;
    $('review-mode').parentElement.hidden = branch !== 'master';
    $('review-mode').onchange = () => {
      const target = $('review-mode').checked ? review : branch;
      $('publish-target').textContent = target + ' · content/posts/' + active.slug + '/index.md';
      $('publish-target').dataset.branch = target;
    };
    $('review-mode').onchange();
    $('review-link').hidden = true;
    $('publish-dialog').querySelector('.dialog-close').disabled = false;
    $('publish-status').textContent = '';
    $('commit-link').hidden = true;
    $('publish-live').checked = !!(active.gitSha || active.diskBase) && active.wasDraft === false;
    $('publish-confirm').disabled = false;
    $('publish-dialog').showModal();
  }

  $('publish-open').onclick = openPublish;
  $('publish-dialog').addEventListener('cancel', (event) => {
    if ($('publish-confirm').disabled && $('commit-link').hidden) event.preventDefault();
  });
  $('publish-confirm').onclick = async () => {
    const button = $('publish-confirm');
    const status = $('publish-status');
    const draft = active;
    const close = $('publish-dialog').querySelector('.dialog-close');
    close.disabled = true;
    $('review-mode').disabled = true;
    $('publish-live').disabled = true;
    const isPublic = $('publish-live').checked;
    button.disabled = true;
    status.textContent = '正在检查版本并提交…';
    try {
      if ($('review-mode').checked) {
        const target = $('publish-target').dataset.branch;
        await C.createReviewBranch(token, branch, target);
        branch = target;
        $('github-branch').value = branch;
        $('github-open').querySelector('span').textContent = '已连接 · ' + branch;
        if (draft.gitSha) {
          draft.gitBranch = branch;
          unsaved = true;
          persist();
        }
        $('review-mode').checked = false;
        $('review-mode').parentElement.hidden = true;
      }
      const result = await submitPost(draft, isPublic);
      status.textContent = isPublic ? '已提交，博客将自动构建。' : '已提交为仓库草稿。';
      $('commit-link').href = result.commit.html_url;
      $('commit-link').hidden = false;
      if (branch !== 'master') {
        status.textContent = '已提交到 ' + branch + '，合并前不会进入主分支。';
        $('review-link').href = 'https://github.com/' + C.repo + '/compare/master...' + branch + '?expand=1';
        $('review-link').hidden = false;
      }
    } catch (error) {
      status.textContent = failure(error);
      button.disabled = false;
    } finally {
      close.disabled = false;
      $('review-mode').disabled = false;
      $('publish-live').disabled = false;
    }
  };
  document.addEventListener('keydown', (e) => {
    if ($('site-dialog').open) return;
    if (e.target === $('article-body') && (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'b') {
      e.preventDefault();
      document.querySelector('[data-format="bold"]').click();
    }
    if ((e.ctrlKey || e.metaKey) && e.key === 's') {
      e.preventDefault();
      persist();
    }
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) persist();
  });
  window.addEventListener('pagehide', persist);
  window.addEventListener('beforeunload', (e) => {
    if (!persist()) {
      e.preventDefault();
      e.returnValue = '';
    }
  });
  window.addEventListener('storage', (e) => {
    if (e.key?.startsWith(PREFIX)) {
      if (document.querySelector('dialog[open]')) return;
      if (!unsaved) {
        try {
          const id = active.id;
          docs = readAll();
          if (docs.some((d) => d.id === id)) select(id);
          else if (docs.length) select(docs[0].id);
          else {
            docs = [C.newDraft()];
            select(docs[0].id);
          }
        } catch {}
      } else toast('另一标签页有更新，保存时会为冲突编辑保留副本。');
    }
  });
  try {
    docs = readAll();
  } catch {
    toast('浏览器存储不可用，请使用导出功能保存文章。');
  }
  if (!docs.length) {
    const d = C.newDraft('blank');
    docs = [d];
  }
  try {
    select(docs[0].id);
  } catch {
    active = docs[0];
    list();
    preview();
    $('save-status').textContent = '本地存储不可用，请导出备份';
  }
  returnFromSite();
  if (window.showDirectoryPicker && ['127.0.0.1', 'localhost'].includes(location.hostname)) {
    let folder = null,
      writing = false;
    const dialog = $('disk-dialog'),
      status = $('disk-status'),
      button = $('disk-confirm');
    $('disk-save').hidden = $('disk-open').hidden = false;
    const enable = async () => {
      button.disabled = true;
      $('disk-choice').hidden = writing;
      $('disk-state').hidden = !writing;
      if (!folder) return;
      try {
        if (writing) {
          status.textContent = 'posts/' + active.slug + '/index.md';
        } else {
          const posts = await StudioDisk.list(folder);
          const options = $('disk-post');
          options.replaceChildren(...posts.map((p) => new Option(p.title, p.slug)));
          if (!posts.length) {
            status.textContent = '没有找到文章。';
            return;
          }
          status.textContent = '';
        }
        button.disabled = false;
      } catch (e) {
        status.textContent = failure(e);
      }
    };
    function showDisk(save) {
      if (!persist()) return;
      if (save) {
        try {
          C.validate(active);
        } catch (e) {
          toast(failure(e));
          return;
        }
      }
      writing = save;
      $('disk-title').textContent = save ? '写入本机' : '打开本机文章';
      $('disk-live').checked = active.diskLive ?? (!!active.diskHash && active.wasDraft === false);
      status.textContent = '';
      button.textContent = save ? '确认写入' : '打开为本地草稿';
      dialog.showModal();
      enable();
    }
    $('disk-save').onclick = () => showDisk(true);
    $('disk-open').onclick = () => showDisk(false);
    $('choose-folder').onclick = async () => {
      try {
        const selected = await showDirectoryPicker({ id: 'blog-posts', mode: 'readwrite' });
        if (selected.name !== 'posts') throw new Error('请选择 content/posts 文件夹。');
        folder = selected;
        await enable();
      } catch (e) {
        if (e.name !== 'AbortError') {
          status.textContent = failure(e);
          button.disabled = true;
        }
      }
    };
    let busy = false;
    dialog.addEventListener('cancel', (e) => {
      if (busy) e.preventDefault();
    });
    button.onclick = async () => {
      const close = dialog.querySelector('.dialog-close');
      const choose = $('choose-folder');
      busy = choose.disabled = button.disabled = close.disabled = true;
      try {
        if (writing) {
          const changes = await StudioDisk.save(folder, active, $('disk-live').checked);
          Object.assign(active, changes);
          $('article-slug').readOnly = true;
        } else {
          const draft = await StudioDisk.open(folder, $('disk-post').value);
          prependDraft(draft);
        }
        if (writing) {
          unsaved = true;
          persist();
        }
        dialog.close();
        toast(
          writing ? '已写入本机 Markdown 文件，未推送到 GitHub。' : '已打开本机文章，编辑时自动保存到浏览器。'
        );
      } catch (e) {
        status.textContent = failure(e);
      } finally {
        busy = choose.disabled = button.disabled = close.disabled = false;
      }
    };
  }
  // Keep both columns aligned while navigating a long draft.
  const previewPane = document.querySelector('.preview-pane');
  $('article-body').addEventListener(
    'scroll',
    () => {
      if (mode() !== 'split') return;
      const field = $('article-body');
      const fraction = field.scrollTop / Math.max(1, field.scrollHeight - field.clientHeight);
      previewPane.scrollTop = fraction * (previewPane.scrollHeight - previewPane.clientHeight);
    },
    { passive: true }
  );
  function loadMath() {
    const mathCSS = document.createElement('link');
    mathCSS.rel = 'stylesheet';
    mathCSS.href = '/vendor/katex/katex.min.css';
    document.head.append(mathCSS);
    const math = document.createElement('script');
    math.src = '/vendor/katex/katex.min.js';
    math.onload = () => {
      const auto = document.createElement('script');
      auto.src = '/vendor/katex/auto-render.min.js';
      auto.onload = preview;
      document.head.append(auto);
    };
    math.onerror = () => {
      if (active?.body.includes('$')) toast('公式预览未加载；LaTeX 原文已保留，发布时由 Hugo 渲染。');
    };
    document.head.append(math);
  }
  initSiteEditor({ persist, download, converter });
  if ('requestIdleCallback' in window) requestIdleCallback(loadMath);
  else loadMath();
})();
