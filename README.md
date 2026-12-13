# wrp-wrp.github.io

启动本机预览后打开[本机写作室](http://127.0.0.1:1313/studio/)即可写文章。连接 GitHub 后，点「发布」会提交到 master 并触发网站更新。[首次使用说明](QUICKSTART.md#本机写作与发布) · [部署进度](https://github.com/wrp-wrp/wrp-wrp.github.io/actions/workflows/hugo.yml)

## 本机预览与页面设置

Windows 双击 [start-writing.cmd](start-writing.cmd) 直达[写作室](http://127.0.0.1:1313/studio/)，双击 [start-blog.cmd](start-blog.cmd) 打开[首页](http://127.0.0.1:1313/)。两个入口共用一个预览。首次启动保留命令窗口，写完按 Ctrl+C 即可停止。启动器使用 Node.js 24 和 Hugo Extended 0.152.2，无需安装 npm 依赖。

打开[博客设置](http://127.0.0.1:1313/studio/#site)可以改首页文案、选择博客顶部栏目并调整顺序。[简历设置](http://127.0.0.1:1313/studio/#resume)可改个人简介和联系链接的文字。本地还可编辑 About、简历、资源和留言板的正文。界面会在浏览器中保留草稿。要修改源文件，使用「写入本机」。

首页有一张独立的风景横幅，下面最多列六篇近作。在博客设置里可以更换或隐藏横幅。点 Filter 或文章旁的分类可以筛选全部公开文章。[切换预览](http://127.0.0.1:1313/?preview=timeline)可比较其他版式。[英文简历](http://127.0.0.1:1313/resume/)单独成页，与博客共用导航和明暗设置，可打印或保存为 PDF。访问[归档](http://127.0.0.1:1313/archive/)可按语言、标签和正文筛选。公开导航不显示写作入口。在其他系统上或仅安装了 Hugo 时，运行下方命令，再打开写作室链接。

```sh
hugo server --bind 127.0.0.1 --port 1313 --baseURL http://127.0.0.1:1313/ --disableLiveReload --disableFastRender --renderToMemory
```

写作室内预览随输入更新，写回本机文件后刷新博客页即可。浏览器草稿跟随当前网址，固定用 127.0.0.1 和同一端口，换设备前导出备份。

线上地址为 <https://wrp-wrp.github.io/>。

## 文档导航

按使用频率排序：

| 何时看 | 文档 |
|---|---|
| 日常写一篇文章 | [`QUICKSTART.md`](QUICKSTART.md) — 写作室、协作与命令行 |
| 站点挂了 / CI 失败 / 想改配置 | [`MAINTENANCE.md`](MAINTENANCE.md) — 维护与排错 |
| 想用更稳定的写作节奏 | [`WRITING_WORKFLOW.md`](WRITING_WORKFLOW.md) — 60 分钟单篇流程 |
| 完整命令参考 | [`BLOG_WORKFLOW.md`](BLOG_WORKFLOW.md) |
| 文章里要插图库 | [`GALLERY_WORKFLOW.md`](GALLERY_WORKFLOW.md) |

辅助脚本：[`scripts/blog-workflow.sh`](scripts/blog-workflow.sh)（`help` 查看全部命令）。
