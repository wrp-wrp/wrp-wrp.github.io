# 写作速查（QUICKSTART）

## 在线写作

收藏[线上写作室](https://wrp-wrp.github.io/studio/)。公开导航里没有写作入口。无需启动本机服务，打开网页就可以起草，手机上点保存状态旁的按钮可展开草稿列表。

1. 点「新建」，填标题和正文。需要时展开「文章设置」调整分类、标签、日期和文章目录。点「预览」或「分栏」检查排版。
2. 点「发布」。首次连接时点「创建专用令牌」，在 GitHub 选择 Only select repositories，只勾选 wrp-wrp.github.io，授予 Contents 的 Read and write。复制令牌到写作室，点「连接并发布」。令牌只在当前页面内存中使用，刷新或换设备后需要重新连接。不要把令牌写入正文或仓库。
3. 已连接时点「发布」会直接将文章写入 master。[GitHub Actions](https://github.com/wrp-wrp/wrp-wrp.github.io/actions/workflows/hugo.yml) 自动构建博客。看到「已上线」后点「查看文章」。暂时没有确认时先检查部署进度，无需重复发布。
4. 改旧文章用「打开仓库文章」，保存前会核对仓库版本。要审稿或提交公开的仓库草稿，请使用侧栏「协作与仓库草稿」。

未发布的本地草稿只保存在当前浏览器、当前网址。换设备或从本机预览迁移到线上，可通过「备份与恢复」导出再导入。提交到这个公开仓库的草稿和分支，其他人也可以阅读。

## 本机写作与预览

1. Windows 双击根目录的 **start-writing.cmd**，直达[本机写作室](http://127.0.0.1:1313/studio/)。启动器会复用本机预览，第一次启动的窗口可以在写完后关闭。macOS、Linux 或只有 Hugo 时，启动命令见 [README](README.md)。
2. 输入标题和正文。停笔约 250 毫秒后自动保存到这个浏览器。按 Ctrl/Cmd + S 立即保存，分栏模式会在输入后约 110 毫秒安排预览，长文实际渲染时间另计。手机上的草稿面板默认收起，点保存状态旁的图标展开。
3. 需要时展开「文章设置」，填写摘要、标签、分类，或调整日期和文章目录。新文章默认使用自动生成的英文目录。已有文件的路径锁定，避免改动旧链接。
4. 只想留在本机就使用「写入本机」，选仓库下的 **content/posts** 文件夹。新稿默认以草稿写入，勾选「下次构建时收录这篇文章」才写入 draft = false。写回后手动刷新博客。要修改现有文件，请从「打开本机文章」进入，编辑器会先核对原文件内容。浏览器不支持选择目录时可用「导出」下载 Markdown 草稿。
5. 隐私内容请留在本机。浏览器草稿不会自动跨设备同步，清空站点数据会丢失。通过侧栏「备份与恢复」保存 JSON，恢复时会新建副本。单篇导入支持普通 Markdown 或 TOML 前言，YAML 需要先转换。新图请先放入文章目录，写作室图片按钮只插入链接。渲染 Hugo 短代码及复杂公式时，以 Hugo 文章页为准。

## 分别编辑博客和简历

1. 启动后点写作室顶部的「主页与导航」，也可收藏[直达链接](http://127.0.0.1:1313/studio/#site)。
2. 「博客」可改站名、可选副标题和栏目文字。「[简历](http://127.0.0.1:1313/studio/#resume)」可改链接文字，顶部两段简介选填，留空时隐藏。点右侧预览中的可编辑文字，可定位到对应输入框。
3. 「选项卡」可勾选全站导航入口、改名或调整顺序。简历及关于页面的 Publications 和 About 与这里的名称同步。当前顶栏保留 Home、Archive、Tags 和 Resume。风景横幅模板把未勾选的 Resources 放在 [Notes](http://127.0.0.1:1313/?category=course) 下，Guestbook 放在博客页脚。重新勾选后，入口移回顶部。所有原网址仍可访问。
4. 「页面正文」在本机预览时可用。可从「简历」点「编辑简历正文」，或选择 About、简历、资源页或留言板后修改 Markdown，文件头仍然保留。
5. 每个文件的草稿独立保存在当前浏览器，和文章草稿分开。左下角标明当前文件。要放弃这份草稿，点「恢复原文」再确认。点「写入本机」时选择左下角所示的原文件。选错文件名或原文已被修改会停止写入。不支持写入的浏览器可用「导出文件」下载当前版本。
6. 博客设置、简历简介和导航共用 data/sitecopy.json。简历正文单独写入 content/resume.md，其他页面各有自己的 Markdown 文件。两处都有改动时，需要分别写入。保存后刷新网页，按原流程使用 Git 提交和审阅。写入本机不会自动推送或上线。

## 试用和选择首页模板

打开[本机对比页](http://127.0.0.1:1313/?preview=timeline)，从顶部切换风景横幅、图文杂志、山水手记、封面画廊和原版列表。切换只影响当前预览，点 × 回到默认首页。正式构建只显示选中的版式。

「风景横幅」在首页显示一张固定风景照，下面列出最近六篇公开文章。发文章或使用筛选时，封面保持不变。打开[本机写作室](http://127.0.0.1:1313/studio/#site)的「博客」面板，在「首页封面」中选「晨雾湖光」「落日群山」或「不显示封面」。点预览图也可以直接定位到选项。

「图文杂志」和「封面画廊」仍可使用各篇文章的配图。在文章目录放入 `cover.jpg`、`cover.png` 或 `cover.webp`，也可在文章头部用 `cover = "照片文件名.jpg"` 指定同目录的图片。没有指定时，先查看 `data/homecovers.toml` 中的配置，再使用站内插画。

点 Filter 或文章旁的分类可以筛选全部公开文章。Tech、Notes 和 Life 分别对应技术、笔记和生活。English only 按正文语言筛选，可与分类同时使用。筛选条件会保留在网址里，点 Home 回到封面。Archive 按年归档，可搜索全文、按语言和标签筛选。Tags 列出标签，Resume 进入独立简历。移除顶部 Archive 后，首页下方会显示 Search archive。右上角切换明暗模式，各页共用该设置。

想更换默认首页，在[本机写作室](http://127.0.0.1:1313/studio/#site)的「博客」中选择「首页模板」，检查预览后点「写入本机」，选中 `data/sitecopy.json`。刷新首页即可查看。简历和文章正文保持独立。

杂志和画廊会自动取文章目录中的 `cover.jpg`、`cover.png` 或 `cover.webp`，也可以在文章文件头指定 `cover = "照片文件名.jpg"`。未设置封面时会使用 `data/homecovers.toml` 中的对应项或默认插图。手记版不要求文章配图。

## 直接从页面修改文章

- 点击写作室顶部的「站内选文」，在归档中搜索，打开文章后点 **Edit post**。回到编辑器前会保存当前草稿。**Back to Studio** 返回编辑器，**Exit** 关闭选文模式。
- 写作室优先恢复同一来源的浏览器草稿。本机预览从本地读取原稿，不需要登录。写回源文件仍需授权选择 content/posts。需要重新读原文件时点「打开本机文章」。
- 线上选文默认从 GitHub 的 master 读取。该页面是静态编辑器，任何知道地址的人都可以打开。写权限由仓库控制，令牌只存在当前页面内存中，离开后需重新连接。浏览器草稿不会自动同步到其他设备。
- 本机原稿与 GitHub 同路径版本相同才允许直接更新已有文章。其他人改动过文件时，先导出当前草稿，再从「打开仓库文章」读入最新版本并合并。提交时仍会核对远端版本。

## 与他人一起改稿

- 从「打开仓库文章」读取 master 上的文件，公开仓库无需登录就能读取。可选「另开一份仓库版本」对照新版本。要读其他分支，请先连接 GitHub 并填写分支名。
- 点击「协作与仓库草稿」进入提交设置。使用只授权这个仓库 Contents 读写的令牌，刷新页面后需重新连接。确认窗口会显示具体分支和文件路径。
- 需要审阅时，连接 master，勾选「新建协作分支」，检查收录状态后确认提交。再点击生成的 GitHub 比较链接，由你确认发起 PR。之后的修改可继续提交到同一个分支。改动不会自动合并。
- 版本不一致时会停止写入。先导出自己的稿件，再打开最新版本，合并后重新提交。通过本机文件和 GitHub 编辑同一篇文章时，请选一个作为写入来源，避免两条路径同时改稿。
- **公开仓库的所有分支都能被他人读取，draft = true 只控制 Hugo 构建。** 勾选收录后，未来日期要等日期到达再构建。部署进度和回滚见 [维护手册](MAINTENANCE.md)。

## 继续使用命令行

在仓库根目录执行。下列脚本适合 macOS、Linux 和 Git Bash。

> 推荐先把 `bin/` 加到 PATH，这样可以直接 `blog new ...`：
>
> ```bash
> echo 'export PATH="$HOME/Github-local/wrp-wrp.github.io/bin:$PATH"' >> ~/.zshrc
> source ~/.zshrc
> ```
>
> 下面命令统一用 `blog` 写。也可以用全路径 `scripts/blog-workflow.sh ...`。

## 1. 新建一篇文章

```bash
blog new my-slug
```

文件会创建在 `content/posts/my-slug/index.md`，并**自动用 Typora 打开**（如果装了的话；否则尝试 iA Writer / Obsidian；都没有就不打开）。`slug` 用英文小写 + 连字符。

要换编辑器，设置环境变量：

```bash
export BLOG_EDITOR='open -a "iA Writer"'   # 或 'open -a Obsidian'
```

文章 front matter（`+++ ... +++`）默认长这样：

```toml
+++
date = '2026-05-09T22:00:00+08:00'
draft = false
math = true
title = 'My Slug'
contentLanguage = 'zh-CN'
+++
```

可选字段（按需添加）：

| 字段 | 作用 |
|---|---|
| `tags = ["ANNS", "DB"]` | 标签，供 Archive 筛选和 Tags 浏览 |
| `contentLanguage = 'zh-CN'` | 中文正文（新文章默认）；英文正文改为 `'en'` |
| `summary = "一句话摘要"` | 与正文同语言的摘要，用于归档和文章页 |
| `summary_en = "..."` | 备用英文摘要，不覆盖 `summary` |
| `title_en = "..."` | 备用英文标题，不覆盖 `title` |
| `hidden = true` | 不在首页/列表显示，但 URL 可访问 |
| `draft = true` | 完全不构建，本地 `serve --drafts` 才能看到 |

标题和摘要使用正文的语言。首页混排中英文文章，`/archive/` 的 `All / Chinese / English` 可以筛选正文语言；英文标题或摘要不代表有英文全文。现有文章链接不变。

## 2. 本地预览

```bash
scripts/blog-workflow.sh serve
```

浏览器打开 `http://localhost:1313/`。改 markdown 会自动热重载。

要看草稿/未来日期：

```bash
scripts/blog-workflow.sh serve --drafts      # 含 draft = true
scripts/blog-workflow.sh serve --all         # 含草稿 + 未来日期
```

## 3. 插图片

把图片直接放进文章目录（page bundle）：

```text
content/posts/my-slug/
  index.md
  cover.png
  fig-1.png
```

Markdown 里相对路径引用：

```md
![架构示意](fig-1.png)
```

需要图库（多图网格 + 灯箱）时用 shortcode（详见 `GALLERY_WORKFLOW.md`）：

```md
{{< gallery title="实验截图" columns="3" captions="true" >}}
```

## 4. 构建并推送

```bash
blog publish -m "blog: add my-slug"
```

脚本会构建并暂存白名单中的改动，提交后推送到当前分支。执行前用 git status 检查暂存区和工作目录，确保没有无关文件。推送到 master 会自动部署。

## 5. 在手机上写（Sveltia CMS）

仓库已经内置了一个网页 admin 面板，访问：

> <https://wrp-wrp.github.io/admin/>

### 首次配置

Sveltia CMS 用 GitHub 直连，第一次打开会要求授权：

1. 在 Safari/Chrome 打开 `/admin/`
2. 点 **Sign in with GitHub**（推荐用 Personal Access Token 方式，最简单）
   - 生成 fine-grained PAT：<https://github.com/settings/tokens?type=beta>
   - 仓库选 `wrp-wrp/wrp-wrp.github.io`，权限给 **Contents: Read and write** + **Metadata: Read**
   - 把 token 粘进 Sveltia
3. 选 "文章" 集合 → "+ New" → 填写表单 → 点 Publish

提交会直接写入 master，不会自动上线。建议用写作室处理需要审阅的稿件。

### 字段说明（CMS 面板里能看到的）

- 标题 / 英文标题（可选）
- 正文语言 — 默认中文，写英文时选 English
- 日期（默认当前时间）
- 摘要 / 英文摘要
- 标签、分类
- 启用数学公式 (KaTeX) — 默认开
- 草稿 — 勾上就不部署
- 隐藏 — URL 可访问但不出现在列表
- 正文 — markdown 编辑器，所见即所得

上传图片时检查文章目录中的文件和图片引用是否一起提交。

## 速查表

```bash
blog new <slug>          # 新建文章 + 打开 Typora
blog serve               # 本地预览
blog serve --drafts      # 预览含草稿
blog publish -m "msg"    # 构建并推送
blog drafts              # 列出所有 draft = true 的文章
blog inbox "想法"        # 把灵感丢进 inbox.md
blog hide <slug>         # 隐藏一篇文章（不在列表里出现）
blog unhide <slug>       # 取消隐藏
```

手机：直接打开 <https://wrp-wrp.github.io/admin/>。

完整命令见 `blog help`。流程化写作建议见 `WRITING_WORKFLOW.md`。
出问题时看 `MAINTENANCE.md`。
