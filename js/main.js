/* FabianCraft: peaceful first-person voxel sandbox. */
(function () {
  const FC = window.FC;
  const params = new URLSearchParams(location.search);
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const SAVE_KEY = "fabiancraft-v1";
  const POKEDEX_KEY = "fabiancraft-pokedex-v1";
  const PLAY_R = FC.isTouchDevice && FC.isTouchDevice() ? 4 : 5;
  const keys = new Set();
  const mouse = { left: false, right: false, rightEdge: false, ignoreUntilUp: false };
  const edges = { jump: false, copy: false, fly: false };
  let touchControls = null;
  let started = false;
  let menuReady = false;

  const banner = document.getElementById("error-banner");
  function showError(message) {
    banner.hidden = false;
    banner.textContent = message;
  }
  window.addEventListener("error", function (event) {
    showError(event.message || "No se pudo abrir FabianCraft");
  });

  window.addEventListener("keydown", function (event) {
    const tag = event.target && event.target.tagName;
    if (tag === "INPUT" || tag === "TEXTAREA") {
      if (event.code === "Escape" && pokedexOpen) closePokedex(true);
      return;
    }
    if ((event.code === "Space" || event.code.indexOf("Arrow") === 0) && tag !== "BUTTON") event.preventDefault();
    if (event.code === "Enter" && menuReady && !started && !event.repeat) begin();
    if (event.code === "KeyI" && menuReady && started && !shot && !event.repeat) {
      if (inventoryOpen) closeInventory(true);
      else openInventory();
      return;
    }
    if (event.code === "KeyP" && menuReady && started && !shot && !event.repeat) {
      if (pokedexOpen) closePokedex(true);
      else openPokedex();
      return;
    }
    if (event.code === "Escape" && menuReady && !event.repeat) {
      if (inventoryOpen) {
        closeInventory(true);
        return;
      }
      if (pokedexOpen) {
        closePokedex(true);
        return;
      }
      if (paused) resumeGame();
      else if (started && !shot) openPause();
    }
    if (event.repeat) return;
    keys.add(event.code);
    if (event.code === "Space") edges.jump = true;
    if (event.code === "KeyC") edges.copy = true;
    if (event.code === "KeyF") edges.fly = true;
  });
  window.addEventListener("keyup", function (event) {
    keys.delete(event.code);
  });
  window.addEventListener("blur", function () {
    keys.clear();
    mouse.left = false;
    mouse.right = false;
    mouse.rightEdge = false;
    mouse.ignoreUntilUp = false;
  });
  window.addEventListener("mousedown", function (event) {
    if (event.button === 0) mouse.left = true;
    if (event.button === 2) {
      mouse.right = true;
      mouse.rightEdge = true;
    }
    if (event.button === 1) {
      edges.copy = true;
      event.preventDefault();
    }
  });
  window.addEventListener("mouseup", function (event) {
    if (event.button === 0) mouse.left = false;
    if (event.button === 2) mouse.right = false;
    if (!mouse.left && !mouse.right) mouse.ignoreUntilUp = false;
  });
  window.addEventListener("contextmenu", function (event) {
    event.preventDefault();
  });

  function gatherInput() {
    const ts = touchControls && touchControls.state.enabled ? touchControls.state : null;
    const keyFwd =
      (keys.has("KeyW") || keys.has("ArrowUp") ? 1 : 0) -
      (keys.has("KeyS") || keys.has("ArrowDown") ? 1 : 0);
    const keyStrafe =
      (keys.has("KeyD") || keys.has("ArrowRight") ? 1 : 0) -
      (keys.has("KeyA") || keys.has("ArrowLeft") ? 1 : 0);
    const forward = keyFwd !== 0 ? keyFwd : ts ? ts.forward : 0;
    const strafe = keyStrafe !== 0 ? keyStrafe : ts ? ts.strafe : 0;
    const jumpPressed = edges.jump || !!(ts && ts.jumpEdge);
    const copy = edges.copy;
    edges.jump = false;
    edges.copy = false;
    return {
      forward: forward,
      strafe: strafe,
      jump: keys.has("Space") || !!(ts && ts.jump),
      jumpPressed: jumpPressed,
      copy: copy,
      sprint: keys.has("ControlLeft") || keys.has("ControlRight") || !!(ts && ts.sprint),
      sneak: keys.has("ShiftLeft") || keys.has("ShiftRight") || !!(ts && ts.descend),
      flyDown: keys.has("ShiftLeft") || keys.has("ShiftRight") || !!(ts && ts.descend),
      reducedMotion: reduced,
    };
  }

  function fmt(v) {
    return v.x.toFixed(2) + "," + v.y.toFixed(2) + "," + v.z.toFixed(2);
  }

  // Even local hours are day, odd hours are night. The change fades across 45 seconds.
  function skyMix(date, snap) {
    const hour = date.getHours();
    const into = date.getMinutes() * 60 + date.getSeconds() + date.getMilliseconds() / 1000;
    const night = hour % 2 === 1 ? 1 : 0;
    const prevNight = ((hour + 23) % 24) % 2 === 1 ? 1 : 0;
    if (into >= 45) return night;
    if (snap) return into < 22.5 ? prevNight : night;
    return prevNight + (night - prevNight) * (into / 45);
  }
  FC.skyMix = skyMix;

  function runSelfTest() {
    const errors = [];
    const world = FC.createWorld("flat");
    const player = FC.createPlayer();
    const cam = new THREE.PerspectiveCamera(72, 1, 0.05, 400);
    cam.rotation.order = "YXZ";
    const fwd = new THREE.Vector3();
    const right = new THREE.Vector3();
    const expect = new THREE.Vector3();

    function basisCheck(yaw, pitch, ex, ey, ez, rx, ry, rz, label) {
      cam.rotation.set(pitch, yaw, 0);
      cam.updateMatrixWorld(true);
      FC.cameraBasis(cam, fwd, right);
      expect.set(ex, ey, ez);
      if (fwd.dot(expect) < 0.98) errors.push(label + " fwd " + fmt(fwd));
      expect.set(rx, ry, rz);
      if (right.dot(expect) < 0.98) errors.push(label + " right " + fmt(right));
    }

    basisCheck(0, 0, 0, 0, -1, 1, 0, 0, "yaw0");
    basisCheck(Math.PI / 2, 0, -1, 0, 0, 0, 0, -1, "yaw90");
    const lookYaw = Math.atan2(-1, 0);
    basisCheck(lookYaw, 0, 1, 0, 0, 0, 0, 1, "look+x");
    cam.rotation.set(Math.PI / 2, Math.PI / 2, 0);
    cam.updateMatrixWorld(true);
    FC.cameraBasis(cam, fwd, right);
    if (fwd.dot(new THREE.Vector3(-1, 0, 0)) < 0.9) errors.push("up-fallback fwd " + fmt(fwd));

    function blank() {
      return {
        forward: 0,
        strafe: 0,
        jump: false,
        jumpPressed: false,
        copy: false,
        sprint: false,
        sneak: false,
        flyDown: false,
        reducedMotion: true,
      };
    }
    function reset(x, y, z) {
      player.pos.set(x, y, z);
      player.vel.set(0, 0, 0);
      player.onGround = false;
      player.flying = false;
      player.coyote = 0;
      player.jumpBuffer = 0;
      player.lastTap = -10;
      player.time = 0;
    }
    function run(input, frames) {
      for (let i = 0; i < frames; i++) FC.updatePlayer(player, world, cam, input, 1 / 60);
    }

    cam.rotation.set(0, 0, 0);
    cam.updateMatrixWorld(true);
    reset(0.5, 6, 0.5);
    run(blank(), 60);
    if (Math.abs(player.pos.y - 6) > 0.08) errors.push("stand y " + player.pos.y.toFixed(3));
    if (!player.onGround) errors.push("stand not grounded");

    function moveCheck(code, frames, axisName, sign) {
      keys.clear();
      reset(8.5, 6, 8.5);
      cam.rotation.set(0, 0, 0);
      cam.updateMatrixWorld(true);
      window.dispatchEvent(new KeyboardEvent("keydown", { code: code, bubbles: true }));
      const start = player.pos.clone();
      for (let i = 0; i < frames; i++) FC.updatePlayer(player, world, cam, gatherInput(), 1 / 60);
      window.dispatchEvent(new KeyboardEvent("keyup", { code: code, bubbles: true }));
      keys.delete(code);
      const delta = player.pos.clone().sub(start);
      delta.y = 0;
      FC.cameraBasis(cam, fwd, right);
      const axis = axisName === "right" ? right : fwd;
      if (delta.length() < 0.25) errors.push(code + " no move");
      else if (delta.clone().normalize().dot(axis) * sign < 0.9) {
        errors.push(code + " along " + (delta.clone().normalize().dot(axis) * sign).toFixed(2) + " d " + fmt(delta));
      }
    }
    moveCheck("KeyW", 24, "fwd", 1);
    moveCheck("KeyS", 24, "fwd", -1);
    moveCheck("KeyD", 24, "right", 1);
    moveCheck("KeyA", 24, "right", -1);
    moveCheck("ArrowUp", 18, "fwd", 1);
    moveCheck("ArrowRight", 18, "right", 1);

    cam.rotation.set(0, Math.PI / 2, 0);
    cam.updateMatrixWorld(true);
    keys.clear();
    reset(8.5, 6, 8.5);
    window.dispatchEvent(new KeyboardEvent("keydown", { code: "KeyW", bubbles: true }));
    const before = player.pos.clone();
    for (let i = 0; i < 24; i++) FC.updatePlayer(player, world, cam, gatherInput(), 1 / 60);
    window.dispatchEvent(new KeyboardEvent("keyup", { code: "KeyW", bubbles: true }));
    keys.delete("KeyW");
    const moved = player.pos.clone().sub(before);
    moved.y = 0;
    FC.cameraBasis(cam, fwd, right);
    if (moved.length() < 0.25 || moved.normalize().dot(fwd) < 0.9) errors.push("yaw90 W " + fmt(moved));

    reset(4.5, 6, 4.5);
    cam.rotation.set(0, 0, 0);
    const hop = blank();
    hop.jumpPressed = true;
    let peak = player.pos.y;
    FC.updatePlayer(player, world, cam, hop, 1 / 60);
    hop.jumpPressed = false;
    for (let i = 0; i < 90; i++) {
      FC.updatePlayer(player, world, cam, hop, 1 / 60);
      if (player.pos.y > peak) peak = player.pos.y;
    }
    if (peak < 7.05) errors.push("jump peak " + peak.toFixed(2));
    if (Math.abs(player.pos.y - 6) > 0.15) errors.push("jump land " + player.pos.y.toFixed(2));

    for (let z = 0; z <= 4; z++) world.set(2, 6, z, FC.STONE);
    reset(2.5, 6, 5.4);
    cam.rotation.set(0, 0, 0);
    const step = blank();
    step.forward = 1;
    run(step, 36);
    if (player.pos.y < 6.85) errors.push("step y " + player.pos.y.toFixed(2) + " z " + player.pos.z.toFixed(2));

    for (let y = 6; y <= 9; y++) world.set(6, y, 6, FC.STONE);
    reset(3.2, 6, 6.5);
    const into = blank();
    into.strafe = 1;
    run(into, 80);
    if (player.pos.x > 6 - player.radius + 0.05) errors.push("wall x " + player.pos.x.toFixed(2));

    const hit = FC.raycast(world, 2.5, 8.2, 6.5, 0, 0, -1, 8);
    world.set(2, 8, 2, FC.STONE);
    const hit2 = FC.raycast(world, 2.5, 8.2, 6.5, 0, 0, -1, 8);
    if (!hit2 || hit2.x !== 2 || hit2.y !== 8 || hit2.z !== 2 || hit2.nz !== 1) {
      errors.push("ray " + (hit2 ? hit2.x + "," + hit2.y + "," + hit2.z + " n" + hit2.nz : "null") + " pre " + (hit ? "hit" : "none"));
    } else {
      world.set(hit2.x, hit2.y, hit2.z, FC.AIR);
      if (world.get(2, 8, 2) !== FC.AIR) errors.push("break");
      const place = [hit2.x + hit2.nx, hit2.y + hit2.ny, hit2.z + hit2.nz];
      world.set(place[0], place[1], place[2], FC.GRASS);
      if (world.get(place[0], place[1], place[2]) !== FC.GRASS) errors.push("place");
    }

    world.set(8, 12, 8, FC.STONE);
    const geos = FC.buildChunkGeometry(world, 0, 0);
    const geo = geos.opaque;
    if (!geo) errors.push("no mesh");
    else {
      const pos = geo.attributes.position;
      const index = geo.index;
      const tally = {};
      let near = 0;
      for (let i = 0; i < index.count; i += 3) {
        const ia = index.getX(i);
        const ib = index.getX(i + 1);
        const ic = index.getX(i + 2);
        const ax = pos.getX(ia);
        const ay = pos.getY(ia);
        const az = pos.getZ(ia);
        const bx = pos.getX(ib);
        const by = pos.getY(ib);
        const bz = pos.getZ(ib);
        const cx = pos.getX(ic);
        const cy = pos.getY(ic);
        const cz = pos.getZ(ic);
        const mx = (ax + bx + cx) / 3;
        const my = (ay + by + cy) / 3;
        const mz = (az + bz + cz) / 3;
        if (Math.abs(mx - 8.5) > 0.75 || Math.abs(my - 12.5) > 0.75 || Math.abs(mz - 8.5) > 0.75) continue;
        near++;
        let nx = (by - ay) * (cz - az) - (bz - az) * (cy - ay);
        let ny = (bz - az) * (cx - ax) - (bx - ax) * (cz - az);
        let nz = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
        const len = Math.hypot(nx, ny, nz) || 1;
        nx = Math.round(nx / len);
        ny = Math.round(ny / len);
        nz = Math.round(nz / len);
        const key = nx + "," + ny + "," + nz;
        tally[key] = (tally[key] || 0) + 1;
      }
      ["1,0,0", "-1,0,0", "0,1,0", "0,-1,0", "0,0,1", "0,0,-1"].forEach(function (key) {
        if (!tally[key]) errors.push("winding missing " + key + " near " + near);
      });
    }

    if (typeof hit === "undefined") errors.push("ray scope");
    function at(h, m, s) {
      return FC.skyMix(new Date(2026, 5, 2, h, m, s || 0, 0), false);
    }
    if (Math.abs(at(10, 30) - 0) > 0.001) errors.push("day hour");
    if (Math.abs(at(21, 30) - 1) > 0.001) errors.push("night hour");
    if (Math.abs(at(21, 0, 0) - 0) > 0.001) errors.push("dusk start");
    if (at(21, 0, 22) < 0.4 || at(21, 0, 22) > 0.6) errors.push("dusk mid");
    if (Math.abs(at(21, 0, 45) - 1) > 0.02) errors.push("dusk end");
    if (Math.abs(at(8, 0, 0) - 1) > 0.001) errors.push("dawn start");
    if (Math.abs(at(8, 0, 45) - 0) > 0.02) errors.push("dawn end");
    if (FC.createPokemonSystem) {
      const testScene = new THREE.Scene();
      let caughtId = null;
      const pokes = FC.createPokemonSystem(world, testScene, {
        onCatch: function (id) {
          caughtId = id;
        },
      });
      const chunk0 = world.ensureData(0, 0);
      chunk0.meshed = true;
      pokes.update(1 / 60, new THREE.Vector3(8, 6, 8), 0, 0);
      if (Object.keys(FC.POKEMON_SPECIES).length !== 500) errors.push("pokemon species " + Object.keys(FC.POKEMON_SPECIES).length);
      if (FC.POKEMON_SPECIES.charizard.typeKey !== "fire") errors.push("charizard type");
      if (FC.POKEMON_SPECIES.gyarados.typeKey !== "water") errors.push("gyarados type");
      if (FC.POKEMON_SPECIES.dragonair.typeKey !== "dragon") errors.push("dragonair type");
      if (FC.POKEMON_SPECIES.mewtwo.typeKey !== "psychic") errors.push("mewtwo type");
      if (FC.POKEMON_SPECIES.mew.typeKey !== "psychic") errors.push("mew type");
      if (FC.POKEMON_SPECIES.p152.typeKey !== "grass") errors.push("chikorita type");
      if (!FC.POKEMON_SPECIES.staryu || !FC.POKEMON_SPECIES.starmie) errors.push("star species");
      if (FC.renderPokemonThumb && (!FC.renderPokemonThumb("staryu") || !FC.renderPokemonThumb("starmie"))) errors.push("star thumb");
      ["p2", "p5", "p8", "p11", "p14", "p59", "p67", "p68", "p79", "p88", "p89", "p91", "p114", "p122", "p124", "p125", "p209", "p210", "p448", "p471"].forEach(function (pid) {
        if (!FC.POKEMON_SPECIES[pid] || (FC.renderPokemonThumb && !FC.renderPokemonThumb(pid))) errors.push("priority model " + pid);
      });
      if (!FC.COPPER || !FC.DIAMOND || !FC.STEEL || !FC.BRONZE || !FC.GOLD || !FC.VOLCANIC) errors.push("new materials");
      if (!FC.isDoor(FC.DOOR_X_CLOSED) || FC.toggleDoor(FC.DOOR_X_CLOSED) !== FC.DOOR_X_OPEN) errors.push("door toggle");
      if (FC.isSolid(FC.DOOR_X_OPEN)) errors.push("open door solid");
      if (!FC.isCustomShape(FC.BED) || !FC.isCustomShape(FC.FIRE_PIT) || !FC.isCustomShape(FC.WINDOW_X)) errors.push("custom shapes");
      if (FC.WATER !== 5 || FC.WATER_LEVEL !== 40 || FC.WATER === FC.BOOKSHELF || FC.isSolid(FC.WATER) || !FC.isSolid(FC.BOOKSHELF)) {
        errors.push("water id/level collision");
      }
      if (FC.createWeatherSystem) {
        const wsys = FC.createWeatherSystem(world, testScene, { forced: "rain" });
        wsys.update(0.1, new THREE.Vector3(8, 6, 8), 0);
        const wst = wsys.getState();
        if (!wst || wst.rainIntensity <= 0) errors.push("weather rain");
      }
      if (FC.createMusicSystem) {
        const msys = FC.createMusicSystem({ disabled: true, volume: 0.42, muted: false });
        msys.setTrack("gameplay");
        if (msys.getTrack() !== "gameplay") errors.push("music track");
        msys.setMuted(true);
        if (!msys.isMuted()) errors.push("music mute");
      }
      if (FC.initPark) {
        const pk = FC.initPark(world);
        if (!pk || !pk.habitats || pk.habitats.length < 9) errors.push("park habitats");
        if (!pk || !pk.rocketHideout || !pk.rocketHideout.species || pk.rocketHideout.species.length !== 10) errors.push("rocket hideout");
      }
      if (pokes.list.length > 0) {
        const t = pokes.list[0];
        pokes.throwBall(new THREE.Vector3(t.x, t.y + 0.5, t.z), new THREE.Vector3(0, 0, 1), null);
        for (let i = 0; i < 120; i++) pokes.update(1 / 60, new THREE.Vector3(8, 6, 8), 0, 0);
        if (!caughtId) errors.push("pokeball capture");
      }
      // Companion system self-test: summon, follow, switch, and recall
      if (pokes.setCompanion && pokes.recallCompanion && pokes.getCompanion) {
        pokes.setCompanion("pikachu", new THREE.Vector3(8, 6, 8), 0, true);
        for (let i = 0; i < 30; i++) pokes.update(1 / 60, new THREE.Vector3(12, 6, 8), 0, 0);
        if (!pokes.getCompanion() || pokes.getCompanion().id !== "pikachu") errors.push("companion summon");
        pokes.setCompanion("charizard", new THREE.Vector3(12, 6, 8), 0, false);
        for (let i = 0; i < 10; i++) pokes.update(1 / 60, new THREE.Vector3(14, 6, 8), 0, 0);
        if (!pokes.getCompanion() || pokes.getCompanion().id !== "charizard") errors.push("companion switch");
        pokes.recallCompanion(false);
        if (pokes.getCompanion() !== null) errors.push("companion recall");
      } else {
        errors.push("companion api missing");
      }
    }
    return errors.length ? "FAIL\n" + errors.join("\n") : "PASS";
  }

  if (params.has("audit")) {
    const text = FC.auditWorld();
    banner.hidden = false;
    banner.textContent = text;
    document.title = text.indexOf("BIOMES_OK") >= 0 ? "AUDIT_OK" : "AUDIT_BAD";
    return;
  }

  if (params.has("selftest")) {
    let text = "FAIL";
    try {
      text = runSelfTest();
    } catch (err) {
      text = "FAIL\n" + (err && err.stack ? err.stack : err);
    }
    banner.hidden = false;
    banner.textContent = text;
    document.title = text.indexOf("PASS") === 0 ? "TEST_PASS" : "TEST_FAIL";
    return;
  }

  if (!window.THREE) {
    showError("No se cargó el motor 3D.");
    return;
  }

  const shot = params.get("shot");
  const highCam = params.get("cam") === "high";
  let sens = 0.0022;
  let musicVol = 0.42;
  let musicMuted = false;
  let paused = false;
  let pokedexOpen = false;
  let inventoryOpen = false;
  let sawLock = false;
  let equippedId = FC.POKEBALL;
  let resetArmed = false;
  let dexResetArmed = false;
  let caught = {};
  let seen = {};
  let companionId = null;
  let throwCooldown = 0;
  let throwAnim = 0;
  let toastUntil = 0;
  const queue = [];
  const queued = new Set();
  const breakState = { time: 0, x: null, y: null, z: null, wait: 0, breakCooldown: 0 };
  const targetRef = { hit: null, place: null };

  const DEX_TO_ID = {};
  const NAME_TO_ID = {};
  if (FC.POKEMON_SPECIES) {
    Object.keys(FC.POKEMON_SPECIES).forEach(function (sid) {
      const sp = FC.POKEMON_SPECIES[sid];
      if (!sp) return;
      DEX_TO_ID[sp.dex] = sid;
      NAME_TO_ID[sp.name.toLowerCase()] = sid;
    });
  }

  function canonicalSpeciesId(rawKey) {
    if (rawKey == null) return null;
    const s = String(rawKey).trim();
    if (!s) return null;
    if (FC.POKEMON_SPECIES && FC.POKEMON_SPECIES[s]) return s;
    const m = s.match(/^p?(\d+)$/i);
    if (m) {
      const num = Number(m[1]);
      if (DEX_TO_ID[num]) return DEX_TO_ID[num];
    }
    const byName = NAME_TO_ID[s.toLowerCase()];
    return byName || null;
  }

  function mergeCaughtMap(target, source) {
    if (!source || typeof source !== "object") return;
    Object.keys(source).forEach(function (k) {
      const val = Number(source[k]);
      if (!(val > 0)) return;
      const cid = canonicalSpeciesId(k);
      if (!cid) return;
      target[cid] = Math.max(target[cid] || 0, Math.floor(val));
    });
  }

  function loadPokedexBackup() {
    try {
      const raw = localStorage.getItem(POKEDEX_KEY);
      if (!raw) return null;
      return JSON.parse(raw);
    } catch (err) {
      return null;
    }
  }

  function savePokedex(allowReset) {
    try {
      const mergedCaught = {};
      const mergedSeen = {};
      if (!allowReset) {
        const prev = loadPokedexBackup();
        if (prev && prev.byDex) mergeCaughtMap(mergedCaught, prev.byDex);
        if (prev && prev.caught) mergeCaughtMap(mergedCaught, prev.caught);
        if (prev && prev.seenByDex) {
          Object.keys(prev.seenByDex).forEach(function (k) {
            const cid = canonicalSpeciesId(k);
            if (cid) mergedSeen[cid] = 1;
          });
        }
      }
      mergeCaughtMap(mergedCaught, caught);
      Object.keys(seen).forEach(function (k) {
        if (seen[k]) {
          const cid = canonicalSpeciesId(k);
          if (cid) mergedSeen[cid] = 1;
        }
      });
      if (!allowReset) {
        Object.keys(mergedCaught).forEach(function (cid) {
          caught[cid] = mergedCaught[cid];
          mergedSeen[cid] = 1;
          seen[cid] = 1;
        });
      }
      const byDex = {};
      Object.keys(mergedCaught).forEach(function (cid) {
        const sp = FC.POKEMON_SPECIES && FC.POKEMON_SPECIES[cid];
        if (sp && mergedCaught[cid] > 0) byDex[sp.dex] = mergedCaught[cid];
      });
      const seenByDex = {};
      Object.keys(mergedSeen).forEach(function (cid) {
        const sp = FC.POKEMON_SPECIES && FC.POKEMON_SPECIES[cid];
        if (sp) seenByDex[sp.dex] = 1;
      });
      const cSpec = companionId && FC.POKEMON_SPECIES && FC.POKEMON_SPECIES[companionId];
      localStorage.setItem(
        POKEDEX_KEY,
        JSON.stringify({
          v: 2,
          byDex: byDex,
          seenByDex: seenByDex,
          companionDex: cSpec ? cSpec.dex : null,
        })
      );
    } catch (err) {}
  }

  const world = FC.createWorld("normal");
  if (FC.initPark) FC.initPark(world);
  const player = FC.createPlayer();
  const save = loadSave();
  const dexBackup = loadPokedexBackup();
  if (save && save.edits) world.importEdits(save.edits);
  if (save && typeof save.sens === "number") sens = save.sens;
  if (save && typeof save.musicVol === "number") musicVol = Math.max(0, Math.min(1, save.musicVol));
  if (save && typeof save.musicMuted === "boolean") musicMuted = save.musicMuted;
  if (save && save.caught) mergeCaughtMap(caught, save.caught);
  if (dexBackup && dexBackup.byDex) mergeCaughtMap(caught, dexBackup.byDex);
  if (dexBackup && dexBackup.caught) mergeCaughtMap(caught, dexBackup.caught);
  if (dexBackup && dexBackup.seenByDex) {
    Object.keys(dexBackup.seenByDex).forEach(function (k) {
      const cid = canonicalSpeciesId(k);
      if (cid) seen[cid] = 1;
    });
  }
  Object.keys(caught).forEach(function (cid) {
    if (caught[cid] > 0) seen[cid] = 1;
  });
  const demoCaught = params.get("demoCaught");
  if (demoCaught) {
    demoCaught.split(",").forEach(function (cid) {
      const k = canonicalSpeciesId(cid);
      if (k && !(caught[k] > 0)) {
        caught[k] = 1;
        seen[k] = 1;
      }
    });
  }
  const savedComp =
    (save && save.companionId != null ? canonicalSpeciesId(save.companionId) : null) ||
    (dexBackup && dexBackup.companionDex != null ? canonicalSpeciesId(dexBackup.companionDex) : null);
  if (savedComp && caught[savedComp] > 0) {
    companionId = savedComp;
  }
  if (save && typeof save.equippedId === "number" && FC.NAMES[save.equippedId]) equippedId = save.equippedId;
  // Immediately migrate any legacy saved caught entries into the dedicated Pokédex backup
  if (Object.keys(caught).length > 0) savePokedex(false);

  let spawn = null;
  if (save && save.player && isFinite(save.player.x)) {
    player.pos.set(save.player.x, save.player.y, save.player.z);
    player.flying = !!save.player.flying;
    spawn = {
      x: save.player.x,
      y: save.player.y,
      z: save.player.z,
      yaw: save.player.yaw || 0,
      pitch: save.player.pitch || -0.28,
    };
  } else {
    spawn = world.findSpawn();
    player.pos.set(spawn.x, spawn.y, spawn.z);
  }
  if (params.has("rocket") && FC.PARK && FC.PARK.rocketHideout) {
    const rh = FC.PARK.rocketHideout;
    player.pos.set(FC.PARK.cx + 47.0, rh.y, rh.cz + 0.5);
    player.flying = false;
    spawn = { x: player.pos.x, y: player.pos.y, z: player.pos.z, yaw: -Math.PI * 0.5, pitch: 0.02 };
  } else if (params.has("waterpark") && FC.PARK) {
    player.pos.set(FC.PARK.cx + 16.5, FC.PARK.y + 1.5, FC.PARK.cz - 24.5);
    player.flying = false;
    spawn = { x: player.pos.x, y: player.pos.y, z: player.pos.z, yaw: -Math.PI * 0.38, pitch: -0.1 };
  }
  const spawnFacing = {
    yaw: spawn.yaw || 0,
    pitch: spawn.pitch == null ? -0.22 : spawn.pitch,
  };

  const renderer = new THREE.WebGLRenderer({ antialias: false, alpha: false, powerPreference: "high-performance", stencil: false });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.setClearColor(0xd7f1ff, 1);
  document.getElementById("view").appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0xd7f1ff, 36, 74);
  const camera = new THREE.PerspectiveCamera(72, window.innerWidth / window.innerHeight, 0.08, 480);
  camera.rotation.order = "YXZ";
  camera.rotation.y = spawn.yaw;
  camera.rotation.x = highCam ? -0.62 : spawn.pitch;
  if (highCam) {
    player.pos.y += 26;
    player.flying = true;
  }
  camera.position.set(player.pos.x, player.pos.y + player.eye, player.pos.z);
  scene.add(camera);
  const heldBalls = {};
  if (FC.createPokeballMesh) {
    ["red", "blue", "black"].forEach(function (variant) {
      const b = FC.createPokeballMesh(0.72, variant);
      b.position.set(0.38, -0.3, -0.62);
      b.rotation.set(0.18, -0.45, 0.08);
      b.renderOrder = 10;
      b.frustumCulled = false;
      b.visible = false;
      camera.add(b);
      heldBalls[variant] = b;
    });
  }

  function pokeballVariant(id) {
    if (id === FC.POKEBALL_BLUE) return "blue";
    if (id === FC.POKEBALL_BLACK) return "black";
    return "red";
  }

  const atlas = FC.createAtlas();
  const waterTex = FC.createWaterTexture();
  let waterAnimAt = 0;
  const mats = {
    opaque: new THREE.MeshBasicMaterial({ map: atlas.texture, vertexColors: true, fog: true, alphaTest: 0.45 }),
    plants: new THREE.MeshBasicMaterial({
      map: atlas.texture,
      vertexColors: true,
      fog: true,
      alphaTest: 0.35,
      side: THREE.DoubleSide,
    }),
    water: new THREE.MeshBasicMaterial({
      map: waterTex.texture,
      vertexColors: true,
      fog: true,
      transparent: true,
      opacity: 0.8,
      depthWrite: false,
    }),
  };

  const sky = makeSky();
  scene.add(sky);
  const skyDay = new Float32Array(sky.geometry.attributes.color.array);
  const skyNight = new Float32Array(skyDay.length);
  fillSky(sky, skyNight, 0x10183f, 0x24366e, 0x8ea0d4, 0x1a2448);
  const skyLock = params.get("sky");
  let skyShown = -1;
  const sunDay = new THREE.Vector3(0.35, 0.86, 0.22).normalize();
  const sunNight = new THREE.Vector3(0.4, -0.42, 0.18).normalize();
  const moonDay = new THREE.Vector3(-0.32, -0.38, -0.16).normalize();
  const moonNight = new THREE.Vector3(-0.55, 0.48, -0.28).normalize();
  const sunAim = new THREE.Vector3();
  const moonAim = new THREE.Vector3();
  const fogDay = new THREE.Color(0xd7f1ff);
  const fogNight = new THREE.Color(0x24325f);
  const fogRainDay = new THREE.Color(0x8ea6bc);
  const fogRainNight = new THREE.Color(0x161f36);
  const fogWaterDay = new THREE.Color(0x1a9ec4);
  const fogWaterNight = new THREE.Color(0x12324e);
  const tintDay = new THREE.Color(0xffffff);
  const tintNight = new THREE.Color(0x9eb0d8);
  const tintRainDay = new THREE.Color(0xd2dde8);
  const tintRainNight = new THREE.Color(0x7688b2);
  const waterTintNight = new THREE.Color(0x7f96cc);
  const cloudDayRain = new THREE.Color(0xa6b6c6);
  const cloudNight = new THREE.Color(0x5d72a6);
  const cloudNightRain = new THREE.Color(0x3a486b);
  const tmpColor = new THREE.Color();
  let weatherShown = -1;
  const sun = new THREE.Mesh(
    new THREE.SphereGeometry(16, 18, 14),
    new THREE.MeshBasicMaterial({ color: 0xfff4c2, fog: false, depthWrite: false, transparent: true })
  );
  sun.renderOrder = -1;
  scene.add(sun);
  const moon = new THREE.Mesh(
    new THREE.SphereGeometry(13, 18, 14),
    new THREE.MeshBasicMaterial({ color: 0xfff6d2, fog: false, depthWrite: false, transparent: true, opacity: 0 })
  );
  moon.renderOrder = -1;
  scene.add(moon);
  const halo = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: makeHalo(), transparent: true, depthWrite: false, fog: false, color: 0xfff1c4 })
  );
  halo.scale.set(90, 90, 1);
  halo.renderOrder = -1;
  scene.add(halo);
  const stars = makeStars();
  scene.add(stars);
  const moonHalo = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: makeHalo(), transparent: true, depthWrite: false, fog: false, color: 0xd9e4ff, opacity: 0 })
  );
  moonHalo.scale.set(78, 78, 1);
  moonHalo.renderOrder = -1;
  scene.add(moonHalo);

  const skyClouds = makeSkyClouds();
  scene.add(skyClouds.group);
  const ambience = makeAmbience();
  scene.add(ambience.group);
  const parkSigns = FC.createParkSigns ? FC.createParkSigns(scene) : null;
  const firePitFlames = new Map();
  const flameOuterGeo = new THREE.BoxGeometry(0.28, 0.34, 0.28);
  const flameInnerGeo = new THREE.BoxGeometry(0.16, 0.26, 0.16);
  const flameOuterMat = new THREE.MeshBasicMaterial({ color: 0xff5a18, fog: true });
  const flameInnerMat = new THREE.MeshBasicMaterial({ color: 0xffdf48, fog: true });
  const flameGlowMat = new THREE.SpriteMaterial({ map: makeHalo(), transparent: true, opacity: 0.55, depthWrite: false, fog: true, color: 0xffa838 });

  function currentSkyMix() {
    if (skyLock === "night") return 1;
    if (skyLock === "day") return 0;
    return skyMix(new Date(), reduced);
  }

  function applySky(mix) {
    const ws = FC.WEATHER_STATE || { cloudiness: 0, rainIntensity: 0, wetness: 0 };
    const cl = ws.cloudiness || 0;
    const wet = ws.wetness || 0;
    const wKey = cl * 0.75 + wet * 0.25;
    if (skyShown >= 0 && Math.abs(mix - skyShown) < 0.004 && Math.abs(wKey - weatherShown) < 0.004) return;
    skyShown = mix;
    weatherShown = wKey;
    const dst = sky.geometry.attributes.color.array;
    const rOv = 0.52 * (1 - mix) + 0.09 * mix;
    const gOv = 0.61 * (1 - mix) + 0.13 * mix;
    const bOv = 0.70 * (1 - mix) + 0.22 * mix;
    const cBlend = cl * 0.78;
    for (let i = 0; i < dst.length; i += 3) {
      const br = skyDay[i] + (skyNight[i] - skyDay[i]) * mix;
      const bg = skyDay[i + 1] + (skyNight[i + 1] - skyDay[i + 1]) * mix;
      const bb = skyDay[i + 2] + (skyNight[i + 2] - skyDay[i + 2]) * mix;
      dst[i] = br + (rOv - br) * cBlend;
      dst[i + 1] = bg + (gOv - bg) * cBlend;
      dst[i + 2] = bb + (bOv - bb) * cBlend;
    }
    sky.geometry.attributes.color.needsUpdate = true;
    fogNormal.copy(fogDay).lerp(fogNight, mix);
    if (cl > 0.005) {
      tmpColor.copy(fogRainDay).lerp(fogRainNight, mix);
      fogNormal.lerp(tmpColor, cl * 0.82);
    }
    renderer.setClearColor(fogNormal, 1);
    mats.opaque.color.copy(tintDay).lerp(tintNight, mix);
    if (cl > 0.005 || wet > 0.005) {
      tmpColor.copy(tintRainDay).lerp(tintRainNight, mix);
      mats.opaque.color.lerp(tmpColor, Math.min(1, cl * 0.7 + wet * 0.3));
    }
    mats.plants.color.copy(mats.opaque.color);
    mats.water.color.copy(tintDay).lerp(waterTintNight, mix);
    if (cl > 0.005) mats.water.color.lerp(tmpColor, cl * 0.45);
    skyClouds.mat.color.copy(tintDay).lerp(cloudNight, mix);
    if (cl > 0.005) {
      tmpColor.copy(cloudDayRain).lerp(cloudNightRain, mix);
      skyClouds.mat.color.lerp(tmpColor, cl * 0.85);
    }
    skyClouds.mat.opacity = 0.84 + cl * 0.12;
    ambience.mat.color.setHex(mix > 0.5 ? 0xffe875 : 0xfffdf2);
    ambience.mat.opacity = (mix > 0.5 ? 0.85 : 0.45) * (1 - cl * 0.75);
    if (parkSigns) parkSigns.setSkyTint(mats.opaque.color);
    if (teamRocket) teamRocket.setSkyTint(mats.opaque.color);
    if (pokemon) pokemon.setSkyTint(mats.opaque.color);
    sunAim.lerpVectors(sunDay, sunNight, mix).normalize();
    moonAim.lerpVectors(moonDay, moonNight, mix).normalize();
    const clearVis = 1 - cl * 0.88;
    sun.material.opacity = (1 - mix) * clearVis;
    moon.material.opacity = mix * clearVis;
    halo.material.opacity = (1 - mix) * clearVis;
    moonHalo.material.opacity = mix * 0.8 * clearVis;
    stars.material.opacity = mix * (1 - cl * 0.92);
  }

  const outlineDark = makeOutline(0x1c3b28, 1.02);
  const outlineLight = makeOutline(0xffffff, 1.045);
  const preview = makePlacementPreview();
  const particles = makeParticles();
  const music = FC.createMusicSystem ? FC.createMusicSystem({ disabled: !!shot, volume: musicVol, muted: musicMuted }) : null;
  touchControls = FC.createTouchControls
    ? FC.createTouchControls({
        onPause: function () {
          openPause();
        },
        onGesture: function () {
          if (music) music.unlock();
          try {
            audio();
          } catch (err) {}
        },
      })
    : null;
  const weather = FC.createWeatherSystem ? FC.createWeatherSystem(world, scene, { reduced: reduced, forced: params.get("weather") }) : null;
  const teamRocket = FC.createTeamRocketSystem ? FC.createTeamRocketSystem(world, scene) : null;
  const pokemon = FC.createPokemonSystem
    ? FC.createPokemonSystem(world, scene, {
        onHit: function () {
          blip(740, 0.09, "sine", 0.045);
        },
        onWobble: function () {
          blip(340, 0.07, "triangle", 0.035);
        },
        onCatch: function (id, spec) {
          const cid = canonicalSpeciesId(id) || id;
          caught[cid] = (caught[cid] || 0) + 1;
          seen[cid] = 1;
          updatePokedexBadge();
          if (pokedexOpen) renderPokedex();
          showCatchToast("¡Atrapaste a " + spec.name + "!");
          blip(587, 0.1, "sine", 0.05);
          setTimeout(function () {
            blip(880, 0.16, "sine", 0.05);
          }, 95);
          savePokedex(false);
          saveGame();
        },
      })
    : null;
  const fogNormal = scene.fog.color.clone();
  const _look = new THREE.Vector3();
  const _throwOrigin = new THREE.Vector3();
  const _throwRight = new THREE.Vector3();
  const _throwUp = new THREE.Vector3();
  let lastPokeTargetKey = "";

  const playBtn = document.getElementById("play");
  const title = document.getElementById("title-screen");
  const hud = document.getElementById("hud");
  const pauseEl = document.getElementById("pause");
  const pokedexEl = document.getElementById("pokedex");
  const pokedexBadge = document.getElementById("pokedex-badge");
  const pokedexSummary = document.getElementById("pokedex-summary");
  const companionBar = document.getElementById("companion-bar");
  const companionLabel = document.getElementById("companion-label");
  const recallCompanionBtn = document.getElementById("recall-companion");
  const pokedexSearch = document.getElementById("pokedex-search");
  const pokedexGrid = document.getElementById("pokedex-grid");
  const pokedexMore = document.getElementById("pokedex-more");
  const pokedexClose = document.getElementById("pokedex-close");
  const pokedexResetBtn = document.getElementById("pokedex-reset");
  const openPokedexBtn = document.getElementById("open-pokedex");
  const inventoryEl = document.getElementById("inventory");
  const invHoverName = document.getElementById("inv-hover-name");
  const invMaterialsEl = document.getElementById("inv-materials");
  const invFurnitureEl = document.getElementById("inv-furniture");
  const invDoorsEl = document.getElementById("inv-doors");
  const invLightingEl = document.getElementById("inv-lighting");
  const invPokeballsEl = document.getElementById("inv-pokeballs");
  const inventoryClose = document.getElementById("inventory-close");
  const openInventoryBtn = document.getElementById("open-inventory");
  const visitParkBtn = document.getElementById("visit-park");
  const equippedIndicator = document.getElementById("equipped-indicator");
  const equippedCanvas = document.getElementById("equipped-canvas");
  const equippedNameEl = document.getElementById("equipped-name");
  let dexFilter = "all";
  let dexLimit = 60;
  const catchToast = document.getElementById("catch-toast");
  const hint = document.getElementById("hint");
  const lookHint = document.getElementById("look-hint");
  const pokeTarget = document.getElementById("poke-target");
  const blockName = document.getElementById("block-name");
  const resumeBtn = document.getElementById("resume");
  const fullBtn = document.getElementById("full");
  const resetBtn = document.getElementById("reset");
  const menuStatus = document.getElementById("menu-status");
  buildInventory();
  updateEquippedHUD();
  updatePokedexBadge();
  markSens();
  markMusic();

  if (shot) document.body.classList.add("shot");

  function disarmReset() {
    resetArmed = false;
    resetBtn.textContent = "Borrar construcciones";
    resetBtn.classList.remove("armed");
  }

  function disarmDexReset() {
    dexResetArmed = false;
    if (pokedexResetBtn) {
      pokedexResetBtn.textContent = "Reiniciar Pokédex";
      pokedexResetBtn.classList.remove("armed");
    }
  }

  function resetPokedex() {
    if (!dexResetArmed) {
      dexResetArmed = true;
      if (pokedexResetBtn) {
        pokedexResetBtn.textContent = "¿Seguro? Pulsa otra vez para reiniciar";
        pokedexResetBtn.classList.add("armed");
      }
      return;
    }
    disarmDexReset();
    caught = {};
    seen = {};
    companionId = null;
    if (pokemon && pokemon.recallCompanion) pokemon.recallCompanion(false);
    lastPokeTargetKey = "";
    dexFilter = "all";
    dexLimit = 60;
    if (pokedexSearch) pokedexSearch.value = "";
    document.querySelectorAll(".pokedex-filters button").forEach(function (b) {
      b.classList.toggle("on", b.getAttribute("data-filter") === "all");
    });
    updatePokedexBadge();
    renderPokedex();
    savePokedex(true);
    saveGame();
    showCatchToast("Pokédex reiniciada");
  }

  function resumeGame() {
    disarmReset();
    paused = false;
    pauseEl.hidden = true;
    const isTouch = !!(touchControls && touchControls.state.enabled);
    lookHint.hidden = isTouch || document.pointerLockElement === renderer.domElement;
    if (!isTouch && renderer.domElement.requestPointerLock) {
      const lock = renderer.domElement.requestPointerLock();
      if (lock && lock.catch) lock.catch(function () {});
    }
  }

  function isFullscreen() {
    return !!(document.fullscreenElement || document.webkitFullscreenElement);
  }

  function syncFullLabel() {
    const active = isFullscreen();
    fullBtn.textContent = active ? "Exit Fullscreen" : "Fullscreen";
    fullBtn.setAttribute("aria-pressed", active ? "true" : "false");
    onResize();
    requestAnimationFrame(onResize);
  }

  function toggleFullscreen() {
    const root = document.documentElement;
    let req = null;
    try {
      if (isFullscreen()) {
        if (document.exitFullscreen) req = document.exitFullscreen();
        else if (document.webkitExitFullscreen) req = document.webkitExitFullscreen();
      } else {
        if (root.requestFullscreen) req = root.requestFullscreen();
        else if (root.webkitRequestFullscreen) req = root.webkitRequestFullscreen();
      }
    } catch (err) {}
    if (req && req.catch) req.catch(function () {});
  }

  function clearControls() {
    keys.clear();
    mouse.left = false;
    mouse.right = false;
    mouse.rightEdge = false;
    mouse.ignoreUntilUp = false;
    breakState.time = 0;
  }

  function openPause() {
    if (!started || shot || paused || pokedexOpen || inventoryOpen) return;
    clearControls();
    paused = true;
    pauseEl.hidden = false;
    saveGame();
    lookHint.hidden = true;
  }

  function openInventory() {
    if (!started || shot) return;
    clearControls();
    inventoryOpen = true;
    pokedexOpen = false;
    paused = false;
    pauseEl.hidden = true;
    pokedexEl.hidden = true;
    syncInventorySelection();
    if (invHoverName) invHoverName.textContent = "Equipado: " + (FC.NAMES[equippedId] || "Bloque");
    if (inventoryEl) inventoryEl.hidden = false;
    lookHint.hidden = true;
    if (document.pointerLockElement === renderer.domElement && document.exitPointerLock) {
      document.exitPointerLock();
    }
  }

  function closeInventory(relock) {
    if (!inventoryOpen) return;
    inventoryOpen = false;
    if (inventoryEl) inventoryEl.hidden = true;
    updateEquippedHUD();
    saveGame();
    if (relock && !shot && !(touchControls && touchControls.state.enabled) && renderer.domElement.requestPointerLock) {
      const lock = renderer.domElement.requestPointerLock();
      if (lock && lock.catch) lock.catch(function () {});
    }
  }

  function openPokedex() {
    if (!started || shot) return;
    clearControls();
    pokedexOpen = true;
    inventoryOpen = false;
    paused = false;
    pauseEl.hidden = true;
    if (inventoryEl) inventoryEl.hidden = true;
    disarmDexReset();
    dexLimit = 60;
    renderPokedex();
    pokedexEl.hidden = false;
    lookHint.hidden = true;
    if (document.pointerLockElement === renderer.domElement && document.exitPointerLock) {
      document.exitPointerLock();
    }
  }

  function closePokedex(relock) {
    if (!pokedexOpen) return;
    disarmDexReset();
    pokedexOpen = false;
    pokedexEl.hidden = true;
    if (relock && !shot && !(touchControls && touchControls.state.enabled) && renderer.domElement.requestPointerLock) {
      const lock = renderer.domElement.requestPointerLock();
      if (lock && lock.catch) lock.catch(function () {});
    }
  }

  function updatePokedexBadge() {
    if (!pokedexBadge || !FC.POKEMON_SPECIES) return;
    const total = Object.keys(FC.POKEMON_SPECIES).length;
    let unique = 0;
    Object.keys(FC.POKEMON_SPECIES).forEach(function (id) {
      if (caught[id] > 0) unique++;
    });
    pokedexBadge.textContent = "Pokédex " + unique + "/" + total + " · P";
  }

  function renderPokedex() {
    if (!pokedexGrid || !FC.POKEMON_SPECIES) return;
    const ids = FC.POKEMON_ORDER || Object.keys(FC.POKEMON_SPECIES);
    const query = pokedexSearch ? pokedexSearch.value.trim().toLowerCase() : "";
    let unique = 0;
    let totalCaught = 0;
    const matched = [];
    for (let i = 0; i < ids.length; i++) {
      const id = ids[i];
      const spec = FC.POKEMON_SPECIES[id];
      const count = caught[id] || 0;
      if (count > 0) {
        unique++;
        totalCaught += count;
      }
      if (dexFilter === "caught" && count <= 0) continue;
      if (dexFilter === "missing" && count > 0) continue;
      if (query) {
        const numStr = "#" + spec.dex;
        const padStr = ("000" + spec.dex).slice(-3);
        const nameMatch = spec.name.toLowerCase().indexOf(query) >= 0;
        const typeMatch = spec.type.toLowerCase().indexOf(query) >= 0;
        const numMatch = numStr.indexOf(query) >= 0 || String(spec.dex).indexOf(query) >= 0 || padStr.indexOf(query) >= 0;
        if (!nameMatch && !typeMatch && !numMatch) continue;
      }
      matched.push(id);
    }

    const shown = Math.min(matched.length, dexLimit);
    const frag = document.createDocumentFragment();
    for (let i = 0; i < shown; i++) {
      const id = matched[i];
      const spec = FC.POKEMON_SPECIES[id];
      const count = caught[id] || 0;
      const card = document.createElement("div");
      card.className = "dex-entry " + (count > 0 ? "caught" : "locked");
      const thumbWrap = document.createElement("div");
      thumbWrap.className = "dex-thumb-wrap";
      if (count > 0 && spec.color) {
        thumbWrap.style.background = spec.color + "24";
      }
      const img = document.createElement("img");
      img.className = "dex-thumb";
      img.alt = count > 0 ? spec.name : "Pokémon sin descubrir";
      img.loading = "lazy";
      img.decoding = "async";
      img.src =
        "https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/" +
        spec.dex +
        ".png";
      img.addEventListener("error", function () {
        if (img.dataset.fallback) return;
        img.dataset.fallback = "1";
        if (FC.renderPokemonThumb) {
          const dataUrl = FC.renderPokemonThumb(id);
          if (dataUrl) img.src = dataUrl;
        }
      });
      thumbWrap.appendChild(img);

      const info = document.createElement("div");
      info.className = "dex-info";
      const nm = document.createElement("div");
      nm.className = "dex-name";
      const numEl = document.createElement("span");
      numEl.className = "dex-num";
      numEl.textContent = "#" + ("000" + spec.dex).slice(-3);
      nm.appendChild(numEl);
      const isDiscovered = count > 0 || !!seen[id];
      nm.appendChild(document.createTextNode(" " + (isDiscovered ? spec.name : "???")));
      if (count > 0) {
        const badge = document.createElement("span");
        badge.className = "dex-count";
        badge.textContent = "×" + count;
        nm.appendChild(badge);
      } else if (seen[id]) {
        const seenBadge = document.createElement("span");
        seenBadge.className = "dex-count";
        seenBadge.textContent = "Avistado";
        nm.appendChild(seenBadge);
      }
      const meta = document.createElement("div");
      meta.className = "dex-meta";
      meta.textContent = spec.type + " · " + spec.biomeHint;
      info.appendChild(nm);
      info.appendChild(meta);
      if (count > 0) {
        const isActive = companionId === id;
        if (isActive) card.classList.add("is-companion");
        const compBtn = document.createElement("button");
        compBtn.type = "button";
        compBtn.className = "companion-btn" + (isActive ? " recall" : "");
        compBtn.textContent = isActive ? "Recall Companion" : "Set as Companion";
        compBtn.addEventListener("click", function () {
          if (companionId === id) {
            recallActiveCompanion();
          } else {
            summonCompanion(id);
          }
        });
        info.appendChild(compBtn);
      }
      card.appendChild(thumbWrap);
      card.appendChild(info);
      frag.appendChild(card);
    }
    pokedexGrid.innerHTML = "";
    pokedexGrid.appendChild(frag);
    if (companionBar && companionLabel) {
      const cSpec = companionId && FC.POKEMON_SPECIES[companionId];
      companionBar.hidden = !cSpec;
      if (cSpec) {
        companionLabel.textContent = "★ Companion: #" + ("000" + cSpec.dex).slice(-3) + " " + cSpec.name;
      }
    }
    if (pokedexMore) {
      const rem = matched.length - shown;
      pokedexMore.hidden = rem <= 0;
      if (rem > 0) pokedexMore.textContent = "Mostrar más (" + rem + " restantes)";
    }
    pokedexSummary.textContent = unique + " / " + ids.length + " especies · " + totalCaught + " atrapados";
  }

  function summonCompanion(id) {
    if (!id || !(caught[id] > 0) || !pokemon || !pokemon.setCompanion) return;
    const spec = FC.POKEMON_SPECIES && FC.POKEMON_SPECIES[id];
    if (!spec) return;
    companionId = id;
    pokemon.setCompanion(id, player.pos, camera.rotation.y, true);
    saveGame();
    renderPokedex();
    showCatchToast("¡Adelante, " + spec.name + "!");
    blip(523, 0.08, "sine", 0.045);
    setTimeout(function () {
      blip(784, 0.12, "sine", 0.045);
    }, 85);
    if (pokedexOpen) closePokedex(true);
  }

  function recallActiveCompanion() {
    if (!companionId) return;
    const spec = FC.POKEMON_SPECIES && FC.POKEMON_SPECIES[companionId];
    companionId = null;
    if (pokemon && pokemon.recallCompanion) pokemon.recallCompanion(true);
    saveGame();
    renderPokedex();
    showCatchToast(spec ? "¡Regresa, " + spec.name + "!" : "Compañero guardado en su Pokébola");
    blip(440, 0.09, "triangle", 0.04);
  }

  function showCatchToast(text) {
    if (!catchToast) return;
    catchToast.textContent = text;
    catchToast.hidden = false;
    toastUntil = performance.now() + 3000;
  }

  playBtn.addEventListener("click", begin);
  resumeBtn.addEventListener("click", resumeGame);
  if (openInventoryBtn) openInventoryBtn.addEventListener("click", openInventory);
  if (visitParkBtn) {
    visitParkBtn.addEventListener("click", function () {
      if (!FC.PARK) return;
      const pk = FC.PARK;
      player.pos.set(pk.entranceX + 0.5, pk.y, pk.entranceZ + 9.5);
      player.vel.set(0, 0, 0);
      player.flying = false;
      camera.rotation.y = 0;
      camera.rotation.x = 0.06;
      enqueueAround();
      showCatchToast("Bienvenido al Pokémon Conservation Park");
      resumeGame();
    });
  }
  if (equippedIndicator) equippedIndicator.addEventListener("click", openInventory);
  if (inventoryClose) {
    inventoryClose.addEventListener("click", function () {
      closeInventory(true);
    });
  }
  if (openPokedexBtn) openPokedexBtn.addEventListener("click", openPokedex);
  if (pokedexBadge) pokedexBadge.addEventListener("click", openPokedex);
  if (pokedexClose) {
    pokedexClose.addEventListener("click", function () {
      closePokedex(true);
    });
  }
  if (pokedexResetBtn) pokedexResetBtn.addEventListener("click", resetPokedex);
  if (recallCompanionBtn) recallCompanionBtn.addEventListener("click", recallActiveCompanion);
  if (pokedexSearch) {
    pokedexSearch.addEventListener("input", function () {
      dexLimit = 60;
      renderPokedex();
    });
  }
  if (pokedexMore) {
    pokedexMore.addEventListener("click", function () {
      dexLimit += 80;
      renderPokedex();
    });
  }
  document.querySelectorAll(".pokedex-filters button").forEach(function (btn) {
    btn.addEventListener("click", function () {
      dexFilter = btn.getAttribute("data-filter") || "all";
      dexLimit = 60;
      document.querySelectorAll(".pokedex-filters button").forEach(function (b) {
        b.classList.toggle("on", b === btn);
      });
      renderPokedex();
    });
  });
  fullBtn.addEventListener("click", toggleFullscreen);
  document.addEventListener("fullscreenchange", syncFullLabel);
  document.addEventListener("webkitfullscreenchange", syncFullLabel);
  resetBtn.addEventListener("click", wipeBuilds);
  document.querySelectorAll(".sens button[data-sens]").forEach(function (btn) {
    btn.addEventListener("click", function () {
      sens = Number(btn.getAttribute("data-sens"));
      markSens();
      saveGame();
    });
  });
  document.querySelectorAll(".music-ctrl button[data-music]").forEach(function (btn) {
    btn.addEventListener("click", function () {
      const val = Number(btn.getAttribute("data-music"));
      if (val <= 0) {
        musicMuted = true;
      } else {
        musicMuted = false;
        musicVol = val;
      }
      if (music) {
        music.unlock();
        music.setVolume(musicVol);
        music.setMuted(musicMuted);
      }
      markMusic();
      saveGame();
    });
  });
  renderer.domElement.addEventListener("click", function () {
    if (
      started &&
      !paused &&
      !pokedexOpen &&
      !inventoryOpen &&
      !(touchControls && touchControls.state.enabled) &&
      renderer.domElement.requestPointerLock &&
      document.pointerLockElement !== renderer.domElement
    ) {
      const lock = renderer.domElement.requestPointerLock();
      if (lock && lock.catch) lock.catch(function () {});
    }
  });
  document.addEventListener("pointerlockchange", function () {
    const locked = document.pointerLockElement === renderer.domElement;
    if (locked) sawLock = true;
    if (!started || shot) return;
    if (locked) {
      paused = false;
      pokedexOpen = false;
      inventoryOpen = false;
      pauseEl.hidden = true;
      pokedexEl.hidden = true;
      if (inventoryEl) inventoryEl.hidden = true;
      // Prevent the click that locked the pointer from accidentally breaking or placing a block
      if (mouse.left || mouse.right) mouse.ignoreUntilUp = true;
      mouse.rightEdge = false;
      breakState.time = 0;
      disarmReset();
    } else if (sawLock && !pokedexOpen && !inventoryOpen) {
      openPause();
    }
    lookHint.hidden = locked || paused || pokedexOpen || inventoryOpen;
  });
  menuReady = true;
  document.addEventListener("mousemove", function (event) {
    if (document.pointerLockElement !== renderer.domElement) return;
    camera.rotation.y -= event.movementX * sens;
    camera.rotation.x -= event.movementY * sens;
    if (camera.rotation.x > 1.45) camera.rotation.x = 1.45;
    if (camera.rotation.x < -1.45) camera.rotation.x = -1.45;
  });
  window.addEventListener("resize", onResize);
  window.addEventListener("beforeunload", function () {
    savePokedex(false);
    saveGame();
  });
  document.addEventListener("visibilitychange", function () {
    if (music) music.setTabHidden(document.hidden);
    if (document.hidden) {
      savePokedex(false);
      saveGame();
    }
  });

  let audioCtx = null;
  function audio() {
    if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === "suspended") audioCtx.resume();
    return audioCtx;
  }
  function blip(freq, dur, type, vol) {
    if (shot) return;
    try {
      const ctx = audio();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(vol, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + dur);
    } catch (err) {}
  }
  function crunch() {
    if (shot) return;
    try {
      const ctx = audio();
      const count = Math.floor(ctx.sampleRate * 0.07);
      const buffer = ctx.createBuffer(1, count, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < count; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / count);
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      const gain = ctx.createGain();
      gain.gain.value = 0.05;
      src.connect(gain);
      gain.connect(ctx.destination);
      src.start();
    } catch (err) {}
  }

  enqueueAround();
  let shellDone = false;
  let acc = 0;
  let last = performance.now();
  let saveAt = 0;
  let hintUntil = 0;
  let shotStable = 0;
  requestAnimationFrame(loop);

  function begin() {
    if (!shellDone) return;
    started = true;
    title.hidden = true;
    hud.hidden = false;
    hintUntil = performance.now() + 8000;
    camera.rotation.order = "YXZ";
    camera.rotation.y = spawnFacing.yaw;
    camera.rotation.x = highCam ? -0.62 : spawnFacing.pitch;
    unstick();
    if (companionId && caught[companionId] > 0 && pokemon && pokemon.setCompanion && !pokemon.getCompanion()) {
      pokemon.setCompanion(companionId, player.pos, camera.rotation.y, false);
    }
    try {
      audio();
    } catch (err) {}
    if (music) {
      music.unlock();
      music.setTrack("gameplay");
    }
    if (!shot && !(touchControls && touchControls.state.enabled) && renderer.domElement.requestPointerLock) {
      const lock = renderer.domElement.requestPointerLock();
      if (lock && lock.catch) lock.catch(function () {});
    }
  }

  function loop(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (music) {
      music.setTrack(!started || paused || pokedexOpen || inventoryOpen ? "menu" : "gameplay");
      music.update(dt);
    }
    if (touchControls && touchControls.state.enabled) {
      const activePlay = started && !paused && !pokedexOpen && !inventoryOpen && !shot;
      touchControls.setVisible(activePlay);
      if (activePlay) {
        touchControls.setContext(FC.isPokeball(equippedId), player.flying);
        if (touchControls.state.lookDX || touchControls.state.lookDY) {
          const touchSens = sens * 1.45;
          camera.rotation.y -= touchControls.state.lookDX * touchSens;
          camera.rotation.x -= touchControls.state.lookDY * touchSens;
          if (camera.rotation.x > 1.45) camera.rotation.x = 1.45;
          if (camera.rotation.x < -1.45) camera.rotation.x = -1.45;
        }
        if (touchControls.state.flyEdge) {
          player.flying = !player.flying;
          player.vel.y = 0;
        }
      }
    }
    if (!shellDone) {
      pump(2);
      if (countMeshed(2) >= 25 || countMeshed(1) >= 9) {
        shellDone = true;
        playBtn.disabled = false;
        playBtn.textContent = "Jugar";
        resumeBtn.disabled = false;
        menuStatus.hidden = true;
      }
    } else if (!started) {
      pump(2);
      if (!reduced) camera.rotation.y += dt * 0.07;
      camera.rotation.x = -0.24;
      camera.position.set(player.pos.x, player.pos.y + player.eye + 1.2, player.pos.z);
    } else {
      pump(shot ? 4 : 1);
      if (!paused && !pokedexOpen && !inventoryOpen && !shot) {
        acc += dt;
        let first = true;
        let steps = 0;
        while (acc >= 1 / 60 && steps < 5) {
          const input = gatherInput();
          if (!first) input.jumpPressed = false;
          if (edges.fly) {
            player.flying = !player.flying;
            player.vel.y = 0;
            edges.fly = false;
            blip(player.flying ? 680 : 420, 0.08, "sine", 0.03);
          }
          const wasFly = player.flying;
          FC.updatePlayer(player, world, camera, input, 1 / 60);
          if (player.justToggledFly && player.flying !== wasFly) blip(player.flying ? 680 : 420, 0.08, "sine", 0.03);
          if (player.jumped) blip(320, 0.07, "sine", 0.03);
          interact(1 / 60, input);
          first = false;
          acc -= 1 / 60;
          steps++;
        }
      } else if (shot) {
        camera.position.set(player.pos.x, player.pos.y + player.eye, player.pos.z);
      }
      if (now > saveAt) {
        saveAt = now + 4000;
        saveGame();
      }
      if (started && now > hintUntil) hint.classList.add("gone");
      if (catchToast && !catchToast.hidden && now > toastUntil) catchToast.hidden = true;
      lookHint.hidden =
      shot ||
      paused ||
      pokedexOpen ||
      inventoryOpen ||
      !!(touchControls && touchControls.state.enabled) ||
      document.pointerLockElement === renderer.domElement;
    }

    if (Math.floor(now / 400) !== Math.floor((now - dt * 1000) / 400)) enqueueAround();
    if (Math.floor(now / 1500) !== Math.floor((now - dt * 1000) / 1500)) disposeFar();

    applySky(currentSkyMix());
    sky.position.copy(camera.position);
    stars.position.copy(camera.position);
    sun.position.copy(camera.position).addScaledVector(sunAim, 340);
    moon.position.copy(camera.position).addScaledVector(moonAim, 330);
    halo.position.copy(sun.position);
    moonHalo.position.copy(moon.position);
    const eyeBlock = world.get(Math.floor(camera.position.x), Math.floor(camera.position.y), Math.floor(camera.position.z));
    if (eyeBlock === FC.WATER) {
      scene.fog.color.copy(fogWaterDay).lerp(fogWaterNight, skyShown < 0 ? 0 : skyShown);
      scene.fog.near = 1;
      scene.fog.far = 24;
    } else {
      scene.fog.color.copy(fogNormal);
      const rainHaze = FC.WEATHER_STATE ? FC.WEATHER_STATE.rainIntensity || 0 : 0;
      scene.fog.near = 36 - rainHaze * 10;
      scene.fog.far = 74 - rainHaze * 16;
    }
    updateParticles(dt);
    updateSkyClouds(dt);
    updateAmbience(dt, now);
    updateFirePits(now);
    if (weather && shellDone && !paused && !pokedexOpen && !inventoryOpen) weather.update(dt, player.pos, skyShown < 0 ? 0 : skyShown);
    if (!reduced) {
      waterTex.texture.offset.x = (now * 0.00018) % 1;
      waterTex.texture.offset.y = (now * 0.00011 + Math.sin(now * 0.0009) * 0.03) % 1;
      if (now > waterAnimAt) {
        waterAnimAt = now + 110;
        waterTex.paint((now * 0.0018) % (Math.PI * 2));
        waterTex.texture.needsUpdate = true;
      }
      mats.water.opacity = 0.78 + Math.sin(now * 0.0024) * 0.04;
    }
    if (pokemon && shellDone && !paused && !pokedexOpen && !inventoryOpen) pokemon.update(dt, player.pos, camera.rotation.y, skyShown < 0 ? 0 : skyShown);
    if (teamRocket && shellDone && !paused && !pokedexOpen && !inventoryOpen) teamRocket.update(dt, player.pos, camera, pokemon);
    if (pokeTarget && pokemon) {
      if (started && !paused && !pokedexOpen && !inventoryOpen && !shot) {
        camera.getWorldDirection(_look);
        const looked = pokemon.findLookedAt(camera.position, _look, 18);
        if (looked) {
          const sp = looked.spec;
          if (!seen[looked.id]) {
            seen[looked.id] = 1;
            savePokedex(false);
          }
          const got = caught[looked.id] > 0;
          const isComp = !!looked.isCompanion;
          const key = looked.id + ":" + (got ? 1 : 0) + ":" + (isComp ? 1 : 0);
          if (key !== lastPokeTargetKey) {
            lastPokeTargetKey = key;
            pokeTarget.innerHTML =
              '<span class="pt-dot" style="background:' +
              sp.color +
              '"></span>' +
              (isComp ? "★ " : "") +
              "#" +
              sp.dex +
              " " +
              sp.name +
              " · " +
              (isComp ? "Compañero" : sp.type + (got ? " ✓" : ""));
          }
          pokeTarget.hidden = false;
        } else {
          lastPokeTargetKey = "";
          pokeTarget.hidden = true;
        }
      } else {
        lastPokeTargetKey = "";
        pokeTarget.hidden = true;
      }
    }
    const holdingBall = FC.isPokeball(equippedId);
    const activeVariant = holdingBall ? pokeballVariant(equippedId) : null;
    if (throwAnim > 0) throwAnim = Math.max(0, throwAnim - dt * 4.5);
    const bobX = reduced ? 0 : Math.cos(player.bob * 0.5) * 0.014;
    const bobY = reduced ? 0 : Math.abs(Math.sin(player.bob * 0.5)) * 0.018;
    const swing = Math.sin(throwAnim * Math.PI);
    ["red", "blue", "black"].forEach(function (v) {
      const b = heldBalls[v];
      if (!b) return;
      b.visible = started && !shot && !paused && !pokedexOpen && !inventoryOpen && activeVariant === v;
      if (b.visible) {
        b.position.set(0.38 + bobX - swing * 0.08, -0.3 - bobY + swing * 0.14, -0.62 - swing * 0.18);
        b.rotation.set(0.18 - swing * 0.9, -0.45 + swing * 0.4, 0.08);
      }
    });
    const showTarget = started && !paused && !pokedexOpen && !inventoryOpen && !shot && !holdingBall && targetRef.hit && targetRef.hit.id !== FC.AIR;
    outlineDark.visible = !!showTarget;
    outlineLight.visible = !!showTarget;
    if (showTarget) {
      const hit = targetRef.hit;
      outlineDark.position.set(hit.x + 0.5, hit.y + 0.5, hit.z + 0.5);
      outlineLight.position.copy(outlineDark.position);
      blockName.hidden = false;
      if (FC.isDoor(hit.id)) {
        const isOpen = hit.id === FC.DOOR_X_OPEN || hit.id === FC.DOOR_Z_OPEN;
        blockName.textContent = isOpen ? "Puerta (abierta) · Clic derecho cierra" : "Puerta · Clic derecho abre";
      } else {
        blockName.textContent = FC.NAMES[hit.id] || "Bloque";
      }
    } else {
      blockName.hidden = true;
    }

    // Transparent 3D placement preview showing exact grid-aligned cell before placing
    const place = showTarget && targetRef.place ? targetRef.place : null;
    if (place && !FC.isDoor(targetRef.hit.id)) {
      preview.group.visible = true;
      let sx = 1;
      let sy = 1;
      let sz = 1;
      let yOff = 0.5;
      if (place.id === FC.BED) {
        sy = 0.62;
        yOff = 0.31;
      } else if (place.id === FC.FIRE_PIT) {
        sy = 0.36;
        yOff = 0.18;
      } else if (place.id === FC.WINDOW_X || place.id === FC.DOOR_X_CLOSED) {
        sz = 0.18;
      } else if (place.id === FC.WINDOW_Z || place.id === FC.DOOR_Z_CLOSED) {
        sx = 0.18;
      }
      preview.group.position.set(place.x + 0.5, place.y + yOff, place.z + 0.5);
      preview.group.scale.set(sx, sy, sz);
      if (place.valid) {
        preview.fillMat.color.setHex(0x44e8a8);
        preview.fillMat.opacity = 0.3;
        preview.edgeMat.color.setHex(0x9affd6);
      } else {
        preview.fillMat.color.setHex(0xff5252);
        preview.fillMat.opacity = 0.28;
        preview.edgeMat.color.setHex(0xff9c9c);
      }
    } else {
      preview.group.visible = false;
    }
    renderer.render(scene, camera);

    if (shot && shellDone && aroundReady(highCam ? 3 : 4)) {
      shotStable++;
      if (shotStable > 8) document.title = "SHOT_READY";
    } else if (shot) shotStable = 0;

    if (touchControls) touchControls.consumeEdges();
    requestAnimationFrame(loop);
  }

  function computePlacementTarget(hit, itemId) {
    if (!hit || FC.isPokeball(itemId)) return null;
    // Replacing plants (tall grass / flowers) snaps directly into that ground cell instead of floating above it
    const replaceInPlace = FC.isPlant(hit.id) && !FC.isPlant(itemId);
    const px = replaceInPlace ? hit.x : hit.x + hit.nx;
    const py = replaceInPlace ? hit.y : hit.y + hit.ny;
    const pz = replaceInPlace ? hit.z : hit.z + hit.nz;
    const id = resolvePlacedId(itemId, px, py, pz);
    const inBounds = py > 0 && py < FC.HEIGHT - 1;
    const existing = inBounds ? world.get(px, py, pz) : FC.BEDROCK;
    const canRep = inBounds && FC.canReplace(existing, id);
    const needsFloor = id === FC.BED || id === FC.FIRE_PIT || FC.isPlant(id);
    const hasFloor = !needsFloor || (py > 0 && FC.isSolid(world.get(px, py - 1, pz)));
    const hitsPlayer = FC.isSolid(id) && FC.blockHitsPlayer(player, px, py, pz);
    return {
      x: px,
      y: py,
      z: pz,
      id: id,
      valid: !!(canRep && hasFloor && !hitsPlayer),
    };
  }

  function interact(dt, input) {
    const touchActive = !!(touchControls && touchControls.state.enabled);
    const locked = document.pointerLockElement === renderer.domElement || shot || touchActive;
    camera.getWorldDirection(_look);
    throwCooldown = Math.max(0, throwCooldown - dt);
    breakState.wait = Math.max(0, breakState.wait - dt);
    breakState.breakCooldown = Math.max(0, breakState.breakCooldown - dt);

    const rightPressed = mouse.rightEdge || (touchActive && touchControls.state.useEdge);
    const breakHeld = (mouse.left && !mouse.right) || (touchActive && touchControls.state.breakHold);
    mouse.rightEdge = false;

    if (FC.isPokeball(equippedId)) {
      targetRef.hit = null;
      targetRef.place = null;
      breakState.time = 0;
      const throwTrigger =
        (!mouse.ignoreUntilUp && (mouse.left || mouse.right)) ||
        (touchActive && (touchControls.state.useEdge || touchControls.state.useHold));
      if (throwTrigger && locked && throwCooldown <= 0 && pokemon) {
        _throwRight.setFromMatrixColumn(camera.matrixWorld, 0).normalize();
        _throwUp.setFromMatrixColumn(camera.matrixWorld, 1).normalize();
        _throwOrigin
          .copy(camera.position)
          .addScaledVector(_look, 0.55)
          .addScaledVector(_throwRight, 0.24)
          .addScaledVector(_throwUp, -0.14);
        pokemon.throwBall(_throwOrigin, _look, player.vel, pokeballVariant(equippedId));
        throwCooldown = 0.36;
        throwAnim = 1;
        blip(560, 0.08, "triangle", 0.04);
      }
      return;
    }

    const hit = locked
      ? FC.raycast(world, camera.position.x, camera.position.y, camera.position.z, _look.x, _look.y, _look.z, 6, true)
      : null;
    targetRef.hit = hit;
    targetRef.place = hit ? computePlacementTarget(hit, equippedId) : null;

    if (input.copy && hit && hit.id !== FC.BEDROCK) {
      equipItem(hit.id);
    }

    if (mouse.ignoreUntilUp || !locked || !hit) {
      breakState.time = 0;
      return;
    }

    // Strictly separate Break and Place/Interact so they never interfere (works on mouse & iPad touch!)
    if (breakHeld) {
      if (hit.id !== FC.BEDROCK && breakState.breakCooldown <= 0) {
        if (breakState.x !== hit.x || breakState.y !== hit.y || breakState.z !== hit.z) {
          breakState.time = 0;
          breakState.x = hit.x;
          breakState.y = hit.y;
          breakState.z = hit.z;
        }
        breakState.time += dt;
        if (breakState.time >= FC.hardness(hit.id)) {
          const id = hit.id;
          world.set(hit.x, hit.y, hit.z, FC.AIR);
          remeshAt(hit.x, hit.z);
          burst(hit.x + 0.5, hit.y + 0.5, hit.z + 0.5, id);
          crunch();
          breakState.time = 0;
          breakState.breakCooldown = 0.22;
        }
      }
      return;
    }

    breakState.time = 0;

    if (mouse.right && !mouse.left && (rightPressed || breakState.wait <= 0)) {
      // Right-clicking an existing Door toggles it open/closed
      if (FC.isDoor(hit.id)) {
        if (rightPressed) {
          const nextDoor = FC.toggleDoor(hit.id);
          world.set(hit.x, hit.y, hit.z, nextDoor);
          remeshAt(hit.x, hit.z);
          blip(nextDoor === FC.DOOR_X_OPEN || nextDoor === FC.DOOR_Z_OPEN ? 320 : 220, 0.07, "triangle", 0.04);
          breakState.wait = 0.28;
        }
        return;
      }
      const place = targetRef.place;
      if (place && place.valid) {
        world.set(place.x, place.y, place.z, place.id);
        remeshAt(place.x, place.z);
        blip(520, 0.05, "square", 0.03);
        breakState.wait = 0.24;
      } else if (rightPressed) {
        blip(140, 0.05, "sine", 0.025);
        breakState.wait = 0.2;
      }
    }
  }

  function resolvePlacedId(id, px, py, pz) {
    if (!FC.isDoor(id) && !FC.isWindow(id)) return id;
    const wallX = FC.isSolid(world.get(px - 1, py, pz)) || FC.isSolid(world.get(px + 1, py, pz));
    const wallZ = FC.isSolid(world.get(px, py, pz - 1)) || FC.isSolid(world.get(px, py, pz + 1));
    let alongZ = false;
    if (wallZ && !wallX) alongZ = true;
    else if (wallX && !wallZ) alongZ = false;
    else alongZ = Math.abs(_look.x) > Math.abs(_look.z);
    if (FC.isDoor(id)) return alongZ ? FC.DOOR_Z_CLOSED : FC.DOOR_X_CLOSED;
    return alongZ ? FC.WINDOW_Z : FC.WINDOW_X;
  }

  function remeshAt(x, z) {
    const cx = Math.floor(x / FC.CS);
    const cz = Math.floor(z / FC.CS);
    const lx = x - cx * FC.CS;
    const lz = z - cz * FC.CS;
    const spots = [[cx, cz]];
    if (lx === 0) spots.push([cx - 1, cz]);
    if (lx === FC.CS - 1) spots.push([cx + 1, cz]);
    if (lz === 0) spots.push([cx, cz - 1]);
    if (lz === FC.CS - 1) spots.push([cx, cz + 1]);
    for (let i = 0; i < spots.length; i++) {
      const chunk = world.chunks.get(spots[i][0] + "," + spots[i][1]);
      if (chunk && chunk.meshed) attachMesh(chunk);
    }
  }

  function enqueueAround() {
    const pcx = Math.floor(player.pos.x / FC.CS);
    const pcz = Math.floor(player.pos.z / FC.CS);
    for (let dz = -PLAY_R; dz <= PLAY_R; dz++) {
      for (let dx = -PLAY_R; dx <= PLAY_R; dx++) {
        if (dx * dx + dz * dz > PLAY_R * PLAY_R) continue;
        const cx = pcx + dx;
        const cz = pcz + dz;
        const key = cx + "," + cz;
        const existing = world.chunks.get(key);
        if (existing && existing.meshed) continue;
        if (queued.has(key)) continue;
        queued.add(key);
        queue.push({ cx: cx, cz: cz });
      }
    }
  }

  function pump(limit) {
    const pcx = player.pos.x / FC.CS;
    const pcz = player.pos.z / FC.CS;
    let built = 0;
    let guard = 0;
    while (built < limit && queue.length && guard < 40) {
      guard++;
      let best = 0;
      let bestD = Infinity;
      for (let i = 0; i < queue.length; i++) {
        const d = (queue[i].cx + 0.5 - pcx) * (queue[i].cx + 0.5 - pcx) + (queue[i].cz + 0.5 - pcz) * (queue[i].cz + 0.5 - pcz);
        if (d < bestD) {
          bestD = d;
          best = i;
        }
      }
      const job = queue.splice(best, 1)[0];
      queued.delete(job.cx + "," + job.cz);
      if (bestD > (PLAY_R + 1) * (PLAY_R + 1)) continue;
      const chunk = world.ensureData(job.cx, job.cz);
      if (!chunk.meshed) {
        attachMesh(chunk);
        built++;
      }
    }
  }

  function attachMesh(chunk) {
    removeMesh(chunk);
    const built = FC.buildChunkGeometry(world, chunk.cx, chunk.cz);
    const ox = chunk.cx * FC.CS;
    const oz = chunk.cz * FC.CS;
    if (built.opaque) {
      chunk.opaque = new THREE.Mesh(built.opaque, mats.opaque);
      chunk.opaque.position.set(ox, 0, oz);
      scene.add(chunk.opaque);
    }
    if (built.plants) {
      chunk.plants = new THREE.Mesh(built.plants, mats.plants);
      chunk.plants.position.set(ox, 0, oz);
      scene.add(chunk.plants);
    }
    if (built.water) {
      chunk.water = new THREE.Mesh(built.water, mats.water);
      chunk.water.position.set(ox, 0, oz);
      chunk.water.renderOrder = 2;
      scene.add(chunk.water);
    }
    chunk.firePits = built.firePits || [];
    syncChunkFirePits(chunk, true);
    chunk.meshed = true;
  }

  function removeMesh(chunk) {
    if (!chunk) return;
    syncChunkFirePits(chunk, false);
    ["opaque", "plants", "water"].forEach(function (key) {
      if (!chunk[key]) return;
      scene.remove(chunk[key]);
      chunk[key].geometry.dispose();
      chunk[key] = null;
    });
    chunk.meshed = false;
  }

  function syncChunkFirePits(chunk, add) {
    if (!chunk || !chunk.firePits) return;
    for (let i = 0; i < chunk.firePits.length; i++) {
      const fp = chunk.firePits[i];
      const key = fp[0] + "," + fp[1] + "," + fp[2];
      if (add) {
        if (firePitFlames.has(key)) continue;
        const g = new THREE.Group();
        const outer = new THREE.Mesh(flameOuterGeo, flameOuterMat);
        outer.position.y = 0.48;
        const inner = new THREE.Mesh(flameInnerGeo, flameInnerMat);
        inner.position.y = 0.54;
        const glow = new THREE.Sprite(flameGlowMat);
        glow.scale.set(2.2, 2.2, 1);
        glow.position.y = 0.62;
        g.add(outer);
        g.add(inner);
        g.add(glow);
        g.position.set(fp[0] + 0.5, fp[1], fp[2] + 0.5);
        scene.add(g);
        firePitFlames.set(key, { group: g, outer: outer, inner: inner, glow: glow, phase: (fp[0] * 1.7 + fp[2] * 2.3) % 6.28 });
      } else {
        const entry = firePitFlames.get(key);
        if (entry) {
          scene.remove(entry.group);
          firePitFlames.delete(key);
        }
      }
    }
  }

  function updateFirePits(now) {
    if (!firePitFlames.size) return;
    const t = now * 0.008;
    firePitFlames.forEach(function (f) {
      const flick = reduced ? 1 : 0.85 + Math.sin(t + f.phase) * 0.18 + Math.cos(t * 1.7 + f.phase) * 0.08;
      f.outer.scale.set(1, flick, 1);
      f.inner.scale.set(1, 0.8 + Math.sin(t * 1.5 + f.phase) * 0.24, 1);
      f.outer.rotation.y = reduced ? 0 : t * 0.35 + f.phase;
      f.glow.scale.set(2.1 * flick, 2.1 * flick, 1);
    });
  }

  function disposeFar() {
    const pcx = Math.floor(player.pos.x / FC.CS);
    const pcz = Math.floor(player.pos.z / FC.CS);
    const limit = (PLAY_R + 3) * (PLAY_R + 3);
    const drop = [];
    world.chunks.forEach(function (chunk, key) {
      const dx = chunk.cx - pcx;
      const dz = chunk.cz - pcz;
      if (dx * dx + dz * dz > limit) drop.push(key);
    });
    for (let i = 0; i < drop.length; i++) {
      removeMesh(world.chunks.get(drop[i]));
      world.chunks.delete(drop[i]);
    }
  }

  function countMeshed(radius) {
    const pcx = Math.floor(player.pos.x / FC.CS);
    const pcz = Math.floor(player.pos.z / FC.CS);
    let n = 0;
    for (let dz = -radius; dz <= radius; dz++) {
      for (let dx = -radius; dx <= radius; dx++) {
        const chunk = world.chunks.get(pcx + dx + "," + (pcz + dz));
        if (chunk && chunk.meshed) n++;
      }
    }
    return n;
  }

  function aroundReady(radius) {
    const pcx = Math.floor(player.pos.x / FC.CS);
    const pcz = Math.floor(player.pos.z / FC.CS);
    for (let dz = -radius; dz <= radius; dz++) {
      for (let dx = -radius; dx <= radius; dx++) {
        if (dx * dx + dz * dz > radius * radius) continue;
        const chunk = world.chunks.get(pcx + dx + "," + (pcz + dz));
        if (!chunk || !chunk.meshed) return false;
      }
    }
    return queue.length < 8;
  }

  function unstick() {
    let guard = 0;
    while (FC.playerOverlaps(world, player.pos.x, player.pos.y, player.pos.z, player.radius, player.height) && guard < 16) {
      player.pos.y += 1;
      guard++;
    }
  }

  function paintItemIcon(canvas, id) {
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, 48, 48);
    if (FC.isPokeball(id)) {
      const topCol = id === FC.POKEBALL_BLUE ? "#2c78d8" : id === FC.POKEBALL_BLACK ? "#282a34" : "#e83834";
      const stripeCol = id === FC.POKEBALL_BLUE ? "#e83834" : id === FC.POKEBALL_BLACK ? "#f6c82e" : null;
      ctx.fillStyle = "#222228";
      ctx.fillRect(8, 8, 32, 32);
      ctx.fillStyle = topCol;
      ctx.fillRect(11, 11, 26, 11);
      if (stripeCol) {
        ctx.fillStyle = stripeCol;
        ctx.fillRect(13, 11, 5, 9);
        ctx.fillRect(30, 11, 5, 9);
        ctx.fillRect(18, 11, 12, 3);
      }
      ctx.fillStyle = "#f6f6f2";
      ctx.fillRect(11, 26, 26, 11);
      ctx.fillStyle = "#222228";
      ctx.fillRect(19, 19, 10, 10);
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(21, 21, 6, 6);
    } else if (id === FC.BED) {
      // Crisp voxel bed icon (wooden frame + red blanket + white pillow)
      ctx.fillStyle = "#8c582c";
      ctx.fillRect(4, 28, 40, 10);
      ctx.fillRect(6, 36, 6, 6);
      ctx.fillRect(36, 36, 6, 6);
      ctx.fillStyle = "#d83c3c";
      ctx.fillRect(14, 18, 28, 12);
      ctx.fillStyle = "#fafaf6";
      ctx.fillRect(6, 14, 12, 14);
    } else if (id === FC.FIRE_PIT) {
      // Stone ring + glowing orange/yellow voxel flames
      ctx.fillStyle = "#6c727e";
      ctx.fillRect(6, 32, 36, 10);
      ctx.fillStyle = "#342824";
      ctx.fillRect(10, 34, 28, 6);
      ctx.fillStyle = "#ff5a18";
      ctx.fillRect(14, 16, 20, 18);
      ctx.fillRect(18, 10, 12, 10);
      ctx.fillStyle = "#ffdf48";
      ctx.fillRect(18, 20, 12, 14);
      ctx.fillRect(21, 14, 6, 8);
    } else {
      const tile = FC.isPlant(id) ? FC.plantTile(id) : FC.tileFor(id, id === FC.BOOKSHELF ? "px" : "py");
      const col = tile % 16;
      const row = (tile / 16) | 0;
      ctx.drawImage(atlas.canvas, col * 16, row * 16, 16, 16, 4, 4, 40, 40);
    }
  }

  function updateEquippedHUD() {
    if (equippedCanvas) paintItemIcon(equippedCanvas, equippedId);
    if (equippedNameEl) equippedNameEl.textContent = FC.NAMES[equippedId] || "Bloque";
  }

  function equipItem(id) {
    if (FC.isDoor(id)) id = FC.DOOR_X_CLOSED;
    else if (FC.isWindow(id)) id = FC.WINDOW_X;
    equippedId = id;
    updateEquippedHUD();
    syncInventorySelection();
  }

  function syncInventorySelection() {
    document.querySelectorAll(".inv-item").forEach(function (btn) {
      btn.classList.toggle("sel", Number(btn.dataset.id) === equippedId);
    });
  }

  function buildInventorySection(container, ids) {
    if (!container || !ids) return;
    container.innerHTML = "";
    for (let i = 0; i < ids.length; i++) {
      const id = ids[i];
      const name = FC.NAMES[id] || "Bloque";
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "inv-item" + (id === equippedId ? " sel" : "");
      btn.dataset.id = String(id);
      btn.title = name;
      const canvas = document.createElement("canvas");
      canvas.width = 48;
      canvas.height = 48;
      paintItemIcon(canvas, id);
      const label = document.createElement("span");
      label.className = "inv-item-label";
      label.textContent = name;
      btn.appendChild(canvas);
      btn.appendChild(label);
      btn.addEventListener("mouseenter", function () {
        if (invHoverName) invHoverName.textContent = name;
      });
      btn.addEventListener("mouseleave", function () {
        if (invHoverName) invHoverName.textContent = "Equipado: " + (FC.NAMES[equippedId] || "Bloque");
      });
      btn.addEventListener("click", function () {
        equipItem(id);
        if (invHoverName) invHoverName.textContent = "Equipado: " + name;
        blip(520, 0.05, "sine", 0.03);
      });
      container.appendChild(btn);
    }
  }

  function buildInventory() {
    buildInventorySection(invMaterialsEl, FC.BUILDING_MATERIALS);
    buildInventorySection(invFurnitureEl, FC.FURNITURE_ITEMS);
    buildInventorySection(invDoorsEl, FC.DOOR_WINDOW_ITEMS);
    buildInventorySection(invLightingEl, FC.LIGHTING_ITEMS);
    buildInventorySection(invPokeballsEl, FC.POKEBALL_ITEMS);
  }

  function markSens() {
    document.querySelectorAll(".sens button[data-sens]").forEach(function (btn) {
      btn.classList.toggle("on", Math.abs(Number(btn.getAttribute("data-sens")) - sens) < 0.0001);
    });
  }

  function markMusic() {
    document.querySelectorAll(".music-ctrl button[data-music]").forEach(function (btn) {
      const val = Number(btn.getAttribute("data-music"));
      const active = musicMuted ? val <= 0 : val > 0 && Math.abs(val - musicVol) < 0.05;
      btn.classList.toggle("on", active);
    });
  }

  function burst(x, y, z, id) {
    const tile = FC.isPlant(id) ? FC.plantTile(id) : FC.tileFor(id, "py");
    const color = FC.sampleTileColor(atlas.canvas, tile);
    let made = 0;
    for (let i = 0; i < particles.length && made < 8; i++) {
      const p = particles[i];
      if (p.life > 0) continue;
      p.life = reduced ? 0.12 : 0.45;
      p.mesh.visible = true;
      p.mesh.position.set(x + (Math.random() - 0.5) * 0.6, y + (Math.random() - 0.5) * 0.6, z + (Math.random() - 0.5) * 0.6);
      p.vel.set((Math.random() - 0.5) * 3.2, Math.random() * 3.4, (Math.random() - 0.5) * 3.2);
      p.mat.color.setHex(color);
      made++;
    }
  }

  function updateParticles(dt) {
    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      if (p.life <= 0) continue;
      p.life -= dt;
      if (!reduced) {
        p.vel.y -= 12 * dt;
        p.mesh.position.addScaledVector(p.vel, dt);
      }
      if (p.life <= 0) p.mesh.visible = false;
    }
  }

  function makeParticles() {
    const list = [];
    const geo = new THREE.BoxGeometry(0.16, 0.16, 0.16);
    for (let i = 0; i < 24; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, fog: true });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.visible = false;
      scene.add(mesh);
      list.push({ mesh: mesh, mat: mat, vel: new THREE.Vector3(), life: 0 });
    }
    return list;
  }

  function makeOutline(color, size) {
    const lines = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(size, size, size)),
      new THREE.LineBasicMaterial({ color: color, fog: false })
    );
    lines.visible = false;
    lines.frustumCulled = false;
    scene.add(lines);
    return lines;
  }

  function makePlacementPreview() {
    const group = new THREE.Group();
    const boxGeo = new THREE.BoxGeometry(0.996, 0.996, 0.996);
    const fillMat = new THREE.MeshBasicMaterial({
      color: 0x44e8a8,
      transparent: true,
      opacity: 0.3,
      depthWrite: false,
      fog: true,
    });
    const fillMesh = new THREE.Mesh(boxGeo, fillMat);
    const edgeMat = new THREE.LineBasicMaterial({ color: 0x9affd6, fog: false });
    const edgeLines = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1.01, 1.01, 1.01)), edgeMat);
    group.add(fillMesh);
    group.add(edgeLines);
    group.visible = false;
    group.frustumCulled = false;
    group.renderOrder = 4;
    scene.add(group);
    return { group: group, fillMat: fillMat, edgeMat: edgeMat };
  }

  function fillSky(mesh, colors, zenithHex, midHex, horizonHex, belowHex) {
    const pos = mesh.geometry.attributes.position;
    const zenith = new THREE.Color(zenithHex);
    const mid = new THREE.Color(midHex);
    const horizon = new THREE.Color(horizonHex);
    const below = new THREE.Color(belowHex);
    const tmp = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i) / 430;
      if (y > 0) {
        tmp.copy(horizon).lerp(mid, FC.smoothstep(0, 0.28, y));
        tmp.lerp(zenith, FC.smoothstep(0.18, 0.85, y));
      } else tmp.copy(horizon).lerp(below, FC.smoothstep(0, 0.45, -y));
      colors[i * 3] = tmp.r;
      colors[i * 3 + 1] = tmp.g;
      colors[i * 3 + 2] = tmp.b;
    }
  }

  function makeSky() {
    const geo = new THREE.SphereGeometry(430, 28, 18);
    const colors = new Float32Array(geo.attributes.position.count * 3);
    geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    const mesh = new THREE.Mesh(
      geo,
      new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false })
    );
    mesh.frustumCulled = false;
    mesh.renderOrder = -2;
    fillSky(mesh, colors, 0x3c8dff, 0x79d4ff, 0xfff0cc, 0xc6e7ff);
    return mesh;
  }

  function makeStars() {
    const positions = [];
    let seed = 99;
    function rnd() {
      seed = (seed * 16807 + 13) % 2147483647;
      return seed / 2147483647;
    }
    for (let i = 0; i < 42; i++) {
      const y = 0.22 + rnd() * 0.72;
      const ang = rnd() * Math.PI * 2;
      const ring = Math.sqrt(Math.max(0, 1 - y * y));
      positions.push(Math.cos(ang) * ring * 400, y * 400, Math.sin(ang) * ring * 400);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({
      color: 0xfff8e6,
      size: 4,
      sizeAttenuation: false,
      fog: false,
      depthWrite: false,
      transparent: true,
      opacity: 0,
    });
    const pts = new THREE.Points(geo, mat);
    pts.frustumCulled = false;
    pts.renderOrder = -2;
    return pts;
  }

  function makeSkyClouds() {
    const group = new THREE.Group();
    const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.86, fog: false, depthWrite: false });
    const list = [];
    let seed = 4242;
    function rnd() {
      seed = (seed * 16807 + 17) % 2147483647;
      return seed / 2147483647;
    }
    for (let i = 0; i < 20; i++) {
      const cluster = new THREE.Group();
      const puffs = 2 + ((rnd() * 3) | 0);
      for (let p = 0; p < puffs; p++) {
        const w = 6 + rnd() * 10;
        const d = 5 + rnd() * 8;
        const h = 1.6 + rnd() * 1.4;
        const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
        mesh.position.set((rnd() - 0.5) * 9, (rnd() - 0.5) * 1.2, (rnd() - 0.5) * 7);
        cluster.add(mesh);
      }
      const ox = (rnd() - 0.5) * 180;
      const oz = (rnd() - 0.5) * 180;
      const oy = 78 + rnd() * 10;
      cluster.position.set(ox, oy, oz);
      group.add(cluster);
      list.push({ mesh: cluster, ox: ox, oy: oy, oz: oz, speed: 0.7 + rnd() * 0.9 });
    }
    return { group: group, mat: mat, list: list };
  }

  function updateSkyClouds(dt) {
    const px = player.pos.x;
    const pz = player.pos.z;
    for (let i = 0; i < skyClouds.list.length; i++) {
      const c = skyClouds.list[i];
      if (!reduced) {
        c.ox += c.speed * dt;
        if (c.ox > 95) c.ox -= 190;
      }
      c.mesh.position.set(px + c.ox, c.oy, pz + c.oz);
    }
  }

  function makeAmbience() {
    const group = new THREE.Group();
    const geo = new THREE.BoxGeometry(0.08, 0.08, 0.08);
    const mat = new THREE.MeshBasicMaterial({ color: 0xffe875, transparent: true, opacity: 0.75, fog: true });
    const list = [];
    for (let i = 0; i < 32; i++) {
      const mesh = new THREE.Mesh(geo, mat);
      const ox = (Math.random() - 0.5) * 34;
      const oy = (Math.random() - 0.2) * 10;
      const oz = (Math.random() - 0.5) * 34;
      group.add(mesh);
      list.push({ mesh: mesh, ox: ox, oy: oy, oz: oz, phase: Math.random() * Math.PI * 2, spd: 0.6 + Math.random() * 1.1 });
    }
    return { group: group, mat: mat, list: list };
  }

  function updateAmbience(dt, now) {
    if (reduced) {
      ambience.group.visible = false;
      return;
    }
    const t = now * 0.001;
    const px = player.pos.x;
    const py = player.pos.y;
    const pz = player.pos.z;
    for (let i = 0; i < ambience.list.length; i++) {
      const a = ambience.list[i];
      a.ox += Math.sin(t * a.spd + a.phase) * dt * 0.7;
      a.oz += Math.cos(t * a.spd * 0.8 + a.phase) * dt * 0.7;
      if (a.ox > 18) a.ox -= 36;
      if (a.ox < -18) a.ox += 36;
      if (a.oz > 18) a.oz -= 36;
      if (a.oz < -18) a.oz += 36;
      a.mesh.position.set(px + a.ox, py + 1.2 + a.oy + Math.sin(t * 1.8 + a.phase) * 0.5, pz + a.oz);
    }
  }

  function makeHalo() {
    const canvas = document.createElement("canvas");
    canvas.width = 128;
    canvas.height = 128;
    const ctx = canvas.getContext("2d");
    const g = ctx.createRadialGradient(64, 64, 8, 64, 64, 64);
    g.addColorStop(0, "rgba(255,250,220,0.95)");
    g.addColorStop(0.35, "rgba(255,226,140,0.35)");
    g.addColorStop(1, "rgba(255,220,120,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  function onResize() {
    const w = window.innerWidth || 1;
    const h = window.innerHeight || 1;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.setSize(w, h);
  }

  function saveGame() {
    if (!started && !save) return;
    savePokedex(false);
    try {
      localStorage.setItem(
        SAVE_KEY,
        JSON.stringify({
          edits: world.exportEdits(),
          player: {
            x: player.pos.x,
            y: player.pos.y,
            z: player.pos.z,
            yaw: camera.rotation.y,
            pitch: camera.rotation.x,
            flying: player.flying,
          },
          sens: sens,
          musicVol: musicVol,
          musicMuted: musicMuted,
          caught: caught,
          companionId: companionId,
          equippedId: equippedId,
        })
      );
    } catch (err) {}
  }

  function loadSave() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return null;
      return JSON.parse(raw);
    } catch (err) {
      return null;
    }
  }

  function wipeBuilds() {
    if (!resetArmed) {
      resetArmed = true;
      resetBtn.textContent = "¿Seguro? Pulsa otra vez";
      resetBtn.classList.add("armed");
      return;
    }
    disarmReset();
    world.chunks.forEach(removeMesh);
    world.chunks.clear();
    world.clearEdits();
    if (pokemon) pokemon.clear();
    spawn = world.findSpawn();
    spawnFacing.yaw = spawn.yaw || 0;
    spawnFacing.pitch = spawn.pitch == null ? -0.22 : spawn.pitch;
    player.pos.set(spawn.x, spawn.y, spawn.z);
    player.vel.set(0, 0, 0);
    player.flying = false;
    camera.rotation.y = spawnFacing.yaw;
    camera.rotation.x = spawnFacing.pitch;
    saveGame();
    queue.length = 0;
    queued.clear();
    enqueueAround();
    shellDone = false;
    playBtn.disabled = true;
    playBtn.textContent = "Preparando el mundo…";
    resumeBtn.disabled = true;
    menuStatus.hidden = false;
    menuStatus.textContent = "Preparando el mundo…";
  }

  if (shot) {
    shellDone = false;
    started = true;
    title.hidden = true;
    hud.hidden = true;
  }
})();
