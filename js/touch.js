/* Multitouch iPad / tablet controls for FabianCraft:
 * - Left analog virtual joystick (walk + auto-sprint near outer rim)
 * - Right-side smooth touch drag look (no Pointer Lock required on iPad Safari)
 * - Ergonomic action buttons: Throw/Place, Break (hold), Jump (double-tap to Fly), Fly Down
 */
(function () {
  const FC = (window.FC = window.FC || {});

  function isTouchDevice() {
    const params = new URLSearchParams(location.search);
    if (params.get("touch") === "1") return true;
    return (
      (typeof navigator !== "undefined" && navigator.maxTouchPoints > 0) ||
      "ontouchstart" in window
    );
  }

  function createTouchControls(options) {
    const opts = options || {};
    const enabled = isTouchDevice();
    const ui = document.getElementById("touch-controls");
    const joyBase = document.getElementById("touch-joy");
    const joyKnob = document.getElementById("touch-joy-knob");
    const lookZone = document.getElementById("touch-look");
    const btnUse = document.getElementById("btn-touch-use");
    const btnBreak = document.getElementById("btn-touch-break");
    const btnJump = document.getElementById("btn-touch-jump");
    const btnDown = document.getElementById("btn-touch-down");
    const btnPause = document.getElementById("btn-touch-pause");

    const state = {
      enabled: enabled,
      forward: 0,
      strafe: 0,
      sprint: false,
      jump: false,
      jumpEdge: false,
      flyEdge: false,
      descend: false,
      useHold: false,
      useEdge: false,
      breakHold: false,
      lookDX: 0,
      lookDY: 0,
    };

    if (!enabled || !ui) {
      if (ui) ui.hidden = true;
      return {
        state: state,
        setVisible: function () {},
        setContext: function () {},
        consumeEdges: function () {},
      };
    }

    document.body.classList.add("is-touch");

    let joyId = null;
    let joyCenterX = 0;
    let joyCenterY = 0;
    const JOY_MAX = 46;

    function resetJoy() {
      joyId = null;
      state.forward = 0;
      state.strafe = 0;
      state.sprint = false;
      if (joyKnob) joyKnob.style.transform = "translate3d(0px, 0px, 0)";
    }

    function updateJoy(touch) {
      let dx = touch.clientX - joyCenterX;
      let dy = touch.clientY - joyCenterY;
      const dist = Math.hypot(dx, dy);
      if (dist > JOY_MAX) {
        dx = (dx / dist) * JOY_MAX;
        dy = (dy / dist) * JOY_MAX;
      }
      if (joyKnob) {
        joyKnob.style.transform = "translate3d(" + dx.toFixed(1) + "px, " + dy.toFixed(1) + "px, 0)";
      }
      const nx = dx / JOY_MAX;
      const ny = -dy / JOY_MAX; // up on screen = forward (+1)
      const mag = Math.hypot(nx, ny);
      if (mag < 0.14) {
        state.forward = 0;
        state.strafe = 0;
        state.sprint = false;
      } else {
        state.strafe = nx;
        state.forward = ny;
        state.sprint = ny > 0.78 && mag > 0.84;
      }
    }

    if (joyBase) {
      joyBase.addEventListener(
        "touchstart",
        function (e) {
          e.preventDefault();
          if (opts.onGesture) opts.onGesture();
          if (joyId !== null) return;
          const t = e.changedTouches[0];
          const rect = joyBase.getBoundingClientRect();
          joyCenterX = rect.left + rect.width * 0.5;
          joyCenterY = rect.top + rect.height * 0.5;
          joyId = t.identifier;
          updateJoy(t);
        },
        { passive: false }
      );
      joyBase.addEventListener(
        "touchmove",
        function (e) {
          e.preventDefault();
          for (let i = 0; i < e.changedTouches.length; i++) {
            if (e.changedTouches[i].identifier === joyId) {
              updateJoy(e.changedTouches[i]);
              break;
            }
          }
        },
        { passive: false }
      );
      const endJoy = function (e) {
        for (let i = 0; i < e.changedTouches.length; i++) {
          if (e.changedTouches[i].identifier === joyId) {
            resetJoy();
            break;
          }
        }
      };
      joyBase.addEventListener("touchend", endJoy, { passive: true });
      joyBase.addEventListener("touchcancel", endJoy, { passive: true });
    }

    // Smooth right-side touch drag for camera look
    let lookId = null;
    let lastLookX = 0;
    let lastLookY = 0;

    if (lookZone) {
      lookZone.addEventListener(
        "touchstart",
        function (e) {
          e.preventDefault();
          if (opts.onGesture) opts.onGesture();
          if (lookId !== null) return;
          const t = e.changedTouches[0];
          lookId = t.identifier;
          lastLookX = t.clientX;
          lastLookY = t.clientY;
        },
        { passive: false }
      );
      lookZone.addEventListener(
        "touchmove",
        function (e) {
          e.preventDefault();
          for (let i = 0; i < e.changedTouches.length; i++) {
            const t = e.changedTouches[i];
            if (t.identifier === lookId) {
              state.lookDX += t.clientX - lastLookX;
              state.lookDY += t.clientY - lastLookY;
              lastLookX = t.clientX;
              lastLookY = t.clientY;
              break;
            }
          }
        },
        { passive: false }
      );
      const endLook = function (e) {
        for (let i = 0; i < e.changedTouches.length; i++) {
          if (e.changedTouches[i].identifier === lookId) {
            lookId = null;
            break;
          }
        }
      };
      lookZone.addEventListener("touchend", endLook, { passive: true });
      lookZone.addEventListener("touchcancel", endLook, { passive: true });
    }

    function bindHoldButton(el, onDown, onUp) {
      if (!el) return;
      el.addEventListener(
        "touchstart",
        function (e) {
          e.preventDefault();
          if (opts.onGesture) opts.onGesture();
          el.classList.add("pressed");
          onDown();
        },
        { passive: false }
      );
      const release = function (e) {
        e.preventDefault();
        el.classList.remove("pressed");
        onUp();
      };
      el.addEventListener("touchend", release, { passive: false });
      el.addEventListener("touchcancel", release, { passive: false });
    }

    bindHoldButton(
      btnUse,
      function () {
        state.useHold = true;
        state.useEdge = true;
      },
      function () {
        state.useHold = false;
      }
    );

    bindHoldButton(
      btnBreak,
      function () {
        state.breakHold = true;
      },
      function () {
        state.breakHold = false;
      }
    );

    let lastJumpTap = 0;
    bindHoldButton(
      btnJump,
      function () {
        const now = performance.now();
        if (now - lastJumpTap < 330) {
          state.flyEdge = true;
          lastJumpTap = 0;
        } else {
          lastJumpTap = now;
        }
        state.jump = true;
        state.jumpEdge = true;
      },
      function () {
        state.jump = false;
      }
    );

    bindHoldButton(
      btnDown,
      function () {
        state.descend = true;
      },
      function () {
        state.descend = false;
      }
    );

    if (btnPause) {
      btnPause.addEventListener("click", function (e) {
        e.preventDefault();
        if (opts.onPause) opts.onPause();
      });
    }

    function setVisible(show) {
      ui.hidden = !show;
      if (!show) {
        resetJoy();
        lookId = null;
        state.jump = false;
        state.descend = false;
        state.useHold = false;
        state.breakHold = false;
      }
    }

    function setContext(isPokeball, isFlying) {
      if (btnUse) {
        btnUse.textContent = isPokeball ? "🔴 Lanzar" : "🧱 Poner";
        btnUse.classList.toggle("ball-mode", !!isPokeball);
      }
      if (btnBreak) {
        btnBreak.hidden = !!isPokeball;
      }
      if (btnDown) {
        btnDown.hidden = !isFlying;
      }
      if (btnJump) {
        btnJump.textContent = isFlying ? "⬆️ Subir" : "⬆️ Saltar";
      }
    }

    function consumeEdges() {
      state.jumpEdge = false;
      state.flyEdge = false;
      state.useEdge = false;
      state.lookDX = 0;
      state.lookDY = 0;
    }

    return {
      state: state,
      setVisible: setVisible,
      setContext: setContext,
      consumeEdges: consumeEdges,
    };
  }

  FC.isTouchDevice = isTouchDevice;
  FC.createTouchControls = createTouchControls;
})();
