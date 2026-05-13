# Data Visualization Projects

三个独立的数据可视化项目，涵盖游戏文化展示、全球健康数据分析和人格心理学可视化。

---

## Ace Attorney · 逆转裁判游戏介绍页

一个《逆转裁判》系列的沉浸式介绍页面，纯 HTML + CSS 构建。

- **翻面卡片动画** — 9 位核心角色，hover 翻转显示详情
- **信息架构清晰** — 游戏简介 → 角色介绍 → 玩法系统 → 历代案件 → 新闻速览 → 留言板
- **响应式布局**，零依赖，浏览器直接打开即用

```
ace-attorney-intro/
```

## Global Suicide Dashboard · 全球自杀率多维分析

基于 D3.js v7 构建的交互式可视化仪表盘，探索 1985–2015 年全球自杀率数据在代际、性别、年龄、地理和经济维度的分布。

| 图表 | 说明 |
|------|------|
| 世界地图热力图 | 各国自杀率渐变着色，点击国家下钻查看该国的性别年龄结构与平行坐标数据 |
| 背靠背柱状图 | 性别 × 年龄组占比对比，hover 展示男女比率 |
| 代际流图 | 六代人（Greatest → Gen Z）自杀率随时间涨落的 streamgraph |
| 平行坐标图 | 自杀率 / 年龄 / GDP / HDI 四维关联分析，支持刷选过滤 |
| 年度趋势线 | 点击年份切换全部图表至该年截面数据 |

```
cd global-suicide-dashboard
npm install
npm start
```

## MBTI Globe · 16 型人格可视化

D3.js 驱动的 MBTI 人格数据双屏叙事页面。

- **全球分布地球** — D3 geo 投影 + 交互式 globe，展示各人格类型的地理分布
- **人格词云** — 16 种 MBTI 类型的关键词词云，探索每种人格的核心特质

```
cd mbti-visualization
npm install
npm start
```

---

Built with HTML/CSS, D3.js, Vite.
