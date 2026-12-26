// Central configuration for Prism Drop
// Edit monetization IDs here when you activate AdSense or deploy to game portals.

export const MONETIZATION_CONFIG = {
  // GameDistribution 32-char Game ID (get this after creating a game in developer.gamedistribution.com)
  gamedistributionGameId: "",
  // Set to your Google AdSense Publisher ID once approved (e.g. "ca-pub-1234567890123456")
  adsenseClient: "",
  // Set to your responsive display banner slot ID
  adsenseBannerSlot: "",
  // Minimum seconds between interstitial (midgame) ads on restarts
  interstitialCooldownSec: 90,
  // Show a 3-second simulated ad preview when testing locally without an Ad SDK
  demoRewardDelaySec: 3,
};

export const BOARD = {
  width: 400,
  height: 560,
  dangerY: 108,
  spawnY: 46,
  gravity: 1380,
  substeps: 8,
  restitution: 0.24,
  friction: 0.985,
  overflowGraceSec: 2.5,
  dropCooldownMs: 360,
};

// 12 Radiant Crystal Orb Tiers (2 up to 4096)
export const ORB_TIERS = [
  { value: 2,    radius: 19, colorA: "#38bdf8", colorB: "#0284c7", glow: "rgba(56,189,248,0.55)",  emoji: "🔵" },
  { value: 4,    radius: 24, colorA: "#34d399", colorB: "#059669", glow: "rgba(52,211,153,0.55)",  emoji: "🟢" },
  { value: 8,    radius: 30, colorA: "#a3e635", colorB: "#4d7c0f", glow: "rgba(163,230,53,0.55)",  emoji: "🍏" },
  { value: 16,   radius: 36, colorA: "#facc15", colorB: "#ca8a04", glow: "rgba(250,204,21,0.58)",  emoji: "🟡" },
  { value: 32,   radius: 42, colorA: "#fb923c", colorB: "#c2410c", glow: "rgba(251,146,60,0.60)",  emoji: "🟠" },
  { value: 64,   radius: 48, colorA: "#f87171", colorB: "#dc2626", glow: "rgba(248,113,113,0.60)", emoji: "🔴" },
  { value: 128,  radius: 55, colorA: "#f472b6", colorB: "#db2777", glow: "rgba(244,114,182,0.62)", emoji: "🌸" },
  { value: 256,  radius: 62, colorA: "#c084fc", colorB: "#7e22ce", glow: "rgba(192,132,252,0.65)", emoji: "🟣" },
  { value: 512,  radius: 70, colorA: "#818cf8", colorB: "#4338ca", glow: "rgba(129,140,248,0.68)", emoji: "💠" },
  { value: 1024, radius: 78, colorA: "#2dd4bf", colorB: "#0f766e", glow: "rgba(45,212,191,0.72)",  emoji: "💎" },
  { value: 2048, radius: 87, colorA: "#fde047", colorB: "#ea580c", glow: "rgba(253,224,71,0.85)",  emoji: "👑" },
  { value: 4096, radius: 96, colorA: "#ffffff", colorB: "#a855f7", glow: "rgba(255,255,255,0.92)", emoji: "🌟" },
];

// Spawn weights for droppable tiers (0..4 => values 2..32)
export const SPAWN_WEIGHTS = [34, 28, 20, 12, 6];
