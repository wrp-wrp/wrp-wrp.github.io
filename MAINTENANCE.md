# 维护手册（MAINTENANCE）

## 1. 发布状态

[线上写作室](https://wrp-wrp.github.io/studio/) 的「发布」会提交到 master 并触发[博客工作流](.github/workflows/hugo.yml)。写作室轮询线上 /studio/index.json，核对文章源文件的 SHA-256 后显示「已上线」。构建失败时先检查[运行记录](https://github.com/wrp-wrp/wrp-wrp.github.io/actions/workflows/hugo.yml)。

## 2. 本地检查

[写作速查](QUICKSTART.md) 介绍了浏览器草稿、写回本机、GitHub 分支协作和图片管理。命令行预览使用 Hugo Extended 0.152.2。Windows 双击直达写作室另用 Node 24，完整检查还需要 npm。当前页面直接使用 layouts 下的模板，不需要旧主题子模块。

在干净的检出目录中执行下列命令，避免上一次的静态产物混入打包结果。

```sh
hugo --minify
node --test scripts/studio.test.cjs
npm --prefix tools/cms ci --no-audit --no-fund
npm --prefix tools/cms run build
```

用 start-writing.cmd 或 start-blog.cmd 启动后，确认站内选文可以按原目录大小写读取文章。只有绑定本机、以 localhost 或 127.0.0.1 为 baseURL 的 Hugo 预览需要提供原稿。生产构建不生成 /studio/source/。不要把本机预览服务暴露到公网。

先运行 Hugo，再打包旧后台。只运行 Hugo 会将 /admin/ 重置为固定版本的 CDN 入口。新写作室 /studio/ 的 Markdown、过滤库和公式资源均在本地。public/ 为构建产物，不加入 Git。

## 3. 恢复后的流程

1. 检查工作流状态，核对分支和最近一次成功部署的提交。
2. 目标为 master 的 PR 会构建、运行测试并上传五天有效的预览包。下载后从解压根目录提供 HTTP 访问，检查首页、简历、文章、搜索和写作室。仅 master 的推送或针对 master 的手动运行会部署。
3. 模板缓存 Hugo 图片和完整 CMS 包。修改图片或后台源文件会更新缓存键。确认部署步骤成功，再访问线上文章链接，核对正文和 RSS。
4. 若上线异常，优先回滚引入问题的提交并重新构建。

## 4. 常用排错命令

查看最近 5 次 CI：

```bash
gh run list --limit 5
```

查看某次失败的日志：

```bash
gh run view <run-id> --log-failed | tail -80
```

实时跟踪当前 push 的 run：

```bash
gh run watch
```

## 5. 已知问题与处置

### 5.1 Hugo 模板报 "wrong type for value; expected int; got int64"

- 现象：CI Build with Hugo 步骤失败，错误指向 `layouts/_default/home.html`，行内有 `AddDate` / `seq`。
- 原因：Hugo 较新版本里 `seq` 产出的值是 `int64`，但 `time.Time.AddDate` 要求 `int`。
- 修法：把进入 `AddDate` 的参数都用 `int` 包裹。例如：

  ```go-html-template
  {{ range seq 11 -1 0 }}
      {{ $offset := int . }}
      {{ $month := $now.AddDate 0 (int (mul -1 $offset)) 0 }}
  ```

- 历史：commit `fb83792` 修复过同一处。如果再次撞到，先在本地 `hugo --minify` 复现，再加 `int` 转换。

### 5.2 写作室出现保存错误

先保留页面并导出 Markdown 或备份 JSON。检查浏览器存储空间和隐私设置。写入本机只在支持目录访问的浏览器中提供。换用其他网址或端口无法看到原浏览器草稿。

### 5.3 推送成功但网站没更新

先检查 master 是否包含提交，最后对照 Actions 中部署步骤的 SHA 和文章日期。GitHub 仓库草稿、未来日期的文章和未合并分支不会自动出现在公开列表中。

### 5.4 草稿混进了线上

- 现象：本地能看到的 WIP 文章上线了。
- 原因：`scripts/blog-workflow.sh serve` 默认 **不** 含草稿，但 `publish` 走的是 `hugo --minify`，**不会** 跳过 `draft = false` 的文章 — 真正的草稿请显式写 `draft = true`。
- 修法：

  ```bash
  scripts/blog-workflow.sh draftify <slug>     # 标记为 draft = true
  scripts/blog-workflow.sh publish -m "..."    # 须在重新部署成功后才从线上消失
  ```

- 想"对外可达 URL 但不出现在首页/列表"，用 `hidden = true`，不要用 `draft`。

### 5.5 想紧急把某篇下线

- 软下线（保留文件，不在列表显示，URL 仍可访问）：

  ```bash
  scripts/blog-workflow.sh hide <slug>
  scripts/blog-workflow.sh publish -m "hide: <slug>"
  ```

- 硬下线（彻底从站点消失）：

  ```bash
  scripts/blog-workflow.sh draftify <slug>
  scripts/blog-workflow.sh publish -m "draftify: <slug>"
  ```

### 5.6 正文搜索无结果

Hugo 在构建时生成 /posts/index.json，打开 Archive 搜索框后才加载。归档列表只显示标题、日期和阅读时间，摘要仍可通过索引搜索。请求失败时仍可搜索标题和标签。检查浏览器提示和当前筛选项。

## 6. 配置改动小贴士

- 博客文案、简历简介、显示名称、全站导航顺序和可见性在 `data/sitecopy.json`。写作室的「主页与导航」可直接编辑。固定的站内路径见 `layouts/partials/nav-paths.html`。
- 网站描述、联系方式和头像路径在 `hugo.toml`。论文作者与链接单独维护。
- 本机写作室另外读取 `content/about.md`、`resume.md`、`resources.md`、`chat.md`。正式构建不输出 `/studio/pages/`。
- 风景横幅模板使用站内的 Inter 和 Noto Sans SC 可变字体，首页、归档和标签页的文章标题和年份使用 Source Serif 4、Noto Serif SC。山水插图在 `assets/edition/lake.svg`。中文先加载标题常用字形（约 106 KB），有其他汉字时再加载阅读字形（约 298 KB），其余字形由系统字体补足。字体及许可在 `static/vendor/`，后续写作无需重新构建字库。其他首页模板仍可用 Source Serif 4、Source Sans 3 和 Noto Serif SC。
- 博客首页由 `layouts/_default/home.html` 调用各版式模板。风景横幅模板（`timeline`）在 `layouts/partials/home-timeline.html` 中显示固定的站点横幅和最多六篇近作。筛选时可查看所有公开文章。每篇文章由 `home-entry.html` 输出一次，横幅由 `home-banner.html` 生成 768 和 1536 像素两档 WebP。将横幅原图放在 `assets/edition/<id>.jpg`，在 `data/homecovers.toml` 的 `[[banners]]` 里登记名称、作者和出处。在本机写作室选择图片后，`data/sitecopy.json` 的 `banner` 保存所选图片的 ID，`none` 代表隐藏。文章配图仍由 `home-cover.html` 选择。其他首页版式使用最新八篇。归档与标签详情使用 `layouts/partials/writing-list.html` 按年列出文章。栏目页共用 `layouts/partials/writing-head.html`。首页专用的筛选样式和脚本在 `assets/css/timeline.css` 和 `assets/js/timeline.js`。简历由 `layouts/_default/resume.html` 展示姓名、联系方式、可选简介、论文和 `content/resume.md` 正文。简历和 About 与博客共用顶栏。风景横幅模板的全站字号、字体、版心和主题样式在 `assets/css/folio.css`，明暗选择统一用 `journal.timeline.theme` 保存。
- 简历中的论文按 `data/publications.toml` 的顺序展示，标题、作者、会议、状态及 Paper / Code 链接都在这里维护。旧书签 `/#publications` 在浏览器中跳转到 `/resume/#publications`。
- 列表/详情/部分组件：`layouts/`、`assets/css/journal.css`、`assets/css/studio.css`
- 自定义 shortcode（如 `gallery`）：`layouts/shortcodes/`
- 静态资源（直接拷贝到根的文件，例如 `favicon.ico`、`images/`）：`static/`

每改完一处，养成习惯：

```bash
scripts/blog-workflow.sh serve     # 本地确认
scripts/blog-workflow.sh publish -m "feat/fix/style: ..."
```

## 7. 备份与恢复

浏览器草稿和未推送的文件需要单独备份。仓库中的主要文件包括

- `content/`（文章 + 图片）
- `hugo.toml`、`layouts/`、`assets/`、`static/`（配置 + 模板 + 资源）
- `archetypes/`（新文章模板）

换设备时克隆仓库并恢复 JSON 备份。

## 8. 紧急回滚

如果一次发布把站点搞挂了，又一时定位不到：

```bash
git revert HEAD            # 回滚最近一次提交（保留历史）
git push origin master     # 触发新部署
```

或者回到某个已知好的 commit：

```bash
git revert --no-commit <bad-commit>..HEAD
git commit -m "revert: rollback to <good-commit>"
git push origin master
```

避免 `git reset --hard + push --force`，那会丢历史。
