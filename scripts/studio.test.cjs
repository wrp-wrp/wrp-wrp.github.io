const test = require('node:test'),
  assert = require('node:assert/strict'),
  fs = require('node:fs'),
  path = require('node:path');
const C = require('../static/js/studio-core.js');
const editor = require('../static/js/site-editor.js');
// Build the editor outside the deployable directory. Public output must contain
// neither authoring endpoint, even when the URL is requested directly.
const testStudio = '.qa/studio-test/studio/index.html';
test('the public bundle contains only reader pages and assets', () => {
  const files = fs
    .readdirSync('public', { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) =>
      path.relative('public', path.join(entry.parentPath, entry.name)).split(path.sep).join('/')
    );
  for (const file of files) {
    assert.doesNotMatch(
      file,
      /^(?:studio(?:\/|\.)|admin(?:\/|\.)|js\/(?:studio|site-editor)|css\/studio|vendor\/(?:showdown|purify)\.)/i
    );
  }
  for (const name of ['sitemap.xml', 'index.xml', 'index.html', 'js/journal.js']) {
    assert.doesNotMatch(
      fs.readFileSync(path.join('public', name), 'utf8'),
      /\/(studio|admin)\/|Back to Studio|Edit post/
    );
  }
});

const doc = () => ({
  ...C.newDraft(),
  title: '测试 "中文" 🐈',
  body:
    '## 结论\n\n汉字与 UTF-8。\n\n' +
    String.fromCharCode(96).repeat(3) +
    'cpp\nint x = 1;\n' +
    String.fromCharCode(96).repeat(3),
  summary: '引号 " 与换行\n第二行',
  tags: ['向量检索', 'a,b'],
});
test('UTF-8 content survives base64 round trip', () =>
  assert.equal(C.fromBase64(C.utf8base64(doc().body)), doc().body));
test('TOML export/import preserves content, quotes, metadata and language', () => {
  const d = doc();
  d.extraFrontmatter = 'title_en = "English title"\ncustom = 42';
  const parsed = C.parse(C.serialize(d, false), 'note.md');
  for (const k of ['title', 'summary', 'tags', 'language', 'category']) assert.deepEqual(parsed[k], d[k]);
  assert.equal(parsed.body.trim(), d.body.trim());
  assert.equal(parsed.extraFrontmatter, d.extraFrontmatter);
});
test('existing blog articles import without metadata loss', () => {
  for (const name of fs.readdirSync('content/posts')) {
    const p = path.join('content/posts', name, 'index.md');
    if (!fs.existsSync(p)) continue;
    const d = C.parse(fs.readFileSync(p, 'utf8'), name + '.md');
    assert.ok(d.title);
    assert.ok(d.body);
    const again = C.parse(C.serialize(d, true));
    assert.equal(again.title, d.title);
    assert.equal(again.body.trim(), d.body.trim());
  }
});
test('rejects path traversal, missing content and invalid backups', () => {
  for (const slug of ['../x', 'a/../b', '/root', 'a//b', 'x/', 'x?y'])
    assert.throws(() => C.serialize({ ...doc(), slug }));
  assert.throws(() => C.serialize({ ...doc(), title: '' }));
  assert.throws(() => C.safeBackup('{"version":1,"drafts":[{"body":22}]}'));
  assert.throws(() => C.parse('---\ntitle: hello\n---\nbody'));
});
test('backup import excludes credentials and GitHub version state', () => {
  const d = doc();
  const v = C.safeBackup(
    JSON.stringify({ version: 1, drafts: [{ ...d, token: 'secret', gitSha: 'old' }] })
  )[0];
  assert.equal(v.token, undefined);
  assert.equal(v.gitSha, undefined);
  assert.notEqual(v.id, d.id);
});
test('new GitHub article is UTF-8 and remains draft by default', async () => {
  const previous = global.fetch;
  let call = 0,
    payload;
  global.fetch = async (url, opts) => {
    call++;
    if (call === 1) return { status: 404, ok: false };
    payload = JSON.parse(opts.body);
    return { ok: true, json: async () => ({ content: { sha: 'new' } }) };
  };
  try {
    await C.publish('fake-test-token', 'master', doc(), false);
    assert.equal(call, 2);
    assert.equal(payload.branch, 'master');
    assert.match(C.fromBase64(payload.content), /draft = true/);
    assert.equal(payload.sha, undefined);
  } finally {
    global.fetch = previous;
  }
});
test('conflicting GitHub file never sends a write', async () => {
  const previous = global.fetch;
  let calls = 0;
  global.fetch = async () => {
    calls++;
    return { ok: true, json: async () => ({ sha: 'remote-changed' }) };
  };
  try {
    await assert.rejects(
      C.publish('fake-test-token', 'master', { ...doc(), gitSha: 'older' }, true),
      /版本已变化/
    );
    assert.equal(calls, 1);
  } finally {
    global.fetch = previous;
  }
});
test('matching remote version uses optimistic SHA and explicit public flag', async () => {
  const previous = global.fetch;
  const d = doc();
  d.gitSha = 'current';
  d.gitBranch = 'master';
  d.gitPath = d.slug;
  let payload;
  global.fetch = async (url, opts) => {
    if (opts.method === 'PUT') {
      payload = JSON.parse(opts.body);
      return { ok: true, json: async () => ({ content: { sha: 'new' } }) };
    }
    return { ok: true, json: async () => ({ sha: 'current' }) };
  };
  try {
    await C.publish('fake-test-token', 'master', d, true);
    assert.equal(payload.sha, 'current');
    assert.match(C.fromBase64(payload.content), /draft = false/);
  } finally {
    global.fetch = previous;
  }
});

test('one-click release accepts a visible article today on master only', () => {
  const draft = doc();
  C.validateRelease(draft, 'master');
  assert.throws(() => C.validateRelease({ ...draft, hidden: true }, 'master'), /隐藏/);
  assert.throws(() => C.validateRelease({ ...draft, date: '2999-01-01' }, 'master'), /日期/);
  assert.throws(() => C.validateRelease({ ...draft, slug: 'en' }, 'master'), /目录/);
  assert.throws(() => C.validateRelease(draft, 'writing/review'), /协作/);
  assert.throws(
    () => C.validateRelease({ ...draft, gitBranch: 'writing/review', gitSha: 'abc' }, 'master'),
    /协作/
  );
});

test('a new public post is a single master write and the live receipt must match its exact text', async (t) => {
  const draft = doc(),
    hash = await C.revisionHash(C.serialize(draft, false));
  const url = '/posts/' + draft.slug + '/';
  let writes = 0,
    receipt = { url, revision: 'previous' };
  t.mock.method(global, 'fetch', async (request, init) => {
    if (request.startsWith('https://wrp-wrp.github.io/posts/versions.json?')) {
      assert.equal(init.headers, undefined);
      assert.equal(init.credentials, 'omit');
      assert.equal(init.cache, 'no-store');
      return Response.json([receipt]);
    }
    assert.ok(request.startsWith('https://api.github.com/repos/' + C.repo + '/' + C.contentPath(draft)));
    if (!init.method) return new Response(null, { status: 404 });
    assert.equal(init.method, 'PUT');
    const body = JSON.parse(init.body);
    assert.equal(body.branch, 'master');
    assert.equal(body.sha, undefined);
    assert.equal(C.fromBase64(body.content), C.serialize(draft, false));
    writes++;
    return Response.json({ content: { sha: 'new' }, commit: { sha: 'commit' } });
  });
  await C.publish('fake-test-token', 'master', draft, true);
  assert.equal(writes, 1);
  assert.equal(await C.liveArticle(hash), null);
  receipt = { url: 'https://example.org/posts/fake/', revision: hash };
  assert.equal(await C.liveArticle(hash), null);
  receipt = { url, revision: hash };
  assert.equal(await C.liveArticle(hash), 'https://wrp-wrp.github.io' + url + '?v=' + hash.slice(0, 12));
});

// Follow the author's current Markdown, so editing titles or publishing an old
// draft from the browser does not invalidate deployment checks.
function listedPosts() {
  return JSON.parse(fs.readFileSync('public/posts/versions.json', 'utf8')).map(({ url, revision }) => {
    const html = fs.readFileSync(path.join('public', decodeURIComponent(url), 'index.html'), 'utf8');
    const slug = html.match(/data-post-slug="?([^"\s>]+)/)[1];
    const source = fs.readFileSync(path.join('content/posts', slug, 'index.md'), 'utf8');
    return { url, revision, slug, html, source, post: C.parse(source) };
  });
}
test('release receipts identify every indexed post, without drafts, tokens or article text', async () => {
  const studio = fs.readFileSync(testStudio, 'utf8');
  assert.match(studio, /id="?publish-now\b/);
  assert.match(studio, /id="?github-form"? method="?dialog\b/);
  assert.match(studio, /id="?release-status\b/);
  const receipts = JSON.parse(fs.readFileSync('public/posts/versions.json', 'utf8'));
  const index = JSON.parse(fs.readFileSync('public/posts/index.json', 'utf8'));
  assert.deepEqual(receipts.map((entry) => entry.url).sort(), Object.keys(index).sort());
  for (const row of receipts) assert.deepEqual(Object.keys(row).sort(), ['revision', 'url']);
  const posts = listedPosts();
  for (const { post, source, revision, slug } of posts) {
    assert.equal(revision, await C.revisionHash(source), slug);
    assert.ok(!post.wasDraft && !post.hidden, slug);
    assert.ok(studio.includes('data-slug=' + slug) || studio.includes('data-slug="' + slug + '"'), slug);
  }
  for (const name of fs.readdirSync('content/posts')) {
    const file = path.join('content/posts', name, 'index.md');
    if (!fs.existsSync(file)) continue;
    const d = C.parse(fs.readFileSync(file, 'utf8'));
    if (!d.wasDraft && !d.hidden && Date.parse(d.date) <= Date.now())
      assert.ok(
        posts.some((p) => p.slug === name),
        name
      );
  }
});

test('generated site keeps original routes, hides drafts and renders math', () => {
  const page = (file) => fs.readFileSync(path.join('public', file), 'utf8');
  const home = page('index.html');
  const blog = page('posts/index.html');
  const posts = listedPosts();
  const article = posts[0].html;
  const studio = fs.readFileSync(testStudio, 'utf8');
  const about = page('about/index.html');
  assert.ok(home.includes('/resume/'));
  assert.doesNotMatch(home, /data-copy="?intro|class="?portrait|Ruipeng Wan|VLDB 2027|class="?papers/);
  const archive = page('archive/index.html');
  const cv = page('resume/index.html');
  assert.ok(home.includes(posts[0].url));
  assert.match(home, /<h1 id="?posts\b[^>]*data-copy="?recent/);
  assert.match(studio, /data-panel="?profile/);
  assert.match(studio, /site-editor\.js\?v=[a-f0-9]{12}/);
  assert.match(cv, /journal\.js\?v=[a-f0-9]{12}/);
  const copy = JSON.parse(fs.readFileSync('data/sitecopy.json', 'utf8'));
  assert.doesNotMatch(home, /data-edition=|layout-bar|首页模板预览/);
  assert.doesNotMatch(studio, /home-edition/);
  if (copy.edition !== 'timeline') assert.ok(home.includes('post-list') && home.includes('post-summary'));
  if (!copy.edition || copy.edition === 'classic') {
    assert.doesNotMatch(home, /css\/editions|edition-stories/);
  } else if (copy.edition === 'timeline') {
    assert.match(home, /css\/timeline\.[^" >]+\.css/);
    assert.match(home, /js\/timeline\.[^" >]+\.js/);
    assert.doesNotMatch(home, /css\/editions|post-summary/);
    assert.doesNotMatch(home, /class="?writing-year|class="?writing-head/);
    const years = [...archive.matchAll(/id="?year-(\d{4})/g)].map((m) => m[1]);
    assert.ok(years.length);
    assert.deepEqual(years, [...new Set(years)].sort().reverse());
    for (const { post } of posts) {
      assert.match(
        home,
        new RegExp('data-topic="?' + post.category + '"? data-language="?' + post.language.split('-')[0])
      );
    }
    assert.ok(home.includes('english-only') && home.includes('timeline-status'));
    assert.match(archive, /class="?writing-head[\s\S]*class="?lake/);
    assert.equal(home.includes('/archive/#post-search'), !copy.navigation.includes('archive'));
    assert.match(archive, /data-tags=/);
    assert.match(archive, /<option[^>]*>All tags/);
    assert.match(studio, /data-key="?searcharchive/);
    assert.match(studio, /data-key="?filter/);
    for (const view of [cv, studio, article, archive])
      assert.doesNotMatch(view, /css\/timeline|js\/timeline/);
  } else {
    assert.ok(home.includes('edition ' + copy.edition));
    assert.ok(home.includes('css/editions') && home.includes('edition-stories'));
  }
  assert.equal(new Set(copy.navigation).size, copy.navigation.length);
  assert.ok(copy.navigation.length && copy.navigation.every((key) => copy[key].trim()));
  for (const font of [
    'inter-normal',
    'inter-italic',
    'noto-sans-sc-headings',
    'noto-sans-sc',
    'source-sans-3',
    'source-serif-4',
    'noto-serif-sc-headings',
    'noto-serif-sc',
  ]) {
    assert.ok(fs.existsSync(path.join('public', 'vendor', font + '.woff2')));
  }
  assert.doesNotMatch(about, /class="?papers/);
  assert.ok(cv.includes('VLDB 2027') && cv.includes('SIGMOD 2026'));
  assert.match(cv, /id="?profile-name[\s\S]*data-copy="?intro[\s\S]*id="?publications[\s\S]*resume-body/);
  assert.ok(cv.includes('/images/home-avatar.jpg') && cv.includes('print-resume'));
  assert.doesNotMatch(cv, /Provincial Team Selection Plan|Hubei Computer Society|Luogu/);
  assert.match(cv, /National University of Singapore[\s\S]*Honors/);
  for (const key of ['intro', 'research']) {
    if (!copy[key]) assert.match(cv, new RegExp('<p data-copy="?' + key + '"?><\\/p>'));
  }
  assert.ok(about.includes('/resume/#publications'));
  if (copy.edition === 'timeline') assert.doesNotMatch(cv, /class="?blog-return/);
  assert.doesNotMatch(cv, /post-list|post-search|application\/rss\+xml/);
  assert.ok(cv.includes('Ruipeng Wan'));
  for (const view of [
    archive,
    home,
    blog,
    article,
    cv,
    about,
    page('tags/index.html'),
    page('resources/index.html'),
    page('chat/index.html'),
    page('404.html'),
  ]) {
    assert.doesNotMatch(view, /万睿朋|写作室|编辑文章|\/studio\/|studio-core|studio-disk/);
    assert.match(view, /<html lang="?en"?/);
    const nav = view.match(/<nav class="?primary-nav"?[^>]*>([\s\S]*?)<\/nav>/)[1];
    assert.deepEqual(
      Array.from(nav.matchAll(/data-copy="?([a-z]+)/g), (match) => match[1]),
      copy.navigation
    );
    assert.doesNotMatch(view, /site-editor\.js|site-dialog/);
    if (copy.edition === 'timeline') {
      assert.match(view, /data-design="?timeline/);
      assert.match(view, /css\/folio\..+?\.css/);
      assert.ok(view.includes('journal.timeline.theme') && view.includes('inter-normal.woff2'));
      assert.ok(view.includes('timeline-social') && view.includes('wordmark') && view.includes('js/twigs.'));
      assert.doesNotMatch(view, /source-serif-4\.woff2/);
    }
  }
  assert.ok(
    archive.includes('archive-group') && archive.includes('post-search') && archive.includes('post-tag')
  );
  assert.ok(
    studio.includes('pick-post') && studio.includes('site-dialog') && studio.includes('site-editor.js')
  );
  assert.doesNotMatch(studio, /studio\/pages\/|page-body|data-src=/);
  assert.doesNotMatch(studio, /data-source|studio\/source/);
  assert.match(article, /data-post-slug=/);
  assert.doesNotMatch(home, /class="?profile-intro/);
  assert.ok(home.includes('/resources/') && home.includes('/posts/'));
  assert.ok(blog.includes('post-tag'));
  assert.ok(studio.includes('noindex,nofollow'));
  for (const { html, post, url } of posts) {
    assert.ok(archive.includes(url), url);
    if (post.math && /\$\$[^$]+\$\$/.test(post.body)) {
      assert.match(html, /class="?katex\b/);
      assert.ok(html.includes('vendor/katex/katex.min.css'));
    }
    if (/!\[.*?\]\([^\s)]+\.(jpg|jpeg)\)/i.test(post.body) && /src="?\/posts\/[^ ">]+\.jpg/i.test(html))
      assert.ok(html.includes('srcset='));
  }
  assert.ok(about.includes('about-copy') && about.includes('/resume'));
  assert.match(page('blog/index.html'), /url=([^"]+)?\/posts\//);
  assert.ok(!studio.includes('cdn.jsdelivr') && !studio.includes('unpkg.com'));
  assert.doesNotMatch(page('index.xml'), /\/(studio|resume|about)\//);
});

test('the homepage and archive share the same navigation and typography with distinct post layouts', (t) => {
  const copy = JSON.parse(fs.readFileSync('data/sitecopy.json', 'utf8'));
  if (copy.edition !== 'timeline') return t.skip('another theme is selected');
  const read = (dir) => fs.readFileSync(path.join('public', dir, 'index.html'), 'utf8');
  const homepage = read('');
  const term = read('tags').match(/href="?\/tags\/([^/]+)\/"? rel="?tag/);
  const tagPages = term ? ['tags/' + decodeURIComponent(term[1])] : [];

  const css = homepage.match(/\/css\/folio\.[\w.]+\.css/)[0];
  const image = read('archive').match(/\/edition\/lake\.[\w.]+\.svg/)[0];
  for (const dir of [
    '',
    'archive',
    'posts',
    'posts/en',
    'posts/zh',
    'tags',
    ...tagPages,
    'resources',
    'chat',
    'about',
  ]) {
    const view = read(dir);
    assert.ok(view.includes(css), dir);
    assert.equal(view.split(image).length - 1, dir ? 1 : 0, dir);
    assert.equal((view.match(/<h1\b/g) || []).length, 1, dir);
    assert.equal((view.match(/<a\b[^>]*href="?\/posts\/index\.xml/g) || []).length, 1, dir);
    const footer = view.match(/<footer[\s\S]*?<\/footer>/)[0];
    assert.doesNotMatch(footer, /data-copy="?rss/);
    assert.match(footer, /data-icon-label="?rss/);
    assert.doesNotMatch(
      view.match(/<header\b[\s\S]*?<\/header>/)[0],
      /data-icon-label="?github|posts\/index\.xml/
    );
    for (const key of copy.navigation) assert.ok(!footer.includes('data-copy=' + key), dir);
  }
  for (const dir of ['archive', ...tagPages]) {
    assert.match(read(dir), /class="?writing-year[\s\S]*class="?writing-title[\s\S]*class="?writing-meta/);
  }
  for (const dir of ['archive', 'posts', 'posts/zh', 'posts/en', ...tagPages]) {
    const rows = read(dir).match(/<div class="?chronology[\s\S]+?<\/div>/)[0];
    assert.doesNotMatch(rows, /post-summary|writing-details|<a\b[^>]*href="?\/tags\//, dir);
    assert.match(rows, /data-tags=/, dir);
  }
  for (const dir of tagPages) assert.ok(!read(dir).includes('href=/' + dir + '/'));
  assert.doesNotMatch(homepage, /class="?post-summary/);
});

test('the home banner is independent of the posts and the filter can reach every public post', (t) => {
  const copy = JSON.parse(fs.readFileSync('data/sitecopy.json', 'utf8'));
  if (copy.edition !== 'timeline') return t.skip('another theme is selected');
  const home = fs.readFileSync('public/index.html', 'utf8');
  const archive = fs.readFileSync('public/archive/index.html', 'utf8');
  const header = home.match(/<header\b[\s\S]*?<\/header>/)[0];
  assert.equal((header.match(/aria-current="?page/g) || []).length, 1);
  if (copy.navigation.includes('home'))
    assert.match(header, /<a href="?\/"? data-copy="?home"? aria-current="?page/);
  assert.match(home, /<summary>[\s\S]*?data-copy="?filter"?[\s\S]*?<\/summary>/);
  const entries = home.match(/<article class="?home-entry\b[\s\S]*?<\/article>/g) || [];
  assert.doesNotMatch(home, /cover-entry|cover-duration/);
  const banners = home.match(/<img class="?home-banner\b[^>]*>/g) || [];
  assert.equal(banners.length, copy.banner === 'none' ? 0 : 1);
  if (banners.length) {
    const banner = banners[0];
    assert.match(banner, /src="?\/edition\/[^" >]+\.webp/);
    assert.ok(banner.includes('/edition/' + copy.banner + '_'));
    assert.match(banner, /srcset="[^"]+ 768w, [^"]+ 1536w"/);
    assert.ok(home.indexOf(banner) < home.indexOf('<h1'));
    assert.doesNotMatch(banner, /\/posts\/|https?:\/\//);
    for (const file of banner.match(/\/edition\/[\w.-]+\.webp/g)) {
      assert.ok(fs.existsSync(path.join('public', file)), file);
    }
  }
  const links = entries.map((row, i) => {
    assert.doesNotMatch(row, /<img\b/);
    assert.equal(row.includes('data-older'), i >= 6);
    assert.equal(row.includes(' hidden'), i >= 6);
    assert.equal((row.match(/class="?entry-link/g) || []).length, 1);
    return row.match(/class="?entry-link"? href="?([^" >]+)/)[1];
  });
  assert.equal(new Set(links).size, links.length);
  assert.deepEqual(
    links,
    Array.from(archive.matchAll(/class="?writing-link"? href="?([^" >]+)/g), (m) => m[1])
  );
  assert.doesNotMatch(archive, /class="?feed-filter|home-banner|cover-entry/);
});

test('localized titles and summaries have a single place in each timeline view', (t) => {
  const copy = JSON.parse(fs.readFileSync('data/sitecopy.json', 'utf8'));
  if (copy.edition !== 'timeline') return t.skip('another theme is selected');
  const page = (dir) => fs.readFileSync(path.join('public', dir, 'index.html'), 'utf8');
  for (const dir of ['', 'archive']) {
    const view = page(dir);
    assert.doesNotMatch(view, /language-mark/);
    for (const { post } of listedPosts()) assert.match(view, new RegExp('hreflang="?' + post.language, 'i'));
  }
  const index = JSON.parse(fs.readFileSync('public/posts/index.json', 'utf8'));
  for (const { url, post, html } of listedPosts()) {
    assert.doesNotMatch(html, /class="?article-summary/);
    assert.match(html, /<meta name="?description"? content=/);
    const parts = post.title.split('：');
    if (parts.length === 2 && [...parts[1]].length <= 14) {
      assert.match(html, /<h1\b[^>]*><span class="?title-phrase/);
      for (const dir of ['', 'archive']) assert.match(page(dir), /class="?title-phrase/);
    }
    if (/^[\p{Letter}\p{Number} .，、。]+$/u.test(post.summary)) {
      assert.ok(index[url].includes(post.summary.replace(/\s+/g, ' ')), url);
    }
  }
  const papers = page('resume').match(/<section class="?papers[\s\S]+?<\/section>/)[0];
  const links = Array.from(papers.matchAll(/href="?([^" >]+)/g), (m) => m[1]);
  assert.ok(links.length);
  assert.equal(new Set(links).size, links.length);
});

test('the tag index groups public tags once and omits per-tag counters', () => {
  const copy = JSON.parse(fs.readFileSync('data/sitecopy.json', 'utf8'));
  const tags = fs.readFileSync('public/tags/index.html', 'utf8').match(/<main\b[\s\S]*?<\/main>/)[0];
  const links = Array.from(
    tags.matchAll(/<a href="?\/tags\/([^/]+)\/"? rel="?tag"?>(.*?)<\/a>/g),
    (m) => m[1]
  );
  const publicTags = new Set(listedPosts().flatMap(({ post }) => post.tags.map((tag) => tag.toLowerCase())));
  assert.equal(Boolean(links.length), Boolean(publicTags.size));
  assert.equal(new Set(links).size, links.length);
  assert.doesNotMatch(tags, /<span>\d+<\/span>/);
  if (copy.edition === 'timeline') {
    if (links.length) assert.match(tags, /group-(tech|notes|life)/);
  }
});

test('course resources and guestbook have one entry each and direct guestbook access', (t) => {
  const copy = JSON.parse(fs.readFileSync('data/sitecopy.json', 'utf8'));
  if (copy.edition !== 'timeline') return t.skip('another theme is selected');
  const read = (dir) => fs.readFileSync(path.join('public', dir, 'index.html'), 'utf8');
  const home = read('');
  for (const dest of ['resources', 'chat']) {
    const anchors = Array.from(home.matchAll(/<a\b[^>]*href="?\/(resources|chat)\/"?[^>]*>/g));
    assert.equal(anchors.filter((m) => m[1] === dest).length, 1, dest);
  }
  assert.equal(home.includes('class=course-resources'), !copy.navigation.includes('resources'));
  const footer = home.match(/<footer[\s\S]*?<\/footer>/)[0];
  assert.ok(!footer.includes('/resources/'));
  assert.equal(footer.includes('/chat/'), !copy.navigation.includes('guestbook'));
  const chat = read('chat');
  assert.doesNotMatch(chat.match(/<footer[\s\S]*?<\/footer>/)[0], /\/chat\//);
  assert.match(chat, /href="?mailto:/);
  assert.match(chat, /\/discussions\/\d+/);
  assert.match(chat, /class="?guestbook-thread"?><template><script [\s\S]*data-reactions-enabled="?0/);
  assert.doesNotMatch(chat, /<summary>Discussion/);
  assert.match(
    listedPosts()[0].html,
    /<details class="?comments-box"?><summary>Discussion<\/summary><template>/
  );
});

test('editing existing Markdown preserves draft state, time zone and disabled math', () => {
  const original =
    '+++\ntitle = "Notes"\ndate = "2026-05-10T08:30:00+08:00"\ndraft = false\nmath = false\ntitle_en = "Notes"\ntags = ["WASM"]\n+++\n\nBody';
  const post = C.parse(original);
  assert.equal(post.wasDraft, false);
  const output = C.parse(C.serialize(post, post.wasDraft));
  assert.equal(output.wasDraft, false);
  assert.equal(output.date, '2026-05-10T08:30:00+08:00');
  assert.equal(output.math, false);
  assert.equal(output.extraFrontmatter, 'title_en = "Notes"');
});

const disk = require('../static/js/studio-disk.js');
function fakeFolder() {
  let bytes;
  const file = {
    async getFile() {
      return new Blob([bytes]);
    },
    async createWritable() {
      return {
        async write(text) {
          bytes = text;
        },
        async close() {},
      };
    },
  };
  const folder = {
    name: 'posts',
    async getDirectoryHandle() {
      return {
        async getFileHandle(name, options) {
          assert.equal(name, 'index.md');
          if (bytes == null && !options?.create) throw new DOMException('missing', 'NotFoundError');
          return file;
        },
      };
    },
    change(value) {
      bytes = value;
    },
    read() {
      return bytes;
    },
  };
  return folder;
}
test('local article round trip and explicit visibility', async () => {
  const folder = fakeFolder(),
    d = doc();
  Object.assign(d, await disk.save(folder, d, false));
  const next = await disk.open(folder, d.slug);
  assert.equal(next.diskHash, d.diskHash);
  assert.equal(next.wasDraft, true);
  assert.equal(next.body.trim(), d.body.trim());
  next.title = '改过的标题';
  await disk.save(folder, next, true);
  assert.equal(C.parse(folder.read()).wasDraft, false);
  assert.equal(C.parse(folder.read()).title, next.title);
});
test('external edits, collisions and deletions block local writes', async () => {
  const folder = fakeFolder(),
    d = doc();
  const state = await disk.save(folder, d, false);
  await assert.rejects(disk.save(folder, d, false), /同名/);
  Object.assign(d, state);
  folder.change('another author');
  await assert.rejects(disk.save(folder, d, true), /改变/);
  assert.equal(folder.read(), 'another author');
  folder.change(undefined);
  await assert.rejects(disk.save(folder, d, true), /删除/);
  await assert.rejects(disk.save(folder, { ...d, slug: 'other/path' }, true), /一级/);
});
test('invalid dates fail and a new article is eligible from the start of its Shanghai date', () => {
  assert.throws(() => C.serialize({ ...doc(), date: '2026-02-30' }));
  assert.match(C.serialize(doc()), /T00:00:00\+08:00/);
});
test('review branches derive from the selected head, with no push to master', async (t) => {
  const calls = [];
  t.mock.method(global, 'fetch', async (url, options) => {
    calls.push({ url, options });
    return { ok: true, json: async () => ({ commit: { sha: 'abc123' } }) };
  });
  await C.createReviewBranch('fake-token', 'master', 'writing/demo');
  assert.match(calls[0].url, /branches\/master$/);
  assert.match(calls[1].url, /git\/refs$/);
  assert.deepEqual(JSON.parse(calls[1].options.body), { ref: 'refs/heads/writing/demo', sha: 'abc123' });
  await assert.rejects(C.createReviewBranch('fake-token', 'master', '../unsafe'));
  assert.equal(calls.length, 2);
});
test('admin summary only references declared fields', () => {
  const config = fs.readFileSync('static/admin/config.yml', 'utf8');
  const summary = config.match(/^ +summary: (.*)$/m)[1];
  for (const match of summary.matchAll(/{{(\w+)}}/g)) assert.ok(config.includes('name: ' + match[1] + ','));
});

test('opening a post from the preview uses the same revision check as a disk import', async () => {
  const folder = fakeFolder();
  const source = C.serialize(doc(), false).replaceAll('\n', '\r\n');
  folder.change(source);
  const draft = await disk.fromText('CaseSensitive', source);
  assert.equal(draft.diskPath, 'CaseSensitive');
  assert.equal(draft.diskHash, (await disk.open(folder, 'CaseSensitive')).diskHash);
  folder.change('newer edit');
  await assert.rejects(disk.save(folder, draft, true), /改变/);
  assert.equal(folder.read(), 'newer edit');
});

test('disk edits can follow a matching GitHub revision without overwriting changes', async (t) => {
  const source = C.serialize(doc(), false);
  const local = await disk.fromText('CaseSensitive', source.replaceAll('\n', '\r\n'));
  local.body += 'An edit';
  let remote = source,
    writes = [];
  t.mock.method(global, 'fetch', async (url, options) => {
    if (options.method === 'PUT') writes.push(JSON.parse(options.body));
    return { ok: true, json: async () => ({ sha: 'original', content: C.utf8base64(remote) }) };
  });
  await C.publish('test', 'master', local, true);
  assert.equal(writes[0].sha, 'original');
  assert.match(C.fromBase64(writes[0].content), /An edit/);
  remote += 'Someone else edited this';
  await assert.rejects(C.publish('test', 'master', local, true), /版本已变化/);
  remote = source;
  await assert.rejects(C.publish('test', 'master', { ...local, slug: 'Other' }, true), /版本已变化/);
  assert.equal(writes.length, 1);
});

test('editing static pages preserves TOML, Markdown and line endings', () => {
  for (const name of ['about', 'resume', 'resources', 'chat']) {
    const source = fs.readFileSync('content/' + name + '.md', 'utf8');
    for (const eol of ['\n', '\r\n']) {
      const original = source.replace(/\r?\n/g, eol);
      const { header, body } = editor.splitPage(original);
      assert.equal(editor.formatPage(header, body), original);
      assert.equal(editor.formatPage(header, 'Line one\n下一行'), header + 'Line one' + eol + '下一行');
    }
  }
  assert.throws(() => editor.splitPage('No front matter'), /格式/);
});

test('site editing rejects unrelated files and stale copies before opening a writable stream', async () => {
  const original = editor.canonicalSettings({ brand: 'journal', navigation: ['tags', 'about'] });
  const changed = editor.canonicalSettings({ brand: 'notes', navigation: ['about', 'tags'] });
  let writes = 0,
    closed = false;
  let text = original;
  const handle = {
    name: 'about.md',
    getFile: async () => ({ text: async () => text }),
    createWritable: async () => {
      writes++;
      return {
        write: async (contents) => {
          text = contents;
        },
        close: async () => {
          closed = true;
        },
      };
    },
  };
  await assert.rejects(editor.writeSiteFile(handle, 'sitecopy.json', original, changed), /原文件/);
  handle.name = 'sitecopy.json';
  text = editor.canonicalSettings({ brand: 'journal', navigation: ['about', 'tags'] });
  await assert.rejects(editor.writeSiteFile(handle, 'sitecopy.json', original, changed), /未覆盖/);
  assert.equal(writes, 0);
  text = JSON.stringify({ navigation: ['tags', 'about'], brand: 'journal' });
  await editor.writeSiteFile(handle, 'sitecopy.json', original, changed);
  assert.equal(text, changed);
  assert.equal(writes, 1);
  assert.ok(closed);
});
