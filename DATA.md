# 来源与署名

Timefall 的晴雨场景、点阵地图、图表与多语言界面基于 [Dokoyamo-Lisa/Meridian](https://github.com/Dokoyamo-Lisa/Meridian/tree/ab0adf81173b30f1f04121bb2b82879a587dcccd) 的 Stranding，以及 [Komari 版时间雨 v0.3.2](https://github.com/sanqixy-sudo/komari-theme-timefall/tree/v0.3.2)。移植版重写了接口、配置、城市索引、安装与发布流程。代码遵循 [GNU AGPL v3](LICENSE)，界面底部提供对应版本的源代码链接。随附场景和音频沿用原项目资源，其权利归各自权利人所有。

- 陆地掩码、海岸线和城镇记录使用 [Natural Earth 5.1.2](https://www.naturalearthdata.com/downloads/10m-cultural-vectors/10m-populated-places/) 的公共领域数据。区域近似坐标附 [Atlas 许可](public/assets/licenses/atlas-MIT.txt)。
- 补充城市点位源自 [GeoNames Gazetteer](https://www.geonames.org/)，由 [cities.json 1.1.67](https://www.npmjs.com/package/cities.json/v/1.1.67) 提供，遵循 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)。从原始数据按国家码及机房表别名筛选，保留经纬度和一级行政区代码，见 [补充坐标表](scripts/hosting-centres.json)。地名经合并、译名校对、坐标舍入和区域分包。部分同名地点有多个候选。
- [OpenCC.js](https://github.com/nk2028/opencc-js) 仅用于生成简繁译名。浏览器在需要时读取本地分包，无需第三方地图密钥。

地名分包随源码提交。维护时可编辑 [机房表](scripts/hosting-cities.txt)，执行 `node --experimental-strip-types scripts/build-city-names.mjs`。可传入本地 `ne_10m_populated_places.zip` 路径，脚本会核对 SHA-256。
