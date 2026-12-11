# 三套组件库的试样

同一张工艺设计页（项目「两段加氢」），分别用 Fluent UI 2、Blueprint、Carbon 的真组件拼，给用户挑组件库用（2026-12-12）。不是软件里的代码。

- 组件库是打开页面时从 esm.sh / unpkg 现拿的，**要联网**；软件本身没有装这些包。
- 设备图用的是 `web/public/design/` 里的图，所以要通过 web 的开发服务器看：把这个文件夹拷到 `web/public/_libs/`（已经写进 .gitignore），开发服务器开着时打开 `http://localhost:5173/_libs/index.html`。
- 只拼了外观和最基本的点按（切标签页、开关工艺区、展开树），没有接 Runtime。
