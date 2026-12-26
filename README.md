# Prism Drop

A sleek, zero-dependency HTML5 physics merge puzzle game (Suika × 2048) built for global web portals and standalone PWA hosting.

## Highlights
- **Zero Server Cost**: Runs 100% client-side with smooth 60fps sub-stepped Canvas physics and synthesized Web Audio chimes.
- **Dual Modes**: Endless Arcade + deterministic UTC Global Daily Challenge with 1-click emoji result sharing.
- **Built-in Ad Monetization**: Auto-detects CrazyGames SDK v3, Poki SDK, Google H5 Games Ads, or standalone Google AdSense banner slots (`src/ads.js` & `src/config.js`).
- **High-Retention Power-Ups**: Swap, Zap Laser, Board Shake, and Second Chance Revive wired to Rewarded Ads.

## Local Preview & Packaging
```bash
python3 -m http.server 8080
# Open http://localhost:8080

./scripts/build_dist.sh
```
See [PUBLISH_GUIDE.md](./PUBLISH_GUIDE.md) for step-by-step publishing instructions.
