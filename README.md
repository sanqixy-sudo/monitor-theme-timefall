# Timefall · 时间雨 | 极简探针 Monitor

**[在线预览](https://timefall.monitor-themes.pages.dev/)** · [Monitor 官方主题库](https://monitor-themes.pages.dev/) · [下载主题包](https://github.com/sanqixy-sudo/monitor-theme-timefall/releases/latest/download/theme.tar.gz)

![TIMEFALL · 雨天首页](preview.png)

Timefall 是一款为 [Monitor Hub](https://github.com/monitor-probe/monitor) 打造的《死亡搁浅》风格沉浸式监控主题。保留原面板和采集端，无需改服务、另部署前端或填写 API 地址。

## Timefall 的其他探针版本

- [Komari 版](https://github.com/sanqixy-sudo/komari-theme-timefall) 是 Timefall 最早发布的版本。通过「主题管理」上传 ZIP 安装，可查看 30 天可用率和多线路 Ping 历史。
- [CF-Server-Monitor 版](https://github.com/sanqixy-sudo/cf-server-monitor-theme-timefall) 在外观设置中填入 `dist` 分支地址即可预览，沿用现有 Worker 和 D1，支持分享单台服务器的详情链接。

## 安装

1. 在 Monitor 管理后台的「主题」中选择「从 GitHub 安装」。
2. 粘贴下面的仓库地址，安装后启用 **Timefall · 时间雨**。

```text
https://github.com/sanqixy-sudo/monitor-theme-timefall
```

也可以在 [Releases](https://github.com/sanqixy-sudo/monitor-theme-timefall/releases/latest) 下载 `theme.tar.gz` 并原样上传。请使用正式版附件，GitHub 自动生成的源码压缩包不能直接安装。切回原主题即可回退。适配基准为 Hub 1.6.0。旧版如果缺少主题配置、历史或探测任务接口，相应功能可能受限。

## Monitor 适配

- 使用 Hub 原有的公开页与管理员会话。按权限读取节点、WebSocket 快照、用量、月度限额、重置日和到期信息。流量单位遵循服务商配置的 1000 或 1024 进制。
- 三网卡片只在接近可视区后读取对应节点的探测记录，按任务名称识别电信、联通、移动。其余自定义线路可在详情中查看。可用性和历史范围取决于 Hub 保留的采样。
- 可用率按历史桶的有效分钟数估算，漏报也会影响结果。没有完整的 30 天记录时，概览显示当前在线率。全站历史请求限制并发，流量章节按需回填。
- 默认离线定位。可在主题设置开启「同步公开节点城市」。站长首次在前台确认后，浏览器会将公开节点的公网 IP 发给 ip.sb、ipwho.is、ipinfo.io 或 ipapi.co，预览确认后共享近似位置。共享缓存只包含节点 ID、城市、国家码、坐标及过期时间。站长打开页面时可刷新到期记录，周期为 30 天，关闭并清空可撤销共享。隐藏节点不参与查询。
- 安装包的 `theme.json` 包含主题配置。可在 Hub 后台设置，也可以在前台登录后选城。站点原有管理功能仍在 `/admin`。

## 画面与操作

- 首页有晴天山谷和时间雨海岸，支持节点连线进场、自动或手动切换天气、背景音乐、本地兜底与自定义歌单。浏览器限制自动播放时，可点底栏音乐按钮。
- 地图保留细点阵和聚合缩放。移动端可以按洲筛选、点国家平滑放大，再从列表进入节点。底栏可在概览、地图、流量、服务器之间切换。
- 服务器支持分组、搜索、状态筛选、排序、卡片与列表视图。历史图表支持多时间段、图形切换和联动读数。手机松手后读数保留 1 秒，滚动即收起。
- 界面支持简体中文、繁體中文和 English。站长登录原面板后返回首页，通过底栏调节图标或手机「更多」打开主题设置。设置表单使用中文。

## 城市定位

7,894 条坐标记录按地区加载，包含同名候选。主题根据地区和节点公开信息识别城市及机房代码，比如 `DMIT-LAX`、`DE-NBG-01`。能确认国家时，`US-01` 这类无城市线索的名称会保留国家近似位置。位置代表城市或网络出口，不能保证是机房物理地址。

站长可在节点详情中点「修改位置」，搜索城市、确认行政区或直接填经纬度，预览后保存。访客无需登录即可在公开站点看见已共享的位置。手动指定优先，可点「恢复自动」。共享位置属于公开主题设置，请勿填写敏感信息。将节点转为隐藏前，建议先清除公开位置。

## 截图

![全球点阵地图](docs/map.png)

![服务器总览](docs/servers.png)

<img src="docs/mobile.png" width="340" alt="移动端地图">

## 开发与许可

使用 Node.js 24 和 npm。执行 `npm ci` 后，可用 `npm run dev -- --open /?demo` 查看演示数据。在 `.env.local` 中设置 `VITE_API_TARGET` 可对接测试面板。运行 `npm test` 和 `npm run package` 进行测试与打包。开发时请使用独立测试站点。

本项目基于 [Meridian](https://github.com/Dokoyamo-Lisa/Meridian) 和 [Timefall for Komari](https://github.com/sanqixy-sudo/komari-theme-timefall) 移植，遵循 [AGPL-3.0](LICENSE)。地理数据和素材来源见 [DATA.md](DATA.md)。
