/* Background music manager with smooth crossfade between Menu and Gameplay tracks.
 * Respects browser autoplay policies, tab visibility, mute state, and saved volume.
 */
(function () {
  const FC = (window.FC = window.FC || {});

  function createMusicSystem(options) {
    const opts = options || {};
    const disabled = !!opts.disabled;
    let volume = typeof opts.volume === "number" ? Math.max(0, Math.min(1, opts.volume)) : 0.42;
    let muted = !!opts.muted;
    let unlocked = false;
    let activeTrack = "menu"; // "menu" | "gameplay"
    let tabHidden = typeof document !== "undefined" ? !!document.hidden : false;

    const tracks = {
      menu: { el: null, gain: 0, target: 0 },
      gameplay: { el: null, gain: 0, target: 0 },
    };

    if (!disabled && typeof Audio !== "undefined") {
      tracks.menu.el = new Audio("audio/menu.mp3");
      tracks.menu.el.loop = true;
      tracks.menu.el.preload = "auto";
      tracks.menu.el.volume = 0;

      tracks.gameplay.el = new Audio("audio/gameplay.mp3");
      tracks.gameplay.el.loop = true;
      tracks.gameplay.el.preload = "auto";
      tracks.gameplay.el.volume = 0;
    }

    function syncTargets() {
      const audible = unlocked && !muted && !tabHidden && !disabled;
      tracks.menu.target = audible && activeTrack === "menu" ? volume : 0;
      tracks.gameplay.target = audible && activeTrack === "gameplay" ? volume : 0;
    }

    function ensurePlaying(key) {
      const tr = tracks[key];
      if (!tr || !tr.el || disabled) return;
      if (tr.target > 0 && tr.el.paused) {
        try {
          const p = tr.el.play();
          if (p && p.catch) p.catch(function () {});
        } catch (err) {}
      }
    }

    function unlock() {
      if (disabled) return;
      unlocked = true;
      syncTargets();
      ensurePlaying(activeTrack);
    }

    function setTrack(name) {
      if (name !== "menu" && name !== "gameplay") return;
      activeTrack = name;
      syncTargets();
      if (unlocked) ensurePlaying(activeTrack);
    }

    function setMuted(isMuted) {
      muted = !!isMuted;
      syncTargets();
      if (!muted && unlocked) ensurePlaying(activeTrack);
    }

    function setVolume(vol) {
      volume = Math.max(0, Math.min(1, Number(vol) || 0));
      syncTargets();
      if (volume > 0 && !muted && unlocked) ensurePlaying(activeTrack);
    }

    function setTabHidden(hidden) {
      tabHidden = !!hidden;
      syncTargets();
      if (tabHidden) {
        if (tracks.menu.el && !tracks.menu.el.paused) tracks.menu.el.pause();
        if (tracks.gameplay.el && !tracks.gameplay.el.paused) tracks.gameplay.el.pause();
      } else if (unlocked && !muted) {
        ensurePlaying(activeTrack);
      }
    }

    function update(dt) {
      if (disabled) return;
      const rate = Math.min(1, dt * 1.8); // Smooth ~0.6s-0.8s crossfade
      const keys = ["menu", "gameplay"];
      for (let i = 0; i < keys.length; i++) {
        const tr = tracks[keys[i]];
        if (!tr.el) continue;
        if (tr.target > 0 && tr.el.paused && unlocked && !tabHidden) {
          ensurePlaying(keys[i]);
        }
        const diff = tr.target - tr.gain;
        if (Math.abs(diff) < 0.004) {
          tr.gain = tr.target;
        } else {
          tr.gain += diff * rate;
        }
        tr.el.volume = Math.max(0, Math.min(1, tr.gain));
        if (tr.gain <= 0.003 && tr.target === 0 && !tr.el.paused) {
          tr.el.pause();
        }
      }
    }

    // Unlock audio smoothly on first user gesture anywhere on the page (title screen included)
    if (!disabled && typeof window !== "undefined") {
      const onFirstGesture = function () {
        unlock();
        window.removeEventListener("pointerdown", onFirstGesture);
        window.removeEventListener("keydown", onFirstGesture);
      };
      window.addEventListener("pointerdown", onFirstGesture, { passive: true });
      window.addEventListener("keydown", onFirstGesture, { passive: true });
    }

    return {
      unlock: unlock,
      setTrack: setTrack,
      setMuted: setMuted,
      setVolume: setVolume,
      setTabHidden: setTabHidden,
      update: update,
      getTrack: function () {
        return activeTrack;
      },
      isMuted: function () {
        return muted;
      },
      getVolume: function () {
        return volume;
      },
    };
  }

  FC.createMusicSystem = createMusicSystem;
})();
