/* Dynamic Weather System: occasional unpredictable rainfall (drizzle, moderate, heavy),
 * smooth clear <-> cloudy <-> rain transitions, GPU-batched raindrops, ground splashes,
 * water-surface ripples, evaporating puddles, and gentle procedural rain audio.
 */
(function () {
  const FC = (window.FC = window.FC || {});

  FC.WEATHER_STATE = {
    mode: "clear",
    cloudiness: 0,
    rainIntensity: 0,
    wetness: 0,
  };

  function createWeatherSystem(world, scene, options) {
    const opts = options || {};
    const reduced = !!opts.reduced;
    const forced = opts.forced || null; // "clear" | "cloudy" | "drizzle" | "rain" | "heavy"

    // Weather state machine: mostly clear skies, occasional unpredictable rain events
    let phase = "clear"; // "clear" | "gathering" | "raining" | "clearing"
    let rainTier = "drizzle"; // "drizzle" | "rain" | "heavy"
    let timer = 95 + Math.random() * 115; // 1.5 - 3.5 minutes of clear weather initially
    let targetCloud = 0;
    let targetRain = 0;
    let cloudiness = 0;
    let rainIntensity = 0;
    let wetness = 0;

    if (forced === "clear") {
      phase = "clear";
      targetCloud = 0;
      targetRain = 0;
      timer = 99999;
    } else if (forced === "cloudy") {
      phase = "gathering";
      targetCloud = 0.85;
      targetRain = 0;
      cloudiness = 0.85;
      timer = 99999;
    } else if (forced === "drizzle" || forced === "rain" || forced === "heavy") {
      phase = "raining";
      rainTier = forced;
      targetCloud = forced === "heavy" ? 1.0 : forced === "rain" ? 0.9 : 0.72;
      targetRain = forced === "heavy" ? 1.0 : forced === "rain" ? 0.68 : 0.35;
      cloudiness = targetCloud;
      rainIntensity = targetRain;
      wetness = Math.min(1, targetRain * 0.9);
      timer = 99999;
    }

    function advanceWeather() {
      if (forced) {
        timer = 99999;
        return;
      }
      if (phase === "clear") {
        // Clouds begin gathering naturally
        phase = "gathering";
        targetCloud = 0.72 + Math.random() * 0.25;
        targetRain = 0;
        timer = 18 + Math.random() * 16;
      } else if (phase === "gathering") {
        // Occasionally clouds pass without rain (25%), otherwise start drizzle/moderate/heavy rain
        const roll = Math.random();
        if (roll < 0.22) {
          phase = "clearing";
          targetCloud = 0;
          targetRain = 0;
          timer = 16 + Math.random() * 12;
        } else {
          phase = "raining";
          if (roll < 0.6) {
            rainTier = "drizzle";
            targetRain = 0.34;
            targetCloud = 0.74;
          } else if (roll < 0.88) {
            rainTier = "rain";
            targetRain = 0.68;
            targetCloud = 0.9;
          } else {
            rainTier = "heavy";
            targetRain = 1.0;
            targetCloud = 1.0;
          }
          timer = 38 + Math.random() * 48;
        }
      } else if (phase === "raining") {
        // Rain tapers off into clearing clouds
        phase = "clearing";
        targetRain = 0;
        targetCloud = 0.35;
        timer = 14 + Math.random() * 12;
      } else {
        // Return to bright clear skies for a long stretch
        phase = "clear";
        targetCloud = 0;
        targetRain = 0;
        timer = 100 + Math.random() * 130;
      }
    }

    // 1. Single-draw-call GPU Raindrop Streaks (THREE.LineSegments)
    const MAX_DROPS = reduced ? 140 : 420;
    const dropPos = new Float32Array(MAX_DROPS * 6);
    const dropData = [];
    for (let i = 0; i < MAX_DROPS; i++) {
      dropData.push({
        ox: (Math.random() - 0.5) * 26,
        oy: Math.random() * 18,
        oz: (Math.random() - 0.5) * 26,
        spd: 14 + Math.random() * 6,
        len: 0.42 + Math.random() * 0.24,
      });
    }
    const rainGeo = new THREE.BufferGeometry();
    rainGeo.setAttribute("position", new THREE.BufferAttribute(dropPos, 3));
    rainGeo.setDrawRange(0, 0);
    const rainMat = new THREE.LineBasicMaterial({
      color: 0xcbe8ff,
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
      fog: true,
    });
    const rainLines = new THREE.LineSegments(rainGeo, rainMat);
    rainLines.frustumCulled = false;
    rainLines.renderOrder = 3;
    scene.add(rainLines);

    // 2. Pooled Ground Rain Splashes (tiny voxel mist pops on solid ground/roofs)
    const SPLASH_POOL = reduced ? 10 : 28;
    const splashGeo = new THREE.BoxGeometry(0.08, 0.08, 0.08);
    const splashMat = new THREE.MeshBasicMaterial({
      color: 0xd8f2ff,
      transparent: true,
      opacity: 0.65,
      depthWrite: false,
      fog: true,
    });
    const splashes = [];
    for (let i = 0; i < SPLASH_POOL; i++) {
      const m = new THREE.Mesh(splashGeo, splashMat);
      m.visible = false;
      scene.add(m);
      splashes.push({ mesh: m, vx: 0, vy: 0, vz: 0, life: 0, maxLife: 0.26 });
    }
    let splashCursor = 0;

    // 3. Pooled Water-Surface Raindrop Ripples (expanding hollow rings on rivers, lakes, ponds)
    const RIPPLE_POOL = reduced ? 10 : 24;
    const rippleGeo = new THREE.RingGeometry(0.14, 0.2, 8);
    rippleGeo.rotateX(-Math.PI / 2);
    const ripples = [];
    for (let i = 0; i < RIPPLE_POOL; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xe4f8ff,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        fog: true,
      });
      const m = new THREE.Mesh(rippleGeo, mat);
      m.visible = false;
      m.renderOrder = 3;
      scene.add(m);
      ripples.push({ mesh: m, mat: mat, life: 0, maxLife: 0.72 });
    }
    let rippleCursor = 0;

    // 4. Pooled Reflective Rain Puddles on flat open terrain (appear during rain, evaporate when sunny)
    const PUDDLE_POOL = reduced ? 8 : 18;
    const puddleGeo = new THREE.PlaneGeometry(0.92, 0.92);
    puddleGeo.rotateX(-Math.PI / 2);
    const puddleMat = new THREE.MeshBasicMaterial({
      color: 0x6ea6cc,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      fog: true,
    });
    const puddles = [];
    for (let i = 0; i < PUDDLE_POOL; i++) {
      const m = new THREE.Mesh(puddleGeo, puddleMat);
      m.visible = false;
      m.renderOrder = 2;
      scene.add(m);
      puddles.push({ mesh: m, x: 0, y: 0, z: 0, active: false });
    }
    let puddleTimer = 0;
    let splashTimer = 0;
    let rippleTimer = 0;

    function findExposedTop(bx, refY, bz) {
      const top = Math.min(FC.HEIGHT - 3, Math.floor(refY) + 12);
      const bot = Math.max(2, Math.floor(refY) - 10);
      for (let y = top; y >= bot; y--) {
        const id = world.get(bx, y, bz);
        if (id === FC.WATER) return { y: y + 1 - 0.1, isWater: true, id: id };
        if (FC.isSolid(id)) return { y: y + 1, isWater: false, id: id };
      }
      return null;
    }

    function spawnSplash(x, y, z) {
      const s = splashes[splashCursor];
      splashCursor = (splashCursor + 1) % SPLASH_POOL;
      s.mesh.position.set(x, y + 0.04, z);
      s.vx = (Math.random() - 0.5) * 1.4;
      s.vy = 1.4 + Math.random() * 1.2;
      s.vz = (Math.random() - 0.5) * 1.4;
      s.maxLife = 0.2 + Math.random() * 0.12;
      s.life = s.maxLife;
      s.mesh.scale.set(1, 1, 1);
      s.mesh.visible = true;
    }

    function spawnWaterRipple(x, y, z) {
      const r = ripples[rippleCursor];
      rippleCursor = (rippleCursor + 1) % RIPPLE_POOL;
      r.mesh.position.set(x, y + 0.015, z);
      r.maxLife = 0.65 + Math.random() * 0.3;
      r.life = r.maxLife;
      r.mesh.scale.set(0.45, 1, 0.45);
      r.mat.opacity = 0.62;
      r.mesh.visible = true;
    }

    function refreshPuddles(px, py, pz) {
      for (let i = 0; i < PUDDLE_POOL; i++) {
        const p = puddles[i];
        if (p.active) {
          const dx = p.x - px;
          const dz = p.z - pz;
          if (dx * dx + dz * dz > 20 * 20 || !FC.isSolid(world.get(Math.floor(p.x), p.y - 1, Math.floor(p.z))) || FC.isSolid(world.get(Math.floor(p.x), p.y, Math.floor(p.z)))) {
            p.active = false;
            p.mesh.visible = false;
          }
        }
        if (!p.active && wetness > 0.22) {
          const wx = Math.floor(px + (Math.random() - 0.5) * 28);
          const wz = Math.floor(pz + (Math.random() - 0.5) * 28);
          const hit = findExposedTop(wx, py, wz);
          if (hit && !hit.isWater && hit.id !== FC.LEAVES && hit.id !== FC.PINE_LEAVES && hit.id !== FC.SNOW && !FC.isCustomShape(hit.id)) {
            const cur = world.get(wx, hit.y, wz);
            if (cur === FC.AIR) {
              p.x = wx + 0.5;
              p.y = hit.y;
              p.z = wz + 0.5;
              p.active = true;
              const sc = 0.65 + Math.random() * 0.45;
              p.mesh.position.set(p.x, p.y + 0.022, p.z);
              p.mesh.scale.set(sc, 1, sc);
              p.mesh.visible = true;
            }
          }
        }
      }
    }

    function update(dt, playerPos, nightMix) {
      timer -= dt;
      if (timer <= 0) advanceWeather();

      // Smooth transitions between clear, cloudy, and rain intensities
      const cloudRate = 0.14;
      const rainRate = 0.24;
      cloudiness += (targetCloud - cloudiness) * Math.min(1, dt * cloudRate);
      rainIntensity += (targetRain - rainIntensity) * Math.min(1, dt * rainRate);
      if (Math.abs(cloudiness - targetCloud) < 0.002) cloudiness = targetCloud;
      if (Math.abs(rainIntensity - targetRain) < 0.002) rainIntensity = targetRain;

      // Surfaces grow wet during rain and gradually dry out once rain stops
      if (rainIntensity > 0.08) {
        wetness = Math.min(1, wetness + dt * (0.08 + rainIntensity * 0.14));
      } else {
        wetness = Math.max(0, wetness - dt * 0.055);
      }

      // Publish live weather state for sky lighting & Pokémon reactions
      FC.WEATHER_STATE.mode = rainIntensity > 0.08 ? rainTier : cloudiness > 0.35 ? "cloudy" : "clear";
      FC.WEATHER_STATE.cloudiness = cloudiness;
      FC.WEATHER_STATE.rainIntensity = rainIntensity;
      FC.WEATHER_STATE.wetness = wetness;

      const px = playerPos.x;
      const py = playerPos.y;
      const pz = playerPos.z;

      // Update batched raindrops (only draw active fraction scaled by rainIntensity)
      const activeDrops = rainIntensity > 0.03 ? Math.max(24, Math.floor(MAX_DROPS * rainIntensity)) : 0;
      if (activeDrops > 0) {
        rainLines.visible = true;
        rainMat.opacity = (0.26 + rainIntensity * 0.32) * (1 - nightMix * 0.25);
        rainMat.color.setHex(nightMix > 0.5 ? 0x8aa8d4 : 0xd2ecff);
        const windX = 1.6 + rainIntensity * 2.2;
        const posArr = rainGeo.attributes.position.array;
        for (let i = 0; i < activeDrops; i++) {
          const d = dropData[i];
          const fall = d.spd * (0.85 + rainIntensity * 0.45) * dt;
          d.oy -= fall;
          d.ox += windX * dt;
          if (d.oy < -3 || d.ox > 13) {
            d.ox = (Math.random() - 0.5) * 26;
            d.oy = 10 + Math.random() * 8;
            d.oz = (Math.random() - 0.5) * 26;
          }
          const x = px + d.ox;
          const y = py + d.oy;
          const z = pz + d.oz;
          const idx = i * 6;
          posArr[idx] = x;
          posArr[idx + 1] = y;
          posArr[idx + 2] = z;
          posArr[idx + 3] = x - windX * 0.028;
          posArr[idx + 4] = y + d.len * (0.8 + rainIntensity * 0.55);
          posArr[idx + 5] = z;
        }
        rainGeo.attributes.position.needsUpdate = true;
        rainGeo.setDrawRange(0, activeDrops * 2);

        // Spawn occasional ground splashes & water-surface ripples around the player
        splashTimer -= dt;
        if (splashTimer <= 0) {
          splashTimer = Math.max(0.03, 0.14 - rainIntensity * 0.1);
          const sx = Math.floor(px + (Math.random() - 0.5) * 18);
          const sz = Math.floor(pz + (Math.random() - 0.5) * 18);
          const hit = findExposedTop(sx, py, sz);
          if (hit) {
            if (hit.isWater) spawnWaterRipple(sx + Math.random(), hit.y, sz + Math.random());
            else spawnSplash(sx + Math.random(), hit.y, sz + Math.random());
          }
        }

        rippleTimer -= dt;
        if (rippleTimer <= 0) {
          rippleTimer = Math.max(0.05, 0.22 - rainIntensity * 0.15);
          const rx = Math.floor(px + (Math.random() - 0.5) * 22);
          const rz = Math.floor(pz + (Math.random() - 0.5) * 22);
          const hit = findExposedTop(rx, py, rz);
          if (hit && hit.isWater) {
            spawnWaterRipple(rx + Math.random(), hit.y, rz + Math.random());
          }
        }
      } else {
        rainLines.visible = false;
        rainGeo.setDrawRange(0, 0);
      }

      // Animate active splashes
      for (let i = 0; i < SPLASH_POOL; i++) {
        const s = splashes[i];
        if (s.life <= 0) continue;
        s.life -= dt;
        if (s.life <= 0) {
          s.mesh.visible = false;
          continue;
        }
        s.vy -= 12 * dt;
        s.mesh.position.x += s.vx * dt;
        s.mesh.position.y += s.vy * dt;
        s.mesh.position.z += s.vz * dt;
        const sc = Math.max(0.15, s.life / s.maxLife);
        s.mesh.scale.set(sc, sc, sc);
      }

      // Animate expanding water-surface raindrop ripples
      for (let i = 0; i < RIPPLE_POOL; i++) {
        const r = ripples[i];
        if (r.life <= 0) continue;
        r.life -= dt;
        if (r.life <= 0) {
          r.mesh.visible = false;
          continue;
        }
        const t = 1 - r.life / r.maxLife;
        const sc = 0.45 + t * 2.1;
        r.mesh.scale.set(sc, 1, sc);
        r.mat.opacity = (1 - t) * 0.58;
      }

      // Update shimmering wet puddles
      puddleMat.opacity = wetness * 0.36;
      puddleMat.color.setHex(nightMix > 0.5 ? 0x385278 : 0x7cb6dc);
      if (wetness > 0.04) {
        puddleTimer -= dt;
        if (puddleTimer <= 0) {
          puddleTimer = 0.75;
          refreshPuddles(px, py, pz);
        }
      } else {
        for (let i = 0; i < PUDDLE_POOL; i++) {
          if (puddles[i].active) {
            puddles[i].active = false;
            puddles[i].mesh.visible = false;
          }
        }
      }
    }

    return {
      update: update,
      getState: function () {
        return FC.WEATHER_STATE;
      },
    };
  }

  FC.createWeatherSystem = createWeatherSystem;
})();
