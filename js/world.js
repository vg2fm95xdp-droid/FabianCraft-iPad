/* Infinite cubic terrain: hills, forests, rivers, beaches, mountains, clouds. No creatures. */
(function () {
  const FC = window.FC;
  const CS = 16;
  const HEIGHT = 112;
  const WATER = 40;

  function pack(x, z) {
    return x * 1000003 + z;
  }

  function columnInfo(x, z) {
    const cont = FC.fbm(x, z, 4, 0.0026, 2, 0.5, 0, 0);
    const warpA = FC.fbm(x, z, 3, 0.011, 2, 0.5, 12, 4);
    const warpB = FC.fbm(x, z, 3, 0.011, 2, 0.5, 4, 12);
    const wx = x + (warpA - 0.5) * 18;
    const wz = z + (warpB - 0.5) * 18;
    const hill = FC.fbm(wx, wz, 5, 0.015, 2.05, 0.5, 40, 8);
    const roll = FC.fbm(x, z, 3, 0.0055, 2, 0.5, 18, 22);
    const ridgeN = FC.fbm(x, z, 4, 0.0052, 2.1, 0.52, 90, 16);
    const ridge = 1 - Math.abs(ridgeN * 2 - 1);
    const ridgeSharp = ridge * ridge;
    const moist = FC.fbm(x, z, 3, 0.0065, 2, 0.55, 140, 28);
    const riverN = FC.fbm(x + (hill - 0.5) * 20, z + (roll - 0.5) * 20, 3, 0.0046, 2, 0.5, 210, 60);
    const detail = FC.fbm(wx, wz, 2, 0.048, 2, 0.5, 300, 70);

    let h = 54 + (roll - 0.5) * 16 + (hill - 0.5) * 18 + (detail - 0.5) * 3.2;

    const inland = FC.smoothstep(0.3, 0.5, cont);
    const ocean = FC.smoothstep(0.3, 0.1, cont);
    const mount = FC.smoothstep(0.3, 0.7, ridgeSharp) * inland;
    h += mount * (8 + ridgeSharp * 36);

    const oceanFloor = 29 + cont * 14;
    h = FC.lerp(h, oceanFloor, ocean);

    const riverBand = 1 - FC.smoothstep(0.0, 0.16, Math.abs(riverN - 0.5));
    const river = riverBand * (1 - ocean) * (1 - FC.smoothstep(0.22, 0.72, mount));
    h = FC.lerp(h, Math.min(h, WATER - 1), Math.pow(river, 1.65));

    h = Math.round(h);
    if (h < 8) h = 8;
    if (h > HEIGHT - 12) h = HEIGHT - 12;

    let biome;
    let top;
    if (ocean > 0.58 && h < WATER) {
      biome = "ocean";
      top = h < WATER - 5 ? "clay" : "sand";
    } else if (h < WATER && river > 0.32) {
      biome = "river";
      top = detail > 0.62 ? "gravel" : "sand";
    } else if (h < WATER) {
      biome = "lake";
      top = moist > 0.55 ? "dirt" : "sand";
    } else if (h <= WATER + 2 && (ocean > 0.35 || river > 0.38)) {
      biome = "beach";
      top = detail > 0.7 ? "gravel" : "sand";
    } else if ((mount > 0.42 && h >= 60) || h >= 72) {
      biome = "mountain";
      top = h >= 68 ? "snow" : "stone";
    } else if (moist > 0.52 && mount < 0.38 && h < 66) {
      biome = "forest";
      top = "grass";
    } else if (Math.abs(hill - 0.5) > 0.1 || Math.abs(roll - 0.5) > 0.12) {
      biome = "hills";
      top = "grass";
    } else {
      biome = "plains";
      top = "grass";
    }

    return { h: h, biome: biome, top: top, moist: moist, mount: mount, river: river, ocean: ocean, detail: detail };
  }

  function topId(info) {
    if (info.top === "grass") return FC.GRASS;
    if (info.top === "sand") return FC.SAND;
    if (info.top === "gravel") return FC.GRAVEL;
    if (info.top === "snow") return FC.SNOW;
    if (info.top === "stone") return FC.STONE;
    if (info.top === "clay") return FC.CLAY;
    if (info.top === "dirt") return FC.DIRT;
    return FC.GRASS;
  }

  function idx(x, y, z) {
    return x + z * CS + y * CS * CS;
  }

  function caveAt(x, y, z) {
    const n1 = FC.noise3(x * 0.055, y * 0.085, z * 0.055);
    const n2 = FC.noise3(x * 0.055 + 19.2, y * 0.085 + 3.1, z * 0.055 + 7.7);
    const d = (n1 - 0.5) * (n1 - 0.5) + (n2 - 0.5) * (n2 - 0.5);
    return d < 0.0072;
  }

  function treeKind(x, z, info, infoAt) {
    if (info.top === "sand" || info.top === "gravel" || info.top === "snow" || info.top === "clay") return null;
    if (info.biome === "ocean" || info.biome === "river" || info.biome === "lake" || info.biome === "beach") return null;
    if (info.biome === "mountain" && info.top !== "grass" && info.h > 66) return null;
    const forest = info.biome === "forest";
    const hills = info.biome === "hills" || info.biome === "mountain";
    const cell = forest ? 5 : hills ? 8 : 13;
    const gx = Math.floor(x / cell);
    const gz = Math.floor(z / cell);
    const jx = gx * cell + 1 + Math.floor(FC.hash2(gx, gz) * (cell - 2));
    const jz = gz * cell + 1 + Math.floor(FC.hash2(gx + 19, gz - 7) * (cell - 2));
    if (x !== jx || z !== jz) return null;
    if (!forest && FC.hash2(gx + 3, gz + 11) > (hills ? 0.72 : 0.42)) return null;
    for (let i = 0; i < 4; i++) {
      const dx = i === 0 ? 1 : i === 1 ? -1 : 0;
      const dz = i === 2 ? 1 : i === 3 ? -1 : 0;
      const n = infoAt(x + dx, z + dz);
      if (Math.abs(n.h - info.h) > 2) return null;
    }
    if (info.biome === "mountain" || info.h > 58 || (forest && info.moist < 0.62 && FC.hash2(x, z) > 0.55)) return "pine";
    return "oak";
  }

  function createWorld(mode) {
    const chunks = new Map();
    const edits = new Map();
    const flat = mode === "flat";

    function chunkKey(cx, cz) {
      return cx + "," + cz;
    }

    function editBucket(cx, cz) {
      const k = chunkKey(cx, cz);
      let list = edits.get(k);
      if (!list) {
        list = [];
        edits.set(k, list);
      }
      return list;
    }

    function applyEdits(cx, cz, blocks) {
      const list = edits.get(chunkKey(cx, cz));
      if (!list) return;
      const x0 = cx * CS;
      const z0 = cz * CS;
      for (let i = 0; i < list.length; i++) {
        const e = list[i];
        const lx = e[0] - x0;
        const lz = e[2] - z0;
        const y = e[1];
        if (lx >= 0 && lz >= 0 && lx < CS && lz < CS && y >= 0 && y < HEIGHT) {
          blocks[idx(lx, y, lz)] = e[3];
        }
      }
    }

    function stamp(blocks, lx, y, lz, id, overwrite) {
      if (lx < 0 || lz < 0 || lx >= CS || lz >= CS || y < 1 || y >= HEIGHT) return;
      const i = idx(lx, y, lz);
      const cur = blocks[i];
      if (cur === FC.AIR || cur === FC.TALLGRASS || FC.isPlant(cur) || (overwrite && (cur === FC.LEAVES || cur === FC.PINE_LEAVES))) {
        blocks[i] = id;
      }
    }

    function fillColumn(blocks, lx, lz, wx, wz, info) {
      const h = info.h;
      const surface = topId(info);
      for (let y = 0; y < h; y++) {
        let id = FC.STONE;
        if (y === 0) id = FC.BEDROCK;
        else if (y === h - 1) id = surface;
        else if (surface === FC.GRASS && y >= h - 4) id = FC.DIRT;
        else if (surface === FC.SNOW && y >= h - 2 && h < 70) id = FC.DIRT;
        else if (surface === FC.SAND && y >= h - 4) id = y >= h - 2 ? FC.SAND : FC.SANDSTONE;
        else if (surface === FC.GRAVEL && y >= h - 3) id = FC.GRAVEL;
        else if (surface === FC.CLAY && y >= h - 3) id = FC.CLAY;
        else if (surface === FC.DIRT && y >= h - 3) id = FC.DIRT;
        blocks[idx(lx, y, lz)] = id;
      }
      if (!flat && h > 12) {
        const region = FC.noise2(wx * 0.03 + 50, wz * 0.03);
        if (region > 0.46) {
          const mouth = region > 0.74;
          for (let y = 6; y < h - (mouth ? 2 : 6); y++) {
            if (y > 56) break;
            if (caveAt(wx, y, wz)) blocks[idx(lx, y, lz)] = FC.AIR;
          }
        }
      }
      if (h < WATER) {
        for (let y = h; y < WATER; y++) blocks[idx(lx, y, lz)] = FC.WATER;
      }
      if (!flat && h > 70 && h + 8 < HEIGHT) {
        const cloud = FC.fbm(wx, wz, 3, 0.012, 2, 0.5, 500, 42);
        const puff = FC.fbm(wx, wz, 2, 0.035, 2, 0.5, 80, 900);
        if (cloud > 0.6 && puff > 0.42) {
          blocks[idx(lx, 102, lz)] = FC.CLOUD;
          if (cloud > 0.68) {
            blocks[idx(lx, 103, lz)] = FC.CLOUD;
            blocks[idx(lx, 101, lz)] = FC.CLOUD;
          }
          if (cloud > 0.76) blocks[idx(lx, 104, lz)] = FC.CLOUD;
        }
      }
    }

    function decorate(blocks, lx, yBase, lz, wx, wz, info) {
      if (blocks[idx(lx, yBase, lz)] !== FC.AIR) return;
      const below = yBase > 0 ? blocks[idx(lx, yBase - 1, lz)] : FC.AIR;
      const n = FC.hash2(wx + 99, wz - 20);
      const cluster = FC.noise2(wx * 0.16, wz * 0.16);
      const grassy = below === FC.GRASS;
      if (grassy && (info.biome === "plains" || info.biome === "forest" || info.biome === "hills")) {
        if (n > 0.945 && cluster > 0.5) {
          const pick = FC.hash2(wx - 4, wz + 8);
          let flower = FC.FLOWER_Y;
          if (pick > 0.75) flower = FC.FLOWER_R;
          else if (pick > 0.5) flower = FC.FLOWER_B;
          else if (pick > 0.25) flower = FC.FLOWER_P;
          blocks[idx(lx, yBase, lz)] = flower;
          return;
        }
        if (n > 0.85 && cluster > 0.48) {
          blocks[idx(lx, yBase, lz)] = FC.TALLGRASS;
          return;
        }
      }
      if ((info.biome === "beach" || info.biome === "river") && (below === FC.SAND || below === FC.GRAVEL) && n > 0.93) {
        blocks[idx(lx, yBase, lz)] = FC.TALLGRASS;
        return;
      }
      if (info.biome === "beach" && below === FC.SAND && n > 0.96) {
        blocks[idx(lx, yBase, lz)] = FC.SANDSTONE;
      }
    }

    function stampOak(blocks, lx, lz, h) {
      const height = 4 + Math.floor(FC.hash2(lx + 3, lz + 5) * 3);
      for (let i = 0; i < height; i++) stamp(blocks, lx, h + i, lz, FC.LOG, false);
      const top = h + height;
      for (let dy = -2; dy <= 2; dy++) {
        const rad = Math.abs(dy) === 2 ? 1 : 2;
        for (let dz = -rad; dz <= rad; dz++) {
          for (let dx = -rad; dx <= rad; dx++) {
            if (dx === 0 && dz === 0 && dy <= 0) continue;
            if (Math.abs(dx) === rad && Math.abs(dz) === rad && Math.abs(dy) >= 1) continue;
            stamp(blocks, lx + dx, top + dy, lz + dz, FC.LEAVES, true);
          }
        }
      }
    }

    function stampPine(blocks, lx, lz, h, snowCap) {
      const height = 6 + Math.floor(FC.hash2(lx + 8, lz + 2) * 3);
      for (let i = 0; i < height; i++) stamp(blocks, lx, h + i, lz, FC.PINE_LOG, false);
      const top = h + height;
      const radii = [0, 1, 1, 2, 2, 3];
      for (let layer = 0; layer < radii.length; layer++) {
        const rad = radii[layer];
        const y = top - layer;
        for (let dz = -rad; dz <= rad; dz++) {
          for (let dx = -rad; dx <= rad; dx++) {
            if (Math.abs(dx) + Math.abs(dz) > rad + (rad > 0 ? 1 : 0)) continue;
            if (dx === 0 && dz === 0 && layer > 0) continue;
            stamp(blocks, lx + dx, y, lz + dz, FC.PINE_LEAVES, true);
          }
        }
      }
      if (snowCap) stamp(blocks, lx, top + 1, lz, FC.SNOW, false);
    }

    function buildData(cx, cz) {
      const blocks = new Uint8Array(CS * HEIGHT * CS);
      const x0 = cx * CS;
      const z0 = cz * CS;
      if (flat) {
        for (let z = 0; z < CS; z++) {
          for (let x = 0; x < CS; x++) {
            for (let y = 0; y < HEIGHT; y++) {
              let id = FC.AIR;
              if (y === 0) id = FC.BEDROCK;
              else if (y < 5) id = FC.STONE;
              else if (y === 5) id = FC.GRASS;
              blocks[idx(x, y, z)] = id;
            }
          }
        }
        applyEdits(cx, cz, blocks);
        return blocks;
      }

      const pad = 5;
      const infoMap = new Map();
      function infoAt(x, z) {
        const k = pack(x, z);
        let v = infoMap.get(k);
        if (!v) {
          v = columnInfo(x, z);
          infoMap.set(k, v);
        }
        return v;
      }
      for (let lz = -pad; lz < CS + pad; lz++) {
        for (let lx = -pad; lx < CS + pad; lx++) {
          infoAt(x0 + lx, z0 + lz);
        }
      }
      for (let lz = 0; lz < CS; lz++) {
        for (let lx = 0; lx < CS; lx++) {
          const wx = x0 + lx;
          const wz = z0 + lz;
          fillColumn(blocks, lx, lz, wx, wz, infoAt(wx, wz));
        }
      }
      for (let lz = 0; lz < CS; lz++) {
        for (let lx = 0; lx < CS; lx++) {
          const info = infoAt(x0 + lx, z0 + lz);
          const surface = info.h < WATER ? WATER : info.h;
          decorate(blocks, lx, surface, lz, x0 + lx, z0 + lz, info);
        }
      }
      for (let lz = -pad; lz < CS + pad; lz++) {
        for (let lx = -pad; lx < CS + pad; lx++) {
          const wx = x0 + lx;
          const wz = z0 + lz;
          const info = infoAt(wx, wz);
          const kind = treeKind(wx, wz, info, infoAt);
          if (!kind) continue;
          if (kind === "pine") stampPine(blocks, lx, lz, info.h, info.h > 62);
          else stampOak(blocks, lx, lz, info.h);
        }
      }
      if (!flat && FC.stampPark) FC.stampPark(blocks, cx, cz, idx);
      applyEdits(cx, cz, blocks);
      return blocks;
    }

    function ensureData(cx, cz) {
      const k = chunkKey(cx, cz);
      let chunk = chunks.get(k);
      if (chunk) return chunk;
      chunk = {
        cx: cx,
        cz: cz,
        blocks: buildData(cx, cz),
        meshed: false,
        urgent: false,
        opaque: null,
        water: null,
        plants: null,
      };
      chunks.set(k, chunk);
      return chunk;
    }

    function get(x, y, z) {
      if (y < 0) return FC.BEDROCK;
      if (y >= HEIGHT) return FC.AIR;
      const cx = Math.floor(x / CS);
      const cz = Math.floor(z / CS);
      const chunk = ensureData(cx, cz);
      const lx = x - cx * CS;
      const lz = z - cz * CS;
      return chunk.blocks[idx(lx, y, lz)];
    }

    function remember(x, y, z, id) {
      const cx = Math.floor(x / CS);
      const cz = Math.floor(z / CS);
      const list = editBucket(cx, cz);
      for (let i = 0; i < list.length; i++) {
        const e = list[i];
        if (e[0] === x && e[1] === y && e[2] === z) {
          e[3] = id;
          return;
        }
      }
      list.push([x, y, z, id]);
    }

    function set(x, y, z, id) {
      if (y <= 0 || y >= HEIGHT - 1) return false;
      const cx = Math.floor(x / CS);
      const cz = Math.floor(z / CS);
      const chunk = ensureData(cx, cz);
      const lx = x - cx * CS;
      const lz = z - cz * CS;
      chunk.blocks[idx(lx, y, lz)] = id;
      remember(x, y, z, id);
      return true;
    }

    function clearEdits() {
      edits.clear();
    }

    function exportEdits() {
      const out = [];
      edits.forEach(function (list) {
        for (let i = 0; i < list.length; i++) out.push(list[i]);
      });
      return out;
    }

    function importEdits(list) {
      if (!list) return;
      for (let i = 0; i < list.length; i++) {
        const e = list[i];
        if (!e || e.length < 4) continue;
        remember(e[0] | 0, e[1] | 0, e[2] | 0, e[3] | 0);
      }
    }

    function findSpawn() {
      let best = null;
      let bestScore = -1e12;
      let fallback = null;
      const reach = 168;
      const step = 6;
      const cache = new Map();
      function infoAt(x, z) {
        const k = pack(x, z);
        let v = cache.get(k);
        if (!v) {
          v = columnInfo(x, z);
          cache.set(k, v);
        }
        return v;
      }
      for (let z = -reach; z <= reach; z += step) {
        for (let x = -reach; x <= reach; x += step) {
          const info = infoAt(x, z);
          if (info.top !== "grass") continue;
          if (Math.abs(infoAt(x + 1, z).h - info.h) > 1) continue;
          if (Math.abs(infoAt(x, z + 1).h - info.h) > 1) continue;
          let forest = 0;
          let water = 0;
          let sand = 0;
          let mountain = 0;
          let river = 0;
          let peakH = info.h;
          let peakX = x;
          let peakZ = z - 12;
          for (let dz = -48; dz <= 48; dz += 8) {
            for (let dx = -48; dx <= 48; dx += 8) {
              const s = infoAt(x + dx, z + dz);
              if (s.biome === "forest") forest++;
              if (s.h < WATER || s.biome === "ocean" || s.biome === "lake" || s.biome === "river") water++;
              if (s.biome === "beach" || s.top === "sand") sand++;
              if (s.biome === "mountain" || s.h > 64) mountain++;
              if (s.river > 0.35 || s.biome === "river") river++;
              if (s.h > peakH) {
                peakH = s.h;
                peakX = x + dx;
                peakZ = z + dz;
              }
            }
          }
          const dist = Math.hypot(x, z);
          const score = forest * 1.3 + water * 1.5 + sand * 1.4 + mountain * 2.1 + river * 1.7 - dist * 0.02;
          const candidate = {
            x: x + 0.5,
            z: z + 0.5,
            y: info.h,
            score: score,
            forest: forest,
            water: water,
            sand: sand,
            mountain: mountain,
            river: river,
            peakX: peakX,
            peakZ: peakZ,
            biome: info.biome,
          };
          if (!fallback || score > fallback.score) fallback = candidate;
          if (forest > 2 && water > 2 && mountain > 0 && (sand > 0 || river > 0) && score > bestScore) {
            bestScore = score;
            best = candidate;
          }
        }
      }
      const chosen = best || fallback || { x: 0.5, z: 0.5, y: 48, biome: "plains" };
      const sx = Math.round(chosen.x - 0.5);
      const sz = Math.round(chosen.z - 0.5);
      function trunkAt(x, z) {
        const info = infoAt(x, z);
        return !!treeKind(x, z, info, infoAt);
      }
      let standX = sx;
      let standZ = sz;
      let lookDx = 0;
      let lookDz = -24;
      let openScore = -1e9;
      for (let dz = -28; dz <= 28; dz += 2) {
        for (let dx = -28; dx <= 28; dx += 2) {
          const ix = sx + dx;
          const iz = sz + dz;
          const info = infoAt(ix, iz);
          if (info.h < WATER) continue;
          if (info.top !== "sand" && info.top !== "grass") continue;
          const slope =
            Math.abs(infoAt(ix + 1, iz).h - info.h) +
            Math.abs(infoAt(ix - 1, iz).h - info.h) +
            Math.abs(infoAt(ix, iz + 1).h - info.h) +
            Math.abs(infoAt(ix, iz - 1).h - info.h);
          if (slope > 2) continue;
          if (trunkAt(ix, iz) || trunkAt(ix + 1, iz) || trunkAt(ix - 1, iz) || trunkAt(ix, iz + 1) || trunkAt(ix, iz - 1)) continue;
          for (let a = 0; a < 12; a++) {
            const ang = (a / 12) * Math.PI * 2;
            const dirX = Math.sin(ang);
            const dirZ = Math.cos(ang);
            let clear = true;
            let seesWater = false;
            for (let step = 2; step <= 14; step += 2) {
              const offsets = [
                [dirX * step, dirZ * step],
                [dirX * step + dirZ * 2, dirZ * step - dirX * 2],
                [dirX * step - dirZ * 2, dirZ * step + dirX * 2],
              ];
              for (let s = 0; s < offsets.length; s++) {
                const px = Math.round(ix + offsets[s][0]);
                const pz = Math.round(iz + offsets[s][1]);
                const pi = infoAt(px, pz);
                if (pi.h - info.h > 2 || trunkAt(px, pz)) clear = false;
                if (s === 0 && (pi.h < WATER || pi.biome === "river" || pi.biome === "ocean" || pi.biome === "lake")) seesWater = true;
              }
              if (!clear) break;
            }
            if (!clear || !seesWater) continue;
            let score = (info.top === "sand" ? 8 : 3) - slope - Math.hypot(dx, dz) * 0.04;
            if (score > openScore) {
              openScore = score;
              standX = ix;
              standZ = iz;
              lookDx = dirX * 18;
              lookDz = dirZ * 18;
            }
          }
        }
      }
      const stand = infoAt(standX, standZ);
      chosen.x = standX + 0.5;
      chosen.z = standZ + 0.5;
      chosen.y = stand.h;
      chosen.biome = stand.biome;
      // forward = (-sin yaw, 0, -cos yaw), so yaw = atan2(-dx, -dz) looks toward (dx, dz).
      chosen.yaw = Math.atan2(-lookDx, -lookDz);
      chosen.pitch = -0.18;
      return chosen;
    }

    return {
      CS: CS,
      HEIGHT: HEIGHT,
      WATER: WATER,
      flat: flat,
      chunks: chunks,
      get: get,
      set: set,
      ensureData: ensureData,
      clearEdits: clearEdits,
      exportEdits: exportEdits,
      importEdits: importEdits,
      findSpawn: findSpawn,
      columnInfo: columnInfo,
    };
  }

  function audit() {
    const t0 = performance.now();
    const counts = {};
    let n = 0;
    let minH = 999;
    let maxH = 0;
    let sumH = 0;
    let water = 0;
    let trees = 0;
    for (let z = -128; z <= 128; z += 2) {
      for (let x = -128; x <= 128; x += 2) {
        const info = columnInfo(x, z);
        counts[info.biome] = (counts[info.biome] || 0) + 1;
        n++;
        if (info.h < minH) minH = info.h;
        if (info.h > maxH) maxH = info.h;
        sumH += info.h;
        if (info.h < WATER) water++;
      }
    }
    const world = createWorld("normal");
    const c0 = performance.now();
    world.ensureData(0, 0);
    world.ensureData(1, 0);
    world.ensureData(0, 1);
    const chunkMs = (performance.now() - c0) / 3;
    const spawn = world.findSpawn();
    const ms = performance.now() - t0;
    const lines = ["AUDIT biomes over " + n + " columns"];
    Object.keys(counts)
      .sort()
      .forEach(function (k) {
        lines.push(k + " " + ((100 * counts[k]) / n).toFixed(1) + "%");
      });
    lines.push("height " + minH + ".." + maxH + " avg " + (sumH / n).toFixed(1));
    lines.push("waterColumns " + ((100 * water) / n).toFixed(1) + "%");
    lines.push("chunkMs " + chunkMs.toFixed(2));
    lines.push(
      "spawn " +
        spawn.x.toFixed(1) +
        " " +
        spawn.y +
        " " +
        spawn.z.toFixed(1) +
        " " +
        spawn.biome +
        " forest " +
        spawn.forest +
        " water " +
        spawn.water +
        " sand " +
        spawn.sand +
        " mountain " +
        spawn.mountain +
        " river " +
        spawn.river
    );
    lines.push("auditMs " + ms.toFixed(0));
    lines.push("treesNoted " + trees);
    const needed = ["plains", "hills", "forest", "beach", "river", "mountain", "ocean"];
    const missing = needed.filter(function (b) {
      return !counts[b];
    });
    lines.push(missing.length ? "MISSING " + missing.join(",") : "BIOMES_OK");
    return lines.join("\n");
  }

  FC.CS = CS;
  FC.HEIGHT = HEIGHT;
  FC.WATER_LEVEL = WATER;
  FC.createWorld = createWorld;
  FC.columnInfo = columnInfo;
  FC.auditWorld = audit;
})();
