/* A folder is held only for this tab. Never silently overwrite another editor's changes. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./studio-core.js'));
  else root.StudioDisk = factory(root.StudioCore);
})(globalThis, (C) => {
  async function lookup(dir, name) {
    try {
      return await dir.getFileHandle(name);
    } catch (e) {
      if (e.name !== 'NotFoundError') throw e;
    }
  }
  async function list(folder) {
    const posts = [];
    for await (const [slug, dir] of folder.entries()) {
      if (dir.kind !== 'directory') continue;
      const file = await lookup(dir, 'index.md');
      if (!file) continue;
      const header = await (await file.getFile()).slice(0, 4096).text();
      posts.push({ slug, title: header.match(/^title\s*=\s*["'](.+)["']\s*$/m)?.[1] || slug });
    }
    return posts;
  }
  async function open(folder, slug) {
    const dir = await folder.getDirectoryHandle(slug);
    const file = await (await dir.getFileHandle('index.md')).getFile();
    return fromText(slug, await file.text());
  }
  async function fromText(slug, text) {
    const draft = C.parse(text, slug + '.md');
    return {
      ...draft,
      slug,
      diskPath: slug,
      diskHash: await C.digest(text),
      diskBase: await C.revisionHash(text),
    };
  }
  async function save(folder, draft, live) {
    const text = C.serialize(draft, !live);
    if (draft.slug.includes('/')) throw new Error('本机写入仅支持 posts 下的一级文章目录。');
    if (folder.name !== 'posts') throw new Error('请选择 content/posts 文件夹。');
    const dir = await folder.getDirectoryHandle(draft.slug, { create: !draft.diskHash });
    let handle = await lookup(dir, 'index.md');
    if (handle) {
      if (
        draft.diskPath !== draft.slug ||
        !draft.diskHash ||
        (await C.digest(await (await handle.getFile()).text())) !== draft.diskHash
      )
        throw new Error('本机已有同名文件或文件已改变。请重新打开该文件并合并修改，原文未覆盖。');
    } else {
      if (draft.diskHash) throw new Error('原文件已移动或删除，请重新打开。');
      handle = await dir.getFileHandle('index.md', { create: true });
    }
    const stream = await handle.createWritable();
    await stream.write(text);
    await stream.close();
    return { diskPath: draft.slug, diskHash: await C.digest(text), diskLive: live };
  }
  return { list, open, fromText, save };
});
