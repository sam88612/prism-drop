// Unified Ad & Portal SDK Manager
// Auto-detects CrazyGames SDK v3, Poki SDK, GameDistribution SDK, Google H5 Games Ads, or standalone Web AdSense.

import { MONETIZATION_CONFIG } from "./config.js";
import { sound } from "./sound.js";

class AdManager {
  constructor() {
    this.platform = "web";
    this.lastInterstitialAt = 0;
    this.onPause = () => {};
    this.onResume = () => {};
    this.adModal = null;
    this.adTitleEl = null;
    this.adTimerEl = null;
    this._gdRewardGranted = false;
  }

  async init({ onPause, onResume }) {
    this.onPause = onPause || (() => {});
    this.onResume = onResume || (() => {});
    this.adModal = document.getElementById("modalAdSim");
    this.adTitleEl = document.getElementById("adSimTitle");
    this.adTimerEl = document.getElementById("adSimTimer");

    const adSlot = document.getElementById("webAdSlot");
    const badge = document.getElementById("platformBadge");

    if (window.CrazyGames && window.CrazyGames.SDK) {
      this.platform = "crazygames";
      if (adSlot) adSlot.classList.add("hidden");
      if (badge) badge.textContent = "CrazyGames SDK";
      try {
        await window.CrazyGames.SDK.init();
      } catch (_) {}
      return;
    }

    if (window.PokiSDK) {
      this.platform = "poki";
      if (adSlot) adSlot.classList.add("hidden");
      if (badge) badge.textContent = "Poki SDK";
      try {
        await window.PokiSDK.init();
      } catch (_) {}
      return;
    }

    if (window.gdsdk || MONETIZATION_CONFIG.gamedistributionGameId) {
      this.platform = "gamedistribution";
      if (adSlot) adSlot.classList.add("hidden");
      if (badge) badge.textContent = "GameDistribution SDK";
      this._initGameDistribution(MONETIZATION_CONFIG.gamedistributionGameId);
      return;
    }

    if (typeof window.adBreak === "function") {
      this.platform = "h5ads";
      if (badge) badge.textContent = "Google H5 Ads";
    } else {
      this.platform = "web";
      if (badge) badge.textContent = "Web Standalone";
    }

    // Activate Google AdSense display banner if configured
    if (adSlot && MONETIZATION_CONFIG.adsenseClient && MONETIZATION_CONFIG.adsenseBannerSlot) {
      adSlot.innerHTML = `
        <ins class="adsbygoogle"
             style="display:block;width:100%;height:60px"
             data-ad-client="${MONETIZATION_CONFIG.adsenseClient}"
             data-ad-slot="${MONETIZATION_CONFIG.adsenseBannerSlot}"
             data-ad-format="horizontal"
             data-full-width-responsive="true"></ins>`;
      try {
        (window.adsbygoogle = window.adsbygoogle || []).push({});
      } catch (_) {}
    }
  }

  gameplayStart() {
    try {
      if (this.platform === "crazygames") window.CrazyGames.SDK.game.gameplayStart();
      if (this.platform === "poki") window.PokiSDK.gameplayStart();
    } catch (_) {}
  }

  gameplayStop() {
    try {
      if (this.platform === "crazygames") window.CrazyGames.SDK.game.gameplayStop();
      if (this.platform === "poki") window.PokiSDK.gameplayStop();
    } catch (_) {}
  }

  happytime() {
    try {
      if (this.platform === "crazygames") window.CrazyGames.SDK.game.happytime();
    } catch (_) {}
  }

  async showInterstitial() {
    const now = Date.now();
    if (now - this.lastInterstitialAt < MONETIZATION_CONFIG.interstitialCooldownSec * 1000) {
      return;
    }
    this.lastInterstitialAt = now;

    if (this.platform === "crazygames") {
      return new Promise((resolve) => {
        window.CrazyGames.SDK.ad.requestAd("midgame", {
          adStarted: () => {
            sound.setAdMute(true);
            this.onPause();
          },
          adFinished: () => {
            sound.setAdMute(false);
            this.onResume();
            resolve();
          },
          adError: () => {
            sound.setAdMute(false);
            this.onResume();
            resolve();
          },
        });
      });
    }

    if (this.platform === "poki") {
      sound.setAdMute(true);
      this.onPause();
      try {
        await window.PokiSDK.commercialBreak();
      } catch (_) {}
      sound.setAdMute(false);
      this.onResume();
      return;
    }

    if (this.platform === "gamedistribution" && window.gdsdk && typeof window.gdsdk.showAd === "function") {
      try {
        await window.gdsdk.showAd();
      } catch (_) {}
      return;
    }

    if (this.platform === "h5ads") {
      return new Promise((resolve) => {
        window.adBreak({
          type: "next",
          name: "restart_round",
          beforeAd: () => {
            sound.setAdMute(true);
            this.onPause();
          },
          afterAd: () => {
            sound.setAdMute(false);
            this.onResume();
            resolve();
          },
          adBreakDone: () => resolve(),
        });
      });
    }
  }

  async showRewarded(label = "Unlocking Reward...") {
    if (this.platform === "crazygames") {
      return new Promise((resolve) => {
        window.CrazyGames.SDK.ad.requestAd("rewarded", {
          adStarted: () => {
            sound.setAdMute(true);
            this.onPause();
          },
          adFinished: () => {
            sound.setAdMute(false);
            this.onResume();
            resolve(true);
          },
          adError: () => {
            sound.setAdMute(false);
            this.onResume();
            resolve(false);
          },
        });
      });
    }

    if (this.platform === "poki") {
      sound.setAdMute(true);
      this.onPause();
      let rewarded = false;
      try {
        rewarded = await window.PokiSDK.rewardedBreak();
      } catch (_) {
        rewarded = false;
      }
      sound.setAdMute(false);
      this.onResume();
      return rewarded;
    }

    if (this.platform === "gamedistribution" && window.gdsdk && typeof window.gdsdk.showAd === "function") {
      this._gdRewardGranted = false;
      try {
        await window.gdsdk.showAd("rewarded");
        if (typeof window.gdsdk.preloadAd === "function") {
          window.gdsdk.preloadAd("rewarded").catch(() => {});
        }
        return this._gdRewardGranted;
      } catch (_) {
        return false;
      }
    }

    if (this.platform === "h5ads") {
      return new Promise((resolve) => {
        let granted = false;
        window.adBreak({
          type: "reward",
          name: "powerup_or_revive",
          beforeAd: () => {
            sound.setAdMute(true);
            this.onPause();
          },
          beforeReward: (showAdFn) => showAdFn(),
          adViewed: () => {
            granted = true;
          },
          afterAd: () => {
            sound.setAdMute(false);
            this.onResume();
            resolve(granted);
          },
          adBreakDone: () => resolve(granted),
        });
      });
    }

    // Local / Web Preview Fallback (so power-ups & revive work smoothly out of the box)
    return this._runSimulatedRewardedAd(label);
  }

  _initGameDistribution(gameId) {
    window.GD_OPTIONS = {
      gameId: gameId || "REPLACE_WITH_GD_GAME_ID",
      onEvent: (event) => {
        switch (event.name) {
          case "SDK_GAME_PAUSE":
            sound.setAdMute(true);
            this.onPause();
            break;
          case "SDK_GAME_START":
            sound.setAdMute(false);
            this.onResume();
            break;
          case "SDK_REWARDED_WATCH_COMPLETE":
            this._gdRewardGranted = true;
            break;
          case "SDK_READY":
            if (window.gdsdk && typeof window.gdsdk.preloadAd === "function") {
              window.gdsdk.preloadAd("rewarded").catch(() => {});
            }
            break;
        }
      },
    };
    if (!document.getElementById("gamedistribution-jssdk")) {
      const s = document.createElement("script");
      s.id = "gamedistribution-jssdk";
      s.src = "https://html5.api.gamedistribution.com/main.min.js";
      document.head.appendChild(s);
    }
  }

  _runSimulatedRewardedAd(label) {
    return new Promise((resolve) => {
      if (!this.adModal || !this.adTimerEl) {
        resolve(true);
        return;
      }
      sound.setAdMute(true);
      this.onPause();
      if (this.adTitleEl) this.adTitleEl.textContent = label;
      let left = MONETIZATION_CONFIG.demoRewardDelaySec;
      this.adTimerEl.textContent = String(left);
      this.adModal.classList.remove("hidden");

      const timer = setInterval(() => {
        left -= 1;
        if (left <= 0) {
          clearInterval(timer);
          this.adModal.classList.add("hidden");
          sound.setAdMute(false);
          this.onResume();
          resolve(true);
        } else {
          this.adTimerEl.textContent = String(left);
        }
      }, 1000);
    });
  }
}

export const adManager = new AdManager();
