# 写作后台构建

仅供本机维护的旧后台 `/admin/` 使用 Sveltia CMS 的 npm 版本，由 Vite 打包到 `public/admin/`。
编辑器、字体、翻译和延迟加载的库由本站提供，避免打开页面时依赖 UNPKG/jsDelivr。
GitHub 登录、读取文章与提交仍然需要连接 GitHub API。

构建顺序：先运行 Hugo，再运行下列命令（Node 22.12 或以上）：

```sh
npm --prefix tools/cms ci --no-audit --no-fund
npm --prefix tools/cms run build
```

`static/admin/config.yml` 是唯一的内容配置。构建不会改动它，也不改变文章、登录域名或博客主题。
仅在独立的本机测试目录打包旧后台。生产部署不运行此步骤，包含旧后台的 public/ 会被发布检查拦截。

依赖版本在 `package.json` 中固定。升级时更新版本，运行完整构建，再检查登录、中文界面、文章编辑、图片上传及草稿恢复。
升级依赖时同步提交 package-lock.json。

验证脚本检查生成文件和配置完整性，不代替真实浏览器里的登录及发布测试。
