# Prism Drop — 上架与广告变现指南

这是一个 **零服务器成本、全球无语言门槛、开箱可上架** 的物理合成 H5 益智小游戏，内置了 **Endless（无尽模式）** 与 **Daily（全球每日挑战 + Emoji 分享卡）**，并已接好 **CrazyGames SDK v3、Poki SDK、Google H5 Ads / AdSense** 广告变现接口。

## 打包好的发布文件
运行 `./scripts/build_dist.sh` 后，会在 `dist/` 生成两个可直接上传的压缩包：
1. `dist/prism-drop-crazygames.zip` —— 已自动启用 CrazyGames SDK v3，直接上传 CrazyGames 开发者后台即可。
2. `dist/prism-drop-web.zip` —— 适合直接部署到 Cloudflare Pages / GitHub Pages / itch.io / Poki。

---

## 最快变现路径 1：上传 CrazyGames（推荐，平台自动导流 + 广告分成）
1. 注册开发者账号：访问 `https://developer.crazygames.com/`（免费注册）。
2. 新建游戏项目，名称填 **Prism Drop**，分类选 **Puzzle / Casual**。
3. 上传 `dist/prism-drop-crazygames.zip` 和封面图 `assets/cover-1280x720.png`。
4. 提交审核通过后，平台会自动推流量并播放插屏广告（重开时）+ 激励视频广告（玩家点 **Second Chance 复活** 或 **Refill Power-ups 补充道具** 时），收益直接按平台分成结算到你的收款账户。

## 最快变现路径 2：免费部署全球网站 + 挂 Google AdSense
1. 注册免费账号：**GitHub** + **Cloudflare Pages**（或直接拖入 `dist/prism-drop-web.zip` 到 Cloudflare Pages，0 元托管）。
2. 买一个便宜域名（约 $10/年，绑定到 Cloudflare Pages）。
3. 申请 **Google AdSense**，通过后把你的 Publisher ID 和广告位 ID 填进 `src/config.js` 的 `MONETIZATION_CONFIG` 并取消 `index.html` 中 AdSense `<script>` 的注释，重新推送即可自动开始展示广告收钱。

## 其他可顺手分发的免费流量平台
* **Poki**（`https://developers.poki.com/`）：代码已内置 `PokiSDK` 自动识别，按同样方式提交即可多一份全球分账渠道。
* **itch.io**（`https://itch.io/`）：直接上传 `dist/prism-drop-web.zip` 作为 HTML5 网页游戏，免费获取早期全球玩家反馈与外链。
