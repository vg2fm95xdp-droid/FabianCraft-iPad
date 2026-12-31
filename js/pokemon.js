/* Generation 1 cubic voxel Pokémon: procedural blocky meshes, biome spawning, and lively AI. */
(function () {
  const FC = (window.FC = window.FC || {});

  // Face directional shading matching mesh.js so Pokémon blend seamlessly with the world.
  const BOX_FACES = [
    { light: 1.0, verts: [[0, 1, 0], [0, 1, 1], [1, 1, 1], [1, 1, 0]] }, // +Y
    { light: 0.64, verts: [[0, 0, 1], [0, 0, 0], [1, 0, 0], [1, 0, 1]] }, // -Y
    { light: 0.8, verts: [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]] }, // +X
    { light: 0.8, verts: [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]] }, // -X
    { light: 0.9, verts: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]] }, // +Z (front)
    { light: 0.88, verts: [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]] }, // -Z (back)
  ];

  const _tmpColor = new THREE.Color();

  function createPartBuilder() {
    return { pos: [], col: [], idx: [] };
  }

  // Adds a sharp axis-aligned voxel box centered at (cx, cy, cz) with size (w, h, d).
  function addBox(buf, cx, cy, cz, w, h, d, hex) {
    _tmpColor.setHex(hex);
    const r0 = _tmpColor.r;
    const g0 = _tmpColor.g;
    const b0 = _tmpColor.b;
    const x0 = cx - w * 0.5;
    const y0 = cy - h * 0.5;
    const z0 = cz - d * 0.5;

    for (let f = 0; f < 6; f++) {
      const face = BOX_FACES[f];
      const base = buf.pos.length / 3;
      const shade = face.light;
      for (let v = 0; v < 4; v++) {
        const p = face.verts[v];
        buf.pos.push(x0 + p[0] * w, y0 + p[1] * h, z0 + p[2] * d);
        buf.col.push(r0 * shade, g0 * shade, b0 * shade);
      }
      buf.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
    }
  }

  // Adds a Z-rotated voxel box (used for symmetrical star arms on Staryu & Starmie)
  function addRotZBox(buf, cx, cy, cz, w, h, d, angle, hex) {
    _tmpColor.setHex(hex);
    const r0 = _tmpColor.r;
    const g0 = _tmpColor.g;
    const b0 = _tmpColor.b;
    const ca = Math.cos(angle);
    const sa = Math.sin(angle);
    const hw = w * 0.5;
    const hh = h * 0.5;
    const hd = d * 0.5;

    for (let f = 0; f < 6; f++) {
      const face = BOX_FACES[f];
      const base = buf.pos.length / 3;
      const shade = face.light;
      for (let v = 0; v < 4; v++) {
        const p = face.verts[v];
        const lx = (p[0] ? hw : -hw);
        const ly = (p[1] ? hh : -hh);
        const lz = (p[2] ? hd : -hd);
        const rx = lx * ca - ly * sa + cx;
        const ry = lx * sa + ly * ca + cy;
        buf.pos.push(rx, ry, lz + cz);
        buf.col.push(r0 * shade, g0 * shade, b0 * shade);
      }
      buf.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
    }
  }

  // Builds a crisp 5-pointed voxel star in the XY plane
  function addFivePointStar(buf, zOff, radius, baseW, depth, hex, tipHex, angleOffset) {
    addBox(buf, 0, 0, zOff, baseW * 1.45, baseW * 1.45, depth * 1.08, hex);
    for (let i = 0; i < 5; i++) {
      const ang = angleOffset + (i * Math.PI * 2) / 5;
      const dx = Math.sin(ang);
      const dy = Math.cos(ang);
      // 3 stepped voxel segments tapering cleanly to a crisp star point
      addRotZBox(buf, dx * radius * 0.34, dy * radius * 0.34, zOff, baseW, radius * 0.42, depth, -ang, hex);
      addRotZBox(buf, dx * radius * 0.64, dy * radius * 0.64, zOff, baseW * 0.68, radius * 0.32, depth * 0.88, -ang, hex);
      addRotZBox(buf, dx * radius * 0.88, dy * radius * 0.88, zOff, baseW * 0.38, radius * 0.24, depth * 0.72, -ang, tipHex || hex);
    }
  }

  function finishPart(buf) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(buf.pos, 3));
    geo.setAttribute("color", new THREE.Float32BufferAttribute(buf.col, 3));
    geo.setIndex(buf.idx);
    geo.computeBoundingSphere();
    return geo;
  }

  function buildGeo(fn) {
    const b = createPartBuilder();
    fn(b);
    return finishPart(b);
  }

  // Shared materials synced with world day/night tint.
  let sharedMat = null;
  let glowMat = null;
  let shadowGeo = null;
  let shadowMat = null;

  function ensureMaterials() {
    if (!sharedMat) {
      sharedMat = new THREE.MeshBasicMaterial({ vertexColors: true, fog: true });
    }
    if (!glowMat) {
      glowMat = new THREE.MeshBasicMaterial({ vertexColors: true, fog: true });
    }
    if (!shadowGeo) {
      shadowGeo = new THREE.PlaneGeometry(0.76, 0.76);
      shadowGeo.rotateX(-Math.PI / 2);
    }
    if (!shadowMat) {
      shadowMat = new THREE.MeshBasicMaterial({
        color: 0x102018,
        transparent: true,
        opacity: 0.26,
        depthWrite: false,
        fog: true,
      });
    }
  }

  // Model blueprints: each part has { geo, pivot: [x,y,z], glow?: bool, parent?: string }
  // Local +Z is FORWARD, +Y is UP, 1 unit = 1 world block.
  const MODEL_CACHE = new Map();
  const MAX_CACHED_MODELS = 80;

  function shadeHex(hex, mul) {
    const r = Math.min(255, Math.max(0, Math.round(((hex >> 16) & 255) * mul)));
    const g = Math.min(255, Math.max(0, Math.round(((hex >> 8) & 255) * mul)));
    const b = Math.min(255, Math.max(0, Math.round((hex & 255) * mul)));
    return (r << 16) | (g << 8) | b;
  }

  function addEyes(b, y, z, sep, size, irisHex) {
    addBox(b, -sep, y, z, size, size * 1.15, 0.02, 0xffffff);
    addBox(b, sep, y, z, size, size * 1.15, 0.02, 0xffffff);
    addBox(b, -sep + size * 0.1, y, z + 0.01, size * 0.58, size * 0.85, 0.02, irisHex);
    addBox(b, sep - size * 0.1, y, z + 0.01, size * 0.58, size * 0.85, 0.02, irisHex);
    // Cute pixel highlight glint
    const glint = size * 0.28;
    addBox(b, -sep - size * 0.08, y + size * 0.24, z + 0.022, glint, glint, 0.012, 0xffffff);
    addBox(b, sep - size * 0.22, y + size * 0.24, z + 0.022, glint, glint, 0.012, 0xffffff);
  }

  function addFaceExtras(b, y, z, sep, accentHex, dex) {
    // Cute pixel nose / beak nub
    addBox(b, 0, y - 0.04, z + 0.012, 0.045, 0.03, 0.02, 0x222228);
    // Optional cheek blushes or markings based on species id
    if (dex % 3 === 0) {
      addBox(b, -sep * 1.25, y - 0.06, z + 0.008, 0.075, 0.055, 0.018, accentHex);
      addBox(b, sep * 1.25, y - 0.06, z + 0.008, 0.075, 0.055, 0.018, accentHex);
    }
  }

  // Modular data-driven cubic voxel builder for all 500 Pokémon species
  function buildArchetypeModel(spec) {
    const dex = spec.dex || 1;
    const c1 = spec.colors[0];
    const c2 = spec.colors[1];
    const c3 = spec.colors[2];
    const c1d = shadeHex(c1, 0.84);
    const eyeHex = spec.typeKey === "ghost" || spec.typeKey === "dark" ? 0xe83344 : 0x222228;
    const arch = spec.archetype || "biped";
    const earStyle = dex % 4; // 0: pointy, 1: tall, 2: wide/horn, 3: crest
    const hasFlameTail = spec.typeKey === "fire" && dex % 2 === 0;

    if (arch === "crab") {
      return {
        body: {
          pivot: [0, 0.28, 0],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0, 0, 0.58, 0.28, 0.42, c1);
            addBox(b, 0, -0.09, 0.04, 0.48, 0.12, 0.36, c2);
            // Eye stalks
            addBox(b, -0.14, 0.2, 0.14, 0.07, 0.14, 0.07, c1);
            addBox(b, 0.14, 0.2, 0.14, 0.07, 0.14, 0.07, c1);
            addEyes(b, 0.23, 0.18, 0.14, 0.08, eyeHex);
          }),
        },
        wingL: {
          pivot: [-0.32, 0.3, 0.14],
          geo: buildGeo(function (b) {
            // Big left pincer claw
            addBox(b, -0.1, 0.04, 0.14, 0.16, 0.16, 0.26, c1);
            addBox(b, -0.12, 0.06, 0.3, 0.22, 0.18, 0.18, c3);
          }),
        },
        wingR: {
          pivot: [0.32, 0.3, 0.14],
          geo: buildGeo(function (b) {
            // Big right pincer claw
            addBox(b, 0.1, 0.04, 0.14, 0.16, 0.16, 0.26, c1);
            addBox(b, 0.12, 0.06, 0.3, 0.22, 0.18, 0.18, c3);
          }),
        },
        legFL: { pivot: [-0.24, 0.14, 0.12], geo: buildGeo(function (b) { addBox(b, -0.06, -0.07, 0, 0.08, 0.16, 0.08, c1d); }) },
        legFR: { pivot: [0.24, 0.14, 0.12], geo: buildGeo(function (b) { addBox(b, 0.06, -0.07, 0, 0.08, 0.16, 0.08, c1d); }) },
        legBL: { pivot: [-0.24, 0.14, -0.12], geo: buildGeo(function (b) { addBox(b, -0.06, -0.07, 0, 0.08, 0.16, 0.08, c1d); }) },
        legBR: { pivot: [0.24, 0.14, -0.12], geo: buildGeo(function (b) { addBox(b, 0.06, -0.07, 0, 0.08, 0.16, 0.08, c1d); }) },
      };
    }

    if (arch === "butterfly") {
      return {
        body: {
          pivot: [0, 0.44, 0],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0, 0, 0.28, 0.36, 0.3, c1);
            // Antennae
            addBox(b, -0.09, 0.28, 0.08, 0.04, 0.2, 0.04, c1d);
            addBox(b, 0.09, 0.28, 0.08, 0.04, 0.2, 0.04, c1d);
            addEyes(b, 0.08, 0.155, 0.1, 0.1, c3);
          }),
        },
        wingL: {
          pivot: [-0.15, 0.48, -0.06],
          geo: buildGeo(function (b) {
            addBox(b, -0.26, 0.12, -0.04, 0.46, 0.38, 0.05, c2);
            addBox(b, -0.26, 0.12, -0.01, 0.24, 0.2, 0.06, c3);
            addBox(b, -0.2, -0.16, -0.04, 0.32, 0.24, 0.05, c2);
          }),
        },
        wingR: {
          pivot: [0.15, 0.48, -0.06],
          geo: buildGeo(function (b) {
            addBox(b, 0.26, 0.12, -0.04, 0.46, 0.38, 0.05, c2);
            addBox(b, 0.26, 0.12, -0.01, 0.24, 0.2, 0.06, c3);
            addBox(b, 0.2, -0.16, -0.04, 0.32, 0.24, 0.05, c2);
          }),
        },
      };
    }

    if (arch === "fish") {
      return {
        body: {
          pivot: [0, 0.3, 0],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0, 0, 0.24, 0.4, 0.56, c1);
            addBox(b, 0, -0.14, 0.04, 0.25, 0.12, 0.44, c2);
            addBox(b, 0, 0.25, -0.02, 0.06, 0.16, 0.28, c3);
            addBox(b, -0.15, -0.02, 0.06, 0.1, 0.06, 0.16, c3);
            addBox(b, 0.15, -0.02, 0.06, 0.1, 0.06, 0.16, c3);
            addBox(b, -0.125, 0.06, 0.16, 0.02, 0.1, 0.1, 0xffffff);
            addBox(b, 0.125, 0.06, 0.16, 0.02, 0.1, 0.1, 0xffffff);
            addBox(b, -0.135, 0.06, 0.17, 0.015, 0.05, 0.05, eyeHex);
            addBox(b, 0.135, 0.06, 0.17, 0.015, 0.05, 0.05, eyeHex);
          }),
        },
        tail: {
          pivot: [0, 0.3, -0.28],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0, -0.12, 0.06, 0.34, 0.22, c2);
            addBox(b, 0, 0.12, -0.22, 0.06, 0.14, 0.12, c3);
            addBox(b, 0, -0.12, -0.22, 0.06, 0.14, 0.12, c3);
          }),
        },
      };
    }

    if (arch === "bird") {
      return {
        body: {
          pivot: [0, 0.34, 0],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0, 0, 0.36, 0.32, 0.44, c1);
            addBox(b, 0, -0.04, 0.08, 0.3, 0.22, 0.32, c2);
          }),
        },
        head: {
          pivot: [0, 0.5, 0.14],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.13, 0.04, 0.3, 0.28, 0.3, c1);
            addBox(b, 0, 0.29, 0, 0.12, 0.1, 0.24, c3);
            addBox(b, 0, 0.08, 0.23, 0.11, 0.09, 0.14, c3);
            addEyes(b, 0.15, 0.195, 0.1, 0.07, eyeHex);
          }),
        },
        wingL: {
          pivot: [-0.2, 0.38, 0.02],
          geo: buildGeo(function (b) {
            addBox(b, -0.05, -0.02, -0.04, 0.1, 0.22, 0.38, c1d);
            addBox(b, -0.05, -0.06, -0.18, 0.09, 0.12, 0.14, c3);
          }),
        },
        wingR: {
          pivot: [0.2, 0.38, 0.02],
          geo: buildGeo(function (b) {
            addBox(b, 0.05, -0.02, -0.04, 0.1, 0.22, 0.38, c1d);
            addBox(b, 0.05, -0.06, -0.18, 0.09, 0.12, 0.14, c3);
          }),
        },
        tail: {
          pivot: [0, 0.3, -0.24],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.04, -0.14, 0.22, 0.08, 0.28, c3);
          }),
        },
        legL: {
          pivot: [-0.09, 0.15, 0.02],
          geo: buildGeo(function (b) {
            addBox(b, 0, -0.08, 0.02, 0.06, 0.16, 0.12, c3);
          }),
        },
        legR: {
          pivot: [0.09, 0.15, 0.02],
          geo: buildGeo(function (b) {
            addBox(b, 0, -0.08, 0.02, 0.06, 0.16, 0.12, c3);
          }),
        },
      };
    }

    if (arch === "serpent" || arch === "bug") {
      return {
        body: {
          pivot: [0, 0.18, 0],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0, 0.04, 0.28, 0.26, 0.34, c1);
            addBox(b, 0, -0.08, 0.04, 0.24, 0.1, 0.32, c2);
            addBox(b, 0, 0.14, 0.04, 0.16, 0.05, 0.22, c3);
          }),
        },
        head: {
          pivot: [0, 0.26, 0.24],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.09, 0.08, 0.32, 0.3, 0.3, c1);
            addBox(b, -0.09, 0.28, 0.1, 0.07, 0.14, 0.07, c3);
            addBox(b, 0.09, 0.28, 0.1, 0.07, 0.14, 0.07, c3);
            addEyes(b, 0.11, 0.235, 0.1, 0.08, eyeHex);
          }),
        },
        tail: {
          pivot: [0, 0.16, -0.14],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0, -0.14, 0.24, 0.22, 0.28, c1d);
            addBox(b, 0, -0.01, -0.36, 0.18, 0.18, 0.24, c1);
            addBox(b, 0, 0.06, -0.52, 0.12, 0.14, 0.16, c3);
          }),
        },
      };
    }

    if (arch === "floater") {
      return {
        body: {
          pivot: [0, 0.48, 0],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0, 0, 0.52, 0.5, 0.48, c1);
            // Distinct crest / ears / aura spikes
            if (earStyle === 0 || earStyle === 1) {
              addBox(b, -0.2, 0.3, 0, 0.12, 0.18, 0.12, c3);
              addBox(b, 0.2, 0.3, 0, 0.12, 0.18, 0.12, c3);
            } else {
              addBox(b, 0, 0.32, 0, 0.2, 0.16, 0.2, c3);
            }
            addBox(b, 0, -0.1, 0.245, 0.3, 0.2, 0.03, c2);
            addBox(b, -0.32, 0.04, 0.06, 0.14, 0.18, 0.18, c2);
            addBox(b, 0.32, 0.04, 0.06, 0.14, 0.18, 0.18, c2);
            addEyes(b, 0.08, 0.245, 0.13, 0.11, eyeHex);
            addFaceExtras(b, 0.04, 0.245, 0.13, c3, dex);
          }),
        },
        tail: {
          pivot: [0, 0.22, -0.12],
          geo: buildGeo(function (b) {
            addBox(b, 0, -0.06, -0.1, 0.2, 0.18, 0.26, c2);
            addBox(b, 0, -0.12, -0.26, 0.12, 0.12, 0.16, c3);
          }),
        },
      };
    }

    if (arch === "round") {
      return {
        body: {
          pivot: [0, 0.36, 0],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0, 0, 0.56, 0.54, 0.54, c1);
            addBox(b, 0, -0.08, 0.275, 0.36, 0.28, 0.03, c2);
            addBox(b, -0.22, 0.32, 0, 0.14, 0.16, 0.12, c3);
            addBox(b, 0.22, 0.32, 0, 0.14, 0.16, 0.12, c3);
            addBox(b, 0, 0.31, 0.1, 0.14, 0.1, 0.14, c2);
            addBox(b, -0.32, -0.02, 0.08, 0.1, 0.1, 0.14, c1d);
            addBox(b, 0.32, -0.02, 0.08, 0.1, 0.1, 0.14, c1d);
            addEyes(b, 0.08, 0.275, 0.14, 0.11, eyeHex);
            addFaceExtras(b, 0.04, 0.275, 0.14, c3, dex);
          }),
        },
        legL: {
          pivot: [-0.15, 0.1, 0.04],
          geo: buildGeo(function (b) {
            addBox(b, 0, -0.05, 0.04, 0.12, 0.1, 0.2, c1d);
          }),
        },
        legR: {
          pivot: [0.15, 0.1, 0.04],
          geo: buildGeo(function (b) {
            addBox(b, 0, -0.05, 0.04, 0.12, 0.1, 0.2, c1d);
          }),
        },
      };
    }

    if (arch === "quadruped" || arch === "shell") {
      return {
        body: {
          pivot: [0, 0.34, 0],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0, 0, 0.48, 0.36, 0.62, c1);
            addBox(b, 0, -0.12, 0.04, 0.38, 0.14, 0.52, c2);
            if (arch === "shell") {
              addBox(b, 0, 0.24, -0.04, 0.5, 0.22, 0.52, c3);
              addBox(b, 0, 0.36, -0.04, 0.34, 0.12, 0.36, c2);
            } else if (spec.typeKey === "grass") {
              addBox(b, 0, 0.24, -0.06, 0.36, 0.18, 0.36, c3);
            } else {
              addBox(b, 0, 0.08, 0.24, 0.44, 0.26, 0.2, c2);
            }
          }),
        },
        head: {
          pivot: [0, 0.48, 0.32],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.12, 0.08, 0.4, 0.34, 0.38, c1);
            addBox(b, 0, 0.06, 0.29, 0.22, 0.14, 0.1, c2);
            addEyes(b, 0.16, 0.275, 0.11, 0.08, eyeHex);
            addFaceExtras(b, 0.12, 0.335, 0.11, c3, dex);
            if (earStyle === 3) addBox(b, 0, 0.34, 0.06, 0.12, 0.16, 0.22, c3);
            if (dex % 2 === 1) addBox(b, 0, 0.28, 0.16, 0.1, 0.06, 0.1, c3);
          }),
        },
        earL: {
          parent: "head",
          pivot: [-0.14, 0.28, 0.06],
          geo: buildGeo(function (b) {
            const h = earStyle === 1 ? 0.3 : 0.18;
            addBox(b, -0.03, h * 0.5, 0, 0.1, h, 0.09, c1);
            addBox(b, -0.03, h * 0.85, 0.02, 0.08, h * 0.35, 0.08, c3);
          }),
        },
        earR: {
          parent: "head",
          pivot: [0.14, 0.28, 0.06],
          geo: buildGeo(function (b) {
            const h = earStyle === 1 ? 0.3 : 0.18;
            addBox(b, 0.03, h * 0.5, 0, 0.1, h, 0.09, c1);
            addBox(b, 0.03, h * 0.85, 0.02, 0.08, h * 0.35, 0.08, c3);
          }),
        },
        tail: {
          pivot: [0, 0.36, -0.32],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.08, -0.14, 0.16, 0.16, 0.28, c1);
            addBox(b, 0, 0.18, -0.28, 0.18, 0.18, 0.18, c3);
          }),
        },
        legFL: {
          pivot: [-0.16, 0.18, 0.2],
          geo: buildGeo(function (b) {
            addBox(b, 0, -0.09, 0, 0.13, 0.2, 0.13, c1d);
          }),
        },
        legFR: {
          pivot: [0.16, 0.18, 0.2],
          geo: buildGeo(function (b) {
            addBox(b, 0, -0.09, 0, 0.13, 0.2, 0.13, c1d);
          }),
        },
        legBL: {
          pivot: [-0.16, 0.18, -0.2],
          geo: buildGeo(function (b) {
            addBox(b, 0, -0.09, 0, 0.13, 0.2, 0.13, c1d);
          }),
        },
        legBR: {
          pivot: [0.16, 0.18, -0.2],
          geo: buildGeo(function (b) {
            addBox(b, 0, -0.09, 0, 0.13, 0.2, 0.13, c1d);
          }),
        },
      };
    }

    // Default: biped / dragon / golem — balanced Minecraft-style Pokémon proportions + elemental traits
    const chunky = arch === "golem" || arch === "dragon";
    const bw = chunky ? 0.54 : 0.42;
    const bh = chunky ? 0.56 : 0.46;
    const parts = {
      body: {
        pivot: [0, 0.42, 0],
        geo: buildGeo(function (b) {
          addBox(b, 0, 0, 0, bw, bh, 0.4, c1);
          addBox(b, 0, -0.03, 0.205, bw * 0.72, bh * 0.74, 0.03, c2);
          // Back/shoulder elemental accents
          if (spec.typeKey === "rock" || spec.typeKey === "steel" || spec.typeKey === "ice") {
            addBox(b, -0.14, bh * 0.42, -0.16, 0.14, 0.14, 0.14, c3);
            addBox(b, 0.14, bh * 0.42, -0.16, 0.14, 0.14, 0.14, c3);
          } else if (spec.typeKey === "grass") {
            addBox(b, 0, bh * 0.45, -0.14, 0.28, 0.14, 0.22, c3);
          } else if (spec.typeKey === "water") {
            addBox(b, 0, 0.1, -0.22, 0.08, 0.28, 0.12, c3);
          }
          // Arms + paw tips
          addBox(b, -(bw * 0.5 + 0.07), 0.06, 0.08, 0.13, 0.13, 0.22, c1d);
          addBox(b, bw * 0.5 + 0.07, 0.06, 0.08, 0.13, 0.13, 0.22, c1d);
          addBox(b, -(bw * 0.5 + 0.07), 0.05, 0.2, 0.1, 0.08, 0.05, c2);
          addBox(b, bw * 0.5 + 0.07, 0.05, 0.2, 0.1, 0.08, 0.05, c2);
        }),
      },
      head: {
        pivot: [0, 0.42 + bh * 0.54, 0.04],
        geo: buildGeo(function (b) {
          addBox(b, 0, 0.18, 0, 0.42, 0.36, 0.4, c1);
          addBox(b, 0, 0.1, 0.22, 0.24, 0.14, 0.1, c2);
          addEyes(b, 0.21, 0.205, 0.12, 0.085, eyeHex);
          addFaceExtras(b, 0.17, 0.265, 0.12, c3, dex);
          if (earStyle === 0 || earStyle === 2) {
            addBox(b, -0.15, 0.4, 0, 0.1, 0.18, 0.1, c1);
            addBox(b, 0.15, 0.4, 0, 0.1, 0.18, 0.1, c1);
            addBox(b, -0.15, 0.48, 0, 0.09, 0.08, 0.09, c3);
            addBox(b, 0.15, 0.48, 0, 0.09, 0.08, 0.09, c3);
          } else {
            addBox(b, 0, 0.4, -0.02, 0.14, 0.16, 0.26, c3);
          }
        }),
      },
      tail: {
        pivot: [0, 0.24, -0.22],
        geo: buildGeo(function (b) {
          addBox(b, 0, 0.02, -0.14, 0.16, 0.16, 0.28, c1);
          addBox(b, 0, 0.14, -0.32, 0.14, 0.16, 0.22, c3);
        }),
      },
      legL: {
        pivot: [-0.14, 0.18, 0],
        geo: buildGeo(function (b) {
          addBox(b, 0, -0.09, 0.03, 0.15, 0.18, 0.22, c1d);
        }),
      },
      legR: {
        pivot: [0.14, 0.18, 0],
        geo: buildGeo(function (b) {
          addBox(b, 0, -0.09, 0.03, 0.15, 0.18, 0.22, c1d);
        }),
      },
    };
    if (arch === "dragon") {
      parts.wingL = {
        pivot: [-bw * 0.5, 0.5, -0.14],
        geo: buildGeo(function (b) {
          addBox(b, -0.18, 0.06, -0.08, 0.34, 0.28, 0.07, c3);
        }),
      };
      parts.wingR = {
        pivot: [bw * 0.5, 0.5, -0.14],
        geo: buildGeo(function (b) {
          addBox(b, 0.18, 0.06, -0.08, 0.34, 0.28, 0.07, c3);
        }),
      };
    }
    if (hasFlameTail) {
      parts.flame = {
        parent: "tail",
        pivot: [0, 0.24, -0.44],
        glow: true,
        geo: buildGeo(function (b) {
          addBox(b, 0, 0.06, 0, 0.16, 0.2, 0.16, 0xff4518);
          addBox(b, 0, 0.12, 0, 0.1, 0.14, 0.1, 0xffd23f);
        }),
      };
    }
    return parts;
  }

  function getSpeciesTemplate(id) {
    const cached = MODEL_CACHE.get(id);
    if (cached) {
      // Refresh LRU order
      MODEL_CACHE.delete(id);
      MODEL_CACHE.set(id, cached);
      return cached;
    }
    const spec = FC.POKEMON_SPECIES[id];
    const builder = (spec && spec.custom && BUILDERS[spec.custom]) || BUILDERS[id];
    const tpl = builder ? builder() : buildArchetypeModel(spec);
    MODEL_CACHE.set(id, tpl);
    return tpl;
  }

  function pruneModelCache(activeList) {
    if (MODEL_CACHE.size <= MAX_CACHED_MODELS) return;
    const inUse = new Set();
    for (let i = 0; i < activeList.length; i++) inUse.add(activeList[i].id);
    const keys = Array.from(MODEL_CACHE.keys());
    for (let i = 0; i < keys.length && MODEL_CACHE.size > MAX_CACHED_MODELS; i++) {
      const k = keys[i];
      if (inUse.has(k)) continue;
      const tpl = MODEL_CACHE.get(k);
      Object.keys(tpl).forEach(function (partName) {
        if (tpl[partName] && tpl[partName].geo) tpl[partName].geo.dispose();
      });
      MODEL_CACHE.delete(k);
    }
  }

  const BUILDERS = {
    pikachu: function () {
      const Y = 0xf7d02c;
      const Y2 = 0xe5b81b;
      const BLK = 0x222228;
      const RED = 0xe8423a;
      const BRN = 0x7c4820;
      const WHT = 0xffffff;
      return {
        body: {
          pivot: [0, 0.34, 0],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0, 0, 0.42, 0.44, 0.38, Y);
            // Back brown stripes
            addBox(b, 0, 0.06, -0.195, 0.36, 0.08, 0.03, BRN);
            addBox(b, 0, -0.08, -0.195, 0.36, 0.08, 0.03, BRN);
            // Little front paws
            addBox(b, -0.15, -0.02, 0.21, 0.1, 0.14, 0.08, Y2);
            addBox(b, 0.15, -0.02, 0.21, 0.1, 0.14, 0.08, Y2);
          }),
        },
        head: {
          pivot: [0, 0.56, 0.04],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.18, 0, 0.46, 0.38, 0.42, Y);
            // Eyes + white glint
            addBox(b, -0.13, 0.21, 0.215, 0.08, 0.08, 0.02, BLK);
            addBox(b, 0.13, 0.21, 0.215, 0.08, 0.08, 0.02, BLK);
            addBox(b, -0.145, 0.23, 0.225, 0.03, 0.03, 0.015, WHT);
            addBox(b, 0.115, 0.23, 0.225, 0.03, 0.03, 0.015, WHT);
            // Nose
            addBox(b, 0, 0.16, 0.22, 0.04, 0.03, 0.02, BLK);
            // Red cheeks
            addBox(b, -0.19, 0.12, 0.212, 0.1, 0.1, 0.025, RED);
            addBox(b, 0.19, 0.12, 0.212, 0.1, 0.1, 0.025, RED);
          }),
        },
        earL: {
          parent: "head",
          pivot: [-0.16, 0.36, 0],
          geo: buildGeo(function (b) {
            addBox(b, -0.02, 0.14, 0, 0.1, 0.26, 0.1, Y);
            addBox(b, -0.03, 0.31, 0, 0.1, 0.12, 0.1, BLK);
          }),
        },
        earR: {
          parent: "head",
          pivot: [0.16, 0.36, 0],
          geo: buildGeo(function (b) {
            addBox(b, 0.02, 0.14, 0, 0.1, 0.26, 0.1, Y);
            addBox(b, 0.03, 0.31, 0, 0.1, 0.12, 0.1, BLK);
          }),
        },
        tail: {
          pivot: [0, 0.26, -0.2],
          geo: buildGeo(function (b) {
            // Lightning bolt tail
            addBox(b, 0, 0.04, -0.06, 0.07, 0.14, 0.12, BRN);
            addBox(b, 0, 0.16, -0.14, 0.07, 0.16, 0.14, Y);
            addBox(b, 0, 0.3, -0.1, 0.07, 0.14, 0.14, Y);
            addBox(b, 0, 0.44, -0.24, 0.07, 0.22, 0.26, Y);
          }),
        },
        legL: {
          pivot: [-0.13, 0.12, 0.02],
          geo: buildGeo(function (b) {
            addBox(b, 0, -0.06, 0.04, 0.12, 0.12, 0.22, Y2);
          }),
        },
        legR: {
          pivot: [0.13, 0.12, 0.02],
          geo: buildGeo(function (b) {
            addBox(b, 0, -0.06, 0.04, 0.12, 0.12, 0.22, Y2);
          }),
        },
      };
    },

    bulbasaur: function () {
      const TEAL = 0x58c4a8;
      const DARK = 0x2c8070;
      const BULB = 0x4db848;
      const BULB2 = 0x3a9638;
      const RED = 0xd9383a;
      const WHT = 0xffffff;
      return {
        body: {
          pivot: [0, 0.34, 0],
          geo: buildGeo(function (b) {
            // Squat torso
            addBox(b, 0, 0, 0, 0.56, 0.36, 0.64, TEAL);
            // Spots
            addBox(b, -0.285, 0.05, 0.08, 0.02, 0.12, 0.14, DARK);
            addBox(b, 0.285, -0.02, -0.1, 0.02, 0.12, 0.14, DARK);
            addBox(b, 0.14, 0.185, 0.18, 0.12, 0.02, 0.12, DARK);
            // Layered cubic bulb on back
            addBox(b, 0, 0.28, -0.08, 0.48, 0.24, 0.48, BULB);
            addBox(b, 0, 0.44, -0.08, 0.34, 0.16, 0.34, BULB2);
            addBox(b, 0, 0.55, -0.08, 0.18, 0.12, 0.18, BULB);
          }),
        },
        head: {
          pivot: [0, 0.42, 0.32],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.02, 0.14, 0.48, 0.36, 0.36, TEAL);
            // Ears
            addBox(b, -0.18, 0.24, 0.06, 0.12, 0.1, 0.12, TEAL);
            addBox(b, 0.18, 0.24, 0.06, 0.12, 0.1, 0.12, TEAL);
            // Red eyes
            addBox(b, -0.15, 0.05, 0.325, 0.1, 0.1, 0.02, WHT);
            addBox(b, 0.15, 0.05, 0.325, 0.1, 0.1, 0.02, WHT);
            addBox(b, -0.14, 0.05, 0.335, 0.06, 0.08, 0.02, RED);
            addBox(b, 0.14, 0.05, 0.335, 0.06, 0.08, 0.02, RED);
            // Forehead spot
            addBox(b, 0.08, 0.15, 0.322, 0.1, 0.07, 0.02, DARK);
          }),
        },
        legFL: {
          pivot: [-0.2, 0.18, 0.2],
          geo: buildGeo(function (b) {
            addBox(b, 0, -0.09, 0, 0.16, 0.2, 0.16, TEAL);
          }),
        },
        legFR: {
          pivot: [0.2, 0.18, 0.2],
          geo: buildGeo(function (b) {
            addBox(b, 0, -0.09, 0, 0.16, 0.2, 0.16, TEAL);
          }),
        },
        legBL: {
          pivot: [-0.2, 0.18, -0.22],
          geo: buildGeo(function (b) {
            addBox(b, 0, -0.09, 0, 0.16, 0.2, 0.16, TEAL);
          }),
        },
        legBR: {
          pivot: [0.2, 0.18, -0.22],
          geo: buildGeo(function (b) {
            addBox(b, 0, -0.09, 0, 0.16, 0.2, 0.16, TEAL);
          }),
        },
      };
    },

    charmander: function () {
      const ORG = 0xf27935;
      const ORG2 = 0xd96126;
      const CRM = 0xfce29a;
      const EYE = 0x1e5c6b;
      const WHT = 0xffffff;
      const FLM1 = 0xff4518;
      const FLM2 = 0xffd23f;
      return {
        body: {
          pivot: [0, 0.42, 0],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0, 0, 0.42, 0.48, 0.38, ORG);
            // Cream belly
            addBox(b, 0, -0.03, 0.195, 0.3, 0.38, 0.03, CRM);
            // Arms
            addBox(b, -0.26, 0.06, 0.08, 0.12, 0.12, 0.2, ORG2);
            addBox(b, 0.26, 0.06, 0.08, 0.12, 0.12, 0.2, ORG2);
          }),
        },
        head: {
          pivot: [0, 0.68, 0.04],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.18, 0, 0.42, 0.38, 0.42, ORG);
            // Snout
            addBox(b, 0, 0.12, 0.24, 0.3, 0.16, 0.12, ORG);
            // Eyes
            addBox(b, -0.13, 0.22, 0.215, 0.09, 0.11, 0.02, WHT);
            addBox(b, 0.13, 0.22, 0.215, 0.09, 0.11, 0.02, WHT);
            addBox(b, -0.12, 0.22, 0.225, 0.06, 0.09, 0.02, EYE);
            addBox(b, 0.12, 0.22, 0.225, 0.06, 0.09, 0.02, EYE);
          }),
        },
        tail: {
          pivot: [0, 0.24, -0.2],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0, -0.12, 0.16, 0.16, 0.26, ORG);
            addBox(b, 0, 0.08, -0.32, 0.12, 0.14, 0.22, ORG);
            addBox(b, 0, 0.2, -0.44, 0.1, 0.16, 0.12, ORG2);
          }),
        },
        flame: {
          parent: "tail",
          pivot: [0, 0.28, -0.44],
          glow: true,
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.06, 0, 0.18, 0.22, 0.18, FLM1);
            addBox(b, 0, 0.14, 0, 0.11, 0.18, 0.11, FLM2);
          }),
        },
        legL: {
          pivot: [-0.14, 0.18, 0],
          geo: buildGeo(function (b) {
            addBox(b, 0, -0.09, 0.03, 0.14, 0.18, 0.2, ORG2);
          }),
        },
        legR: {
          pivot: [0.14, 0.18, 0],
          geo: buildGeo(function (b) {
            addBox(b, 0, -0.09, 0.03, 0.14, 0.18, 0.2, ORG2);
          }),
        },
      };
    },

    squirtle: function () {
      const BLU = 0x5ab8e8;
      const BLU2 = 0x459fd0;
      const SHL = 0xa85e2e;
      const RIM = 0xf4f4ec;
      const BLY = 0xf6de8a;
      const EYE = 0x6b2820;
      const WHT = 0xffffff;
      return {
        body: {
          pivot: [0, 0.4, 0],
          geo: buildGeo(function (b) {
            // Core torso + cream belly
            addBox(b, 0, 0, 0.04, 0.42, 0.46, 0.32, BLU);
            addBox(b, 0, -0.01, 0.205, 0.34, 0.38, 0.04, BLY);
            // White shell rim
            addBox(b, 0, 0, -0.06, 0.48, 0.5, 0.12, RIM);
            // Brown shell back
            addBox(b, 0, 0, -0.18, 0.44, 0.46, 0.18, SHL);
            // Arms
            addBox(b, -0.27, 0.06, 0.1, 0.12, 0.12, 0.18, BLU2);
            addBox(b, 0.27, 0.06, 0.1, 0.12, 0.12, 0.18, BLU2);
          }),
        },
        head: {
          pivot: [0, 0.65, 0.06],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.18, 0, 0.42, 0.38, 0.4, BLU);
            addBox(b, -0.12, 0.21, 0.205, 0.09, 0.11, 0.02, WHT);
            addBox(b, 0.12, 0.21, 0.205, 0.09, 0.11, 0.02, WHT);
            addBox(b, -0.11, 0.21, 0.215, 0.06, 0.09, 0.02, EYE);
            addBox(b, 0.11, 0.21, 0.215, 0.06, 0.09, 0.02, EYE);
          }),
        },
        tail: {
          pivot: [0, 0.22, -0.26],
          geo: buildGeo(function (b) {
            // Curly blocky tail
            addBox(b, 0, 0.02, -0.12, 0.16, 0.16, 0.24, BLU);
            addBox(b, 0, 0.16, -0.22, 0.16, 0.22, 0.16, BLU2);
            addBox(b, 0, 0.22, -0.12, 0.14, 0.12, 0.12, BLU);
          }),
        },
        legL: {
          pivot: [-0.14, 0.17, 0.04],
          geo: buildGeo(function (b) {
            addBox(b, 0, -0.08, 0.03, 0.14, 0.18, 0.2, BLU2);
          }),
        },
        legR: {
          pivot: [0.14, 0.17, 0.04],
          geo: buildGeo(function (b) {
            addBox(b, 0, -0.08, 0.03, 0.14, 0.18, 0.2, BLU2);
          }),
        },
      };
    },

    eevee: function () {
      const BRN = 0xb87a46;
      const BRN2 = 0x9c6234;
      const CRM = 0xf4e3bd;
      const DRK = 0x4a2c18;
      const WHT = 0xffffff;
      return {
        body: {
          pivot: [0, 0.34, 0],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0, -0.02, 0.38, 0.32, 0.56, BRN);
            // Fluffy cream neck ruff
            addBox(b, 0, 0.06, 0.22, 0.48, 0.34, 0.24, CRM);
          }),
        },
        head: {
          pivot: [0, 0.5, 0.28],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.16, 0.08, 0.38, 0.34, 0.36, BRN);
            // Eyes
            addBox(b, -0.11, 0.18, 0.265, 0.08, 0.09, 0.02, DRK);
            addBox(b, 0.11, 0.18, 0.265, 0.08, 0.09, 0.02, DRK);
            addBox(b, -0.125, 0.2, 0.275, 0.03, 0.03, 0.015, WHT);
            addBox(b, 0.095, 0.2, 0.275, 0.03, 0.03, 0.015, WHT);
            addBox(b, 0, 0.12, 0.27, 0.05, 0.03, 0.02, DRK);
          }),
        },
        earL: {
          parent: "head",
          pivot: [-0.14, 0.32, 0.06],
          geo: buildGeo(function (b) {
            addBox(b, -0.06, 0.16, 0, 0.12, 0.34, 0.08, BRN);
            addBox(b, -0.06, 0.16, 0.035, 0.06, 0.24, 0.03, DRK);
          }),
        },
        earR: {
          parent: "head",
          pivot: [0.14, 0.32, 0.06],
          geo: buildGeo(function (b) {
            addBox(b, 0.06, 0.16, 0, 0.12, 0.34, 0.08, BRN);
            addBox(b, 0.06, 0.16, 0.035, 0.06, 0.24, 0.03, DRK);
          }),
        },
        tail: {
          pivot: [0, 0.38, -0.3],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.1, -0.14, 0.24, 0.24, 0.3, BRN);
            addBox(b, 0, 0.24, -0.28, 0.22, 0.22, 0.22, CRM);
          }),
        },
        legFL: {
          pivot: [-0.12, 0.2, 0.16],
          geo: buildGeo(function (b) {
            addBox(b, 0, -0.1, 0, 0.11, 0.22, 0.11, BRN2);
          }),
        },
        legFR: {
          pivot: [0.12, 0.2, 0.16],
          geo: buildGeo(function (b) {
            addBox(b, 0, -0.1, 0, 0.11, 0.22, 0.11, BRN2);
          }),
        },
        legBL: {
          pivot: [-0.12, 0.2, -0.2],
          geo: buildGeo(function (b) {
            addBox(b, 0, -0.1, 0, 0.11, 0.22, 0.11, BRN2);
          }),
        },
        legBR: {
          pivot: [0.12, 0.2, -0.2],
          geo: buildGeo(function (b) {
            addBox(b, 0, -0.1, 0, 0.11, 0.22, 0.11, BRN2);
          }),
        },
      };
    },

    gengar: function () {
      const PRP = 0x5c4282;
      const PRP2 = 0x48316a;
      const RED = 0xe83344;
      const WHT = 0xf4f4f8;
      const BLK = 0x1c1428;
      return {
        body: {
          pivot: [0, 0.58, 0],
          geo: buildGeo(function (b) {
            // Chunky cubic ghost body
            addBox(b, 0, 0, 0, 0.78, 0.76, 0.72, PRP);
            // Pointy ears
            addBox(b, -0.32, 0.48, 0.04, 0.16, 0.26, 0.16, PRP);
            addBox(b, 0.32, 0.48, 0.04, 0.16, 0.26, 0.16, PRP);
            // Head & back spikes
            addBox(b, 0, 0.44, 0.02, 0.14, 0.14, 0.14, PRP2);
            addBox(b, 0, 0.32, -0.38, 0.14, 0.16, 0.14, PRP2);
            addBox(b, 0, 0.08, -0.4, 0.14, 0.16, 0.14, PRP2);
            // Stubby arms
            addBox(b, -0.46, 0.02, 0.12, 0.18, 0.18, 0.24, PRP2);
            addBox(b, 0.46, 0.02, 0.12, 0.18, 0.18, 0.24, PRP2);
            // Menacing red eyes
            addBox(b, -0.19, 0.14, 0.368, 0.18, 0.1, 0.02, RED);
            addBox(b, 0.19, 0.14, 0.368, 0.18, 0.1, 0.02, RED);
            addBox(b, -0.17, 0.13, 0.38, 0.05, 0.06, 0.015, BLK);
            addBox(b, 0.17, 0.13, 0.38, 0.05, 0.06, 0.015, BLK);
            // Wide white blocky grin
            addBox(b, 0, -0.1, 0.368, 0.52, 0.14, 0.025, WHT);
            addBox(b, -0.14, -0.1, 0.382, 0.03, 0.14, 0.015, BLK);
            addBox(b, 0, -0.1, 0.382, 0.03, 0.14, 0.015, BLK);
            addBox(b, 0.14, -0.1, 0.382, 0.03, 0.14, 0.015, BLK);
          }),
        },
        legL: {
          pivot: [-0.22, 0.2, 0],
          geo: buildGeo(function (b) {
            addBox(b, 0, -0.08, 0.04, 0.18, 0.18, 0.24, PRP2);
          }),
        },
        legR: {
          pivot: [0.22, 0.2, 0],
          geo: buildGeo(function (b) {
            addBox(b, 0, -0.08, 0.04, 0.18, 0.18, 0.24, PRP2);
          }),
        },
      };
    },

    jigglypuff: function () {
      const PNK = 0xf7a8c8;
      const PNK2 = 0xe68cb2;
      const TEAL = 0x2ca8a8;
      const WHT = 0xffffff;
      const DRK = 0x3a2434;
      return {
        body: {
          pivot: [0, 0.38, 0],
          geo: buildGeo(function (b) {
            // Chubby cubic body
            addBox(b, 0, 0, 0, 0.58, 0.56, 0.56, PNK);
            // Curl tuft on top
            addBox(b, 0, 0.32, 0.14, 0.18, 0.14, 0.18, PNK2);
            // Pointy ears
            addBox(b, -0.24, 0.32, 0, 0.14, 0.16, 0.1, PNK);
            addBox(b, 0.24, 0.32, 0, 0.14, 0.16, 0.1, PNK);
            addBox(b, -0.24, 0.31, 0.055, 0.08, 0.09, 0.02, DRK);
            addBox(b, 0.24, 0.31, 0.055, 0.08, 0.09, 0.02, DRK);
            // Big teal eyes
            addBox(b, -0.15, 0.06, 0.285, 0.16, 0.16, 0.02, WHT);
            addBox(b, 0.15, 0.06, 0.285, 0.16, 0.16, 0.02, WHT);
            addBox(b, -0.14, 0.06, 0.295, 0.1, 0.11, 0.02, TEAL);
            addBox(b, 0.14, 0.06, 0.295, 0.1, 0.11, 0.02, TEAL);
            addBox(b, -0.16, 0.09, 0.305, 0.04, 0.04, 0.015, WHT);
            addBox(b, 0.12, 0.09, 0.305, 0.04, 0.04, 0.015, WHT);
            // Tiny arms
            addBox(b, -0.33, -0.02, 0.08, 0.1, 0.1, 0.14, PNK2);
            addBox(b, 0.33, -0.02, 0.08, 0.1, 0.1, 0.14, PNK2);
          }),
        },
        legL: {
          pivot: [-0.15, 0.1, 0.04],
          geo: buildGeo(function (b) {
            addBox(b, 0, -0.05, 0.04, 0.12, 0.1, 0.2, PNK2);
          }),
        },
        legR: {
          pivot: [0.15, 0.1, 0.04],
          geo: buildGeo(function (b) {
            addBox(b, 0, -0.05, 0.04, 0.12, 0.1, 0.2, PNK2);
          }),
        },
      };
    },

    psyduck: function () {
      const Y = 0xf4cc44;
      const Y2 = 0xdcb432;
      const BILL = 0xf2e2b8;
      const BLK = 0x222228;
      const WHT = 0xffffff;
      return {
        body: {
          pivot: [0, 0.4, 0],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0, 0, 0.48, 0.5, 0.44, Y);
            // Arms
            addBox(b, -0.3, 0.06, 0.08, 0.12, 0.14, 0.2, Y2);
            addBox(b, 0.3, 0.06, 0.08, 0.12, 0.14, 0.2, Y2);
            // Short tail
            addBox(b, 0, -0.1, -0.28, 0.16, 0.14, 0.16, Y2);
          }),
        },
        head: {
          pivot: [0, 0.68, 0.04],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.18, 0, 0.44, 0.38, 0.4, Y);
            // Wide duck bill
            addBox(b, 0, 0.11, 0.28, 0.32, 0.12, 0.22, BILL);
            // Vacant wide eyes
            addBox(b, -0.13, 0.23, 0.205, 0.11, 0.11, 0.02, WHT);
            addBox(b, 0.13, 0.23, 0.205, 0.11, 0.11, 0.02, WHT);
            addBox(b, -0.13, 0.23, 0.215, 0.04, 0.04, 0.02, BLK);
            addBox(b, 0.13, 0.23, 0.215, 0.04, 0.04, 0.02, BLK);
            // Three black hair tufts
            addBox(b, -0.08, 0.42, 0, 0.04, 0.12, 0.04, BLK);
            addBox(b, 0, 0.44, 0, 0.04, 0.14, 0.04, BLK);
            addBox(b, 0.08, 0.42, 0, 0.04, 0.12, 0.04, BLK);
          }),
        },
        legL: {
          pivot: [-0.14, 0.15, 0.04],
          geo: buildGeo(function (b) {
            addBox(b, 0, -0.08, 0.06, 0.16, 0.12, 0.24, BILL);
          }),
        },
        legR: {
          pivot: [0.14, 0.15, 0.04],
          geo: buildGeo(function (b) {
            addBox(b, 0, -0.08, 0.06, 0.16, 0.12, 0.24, BILL);
          }),
        },
      };
    },

    caterpie: function () {
      const GRN = 0x58c444;
      const GRN2 = 0x45a836;
      const CRM = 0xf4ecbc;
      const RED = 0xe84852;
      const Y = 0xf6d84c;
      const BLK = 0x222228;
      return {
        body: {
          pivot: [0, 0.16, 0],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0, 0.06, 0.26, 0.24, 0.28, GRN);
            addBox(b, 0, -0.09, 0.06, 0.22, 0.08, 0.26, CRM);
            addBox(b, -0.135, 0.02, 0.06, 0.02, 0.08, 0.08, Y);
            addBox(b, 0.135, 0.02, 0.06, 0.02, 0.08, 0.08, Y);
          }),
        },
        head: {
          pivot: [0, 0.22, 0.22],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.08, 0.08, 0.3, 0.28, 0.26, GRN);
            // Red Y-antenna
            addBox(b, 0, 0.26, 0.1, 0.06, 0.1, 0.06, RED);
            addBox(b, -0.08, 0.34, 0.12, 0.08, 0.1, 0.06, RED);
            addBox(b, 0.08, 0.34, 0.12, 0.08, 0.1, 0.06, RED);
            // Eyes
            addBox(b, -0.1, 0.1, 0.215, 0.08, 0.08, 0.02, Y);
            addBox(b, 0.1, 0.1, 0.215, 0.08, 0.08, 0.02, Y);
            addBox(b, -0.1, 0.1, 0.225, 0.04, 0.04, 0.015, BLK);
            addBox(b, 0.1, 0.1, 0.225, 0.04, 0.04, 0.015, BLK);
          }),
        },
        tail: {
          pivot: [0, 0.14, -0.08],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0, -0.12, 0.24, 0.22, 0.24, GRN2);
            addBox(b, 0, -0.02, -0.32, 0.18, 0.18, 0.2, GRN);
            addBox(b, 0, 0.08, -0.44, 0.08, 0.14, 0.08, Y);
          }),
        },
      };
    },

    pidgey: function () {
      const TAN = 0xc89a64;
      const TAN2 = 0xa87c4a;
      const CRM = 0xf5ebd2;
      const BEAK = 0xe8b24c;
      const BLK = 0x222228;
      return {
        body: {
          pivot: [0, 0.3, 0],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0, 0, 0.34, 0.3, 0.42, TAN);
            addBox(b, 0, -0.04, 0.08, 0.3, 0.22, 0.3, CRM);
          }),
        },
        head: {
          pivot: [0, 0.46, 0.14],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.12, 0.04, 0.28, 0.26, 0.28, TAN);
            // Crest
            addBox(b, 0, 0.27, 0.0, 0.14, 0.08, 0.24, CRM);
            // Beak
            addBox(b, 0, 0.08, 0.22, 0.1, 0.08, 0.12, BEAK);
            // Eye mask + eyes
            addBox(b, -0.145, 0.14, 0.08, 0.02, 0.08, 0.12, BLK);
            addBox(b, 0.145, 0.14, 0.08, 0.02, 0.08, 0.12, BLK);
          }),
        },
        wingL: {
          pivot: [-0.18, 0.34, 0.02],
          geo: buildGeo(function (b) {
            addBox(b, -0.04, -0.02, -0.04, 0.08, 0.2, 0.34, TAN2);
          }),
        },
        wingR: {
          pivot: [0.18, 0.34, 0.02],
          geo: buildGeo(function (b) {
            addBox(b, 0.04, -0.02, -0.04, 0.08, 0.2, 0.34, TAN2);
          }),
        },
        tail: {
          pivot: [0, 0.28, -0.22],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.04, -0.12, 0.2, 0.08, 0.24, TAN2);
          }),
        },
        legL: {
          pivot: [-0.08, 0.14, 0.02],
          geo: buildGeo(function (b) {
            addBox(b, 0, -0.07, 0.02, 0.06, 0.14, 0.1, BEAK);
          }),
        },
        legR: {
          pivot: [0.08, 0.14, 0.02],
          geo: buildGeo(function (b) {
            addBox(b, 0, -0.07, 0.02, 0.06, 0.14, 0.1, BEAK);
          }),
        },
      };
    },

    geodude: function () {
      const RCK = 0x9b9286;
      const RCK2 = 0x7e756a;
      const BLK = 0x222228;
      const WHT = 0xffffff;
      return {
        body: {
          pivot: [0, 0.44, 0],
          geo: buildGeo(function (b) {
            // Rocky boulder torso
            addBox(b, 0, 0, 0, 0.52, 0.48, 0.48, RCK);
            addBox(b, 0.08, 0.22, -0.06, 0.28, 0.1, 0.28, RCK2);
            // Furrowed brow
            addBox(b, 0, 0.12, 0.25, 0.42, 0.08, 0.06, RCK2);
            // Eyes
            addBox(b, -0.12, 0.04, 0.245, 0.1, 0.07, 0.02, WHT);
            addBox(b, 0.12, 0.04, 0.245, 0.1, 0.07, 0.02, WHT);
            addBox(b, -0.11, 0.04, 0.255, 0.04, 0.05, 0.015, BLK);
            addBox(b, 0.11, 0.04, 0.255, 0.04, 0.05, 0.015, BLK);
          }),
        },
        wingL: {
          pivot: [-0.28, 0.46, 0],
          geo: buildGeo(function (b) {
            // Muscular blocky left arm
            addBox(b, -0.16, 0, 0.04, 0.3, 0.14, 0.14, RCK);
            addBox(b, -0.32, 0, 0.14, 0.18, 0.18, 0.2, RCK2);
          }),
        },
        wingR: {
          pivot: [0.28, 0.46, 0],
          geo: buildGeo(function (b) {
            // Muscular blocky right arm
            addBox(b, 0.16, 0, 0.04, 0.3, 0.14, 0.14, RCK);
            addBox(b, 0.32, 0, 0.14, 0.18, 0.18, 0.2, RCK2);
          }),
        },
      };
    },

    magikarp: function () {
      const RED = 0xeb5b2d;
      const ORG = 0xf48436;
      const Y = 0xf6d43c;
      const WHT = 0xf6f6f0;
      const BLK = 0x222228;
      return {
        body: {
          pivot: [0, 0.3, 0],
          geo: buildGeo(function (b) {
            // Tall flat blocky fish body
            addBox(b, 0, 0, 0, 0.24, 0.44, 0.54, RED);
            addBox(b, 0, -0.16, 0.04, 0.25, 0.12, 0.42, ORG);
            // Yellow crown dorsal fin
            addBox(b, 0, 0.28, -0.02, 0.06, 0.16, 0.24, Y);
            // Eyes
            addBox(b, -0.125, 0.06, 0.14, 0.02, 0.12, 0.12, WHT);
            addBox(b, 0.125, 0.06, 0.14, 0.02, 0.12, 0.12, WHT);
            addBox(b, -0.135, 0.06, 0.15, 0.015, 0.05, 0.05, BLK);
            addBox(b, 0.135, 0.06, 0.15, 0.015, 0.05, 0.05, BLK);
            // Whiskers
            addBox(b, -0.16, -0.04, 0.24, 0.16, 0.04, 0.04, Y);
            addBox(b, 0.16, -0.04, 0.24, 0.16, 0.04, 0.04, Y);
          }),
        },
        tail: {
          pivot: [0, 0.3, -0.28],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0, -0.12, 0.07, 0.38, 0.22, WHT);
          }),
        },
      };
    },

    // --- Refined Iconic Official-Accuracy Models ---
    charizard: function () {
      const ORG = 0xf27935;
      const ORG2 = 0xd96126;
      const CRM = 0xfce29a;
      const TEAL = 0x2c8c9c;
      const WHT = 0xffffff;
      const EYE = 0x1e5c6b;
      const FLM1 = 0xff4518;
      const FLM2 = 0xffd23f;
      return {
        body: {
          pivot: [0, 0.56, 0],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0, 0, 0.54, 0.64, 0.46, ORG);
            addBox(b, 0, -0.04, 0.235, 0.38, 0.52, 0.03, CRM);
            // Neck
            addBox(b, 0, 0.42, 0.06, 0.26, 0.24, 0.24, ORG);
            addBox(b, 0, 0.4, 0.185, 0.18, 0.2, 0.025, CRM);
            // Muscular arms + claws
            addBox(b, -0.34, 0.12, 0.1, 0.14, 0.14, 0.26, ORG2);
            addBox(b, 0.34, 0.12, 0.1, 0.14, 0.14, 0.26, ORG2);
            addBox(b, -0.34, 0.1, 0.25, 0.12, 0.06, 0.06, WHT);
            addBox(b, 0.34, 0.1, 0.25, 0.12, 0.06, 0.06, WHT);
          }),
        },
        head: {
          pivot: [0, 1.06, 0.08],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.16, 0.02, 0.38, 0.32, 0.38, ORG);
            // Long dragon snout
            addBox(b, 0, 0.1, 0.28, 0.28, 0.18, 0.22, ORG);
            addBox(b, -0.08, 0.16, 0.39, 0.04, 0.04, 0.02, ORG2);
            addBox(b, 0.08, 0.16, 0.39, 0.04, 0.04, 0.02, ORG2);
            // Twin swept-back horns
            addBox(b, -0.14, 0.34, -0.14, 0.09, 0.12, 0.26, ORG);
            addBox(b, 0.14, 0.34, -0.14, 0.09, 0.12, 0.26, ORG);
            // Fierce eyes
            addEyes(b, 0.2, 0.215, 0.12, 0.085, EYE);
          }),
        },
        wingL: {
          pivot: [-0.26, 0.78, -0.2],
          geo: buildGeo(function (b) {
            // Orange wing frame + iconic teal inner membrane
            addBox(b, -0.34, 0.14, -0.12, 0.64, 0.46, 0.06, TEAL);
            addBox(b, -0.34, 0.38, -0.12, 0.68, 0.1, 0.09, ORG);
            addBox(b, -0.66, 0.16, -0.12, 0.1, 0.44, 0.09, ORG2);
          }),
        },
        wingR: {
          pivot: [0.26, 0.78, -0.2],
          geo: buildGeo(function (b) {
            addBox(b, 0.34, 0.14, -0.12, 0.64, 0.46, 0.06, TEAL);
            addBox(b, 0.34, 0.38, -0.12, 0.68, 0.1, 0.09, ORG);
            addBox(b, 0.66, 0.16, -0.12, 0.1, 0.44, 0.09, ORG2);
          }),
        },
        tail: {
          pivot: [0, 0.32, -0.24],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0, -0.18, 0.22, 0.22, 0.38, ORG);
            addBox(b, 0, -0.07, -0.18, 0.14, 0.08, 0.36, CRM);
            addBox(b, 0, 0.08, -0.44, 0.16, 0.16, 0.28, ORG);
            addBox(b, 0, 0.22, -0.6, 0.12, 0.18, 0.14, ORG2);
          }),
        },
        flame: {
          parent: "tail",
          pivot: [0, 0.36, -0.62],
          glow: true,
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.08, 0, 0.22, 0.28, 0.22, FLM1);
            addBox(b, 0, 0.16, 0, 0.14, 0.22, 0.14, FLM2);
          }),
        },
        legL: {
          pivot: [-0.18, 0.24, 0.02],
          geo: buildGeo(function (b) {
            addBox(b, 0, -0.12, 0.03, 0.18, 0.24, 0.26, ORG2);
            addBox(b, 0, -0.22, 0.17, 0.16, 0.06, 0.06, WHT);
          }),
        },
        legR: {
          pivot: [0.18, 0.24, 0.02],
          geo: buildGeo(function (b) {
            addBox(b, 0, -0.12, 0.03, 0.18, 0.24, 0.26, ORG2);
            addBox(b, 0, -0.22, 0.17, 0.16, 0.06, 0.06, WHT);
          }),
        },
      };
    },

    venusaur: function () {
      const TEAL = 0x4ab498;
      const DARK = 0x2c7c68;
      const LEAF = 0x369638;
      const TRK = 0x8c5a30;
      const PTL = 0xf05878;
      const WHT = 0xffffff;
      const RED = 0xd9383a;
      return {
        body: {
          pivot: [0, 0.38, 0],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0, 0, 0.68, 0.42, 0.74, TEAL);
            addBox(b, -0.345, 0.04, 0.1, 0.03, 0.12, 0.14, DARK);
            addBox(b, 0.345, -0.02, -0.12, 0.03, 0.12, 0.14, DARK);
            // Palm leaves + brown stem + wide blooming red flower with white spots
            addBox(b, 0, 0.28, -0.06, 0.84, 0.08, 0.22, LEAF);
            addBox(b, 0, 0.28, -0.06, 0.22, 0.08, 0.84, LEAF);
            addBox(b, 0, 0.38, -0.06, 0.2, 0.22, 0.2, TRK);
            addBox(b, 0, 0.52, -0.06, 0.66, 0.12, 0.66, PTL);
            addBox(b, 0, 0.6, -0.06, 0.26, 0.1, 0.26, 0xf4cc44);
            addBox(b, -0.22, 0.585, 0.12, 0.08, 0.02, 0.08, WHT);
            addBox(b, 0.22, 0.585, -0.22, 0.08, 0.02, 0.08, WHT);
            addBox(b, 0.18, 0.585, 0.16, 0.08, 0.02, 0.08, WHT);
          }),
        },
        head: {
          pivot: [0, 0.44, 0.38],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.04, 0.16, 0.54, 0.38, 0.38, TEAL);
            addBox(b, -0.2, 0.26, 0.08, 0.12, 0.12, 0.12, TEAL);
            addBox(b, 0.2, 0.26, 0.08, 0.12, 0.12, 0.12, TEAL);
            addEyes(b, 0.08, 0.355, 0.17, 0.1, RED);
            addBox(b, 0, -0.06, 0.355, 0.34, 0.05, 0.02, 0x7c2028);
          }),
        },
        legFL: { pivot: [-0.25, 0.18, 0.24], geo: buildGeo(function (b) { addBox(b, 0, -0.09, 0, 0.2, 0.2, 0.2, TEAL); }) },
        legFR: { pivot: [0.25, 0.18, 0.24], geo: buildGeo(function (b) { addBox(b, 0, -0.09, 0, 0.2, 0.2, 0.2, TEAL); }) },
        legBL: { pivot: [-0.25, 0.18, -0.24], geo: buildGeo(function (b) { addBox(b, 0, -0.09, 0, 0.2, 0.2, 0.2, TEAL); }) },
        legBR: { pivot: [0.25, 0.18, -0.24], geo: buildGeo(function (b) { addBox(b, 0, -0.09, 0, 0.2, 0.2, 0.2, TEAL); }) },
      };
    },

    blastoise: function () {
      const BLU = 0x4c84c8;
      const BLU2 = 0x3a6ca8;
      const SHL = 0x8c5228;
      const RIM = 0xf4f4ec;
      const BLY = 0xf4dc8c;
      const STL = 0xc8d0dc;
      const DRK = 0x383e48;
      return {
        body: {
          pivot: [0, 0.48, 0],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0, 0.06, 0.56, 0.58, 0.4, BLU);
            addBox(b, 0, -0.02, 0.265, 0.44, 0.46, 0.04, BLY);
            addBox(b, 0, 0, -0.08, 0.64, 0.64, 0.14, RIM);
            addBox(b, 0, 0, -0.22, 0.58, 0.58, 0.22, SHL);
            // Twin metallic shoulder hydro-cannons!
            addBox(b, -0.22, 0.4, -0.1, 0.12, 0.22, 0.3, STL);
            addBox(b, 0.22, 0.4, -0.1, 0.12, 0.22, 0.3, STL);
            addBox(b, -0.22, 0.42, 0.06, 0.08, 0.08, 0.04, DRK);
            addBox(b, 0.22, 0.42, 0.06, 0.08, 0.08, 0.04, DRK);
            // Thick arms
            addBox(b, -0.38, 0.06, 0.12, 0.18, 0.18, 0.24, BLU2);
            addBox(b, 0.38, 0.06, 0.12, 0.18, 0.18, 0.24, BLU2);
          }),
        },
        head: {
          pivot: [0, 0.78, 0.1],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.18, 0, 0.42, 0.36, 0.4, BLU);
            addBox(b, 0, 0.08, 0.16, 0.34, 0.14, 0.14, BLY);
            addBox(b, -0.18, 0.38, -0.06, 0.1, 0.12, 0.1, BLU);
            addBox(b, 0.18, 0.38, -0.06, 0.1, 0.12, 0.1, BLU);
            addEyes(b, 0.22, 0.205, 0.12, 0.085, 0x6b2820);
          }),
        },
        tail: {
          pivot: [0, 0.22, -0.34],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.02, -0.12, 0.2, 0.18, 0.24, BLU2);
          }),
        },
        legL: { pivot: [-0.18, 0.2, 0.04], geo: buildGeo(function (b) { addBox(b, 0, -0.1, 0.04, 0.2, 0.2, 0.24, BLU2); }) },
        legR: { pivot: [0.18, 0.2, 0.04], geo: buildGeo(function (b) { addBox(b, 0, -0.1, 0.04, 0.2, 0.2, 0.24, BLU2); }) },
      };
    },

    gyarados: function () {
      const BLU = 0x3c8ce0;
      const BLU2 = 0x2a6cb8;
      const CRM = 0xf4dc78;
      const RED = 0xe84c3c;
      const WHT = 0xf6f8fc;
      return {
        body: {
          pivot: [0, 0.48, 0],
          geo: buildGeo(function (b) {
            // Rising sea-serpent arched torso
            addBox(b, 0, 0.05, 0.16, 0.4, 0.46, 0.42, BLU);
            addBox(b, 0, 0.05, 0.375, 0.32, 0.42, 0.03, CRM);
            addBox(b, 0, 0.42, 0.2, 0.36, 0.44, 0.38, BLU);
            addBox(b, 0, 0.42, 0.395, 0.28, 0.4, 0.03, CRM);
            // Dorsal white fins
            addBox(b, 0, 0.48, -0.06, 0.08, 0.22, 0.16, WHT);
            addBox(b, 0, 0.12, -0.12, 0.08, 0.22, 0.16, WHT);
          }),
        },
        head: {
          pivot: [0, 1.12, 0.24],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.16, 0.06, 0.46, 0.36, 0.46, BLU);
            // Wide gaping fierce jaw + fangs
            addBox(b, 0, 0.02, 0.26, 0.38, 0.16, 0.22, RED);
            addBox(b, -0.14, 0.08, 0.35, 0.05, 0.09, 0.05, WHT);
            addBox(b, 0.14, 0.08, 0.35, 0.05, 0.09, 0.05, WHT);
            // 3-pronged iconic head crest
            addBox(b, 0, 0.44, 0.04, 0.12, 0.26, 0.14, BLU2);
            addBox(b, -0.22, 0.38, 0.02, 0.1, 0.22, 0.12, BLU2);
            addBox(b, 0.22, 0.38, 0.02, 0.1, 0.22, 0.12, BLU2);
            // Yellow whiskers
            addBox(b, -0.34, 0.08, 0.22, 0.28, 0.05, 0.05, CRM);
            addBox(b, 0.34, 0.08, 0.22, 0.28, 0.05, 0.05, CRM);
            // Fierce red-rimmed eyes
            addEyes(b, 0.22, 0.295, 0.14, 0.095, RED);
          }),
        },
        tail: {
          pivot: [0, 0.34, -0.08],
          geo: buildGeo(function (b) {
            // Long undulating segmented dragon tail
            addBox(b, 0, 0.04, -0.24, 0.34, 0.34, 0.44, BLU);
            addBox(b, 0, -0.12, -0.24, 0.28, 0.08, 0.42, CRM);
            addBox(b, 0, 0.12, -0.64, 0.28, 0.28, 0.42, BLU2);
            addBox(b, 0, 0.26, -0.64, 0.07, 0.18, 0.16, WHT);
            addBox(b, 0, 0.02, -1.02, 0.22, 0.22, 0.38, BLU);
            // Fan tail fin
            addBox(b, 0, 0.06, -1.3, 0.08, 0.42, 0.28, BLU2);
          }),
        },
      };
    },

    dragonair: function () {
      const BLU = 0x64a4f0;
      const WHT = 0xf6f9ff;
      const ORB = 0x2454c8;
      return {
        body: {
          pivot: [0, 0.32, 0],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.08, 0.06, 0.26, 0.28, 0.42, BLU);
            addBox(b, 0, -0.05, 0.06, 0.2, 0.08, 0.4, WHT);
            // Neck rising gracefully + sapphire pearl orb
            addBox(b, 0, 0.36, 0.16, 0.22, 0.36, 0.22, BLU);
            addBox(b, 0, 0.36, 0.275, 0.16, 0.34, 0.025, WHT);
            addBox(b, 0, 0.42, 0.31, 0.11, 0.11, 0.11, ORB);
          }),
        },
        head: {
          pivot: [0, 0.86, 0.18],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.12, 0.06, 0.28, 0.26, 0.32, BLU);
            addBox(b, 0, 0.07, 0.24, 0.18, 0.12, 0.1, BLU);
            // Little white forehead horn
            addBox(b, 0, 0.28, 0.14, 0.06, 0.1, 0.06, WHT);
            // Iconic white feathered wing-ears
            addBox(b, -0.22, 0.18, -0.02, 0.18, 0.24, 0.06, WHT);
            addBox(b, 0.22, 0.18, -0.02, 0.18, 0.24, 0.06, WHT);
            addEyes(b, 0.13, 0.225, 0.09, 0.075, 0x222238);
          }),
        },
        tail: {
          pivot: [0, 0.24, -0.16],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0, -0.22, 0.24, 0.22, 0.42, BLU);
            addBox(b, 0, -0.1, -0.22, 0.18, 0.06, 0.4, WHT);
            addBox(b, 0, 0.02, -0.6, 0.18, 0.18, 0.38, BLU);
            // Twin sapphire tail orbs
            addBox(b, 0, 0.04, -0.86, 0.12, 0.12, 0.12, ORB);
            addBox(b, 0, 0.04, -1.04, 0.1, 0.1, 0.1, ORB);
          }),
        },
      };
    },

    dragonite: function () {
      const GLD = 0xf0a848;
      const GLD2 = 0xd88e32;
      const CRM = 0xf8e4a0;
      const TEAL = 0x3c8478;
      return {
        body: {
          pivot: [0, 0.54, 0],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0, 0, 0.58, 0.66, 0.52, GLD);
            addBox(b, 0, -0.04, 0.265, 0.44, 0.54, 0.03, CRM);
            addBox(b, -0.36, 0.12, 0.1, 0.14, 0.16, 0.22, GLD2);
            addBox(b, 0.36, 0.12, 0.1, 0.14, 0.16, 0.22, GLD2);
          }),
        },
        head: {
          pivot: [0, 0.9, 0.06],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.18, 0.02, 0.42, 0.34, 0.4, GLD);
            addBox(b, 0, 0.1, 0.26, 0.32, 0.18, 0.16, GLD);
            // Iconic curved antennae + small horn
            addBox(b, 0, 0.38, 0.06, 0.07, 0.1, 0.07, CRM);
            addBox(b, -0.14, 0.42, 0.02, 0.05, 0.2, 0.05, CRM);
            addBox(b, 0.14, 0.42, 0.02, 0.05, 0.2, 0.05, CRM);
            addEyes(b, 0.22, 0.225, 0.12, 0.085, 0x222228);
          }),
        },
        wingL: {
          pivot: [-0.28, 0.74, -0.22],
          geo: buildGeo(function (b) {
            addBox(b, -0.24, 0.1, -0.1, 0.46, 0.34, 0.06, TEAL);
            addBox(b, -0.24, 0.28, -0.1, 0.48, 0.08, 0.08, GLD);
          }),
        },
        wingR: {
          pivot: [0.28, 0.74, -0.22],
          geo: buildGeo(function (b) {
            addBox(b, 0.24, 0.1, -0.1, 0.46, 0.34, 0.06, TEAL);
            addBox(b, 0.24, 0.28, -0.1, 0.48, 0.08, 0.08, GLD);
          }),
        },
        tail: {
          pivot: [0, 0.28, -0.28],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0, -0.2, 0.28, 0.24, 0.42, GLD);
            addBox(b, 0, 0.04, -0.48, 0.18, 0.18, 0.26, GLD2);
          }),
        },
        legL: { pivot: [-0.18, 0.22, 0.02], geo: buildGeo(function (b) { addBox(b, 0, -0.11, 0.03, 0.2, 0.22, 0.24, GLD2); }) },
        legR: { pivot: [0.18, 0.22, 0.02], geo: buildGeo(function (b) { addBox(b, 0, -0.11, 0.03, 0.2, 0.22, 0.24, GLD2); }) },
      };
    },

    mewtwo: function () {
      const LAV = 0xdcd4e8;
      const LAV2 = 0xc4bad4;
      const PRP = 0x8c54b8;
      const PRP2 = 0x6c3c98;
      return {
        body: {
          pivot: [0, 0.62, 0],
          geo: buildGeo(function (b) {
            // Sleek chest + psychic collar tube + purple lower belly
            addBox(b, 0, 0.18, 0, 0.36, 0.32, 0.26, LAV);
            addBox(b, 0, 0.34, -0.12, 0.1, 0.2, 0.1, LAV2);
            addBox(b, 0, -0.12, 0, 0.34, 0.32, 0.3, PRP);
            // Slender psychic arms with rounded finger tips
            addBox(b, -0.26, 0.18, 0.1, 0.1, 0.1, 0.3, LAV2);
            addBox(b, 0.26, 0.18, 0.1, 0.1, 0.1, 0.3, LAV2);
          }),
        },
        head: {
          pivot: [0, 0.98, 0.04],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.16, 0, 0.34, 0.3, 0.34, LAV);
            addBox(b, 0, 0.08, 0.18, 0.22, 0.12, 0.08, LAV);
            // Iconic short cat-like horn ears
            addBox(b, -0.12, 0.36, 0, 0.09, 0.14, 0.09, LAV);
            addBox(b, 0.12, 0.36, 0, 0.09, 0.14, 0.09, LAV);
            // Intense purple eyes
            addEyes(b, 0.18, 0.175, 0.1, 0.085, PRP2);
          }),
        },
        tail: {
          pivot: [0, 0.42, -0.18],
          geo: buildGeo(function (b) {
            // Thick sweeping purple tail
            addBox(b, 0, -0.02, -0.2, 0.18, 0.18, 0.42, PRP);
            addBox(b, 0, 0.14, -0.44, 0.15, 0.22, 0.22, PRP);
            addBox(b, 0, 0.32, -0.52, 0.16, 0.18, 0.18, PRP2);
          }),
        },
        legL: {
          pivot: [-0.14, 0.32, 0],
          geo: buildGeo(function (b) {
            addBox(b, 0, -0.08, 0.02, 0.16, 0.22, 0.18, LAV);
            addBox(b, 0, -0.24, 0.04, 0.11, 0.16, 0.18, LAV2);
          }),
        },
        legR: {
          pivot: [0.14, 0.32, 0],
          geo: buildGeo(function (b) {
            addBox(b, 0, -0.08, 0.02, 0.16, 0.22, 0.18, LAV);
            addBox(b, 0, -0.24, 0.04, 0.11, 0.16, 0.18, LAV2);
          }),
        },
      };
    },

    mew: function () {
      const PNK = 0xf8b8d0;
      const PNK2 = 0xe89cb8;
      const BLU = 0x4ca8e8;
      return {
        body: {
          pivot: [0, 0.36, 0],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0, 0, 0.28, 0.32, 0.26, PNK);
            // Tiny front paws
            addBox(b, -0.16, 0.02, 0.12, 0.07, 0.08, 0.12, PNK2);
            addBox(b, 0.16, 0.02, 0.12, 0.07, 0.08, 0.12, PNK2);
          }),
        },
        head: {
          pivot: [0, 0.56, 0.02],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.14, 0, 0.34, 0.28, 0.3, PNK);
            // Cat ears
            addBox(b, -0.13, 0.31, 0, 0.09, 0.12, 0.08, PNK);
            addBox(b, 0.13, 0.31, 0, 0.09, 0.12, 0.08, PNK);
            // Big sky-blue eyes
            addEyes(b, 0.15, 0.155, 0.1, 0.095, BLU);
          }),
        },
        tail: {
          pivot: [0, 0.24, -0.14],
          geo: buildGeo(function (b) {
            // Long slender floating pink tail with rounded tip
            addBox(b, 0, 0.04, -0.2, 0.06, 0.06, 0.38, PNK);
            addBox(b, 0, 0.22, -0.4, 0.06, 0.36, 0.06, PNK);
            addBox(b, 0, 0.42, -0.34, 0.11, 0.11, 0.14, PNK2);
          }),
        },
        legL: { pivot: [-0.1, 0.18, 0.04], geo: buildGeo(function (b) { addBox(b, 0, -0.08, 0.04, 0.09, 0.16, 0.14, PNK2); }) },
        legR: { pivot: [0.1, 0.18, 0.04], geo: buildGeo(function (b) { addBox(b, 0, -0.08, 0.04, 0.09, 0.16, 0.14, PNK2); }) },
      };
    },

    snorlax: function () {
      const TEAL = 0x3c6c7c;
      const TEAL2 = 0x2c5260;
      const CRM = 0xf4e8c4;
      const BLK = 0x222228;
      const PAD = 0xb88c68;
      return {
        body: {
          pivot: [0, 0.56, 0],
          geo: buildGeo(function (b) {
            // Massive round chunky Snorlax belly!
            addBox(b, 0, 0, 0, 0.88, 0.84, 0.74, TEAL);
            addBox(b, 0, -0.02, 0.375, 0.72, 0.68, 0.04, CRM);
            // Big chunky arms
            addBox(b, -0.54, 0.08, 0.1, 0.22, 0.24, 0.32, TEAL2);
            addBox(b, 0.54, 0.08, 0.1, 0.22, 0.24, 0.32, TEAL2);
          }),
        },
        head: {
          pivot: [0, 1.0, 0.04],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.2, 0, 0.54, 0.44, 0.48, TEAL);
            addBox(b, 0, 0.15, 0.245, 0.42, 0.32, 0.03, CRM);
            // Pointy ears
            addBox(b, -0.22, 0.46, 0, 0.14, 0.16, 0.12, TEAL);
            addBox(b, 0.22, 0.46, 0, 0.14, 0.16, 0.12, TEAL);
            // Signature happy closed sleepy eyes
            addBox(b, -0.12, 0.22, 0.265, 0.12, 0.035, 0.02, BLK);
            addBox(b, 0.12, 0.22, 0.265, 0.12, 0.035, 0.02, BLK);
            addBox(b, 0, 0.09, 0.265, 0.16, 0.035, 0.02, BLK);
          }),
        },
        legL: {
          pivot: [-0.26, 0.16, 0.12],
          geo: buildGeo(function (b) {
            addBox(b, 0, -0.06, 0.08, 0.26, 0.18, 0.3, CRM);
            addBox(b, 0, -0.06, 0.235, 0.14, 0.1, 0.02, PAD);
          }),
        },
        legR: {
          pivot: [0.26, 0.16, 0.12],
          geo: buildGeo(function (b) {
            addBox(b, 0, -0.06, 0.08, 0.26, 0.18, 0.3, CRM);
            addBox(b, 0, -0.06, 0.235, 0.14, 0.1, 0.02, PAD);
          }),
        },
      };
    },

    lapras: function () {
      const BLU = 0x5ab4e0;
      const BLU2 = 0x4298c4;
      const CRM = 0xf4e6b8;
      const SHL = 0x9ca4b0;
      const SHL2 = 0x7c8490;
      return {
        body: {
          pivot: [0, 0.32, 0],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0, 0, 0.62, 0.36, 0.78, BLU);
            addBox(b, 0, -0.12, 0.06, 0.5, 0.14, 0.68, CRM);
            // Bumpy grey shell on back
            addBox(b, 0, 0.28, -0.06, 0.58, 0.26, 0.6, SHL);
            addBox(b, 0, 0.44, -0.06, 0.34, 0.12, 0.36, SHL2);
            addBox(b, -0.18, 0.42, 0.08, 0.1, 0.1, 0.1, SHL2);
            addBox(b, 0.18, 0.42, -0.18, 0.1, 0.1, 0.1, SHL2);
            // Long graceful neck
            addBox(b, 0, 0.48, 0.32, 0.24, 0.52, 0.24, BLU);
            addBox(b, 0, 0.46, 0.445, 0.18, 0.46, 0.025, CRM);
          }),
        },
        head: {
          pivot: [0, 1.04, 0.34],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.14, 0.08, 0.34, 0.3, 0.36, BLU);
            addBox(b, 0, 0.08, 0.28, 0.24, 0.14, 0.12, BLU);
            addBox(b, 0, 0.32, 0.1, 0.08, 0.1, 0.08, BLU2);
            addBox(b, -0.2, 0.18, -0.02, 0.08, 0.14, 0.14, BLU2);
            addBox(b, 0.2, 0.18, -0.02, 0.08, 0.14, 0.14, BLU2);
            addEyes(b, 0.16, 0.265, 0.1, 0.085, 0x3c2820);
          }),
        },
        wingL: { pivot: [-0.34, 0.24, 0.14], geo: buildGeo(function (b) { addBox(b, -0.18, -0.04, 0, 0.36, 0.08, 0.24, BLU2); }) },
        wingR: { pivot: [0.34, 0.24, 0.14], geo: buildGeo(function (b) { addBox(b, 0.18, -0.04, 0, 0.36, 0.08, 0.24, BLU2); }) },
        tail: { pivot: [0, 0.26, -0.4], geo: buildGeo(function (b) { addBox(b, 0, 0, -0.14, 0.2, 0.14, 0.28, BLU2); }) },
      };
    },

    vulpix: function () {
      const ORG = 0xd86c3c;
      const ORG2 = 0xb85228;
      const CURL = 0xe88c44;
      const CRM = 0xf6e0b8;
      return {
        body: {
          pivot: [0, 0.3, 0],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0, 0, 0.34, 0.28, 0.52, ORG);
            addBox(b, 0, -0.08, 0.06, 0.26, 0.12, 0.42, CRM);
          }),
        },
        head: {
          pivot: [0, 0.46, 0.24],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.14, 0.06, 0.34, 0.3, 0.34, ORG);
            addBox(b, 0, 0.08, 0.25, 0.18, 0.1, 0.08, ORG);
            // Iconic forehead hair curls
            addBox(b, -0.07, 0.32, 0.12, 0.1, 0.12, 0.12, CURL);
            addBox(b, 0.07, 0.32, 0.12, 0.1, 0.12, 0.12, CURL);
            addEyes(b, 0.16, 0.235, 0.1, 0.08, 0x3c2018);
          }),
        },
        earL: { parent: "head", pivot: [-0.14, 0.28, 0.04], geo: buildGeo(function (b) { addBox(b, -0.04, 0.1, 0, 0.1, 0.2, 0.08, ORG); }) },
        earR: { parent: "head", pivot: [0.14, 0.28, 0.04], geo: buildGeo(function (b) { addBox(b, 0.04, 0.1, 0, 0.1, 0.2, 0.08, ORG); }) },
        tail: {
          pivot: [0, 0.36, -0.26],
          geo: buildGeo(function (b) {
            // Lush fan of curled orange fox tails!
            addBox(b, 0, 0.16, -0.18, 0.16, 0.26, 0.28, CURL);
            addBox(b, -0.18, 0.18, -0.14, 0.14, 0.24, 0.24, ORG);
            addBox(b, 0.18, 0.18, -0.14, 0.14, 0.24, 0.24, ORG);
          }),
        },
        legFL: { pivot: [-0.11, 0.16, 0.16], geo: buildGeo(function (b) { addBox(b, 0, -0.08, 0, 0.09, 0.18, 0.09, ORG2); }) },
        legFR: { pivot: [0.11, 0.16, 0.16], geo: buildGeo(function (b) { addBox(b, 0, -0.08, 0, 0.09, 0.18, 0.09, ORG2); }) },
        legBL: { pivot: [-0.11, 0.16, -0.18], geo: buildGeo(function (b) { addBox(b, 0, -0.08, 0, 0.09, 0.18, 0.09, ORG2); }) },
        legBR: { pivot: [0.11, 0.16, -0.18], geo: buildGeo(function (b) { addBox(b, 0, -0.08, 0, 0.09, 0.18, 0.09, ORG2); }) },
      };
    },

    ditto: function () {
      const PNK = 0xc88ce0;
      const PNK2 = 0xb474cc;
      const BLK = 0x222228;
      return {
        body: {
          pivot: [0, 0.22, 0],
          geo: buildGeo(function (b) {
            // Adorable squishy layered blob
            addBox(b, 0, -0.06, 0, 0.62, 0.24, 0.56, PNK);
            addBox(b, 0, 0.12, 0, 0.48, 0.2, 0.44, PNK);
            addBox(b, -0.26, 0.08, 0.04, 0.14, 0.14, 0.14, PNK2);
            addBox(b, 0.26, 0.08, 0.04, 0.14, 0.14, 0.14, PNK2);
            // Classic Ditto dot eyes & wide smile!
            addBox(b, -0.12, 0.14, 0.225, 0.045, 0.045, 0.02, BLK);
            addBox(b, 0.12, 0.14, 0.225, 0.045, 0.045, 0.02, BLK);
            addBox(b, 0, 0.05, 0.225, 0.26, 0.03, 0.02, BLK);
          }),
        },
      };
    },

    vaporeon: function () {
      return buildEeveelution(0x58bce8, 0xe8f6ff, 0x2c6ca4, "fin");
    },
    jolteon: function () {
      return buildEeveelution(0xf7d834, 0xffffff, 0x483c24, "spiky");
    },
    flareon: function () {
      return buildEeveelution(0xf06c30, 0xf8e294, 0xc84820, "fluffy");
    },
    espeon: function () {
      return buildEeveelution(0xd4a4e8, 0xebd0f8, 0xe83c58, "gem");
    },
    umbreon: function () {
      return buildEeveelution(0x343844, 0x4c5060, 0xf8d838, "rings");
    },

    // --- Priority Star & Unique-Silhouette Official-Accuracy Models ---
    staryu: function () {
      const TAN = 0xc89658;
      const TAN2 = 0xa8763e;
      const GLD = 0xf4cc3c;
      const GLD2 = 0xd4a420;
      const GEM = 0xe82840;
      const GEM2 = 0xff8498;
      return {
        body: {
          pivot: [0, 0.52, 0],
          geo: buildGeo(function (b) {
            // Symmetrical 5-pointed sandy-brown star
            addFivePointStar(b, 0, 0.52, 0.22, 0.16, TAN, TAN2, 0);
            // Iconic golden metallic center ring (front & back)
            addBox(b, 0, 0, 0.07, 0.3, 0.3, 0.1, GLD);
            addBox(b, 0, 0, -0.07, 0.28, 0.28, 0.08, GLD2);
            addBox(b, 0, 0.16, 0.06, 0.18, 0.06, 0.1, GLD2);
            addBox(b, 0, -0.16, 0.06, 0.18, 0.06, 0.1, GLD2);
            addBox(b, -0.16, 0, 0.06, 0.06, 0.18, 0.1, GLD2);
            addBox(b, 0.16, 0, 0.06, 0.06, 0.18, 0.1, GLD2);
          }),
        },
        gem: {
          parent: "body",
          pivot: [0, 0, 0.125],
          glow: true,
          geo: buildGeo(function (b) {
            // Faceted glowing ruby central core gemstone
            addBox(b, 0, 0, 0, 0.18, 0.18, 0.06, GEM);
            addBox(b, -0.03, 0.04, 0.032, 0.06, 0.06, 0.02, GEM2);
          }),
        },
      };
    },

    starmie: function () {
      const PRP = 0x8454b8;
      const PRP2 = 0x6c3ea0;
      const DRK = 0x583288;
      const GLD = 0xf4cc3c;
      const GLD2 = 0xd8a820;
      const GEM = 0xe82448;
      const GEM2 = 0xff8ca8;
      return {
        body: {
          pivot: [0, 0.56, 0],
          geo: buildGeo(function (b) {
            // Front 5-pointed violet star
            addFivePointStar(b, 0.06, 0.58, 0.23, 0.14, PRP, PRP2, 0);
            // Golden metallic starburst centerpiece
            addBox(b, 0, 0, 0.12, 0.32, 0.32, 0.09, GLD);
            addRotZBox(b, 0, 0, 0.12, 0.28, 0.28, 0.08, Math.PI / 4, GLD2);
          }),
        },
        starBack: {
          parent: "body",
          pivot: [0, 0, -0.08],
          geo: buildGeo(function (b) {
            // Rear 5-pointed star rotated 36° for iconic 10-pointed silhouette!
            addFivePointStar(b, 0, 0.56, 0.22, 0.13, DRK, PRP2, Math.PI / 5);
          }),
        },
        gem: {
          parent: "body",
          pivot: [0, 0, 0.175],
          glow: true,
          geo: buildGeo(function (b) {
            // Glowing faceted crimson-ruby core jewel
            addBox(b, 0, 0, 0, 0.2, 0.2, 0.07, GEM);
            addRotZBox(b, 0, 0, 0.02, 0.14, 0.14, 0.05, Math.PI / 4, GEM);
            addBox(b, -0.03, 0.04, 0.048, 0.06, 0.06, 0.02, GEM2);
          }),
        },
      };
    },

    voltorb: function () {
      return buildBallMon(0xe83834, 0xf6f6f2, false);
    },
    electrode: function () {
      return buildBallMon(0xf6f6f2, 0xe83834, true);
    },

    magnemite: function () {
      const STL = 0xb8c4d0;
      const STL2 = 0x8e9aa6;
      const RED = 0xe83834;
      const BLU = 0x3c78d8;
      const BLK = 0x222228;
      const WHT = 0xffffff;
      return {
        body: {
          pivot: [0, 0.5, 0],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0, 0, 0.4, 0.4, 0.4, STL);
            // Top screw + bottom bolts
            addBox(b, 0, 0.26, 0, 0.1, 0.12, 0.1, STL2);
            addBox(b, 0, 0.33, 0, 0.2, 0.06, 0.16, STL);
            addBox(b, -0.1, -0.22, 0.14, 0.08, 0.06, 0.08, STL2);
            addBox(b, 0.1, -0.22, 0.14, 0.08, 0.06, 0.08, STL2);
            // Iconic single large central eye
            addBox(b, 0, 0.02, 0.205, 0.22, 0.22, 0.025, WHT);
            addBox(b, 0, 0.02, 0.22, 0.08, 0.08, 0.02, BLK);
          }),
        },
        wingL: {
          pivot: [-0.22, 0.5, 0],
          geo: buildGeo(function (b) {
            // Left U-shaped horseshoe magnet (red/blue poles)
            addBox(b, -0.08, 0, 0, 0.1, 0.34, 0.1, STL2);
            addBox(b, -0.18, 0.13, 0, 0.16, 0.09, 0.1, RED);
            addBox(b, -0.18, -0.13, 0, 0.16, 0.09, 0.1, BLU);
          }),
        },
        wingR: {
          pivot: [0.22, 0.5, 0],
          geo: buildGeo(function (b) {
            // Right U-shaped horseshoe magnet
            addBox(b, 0.08, 0, 0, 0.1, 0.34, 0.1, STL2);
            addBox(b, 0.18, 0.13, 0, 0.16, 0.09, 0.1, BLU);
            addBox(b, 0.18, -0.13, 0, 0.16, 0.09, 0.1, RED);
          }),
        },
      };
    },

    gastly: function () {
      const BLK = 0x241c30;
      const GAS = 0x6c4498;
      const WHT = 0xffffff;
      const PNK = 0xe85878;
      return {
        body: {
          pivot: [0, 0.54, 0],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0, 0, 0.48, 0.48, 0.48, BLK);
            // Floating violet gas aura wisps
            addBox(b, -0.26, 0.22, -0.14, 0.2, 0.2, 0.2, GAS);
            addBox(b, 0.28, -0.14, -0.16, 0.22, 0.22, 0.22, GAS);
            addBox(b, 0, 0.3, -0.18, 0.28, 0.16, 0.18, GAS);
            // Huge mischievous slanted white eyes
            addBox(b, -0.13, 0.08, 0.245, 0.17, 0.13, 0.02, WHT);
            addBox(b, 0.13, 0.08, 0.245, 0.17, 0.13, 0.02, WHT);
            addBox(b, -0.11, 0.08, 0.258, 0.04, 0.05, 0.015, BLK);
            addBox(b, 0.11, 0.08, 0.258, 0.04, 0.05, 0.015, BLK);
            // Wide grinning mouth + two fangs
            addBox(b, 0, -0.1, 0.245, 0.26, 0.1, 0.02, PNK);
            addBox(b, -0.09, -0.06, 0.258, 0.04, 0.05, 0.015, WHT);
            addBox(b, 0.09, -0.06, 0.258, 0.04, 0.05, 0.015, WHT);
          }),
        },
      };
    },

    haunter: function () {
      const PRP = 0x5c4282;
      const PRP2 = 0x48316a;
      const WHT = 0xffffff;
      const PNK = 0xe84c6c;
      return {
        body: {
          pivot: [0, 0.6, 0],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.06, 0, 0.56, 0.48, 0.5, PRP);
            // Iconic spiky swept-back head crests
            addBox(b, -0.26, 0.28, -0.2, 0.14, 0.14, 0.34, PRP2);
            addBox(b, 0.26, 0.28, -0.2, 0.14, 0.14, 0.34, PRP2);
            addBox(b, 0, 0.34, -0.18, 0.16, 0.14, 0.32, PRP2);
            // Menacing white eyes + jagged mouth
            addBox(b, -0.14, 0.12, 0.255, 0.18, 0.11, 0.02, WHT);
            addBox(b, 0.14, 0.12, 0.255, 0.18, 0.11, 0.02, WHT);
            addBox(b, 0, -0.08, 0.255, 0.38, 0.12, 0.02, PNK);
          }),
        },
        wingL: {
          pivot: [-0.46, 0.48, 0.22],
          geo: buildGeo(function (b) {
            // Detached floating clawed hand
            addBox(b, 0, 0, 0, 0.18, 0.14, 0.22, PRP2);
          }),
        },
        wingR: {
          pivot: [0.46, 0.48, 0.22],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0, 0, 0.18, 0.14, 0.22, PRP2);
          }),
        },
      };
    },

    diglett: function () {
      const BRN = 0xa87448;
      const DRT = 0x7c5434;
      const RCK = 0x8e887e;
      const PNK = 0xf47c94;
      const BLK = 0x222228;
      const WHT = 0xffffff;
      return {
        body: {
          pivot: [0, 0.26, 0],
          geo: buildGeo(function (b) {
            // Rocky dirt mound base
            addBox(b, 0, -0.2, 0, 0.62, 0.14, 0.62, DRT);
            addBox(b, -0.22, -0.14, 0.2, 0.14, 0.12, 0.14, RCK);
            addBox(b, 0.22, -0.14, -0.16, 0.16, 0.12, 0.16, RCK);
            // Smooth brown pillar body
            addBox(b, 0, 0.08, 0, 0.34, 0.46, 0.34, BRN);
            // Vertical oval eyes + bright pink nose
            addBox(b, -0.09, 0.18, 0.175, 0.055, 0.11, 0.02, BLK);
            addBox(b, 0.09, 0.18, 0.175, 0.055, 0.11, 0.02, BLK);
            addBox(b, -0.09, 0.21, 0.185, 0.025, 0.03, 0.015, WHT);
            addBox(b, 0.09, 0.21, 0.185, 0.025, 0.03, 0.015, WHT);
            addBox(b, 0, 0.07, 0.195, 0.14, 0.09, 0.08, PNK);
          }),
        },
      };
    },

    oddish: function () {
      const BLU = 0x425ea8;
      const BLU2 = 0x304888;
      const GRN = 0x4cc448;
      const GRN2 = 0x349c36;
      const RED = 0xe83838;
      return {
        body: {
          pivot: [0, 0.3, 0],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0, 0, 0.42, 0.4, 0.42, BLU);
            // Cute red eyes
            addBox(b, -0.11, 0.04, 0.215, 0.07, 0.07, 0.02, RED);
            addBox(b, 0.11, 0.04, 0.215, 0.07, 0.07, 0.02, RED);
            // Lush 5-leaf bright-green crown sprouting from head!
            addBox(b, 0, 0.38, 0, 0.12, 0.38, 0.08, GRN);
            addBox(b, -0.18, 0.32, 0.04, 0.14, 0.32, 0.08, GRN2);
            addBox(b, 0.18, 0.32, 0.04, 0.14, 0.32, 0.08, GRN2);
            addBox(b, -0.1, 0.32, -0.14, 0.12, 0.3, 0.08, GRN);
            addBox(b, 0.1, 0.32, -0.14, 0.12, 0.3, 0.08, GRN);
          }),
        },
        legL: { pivot: [-0.12, 0.1, 0.02], geo: buildGeo(function (b) { addBox(b, 0, -0.05, 0.04, 0.12, 0.1, 0.2, BLU2); }) },
        legR: { pivot: [0.12, 0.1, 0.02], geo: buildGeo(function (b) { addBox(b, 0, -0.05, 0.04, 0.12, 0.1, 0.2, BLU2); }) },
      };
    },

    tentacool: function () {
      const BLU = 0x52ace8;
      const RED = 0xe83044;
      const RED2 = 0xff7888;
      const DRK = 0x2a344c;
      const TNT = 0x90a4c4;
      return {
        body: {
          pivot: [0, 0.54, 0],
          geo: buildGeo(function (b) {
            // Dome-shaped jellyfish head
            addBox(b, 0, 0.12, 0, 0.44, 0.42, 0.42, BLU);
            addBox(b, 0, -0.1, 0, 0.34, 0.16, 0.34, DRK);
            addEyes(b, -0.08, 0.175, 0.1, 0.075, 0x222228);
          }),
        },
        gem: {
          parent: "body",
          pivot: [0, 0.22, 0],
          glow: true,
          geo: buildGeo(function (b) {
            // Iconic twin glowing crimson crystal orbs + forehead jewel
            addBox(b, -0.22, 0.02, 0.04, 0.16, 0.2, 0.16, RED);
            addBox(b, 0.22, 0.02, 0.04, 0.16, 0.2, 0.16, RED);
            addBox(b, 0, 0.1, 0.18, 0.1, 0.12, 0.08, RED2);
          }),
        },
        tail: {
          pivot: [0, 0.32, 0],
          geo: buildGeo(function (b) {
            // Trailing jellyfish tentacles
            addBox(b, -0.1, -0.18, -0.04, 0.07, 0.38, 0.07, TNT);
            addBox(b, 0.1, -0.18, -0.04, 0.07, 0.38, 0.07, TNT);
          }),
        },
      };
    },

    onix: function () {
      const RCK = 0x989ca4;
      const RCK2 = 0x767a84;
      const DRK = 0x545862;
      return {
        body: {
          pivot: [0, 0.56, 0],
          geo: buildGeo(function (b) {
            // Towering stack of rocky boulders
            addBox(b, 0, -0.32, 0.06, 0.54, 0.48, 0.52, RCK2);
            addBox(b, 0, 0.12, 0.1, 0.48, 0.44, 0.48, RCK);
            addBox(b, 0, 0.52, 0.14, 0.44, 0.4, 0.44, RCK2);
          }),
        },
        head: {
          pivot: [0, 1.32, 0.16],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.16, 0.04, 0.48, 0.42, 0.5, RCK);
            // Iconic stone forehead horn
            addBox(b, 0, 0.46, 0.12, 0.14, 0.28, 0.16, DRK);
            addBox(b, 0, 0.26, 0.26, 0.46, 0.08, 0.06, RCK2);
            addEyes(b, 0.18, 0.295, 0.14, 0.09, 0x222228);
          }),
        },
        tail: {
          pivot: [0, 0.24, -0.2],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.02, -0.26, 0.44, 0.4, 0.44, RCK);
            addBox(b, 0, -0.02, -0.68, 0.36, 0.34, 0.36, RCK2);
            addBox(b, 0, -0.06, -1.02, 0.26, 0.26, 0.28, DRK);
          }),
        },
      };
    },

    meowth: function () {
      const CRM = 0xf4e4b8;
      const BRN = 0x8c5c34;
      const GLD = 0xffd23f;
      const BLK = 0x222228;
      return {
        body: {
          pivot: [0, 0.38, 0],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0, 0, 0.36, 0.42, 0.32, CRM);
            addBox(b, -0.24, 0.06, 0.08, 0.1, 0.12, 0.18, CRM);
            addBox(b, 0.24, 0.06, 0.08, 0.1, 0.12, 0.18, CRM);
          }),
        },
        head: {
          pivot: [0, 0.62, 0.02],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.18, 0, 0.42, 0.34, 0.36, CRM);
            // Iconic shiny golden Koban coin on forehead!
            addBox(b, 0, 0.26, 0.19, 0.1, 0.14, 0.04, GLD);
            // Whiskers
            addBox(b, -0.28, 0.12, 0.14, 0.16, 0.03, 0.03, BLK);
            addBox(b, 0.28, 0.12, 0.14, 0.16, 0.03, 0.03, BLK);
            addEyes(b, 0.16, 0.185, 0.12, 0.09, BLK);
          }),
        },
        earL: { parent: "head", pivot: [-0.15, 0.34, 0], geo: buildGeo(function (b) { addBox(b, -0.02, 0.08, 0, 0.12, 0.16, 0.08, BLK); }) },
        earR: { parent: "head", pivot: [0.15, 0.34, 0], geo: buildGeo(function (b) { addBox(b, 0.02, 0.08, 0, 0.12, 0.16, 0.08, BLK); }) },
        tail: {
          pivot: [0, 0.24, -0.18],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.1, -0.14, 0.1, 0.14, 0.26, CRM);
            addBox(b, 0, 0.22, -0.22, 0.12, 0.16, 0.16, BRN);
          }),
        },
        legL: { pivot: [-0.12, 0.16, 0.02], geo: buildGeo(function (b) { addBox(b, 0, -0.08, 0.03, 0.12, 0.16, 0.18, BRN); }) },
        legR: { pivot: [0.12, 0.16, 0.02], geo: buildGeo(function (b) { addBox(b, 0, -0.08, 0.03, 0.12, 0.16, 0.18, BRN); }) },
      };
    },

    cubone: function () {
      const BRN = 0xb88c5c;
      const BRN2 = 0x987044;
      const CRM = 0xf4e4c4;
      const BONE = 0xf6f4ee;
      return {
        body: {
          pivot: [0, 0.36, 0],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0, 0, 0.4, 0.42, 0.36, BRN);
            addBox(b, 0, -0.02, 0.185, 0.3, 0.32, 0.03, CRM);
            addBox(b, -0.25, 0.06, 0.08, 0.1, 0.12, 0.16, BRN2);
            // Right arm holding white bone club!
            addBox(b, 0.25, 0.06, 0.1, 0.1, 0.12, 0.18, BRN2);
            addBox(b, 0.3, 0.16, 0.22, 0.08, 0.38, 0.08, BONE);
            addBox(b, 0.3, 0.36, 0.22, 0.14, 0.08, 0.1, BONE);
          }),
        },
        head: {
          pivot: [0, 0.6, 0.04],
          geo: buildGeo(function (b) {
            // Iconic white skull helmet
            addBox(b, 0, 0.18, 0, 0.44, 0.36, 0.42, BONE);
            addBox(b, 0, 0.12, 0.26, 0.32, 0.18, 0.16, BONE);
            addBox(b, -0.14, 0.4, -0.1, 0.1, 0.14, 0.12, BONE);
            addBox(b, 0.14, 0.4, -0.1, 0.1, 0.14, 0.12, BONE);
            addEyes(b, 0.2, 0.215, 0.13, 0.085, 0x222228);
          }),
        },
        tail: { pivot: [0, 0.22, -0.2], geo: buildGeo(function (b) { addBox(b, 0, 0, -0.12, 0.14, 0.14, 0.26, BRN2); }) },
        legL: { pivot: [-0.13, 0.16, 0.02], geo: buildGeo(function (b) { addBox(b, 0, -0.08, 0.03, 0.13, 0.16, 0.18, BRN2); }) },
        legR: { pivot: [0.13, 0.16, 0.02], geo: buildGeo(function (b) { addBox(b, 0, -0.08, 0.03, 0.13, 0.16, 0.18, BRN2); }) },
      };
    },

    poliwag: function () {
      const BLU = 0x5094dc;
      const BLU2 = 0x3c78bc;
      const WHT = 0xf6f8fc;
      const DRK = 0x24344c;
      const PNK = 0xf4a4b4;
      return {
        body: {
          pivot: [0, 0.34, 0],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0, 0, 0.48, 0.46, 0.46, BLU);
            // Iconic white belly with dark spiral swirl!
            addBox(b, 0, -0.04, 0.235, 0.34, 0.3, 0.03, WHT);
            addBox(b, 0, -0.04, 0.252, 0.2, 0.04, 0.015, DRK);
            addBox(b, 0.08, -0.08, 0.252, 0.04, 0.12, 0.015, DRK);
            addBox(b, -0.08, 0.0, 0.252, 0.04, 0.1, 0.015, DRK);
            addBox(b, 0, 0.12, 0.24, 0.12, 0.07, 0.04, PNK);
            addEyes(b, 0.22, 0.21, 0.14, 0.11, DRK);
          }),
        },
        tail: {
          pivot: [0, 0.24, -0.24],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0, -0.2, 0.06, 0.24, 0.42, WHT);
            addBox(b, 0, 0, -0.18, 0.08, 0.08, 0.36, BLU2);
          }),
        },
        legL: { pivot: [-0.14, 0.1, 0.04], geo: buildGeo(function (b) { addBox(b, 0, -0.05, 0.04, 0.12, 0.1, 0.2, BLU2); }) },
        legR: { pivot: [0.14, 0.1, 0.04], geo: buildGeo(function (b) { addBox(b, 0, -0.05, 0.04, 0.12, 0.1, 0.2, BLU2); }) },
      };
    },

    horsea: function () {
      const BLU = 0x64bce8;
      const BLU2 = 0x4698c8;
      const CRM = 0xf4e8b8;
      return {
        body: {
          pivot: [0, 0.42, 0],
          geo: buildGeo(function (b) {
            // Upright seahorse torso + cream belly ridges + curled tail
            addBox(b, 0, 0.04, 0, 0.24, 0.36, 0.24, BLU);
            addBox(b, 0, 0.04, 0.125, 0.18, 0.3, 0.03, CRM);
            addBox(b, 0, -0.18, -0.06, 0.18, 0.18, 0.22, BLU2);
            addBox(b, 0, -0.16, 0.06, 0.14, 0.14, 0.12, BLU);
          }),
        },
        head: {
          pivot: [0, 0.64, 0.02],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.12, 0, 0.28, 0.26, 0.28, BLU);
            // Iconic tubular snout
            addBox(b, 0, 0.1, 0.22, 0.1, 0.1, 0.2, BLU);
            addBox(b, -0.16, 0.2, -0.04, 0.08, 0.12, 0.12, BLU2);
            addBox(b, 0.16, 0.2, -0.04, 0.08, 0.12, 0.12, BLU2);
            addEyes(b, 0.15, 0.145, 0.1, 0.08, 0xc82828);
          }),
        },
        tail: {
          pivot: [0, 0.44, -0.14],
          geo: buildGeo(function (b) {
            // Fluttering dorsal fin
            addBox(b, 0, 0.02, -0.1, 0.05, 0.24, 0.2, CRM);
          }),
        },
      };
    },

    // --- Iconic Team Rocket Pokémon Official-Accuracy Models ---
    // Wobbuffet (#202): tall blue punching-bag body, squinty >< eyes, wavy mouth, saluting arm & black tail with eyes!
    p202: function () {
      const BLU = 0x4ca8e8;
      const BLU2 = 0x3688c8;
      const BLK = 0x1e2028;
      const WHT = 0xffffff;
      return {
        body: {
          pivot: [0, 0.48, 0],
          geo: buildGeo(function (b) {
            // Plump upright teardrop/pillar blue body + rounded base
            addBox(b, 0, -0.16, 0, 0.46, 0.44, 0.42, BLU);
            addBox(b, 0, 0.22, 0, 0.36, 0.4, 0.34, BLU);
            addBox(b, 0, 0.44, 0, 0.28, 0.14, 0.28, BLU2);
            // Iconic > < squinting eyes
            addBox(b, -0.11, 0.28, 0.175, 0.1, 0.035, 0.02, BLK);
            addBox(b, 0.11, 0.28, 0.175, 0.1, 0.035, 0.02, BLK);
            // Wavy jagged grin
            addBox(b, 0, 0.14, 0.175, 0.24, 0.04, 0.02, BLK);
            addBox(b, -0.06, 0.16, 0.175, 0.06, 0.03, 0.02, BLK);
            addBox(b, 0.06, 0.16, 0.175, 0.06, 0.03, 0.02, BLK);
            // Left hanging flipper arm
            addBox(b, -0.28, 0.02, 0.04, 0.12, 0.32, 0.14, BLU2);
          }),
        },
        wingR: {
          pivot: [0.24, 0.62, 0.08],
          geo: buildGeo(function (b) {
            // Iconic saluting right arm raised to forehead!
            addBox(b, 0.04, 0.14, 0.04, 0.12, 0.3, 0.12, BLU2);
          }),
        },
        tail: {
          pivot: [0, 0.18, -0.22],
          geo: buildGeo(function (b) {
            // Iconic black tail with two staring white eyes!
            addBox(b, 0, 0.04, -0.14, 0.18, 0.18, 0.28, BLK);
            addBox(b, -0.045, 0.06, -0.285, 0.055, 0.06, 0.02, WHT);
            addBox(b, 0.045, 0.06, -0.285, 0.055, 0.06, 0.02, WHT);
            addBox(b, -0.045, 0.06, -0.295, 0.025, 0.025, 0.01, BLK);
            addBox(b, 0.045, 0.06, -0.295, 0.025, 0.025, 0.01, BLK);
          }),
        },
        legL: { pivot: [-0.14, 0.08, 0.06], geo: buildGeo(function (b) { addBox(b, 0, -0.04, 0.04, 0.14, 0.08, 0.2, BLU2); }) },
        legR: { pivot: [0.14, 0.08, 0.06], geo: buildGeo(function (b) { addBox(b, 0, -0.04, 0.04, 0.14, 0.08, 0.2, BLU2); }) },
      };
    },

    // Ekans (#23): coiled purple serpent with yellow belly/neck ring and rattle tail
    p23: function () {
      const PRP = 0x8c54a8;
      const PRP2 = 0x6c3c88;
      const YEL = 0xf4d44c;
      const BLK = 0x222228;
      return {
        body: {
          pivot: [0, 0.16, 0],
          geo: buildGeo(function (b) {
            // Coiled snake base
            addBox(b, 0, -0.06, 0, 0.56, 0.16, 0.54, PRP);
            addBox(b, 0, -0.1, 0.265, 0.42, 0.08, 0.03, YEL);
            addBox(b, 0, 0.12, 0.04, 0.24, 0.24, 0.24, PRP2);
            // Iconic yellow neck ring
            addBox(b, 0, 0.2, 0.04, 0.26, 0.07, 0.26, YEL);
          }),
        },
        head: {
          pivot: [0, 0.42, 0.08],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.1, 0.04, 0.3, 0.22, 0.34, PRP);
            addBox(b, 0, 0.01, 0.06, 0.26, 0.06, 0.32, YEL);
            addEyes(b, 0.13, 0.215, 0.09, 0.08, YEL);
            addBox(b, -0.09, 0.13, 0.225, 0.025, 0.06, 0.015, BLK);
            addBox(b, 0.09, 0.13, 0.225, 0.025, 0.06, 0.015, BLK);
          }),
        },
        tail: {
          pivot: [0, 0.14, -0.26],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.06, -0.12, 0.12, 0.12, 0.24, YEL);
            addBox(b, 0, 0.14, -0.22, 0.09, 0.14, 0.1, YEL);
          }),
        },
      };
    },

    // Arbok (#24): tall purple cobra with wide flared hood & fierce eyespot pattern!
    p24: function () {
      const PRP = 0x8454a8;
      const PRP2 = 0x643888;
      const YEL = 0xf4d44c;
      const RED = 0xe8383c;
      const BLK = 0x1e1e26;
      return {
        body: {
          pivot: [0, 0.46, 0],
          geo: buildGeo(function (b) {
            // Coiled cobra base + rising torso
            addBox(b, 0, -0.34, -0.04, 0.66, 0.2, 0.62, PRP2);
            addBox(b, 0, 0.04, 0.04, 0.3, 0.58, 0.28, PRP);
            // Wide iconic flared cobra hood!
            addBox(b, 0, 0.26, 0.04, 0.72, 0.56, 0.14, PRP);
            // Fierce red/yellow/black eyespot pattern on hood
            addBox(b, -0.18, 0.34, 0.118, 0.18, 0.14, 0.02, RED);
            addBox(b, 0.18, 0.34, 0.118, 0.18, 0.14, 0.02, RED);
            addBox(b, -0.18, 0.34, 0.128, 0.1, 0.07, 0.015, YEL);
            addBox(b, 0.18, 0.34, 0.128, 0.1, 0.07, 0.015, YEL);
            addBox(b, -0.18, 0.34, 0.135, 0.04, 0.04, 0.01, BLK);
            addBox(b, 0.18, 0.34, 0.135, 0.04, 0.04, 0.01, BLK);
            addBox(b, 0, 0.14, 0.118, 0.36, 0.08, 0.02, BLK);
          }),
        },
        head: {
          pivot: [0, 1.04, 0.06],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.1, 0.08, 0.34, 0.24, 0.4, PRP);
            addEyes(b, 0.14, 0.285, 0.1, 0.075, YEL);
            addBox(b, -0.08, 0.02, 0.285, 0.04, 0.08, 0.02, 0xffffff);
            addBox(b, 0.08, 0.02, 0.285, 0.04, 0.08, 0.02, 0xffffff);
          }),
        },
        tail: {
          pivot: [0, 0.14, -0.32],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.02, -0.22, 0.18, 0.14, 0.42, PRP2);
          }),
        },
      };
    },

    // Koffing (#109): floating purple gas sphere with crater vents, fanged grin & yellow skull-and-crossbones!
    p109: function () {
      const PRP = 0x8e68a8;
      const PRP2 = 0x6e4c88;
      const CRM = 0xf4e488;
      const PNK = 0xd85478;
      const WHT = 0xffffff;
      const BLK = 0x222228;
      return {
        body: {
          pivot: [0, 0.56, 0],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0, 0, 0.54, 0.54, 0.54, PRP);
            // Protruding gas crater vents
            addBox(b, -0.3, 0.18, 0.06, 0.12, 0.14, 0.14, PRP2);
            addBox(b, 0.3, -0.12, 0.06, 0.12, 0.14, 0.14, PRP2);
            addBox(b, 0.08, 0.3, -0.1, 0.14, 0.12, 0.14, PRP2);
            addBox(b, -0.12, -0.3, -0.08, 0.14, 0.12, 0.14, PRP2);
            // Cheerful wide eyes + fanged grin
            addBox(b, -0.13, 0.12, 0.275, 0.12, 0.09, 0.02, WHT);
            addBox(b, 0.13, 0.12, 0.275, 0.12, 0.09, 0.02, WHT);
            addBox(b, -0.13, 0.12, 0.285, 0.04, 0.04, 0.015, BLK);
            addBox(b, 0.13, 0.12, 0.285, 0.04, 0.04, 0.015, BLK);
            addBox(b, 0, 0.0, 0.275, 0.26, 0.08, 0.02, PNK);
            addBox(b, -0.08, 0.03, 0.285, 0.04, 0.05, 0.015, WHT);
            addBox(b, 0.08, 0.03, 0.285, 0.04, 0.05, 0.015, WHT);
            // Iconic yellow skull-and-crossbones badge on lower belly!
            addBox(b, 0, -0.12, 0.275, 0.12, 0.1, 0.02, CRM);
            addBox(b, 0, -0.2, 0.275, 0.22, 0.04, 0.02, CRM);
          }),
        },
      };
    },

    // Weezing (#110): twin connected floating purple gas spheres with skull markings & vents!
    p110: function () {
      const PRP = 0x8662a4;
      const PRP2 = 0x684684;
      const CRM = 0xf4e488;
      const WHT = 0xffffff;
      const BLK = 0x222228;
      return {
        body: {
          pivot: [0, 0.62, 0],
          geo: buildGeo(function (b) {
            // Main larger sphere
            addBox(b, -0.14, 0.06, 0, 0.54, 0.54, 0.52, PRP);
            addBox(b, -0.44, 0.22, 0, 0.12, 0.14, 0.14, PRP2);
            addBox(b, -0.14, 0.36, -0.06, 0.14, 0.12, 0.14, PRP2);
            // Angry eyes + frown + skull mark
            addBox(b, -0.26, 0.18, 0.265, 0.11, 0.08, 0.02, WHT);
            addBox(b, -0.02, 0.18, 0.265, 0.11, 0.08, 0.02, WHT);
            addBox(b, -0.26, 0.18, 0.275, 0.04, 0.04, 0.015, BLK);
            addBox(b, -0.02, 0.18, 0.275, 0.04, 0.04, 0.015, BLK);
            addBox(b, -0.14, 0.04, 0.265, 0.24, 0.06, 0.02, BLK);
            addBox(b, -0.14, -0.1, 0.265, 0.16, 0.12, 0.02, CRM);
            // Connecting tube + secondary smaller sphere
            addBox(b, 0.18, -0.04, 0, 0.22, 0.14, 0.14, PRP2);
            addBox(b, 0.38, -0.06, 0.04, 0.38, 0.38, 0.38, PRP);
            addBox(b, 0.3, 0.04, 0.235, 0.08, 0.06, 0.02, WHT);
            addBox(b, 0.46, 0.04, 0.235, 0.08, 0.06, 0.02, WHT);
            addBox(b, 0.38, -0.1, 0.235, 0.14, 0.08, 0.02, CRM);
          }),
        },
      };
    },

    // Victreebel (#71): yellow pitcher-plant body with green leaf lid, wide pink mouth & fangs!
    p71: function () {
      const YEL = 0xe8cc38;
      const YEL2 = 0xc8ac24;
      const GRN = 0x4ca83c;
      const GRN2 = 0x347c28;
      const PNK = 0xe05c78;
      const WHT = 0xffffff;
      return {
        body: {
          pivot: [0, 0.56, 0],
          geo: buildGeo(function (b) {
            // Plump pitcher body with green spots
            addBox(b, 0, -0.04, 0, 0.5, 0.58, 0.48, YEL);
            addBox(b, -0.255, -0.08, 0.06, 0.03, 0.14, 0.14, GRN2);
            addBox(b, 0.255, 0.04, -0.04, 0.03, 0.12, 0.12, GRN2);
            // Wide gaping pink pitcher mouth + fangs
            addBox(b, 0, 0.26, 0.06, 0.54, 0.18, 0.5, PNK);
            addBox(b, -0.16, 0.24, 0.315, 0.06, 0.09, 0.03, WHT);
            addBox(b, 0.16, 0.24, 0.315, 0.06, 0.09, 0.03, WHT);
            // Eyes below rim
            addEyes(b, 0.1, 0.245, 0.15, 0.085, 0x222228);
            // Side green leaves
            addBox(b, -0.34, 0.04, 0, 0.22, 0.12, 0.24, GRN);
            addBox(b, 0.34, 0.04, 0, 0.22, 0.12, 0.24, GRN);
            // Iconic hinged green leaf lid & vine on top!
            addBox(b, 0, 0.42, -0.04, 0.52, 0.08, 0.48, GRN);
            addBox(b, 0, 0.52, -0.22, 0.08, 0.22, 0.08, GRN2);
            addBox(b, 0, -0.36, 0, 0.26, 0.12, 0.26, YEL2);
          }),
        },
      };
    },

    // Cacnea (#331): round spiky green cactus with yellow flower crown & dark arms!
    p331: function () {
      const GRN = 0x54b848;
      const GRN2 = 0x388834;
      const YEL = 0xf8d838;
      const BLK = 0x1e2420;
      return {
        body: {
          pivot: [0, 0.34, 0],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0, 0, 0.46, 0.44, 0.46, GRN);
            // Dark green vertical cactus ribs
            addBox(b, -0.14, 0, 0.235, 0.04, 0.42, 0.02, GRN2);
            addBox(b, 0.14, 0, 0.235, 0.04, 0.42, 0.02, GRN2);
            // Iconic yellow crown flower on top!
            addBox(b, 0, 0.28, 0, 0.28, 0.14, 0.28, YEL);
            addBox(b, 0, 0.36, 0, 0.14, 0.08, 0.14, YEL);
            // Cute black diamond eyes & zigzag mouth
            addBox(b, -0.11, 0.06, 0.235, 0.08, 0.09, 0.02, BLK);
            addBox(b, 0.11, 0.06, 0.235, 0.08, 0.09, 0.02, BLK);
            addBox(b, 0, -0.08, 0.235, 0.2, 0.05, 0.02, BLK);
            // Spiky cactus arms
            addBox(b, -0.32, 0.04, 0.04, 0.18, 0.14, 0.16, GRN2);
            addBox(b, 0.32, 0.04, 0.04, 0.18, 0.14, 0.16, GRN2);
          }),
        },
        legL: { pivot: [-0.14, 0.1, 0.02], geo: buildGeo(function (b) { addBox(b, 0, -0.05, 0.02, 0.14, 0.1, 0.16, GRN2); }) },
        legR: { pivot: [0.14, 0.1, 0.02], geo: buildGeo(function (b) { addBox(b, 0, -0.05, 0.02, 0.14, 0.1, 0.16, GRN2); }) },
      };
    },

    // Seviper (#336): coiled black fang-viper with yellow hexagonal scales, purple stripes & red blade tail!
    p336: function () {
      const BLK = 0x262430;
      const YEL = 0xf4d03c;
      const PRP = 0x7c44a8;
      const RED = 0xe82c38;
      return {
        body: {
          pivot: [0, 0.22, 0],
          geo: buildGeo(function (b) {
            // Coiled dark viper body with yellow scales & purple accents
            addBox(b, 0, -0.1, 0, 0.62, 0.2, 0.58, BLK);
            addBox(b, -0.22, -0.08, 0.295, 0.14, 0.12, 0.02, YEL);
            addBox(b, 0.22, -0.08, 0.295, 0.14, 0.12, 0.02, YEL);
            addBox(b, 0, -0.08, 0.295, 0.14, 0.1, 0.02, PRP);
            addBox(b, 0, 0.18, 0.06, 0.28, 0.36, 0.28, BLK);
            addBox(b, 0, 0.2, 0.205, 0.14, 0.14, 0.02, YEL);
          }),
        },
        head: {
          pivot: [0, 0.56, 0.1],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.12, 0.06, 0.36, 0.26, 0.42, BLK);
            addBox(b, 0, 0.22, 0.08, 0.38, 0.06, 0.28, PRP);
            addEyes(b, 0.15, 0.275, 0.11, 0.085, RED);
            // Signature long red fangs!
            addBox(b, -0.1, -0.04, 0.26, 0.045, 0.14, 0.045, RED);
            addBox(b, 0.1, -0.04, 0.26, 0.045, 0.14, 0.045, RED);
          }),
        },
        tail: {
          pivot: [0, 0.22, -0.3],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.06, -0.18, 0.14, 0.14, 0.34, BLK);
            // Iconic crimson blade-tipped tail!
            addBox(b, 0, 0.14, -0.44, 0.06, 0.22, 0.32, RED);
          }),
        },
      };
    },

    // Dustox (#269): purple moth body, big olive-green wings with red-and-yellow eye spots & yellow antennae!
    p269: function () {
      const PRP = 0x7a5498;
      const GRN = 0x6ca444;
      const GRN2 = 0x4e7c30;
      const RED = 0xe84448;
      const YEL = 0xf4d84c;
      return {
        body: {
          pivot: [0, 0.54, 0],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0, 0, 0.28, 0.38, 0.32, PRP);
            addBox(b, -0.09, 0.28, 0.08, 0.08, 0.2, 0.04, YEL);
            addBox(b, 0.09, 0.28, 0.08, 0.08, 0.2, 0.04, YEL);
            addEyes(b, 0.08, 0.165, 0.09, 0.1, YEL);
          }),
        },
        wingL: {
          pivot: [-0.14, 0.56, -0.04],
          geo: buildGeo(function (b) {
            addBox(b, -0.32, 0.12, 0, 0.56, 0.34, 0.05, GRN);
            addBox(b, -0.26, -0.16, 0, 0.42, 0.24, 0.05, GRN2);
            addBox(b, -0.38, 0.16, 0.03, 0.14, 0.14, 0.02, RED);
            addBox(b, -0.22, -0.14, 0.03, 0.1, 0.1, 0.02, YEL);
          }),
        },
        wingR: {
          pivot: [0.14, 0.56, -0.04],
          geo: buildGeo(function (b) {
            addBox(b, 0.32, 0.12, 0, 0.56, 0.34, 0.05, GRN);
            addBox(b, 0.26, -0.16, 0, 0.42, 0.24, 0.05, GRN2);
            addBox(b, 0.38, 0.16, 0.03, 0.14, 0.14, 0.02, RED);
            addBox(b, 0.22, -0.14, 0.03, 0.1, 0.1, 0.02, YEL);
          }),
        },
      };
    },

    // --- Priority Official-Accuracy Models (Arcanine, Jynx, Machamp, Wartortle, Machoke, Electabuzz, Charmeleon) ---

    // Charmeleon (#5): crimson-red reptile, swept-back head horn, cream belly, sharp white claws & glowing flame tail!
    p5: function () {
      const RED = 0xdc3424;
      const RED2 = 0xb42418;
      const CRM = 0xf8e29c;
      const WHT = 0xf8f8f6;
      const BLK = 0x1e2028;
      return {
        body: {
          pivot: [0, 0.46, 0],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0, 0, 0.44, 0.52, 0.38, RED);
            addBox(b, 0, -0.02, 0.195, 0.32, 0.42, 0.03, CRM);
            // Muscular arms with sharp white claws
            addBox(b, -0.28, 0.08, 0.12, 0.12, 0.14, 0.28, RED2);
            addBox(b, 0.28, 0.08, 0.12, 0.12, 0.14, 0.28, RED2);
            addBox(b, -0.28, 0.05, 0.28, 0.1, 0.05, 0.08, WHT);
            addBox(b, 0.28, 0.05, 0.28, 0.1, 0.05, 0.08, WHT);
          }),
        },
        head: {
          pivot: [0, 0.74, 0.06],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.18, 0.02, 0.38, 0.32, 0.4, RED);
            // Reptilian snout + pale lower jaw
            addBox(b, 0, 0.12, 0.28, 0.26, 0.16, 0.2, RED);
            addBox(b, 0, 0.05, 0.24, 0.24, 0.06, 0.18, CRM);
            // Iconic swept-back skull horn!
            addBox(b, 0, 0.32, -0.24, 0.14, 0.16, 0.28, RED2);
            addBox(b, 0, 0.36, -0.36, 0.1, 0.1, 0.14, RED2);
            // Fierce slanted teal-green/dark eyes
            addBox(b, -0.14, 0.22, 0.225, 0.11, 0.08, 0.02, WHT);
            addBox(b, 0.14, 0.22, 0.225, 0.11, 0.08, 0.02, WHT);
            addBox(b, -0.13, 0.21, 0.236, 0.05, 0.06, 0.015, BLK);
            addBox(b, 0.13, 0.21, 0.236, 0.05, 0.06, 0.015, BLK);
            addBox(b, -0.14, 0.26, 0.23, 0.12, 0.03, 0.02, RED2);
            addBox(b, 0.14, 0.26, 0.23, 0.12, 0.03, 0.02, RED2);
          }),
        },
        tail: {
          pivot: [0, 0.28, -0.2],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.02, -0.2, 0.18, 0.16, 0.42, RED);
            addBox(b, 0, 0.08, -0.46, 0.13, 0.13, 0.24, RED2);
          }),
        },
        flame: {
          parent: "tail",
          pivot: [0, 0.22, -0.58],
          glow: true,
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.08, 0, 0.18, 0.26, 0.18, 0xff5a18);
            addBox(b, 0, 0.14, 0, 0.11, 0.18, 0.11, 0xffe44c);
          }),
        },
        legL: {
          pivot: [-0.15, 0.22, 0.02],
          geo: buildGeo(function (b) {
            addBox(b, 0, -0.1, 0.02, 0.15, 0.22, 0.2, RED2);
            addBox(b, 0, -0.19, 0.14, 0.12, 0.05, 0.08, WHT);
          }),
        },
        legR: {
          pivot: [0.15, 0.22, 0.02],
          geo: buildGeo(function (b) {
            addBox(b, 0, -0.1, 0.02, 0.15, 0.22, 0.2, RED2);
            addBox(b, 0, -0.19, 0.14, 0.12, 0.05, 0.08, WHT);
          }),
        },
      };
    },

    // Wartortle (#8): indigo-blue turtle, feathery white-tipped wing ears, fluffy wave tail & brown shell with white rim!
    p8: function () {
      const BLU = 0x5c8cd8;
      const BLU2 = 0x4470bc;
      const SHL = 0x9c562c;
      const SHL2 = 0x7c401e;
      const CRM = 0xf6e6b4;
      const WHT = 0xf4f6fc;
      const WHT2 = 0xdce8f8;
      return {
        body: {
          pivot: [0, 0.42, 0],
          geo: buildGeo(function (b) {
            // Rounded turtle shell (brown back, white rim, cream plastron belly)
            addBox(b, 0, 0.02, -0.04, 0.5, 0.5, 0.42, BLU);
            addBox(b, 0, 0.02, 0.175, 0.42, 0.44, 0.04, CRM);
            addBox(b, 0, 0.02, -0.24, 0.54, 0.54, 0.18, SHL);
            addBox(b, 0, 0.02, -0.34, 0.42, 0.42, 0.08, SHL2);
            addBox(b, 0, 0.02, -0.15, 0.56, 0.56, 0.06, WHT);
            // Arms with small white claws
            addBox(b, -0.3, 0.06, 0.12, 0.13, 0.15, 0.26, BLU2);
            addBox(b, 0.3, 0.06, 0.12, 0.13, 0.15, 0.26, BLU2);
            addBox(b, -0.3, 0.04, 0.26, 0.09, 0.05, 0.06, WHT);
            addBox(b, 0.3, 0.04, 0.26, 0.09, 0.05, 0.06, WHT);
          }),
        },
        head: {
          pivot: [0, 0.72, 0.08],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.16, 0, 0.4, 0.34, 0.38, BLU);
            addBox(b, 0, 0.09, 0.2, 0.26, 0.12, 0.1, BLU);
            addEyes(b, 0.19, 0.195, 0.12, 0.09, 0x8c2824);
          }),
        },
        earL: {
          parent: "head",
          pivot: [-0.2, 0.24, -0.02],
          geo: buildGeo(function (b) {
            // Iconic feathery wing-like white-tipped ear!
            addBox(b, -0.12, 0.06, -0.1, 0.22, 0.14, 0.22, WHT2);
            addBox(b, -0.22, 0.12, -0.2, 0.16, 0.12, 0.18, WHT);
          }),
        },
        earR: {
          parent: "head",
          pivot: [0.2, 0.24, -0.02],
          geo: buildGeo(function (b) {
            addBox(b, 0.12, 0.06, -0.1, 0.22, 0.14, 0.22, WHT2);
            addBox(b, 0.22, 0.12, -0.2, 0.16, 0.12, 0.18, WHT);
          }),
        },
        tail: {
          pivot: [0, 0.24, -0.32],
          geo: buildGeo(function (b) {
            // Iconic fluffy curled white-and-blue wave tail!
            addBox(b, 0, 0.08, -0.16, 0.22, 0.26, 0.3, WHT2);
            addBox(b, 0, 0.26, -0.28, 0.28, 0.34, 0.28, WHT);
            addBox(b, 0, 0.38, -0.18, 0.22, 0.18, 0.18, WHT);
          }),
        },
        legL: {
          pivot: [-0.16, 0.18, 0.04],
          geo: buildGeo(function (b) {
            addBox(b, 0, -0.09, 0.02, 0.16, 0.18, 0.22, BLU2);
            addBox(b, 0, -0.16, 0.14, 0.12, 0.05, 0.06, WHT);
          }),
        },
        legR: {
          pivot: [0.16, 0.18, 0.04],
          geo: buildGeo(function (b) {
            addBox(b, 0, -0.09, 0.02, 0.16, 0.18, 0.22, BLU2);
            addBox(b, 0, -0.16, 0.14, 0.12, 0.05, 0.06, WHT);
          }),
        },
      };
    },

    // Arcanine (#59): regal orange-and-black tiger-striped canine, huge fluffy cream mane, ankle tufts & cream tail!
    p59: function () {
      const ORG = 0xf07828;
      const ORG2 = 0xd26018;
      const CRM = 0xfaf0d8;
      const CRM2 = 0xe8d8b4;
      const BLK = 0x222026;
      return {
        body: {
          pivot: [0, 0.62, 0],
          geo: buildGeo(function (b) {
            // Strong athletic canine torso
            addBox(b, 0, 0.04, -0.06, 0.56, 0.48, 0.96, ORG);
            // Iconic black tiger stripes across back & flanks!
            addBox(b, 0, 0.285, -0.22, 0.52, 0.03, 0.1, BLK);
            addBox(b, 0, 0.285, 0.02, 0.52, 0.03, 0.1, BLK);
            addBox(b, -0.285, 0.08, -0.22, 0.03, 0.24, 0.1, BLK);
            addBox(b, 0.285, 0.08, -0.22, 0.03, 0.24, 0.1, BLK);
            addBox(b, -0.285, 0.08, 0.02, 0.03, 0.24, 0.1, BLK);
            addBox(b, 0.285, 0.08, 0.02, 0.03, 0.24, 0.1, BLK);
            // Huge luxurious cream chest & shoulder mane!
            addBox(b, 0, 0.14, 0.42, 0.72, 0.62, 0.4, CRM);
            addBox(b, 0, -0.16, 0.48, 0.48, 0.22, 0.26, CRM2);
            addBox(b, 0, 0.36, 0.24, 0.58, 0.22, 0.34, CRM);
          }),
        },
        head: {
          pivot: [0, 0.96, 0.5],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.18, 0.08, 0.44, 0.38, 0.44, ORG);
            // Canine muzzle & black nose
            addBox(b, 0, 0.1, 0.36, 0.26, 0.2, 0.22, ORG);
            addBox(b, 0, 0.18, 0.48, 0.12, 0.08, 0.04, BLK);
            // Fluffy cream forehead crest & cheek ruffs!
            addBox(b, 0, 0.42, 0.02, 0.36, 0.2, 0.44, CRM);
            addBox(b, -0.26, 0.12, 0.04, 0.12, 0.24, 0.24, CRM);
            addBox(b, 0.26, 0.12, 0.04, 0.12, 0.24, 0.24, CRM);
            // Forehead black stripe + determined eyes
            addBox(b, 0, 0.3, 0.305, 0.08, 0.1, 0.02, BLK);
            addEyes(b, 0.22, 0.305, 0.14, 0.09, BLK);
          }),
        },
        earL: {
          parent: "head",
          pivot: [-0.18, 0.36, 0.02],
          geo: buildGeo(function (b) {
            addBox(b, -0.04, 0.1, 0, 0.12, 0.2, 0.12, ORG2);
            addBox(b, -0.04, 0.08, 0.055, 0.07, 0.12, 0.02, BLK);
          }),
        },
        earR: {
          parent: "head",
          pivot: [0.18, 0.36, 0.02],
          geo: buildGeo(function (b) {
            addBox(b, 0.04, 0.1, 0, 0.12, 0.2, 0.12, ORG2);
            addBox(b, 0.04, 0.08, 0.055, 0.07, 0.12, 0.02, BLK);
          }),
        },
        tail: {
          pivot: [0, 0.72, -0.54],
          geo: buildGeo(function (b) {
            // Lush flowing fluffy cream tail!
            addBox(b, 0, 0.14, -0.2, 0.32, 0.32, 0.44, CRM);
            addBox(b, 0, 0.32, -0.44, 0.36, 0.36, 0.38, CRM);
            addBox(b, 0, 0.44, -0.62, 0.24, 0.24, 0.24, CRM2);
          }),
        },
        legFL: {
          pivot: [-0.2, 0.44, 0.3],
          geo: buildGeo(function (b) {
            addBox(b, 0, -0.22, 0, 0.16, 0.44, 0.16, ORG2);
            addBox(b, 0, -0.12, 0.085, 0.14, 0.06, 0.02, BLK);
            addBox(b, 0, -0.34, -0.06, 0.2, 0.14, 0.22, CRM);
          }),
        },
        legFR: {
          pivot: [0.2, 0.44, 0.3],
          geo: buildGeo(function (b) {
            addBox(b, 0, -0.22, 0, 0.16, 0.44, 0.16, ORG2);
            addBox(b, 0, -0.12, 0.085, 0.14, 0.06, 0.02, BLK);
            addBox(b, 0, -0.34, -0.06, 0.2, 0.14, 0.22, CRM);
          }),
        },
        legBL: {
          pivot: [-0.2, 0.44, -0.36],
          geo: buildGeo(function (b) {
            addBox(b, 0, -0.22, 0, 0.16, 0.44, 0.18, ORG2);
            addBox(b, 0, -0.12, -0.095, 0.14, 0.06, 0.02, BLK);
            addBox(b, 0, -0.34, -0.06, 0.2, 0.14, 0.22, CRM);
          }),
        },
        legBR: {
          pivot: [0.2, 0.44, -0.36],
          geo: buildGeo(function (b) {
            addBox(b, 0, -0.22, 0, 0.16, 0.44, 0.18, ORG2);
            addBox(b, 0, -0.12, -0.095, 0.14, 0.06, 0.02, BLK);
            addBox(b, 0, -0.34, -0.06, 0.2, 0.14, 0.22, CRM);
          }),
        },
      };
    },

    // Machoke (#67): muscular blue-gray wrestler, red arm/leg power stripes, 3 head crests & gold championship belt!
    p67: function () {
      const BLU = 0x828cb8;
      const BLU2 = 0x66709c;
      const RED = 0xd8343c;
      const BLK = 0x242630;
      const GLD = 0xf4cc3c;
      const TAN = 0xb8a074;
      const WHT = 0xffffff;
      return {
        body: {
          pivot: [0, 0.68, 0],
          geo: buildGeo(function (b) {
            // Broad muscular chest & sculpted abs
            addBox(b, 0, 0.16, 0, 0.62, 0.44, 0.34, BLU);
            addBox(b, -0.14, 0.2, 0.175, 0.24, 0.18, 0.04, BLU2);
            addBox(b, 0.14, 0.2, 0.175, 0.24, 0.18, 0.04, BLU2);
            addBox(b, 0, -0.12, 0, 0.46, 0.2, 0.3, BLU2);
            // Black briefs + iconic gold championship power-save belt!
            addBox(b, 0, -0.28, 0, 0.5, 0.18, 0.32, BLK);
            addBox(b, 0, -0.19, 0, 0.54, 0.1, 0.35, GLD);
            addBox(b, 0, -0.19, 0.18, 0.16, 0.14, 0.04, RED);
            addBox(b, 0, -0.19, 0.195, 0.09, 0.09, 0.02, GLD);
          }),
        },
        head: {
          pivot: [0, 1.04, 0.04],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.18, 0, 0.36, 0.34, 0.36, BLU);
            addBox(b, 0, 0.1, 0.2, 0.26, 0.14, 0.12, BLU);
            // Three iconic head crest ridges
            addBox(b, 0, 0.4, -0.02, 0.07, 0.14, 0.34, TAN);
            addBox(b, -0.12, 0.38, -0.04, 0.06, 0.12, 0.28, TAN);
            addBox(b, 0.12, 0.38, -0.04, 0.06, 0.12, 0.28, TAN);
            // Fierce red eyes + fangs
            addBox(b, -0.11, 0.21, 0.185, 0.1, 0.07, 0.02, WHT);
            addBox(b, 0.11, 0.21, 0.185, 0.1, 0.07, 0.02, WHT);
            addBox(b, -0.1, 0.21, 0.196, 0.05, 0.05, 0.015, RED);
            addBox(b, 0.1, 0.21, 0.196, 0.05, 0.05, 0.015, RED);
          }),
        },
        wingL: {
          pivot: [-0.38, 0.94, 0],
          geo: buildGeo(function (b) {
            // Muscular arm with iconic red power stripe!
            addBox(b, -0.08, -0.12, 0.04, 0.22, 0.34, 0.22, BLU);
            addBox(b, -0.12, -0.34, 0.12, 0.2, 0.26, 0.22, BLU2);
            addBox(b, -0.225, -0.26, 0.1, 0.03, 0.34, 0.07, RED);
          }),
        },
        wingR: {
          pivot: [0.38, 0.94, 0],
          geo: buildGeo(function (b) {
            addBox(b, 0.08, -0.12, 0.04, 0.22, 0.34, 0.22, BLU);
            addBox(b, 0.12, -0.34, 0.12, 0.2, 0.26, 0.22, BLU2);
            addBox(b, 0.225, -0.26, 0.1, 0.03, 0.34, 0.07, RED);
          }),
        },
        legL: {
          pivot: [-0.16, 0.36, 0],
          geo: buildGeo(function (b) {
            addBox(b, 0, -0.18, 0, 0.2, 0.36, 0.22, BLU2);
            addBox(b, -0.105, -0.16, 0, 0.025, 0.24, 0.07, RED);
          }),
        },
        legR: {
          pivot: [0.16, 0.36, 0],
          geo: buildGeo(function (b) {
            addBox(b, 0, -0.18, 0, 0.2, 0.36, 0.22, BLU2);
            addBox(b, 0.105, -0.16, 0, 0.025, 0.24, 0.07, RED);
          }),
        },
      };
    },

    // Machamp (#68): massive four-armed muscular blue-gray body, 3 head crests, fierce red eyes & gold championship belt!
    p68: function () {
      const BLU = 0x7c9cb8;
      const BLU2 = 0x5f7e9c;
      const BLK = 0x242630;
      const GLD = 0xf4cc3c;
      const RED = 0xe03038;
      const TAN = 0xc4a874;
      const WHT = 0xffffff;
      return {
        body: {
          pivot: [0, 0.72, 0],
          geo: buildGeo(function (b) {
            // Massive broad muscular torso
            addBox(b, 0, 0.18, 0, 0.72, 0.48, 0.38, BLU);
            addBox(b, -0.17, 0.22, 0.195, 0.28, 0.2, 0.04, BLU2);
            addBox(b, 0.17, 0.22, 0.195, 0.28, 0.2, 0.04, BLU2);
            addBox(b, 0, -0.12, 0, 0.52, 0.22, 0.32, BLU2);
            // Black wrestler briefs + iconic gold championship belt!
            addBox(b, 0, -0.3, 0, 0.54, 0.18, 0.34, BLK);
            addBox(b, 0, -0.2, 0, 0.58, 0.11, 0.37, GLD);
            addBox(b, 0, -0.2, 0.19, 0.18, 0.15, 0.04, GLD);
            addBox(b, 0, -0.2, 0.205, 0.1, 0.09, 0.02, RED);
            // Lower pair of muscular arms (arms 3 & 4!)
            addBox(b, -0.44, -0.02, 0.06, 0.22, 0.2, 0.26, BLU2);
            addBox(b, -0.5, -0.16, 0.24, 0.2, 0.22, 0.24, BLU);
            addBox(b, 0.44, -0.02, 0.06, 0.22, 0.2, 0.26, BLU2);
            addBox(b, 0.5, -0.16, 0.24, 0.2, 0.22, 0.24, BLU);
          }),
        },
        head: {
          pivot: [0, 1.12, 0.04],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.18, 0, 0.38, 0.34, 0.36, BLU);
            // Prominent yellow-beige beak-like lips/mouth
            addBox(b, 0, 0.08, 0.21, 0.24, 0.12, 0.1, TAN);
            // Iconic three tan head crests!
            addBox(b, 0, 0.42, -0.02, 0.08, 0.16, 0.34, TAN);
            addBox(b, -0.14, 0.39, -0.04, 0.07, 0.13, 0.28, TAN);
            addBox(b, 0.14, 0.39, -0.04, 0.07, 0.13, 0.28, TAN);
            // Fierce red eyes
            addBox(b, -0.11, 0.22, 0.185, 0.1, 0.07, 0.02, WHT);
            addBox(b, 0.11, 0.22, 0.185, 0.1, 0.07, 0.02, WHT);
            addBox(b, -0.1, 0.22, 0.196, 0.055, 0.055, 0.015, RED);
            addBox(b, 0.1, 0.22, 0.196, 0.055, 0.055, 0.015, RED);
          }),
        },
        wingL: {
          pivot: [-0.42, 1.04, -0.04],
          geo: buildGeo(function (b) {
            // Upper-left muscular arm (arm 1) flexed high!
            addBox(b, -0.12, 0.1, 0, 0.24, 0.24, 0.22, BLU);
            addBox(b, -0.24, 0.3, 0.08, 0.22, 0.32, 0.22, BLU2);
          }),
        },
        wingR: {
          pivot: [0.42, 1.04, -0.04],
          geo: buildGeo(function (b) {
            // Upper-right muscular arm (arm 2) flexed high!
            addBox(b, 0.12, 0.1, 0, 0.24, 0.24, 0.22, BLU);
            addBox(b, 0.24, 0.3, 0.08, 0.22, 0.32, 0.22, BLU2);
          }),
        },
        legL: { pivot: [-0.18, 0.38, 0], geo: buildGeo(function (b) { addBox(b, 0, -0.19, 0, 0.22, 0.38, 0.24, BLU2); }) },
        legR: { pivot: [0.18, 0.38, 0], geo: buildGeo(function (b) { addBox(b, 0, -0.19, 0, 0.22, 0.38, 0.24, BLU2); }) },
      };
    },

    // Jynx (#124): long golden-blonde hair, purple face with big eyes & full pink lips, flowing red dress & purple bodice!
    p124: function () {
      const RED = 0xd82438;
      const RED2 = 0xb41c2e;
      const PRP = 0x5c3478;
      const PRP2 = 0x744696;
      const BLD = 0xf8dc68;
      const BLD2 = 0xe0be44;
      const PNK = 0xf4749c;
      const GLD = 0xf4cc44;
      const WHT = 0xffffff;
      const BLU = 0x3878d8;
      return {
        body: {
          pivot: [0, 0.56, 0],
          geo: buildGeo(function (b) {
            // Flowing flared red gown
            addBox(b, 0, -0.36, 0, 0.68, 0.36, 0.6, RED2);
            addBox(b, 0, -0.06, 0, 0.54, 0.3, 0.46, RED);
            // Iconic purple bodice + golden trim
            addBox(b, 0, 0.24, 0, 0.48, 0.32, 0.34, PRP2);
            addBox(b, 0, 0.08, 0, 0.5, 0.07, 0.38, GLD);
            addBox(b, 0, 0.4, 0, 0.34, 0.06, 0.26, GLD);
          }),
        },
        head: {
          pivot: [0, 0.98, 0.02],
          geo: buildGeo(function (b) {
            // Purple face
            addBox(b, 0, 0.18, 0.02, 0.36, 0.34, 0.34, PRP);
            // Large expressive eyes
            addBox(b, -0.09, 0.22, 0.195, 0.11, 0.1, 0.02, WHT);
            addBox(b, 0.09, 0.22, 0.195, 0.11, 0.1, 0.02, WHT);
            addBox(b, -0.09, 0.22, 0.206, 0.055, 0.06, 0.015, BLU);
            addBox(b, 0.09, 0.22, 0.206, 0.055, 0.06, 0.015, BLU);
            // Iconic full pink lips!
            addBox(b, 0, 0.09, 0.2, 0.2, 0.09, 0.05, PNK);
            // Long cascading golden-blonde hair & bangs!
            addBox(b, 0, 0.38, -0.02, 0.44, 0.14, 0.42, BLD);
            addBox(b, 0, 0.32, 0.19, 0.38, 0.08, 0.06, BLD);
            addBox(b, -0.24, 0.02, -0.02, 0.14, 0.72, 0.32, BLD);
            addBox(b, 0.24, 0.02, -0.02, 0.14, 0.72, 0.32, BLD);
            addBox(b, 0, -0.04, -0.22, 0.56, 0.78, 0.16, BLD2);
          }),
        },
        wingL: {
          pivot: [-0.3, 0.86, 0.04],
          geo: buildGeo(function (b) {
            addBox(b, -0.08, -0.06, 0.06, 0.18, 0.18, 0.18, RED);
            addBox(b, -0.14, -0.22, 0.18, 0.12, 0.12, 0.18, PRP);
          }),
        },
        wingR: {
          pivot: [0.3, 0.86, 0.04],
          geo: buildGeo(function (b) {
            addBox(b, 0.08, -0.06, 0.06, 0.18, 0.18, 0.18, RED);
            addBox(b, 0.14, -0.22, 0.18, 0.12, 0.12, 0.18, PRP);
          }),
        },
      };
    },

    // Electabuzz (#125): bright yellow muscular body, bold black lightning-bolt stripes, twin bulb antennae & striped tail!
    p125: function () {
      const YEL = 0xf8d028;
      const YEL2 = 0xdcb218;
      const BLK = 0x1e1e26;
      const WHT = 0xffffff;
      const RED = 0xd83030;
      return {
        body: {
          pivot: [0, 0.56, 0],
          geo: buildGeo(function (b) {
            // Broad muscular yellow torso
            addBox(b, 0, 0.04, 0, 0.56, 0.56, 0.42, YEL);
            // Iconic black lightning-bolt chest & back stripes!
            addBox(b, 0, 0.16, 0.215, 0.48, 0.08, 0.025, BLK);
            addBox(b, -0.1, 0.02, 0.215, 0.24, 0.08, 0.025, BLK);
            addBox(b, 0.1, -0.1, 0.215, 0.28, 0.08, 0.025, BLK);
            addBox(b, 0, 0.1, -0.215, 0.44, 0.1, 0.025, BLK);
            addBox(b, 0, -0.1, -0.215, 0.36, 0.09, 0.025, BLK);
          }),
        },
        head: {
          pivot: [0, 0.88, 0.02],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.18, 0, 0.44, 0.34, 0.38, YEL);
            // Spiky yellow forehead hair tuft
            addBox(b, 0, 0.38, 0.08, 0.18, 0.12, 0.16, YEL2);
            // Iconic twin black bulb-tipped antennae!
            addBox(b, -0.16, 0.42, -0.02, 0.06, 0.18, 0.06, BLK);
            addBox(b, 0.16, 0.42, -0.02, 0.06, 0.18, 0.06, BLK);
            addBox(b, -0.18, 0.54, -0.02, 0.11, 0.11, 0.11, BLK);
            addBox(b, 0.18, 0.54, -0.02, 0.11, 0.11, 0.11, BLK);
            // Cheek tiger stripes + fierce eyes & fangs
            addBox(b, -0.225, 0.14, 0.06, 0.025, 0.06, 0.16, BLK);
            addBox(b, 0.225, 0.14, 0.06, 0.025, 0.06, 0.16, BLK);
            addBox(b, -0.12, 0.2, 0.195, 0.11, 0.07, 0.02, WHT);
            addBox(b, 0.12, 0.2, 0.195, 0.11, 0.07, 0.02, WHT);
            addBox(b, -0.11, 0.2, 0.206, 0.05, 0.05, 0.015, RED);
            addBox(b, 0.11, 0.2, 0.206, 0.05, 0.05, 0.015, RED);
            addBox(b, 0, 0.07, 0.195, 0.2, 0.05, 0.02, BLK);
            addBox(b, -0.07, 0.08, 0.205, 0.035, 0.045, 0.015, WHT);
            addBox(b, 0.07, 0.08, 0.205, 0.035, 0.045, 0.015, WHT);
          }),
        },
        wingL: {
          pivot: [-0.34, 0.76, 0.04],
          geo: buildGeo(function (b) {
            addBox(b, -0.08, -0.14, 0.06, 0.18, 0.36, 0.18, YEL);
            addBox(b, -0.08, -0.08, 0.06, 0.19, 0.07, 0.19, BLK);
            addBox(b, -0.08, -0.22, 0.06, 0.19, 0.07, 0.19, BLK);
          }),
        },
        wingR: {
          pivot: [0.34, 0.76, 0.04],
          geo: buildGeo(function (b) {
            addBox(b, 0.08, -0.14, 0.06, 0.18, 0.36, 0.18, YEL);
            addBox(b, 0.08, -0.08, 0.06, 0.19, 0.07, 0.19, BLK);
            addBox(b, 0.08, -0.22, 0.06, 0.19, 0.07, 0.19, BLK);
          }),
        },
        tail: {
          pivot: [0, 0.38, -0.24],
          geo: buildGeo(function (b) {
            // Long striped yellow-and-black tail with fluffy tip!
            addBox(b, 0, 0.04, -0.16, 0.12, 0.12, 0.32, YEL);
            addBox(b, 0, 0.04, -0.16, 0.13, 0.13, 0.08, BLK);
            addBox(b, 0, 0.14, -0.4, 0.12, 0.12, 0.28, YEL2);
            addBox(b, 0, 0.14, -0.4, 0.13, 0.13, 0.08, BLK);
            addBox(b, 0, 0.24, -0.58, 0.2, 0.2, 0.2, BLK);
            addBox(b, 0, 0.26, -0.66, 0.14, 0.14, 0.1, YEL);
          }),
        },
        legL: {
          pivot: [-0.17, 0.28, 0],
          geo: buildGeo(function (b) {
            addBox(b, 0, -0.14, 0.02, 0.18, 0.28, 0.2, YEL2);
            addBox(b, 0, -0.1, 0.02, 0.19, 0.07, 0.21, BLK);
          }),
        },
        legR: {
          pivot: [0.17, 0.28, 0],
          geo: buildGeo(function (b) {
            addBox(b, 0, -0.14, 0.02, 0.18, 0.28, 0.2, YEL2);
            addBox(b, 0, -0.1, 0.02, 0.19, 0.07, 0.21, BLK);
          }),
        },
      };
    },

    // --- Additional Iconic Gen 1 Official-Accuracy Models ---

    // Ivysaur (#2): sturdy blue-green quadruped with darker angular spots, sharp fangs, 4 layered green palm leaves & plump pink rosebud!
    p2: function () {
      const TL = 0x52b8a8;
      const TL2 = 0x389486;
      const SPT = 0x246a62;
      const GRN = 0x3ca644;
      const GRN2 = 0x2a7c32;
      const PNK = 0xf25884;
      const PNK2 = 0xd63666;
      const PNK3 = 0xff8cb0;
      const WHT = 0xffffff;
      return {
        body: {
          pivot: [0, 0.38, 0],
          geo: buildGeo(function (b) {
            // Sturdy, broad blue-green torso
            addBox(b, 0, 0, 0, 0.62, 0.4, 0.72, TL);
            // Iconic darker blue-green angular markings on back & flanks
            addBox(b, -0.22, 0.08, 0.18, 0.14, 0.12, 0.14, SPT);
            addBox(b, 0.2, 0.06, -0.16, 0.16, 0.14, 0.16, SPT);
            addBox(b, -0.315, 0.02, -0.06, 0.025, 0.14, 0.18, SPT);
            addBox(b, 0.315, 0.04, 0.12, 0.025, 0.12, 0.16, SPT);
            // Layered 4-leaf emerald palm rosette flaring outward from back!
            addBox(b, -0.32, 0.24, -0.04, 0.42, 0.07, 0.24, GRN);
            addBox(b, -0.48, 0.2, -0.04, 0.18, 0.05, 0.18, GRN2);
            addBox(b, 0.32, 0.24, -0.04, 0.42, 0.07, 0.24, GRN);
            addBox(b, 0.48, 0.2, -0.04, 0.18, 0.05, 0.18, GRN2);
            addBox(b, 0, 0.24, -0.34, 0.26, 0.07, 0.4, GRN);
            addBox(b, 0, 0.2, -0.5, 0.18, 0.05, 0.18, GRN2);
            addBox(b, 0, 0.25, 0.24, 0.26, 0.07, 0.34, GRN2);
            // Plump developing layered pink flower bud!
            addBox(b, 0, 0.38, -0.04, 0.36, 0.28, 0.36, PNK);
            addBox(b, 0, 0.56, -0.04, 0.26, 0.18, 0.26, PNK2);
            addBox(b, 0, 0.67, -0.04, 0.14, 0.1, 0.14, PNK3);
            addBox(b, -0.185, 0.42, -0.04, 0.03, 0.18, 0.18, PNK3);
            addBox(b, 0.185, 0.42, -0.04, 0.03, 0.18, 0.18, PNK3);
          }),
        },
        head: {
          pivot: [0, 0.48, 0.38],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.12, 0.08, 0.48, 0.34, 0.4, TL);
            // Forehead spot + fierce crimson eyes + sharp white upper fangs!
            addBox(b, -0.08, 0.26, 0.22, 0.14, 0.09, 0.08, SPT);
            addEyes(b, 0.15, 0.285, 0.15, 0.095, 0xc82434);
            addBox(b, 0, 0.02, 0.285, 0.28, 0.04, 0.02, 0x222228);
            addBox(b, -0.1, 0.01, 0.295, 0.045, 0.065, 0.02, WHT);
            addBox(b, 0.1, 0.01, 0.295, 0.045, 0.065, 0.02, WHT);
          }),
        },
        earL: { parent: "head", pivot: [-0.18, 0.28, 0.04], geo: buildGeo(function (b) { addBox(b, -0.02, 0.09, 0, 0.12, 0.18, 0.09, TL2); addBox(b, -0.02, 0.08, 0.048, 0.06, 0.1, 0.02, SPT); }) },
        earR: { parent: "head", pivot: [0.18, 0.28, 0.04], geo: buildGeo(function (b) { addBox(b, 0.02, 0.09, 0, 0.12, 0.18, 0.09, TL2); addBox(b, 0.02, 0.08, 0.048, 0.06, 0.1, 0.02, SPT); }) },
        legFL: { pivot: [-0.21, 0.22, 0.22], geo: buildGeo(function (b) { addBox(b, 0, -0.11, 0, 0.17, 0.24, 0.17, TL2); addBox(b, 0, -0.21, 0.1, 0.14, 0.05, 0.06, WHT); }) },
        legFR: { pivot: [0.21, 0.22, 0.22], geo: buildGeo(function (b) { addBox(b, 0, -0.11, 0, 0.17, 0.24, 0.17, TL2); addBox(b, 0, -0.21, 0.1, 0.14, 0.05, 0.06, WHT); }) },
        legBL: { pivot: [-0.21, 0.22, -0.22], geo: buildGeo(function (b) { addBox(b, 0, -0.11, 0, 0.17, 0.24, 0.17, TL2); addBox(b, 0, -0.21, 0.1, 0.14, 0.05, 0.06, WHT); }) },
        legBR: { pivot: [0.21, 0.22, -0.22], geo: buildGeo(function (b) { addBox(b, 0, -0.11, 0, 0.17, 0.24, 0.17, TL2); addBox(b, 0, -0.21, 0.1, 0.14, 0.05, 0.06, WHT); }) },
      };
    },

    // Metapod (#11): iconic angular crescent-curved emerald-green cocoon with pointed dorsal ridge & sleepy eyes!
    p11: function () {
      const GRN = 0x62c044;
      const GRN2 = 0x489c30;
      const GRN3 = 0x347822;
      const WHT = 0xf8faf6;
      const BLK = 0x1e2026;
      return {
        body: {
          pivot: [0, 0.36, 0],
          geo: buildGeo(function (b) {
            // Iconic curved crescent cocoon silhouette (upright head, jutting dorsal point, swept curved tail!)
            addBox(b, 0, -0.22, -0.06, 0.3, 0.2, 0.56, GRN2);
            addBox(b, 0, -0.26, -0.36, 0.2, 0.14, 0.26, GRN3);
            addBox(b, 0, -0.02, 0.04, 0.34, 0.32, 0.4, GRN);
            // Sharp angular dorsal ridge on back
            addBox(b, 0, 0.02, -0.22, 0.22, 0.24, 0.22, GRN2);
            addBox(b, 0, 0.06, -0.34, 0.12, 0.14, 0.14, GRN3);
            // Tapered upright angular crown
            addBox(b, 0, 0.24, 0.1, 0.28, 0.24, 0.3, GRN);
            addBox(b, 0, 0.4, 0.14, 0.18, 0.14, 0.2, GRN2);
            // Faceted carapace crease lines
            addBox(b, 0, -0.04, 0.245, 0.28, 0.03, 0.02, GRN3);
            addBox(b, 0, 0.14, 0.255, 0.24, 0.03, 0.02, GRN3);
            // Iconic half-lidded sleepy white eyes on the sides of the front crest!
            addBox(b, -0.15, 0.22, 0.2, 0.04, 0.09, 0.13, WHT);
            addBox(b, 0.15, 0.22, 0.2, 0.04, 0.09, 0.13, WHT);
            addBox(b, -0.165, 0.21, 0.22, 0.02, 0.045, 0.055, BLK);
            addBox(b, 0.165, 0.21, 0.22, 0.02, 0.045, 0.055, BLK);
            addBox(b, -0.155, 0.26, 0.2, 0.045, 0.035, 0.14, GRN2);
            addBox(b, 0.155, 0.26, 0.2, 0.045, 0.035, 0.14, GRN2);
          }),
        },
      };
    },

    // Weedle (#13): segmented tan-brown caterpillar with pink nose/feet & sharp white head & tail stingers!
    p13: function () {
      const TAN = 0xd89c54;
      const TAN2 = 0xbc823e;
      const PNK = 0xe86c82;
      const WHT = 0xf8f8f4;
      const BLK = 0x222228;
      return {
        body: {
          pivot: [0, 0.18, 0],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.04, 0.12, 0.24, 0.24, 0.24, TAN);
            addBox(b, 0, 0.0, -0.1, 0.22, 0.22, 0.22, TAN2);
            addBox(b, 0, -0.02, -0.3, 0.18, 0.18, 0.2, TAN);
            addBox(b, 0, 0.04, -0.46, 0.08, 0.12, 0.16, WHT);
            addBox(b, -0.12, -0.08, 0.1, 0.06, 0.06, 0.06, PNK);
            addBox(b, 0.12, -0.08, 0.1, 0.06, 0.06, 0.06, PNK);
            addBox(b, -0.11, -0.08, -0.1, 0.06, 0.06, 0.06, PNK);
            addBox(b, 0.11, -0.08, -0.1, 0.06, 0.06, 0.06, PNK);
          }),
        },
        head: {
          pivot: [0, 0.26, 0.24],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.08, 0.06, 0.26, 0.26, 0.26, TAN);
            addBox(b, 0, 0.28, 0.08, 0.08, 0.18, 0.08, WHT);
            addBox(b, 0, 0.04, 0.21, 0.11, 0.08, 0.08, PNK);
            addBox(b, -0.08, 0.12, 0.195, 0.04, 0.04, 0.02, BLK);
            addBox(b, 0.08, 0.12, 0.195, 0.04, 0.04, 0.02, BLK);
          }),
        },
      };
    },

    // Kakuna (#14): tall golden-yellow segmented chrysalis cocoon, dark neck tie-collar & fierce slanted black eyes!
    p14: function () {
      const YEL = 0xf4c838;
      const YEL2 = 0xd8ac22;
      const YEL3 = 0xb88c18;
      const BLK = 0x1e1c24;
      const WHT = 0xffffff;
      return {
        body: {
          pivot: [0, 0.42, 0],
          geo: buildGeo(function (b) {
            // Tapered bottom & segmented upright chrysalis body
            addBox(b, 0, -0.34, 0, 0.24, 0.16, 0.24, YEL3);
            addBox(b, 0, -0.16, 0, 0.36, 0.22, 0.34, YEL2);
            addBox(b, 0, 0.06, 0, 0.42, 0.26, 0.38, YEL);
            // Iconic angled "folded arms / necktie" cocoon armor folds!
            addBox(b, 0, 0.08, 0.195, 0.34, 0.05, 0.03, YEL3);
            addBox(b, 0, -0.06, 0.195, 0.28, 0.05, 0.03, YEL3);
            addBox(b, 0, 0.04, 0.205, 0.08, 0.22, 0.03, YEL2);
            // Distinct dark neck crease + pointed golden hood crown
            addBox(b, 0, 0.21, 0.02, 0.36, 0.06, 0.32, BLK);
            addBox(b, 0, 0.34, 0.04, 0.34, 0.22, 0.32, YEL);
            addBox(b, 0, 0.49, 0.02, 0.22, 0.12, 0.22, YEL2);
            // Iconic menacing narrow slanted black eyes in dark triangular eye sockets!
            addBox(b, -0.1, 0.32, 0.205, 0.12, 0.07, 0.025, BLK);
            addBox(b, 0.1, 0.32, 0.205, 0.12, 0.07, 0.025, BLK);
            addBox(b, -0.08, 0.32, 0.22, 0.035, 0.035, 0.015, WHT);
            addBox(b, 0.08, 0.32, 0.22, 0.035, 0.035, 0.015, WHT);
          }),
        },
      };
    },

    // Beedrill (#15): yellow-and-black striped wasp with red eyes, twin lance stinger arms & 4 translucent wings!
    p15: function () {
      const YEL = 0xf4cc34;
      const BLK = 0x222028;
      const RED = 0xdc3038;
      const WHT = 0xe8f4fc;
      return {
        body: {
          pivot: [0, 0.62, 0],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.1, 0, 0.32, 0.3, 0.3, YEL);
            // Striped wasp abdomen + tail stinger
            addBox(b, 0, -0.22, -0.14, 0.34, 0.42, 0.36, YEL);
            addBox(b, 0, -0.14, -0.14, 0.35, 0.09, 0.37, BLK);
            addBox(b, 0, -0.3, -0.14, 0.35, 0.09, 0.37, BLK);
            addBox(b, 0, -0.46, -0.14, 0.08, 0.14, 0.08, WHT);
            // Twin white lance stinger arms!
            addBox(b, -0.26, 0.04, 0.24, 0.14, 0.14, 0.42, WHT);
            addBox(b, 0.26, 0.04, 0.24, 0.14, 0.14, 0.42, WHT);
          }),
        },
        head: {
          pivot: [0, 0.88, 0.08],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.12, 0, 0.3, 0.26, 0.3, YEL);
            addBox(b, -0.1, 0.14, 0.155, 0.1, 0.12, 0.03, RED);
            addBox(b, 0.1, 0.14, 0.155, 0.1, 0.12, 0.03, RED);
            addBox(b, -0.1, 0.3, 0.08, 0.04, 0.16, 0.04, BLK);
            addBox(b, 0.1, 0.3, 0.08, 0.04, 0.16, 0.04, BLK);
          }),
        },
        wingL: { pivot: [-0.16, 0.76, -0.14], geo: buildGeo(function (b) { addBox(b, -0.32, 0.08, -0.06, 0.56, 0.22, 0.04, WHT); }) },
        wingR: { pivot: [0.16, 0.76, -0.14], geo: buildGeo(function (b) { addBox(b, 0.32, 0.08, -0.06, 0.56, 0.22, 0.04, WHT); }) },
      };
    },

    // Butterfree (#12): violet body, huge iconic white wings with black veins & big crimson compound eyes!
    p12: function () {
      const PRP = 0x5c4688;
      const WHT = 0xf8f8fc;
      const BLK = 0x22222c;
      const RED = 0xe83844;
      const BLU = 0x8cc8f4;
      return {
        body: {
          pivot: [0, 0.56, 0],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0, 0, 0.3, 0.42, 0.3, PRP);
            addBox(b, -0.11, 0.12, 0.155, 0.12, 0.14, 0.04, RED);
            addBox(b, 0.11, 0.12, 0.155, 0.12, 0.14, 0.04, RED);
            addBox(b, 0, -0.02, 0.155, 0.12, 0.06, 0.04, BLU);
            addBox(b, -0.08, 0.32, 0.06, 0.04, 0.22, 0.04, BLK);
            addBox(b, 0.08, 0.32, 0.06, 0.04, 0.22, 0.04, BLK);
            addBox(b, -0.1, -0.22, 0.06, 0.09, 0.1, 0.12, BLU);
            addBox(b, 0.1, -0.22, 0.06, 0.09, 0.1, 0.12, BLU);
          }),
        },
        wingL: {
          pivot: [-0.15, 0.6, -0.06],
          geo: buildGeo(function (b) {
            addBox(b, -0.34, 0.16, 0, 0.6, 0.42, 0.04, WHT);
            addBox(b, -0.28, -0.18, 0, 0.44, 0.28, 0.04, WHT);
            addBox(b, -0.34, 0.16, 0.025, 0.54, 0.04, 0.015, BLK);
            addBox(b, -0.34, 0.0, 0.025, 0.04, 0.52, 0.015, BLK);
          }),
        },
        wingR: {
          pivot: [0.15, 0.6, -0.06],
          geo: buildGeo(function (b) {
            addBox(b, 0.34, 0.16, 0, 0.6, 0.42, 0.04, WHT);
            addBox(b, 0.28, -0.18, 0, 0.44, 0.28, 0.04, WHT);
            addBox(b, 0.34, 0.16, 0.025, 0.54, 0.04, 0.015, BLK);
            addBox(b, 0.34, 0.0, 0.025, 0.04, 0.52, 0.015, BLK);
          }),
        },
      };
    },

    // Pidgeot (#18): majestic brown-and-cream eagle with long flowing crimson & gold head crest & red tail fan!
    p18: function () {
      const BRN = 0xb47c4c;
      const BRN2 = 0x8e5c34;
      const CRM = 0xf8e8c4;
      const RED = 0xdc3838;
      const YEL = 0xf8d84c;
      const BLK = 0x222228;
      return {
        body: {
          pivot: [0, 0.54, 0],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0, 0, 0.42, 0.48, 0.54, BRN);
            addBox(b, 0, -0.02, 0.275, 0.34, 0.4, 0.04, CRM);
          }),
        },
        head: {
          pivot: [0, 0.84, 0.14],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.14, 0, 0.34, 0.3, 0.34, CRM);
            addBox(b, 0, 0.1, 0.24, 0.14, 0.1, 0.18, 0xf0b844);
            // Iconic long sweeping crimson & gold head crest!
            addBox(b, 0, 0.32, -0.18, 0.16, 0.12, 0.46, RED);
            addBox(b, 0, 0.36, -0.34, 0.22, 0.1, 0.38, YEL);
            addBox(b, -0.14, 0.16, 0.175, 0.1, 0.06, 0.02, BLK);
            addBox(b, 0.14, 0.16, 0.175, 0.1, 0.06, 0.02, BLK);
            addEyes(b, 0.16, 0.18, 0.11, 0.06, BLK);
          }),
        },
        wingL: {
          pivot: [-0.22, 0.64, -0.02],
          geo: buildGeo(function (b) {
            addBox(b, -0.44, 0.06, -0.04, 0.84, 0.1, 0.42, BRN);
            addBox(b, -0.52, 0.05, -0.16, 0.68, 0.08, 0.18, CRM);
          }),
        },
        wingR: {
          pivot: [0.22, 0.64, -0.02],
          geo: buildGeo(function (b) {
            addBox(b, 0.44, 0.06, -0.04, 0.84, 0.1, 0.42, BRN);
            addBox(b, 0.52, 0.05, -0.16, 0.68, 0.08, 0.18, CRM);
          }),
        },
        tail: {
          pivot: [0, 0.42, -0.28],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.02, -0.24, 0.44, 0.07, 0.46, RED);
          }),
        },
        legL: { pivot: [-0.12, 0.24, 0.02], geo: buildGeo(function (b) { addBox(b, 0, -0.12, 0.02, 0.09, 0.24, 0.14, BRN2); }) },
        legR: { pivot: [0.12, 0.24, 0.02], geo: buildGeo(function (b) { addBox(b, 0, -0.12, 0.02, 0.09, 0.24, 0.14, BRN2); }) },
      };
    },

    // Raichu (#26): orange electric mouse, white belly, curled brown-yellow ears & long lightning-bolt whip tail!
    p26: function () {
      const ORG = 0xf08c28;
      const BRN = 0x5c3c24;
      const WHT = 0xfaf6ec;
      const YEL = 0xffdc34;
      return {
        body: {
          pivot: [0, 0.4, 0],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0, 0, 0.44, 0.48, 0.4, ORG);
            addBox(b, 0, -0.02, 0.205, 0.32, 0.38, 0.03, WHT);
            addBox(b, -0.26, 0.06, 0.1, 0.11, 0.12, 0.2, BRN);
            addBox(b, 0.26, 0.06, 0.1, 0.11, 0.12, 0.2, BRN);
          }),
        },
        head: {
          pivot: [0, 0.68, 0.04],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.16, 0, 0.4, 0.34, 0.36, ORG);
            addEyes(b, 0.18, 0.185, 0.11, 0.085, 0x222228);
            // Bright yellow electric cheeks!
            addBox(b, -0.17, 0.09, 0.185, 0.09, 0.09, 0.02, YEL);
            addBox(b, 0.17, 0.09, 0.185, 0.09, 0.09, 0.02, YEL);
          }),
        },
        earL: {
          parent: "head",
          pivot: [-0.16, 0.32, 0],
          geo: buildGeo(function (b) {
            addBox(b, -0.08, 0.12, 0, 0.12, 0.24, 0.08, BRN);
            addBox(b, -0.16, 0.18, 0.04, 0.12, 0.12, 0.08, YEL);
          }),
        },
        earR: {
          parent: "head",
          pivot: [0.16, 0.32, 0],
          geo: buildGeo(function (b) {
            addBox(b, 0.08, 0.12, 0, 0.12, 0.24, 0.08, BRN);
            addBox(b, 0.16, 0.18, 0.04, 0.12, 0.12, 0.08, YEL);
          }),
        },
        tail: {
          pivot: [0, 0.28, -0.22],
          geo: buildGeo(function (b) {
            // Long thin dark whip tail + iconic big yellow lightning-bolt tip!
            addBox(b, 0, 0.08, -0.26, 0.05, 0.05, 0.52, BRN);
            addBox(b, 0, 0.24, -0.58, 0.06, 0.32, 0.26, YEL);
            addBox(b, 0, 0.38, -0.72, 0.06, 0.16, 0.16, YEL);
          }),
        },
        legL: { pivot: [-0.14, 0.14, 0.04], geo: buildGeo(function (b) { addBox(b, 0, -0.07, 0.06, 0.13, 0.14, 0.26, BRN); }) },
        legR: { pivot: [0.14, 0.14, 0.04], geo: buildGeo(function (b) { addBox(b, 0, -0.07, 0.06, 0.13, 0.14, 0.26, BRN); }) },
      };
    },

    // Ninetales (#38): graceful cream-white fox with flowing head crest & fanned 9 orange-tipped tails!
    p38: function () {
      const CRM = 0xfaf4dc;
      const CRM2 = 0xe8dcb8;
      const ORG = 0xf08c38;
      const RED = 0xd83434;
      return {
        body: {
          pivot: [0, 0.48, 0],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0, 0, 0.38, 0.36, 0.68, CRM);
            addBox(b, 0, 0.12, 0.3, 0.44, 0.38, 0.22, CRM2);
          }),
        },
        head: {
          pivot: [0, 0.72, 0.34],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.14, 0.06, 0.32, 0.28, 0.36, CRM);
            addBox(b, 0, 0.09, 0.28, 0.18, 0.14, 0.18, CRM);
            addBox(b, 0, 0.32, -0.06, 0.24, 0.16, 0.34, CRM2);
            addEyes(b, 0.16, 0.245, 0.1, 0.075, RED);
          }),
        },
        earL: { parent: "head", pivot: [-0.12, 0.28, 0.02], geo: buildGeo(function (b) { addBox(b, -0.03, 0.1, 0, 0.09, 0.2, 0.08, CRM); }) },
        earR: { parent: "head", pivot: [0.12, 0.28, 0.02], geo: buildGeo(function (b) { addBox(b, 0.03, 0.1, 0, 0.09, 0.2, 0.08, CRM); }) },
        tail: {
          pivot: [0, 0.52, -0.36],
          geo: buildGeo(function (b) {
            // Iconic fan of 9 cream tails with warm orange tips!
            for (let i = -2; i <= 2; i++) {
              const ox = i * 0.16;
              const oy = 0.24 - Math.abs(i) * 0.05;
              addBox(b, ox, oy, -0.26, 0.12, 0.34, 0.44, CRM);
              addBox(b, ox * 1.15, oy + 0.2, -0.44, 0.11, 0.14, 0.16, ORG);
            }
          }),
        },
        legFL: { pivot: [-0.13, 0.32, 0.22], geo: buildGeo(function (b) { addBox(b, 0, -0.16, 0, 0.11, 0.32, 0.11, CRM2); }) },
        legFR: { pivot: [0.13, 0.32, 0.22], geo: buildGeo(function (b) { addBox(b, 0, -0.16, 0, 0.11, 0.32, 0.11, CRM2); }) },
        legBL: { pivot: [-0.13, 0.32, -0.24], geo: buildGeo(function (b) { addBox(b, 0, -0.16, 0, 0.11, 0.32, 0.11, CRM2); }) },
        legBR: { pivot: [0.13, 0.32, -0.24], geo: buildGeo(function (b) { addBox(b, 0, -0.16, 0, 0.11, 0.32, 0.11, CRM2); }) },
      };
    },

    // Alakazam (#65): yellow psychic fox-humanoid, brown armor plates, long mustache & twin silver spoons!
    p65: function () {
      const YEL = 0xf4cc3c;
      const YEL2 = 0xd8b024;
      const BRN = 0x8c5a32;
      const SLV = 0xd8e0ea;
      return {
        body: {
          pivot: [0, 0.56, 0],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.04, 0, 0.42, 0.52, 0.32, YEL);
            // Iconic brown armored chest & shoulder pauldrons
            addBox(b, 0, 0.14, 0.165, 0.38, 0.26, 0.05, BRN);
            addBox(b, -0.28, 0.22, 0, 0.18, 0.16, 0.24, BRN);
            addBox(b, 0.28, 0.22, 0, 0.18, 0.16, 0.24, BRN);
          }),
        },
        head: {
          pivot: [0, 0.88, 0.04],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.16, 0.04, 0.34, 0.3, 0.38, YEL);
            // Iconic long sweeping twin mustache!
            addBox(b, -0.28, 0.06, 0.22, 0.34, 0.09, 0.08, YEL2);
            addBox(b, 0.28, 0.06, 0.22, 0.34, 0.09, 0.08, YEL2);
            addBox(b, -0.14, 0.36, -0.02, 0.1, 0.2, 0.08, YEL);
            addBox(b, 0.14, 0.36, -0.02, 0.1, 0.2, 0.08, YEL);
            addEyes(b, 0.18, 0.235, 0.11, 0.065, 0x222228);
          }),
        },
        wingL: {
          pivot: [-0.32, 0.72, 0.06],
          geo: buildGeo(function (b) {
            addBox(b, -0.06, -0.14, 0.1, 0.12, 0.28, 0.16, YEL2);
            // Silver spoon in left hand!
            addBox(b, -0.06, -0.1, 0.24, 0.04, 0.32, 0.04, SLV);
            addBox(b, -0.06, 0.08, 0.24, 0.1, 0.12, 0.05, SLV);
          }),
        },
        wingR: {
          pivot: [0.32, 0.72, 0.06],
          geo: buildGeo(function (b) {
            addBox(b, 0.06, -0.14, 0.1, 0.12, 0.28, 0.16, YEL2);
            // Silver spoon in right hand!
            addBox(b, 0.06, -0.1, 0.24, 0.04, 0.32, 0.04, SLV);
            addBox(b, 0.06, 0.08, 0.24, 0.1, 0.12, 0.05, SLV);
          }),
        },
        legL: { pivot: [-0.13, 0.28, 0], geo: buildGeo(function (b) { addBox(b, 0, -0.14, 0, 0.14, 0.28, 0.16, YEL2); }) },
        legR: { pivot: [0.13, 0.28, 0], geo: buildGeo(function (b) { addBox(b, 0, -0.14, 0, 0.14, 0.28, 0.16, YEL2); }) },
      };
    },

    // Scyther (#123): emerald mantis with twin gleaming white scythe blades & translucent wings!
    p123: function () {
      const GRN = 0x52b850;
      const GRN2 = 0x388c38;
      const CRM = 0xf4ecd0;
      const WHT = 0xf6f8fc;
      return {
        body: {
          pivot: [0, 0.62, 0],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.08, 0, 0.42, 0.46, 0.32, GRN);
            addBox(b, 0, -0.16, -0.08, 0.32, 0.28, 0.42, GRN2);
            addBox(b, 0, 0.08, 0.165, 0.28, 0.34, 0.03, CRM);
            // Twin gleaming white scythe blade arms!
            addBox(b, -0.32, 0.14, 0.14, 0.12, 0.12, 0.32, GRN2);
            addBox(b, -0.34, 0.08, 0.44, 0.07, 0.22, 0.44, WHT);
            addBox(b, 0.32, 0.14, 0.14, 0.12, 0.12, 0.32, GRN2);
            addBox(b, 0.34, 0.08, 0.44, 0.07, 0.22, 0.44, WHT);
          }),
        },
        head: {
          pivot: [0, 0.94, 0.06],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.14, 0.04, 0.32, 0.26, 0.36, GRN);
            addBox(b, -0.12, 0.3, -0.06, 0.08, 0.14, 0.22, GRN2);
            addBox(b, 0.12, 0.3, -0.06, 0.08, 0.14, 0.22, GRN2);
            addEyes(b, 0.15, 0.225, 0.11, 0.075, 0x222228);
          }),
        },
        wingL: { pivot: [-0.18, 0.78, -0.18], geo: buildGeo(function (b) { addBox(b, -0.26, 0.06, -0.12, 0.48, 0.24, 0.04, CRM); }) },
        wingR: { pivot: [0.18, 0.78, -0.18], geo: buildGeo(function (b) { addBox(b, 0.26, 0.06, -0.12, 0.48, 0.24, 0.04, CRM); }) },
        legL: { pivot: [-0.16, 0.34, 0.02], geo: buildGeo(function (b) { addBox(b, 0, -0.17, 0.02, 0.14, 0.34, 0.18, GRN2); }) },
        legR: { pivot: [0.16, 0.34, 0.02], geo: buildGeo(function (b) { addBox(b, 0, -0.17, 0.02, 0.14, 0.34, 0.18, GRN2); }) },
      };
    },

    // Magmar (#126): fiery red-and-yellow duck-billed flame body with flame crest & glowing flame tail!
    p126: function () {
      const RED = 0xe8382c;
      const YEL = 0xf8d034;
      const BLK = 0x242228;
      return {
        body: {
          pivot: [0, 0.54, 0],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.02, 0, 0.52, 0.56, 0.44, RED);
            // Yellow flame pattern on belly + dark collar
            addBox(b, 0, -0.02, 0.225, 0.36, 0.42, 0.03, YEL);
            addBox(b, 0, 0.28, 0, 0.46, 0.1, 0.42, BLK);
            addBox(b, -0.32, 0.1, 0.08, 0.16, 0.28, 0.18, RED);
            addBox(b, 0.32, 0.1, 0.08, 0.16, 0.28, 0.18, RED);
            addBox(b, -0.32, -0.04, 0.14, 0.15, 0.14, 0.16, YEL);
            addBox(b, 0.32, -0.04, 0.14, 0.15, 0.14, 0.16, YEL);
          }),
        },
        head: {
          pivot: [0, 0.88, 0.04],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.16, 0, 0.38, 0.3, 0.36, RED);
            // Iconic yellow duck-like beak & twin forehead flame-bulbs!
            addBox(b, 0, 0.08, 0.24, 0.26, 0.12, 0.18, YEL);
            addBox(b, -0.1, 0.36, 0.02, 0.16, 0.16, 0.16, RED);
            addBox(b, 0.1, 0.36, 0.02, 0.16, 0.16, 0.16, RED);
            addEyes(b, 0.18, 0.185, 0.12, 0.08, BLK);
          }),
        },
        tail: { pivot: [0, 0.34, -0.24], geo: buildGeo(function (b) { addBox(b, 0, 0.04, -0.22, 0.16, 0.16, 0.42, RED); }) },
        flame: {
          parent: "tail",
          pivot: [0, 0.16, -0.44],
          glow: true,
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.08, 0, 0.22, 0.28, 0.22, 0xff5a18);
            addBox(b, 0, 0.14, 0, 0.13, 0.18, 0.13, 0xffe44c);
          }),
        },
        legL: { pivot: [-0.16, 0.26, 0], geo: buildGeo(function (b) { addBox(b, 0, -0.13, 0.02, 0.16, 0.26, 0.2, YEL); }) },
        legR: { pivot: [0.16, 0.26, 0], geo: buildGeo(function (b) { addBox(b, 0, -0.13, 0.02, 0.16, 0.26, 0.2, YEL); }) },
      };
    },

    // Porygon (#137): crisp angular pink-and-cyan geometric voxel duck!
    p137: function () {
      const PNK = 0xf06878;
      const CYN = 0x54d0dc;
      const WHT = 0xffffff;
      const BLK = 0x222228;
      return {
        body: {
          pivot: [0, 0.42, 0],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.04, 0, 0.42, 0.36, 0.5, PNK);
            addBox(b, 0, -0.02, 0.255, 0.34, 0.26, 0.06, CYN);
            addBox(b, -0.24, -0.16, 0.06, 0.14, 0.18, 0.32, CYN);
            addBox(b, 0.24, -0.16, 0.06, 0.14, 0.18, 0.32, CYN);
          }),
        },
        head: {
          pivot: [0, 0.66, 0.14],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.14, 0, 0.36, 0.3, 0.36, PNK);
            addBox(b, 0, 0.09, 0.28, 0.18, 0.14, 0.24, CYN);
            addBox(b, -0.185, 0.16, 0.06, 0.02, 0.1, 0.1, WHT);
            addBox(b, 0.185, 0.16, 0.06, 0.02, 0.1, 0.1, WHT);
            addBox(b, -0.195, 0.16, 0.08, 0.015, 0.05, 0.05, BLK);
            addBox(b, 0.195, 0.16, 0.08, 0.015, 0.05, 0.05, BLK);
          }),
        },
        tail: { pivot: [0, 0.46, -0.26], geo: buildGeo(function (b) { addBox(b, 0, 0.14, -0.14, 0.12, 0.32, 0.16, CYN); }) },
      };
    },

    // Articuno (#144): legendary ice bird with azure crest, icy breast, huge crystalline blue wings & long ribbon tail!
    p144: function () {
      const BLU = 0x5ca8f0;
      const BLU2 = 0x3b78c8;
      const ICE = 0xd8f4ff;
      const DRK = 0x2c4880;
      return {
        body: {
          pivot: [0, 0.68, 0],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0, 0, 0.44, 0.5, 0.56, BLU);
            addBox(b, 0, 0.02, 0.285, 0.36, 0.42, 0.05, ICE);
          }),
        },
        head: {
          pivot: [0, 1.0, 0.16],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.14, 0, 0.32, 0.28, 0.32, BLU);
            addBox(b, 0, 0.1, 0.22, 0.12, 0.09, 0.16, 0x8898b0);
            // Iconic 3-feather royal blue crown crest!
            addBox(b, 0, 0.34, -0.06, 0.08, 0.24, 0.12, DRK);
            addBox(b, -0.1, 0.3, -0.04, 0.07, 0.18, 0.1, DRK);
            addBox(b, 0.1, 0.3, -0.04, 0.07, 0.18, 0.1, DRK);
            addEyes(b, 0.16, 0.165, 0.1, 0.07, 0xc82838);
          }),
        },
        wingL: { pivot: [-0.22, 0.78, 0], geo: buildGeo(function (b) { addBox(b, -0.58, 0.08, -0.04, 1.12, 0.09, 0.48, ICE); addBox(b, -0.46, 0.1, 0.08, 0.88, 0.08, 0.18, BLU2); }) },
        wingR: { pivot: [0.22, 0.78, 0], geo: buildGeo(function (b) { addBox(b, 0.58, 0.08, -0.04, 1.12, 0.09, 0.48, ICE); addBox(b, 0.46, 0.1, 0.08, 0.88, 0.08, 0.18, BLU2); }) },
        tail: {
          pivot: [0, 0.58, -0.3],
          geo: buildGeo(function (b) {
            // Iconic long flowing icy ribbon tail!
            addBox(b, 0, 0, -0.34, 0.18, 0.07, 0.68, BLU);
            addBox(b, 0, -0.04, -0.84, 0.14, 0.06, 0.46, ICE);
          }),
        },
      };
    },

    // Zapdos (#145): legendary electric bird with spiky yellow & black lightning wings, spiky crest & long sharp beak!
    p145: function () {
      const YEL = 0xffd428;
      const BLK = 0x22222c;
      const ORG = 0xe89030;
      return {
        body: {
          pivot: [0, 0.68, 0],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0, 0, 0.46, 0.48, 0.52, YEL);
            addBox(b, 0, 0.24, -0.04, 0.52, 0.14, 0.42, BLK);
          }),
        },
        head: {
          pivot: [0, 0.98, 0.16],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.14, 0, 0.34, 0.28, 0.34, YEL);
            // Long sharp needle beak
            addBox(b, 0, 0.1, 0.3, 0.1, 0.08, 0.32, ORG);
            // Spiky electric crown feathers!
            addBox(b, 0, 0.34, -0.08, 0.12, 0.22, 0.26, YEL);
            addBox(b, -0.14, 0.28, -0.1, 0.1, 0.16, 0.22, YEL);
            addBox(b, 0.14, 0.28, -0.1, 0.1, 0.16, 0.22, YEL);
            addEyes(b, 0.16, 0.175, 0.11, 0.075, BLK);
          }),
        },
        wingL: {
          pivot: [-0.24, 0.78, 0],
          geo: buildGeo(function (b) {
            addBox(b, -0.56, 0.08, 0, 1.08, 0.1, 0.42, YEL);
            addBox(b, -0.52, 0.06, -0.22, 0.96, 0.08, 0.18, BLK);
          }),
        },
        wingR: {
          pivot: [0.24, 0.78, 0],
          geo: buildGeo(function (b) {
            addBox(b, 0.56, 0.08, 0, 1.08, 0.1, 0.42, YEL);
            addBox(b, 0.52, 0.06, -0.22, 0.96, 0.08, 0.18, BLK);
          }),
        },
        tail: { pivot: [0, 0.58, -0.28], geo: buildGeo(function (b) { addBox(b, 0, 0.02, -0.26, 0.38, 0.08, 0.46, YEL); addBox(b, 0, 0.01, -0.34, 0.28, 0.07, 0.22, BLK); }) },
      };
    },

    // Moltres (#146): legendary fire phoenix with golden-orange body & glowing flaming wings, crest & tail!
    p146: function () {
      const GLD = 0xf4a830;
      const RED = 0xe84420;
      const YEL = 0xffe448;
      return {
        body: {
          pivot: [0, 0.68, 0],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0, 0, 0.42, 0.48, 0.56, GLD);
          }),
        },
        head: {
          pivot: [0, 1.02, 0.16],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.14, 0, 0.3, 0.26, 0.32, GLD);
            addBox(b, 0, 0.1, 0.24, 0.1, 0.08, 0.22, RED);
            addEyes(b, 0.16, 0.165, 0.1, 0.065, 0x222228);
          }),
        },
        flame: {
          parent: "head",
          pivot: [0, 0.3, -0.14],
          glow: true,
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.08, -0.06, 0.18, 0.22, 0.34, RED);
            addBox(b, 0, 0.12, -0.04, 0.1, 0.14, 0.22, YEL);
          }),
        },
        wingL: {
          pivot: [-0.22, 0.78, 0],
          glow: true,
          geo: buildGeo(function (b) {
            addBox(b, -0.56, 0.08, -0.04, 1.08, 0.1, 0.46, RED);
            addBox(b, -0.48, 0.12, 0.04, 0.88, 0.08, 0.22, YEL);
          }),
        },
        wingR: {
          pivot: [0.22, 0.78, 0],
          glow: true,
          geo: buildGeo(function (b) {
            addBox(b, 0.56, 0.08, -0.04, 1.08, 0.1, 0.46, RED);
            addBox(b, 0.48, 0.12, 0.04, 0.88, 0.08, 0.22, YEL);
          }),
        },
        tail: {
          pivot: [0, 0.58, -0.3],
          glow: true,
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.04, -0.36, 0.28, 0.12, 0.7, RED);
            addBox(b, 0, 0.08, -0.34, 0.16, 0.08, 0.48, YEL);
          }),
        },
      };
    },

    // --- Priority Gen 2 Official-Accuracy Models (Snubbull, Granbull, Starters, Legends & Fan Favorites) ---

    // Snubbull (#209): pink grumpy bulldog, big protruding underbite with 2 white fangs, floppy dark ears & blue polka-dot dress!
    p209: function () {
      const PNK = 0xf8a4b8;
      const PNK2 = 0xdf849c;
      const BLU = 0x6cb8e8;
      const BLU2 = 0x4c98cc;
      const DRK = 0x2a3044;
      const WHT = 0xffffff;
      const BLK = 0x1e2028;
      return {
        body: {
          pivot: [0, 0.34, 0],
          geo: buildGeo(function (b) {
            // Iconic flared blue polka-dot dress with black spots & ruffled collar!
            addBox(b, 0, -0.06, 0, 0.48, 0.34, 0.42, BLU);
            addBox(b, 0, 0.14, 0, 0.52, 0.12, 0.44, BLU2);
            // Black polka dots on front, sides, and back of dress
            addBox(b, -0.14, -0.04, 0.215, 0.08, 0.08, 0.02, BLK);
            addBox(b, 0.14, -0.08, 0.215, 0.08, 0.08, 0.02, BLK);
            addBox(b, 0, -0.14, 0.215, 0.08, 0.07, 0.02, BLK);
            addBox(b, -0.245, -0.06, 0.04, 0.02, 0.08, 0.08, BLK);
            addBox(b, 0.245, -0.06, -0.04, 0.02, 0.08, 0.08, BLK);
            addBox(b, -0.1, -0.06, -0.215, 0.08, 0.08, 0.02, BLK);
            addBox(b, 0.12, -0.1, -0.215, 0.08, 0.08, 0.02, BLK);
            // Stubby pink arms
            addBox(b, -0.29, 0.02, 0.08, 0.11, 0.12, 0.18, PNK);
            addBox(b, 0.29, 0.02, 0.08, 0.11, 0.12, 0.18, PNK);
          }),
        },
        head: {
          pivot: [0, 0.54, 0.02],
          geo: buildGeo(function (b) {
            // Oversized pink bulldog head with puffy jowls!
            addBox(b, 0, 0.2, 0, 0.46, 0.36, 0.4, PNK);
            addBox(b, -0.24, 0.12, 0.06, 0.14, 0.18, 0.28, PNK2);
            addBox(b, 0.24, 0.12, 0.06, 0.14, 0.18, 0.28, PNK2);
            // Iconic protruding bulldog underbite jaw + TWO upward white fangs!
            addBox(b, 0, 0.06, 0.22, 0.36, 0.12, 0.16, PNK2);
            addBox(b, 0, 0.12, 0.28, 0.28, 0.04, 0.06, BLK);
            addBox(b, -0.11, 0.17, 0.295, 0.055, 0.1, 0.045, WHT);
            addBox(b, 0.11, 0.17, 0.295, 0.055, 0.1, 0.045, WHT);
            // Cute dark bulldog snout/nose + grumpy furrowed eyes
            addBox(b, 0, 0.2, 0.21, 0.1, 0.06, 0.04, BLK);
            addEyes(b, 0.24, 0.205, 0.13, 0.085, BLK);
            addBox(b, -0.13, 0.295, 0.21, 0.12, 0.03, 0.02, PNK2);
            addBox(b, 0.13, 0.295, 0.21, 0.12, 0.03, 0.02, PNK2);
          }),
        },
        earL: {
          parent: "head",
          pivot: [-0.22, 0.36, -0.02],
          geo: buildGeo(function (b) {
            // Iconic floppy dark navy-black bulldog ears!
            addBox(b, -0.08, 0.02, 0, 0.14, 0.24, 0.12, DRK);
            addBox(b, -0.1, -0.08, 0.04, 0.12, 0.12, 0.1, DRK);
          }),
        },
        earR: {
          parent: "head",
          pivot: [0.22, 0.36, -0.02],
          geo: buildGeo(function (b) {
            addBox(b, 0.08, 0.02, 0, 0.14, 0.24, 0.12, DRK);
            addBox(b, 0.1, -0.08, 0.04, 0.12, 0.12, 0.1, DRK);
          }),
        },
        legL: { pivot: [-0.14, 0.12, 0.02], geo: buildGeo(function (b) { addBox(b, 0, -0.06, 0.04, 0.13, 0.12, 0.2, PNK2); }) },
        legR: { pivot: [0.14, 0.12, 0.02], geo: buildGeo(function (b) { addBox(b, 0, -0.06, 0.04, 0.13, 0.12, 0.2, PNK2); }) },
      };
    },

    // Granbull (#210): lavender-purple bulldog with huge lower fangs & black studded collar/bracelets!
    p210: function () {
      const PRP = 0xc8a4d8;
      const PRP2 = 0xa882bc;
      const BLK = 0x22222c;
      const WHT = 0xffffff;
      return {
        body: {
          pivot: [0, 0.54, 0],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0, 0, 0.54, 0.56, 0.44, PRP);
            // Iconic black studded collar!
            addBox(b, 0, 0.28, 0, 0.48, 0.1, 0.42, BLK);
            addBox(b, -0.14, 0.28, 0.215, 0.05, 0.05, 0.03, WHT);
            addBox(b, 0.14, 0.28, 0.215, 0.05, 0.05, 0.03, WHT);
            // Muscular arms with black wrist cuffs
            addBox(b, -0.34, 0.06, 0.08, 0.16, 0.3, 0.18, PRP2);
            addBox(b, 0.34, 0.06, 0.08, 0.16, 0.3, 0.18, PRP2);
            addBox(b, -0.34, -0.06, 0.1, 0.17, 0.07, 0.19, BLK);
            addBox(b, 0.34, -0.06, 0.1, 0.17, 0.07, 0.19, BLK);
          }),
        },
        head: {
          pivot: [0, 0.88, 0.04],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.18, 0, 0.48, 0.36, 0.42, PRP);
            // Massive underbite jaw + huge twin white tusks!
            addBox(b, 0, 0.05, 0.24, 0.42, 0.14, 0.18, PRP2);
            addBox(b, -0.14, 0.2, 0.31, 0.07, 0.2, 0.06, WHT);
            addBox(b, 0.14, 0.2, 0.31, 0.07, 0.2, 0.06, WHT);
            addEyes(b, 0.22, 0.215, 0.13, 0.08, BLK);
          }),
        },
        earL: { parent: "head", pivot: [-0.24, 0.34, 0], geo: buildGeo(function (b) { addBox(b, -0.06, -0.04, 0, 0.12, 0.22, 0.12, PRP2); }) },
        earR: { parent: "head", pivot: [0.24, 0.34, 0], geo: buildGeo(function (b) { addBox(b, 0.06, -0.04, 0, 0.12, 0.22, 0.12, PRP2); }) },
        legL: { pivot: [-0.16, 0.24, 0], geo: buildGeo(function (b) { addBox(b, 0, -0.12, 0.02, 0.18, 0.24, 0.22, PRP2); }) },
        legR: { pivot: [0.16, 0.24, 0], geo: buildGeo(function (b) { addBox(b, 0, -0.12, 0.02, 0.18, 0.24, 0.22, PRP2); }) },
      };
    },

    // Chikorita (#152): pear-shaped lime-green body, dark green bud necklace & big sweeping head leaf!
    p152: function () {
      const GRN = 0x9ce064;
      const GRN2 = 0x4ca83c;
      const RED = 0xd83c3c;
      return {
        body: {
          pivot: [0, 0.3, 0],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0, 0, 0.38, 0.32, 0.48, GRN);
            // Iconic ring of dark-green buds around neck!
            addBox(b, 0, 0.18, 0.18, 0.34, 0.07, 0.26, GRN2);
          }),
        },
        head: {
          pivot: [0, 0.48, 0.18],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.16, 0, 0.32, 0.32, 0.32, GRN);
            addEyes(b, 0.18, 0.165, 0.1, 0.09, RED);
            // Big iconic sweeping green head leaf!
            addBox(b, 0, 0.36, -0.18, 0.16, 0.08, 0.46, GRN2);
            addBox(b, 0, 0.32, -0.44, 0.12, 0.06, 0.2, GRN2);
          }),
        },
        legFL: { pivot: [-0.12, 0.14, 0.14], geo: buildGeo(function (b) { addBox(b, 0, -0.07, 0, 0.1, 0.14, 0.1, GRN); }) },
        legFR: { pivot: [0.12, 0.14, 0.14], geo: buildGeo(function (b) { addBox(b, 0, -0.07, 0, 0.1, 0.14, 0.1, GRN); }) },
        legBL: { pivot: [-0.12, 0.14, -0.16], geo: buildGeo(function (b) { addBox(b, 0, -0.07, 0, 0.1, 0.14, 0.1, GRN); }) },
        legBR: { pivot: [0.12, 0.14, -0.16], geo: buildGeo(function (b) { addBox(b, 0, -0.07, 0, 0.1, 0.14, 0.1, GRN); }) },
      };
    },

    // Cyndaquil (#155): dark-teal back, cream belly, long pointed snout, squinty eyes & glowing back flames!
    p155: function () {
      const TL = 0x385c78;
      const CRM = 0xf8e8b0;
      const BLK = 0x222228;
      return {
        body: {
          pivot: [0, 0.28, 0],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.04, -0.04, 0.36, 0.34, 0.44, TL);
            addBox(b, 0, -0.06, 0.04, 0.34, 0.2, 0.38, CRM);
          }),
        },
        head: {
          pivot: [0, 0.44, 0.18],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.1, 0.02, 0.3, 0.26, 0.3, TL);
            addBox(b, 0, 0.04, 0.24, 0.18, 0.14, 0.2, CRM);
            addBox(b, -0.1, 0.13, 0.18, 0.08, 0.03, 0.02, BLK);
            addBox(b, 0.1, 0.13, 0.18, 0.08, 0.03, 0.02, BLK);
          }),
        },
        flame: {
          parent: "body",
          pivot: [0, 0.22, -0.16],
          glow: true,
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.1, -0.04, 0.32, 0.24, 0.28, 0xff5418);
            addBox(b, 0, 0.18, -0.04, 0.2, 0.18, 0.18, 0xffe44c);
          }),
        },
        legL: { pivot: [-0.12, 0.12, 0.04], geo: buildGeo(function (b) { addBox(b, 0, -0.06, 0.02, 0.1, 0.12, 0.16, CRM); }) },
        legR: { pivot: [0.12, 0.12, 0.04], geo: buildGeo(function (b) { addBox(b, 0, -0.06, 0.02, 0.1, 0.12, 0.16, CRM); }) },
      };
    },

    // Totodile (#158): bright teal-blue croc with big snapping jaw, cream chest V-mark & red dorsal spikes!
    p158: function () {
      const BLU = 0x4ca8dc;
      const BLU2 = 0x3688bc;
      const CRM = 0xf6e294;
      const RED = 0xe83c3c;
      const WHT = 0xffffff;
      return {
        body: {
          pivot: [0, 0.34, 0],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0, 0, 0.4, 0.4, 0.38, BLU);
            addBox(b, 0, 0.02, 0.195, 0.32, 0.18, 0.03, CRM);
            // Red dorsal spikes on back
            addBox(b, 0, 0.12, -0.21, 0.08, 0.14, 0.1, RED);
            addBox(b, 0, -0.04, -0.21, 0.08, 0.12, 0.1, RED);
            addBox(b, -0.25, 0.06, 0.08, 0.1, 0.12, 0.18, BLU2);
            addBox(b, 0.25, 0.06, 0.08, 0.1, 0.12, 0.18, BLU2);
          }),
        },
        head: {
          pivot: [0, 0.56, 0.06],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.14, 0, 0.36, 0.28, 0.34, BLU);
            // Big iconic croc snout + sharp white teeth!
            addBox(b, 0, 0.1, 0.28, 0.32, 0.18, 0.26, BLU);
            addBox(b, -0.1, 0.02, 0.34, 0.05, 0.06, 0.05, WHT);
            addBox(b, 0.1, 0.02, 0.34, 0.05, 0.06, 0.05, WHT);
            addBox(b, 0, 0.28, -0.12, 0.08, 0.14, 0.14, RED);
            addEyes(b, 0.22, 0.18, 0.12, 0.085, RED);
          }),
        },
        tail: { pivot: [0, 0.22, -0.22], geo: buildGeo(function (b) { addBox(b, 0, 0, -0.16, 0.16, 0.14, 0.32, BLU2); addBox(b, 0, 0.1, -0.2, 0.07, 0.12, 0.1, RED); }) },
        legL: { pivot: [-0.13, 0.14, 0.02], geo: buildGeo(function (b) { addBox(b, 0, -0.07, 0.04, 0.13, 0.14, 0.2, BLU2); }) },
        legR: { pivot: [0.13, 0.14, 0.02], geo: buildGeo(function (b) { addBox(b, 0, -0.07, 0.04, 0.13, 0.14, 0.2, BLU2); }) },
      };
    },

    // Togepi (#175): cute cream head with 5-spike crown tucked inside a white eggshell with red & blue triangles!
    p175: function () {
      const CRM = 0xfaf0cc;
      const WHT = 0xfafaf6;
      const RED = 0xe84444;
      const BLU = 0x4890dc;
      return {
        body: {
          pivot: [0, 0.28, 0],
          geo: buildGeo(function (b) {
            // Iconic white eggshell with red & blue geometric patterns!
            addBox(b, 0, -0.04, 0, 0.42, 0.34, 0.42, WHT);
            addBox(b, -0.12, -0.04, 0.215, 0.1, 0.1, 0.02, RED);
            addBox(b, 0.12, -0.06, 0.215, 0.1, 0.1, 0.02, BLU);
            addBox(b, 0, -0.04, -0.215, 0.12, 0.1, 0.02, RED);
            addBox(b, -0.215, -0.04, 0, 0.02, 0.1, 0.1, BLU);
            addBox(b, 0.215, -0.04, 0, 0.02, 0.1, 0.1, RED);
            // Cream head + 5-point crown spikes poking out of shell
            addBox(b, 0, 0.22, 0, 0.32, 0.24, 0.32, CRM);
            addBox(b, 0, 0.38, 0, 0.1, 0.14, 0.1, CRM);
            addBox(b, -0.14, 0.36, 0.06, 0.08, 0.12, 0.08, CRM);
            addBox(b, 0.14, 0.36, 0.06, 0.08, 0.12, 0.08, CRM);
            addEyes(b, 0.22, 0.165, 0.09, 0.07, 0x222228);
          }),
        },
        legL: { pivot: [-0.1, 0.08, 0.02], geo: buildGeo(function (b) { addBox(b, 0, -0.04, 0.02, 0.1, 0.08, 0.14, CRM); }) },
        legR: { pivot: [0.1, 0.08, 0.02], geo: buildGeo(function (b) { addBox(b, 0, -0.04, 0.02, 0.1, 0.08, 0.14, CRM); }) },
      };
    },

    // Marill (#183): round blue aqua-mouse with white belly, big round pink-lined ears & zigzag tail with blue orb!
    p183: function () {
      const BLU = 0x4ca4e8;
      const WHT = 0xf8fafc;
      const PNK = 0xf06888;
      const BLK = 0x222228;
      return {
        body: {
          pivot: [0, 0.32, 0],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0, 0, 0.46, 0.44, 0.44, BLU);
            addBox(b, 0, -0.1, 0.225, 0.34, 0.22, 0.03, WHT);
            addEyes(b, 0.08, 0.225, 0.12, 0.08, BLK);
          }),
        },
        earL: { parent: "body", pivot: [-0.22, 0.24, 0], geo: buildGeo(function (b) { addBox(b, -0.06, 0.08, 0, 0.2, 0.2, 0.08, BLU); addBox(b, -0.06, 0.08, 0.045, 0.12, 0.12, 0.02, PNK); }) },
        earR: { parent: "body", pivot: [0.22, 0.24, 0], geo: buildGeo(function (b) { addBox(b, 0.06, 0.08, 0, 0.2, 0.2, 0.08, BLU); addBox(b, 0.06, 0.08, 0.045, 0.12, 0.12, 0.02, PNK); }) },
        tail: {
          pivot: [0, 0.26, -0.24],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.04, -0.14, 0.04, 0.04, 0.28, BLK);
            addBox(b, 0, 0.12, -0.34, 0.22, 0.22, 0.22, BLU);
          }),
        },
        legL: { pivot: [-0.12, 0.08, 0.02], geo: buildGeo(function (b) { addBox(b, 0, -0.04, 0.04, 0.1, 0.08, 0.16, BLU); }) },
        legR: { pivot: [0.12, 0.08, 0.02], geo: buildGeo(function (b) { addBox(b, 0, -0.04, 0.04, 0.1, 0.08, 0.16, BLU); }) },
      };
    },

    // Wooper (#194): cute armless blue axolotl with dark-blue belly stripes & branching purple gill antennae!
    p194: function () {
      const BLU = 0x6cb8ec;
      const DRK = 0x345c90;
      const PRP = 0xb85ca4;
      const BLK = 0x222228;
      return {
        body: {
          pivot: [0, 0.26, 0],
          geo: buildGeo(function (b) {
            addBox(b, 0, -0.04, 0, 0.28, 0.26, 0.28, BLU);
            addBox(b, 0, -0.02, 0.145, 0.22, 0.05, 0.02, DRK);
            addBox(b, 0, -0.1, 0.145, 0.18, 0.05, 0.02, DRK);
          }),
        },
        head: {
          pivot: [0, 0.42, 0.02],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.12, 0, 0.36, 0.24, 0.32, BLU);
            // Iconic branching purple axolotl gills!
            addBox(b, -0.28, 0.14, 0, 0.22, 0.06, 0.06, PRP);
            addBox(b, -0.32, 0.22, 0, 0.06, 0.16, 0.06, PRP);
            addBox(b, 0.28, 0.14, 0, 0.22, 0.06, 0.06, PRP);
            addBox(b, 0.32, 0.22, 0, 0.06, 0.16, 0.06, PRP);
            addBox(b, -0.11, 0.14, 0.165, 0.05, 0.05, 0.02, BLK);
            addBox(b, 0.11, 0.14, 0.165, 0.05, 0.05, 0.02, BLK);
            addBox(b, 0, 0.06, 0.165, 0.18, 0.03, 0.02, BLK);
          }),
        },
        tail: { pivot: [0, 0.18, -0.16], geo: buildGeo(function (b) { addBox(b, 0, 0.04, -0.16, 0.1, 0.2, 0.32, BLU); }) },
        legL: { pivot: [-0.1, 0.08, 0.02], geo: buildGeo(function (b) { addBox(b, 0, -0.04, 0.04, 0.1, 0.08, 0.16, BLU); }) },
        legR: { pivot: [0.1, 0.08, 0.02], geo: buildGeo(function (b) { addBox(b, 0, -0.04, 0.04, 0.1, 0.08, 0.16, BLU); }) },
      };
    },

    // Scizor (#212): crimson armored steel mantis with huge red pincer claws & translucent wings!
    p212: function () {
      const RED = 0xdc2c34;
      const RED2 = 0xb01e26;
      const BLK = 0x24242c;
      const WHT = 0xe8f2fa;
      const YEL = 0xf4cc3c;
      return {
        body: {
          pivot: [0, 0.62, 0],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.08, 0, 0.42, 0.44, 0.32, RED);
            addBox(b, 0, -0.14, -0.06, 0.36, 0.28, 0.4, RED2);
            addBox(b, 0, -0.04, 0, 0.34, 0.08, 0.34, BLK);
            // Iconic huge crimson pincer claws!
            addBox(b, -0.34, 0.06, 0.24, 0.22, 0.24, 0.34, RED);
            addBox(b, -0.34, 0.08, 0.42, 0.08, 0.08, 0.04, YEL);
            addBox(b, 0.34, 0.06, 0.24, 0.22, 0.24, 0.34, RED);
            addBox(b, 0.34, 0.08, 0.42, 0.08, 0.08, 0.04, YEL);
          }),
        },
        head: {
          pivot: [0, 0.94, 0.04],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.14, 0.02, 0.32, 0.26, 0.34, RED);
            addBox(b, 0, 0.32, -0.06, 0.08, 0.18, 0.24, RED2);
            addBox(b, -0.12, 0.3, -0.04, 0.07, 0.16, 0.18, RED2);
            addBox(b, 0.12, 0.3, -0.04, 0.07, 0.16, 0.18, RED2);
            addEyes(b, 0.16, 0.175, 0.11, 0.075, YEL);
          }),
        },
        wingL: { pivot: [-0.18, 0.78, -0.18], geo: buildGeo(function (b) { addBox(b, -0.26, 0.06, -0.12, 0.48, 0.22, 0.04, WHT); }) },
        wingR: { pivot: [0.18, 0.78, -0.18], geo: buildGeo(function (b) { addBox(b, 0.26, 0.06, -0.12, 0.48, 0.22, 0.04, WHT); }) },
        legL: { pivot: [-0.16, 0.34, 0.02], geo: buildGeo(function (b) { addBox(b, 0, -0.17, 0.02, 0.15, 0.34, 0.18, RED2); }) },
        legR: { pivot: [0.16, 0.34, 0.02], geo: buildGeo(function (b) { addBox(b, 0, -0.17, 0.02, 0.15, 0.34, 0.18, RED2); }) },
      };
    },

    // Houndoom (#229): sleek black hellhound, orange muzzle/belly, white rib-bone bands, curved horns & arrow tail!
    p229: function () {
      const BLK = 0x262630;
      const ORG = 0xe86430;
      const BONE = 0xeeeae0;
      const RED = 0xd83434;
      return {
        body: {
          pivot: [0, 0.56, 0],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.02, 0, 0.44, 0.4, 0.84, BLK);
            addBox(b, 0, -0.12, 0.04, 0.34, 0.16, 0.68, ORG);
            // Iconic white rib-cage bone bands & skull collar!
            addBox(b, 0, 0.225, -0.16, 0.46, 0.05, 0.08, BONE);
            addBox(b, 0, 0.225, 0.04, 0.46, 0.05, 0.08, BONE);
            addBox(b, 0, 0.1, 0.425, 0.2, 0.2, 0.06, BONE);
          }),
        },
        head: {
          pivot: [0, 0.84, 0.42],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.14, 0.04, 0.36, 0.3, 0.38, BLK);
            addBox(b, 0, 0.08, 0.3, 0.24, 0.16, 0.2, ORG);
            // Iconic long curved gray-white ram horns!
            addBox(b, -0.16, 0.32, -0.18, 0.09, 0.14, 0.44, BONE);
            addBox(b, 0.16, 0.32, -0.18, 0.09, 0.14, 0.44, BONE);
            addEyes(b, 0.17, 0.235, 0.12, 0.08, RED);
          }),
        },
        tail: {
          pivot: [0, 0.6, -0.44],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.06, -0.22, 0.07, 0.07, 0.44, BLK);
            addBox(b, 0, 0.1, -0.48, 0.22, 0.08, 0.18, BLK);
          }),
        },
        legFL: { pivot: [-0.16, 0.38, 0.26], geo: buildGeo(function (b) { addBox(b, 0, -0.19, 0, 0.13, 0.38, 0.13, BLK); addBox(b, 0, -0.26, 0, 0.15, 0.06, 0.15, BONE); }) },
        legFR: { pivot: [0.16, 0.38, 0.26], geo: buildGeo(function (b) { addBox(b, 0, -0.19, 0, 0.13, 0.38, 0.13, BLK); addBox(b, 0, -0.26, 0, 0.15, 0.06, 0.15, BONE); }) },
        legBL: { pivot: [-0.16, 0.38, -0.28], geo: buildGeo(function (b) { addBox(b, 0, -0.19, 0, 0.13, 0.38, 0.15, BLK); addBox(b, 0, -0.26, 0, 0.15, 0.06, 0.16, BONE); }) },
        legBR: { pivot: [0.16, 0.38, -0.28], geo: buildGeo(function (b) { addBox(b, 0, -0.19, 0, 0.13, 0.38, 0.15, BLK); addBox(b, 0, -0.26, 0, 0.15, 0.06, 0.16, BONE); }) },
      };
    },

    // Tyranitar (#248): towering green armored kaiju dinosaur with blue diamond belly plate & spiked crest!
    p248: function () {
      const GRN = 0x6ca45c;
      const GRN2 = 0x4c7c40;
      const BLU = 0x5090cc;
      const BLK = 0x22242a;
      return {
        body: {
          pivot: [0, 0.68, 0],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.04, 0, 0.68, 0.72, 0.56, GRN);
            // Iconic blue diamond belly armor plate!
            addBox(b, 0, 0.02, 0.285, 0.38, 0.44, 0.04, BLU);
            addBox(b, -0.22, 0.22, 0.285, 0.08, 0.08, 0.03, BLK);
            addBox(b, 0.22, 0.22, 0.285, 0.08, 0.08, 0.03, BLK);
            // Back spikes
            addBox(b, 0, 0.24, -0.32, 0.14, 0.16, 0.16, GRN2);
            addBox(b, 0, -0.02, -0.32, 0.14, 0.16, 0.16, GRN2);
            addBox(b, -0.44, 0.14, 0.14, 0.2, 0.2, 0.34, GRN2);
            addBox(b, 0.44, 0.14, 0.14, 0.2, 0.2, 0.34, GRN2);
          }),
        },
        head: {
          pivot: [0, 1.12, 0.08],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.18, 0.04, 0.46, 0.36, 0.48, GRN);
            addBox(b, 0, 0.42, -0.1, 0.16, 0.24, 0.28, GRN2);
            addBox(b, -0.16, 0.36, -0.14, 0.1, 0.18, 0.2, GRN2);
            addBox(b, 0.16, 0.36, -0.14, 0.1, 0.18, 0.2, GRN2);
            addEyes(b, 0.22, 0.285, 0.15, 0.08, BLK);
          }),
        },
        tail: { pivot: [0, 0.42, -0.32], geo: buildGeo(function (b) { addBox(b, 0, 0, -0.3, 0.28, 0.24, 0.62, GRN2); }) },
        legL: { pivot: [-0.24, 0.34, 0.02], geo: buildGeo(function (b) { addBox(b, 0, -0.17, 0.02, 0.24, 0.34, 0.28, GRN2); }) },
        legR: { pivot: [0.24, 0.34, 0.02], geo: buildGeo(function (b) { addBox(b, 0, -0.17, 0.02, 0.24, 0.34, 0.28, GRN2); }) },
      };
    },

    // Lugia (#249): majestic silver-white sea guardian with blue belly, dark-blue eye masks, dorsal plates & huge hand-wings!
    p249: function () {
      const WHT = 0xf2f6fc;
      const BLU = 0x4c78c8;
      const DRK = 0x2c4884;
      return {
        body: {
          pivot: [0, 0.72, 0],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0, 0, 0.56, 0.62, 0.68, WHT);
            addBox(b, 0, -0.02, 0.345, 0.44, 0.5, 0.05, BLU);
            // Iconic dark-blue dorsal plates along back!
            addBox(b, 0, 0.36, -0.06, 0.12, 0.22, 0.24, DRK);
            addBox(b, 0, 0.26, -0.34, 0.12, 0.2, 0.22, DRK);
          }),
        },
        head: {
          pivot: [0, 1.24, 0.24],
          geo: buildGeo(function (b) {
            addBox(b, 0, -0.16, -0.08, 0.22, 0.38, 0.22, WHT);
            addBox(b, 0, 0.16, 0.06, 0.34, 0.28, 0.44, WHT);
            // Iconic dark-blue pointed eye-mask crests!
            addBox(b, -0.175, 0.18, 0.02, 0.03, 0.16, 0.28, DRK);
            addBox(b, 0.175, 0.18, 0.02, 0.03, 0.16, 0.28, DRK);
            addEyes(b, 0.18, 0.285, 0.11, 0.07, 0x1e2028);
          }),
        },
        wingL: { pivot: [-0.28, 0.84, 0], geo: buildGeo(function (b) { addBox(b, -0.68, 0.08, -0.04, 1.32, 0.12, 0.54, WHT); }) },
        wingR: { pivot: [0.28, 0.84, 0], geo: buildGeo(function (b) { addBox(b, 0.68, 0.08, -0.04, 1.32, 0.12, 0.54, WHT); }) },
        tail: {
          pivot: [0, 0.56, -0.36],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0, -0.38, 0.2, 0.18, 0.76, WHT);
            addBox(b, 0, 0.14, -0.68, 0.12, 0.22, 0.18, DRK);
          }),
        },
      };
    },

    // Ho-Oh (#250): rainbow phoenix with crimson body, golden crest & tail, white chest & emerald wing-tips!
    p250: function () {
      const RED = 0xe84434;
      const GLD = 0xf8d43c;
      const WHT = 0xf8faf8;
      const GRN = 0x48b854;
      return {
        body: {
          pivot: [0, 0.72, 0],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0, 0, 0.48, 0.54, 0.6, RED);
            addBox(b, 0, -0.02, 0.305, 0.38, 0.42, 0.05, WHT);
            addBox(b, 0, 0.22, 0.24, 0.42, 0.1, 0.24, GRN);
          }),
        },
        head: {
          pivot: [0, 1.18, 0.2],
          geo: buildGeo(function (b) {
            addBox(b, 0, -0.14, -0.06, 0.22, 0.34, 0.22, RED);
            addBox(b, 0, 0.14, 0.04, 0.32, 0.26, 0.36, RED);
            addBox(b, 0, 0.1, 0.28, 0.12, 0.09, 0.2, GLD);
            // Iconic golden crown crest!
            addBox(b, 0, 0.34, -0.06, 0.12, 0.24, 0.28, GLD);
            addEyes(b, 0.16, 0.225, 0.11, 0.07, 0x222228);
          }),
        },
        wingL: {
          pivot: [-0.24, 0.84, 0],
          geo: buildGeo(function (b) {
            addBox(b, -0.58, 0.08, 0.04, 1.12, 0.11, 0.36, RED);
            addBox(b, -0.62, 0.07, -0.18, 1.16, 0.09, 0.18, GRN);
          }),
        },
        wingR: {
          pivot: [0.24, 0.84, 0],
          geo: buildGeo(function (b) {
            addBox(b, 0.58, 0.08, 0.04, 1.12, 0.11, 0.36, RED);
            addBox(b, 0.62, 0.07, -0.18, 1.16, 0.09, 0.18, GRN);
          }),
        },
        tail: { pivot: [0, 0.58, -0.32], geo: buildGeo(function (b) { addBox(b, 0, 0.04, -0.34, 0.44, 0.08, 0.66, GLD); }) },
      };
    },

    // --- Gen 1, Gen 3 & Gen 4 Standout Official-Accuracy Models ---

    // Clefairy (#35): plump pastel-pink star fairy with brown-tipped ears, curled forehead tuft, tiny wings & curled tail!
    p35: function () {
      const PNK = 0xf8b8d0;
      const PNK2 = 0xe098b4;
      const BRN = 0x6c483c;
      return {
        body: {
          pivot: [0, 0.34, 0],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0, 0, 0.48, 0.48, 0.44, PNK);
            // Iconic curled forehead hair swirl + rosy cheeks
            addBox(b, 0, 0.28, 0.16, 0.18, 0.14, 0.12, PNK2);
            addBox(b, -0.15, 0.02, 0.225, 0.08, 0.06, 0.02, 0xf07898);
            addBox(b, 0.15, 0.02, 0.225, 0.08, 0.06, 0.02, 0xf07898);
            addEyes(b, 0.1, 0.225, 0.11, 0.08, 0x222228);
            // Tiny fairy wings on back
            addBox(b, -0.18, 0.08, -0.25, 0.18, 0.18, 0.06, PNK2);
            addBox(b, 0.18, 0.08, -0.25, 0.18, 0.18, 0.06, PNK2);
            addBox(b, -0.28, 0, 0.06, 0.1, 0.12, 0.14, PNK2);
            addBox(b, 0.28, 0, 0.06, 0.1, 0.12, 0.14, PNK2);
          }),
        },
        earL: { parent: "body", pivot: [-0.2, 0.24, 0], geo: buildGeo(function (b) { addBox(b, -0.05, 0.08, 0, 0.12, 0.18, 0.1, PNK); addBox(b, -0.06, 0.17, 0, 0.12, 0.08, 0.1, BRN); }) },
        earR: { parent: "body", pivot: [0.2, 0.24, 0], geo: buildGeo(function (b) { addBox(b, 0.05, 0.08, 0, 0.12, 0.18, 0.1, PNK); addBox(b, 0.06, 0.17, 0, 0.12, 0.08, 0.1, BRN); }) },
        tail: { pivot: [0, 0.24, -0.24], geo: buildGeo(function (b) { addBox(b, 0, 0.06, -0.1, 0.18, 0.18, 0.2, PNK2); }) },
        legL: { pivot: [-0.14, 0.1, 0.02], geo: buildGeo(function (b) { addBox(b, 0, -0.05, 0.02, 0.12, 0.1, 0.18, PNK2); }) },
        legR: { pivot: [0.14, 0.1, 0.02], geo: buildGeo(function (b) { addBox(b, 0, -0.05, 0.02, 0.12, 0.1, 0.18, PNK2); }) },
      };
    },

    // Slowpoke (#79): plump pastel-pink hippo-salamander, rounded belly, curled ears, wide cream muzzle, vacant round eyes & long white-tipped tail!
    p79: function () {
      const PNK = 0xf498b4;
      const PNK2 = 0xdc7a98;
      const CRM = 0xf8ecd4;
      const WHT = 0xffffff;
      const BLK = 0x1e1c24;
      return {
        body: {
          pivot: [0, 0.32, 0],
          geo: buildGeo(function (b) {
            // Plump, rounded hippo-like pink torso + soft cream belly
            addBox(b, 0, 0, 0, 0.54, 0.38, 0.78, PNK);
            addBox(b, 0, 0.02, 0, 0.58, 0.28, 0.66, PNK);
            addBox(b, 0, -0.15, 0.02, 0.42, 0.12, 0.62, CRM);
          }),
        },
        head: {
          pivot: [0, 0.42, 0.4],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.14, 0.06, 0.44, 0.34, 0.4, PNK);
            // Wide, rounded signature cream-tan muzzle & vacant dazed expression!
            addBox(b, 0, 0.06, 0.28, 0.4, 0.2, 0.18, CRM);
            addBox(b, 0, 0.02, 0.375, 0.24, 0.03, 0.02, BLK);
            addBox(b, -0.07, 0.11, 0.375, 0.03, 0.03, 0.02, BLK);
            addBox(b, 0.07, 0.11, 0.375, 0.03, 0.03, 0.02, BLK);
            // Big vacant round white eyes with tiny centered pupils
            addBox(b, -0.13, 0.2, 0.265, 0.13, 0.12, 0.025, WHT);
            addBox(b, 0.13, 0.2, 0.265, 0.13, 0.12, 0.025, WHT);
            addBox(b, -0.13, 0.2, 0.28, 0.04, 0.04, 0.015, BLK);
            addBox(b, 0.13, 0.2, 0.28, 0.04, 0.04, 0.015, BLK);
          }),
        },
        earL: { parent: "head", pivot: [-0.21, 0.28, 0], geo: buildGeo(function (b) { addBox(b, -0.04, 0.04, 0, 0.12, 0.14, 0.12, PNK); addBox(b, -0.05, 0.04, 0.062, 0.06, 0.07, 0.02, PNK2); }) },
        earR: { parent: "head", pivot: [0.21, 0.28, 0], geo: buildGeo(function (b) { addBox(b, 0.04, 0.04, 0, 0.12, 0.14, 0.12, PNK); addBox(b, 0.05, 0.04, 0.062, 0.06, 0.07, 0.02, PNK2); }) },
        tail: {
          pivot: [0, 0.3, -0.4],
          geo: buildGeo(function (b) {
            // Long curving pink tail ending in its iconic dipped cream-white tip!
            addBox(b, 0, 0, -0.22, 0.16, 0.16, 0.44, PNK);
            addBox(b, 0, 0.06, -0.5, 0.14, 0.14, 0.24, PNK2);
            addBox(b, 0, 0.12, -0.68, 0.15, 0.15, 0.22, CRM);
          }),
        },
        legFL: { pivot: [-0.2, 0.18, 0.24], geo: buildGeo(function (b) { addBox(b, 0, -0.09, 0, 0.16, 0.18, 0.18, PNK2); addBox(b, 0, -0.16, 0.1, 0.08, 0.05, 0.06, WHT); }) },
        legFR: { pivot: [0.2, 0.18, 0.24], geo: buildGeo(function (b) { addBox(b, 0, -0.09, 0, 0.16, 0.18, 0.18, PNK2); addBox(b, 0, -0.16, 0.1, 0.08, 0.05, 0.06, WHT); }) },
        legBL: { pivot: [-0.2, 0.18, -0.24], geo: buildGeo(function (b) { addBox(b, 0, -0.09, 0, 0.16, 0.18, 0.18, PNK2); addBox(b, 0, -0.16, 0.1, 0.08, 0.05, 0.06, WHT); }) },
        legBR: { pivot: [0.2, 0.18, -0.24], geo: buildGeo(function (b) { addBox(b, 0, -0.09, 0, 0.16, 0.18, 0.18, PNK2); addBox(b, 0, -0.16, 0.1, 0.08, 0.05, 0.06, WHT); }) },
      };
    },

    // Slowbro (#80): upright chubby pink Slowpoke with cream ribbed belly & huge spiral gray Shellder clamped on its tail!
    p80: function () {
      const PNK = 0xf498b4;
      const PNK2 = 0xdc7a98;
      const CRM = 0xf8ecd4;
      const SHL = 0x9ca4b4;
      const SHL2 = 0x7c8496;
      const WHT = 0xffffff;
      const BLK = 0x1e1c24;
      return {
        body: {
          pivot: [0, 0.46, 0],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0, 0, 0.56, 0.58, 0.48, PNK);
            addBox(b, 0, -0.02, 0.245, 0.42, 0.46, 0.04, CRM);
            addBox(b, -0.34, 0.08, 0.1, 0.14, 0.16, 0.24, PNK2);
            addBox(b, 0.34, 0.08, 0.1, 0.14, 0.16, 0.24, PNK2);
          }),
        },
        head: {
          pivot: [0, 0.8, 0.06],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.14, 0, 0.42, 0.32, 0.38, PNK);
            addBox(b, 0, 0.06, 0.22, 0.38, 0.18, 0.16, CRM);
            addBox(b, -0.12, 0.2, 0.195, 0.12, 0.11, 0.02, WHT);
            addBox(b, 0.12, 0.2, 0.195, 0.12, 0.11, 0.02, WHT);
            addBox(b, -0.12, 0.2, 0.21, 0.04, 0.04, 0.015, BLK);
            addBox(b, 0.12, 0.2, 0.21, 0.04, 0.04, 0.015, BLK);
          }),
        },
        tail: {
          pivot: [0, 0.28, -0.26],
          geo: buildGeo(function (b) {
            // Iconic giant spiral gray Shellder clamped onto Slowbro's tail!
            addBox(b, 0, 0.04, -0.22, 0.38, 0.38, 0.42, SHL);
            addBox(b, 0, 0.12, -0.5, 0.28, 0.28, 0.26, SHL2);
            addBox(b, 0, 0.18, -0.68, 0.16, 0.16, 0.16, SHL);
            addBox(b, -0.12, 0.12, -0.02, 0.08, 0.08, 0.04, WHT);
            addBox(b, 0.12, 0.12, -0.02, 0.08, 0.08, 0.04, WHT);
          }),
        },
        legL: { pivot: [-0.2, 0.18, 0.02], geo: buildGeo(function (b) { addBox(b, 0, -0.09, 0.04, 0.18, 0.18, 0.24, PNK2); }) },
        legR: { pivot: [0.2, 0.18, 0.02], geo: buildGeo(function (b) { addBox(b, 0, -0.09, 0.04, 0.18, 0.18, 0.24, PNK2); }) },
      };
    },

    // Sandshrew (#27): yellow brick-patterned armored armadillo with white belly & pointed snout!
    p27: function () {
      const YEL = 0xe8cc6c;
      const YEL2 = 0xc8aa48;
      const WHT = 0xfaf6ec;
      return {
        body: {
          pivot: [0, 0.32, 0],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0, 0, 0.42, 0.4, 0.38, YEL);
            addBox(b, 0, -0.02, 0.195, 0.32, 0.34, 0.03, WHT);
            addBox(b, 0, 0.06, -0.195, 0.36, 0.04, 0.02, YEL2);
            addBox(b, 0, -0.08, -0.195, 0.36, 0.04, 0.02, YEL2);
            addBox(b, -0.26, 0.04, 0.08, 0.11, 0.12, 0.18, YEL2);
            addBox(b, 0.26, 0.04, 0.08, 0.11, 0.12, 0.18, YEL2);
          }),
        },
        head: {
          pivot: [0, 0.56, 0.04],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.14, 0, 0.36, 0.28, 0.36, YEL);
            addBox(b, 0, 0.09, 0.24, 0.18, 0.14, 0.16, YEL);
            addEyes(b, 0.16, 0.185, 0.12, 0.085, 0x222228);
          }),
        },
        tail: { pivot: [0, 0.2, -0.2], geo: buildGeo(function (b) { addBox(b, 0, 0.04, -0.18, 0.16, 0.14, 0.36, YEL2); }) },
        legL: { pivot: [-0.13, 0.12, 0.02], geo: buildGeo(function (b) { addBox(b, 0, -0.06, 0.04, 0.12, 0.12, 0.2, YEL2); }) },
        legR: { pivot: [0.13, 0.12, 0.02], geo: buildGeo(function (b) { addBox(b, 0, -0.06, 0.04, 0.12, 0.12, 0.2, YEL2); }) },
      };
    },

    // Zubat (#41): eyeless blue bat with huge purple-membraned wings, big ears, fanged mouth & twin tail streamers!
    p41: function () {
      const BLU = 0x5478c8;
      const PRP = 0x9c5cb8;
      const WHT = 0xffffff;
      return {
        body: {
          pivot: [0, 0.62, 0],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0, 0, 0.28, 0.34, 0.26, BLU);
            addBox(b, 0, -0.04, 0.135, 0.2, 0.12, 0.02, 0x381830);
            addBox(b, -0.06, 0.0, 0.148, 0.035, 0.05, 0.015, WHT);
            addBox(b, 0.06, 0.0, 0.148, 0.035, 0.05, 0.015, WHT);
            addBox(b, -0.11, 0.26, 0, 0.1, 0.22, 0.08, BLU);
            addBox(b, 0.11, 0.26, 0, 0.1, 0.22, 0.08, BLU);
            addBox(b, -0.08, -0.3, -0.06, 0.05, 0.3, 0.05, BLU);
            addBox(b, 0.08, -0.3, -0.06, 0.05, 0.3, 0.05, BLU);
          }),
        },
        wingL: { pivot: [-0.14, 0.64, 0], geo: buildGeo(function (b) { addBox(b, -0.36, 0.08, 0, 0.66, 0.07, 0.08, BLU); addBox(b, -0.34, -0.06, -0.02, 0.62, 0.26, 0.04, PRP); }) },
        wingR: { pivot: [0.14, 0.64, 0], geo: buildGeo(function (b) { addBox(b, 0.36, 0.08, 0, 0.66, 0.07, 0.08, BLU); addBox(b, 0.34, -0.06, -0.02, 0.62, 0.26, 0.04, PRP); }) },
      };
    },

    // Growlithe (#58): cute orange-and-black tiger-striped fire puppy with fluffy cream chest tuft, head tuft & tail!
    p58: function () {
      const ORG = 0xf0802c;
      const ORG2 = 0xd26418;
      const CRM = 0xf8ecd0;
      const BLK = 0x222026;
      return {
        body: {
          pivot: [0, 0.36, 0],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0, 0, 0.38, 0.32, 0.56, ORG);
            addBox(b, 0, 0.165, -0.08, 0.36, 0.025, 0.08, BLK);
            addBox(b, 0, 0.165, 0.1, 0.36, 0.025, 0.08, BLK);
            addBox(b, 0, 0.02, 0.29, 0.34, 0.3, 0.16, CRM);
          }),
        },
        head: {
          pivot: [0, 0.54, 0.28],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.14, 0.04, 0.34, 0.3, 0.34, ORG);
            addBox(b, 0, 0.08, 0.24, 0.2, 0.14, 0.14, ORG);
            addBox(b, 0, 0.14, 0.32, 0.08, 0.06, 0.03, BLK);
            addBox(b, 0, 0.32, 0.04, 0.24, 0.14, 0.24, CRM);
            addEyes(b, 0.16, 0.215, 0.11, 0.08, BLK);
          }),
        },
        earL: { parent: "head", pivot: [-0.15, 0.28, 0], geo: buildGeo(function (b) { addBox(b, -0.03, 0.07, 0, 0.1, 0.16, 0.08, ORG2); }) },
        earR: { parent: "head", pivot: [0.15, 0.28, 0], geo: buildGeo(function (b) { addBox(b, 0.03, 0.07, 0, 0.1, 0.16, 0.08, ORG2); }) },
        tail: { pivot: [0, 0.42, -0.3], geo: buildGeo(function (b) { addBox(b, 0, 0.12, -0.16, 0.22, 0.22, 0.32, CRM); }) },
        legFL: { pivot: [-0.13, 0.2, 0.18], geo: buildGeo(function (b) { addBox(b, 0, -0.1, 0, 0.11, 0.22, 0.11, ORG2); }) },
        legFR: { pivot: [0.13, 0.2, 0.18], geo: buildGeo(function (b) { addBox(b, 0, -0.1, 0, 0.11, 0.22, 0.11, ORG2); }) },
        legBL: { pivot: [-0.13, 0.2, -0.2], geo: buildGeo(function (b) { addBox(b, 0, -0.1, 0, 0.11, 0.22, 0.11, ORG2); }) },
        legBR: { pivot: [0.13, 0.2, -0.2], geo: buildGeo(function (b) { addBox(b, 0, -0.1, 0, 0.11, 0.22, 0.11, ORG2); }) },
      };
    },

    // Abra (#63): yellow psychic fox-like sleeper with brown shoulder/chest plates & closed horizontal eyes!
    p63: function () {
      const YEL = 0xf4d044;
      const BRN = 0x8c5a32;
      const BLK = 0x222228;
      return {
        body: {
          pivot: [0, 0.42, 0],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0, 0, 0.34, 0.38, 0.28, YEL);
            addBox(b, 0, 0.1, 0.145, 0.32, 0.18, 0.04, BRN);
            addBox(b, -0.22, 0.14, 0, 0.14, 0.14, 0.18, BRN);
            addBox(b, 0.22, 0.14, 0, 0.14, 0.14, 0.18, BRN);
          }),
        },
        head: {
          pivot: [0, 0.66, 0.02],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.14, 0.04, 0.34, 0.26, 0.34, YEL);
            addBox(b, -0.11, 0.15, 0.215, 0.1, 0.03, 0.02, BLK);
            addBox(b, 0.11, 0.15, 0.215, 0.1, 0.03, 0.02, BLK);
            addBox(b, -0.14, 0.3, 0, 0.1, 0.16, 0.08, YEL);
            addBox(b, 0.14, 0.3, 0, 0.1, 0.16, 0.08, YEL);
          }),
        },
        tail: { pivot: [0, 0.28, -0.16], geo: buildGeo(function (b) { addBox(b, 0, 0, -0.18, 0.1, 0.1, 0.36, YEL); addBox(b, 0, 0, -0.22, 0.11, 0.11, 0.08, BRN); }) },
        legL: { pivot: [-0.11, 0.18, 0.04], geo: buildGeo(function (b) { addBox(b, 0, -0.09, 0.02, 0.11, 0.18, 0.16, YEL); }) },
        legR: { pivot: [0.11, 0.18, 0.04], geo: buildGeo(function (b) { addBox(b, 0, -0.09, 0.02, 0.11, 0.18, 0.16, YEL); }) },
      };
    },

    // Golem (#76): giant faceted rocky boulder shell with reptilian olive-gray head, muscular arms & legs!
    p76: function () {
      const RCK = 0x8a8272;
      const RCK2 = 0x6a6254;
      const SKN = 0x747064;
      return {
        body: {
          pivot: [0, 0.56, 0],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0, 0, 0.78, 0.76, 0.76, RCK);
            addBox(b, -0.22, 0.16, 0.39, 0.28, 0.26, 0.06, RCK2);
            addBox(b, 0.22, -0.14, 0.39, 0.28, 0.26, 0.06, RCK2);
            addBox(b, 0, 0.39, -0.1, 0.44, 0.06, 0.42, RCK2);
            addBox(b, -0.48, 0.04, 0.16, 0.22, 0.2, 0.34, SKN);
            addBox(b, 0.48, 0.04, 0.16, 0.22, 0.2, 0.34, SKN);
          }),
        },
        head: {
          pivot: [0, 0.76, 0.38],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.06, 0.08, 0.34, 0.26, 0.3, SKN);
            addEyes(b, 0.1, 0.235, 0.11, 0.075, 0xc82828);
          }),
        },
        legL: { pivot: [-0.24, 0.2, 0.04], geo: buildGeo(function (b) { addBox(b, 0, -0.1, 0.04, 0.22, 0.2, 0.26, SKN); }) },
        legR: { pivot: [0.24, 0.2, 0.04], geo: buildGeo(function (b) { addBox(b, 0, -0.1, 0.04, 0.22, 0.2, 0.26, SKN); }) },
      };
    },

    // Ponyta (#77): sleek cream-white fire horse with blazing orange-and-yellow flame mane, ankles & tail!
    p77: function () {
      const CRM = 0xf8f0dc;
      const BLK = 0x2a262c;
      return {
        body: {
          pivot: [0, 0.56, 0],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0, 0, 0.38, 0.36, 0.74, CRM);
          }),
        },
        head: {
          pivot: [0, 0.88, 0.36],
          geo: buildGeo(function (b) {
            addBox(b, 0, -0.14, -0.06, 0.18, 0.32, 0.2, CRM);
            addBox(b, 0, 0.12, 0.06, 0.28, 0.24, 0.38, CRM);
            addEyes(b, 0.14, 0.255, 0.1, 0.07, 0x222228);
          }),
        },
        flame: {
          parent: "head",
          pivot: [0, 0.26, -0.12],
          glow: true,
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.08, -0.04, 0.16, 0.26, 0.34, 0xff5a18);
            addBox(b, 0, 0.14, -0.04, 0.1, 0.18, 0.24, 0xffe448);
          }),
        },
        tail: {
          pivot: [0, 0.62, -0.4],
          glow: true,
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.12, -0.22, 0.24, 0.32, 0.44, 0xff5a18);
            addBox(b, 0, 0.16, -0.24, 0.14, 0.22, 0.3, 0xffe448);
          }),
        },
        legFL: { pivot: [-0.14, 0.4, 0.24], geo: buildGeo(function (b) { addBox(b, 0, -0.18, 0, 0.1, 0.36, 0.1, CRM); addBox(b, 0, -0.37, 0, 0.11, 0.06, 0.11, BLK); }) },
        legFR: { pivot: [0.14, 0.4, 0.24], geo: buildGeo(function (b) { addBox(b, 0, -0.18, 0, 0.1, 0.36, 0.1, CRM); addBox(b, 0, -0.37, 0, 0.11, 0.06, 0.11, BLK); }) },
        legBL: { pivot: [-0.14, 0.4, -0.26], geo: buildGeo(function (b) { addBox(b, 0, -0.18, 0, 0.1, 0.36, 0.1, CRM); addBox(b, 0, -0.37, 0, 0.11, 0.06, 0.11, BLK); }) },
        legBR: { pivot: [0.14, 0.4, -0.26], geo: buildGeo(function (b) { addBox(b, 0, -0.18, 0, 0.1, 0.36, 0.1, CRM); addBox(b, 0, -0.37, 0, 0.11, 0.06, 0.11, BLK); }) },
      };
    },

    // Tauros (#128): muscular brown bull with huge dark-brown mane, curved silver horns, 3 forehead studs & triple tails!
    p128: function () {
      const BRN = 0xb8844c;
      const MANE = 0x5c3c24;
      const SLV = 0xd8dce4;
      const BLK = 0x222026;
      return {
        body: {
          pivot: [0, 0.58, 0],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0, -0.06, 0.54, 0.46, 0.88, BRN);
            // Massive fluffy dark-brown bull mane!
            addBox(b, 0, 0.12, 0.34, 0.68, 0.58, 0.38, MANE);
          }),
        },
        head: {
          pivot: [0, 0.72, 0.52],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.08, 0.06, 0.42, 0.34, 0.36, BRN);
            // Iconic 3 silver forehead studs + wide curved silver bull horns!
            addBox(b, 0, 0.2, 0.245, 0.07, 0.07, 0.03, SLV);
            addBox(b, -0.09, 0.17, 0.245, 0.06, 0.06, 0.03, SLV);
            addBox(b, 0.09, 0.17, 0.245, 0.06, 0.06, 0.03, SLV);
            addBox(b, -0.32, 0.24, 0.06, 0.24, 0.09, 0.09, SLV);
            addBox(b, 0.32, 0.24, 0.06, 0.24, 0.09, 0.09, SLV);
            addBox(b, -0.4, 0.32, 0.12, 0.09, 0.14, 0.09, SLV);
            addBox(b, 0.4, 0.32, 0.12, 0.09, 0.14, 0.09, SLV);
            addEyes(b, 0.1, 0.245, 0.13, 0.075, BLK);
          }),
        },
        tail: {
          pivot: [0, 0.64, -0.52],
          geo: buildGeo(function (b) {
            // Iconic triple whip tails!
            addBox(b, -0.14, 0.06, -0.22, 0.05, 0.05, 0.44, BRN);
            addBox(b, 0, 0.12, -0.24, 0.05, 0.05, 0.48, BRN);
            addBox(b, 0.14, 0.06, -0.22, 0.05, 0.05, 0.44, BRN);
            addBox(b, -0.14, 0.06, -0.46, 0.1, 0.1, 0.12, MANE);
            addBox(b, 0, 0.12, -0.5, 0.1, 0.1, 0.12, MANE);
            addBox(b, 0.14, 0.06, -0.46, 0.1, 0.1, 0.12, MANE);
          }),
        },
        legFL: { pivot: [-0.2, 0.38, 0.26], geo: buildGeo(function (b) { addBox(b, 0, -0.19, 0, 0.15, 0.38, 0.15, BRN); addBox(b, 0, -0.37, 0, 0.16, 0.06, 0.16, BLK); }) },
        legFR: { pivot: [0.2, 0.38, 0.26], geo: buildGeo(function (b) { addBox(b, 0, -0.19, 0, 0.15, 0.38, 0.15, BRN); addBox(b, 0, -0.37, 0, 0.16, 0.06, 0.16, BLK); }) },
        legBL: { pivot: [-0.2, 0.38, -0.32], geo: buildGeo(function (b) { addBox(b, 0, -0.19, 0, 0.15, 0.38, 0.15, BRN); addBox(b, 0, -0.37, 0, 0.16, 0.06, 0.16, BLK); }) },
        legBR: { pivot: [0.2, 0.38, -0.32], geo: buildGeo(function (b) { addBox(b, 0, -0.19, 0, 0.15, 0.38, 0.15, BRN); addBox(b, 0, -0.37, 0, 0.16, 0.06, 0.16, BLK); }) },
      };
    },

    // Exeggutor (#103): tall palm-tree trunk, 3 expressive cream coconut heads & wide green palm fronds!
    p103: function () {
      const TRK = 0xc49c68;
      const TRK2 = 0xa47c4c;
      const EGG = 0xf4e4b4;
      const GRN = 0x4ca83c;
      const GRN2 = 0x38842c;
      return {
        body: {
          pivot: [0, 0.72, 0],
          geo: buildGeo(function (b) {
            // Sturdy palm-tree trunk
            addBox(b, 0, -0.08, 0, 0.56, 0.88, 0.52, TRK);
            addBox(b, 0, -0.28, 0, 0.62, 0.12, 0.56, TRK2);
            addBox(b, 0, 0.08, 0, 0.58, 0.1, 0.54, TRK2);
            // Iconic THREE coconut heads clustered at the crown!
            addBox(b, 0, 0.52, 0.14, 0.34, 0.34, 0.3, EGG);
            addBox(b, -0.32, 0.46, 0.04, 0.3, 0.3, 0.28, EGG);
            addBox(b, 0.32, 0.46, 0.04, 0.3, 0.3, 0.28, EGG);
            addEyes(b, 0.56, 0.295, 0.09, 0.07, 0x222228);
            // Lush green palm fronds radiating from top!
            addBox(b, -0.44, 0.78, 0, 0.64, 0.1, 0.28, GRN);
            addBox(b, 0.44, 0.78, 0, 0.64, 0.1, 0.28, GRN);
            addBox(b, 0, 0.78, -0.42, 0.32, 0.1, 0.64, GRN2);
            addBox(b, 0, 0.82, 0.36, 0.32, 0.1, 0.54, GRN);
          }),
        },
        legL: { pivot: [-0.2, 0.26, 0.02], geo: buildGeo(function (b) { addBox(b, 0, -0.13, 0.04, 0.2, 0.26, 0.3, TRK2); }) },
        legR: { pivot: [0.2, 0.26, 0.02], geo: buildGeo(function (b) { addBox(b, 0, -0.13, 0.04, 0.2, 0.26, 0.3, TRK2); }) },
      };
    },

    // Chansey (#113): round egg-shaped pink nurse Pokémon, front pouch holding a white egg & 6 side hair-fronds!
    p113: function () {
      const PNK = 0xf8b4c8;
      const PNK2 = 0xe48ca8;
      const PCH = 0xdc7896;
      const WHT = 0xfaf8f2;
      return {
        body: {
          pivot: [0, 0.44, 0],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0, 0, 0.68, 0.66, 0.62, PNK);
            // Iconic front belly pouch holding a white egg!
            addBox(b, 0, -0.12, 0.32, 0.36, 0.24, 0.1, PCH);
            addBox(b, 0, 0.0, 0.33, 0.22, 0.24, 0.12, WHT);
            // Iconic 3-tuft side hair fronds on both sides!
            addBox(b, -0.42, 0.2, 0, 0.22, 0.09, 0.14, PNK2);
            addBox(b, -0.4, 0.08, 0, 0.2, 0.08, 0.12, PNK2);
            addBox(b, 0.42, 0.2, 0, 0.22, 0.09, 0.14, PNK2);
            addBox(b, 0.4, 0.08, 0, 0.2, 0.08, 0.12, PNK2);
            addEyes(b, 0.2, 0.315, 0.14, 0.08, 0x222228);
          }),
        },
        legL: { pivot: [-0.2, 0.1, 0.04], geo: buildGeo(function (b) { addBox(b, 0, -0.05, 0.04, 0.18, 0.1, 0.24, PCH); }) },
        legR: { pivot: [0.2, 0.1, 0.04], geo: buildGeo(function (b) { addBox(b, 0, -0.05, 0.04, 0.18, 0.1, 0.24, PCH); }) },
      };
    },

    // Treecko (#252): sleek green gecko with red belly, big yellow eyes & double-leaf dark green tail!
    p252: function () {
      const GRN = 0x74cc54;
      const GRN2 = 0x3b8c38;
      const RED = 0xdc4444;
      const YEL = 0xf8dc44;
      return {
        body: {
          pivot: [0, 0.36, 0],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0, 0, 0.32, 0.4, 0.3, GRN);
            addBox(b, 0, -0.02, 0.155, 0.24, 0.34, 0.03, RED);
            addBox(b, -0.22, 0.06, 0.08, 0.09, 0.1, 0.18, GRN);
            addBox(b, 0.22, 0.06, 0.08, 0.09, 0.1, 0.18, GRN);
          }),
        },
        head: {
          pivot: [0, 0.6, 0.04],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.14, 0.04, 0.36, 0.28, 0.38, GRN);
            addEyes(b, 0.16, 0.235, 0.12, 0.1, YEL);
          }),
        },
        tail: {
          pivot: [0, 0.24, -0.18],
          geo: buildGeo(function (b) {
            addBox(b, -0.08, 0.06, -0.22, 0.12, 0.16, 0.44, GRN2);
            addBox(b, 0.08, 0.06, -0.22, 0.12, 0.16, 0.44, GRN2);
          }),
        },
        legL: { pivot: [-0.12, 0.14, 0.02], geo: buildGeo(function (b) { addBox(b, 0, -0.07, 0.04, 0.11, 0.14, 0.18, GRN); }) },
        legR: { pivot: [0.12, 0.14, 0.02], geo: buildGeo(function (b) { addBox(b, 0, -0.07, 0.04, 0.11, 0.14, 0.18, GRN); }) },
      };
    },

    // Torchic (#255): fluffy orange chick with golden neck ruff, 3-feather flame head crest & tiny beak!
    p255: function () {
      const ORG = 0xf48430;
      const YEL = 0xf8d444;
      const BLK = 0x222228;
      return {
        body: {
          pivot: [0, 0.28, 0],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0, 0, 0.34, 0.32, 0.36, ORG);
            addBox(b, 0, 0.14, 0, 0.38, 0.12, 0.38, YEL);
          }),
        },
        head: {
          pivot: [0, 0.48, 0.02],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.14, 0, 0.32, 0.28, 0.3, ORG);
            addBox(b, 0, 0.1, 0.19, 0.1, 0.08, 0.12, YEL);
            // Iconic 3-feather yellow flame crest on top of head!
            addBox(b, 0, 0.34, 0.02, 0.1, 0.18, 0.1, YEL);
            addBox(b, -0.1, 0.3, 0, 0.08, 0.14, 0.08, YEL);
            addBox(b, 0.1, 0.3, 0, 0.08, 0.14, 0.08, YEL);
            addEyes(b, 0.16, 0.155, 0.1, 0.08, BLK);
          }),
        },
        legL: { pivot: [-0.09, 0.12, 0.02], geo: buildGeo(function (b) { addBox(b, 0, -0.06, 0.02, 0.07, 0.12, 0.14, YEL); }) },
        legR: { pivot: [0.09, 0.12, 0.02], geo: buildGeo(function (b) { addBox(b, 0, -0.06, 0.02, 0.07, 0.12, 0.14, YEL); }) },
      };
    },

    // Mudkip (#258): cute blue mud-fish quadruped with tall head fin, orange star cheeks & light-blue tail fin!
    p258: function () {
      const BLU = 0x54a8e4;
      const LBL = 0xccecfc;
      const ORG = 0xf49434;
      const BLK = 0x222228;
      return {
        body: {
          pivot: [0, 0.26, 0],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0, 0, 0.34, 0.26, 0.44, BLU);
            addBox(b, 0, -0.08, 0.02, 0.26, 0.12, 0.36, LBL);
          }),
        },
        head: {
          pivot: [0, 0.38, 0.22],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.14, 0.04, 0.36, 0.28, 0.34, BLU);
            addBox(b, 0, 0.04, 0.08, 0.34, 0.1, 0.28, LBL);
            // Tall dorsal head fin!
            addBox(b, 0, 0.38, 0.02, 0.08, 0.26, 0.24, BLU);
            // Iconic orange spiky cheek gills!
            addBox(b, -0.22, 0.1, 0.08, 0.12, 0.12, 0.12, ORG);
            addBox(b, 0.22, 0.1, 0.08, 0.12, 0.12, 0.12, ORG);
            addEyes(b, 0.16, 0.215, 0.11, 0.07, BLK);
          }),
        },
        tail: { pivot: [0, 0.28, -0.24], geo: buildGeo(function (b) { addBox(b, 0, 0.12, -0.14, 0.07, 0.3, 0.28, LBL); }) },
        legFL: { pivot: [-0.12, 0.14, 0.12], geo: buildGeo(function (b) { addBox(b, 0, -0.07, 0, 0.1, 0.14, 0.1, BLU); }) },
        legFR: { pivot: [0.12, 0.14, 0.12], geo: buildGeo(function (b) { addBox(b, 0, -0.07, 0, 0.1, 0.14, 0.1, BLU); }) },
        legBL: { pivot: [-0.12, 0.14, -0.14], geo: buildGeo(function (b) { addBox(b, 0, -0.07, 0, 0.1, 0.14, 0.1, BLU); }) },
        legBR: { pivot: [0.12, 0.14, -0.14], geo: buildGeo(function (b) { addBox(b, 0, -0.07, 0, 0.1, 0.14, 0.1, BLU); }) },
      };
    },

    // Gardevoir (#282): graceful flowing white gown with emerald inner dress, green bob hair & red chest horn!
    p282: function () {
      const WHT = 0xf6faf6;
      const GRN = 0x64c468;
      const RED = 0xe84458;
      return {
        body: {
          pivot: [0, 0.62, 0],
          geo: buildGeo(function (b) {
            // Flowing white gown with green lining
            addBox(b, 0, -0.34, 0, 0.56, 0.48, 0.48, WHT);
            addBox(b, 0, -0.34, 0.245, 0.24, 0.44, 0.02, GRN);
            addBox(b, 0, 0.14, 0, 0.34, 0.44, 0.26, WHT);
            // Iconic crimson heart-horn on chest!
            addBox(b, 0, 0.18, 0.15, 0.07, 0.22, 0.14, RED);
          }),
        },
        head: {
          pivot: [0, 1.0, 0.02],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.16, 0, 0.32, 0.3, 0.32, WHT);
            // Iconic sweeping green bob haircut!
            addBox(b, 0, 0.3, -0.02, 0.38, 0.14, 0.36, GRN);
            addBox(b, -0.2, 0.14, -0.02, 0.1, 0.32, 0.32, GRN);
            addBox(b, 0.2, 0.14, -0.02, 0.1, 0.32, 0.32, GRN);
            addBox(b, 0, 0.14, -0.18, 0.36, 0.3, 0.1, GRN);
            addEyes(b, 0.16, 0.165, 0.09, 0.08, RED);
          }),
        },
        wingL: { pivot: [-0.22, 0.84, 0], geo: buildGeo(function (b) { addBox(b, -0.1, -0.16, 0.06, 0.1, 0.34, 0.12, GRN); }) },
        wingR: { pivot: [0.22, 0.84, 0], geo: buildGeo(function (b) { addBox(b, 0.1, -0.16, 0.06, 0.1, 0.34, 0.12, GRN); }) },
      };
    },

    // Metagross (#376): heavy steel-blue spider-tank with iconic gleaming silver 'X' across its face & 4 armored legs!
    p376: function () {
      const BLU = 0x5888b8;
      const BLU2 = 0x3e6894;
      const SLV = 0xe4e8f0;
      const RED = 0xe83844;
      return {
        body: {
          pivot: [0, 0.56, 0],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0, 0, 0.86, 0.44, 0.78, BLU);
            // Iconic gleaming silver 'X' face cross!
            addRotZBox(b, 0, 0, 0.41, 0.62, 0.11, 0.07, Math.PI / 4, SLV);
            addRotZBox(b, 0, 0, 0.41, 0.62, 0.11, 0.07, -Math.PI / 4, SLV);
            // Glowing crimson eyes peeking beside the X
            addBox(b, -0.24, 0.04, 0.4, 0.1, 0.07, 0.03, RED);
            addBox(b, 0.24, 0.04, 0.4, 0.1, 0.07, 0.03, RED);
          }),
        },
        legFL: { pivot: [-0.46, 0.44, 0.3], geo: buildGeo(function (b) { addBox(b, -0.12, -0.2, 0.1, 0.24, 0.48, 0.24, BLU2); addBox(b, -0.12, -0.42, 0.18, 0.22, 0.08, 0.16, SLV); }) },
        legFR: { pivot: [0.46, 0.44, 0.3], geo: buildGeo(function (b) { addBox(b, 0.12, -0.2, 0.1, 0.24, 0.48, 0.24, BLU2); addBox(b, 0.12, -0.42, 0.18, 0.22, 0.08, 0.16, SLV); }) },
        legBL: { pivot: [-0.46, 0.44, -0.3], geo: buildGeo(function (b) { addBox(b, -0.12, -0.2, -0.1, 0.24, 0.48, 0.24, BLU2); addBox(b, -0.12, -0.42, -0.18, 0.22, 0.08, 0.16, SLV); }) },
        legBR: { pivot: [0.46, 0.44, -0.3], geo: buildGeo(function (b) { addBox(b, 0.12, -0.2, -0.1, 0.24, 0.48, 0.24, BLU2); addBox(b, 0.12, -0.42, -0.18, 0.22, 0.08, 0.16, SLV); }) },
      };
    },

    // Rayquaza (#384): emerald sky-dragon serpent with yellow ring markings, red-trimmed fins & sweeping head horns!
    p384: function () {
      const GRN = 0x4ca858;
      const GRN2 = 0x347c3e;
      const YEL = 0xf4dc48;
      const RED = 0xe84444;
      return {
        body: {
          pivot: [0, 0.72, 0],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0, 0, 0.38, 0.38, 0.92, GRN);
            // Yellow ring markings + red-trimmed fins
            addBox(b, 0, 0.195, -0.2, 0.22, 0.03, 0.16, YEL);
            addBox(b, 0, 0.195, 0.2, 0.22, 0.03, 0.16, YEL);
            addBox(b, -0.3, 0.06, 0.1, 0.26, 0.12, 0.36, GRN2);
            addBox(b, 0.3, 0.06, 0.1, 0.26, 0.12, 0.36, GRN2);
            addBox(b, -0.44, 0.06, 0.1, 0.04, 0.12, 0.34, RED);
            addBox(b, 0.44, 0.06, 0.1, 0.04, 0.12, 0.34, RED);
          }),
        },
        head: {
          pivot: [0, 0.86, 0.52],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.12, 0.1, 0.4, 0.32, 0.52, GRN);
            addBox(b, -0.22, 0.28, -0.16, 0.1, 0.12, 0.48, GRN2);
            addBox(b, 0.22, 0.28, -0.16, 0.1, 0.12, 0.48, GRN2);
            addBox(b, 0, 0.02, 0.36, 0.34, 0.06, 0.04, RED);
            addEyes(b, 0.16, 0.365, 0.14, 0.09, YEL);
          }),
        },
        tail: {
          pivot: [0, 0.7, -0.48],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.04, -0.36, 0.3, 0.3, 0.72, GRN);
            addBox(b, 0, 0.06, -0.82, 0.48, 0.1, 0.28, RED);
          }),
        },
      };
    },

    // Piplup (#393): adorable blue penguin chick with white face mask, yellow beak & light-blue belly with 2 white buttons!
    p393: function () {
      const BLU = 0x3b78c8;
      const LBL = 0x74c4f4;
      const WHT = 0xf8fafc;
      const YEL = 0xf8cc34;
      return {
        body: {
          pivot: [0, 0.28, 0],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0, 0, 0.34, 0.34, 0.32, LBL);
            // Iconic royal-blue cape + 2 white belly buttons!
            addBox(b, 0, 0.12, -0.04, 0.38, 0.14, 0.34, BLU);
            addBox(b, -0.08, -0.02, 0.165, 0.07, 0.07, 0.02, WHT);
            addBox(b, 0.08, -0.02, 0.165, 0.07, 0.07, 0.02, WHT);
            addBox(b, -0.22, 0.02, 0.02, 0.1, 0.22, 0.14, BLU);
            addBox(b, 0.22, 0.02, 0.02, 0.1, 0.22, 0.14, BLU);
          }),
        },
        head: {
          pivot: [0, 0.48, 0.02],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.16, 0, 0.36, 0.32, 0.34, BLU);
            addBox(b, 0, 0.14, 0.175, 0.3, 0.24, 0.03, WHT);
            addBox(b, 0, 0.24, 0.185, 0.1, 0.1, 0.03, LBL);
            addBox(b, 0, 0.1, 0.22, 0.12, 0.09, 0.12, YEL);
            addEyes(b, 0.18, 0.19, 0.1, 0.075, 0x222228);
          }),
        },
        legL: { pivot: [-0.1, 0.08, 0.02], geo: buildGeo(function (b) { addBox(b, 0, -0.04, 0.04, 0.11, 0.08, 0.16, YEL); }) },
        legR: { pivot: [0.1, 0.08, 0.02], geo: buildGeo(function (b) { addBox(b, 0, -0.04, 0.04, 0.11, 0.08, 0.16, YEL); }) },
      };
    },

    // Garchomp (#445): fierce navy-blue land shark dragon, red belly, yellow star on snout, hammerhead horns & arm fins!
    p445: function () {
      const BLU = 0x3c548c;
      const BLU2 = 0x2c3e6c;
      const RED = 0xdc443c;
      const YEL = 0xf4cc3c;
      const WHT = 0xf4f4f6;
      return {
        body: {
          pivot: [0, 0.64, 0],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.04, 0, 0.56, 0.64, 0.46, BLU);
            addBox(b, 0, 0.04, 0.235, 0.38, 0.52, 0.04, RED);
            addBox(b, 0, -0.18, 0.238, 0.26, 0.14, 0.04, YEL);
            // Tall shark dorsal fin on back!
            addBox(b, 0, 0.24, -0.34, 0.1, 0.38, 0.28, BLU2);
            // Wing-like shark scythe arms
            addBox(b, -0.42, 0.14, 0.06, 0.32, 0.16, 0.36, BLU);
            addBox(b, 0.42, 0.14, 0.06, 0.32, 0.16, 0.36, BLU);
            addBox(b, -0.58, 0.14, 0.16, 0.1, 0.12, 0.16, WHT);
            addBox(b, 0.58, 0.14, 0.16, 0.1, 0.12, 0.16, WHT);
          }),
        },
        head: {
          pivot: [0, 1.04, 0.12],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.14, 0.06, 0.4, 0.28, 0.46, BLU);
            addBox(b, 0, 0.04, 0.14, 0.32, 0.1, 0.36, RED);
            addBox(b, 0, 0.22, 0.295, 0.1, 0.1, 0.03, YEL);
            // Iconic hammerhead side jet-horns!
            addBox(b, -0.32, 0.16, 0.02, 0.26, 0.14, 0.22, BLU2);
            addBox(b, 0.32, 0.16, 0.02, 0.26, 0.14, 0.22, BLU2);
            addEyes(b, 0.18, 0.295, 0.12, 0.08, YEL);
          }),
        },
        tail: { pivot: [0, 0.42, -0.26], geo: buildGeo(function (b) { addBox(b, 0, 0, -0.32, 0.22, 0.22, 0.64, BLU2); }) },
        legL: { pivot: [-0.2, 0.32, 0.02], geo: buildGeo(function (b) { addBox(b, 0, -0.16, 0.02, 0.2, 0.32, 0.24, BLU2); }) },
        legR: { pivot: [0.2, 0.32, 0.02], geo: buildGeo(function (b) { addBox(b, 0, -0.16, 0.02, 0.2, 0.32, 0.24, BLU2); }) },
      };
    },

    // Lucario (#448): athletic blue-and-black aura jackal with cream chest fur, chest spike, pointed ears & aura sensors!
    p448: function () {
      const BLU = 0x4478bc;
      const BLK = 0x22242c;
      const CRM = 0xf4e4a4;
      const WHT = 0xf4f6fa;
      const RED = 0xdc343c;
      return {
        body: {
          pivot: [0, 0.62, 0],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.06, 0, 0.42, 0.5, 0.32, CRM);
            addBox(b, 0, 0.22, 0, 0.46, 0.14, 0.34, BLK);
            // Iconic white aura chest spike!
            addBox(b, 0, 0.1, 0.19, 0.08, 0.08, 0.12, WHT);
            addBox(b, 0, -0.2, 0, 0.48, 0.24, 0.34, BLU);
          }),
        },
        head: {
          pivot: [0, 0.94, 0.04],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.16, 0, 0.34, 0.3, 0.36, BLU);
            addBox(b, 0, 0.1, 0.24, 0.2, 0.14, 0.18, BLU);
            // Iconic black aura face-mask + trailing aura sensor dreadlocks!
            addBox(b, 0, 0.18, 0.185, 0.35, 0.1, 0.03, BLK);
            addBox(b, -0.16, 0.08, -0.22, 0.08, 0.24, 0.1, BLK);
            addBox(b, 0.16, 0.08, -0.22, 0.08, 0.24, 0.1, BLK);
            addEyes(b, 0.18, 0.2, 0.1, 0.075, RED);
          }),
        },
        earL: { parent: "head", pivot: [-0.12, 0.32, 0], geo: buildGeo(function (b) { addBox(b, -0.02, 0.12, 0, 0.1, 0.26, 0.1, BLU); }) },
        earR: { parent: "head", pivot: [0.12, 0.32, 0], geo: buildGeo(function (b) { addBox(b, 0.02, 0.12, 0, 0.1, 0.26, 0.1, BLU); }) },
        wingL: { pivot: [-0.28, 0.8, 0.04], geo: buildGeo(function (b) { addBox(b, -0.06, -0.16, 0.06, 0.12, 0.34, 0.14, BLK); addBox(b, -0.06, -0.32, 0.14, 0.06, 0.06, 0.08, WHT); }) },
        wingR: { pivot: [0.28, 0.8, 0.04], geo: buildGeo(function (b) { addBox(b, 0.06, -0.16, 0.06, 0.12, 0.34, 0.14, BLK); addBox(b, 0.06, -0.32, 0.14, 0.06, 0.06, 0.08, WHT); }) },
        tail: { pivot: [0, 0.44, -0.2], geo: buildGeo(function (b) { addBox(b, 0, 0.04, -0.18, 0.12, 0.12, 0.36, BLU); }) },
        legL: { pivot: [-0.14, 0.32, 0], geo: buildGeo(function (b) { addBox(b, 0, -0.16, 0, 0.15, 0.32, 0.16, BLK); }) },
        legR: { pivot: [0.14, 0.32, 0], geo: buildGeo(function (b) { addBox(b, 0, -0.16, 0, 0.15, 0.32, 0.16, BLK); }) },
      };
    },

    // Glaceon (#471): Conservation Park Ice Zone resident! Pale ice-blue fox with dark-teal crest cap & hanging ear-braids!
    p471: function () {
      const ICE = 0x8ce0f4;
      const ICE2 = 0x6ec4dc;
      const TEAL = 0x2c6c84;
      const DRK = 0x244c68;
      return {
        body: {
          pivot: [0, 0.36, 0],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0, -0.02, 0.38, 0.32, 0.58, ICE);
            addBox(b, 0, 0.165, -0.12, 0.18, 0.03, 0.22, TEAL);
          }),
        },
        head: {
          pivot: [0, 0.52, 0.28],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.16, 0.08, 0.38, 0.34, 0.36, ICE);
            // Iconic teal diamond crown cap + hanging ice-crystal side braids!
            addBox(b, 0, 0.34, 0.08, 0.36, 0.09, 0.36, TEAL);
            addBox(b, -0.22, 0.04, 0.14, 0.09, 0.34, 0.09, ICE2);
            addBox(b, -0.22, -0.12, 0.14, 0.1, 0.1, 0.1, DRK);
            addBox(b, 0.22, 0.04, 0.14, 0.09, 0.34, 0.09, ICE2);
            addBox(b, 0.22, -0.12, 0.14, 0.1, 0.1, 0.1, DRK);
            addEyes(b, 0.18, 0.265, 0.11, 0.085, DRK);
          }),
        },
        earL: { parent: "head", pivot: [-0.14, 0.34, 0.04], geo: buildGeo(function (b) { addBox(b, -0.05, 0.16, 0, 0.11, 0.32, 0.08, ICE); addBox(b, -0.05, 0.26, 0, 0.12, 0.1, 0.09, TEAL); }) },
        earR: { parent: "head", pivot: [0.14, 0.34, 0.04], geo: buildGeo(function (b) { addBox(b, 0.05, 0.16, 0, 0.11, 0.32, 0.08, ICE); addBox(b, 0.05, 0.26, 0, 0.12, 0.1, 0.09, TEAL); }) },
        tail: {
          pivot: [0, 0.38, -0.32],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.1, -0.18, 0.1, 0.1, 0.36, ICE);
            addBox(b, 0, 0.16, -0.38, 0.18, 0.14, 0.22, TEAL);
          }),
        },
        legFL: { pivot: [-0.12, 0.2, 0.18], geo: buildGeo(function (b) { addBox(b, 0, -0.06, 0, 0.11, 0.14, 0.11, ICE); addBox(b, 0, -0.16, 0, 0.11, 0.1, 0.11, DRK); }) },
        legFR: { pivot: [0.12, 0.2, 0.18], geo: buildGeo(function (b) { addBox(b, 0, -0.06, 0, 0.11, 0.14, 0.11, ICE); addBox(b, 0, -0.16, 0, 0.11, 0.1, 0.11, DRK); }) },
        legBL: { pivot: [-0.12, 0.2, -0.2], geo: buildGeo(function (b) { addBox(b, 0, -0.06, 0, 0.11, 0.14, 0.11, ICE); addBox(b, 0, -0.16, 0, 0.11, 0.1, 0.11, DRK); }) },
        legBR: { pivot: [0.12, 0.2, -0.2], geo: buildGeo(function (b) { addBox(b, 0, -0.06, 0, 0.11, 0.14, 0.11, ICE); addBox(b, 0, -0.16, 0, 0.11, 0.1, 0.11, DRK); }) },
      };
    },

    // --- Organic Sludge Models (Muk #89 & Grimer #88) ---

    // Muk (#89): amorphous spreading purple sludge mass, asymmetrical puddle lobes, overhanging angry brow, gaping melting mouth & dripping arms!
    p89: function () {
      const PRP = 0x8c62a6;
      const PRP2 = 0x70488a;
      const DRK = 0x563270;
      const HI = 0xa87ec2;
      const MTH = 0x42142c;
      const TNG = 0xc44c74;
      const WHT = 0xf8f8fc;
      const BLK = 0x1a1820;
      return {
        body: {
          pivot: [0, 0.36, 0],
          geo: buildGeo(function (b) {
            // Wide, irregular, asymmetrical oozing sludge puddle base (multiple overlapping organic lobes!)
            addBox(b, 0, -0.32, -0.04, 1.08, 0.1, 0.96, PRP2);
            addBox(b, -0.28, -0.31, 0.24, 0.54, 0.09, 0.48, DRK);
            addBox(b, 0.32, -0.31, 0.18, 0.52, 0.09, 0.44, PRP);
            addBox(b, 0.14, -0.31, -0.34, 0.64, 0.09, 0.44, DRK);
            addBox(b, -0.38, -0.32, -0.26, 0.46, 0.08, 0.46, PRP2);
            // Stepped mid-sludge oozing folds & melting ripples
            addBox(b, 0, -0.18, -0.02, 0.86, 0.22, 0.72, PRP);
            addBox(b, -0.34, -0.2, 0.14, 0.34, 0.18, 0.36, PRP2);
            addBox(b, 0.32, -0.22, -0.1, 0.36, 0.16, 0.42, DRK);
            addBox(b, 0.06, -0.16, 0.3, 0.46, 0.16, 0.22, PRP2);
            // Hunched, amorphous melting upper torso & asymmetric crown ridge
            addBox(b, 0, 0.08, 0, 0.68, 0.34, 0.54, PRP);
            addBox(b, -0.12, 0.26, -0.04, 0.52, 0.2, 0.44, PRP2);
            addBox(b, 0.14, 0.24, -0.06, 0.4, 0.18, 0.4, PRP);
            addBox(b, -0.04, 0.37, -0.06, 0.36, 0.1, 0.32, HI);
            // Glossy sludge highlights on oozing folds
            addBox(b, -0.26, 0.14, 0.24, 0.14, 0.08, 0.08, HI);
            addBox(b, 0.28, -0.04, 0.28, 0.12, 0.08, 0.08, HI);
            // Iconic heavy-lidded angry overhanging sludge brow!
            addBox(b, 0, 0.24, 0.26, 0.58, 0.09, 0.14, DRK);
            addBox(b, -0.16, 0.21, 0.31, 0.2, 0.05, 0.06, PRP2);
            addBox(b, 0.16, 0.21, 0.31, 0.2, 0.05, 0.06, PRP2);
            // Narrow fierce white eyes peeking under the melting brow
            addBox(b, -0.15, 0.16, 0.285, 0.17, 0.075, 0.03, WHT);
            addBox(b, 0.15, 0.16, 0.285, 0.17, 0.075, 0.03, WHT);
            addBox(b, -0.13, 0.16, 0.305, 0.055, 0.055, 0.02, BLK);
            addBox(b, 0.13, 0.16, 0.305, 0.055, 0.055, 0.02, BLK);
            // Enormous gaping melting dark-maroon mouth + oozing pink tongue & sludge strands!
            addBox(b, 0, -0.02, 0.28, 0.5, 0.22, 0.08, MTH);
            addBox(b, -0.12, 0.06, 0.325, 0.05, 0.1, 0.02, PRP);
            addBox(b, 0.14, 0.05, 0.325, 0.05, 0.12, 0.02, PRP2);
            addBox(b, 0.02, -0.1, 0.32, 0.28, 0.08, 0.1, TNG);
            addBox(b, 0.04, -0.17, 0.36, 0.18, 0.1, 0.08, TNG);
          }),
        },
        wingR: {
          pivot: [0.38, 0.5, 0.08],
          geo: buildGeo(function (b) {
            // Raised reaching right sludge arm with thick dripping fingers!
            addBox(b, 0.16, 0.08, 0.16, 0.24, 0.22, 0.38, PRP);
            addBox(b, 0.24, 0.12, 0.38, 0.28, 0.18, 0.22, PRP2);
            // Dripping sludge fingers hanging downward
            addBox(b, 0.14, -0.04, 0.44, 0.08, 0.24, 0.08, PRP);
            addBox(b, 0.24, -0.08, 0.46, 0.08, 0.28, 0.08, DRK);
            addBox(b, 0.34, -0.02, 0.42, 0.08, 0.2, 0.08, PRP2);
          }),
        },
        wingL: {
          pivot: [-0.38, 0.42, 0.06],
          geo: buildGeo(function (b) {
            // Lower drooping left sludge arm oozing downward!
            addBox(b, -0.18, -0.06, 0.12, 0.26, 0.22, 0.32, PRP2);
            addBox(b, -0.28, -0.2, 0.22, 0.24, 0.2, 0.24, DRK);
            addBox(b, -0.24, -0.32, 0.26, 0.1, 0.14, 0.1, PRP);
            addBox(b, -0.34, -0.3, 0.2, 0.09, 0.12, 0.09, PRP2);
          }),
        },
        tail: {
          pivot: [0, 0.12, -0.44],
          geo: buildGeo(function (b) {
            // Trailing irregular oozing sludge puddle tail!
            addBox(b, 0, -0.04, -0.18, 0.56, 0.12, 0.38, PRP2);
            addBox(b, -0.12, -0.06, -0.44, 0.36, 0.08, 0.28, DRK);
            addBox(b, 0.16, -0.07, -0.38, 0.26, 0.07, 0.24, PRP);
          }),
        },
      };
    },

    // Grimer (#88): smaller cheerful purple sludge pile with irregular oozing puddle base, wide grin & outstretched arms!
    p88: function () {
      const PRP = 0x9468b0;
      const PRP2 = 0x764e92;
      const DRK = 0x5c3876;
      const MTH = 0x581c38;
      const WHT = 0xffffff;
      const BLK = 0x1e1c24;
      return {
        body: {
          pivot: [0, 0.28, 0],
          geo: buildGeo(function (b) {
            // Irregular oozing puddle skirt
            addBox(b, 0, -0.24, 0, 0.78, 0.09, 0.72, PRP2);
            addBox(b, -0.22, -0.23, 0.18, 0.36, 0.08, 0.32, DRK);
            addBox(b, 0.24, -0.23, -0.16, 0.34, 0.08, 0.32, PRP);
            // Plump melting dome body
            addBox(b, 0, -0.04, 0, 0.56, 0.34, 0.48, PRP);
            addBox(b, 0, 0.18, -0.02, 0.42, 0.16, 0.38, PRP2);
            // Big cheerful round eyes + huge joyful gaping grin!
            addBox(b, -0.12, 0.12, 0.245, 0.14, 0.13, 0.025, WHT);
            addBox(b, 0.12, 0.12, 0.245, 0.14, 0.13, 0.025, WHT);
            addBox(b, -0.11, 0.12, 0.262, 0.05, 0.05, 0.015, BLK);
            addBox(b, 0.11, 0.12, 0.262, 0.05, 0.05, 0.015, BLK);
            addBox(b, 0, -0.06, 0.245, 0.38, 0.16, 0.05, MTH);
          }),
        },
        wingL: {
          pivot: [-0.28, 0.34, 0.06],
          geo: buildGeo(function (b) {
            addBox(b, -0.14, 0.04, 0.12, 0.22, 0.16, 0.26, PRP);
            addBox(b, -0.2, -0.06, 0.22, 0.14, 0.14, 0.1, PRP2);
          }),
        },
        wingR: {
          pivot: [0.28, 0.34, 0.06],
          geo: buildGeo(function (b) {
            addBox(b, 0.14, 0.04, 0.12, 0.22, 0.16, 0.26, PRP);
            addBox(b, 0.2, -0.06, 0.22, 0.14, 0.14, 0.1, PRP2);
          }),
        },
        tail: { pivot: [0, 0.08, -0.34], geo: buildGeo(function (b) { addBox(b, 0, -0.03, -0.14, 0.38, 0.09, 0.28, DRK); }) },
      };
    },

    // --- 16 Unusual-Silhouette Official-Accuracy Gen 1 Models ---

    // Dugtrio (#51): three brown Diglett pillars at staggered heights in a rocky dirt mound!
    p51: function () {
      const BRN = 0xa87448;
      const DRT = 0x7c5434;
      const RCK = 0x8e887e;
      const PNK = 0xf47c94;
      const BLK = 0x222228;
      const WHT = 0xffffff;
      function addMole(b, ox, oz, h) {
        addBox(b, ox, h * 0.5 - 0.14, oz, 0.28, h, 0.28, BRN);
        addBox(b, ox - 0.07, h - 0.28, oz + 0.145, 0.045, 0.09, 0.02, BLK);
        addBox(b, ox + 0.07, h - 0.28, oz + 0.145, 0.045, 0.09, 0.02, BLK);
        addBox(b, ox - 0.07, h - 0.25, oz + 0.155, 0.02, 0.025, 0.015, WHT);
        addBox(b, ox + 0.07, h - 0.25, oz + 0.155, 0.02, 0.025, 0.015, WHT);
        addBox(b, ox, h - 0.36, oz + 0.165, 0.12, 0.07, 0.07, PNK);
      }
      return {
        body: {
          pivot: [0, 0.26, 0],
          geo: buildGeo(function (b) {
            addBox(b, 0, -0.2, 0, 0.88, 0.14, 0.78, DRT);
            addBox(b, -0.34, -0.14, 0.26, 0.18, 0.12, 0.18, RCK);
            addBox(b, 0.34, -0.14, -0.2, 0.18, 0.12, 0.18, RCK);
            addMole(b, 0, -0.1, 0.56);
            addMole(b, -0.24, 0.14, 0.42);
            addMole(b, 0.24, 0.12, 0.48);
          }),
        },
      };
    },

    // Magneton (#82): three fused Magnemite spheres in a triangle with 6 red/blue horseshoe magnets!
    p82: function () {
      const STL = 0xb8c4d0;
      const STL2 = 0x8e9aa6;
      const RED = 0xe83834;
      const BLU = 0x3c78d8;
      const BLK = 0x222228;
      const WHT = 0xffffff;
      function addUnit(b, ox, oy, oz) {
        addBox(b, ox, oy, oz, 0.32, 0.32, 0.32, STL);
        addBox(b, ox, oy + 0.22, oz, 0.08, 0.1, 0.08, STL2);
        addBox(b, ox, oy + 0.02, oz + 0.165, 0.18, 0.18, 0.02, WHT);
        addBox(b, ox, oy + 0.02, oz + 0.18, 0.06, 0.06, 0.015, BLK);
      }
      return {
        body: {
          pivot: [0, 0.58, 0],
          geo: buildGeo(function (b) {
            addUnit(b, 0, 0.2, 0);
            addUnit(b, -0.24, -0.14, 0.04);
            addUnit(b, 0.24, -0.14, 0.04);
            // Outer horseshoe magnets
            addBox(b, -0.46, -0.14, 0.04, 0.12, 0.26, 0.09, STL2);
            addBox(b, -0.54, -0.04, 0.04, 0.12, 0.07, 0.09, RED);
            addBox(b, -0.54, -0.24, 0.04, 0.12, 0.07, 0.09, BLU);
            addBox(b, 0.46, -0.14, 0.04, 0.12, 0.26, 0.09, STL2);
            addBox(b, 0.54, -0.04, 0.04, 0.12, 0.07, 0.09, BLU);
            addBox(b, 0.54, -0.24, 0.04, 0.12, 0.07, 0.09, RED);
            addBox(b, -0.24, 0.22, 0, 0.14, 0.07, 0.08, RED);
            addBox(b, 0.24, 0.22, 0, 0.14, 0.07, 0.08, BLU);
          }),
        },
      };
    },

    // Dodrio (#85): fluffy brown ostrich body with THREE long necks, THREE fierce crested heads & pink tail plumes!
    p85: function () {
      const BRN = 0xb48454;
      const BRN2 = 0x8c6038;
      const BLK = 0x22222c;
      const TAN = 0xe8c488;
      const PNK = 0xf4a8c4;
      function addBirdHead(b, ox, oy, oz) {
        addBox(b, ox, oy - 0.18, oz, 0.11, 0.38, 0.11, BRN);
        addBox(b, ox, oy + 0.06, oz + 0.04, 0.22, 0.2, 0.24, BRN);
        addBox(b, ox, oy + 0.02, oz + 0.22, 0.09, 0.07, 0.18, TAN);
        addBox(b, ox, oy + 0.22, oz - 0.02, 0.06, 0.16, 0.14, BLK);
        addEyes(b, oy + 0.08, oz + 0.165, 0.07, 0.055, BLK);
      }
      return {
        body: {
          pivot: [0, 0.58, 0],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0, 0, 0.58, 0.44, 0.62, BRN);
            addBox(b, 0, -0.02, 0.22, 0.5, 0.24, 0.26, BLK);
            addBirdHead(b, 0, 0.58, 0.16);
            addBirdHead(b, -0.28, 0.46, 0.18);
            addBirdHead(b, 0.28, 0.46, 0.18);
          }),
        },
        tail: { pivot: [0, 0.64, -0.32], geo: buildGeo(function (b) { addBox(b, 0, 0.1, -0.14, 0.28, 0.26, 0.28, PNK); }) },
        legL: { pivot: [-0.16, 0.36, 0], geo: buildGeo(function (b) { addBox(b, 0, -0.18, 0, 0.09, 0.36, 0.1, TAN); addBox(b, 0, -0.34, 0.06, 0.16, 0.06, 0.2, BRN2); }) },
        legR: { pivot: [0.16, 0.36, 0], geo: buildGeo(function (b) { addBox(b, 0, -0.18, 0, 0.09, 0.36, 0.1, TAN); addBox(b, 0, -0.34, 0.06, 0.16, 0.06, 0.2, BRN2); }) },
      };
    },

    // Shellder (#90): hinged purple clam shell with peering eyes & iconic bright pink tongue sticking out!
    p90: function () {
      const PRP = 0x7a5ca8;
      const PRP2 = 0x5c4288;
      const BLK = 0x1a1822;
      const PNK = 0xf46888;
      const WHT = 0xffffff;
      return {
        body: {
          pivot: [0, 0.26, 0],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.12, -0.04, 0.54, 0.18, 0.5, PRP);
            addBox(b, 0, -0.12, -0.04, 0.54, 0.16, 0.5, PRP2);
            addBox(b, 0, 0, 0.02, 0.42, 0.18, 0.36, BLK);
            addBox(b, -0.11, 0.04, 0.205, 0.1, 0.09, 0.02, WHT);
            addBox(b, 0.11, 0.04, 0.205, 0.1, 0.09, 0.02, WHT);
            addBox(b, -0.1, 0.04, 0.218, 0.04, 0.04, 0.015, BLK);
            addBox(b, 0.1, 0.04, 0.218, 0.04, 0.04, 0.015, BLK);
            // Iconic bright pink tongue sticking straight out!
            addBox(b, 0, -0.06, 0.3, 0.18, 0.07, 0.26, PNK);
          }),
        },
      };
    },

    // Cloyster (#91): jagged spiked purple bivalve armor shell, cream inner shell & menacing black pearl face!
    p91: function () {
      const PRP = 0x7c5ca8;
      const PRP2 = 0x5c4284;
      const CRM = 0xe8e4dc;
      const BLK = 0x1c1a24;
      const WHT = 0xffffff;
      return {
        body: {
          pivot: [0, 0.54, 0],
          geo: buildGeo(function (b) {
            // Outer spiked purple armor valves
            addBox(b, -0.34, 0, -0.04, 0.22, 0.78, 0.52, PRP);
            addBox(b, 0.34, 0, -0.04, 0.22, 0.78, 0.52, PRP);
            addBox(b, 0, 0.46, -0.04, 0.18, 0.24, 0.18, PRP2);
            addBox(b, -0.5, 0.22, -0.04, 0.18, 0.12, 0.12, PRP2);
            addBox(b, 0.5, 0.22, -0.04, 0.18, 0.12, 0.12, PRP2);
            addBox(b, -0.48, -0.18, -0.04, 0.16, 0.12, 0.12, PRP2);
            addBox(b, 0.48, -0.18, -0.04, 0.16, 0.12, 0.12, PRP2);
            // Cream inner shell + dark pearl face
            addBox(b, 0, 0, -0.02, 0.46, 0.62, 0.42, CRM);
            addBox(b, 0, 0.02, 0.1, 0.36, 0.38, 0.32, BLK);
            addBox(b, -0.1, 0.08, 0.265, 0.11, 0.07, 0.02, WHT);
            addBox(b, 0.1, 0.08, 0.265, 0.11, 0.07, 0.02, WHT);
            addBox(b, 0, -0.06, 0.265, 0.22, 0.06, 0.02, WHT);
          }),
        },
      };
    },

    // Hitmonlee (#106): almond-shaped brown torso with no neck, fierce eyes & white-banded spring legs/arms!
    p106: function () {
      const BRN = 0xb89474;
      const BRN2 = 0x947458;
      const CRM = 0xf4ecd8;
      const BLK = 0x1e1c22;
      const WHT = 0xffffff;
      return {
        body: {
          pivot: [0, 0.68, 0],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.06, 0, 0.46, 0.68, 0.34, BRN);
            addBox(b, 0, 0.18, 0.175, 0.34, 0.14, 0.03, BLK);
            addBox(b, -0.09, 0.18, 0.195, 0.1, 0.06, 0.02, WHT);
            addBox(b, 0.09, 0.18, 0.195, 0.1, 0.06, 0.02, WHT);
          }),
        },
        wingL: { pivot: [-0.28, 0.84, 0], geo: buildGeo(function (b) { addBox(b, -0.06, -0.18, 0.06, 0.12, 0.38, 0.12, CRM); addBox(b, -0.06, -0.38, 0.1, 0.14, 0.12, 0.14, BRN2); }) },
        wingR: { pivot: [0.28, 0.84, 0], geo: buildGeo(function (b) { addBox(b, 0.06, -0.18, 0.06, 0.12, 0.38, 0.12, CRM); addBox(b, 0.06, -0.38, 0.1, 0.14, 0.12, 0.14, BRN2); }) },
        legL: { pivot: [-0.14, 0.38, 0], geo: buildGeo(function (b) { addBox(b, 0, -0.18, 0, 0.14, 0.36, 0.14, CRM); addBox(b, 0, -0.36, 0.04, 0.16, 0.08, 0.22, BRN2); }) },
        legR: { pivot: [0.14, 0.38, 0], geo: buildGeo(function (b) { addBox(b, 0, -0.18, 0, 0.14, 0.36, 0.14, CRM); addBox(b, 0, -0.36, 0.04, 0.16, 0.08, 0.22, BRN2); }) },
      };
    },

    // Hitmonchan (#107): tan boxer with purple tunic/kilt, spiky crown head & big bright-red boxing gloves!
    p107: function () {
      const TAN = 0xc8a484;
      const PRP = 0x8e6ca8;
      const PRP2 = 0x6e4e88;
      const RED = 0xe43034;
      return {
        body: {
          pivot: [0, 0.62, 0],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.08, 0, 0.44, 0.44, 0.3, PRP);
            addBox(b, 0, -0.22, 0, 0.54, 0.26, 0.38, PRP2);
            addBox(b, -0.28, 0.24, 0, 0.18, 0.14, 0.22, PRP2);
            addBox(b, 0.28, 0.24, 0, 0.18, 0.14, 0.22, PRP2);
          }),
        },
        head: {
          pivot: [0, 0.94, 0.02],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.16, 0, 0.32, 0.3, 0.32, TAN);
            // Iconic spiky boxer crown!
            addBox(b, 0, 0.36, 0, 0.1, 0.16, 0.24, TAN);
            addBox(b, -0.12, 0.34, 0, 0.08, 0.14, 0.2, TAN);
            addBox(b, 0.12, 0.34, 0, 0.08, 0.14, 0.2, TAN);
            addEyes(b, 0.18, 0.165, 0.1, 0.075, 0x222228);
          }),
        },
        wingL: {
          pivot: [-0.32, 0.8, 0.08],
          geo: buildGeo(function (b) {
            addBox(b, -0.06, -0.1, 0.1, 0.12, 0.22, 0.16, TAN);
            // Big bright red boxing glove!
            addBox(b, -0.06, -0.14, 0.26, 0.22, 0.22, 0.22, RED);
          }),
        },
        wingR: {
          pivot: [0.32, 0.8, 0.08],
          geo: buildGeo(function (b) {
            addBox(b, 0.06, -0.1, 0.1, 0.12, 0.22, 0.16, TAN);
            addBox(b, 0.06, -0.14, 0.26, 0.22, 0.22, 0.22, RED);
          }),
        },
        legL: { pivot: [-0.14, 0.32, 0], geo: buildGeo(function (b) { addBox(b, 0, -0.16, 0, 0.14, 0.32, 0.16, TAN); addBox(b, 0, -0.3, 0.04, 0.16, 0.1, 0.22, PRP2); }) },
        legR: { pivot: [0.14, 0.32, 0], geo: buildGeo(function (b) { addBox(b, 0, -0.16, 0, 0.14, 0.32, 0.16, TAN); addBox(b, 0, -0.3, 0.04, 0.16, 0.1, 0.22, PRP2); }) },
      };
    },

    // Lickitung (#108): chubby pink lizard with cream belly bands & enormous long curling pink tongue!
    p108: function () {
      const PNK = 0xf498b4;
      const PNK2 = 0xdc7898;
      const CRM = 0xf8e8b8;
      const TNG = 0xe8547c;
      return {
        body: {
          pivot: [0, 0.44, 0],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0, 0, 0.58, 0.56, 0.52, PNK);
            addBox(b, 0, -0.04, 0.265, 0.42, 0.36, 0.03, CRM);
            addBox(b, -0.34, 0.08, 0.1, 0.14, 0.16, 0.24, PNK2);
            addBox(b, 0.34, 0.08, 0.1, 0.14, 0.16, 0.24, PNK2);
          }),
        },
        head: {
          pivot: [0, 0.78, 0.06],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.14, 0, 0.42, 0.32, 0.38, PNK);
            addEyes(b, 0.2, 0.195, 0.12, 0.08, 0x222228);
            // Enormous iconic curling pink tongue!
            addBox(b, 0, 0.06, 0.34, 0.2, 0.09, 0.4, TNG);
            addBox(b, 0, 0.12, 0.56, 0.18, 0.16, 0.14, TNG);
          }),
        },
        tail: { pivot: [0, 0.28, -0.28], geo: buildGeo(function (b) { addBox(b, 0, 0, -0.26, 0.24, 0.22, 0.54, PNK2); }) },
        legL: { pivot: [-0.2, 0.16, 0.02], geo: buildGeo(function (b) { addBox(b, 0, -0.08, 0.04, 0.18, 0.16, 0.24, PNK2); }) },
        legR: { pivot: [0.2, 0.16, 0.02], geo: buildGeo(function (b) { addBox(b, 0, -0.08, 0.04, 0.18, 0.16, 0.24, PNK2); }) },
      };
    },

    // Rhydon (#112): heavy gray armored bipedal rhino with iconic white spiral drill horn & ridged belly!
    p112: function () {
      const GRY = 0x9aa4b0;
      const GRY2 = 0x76808c;
      const CRM = 0xe8e0cc;
      const WHT = 0xf8f8f4;
      return {
        body: {
          pivot: [0, 0.64, 0],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.04, 0, 0.72, 0.7, 0.58, GRY);
            addBox(b, 0, -0.02, 0.295, 0.48, 0.5, 0.04, CRM);
            addBox(b, -0.44, 0.12, 0.14, 0.2, 0.22, 0.34, GRY2);
            addBox(b, 0.44, 0.12, 0.14, 0.2, 0.22, 0.34, GRY2);
          }),
        },
        head: {
          pivot: [0, 1.08, 0.1],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.18, 0.04, 0.46, 0.36, 0.48, GRY);
            // Iconic white spiral drill horn on snout!
            addBox(b, 0, 0.22, 0.42, 0.14, 0.16, 0.34, WHT);
            addBox(b, 0, 0.24, 0.62, 0.08, 0.1, 0.16, WHT);
            addBox(b, 0, 0.4, -0.08, 0.12, 0.18, 0.28, GRY2);
            addEyes(b, 0.22, 0.285, 0.15, 0.085, 0xc82828);
          }),
        },
        tail: { pivot: [0, 0.4, -0.32], geo: buildGeo(function (b) { addBox(b, 0, 0, -0.32, 0.26, 0.24, 0.64, GRY2); }) },
        legL: { pivot: [-0.24, 0.3, 0.02], geo: buildGeo(function (b) { addBox(b, 0, -0.15, 0.04, 0.24, 0.3, 0.28, GRY2); }) },
        legR: { pivot: [0.24, 0.3, 0.02], geo: buildGeo(function (b) { addBox(b, 0, -0.15, 0.04, 0.24, 0.3, 0.28, GRY2); }) },
      };
    },

    // Tangela (#114): dense tangled sphere of deep-blue vines, black inner void with 2 white eyes & cute red boots!
    p114: function () {
      const BLU = 0x3c6cb8;
      const BLU2 = 0x284e8e;
      const BLU3 = 0x5488d8;
      const BLK = 0x16161c;
      const RED = 0xdc4444;
      const WHT = 0xffffff;
      return {
        body: {
          pivot: [0, 0.38, 0],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0, 0, 0.52, 0.5, 0.5, BLK);
            // Layered tangled blue vine ridges wrapping all around the sphere!
            addBox(b, 0, 0.24, 0, 0.6, 0.14, 0.56, BLU);
            addBox(b, 0, -0.22, 0, 0.6, 0.14, 0.56, BLU2);
            addBox(b, -0.26, 0, 0.04, 0.14, 0.56, 0.54, BLU3);
            addBox(b, 0.26, 0, -0.04, 0.14, 0.56, 0.54, BLU);
            addBox(b, 0, 0.04, -0.26, 0.56, 0.54, 0.14, BLU2);
            addBox(b, -0.16, -0.12, 0.26, 0.26, 0.12, 0.08, BLU);
            addBox(b, 0.16, 0.16, 0.26, 0.26, 0.12, 0.08, BLU3);
            // Peering white eyes inside the dark vine shadow
            addBox(b, -0.1, 0.04, 0.255, 0.1, 0.12, 0.02, WHT);
            addBox(b, 0.1, 0.04, 0.255, 0.1, 0.12, 0.02, WHT);
            addBox(b, -0.1, 0.04, 0.27, 0.045, 0.05, 0.015, BLK);
            addBox(b, 0.1, 0.04, 0.27, 0.045, 0.05, 0.015, BLK);
          }),
        },
        legL: { pivot: [-0.15, 0.1, 0.04], geo: buildGeo(function (b) { addBox(b, 0, -0.05, 0.04, 0.14, 0.1, 0.22, RED); }) },
        legR: { pivot: [0.15, 0.1, 0.04], geo: buildGeo(function (b) { addBox(b, 0, -0.05, 0.04, 0.14, 0.1, 0.22, RED); }) },
      };
    },

    // Kangaskhan (#115): armored brown kangaroo mother with cream belly pouch & little purple baby Joey peeking out!
    p115: function () {
      const BRN = 0xb48c64;
      const BRN2 = 0x8e6a48;
      const CRM = 0xf4e8c4;
      const PRP = 0x8c78b8;
      return {
        body: {
          pivot: [0, 0.64, 0],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.04, 0, 0.72, 0.72, 0.56, BRN);
            addBox(b, 0, -0.08, 0.29, 0.48, 0.34, 0.12, CRM);
            // Cute little purple baby Joey peeking out of the belly pouch!
            addBox(b, 0, 0.14, 0.32, 0.22, 0.2, 0.18, PRP);
            addEyes(b, 0.16, 0.415, 0.06, 0.055, 0x222228);
            addBox(b, -0.44, 0.16, 0.14, 0.18, 0.2, 0.32, BRN2);
            addBox(b, 0.44, 0.16, 0.14, 0.18, 0.2, 0.32, BRN2);
          }),
        },
        head: {
          pivot: [0, 1.08, 0.06],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.16, 0.04, 0.44, 0.34, 0.42, BRN);
            addBox(b, 0, 0.34, 0, 0.46, 0.09, 0.4, BRN2);
            addEyes(b, 0.18, 0.255, 0.14, 0.085, 0x222228);
          }),
        },
        tail: { pivot: [0, 0.38, -0.32], geo: buildGeo(function (b) { addBox(b, 0, 0, -0.32, 0.26, 0.24, 0.64, BRN2); }) },
        legL: { pivot: [-0.24, 0.3, 0.02], geo: buildGeo(function (b) { addBox(b, 0, -0.15, 0.04, 0.22, 0.3, 0.28, BRN2); }) },
        legR: { pivot: [0.24, 0.3, 0.02], geo: buildGeo(function (b) { addBox(b, 0, -0.15, 0.04, 0.22, 0.3, 0.28, BRN2); }) },
      };
    },

    // Mr. Mime (#122): white clown body, big red chest sphere, pink shoulder puffs, blue curved jester hair & curled blue shoes!
    p122: function () {
      const WHT = 0xf8f6f8;
      const PNK = 0xf4a8c4;
      const RED = 0xe84468;
      const BLU = 0x3b68bc;
      return {
        body: {
          pivot: [0, 0.56, 0],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.04, 0, 0.44, 0.48, 0.34, WHT);
            addBox(b, 0, 0.08, 0.18, 0.24, 0.24, 0.08, RED);
            addBox(b, -0.28, 0.24, 0, 0.2, 0.2, 0.2, PNK);
            addBox(b, 0.28, 0.24, 0, 0.2, 0.2, 0.2, PNK);
          }),
        },
        head: {
          pivot: [0, 0.88, 0.02],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.16, 0, 0.36, 0.34, 0.34, WHT);
            addBox(b, -0.12, 0.1, 0.175, 0.09, 0.09, 0.02, RED);
            addBox(b, 0.12, 0.1, 0.175, 0.09, 0.09, 0.02, RED);
            addEyes(b, 0.2, 0.175, 0.1, 0.08, 0x222228);
            // Iconic twin blue jester hair-horns!
            addBox(b, -0.26, 0.26, 0, 0.2, 0.22, 0.14, BLU);
            addBox(b, 0.26, 0.26, 0, 0.2, 0.22, 0.14, BLU);
          }),
        },
        wingL: { pivot: [-0.34, 0.76, 0.04], geo: buildGeo(function (b) { addBox(b, -0.06, -0.16, 0.1, 0.1, 0.32, 0.1, PNK); addBox(b, -0.06, -0.3, 0.16, 0.16, 0.16, 0.1, WHT); }) },
        wingR: { pivot: [0.34, 0.76, 0.04], geo: buildGeo(function (b) { addBox(b, 0.06, -0.16, 0.1, 0.1, 0.32, 0.1, PNK); addBox(b, 0.06, -0.3, 0.16, 0.16, 0.16, 0.1, WHT); }) },
        legL: { pivot: [-0.14, 0.28, 0], geo: buildGeo(function (b) { addBox(b, 0, -0.12, 0, 0.11, 0.24, 0.11, PNK); addBox(b, 0, -0.26, 0.06, 0.14, 0.1, 0.24, BLU); }) },
        legR: { pivot: [0.14, 0.28, 0], geo: buildGeo(function (b) { addBox(b, 0, -0.12, 0, 0.11, 0.24, 0.11, PNK); addBox(b, 0, -0.26, 0.06, 0.14, 0.1, 0.24, BLU); }) },
      };
    },

    // Pinsir (#127): armored brown stag beetle with huge jagged white pincer horns & vertical toothy mouth!
    p127: function () {
      const BRN = 0xb89474;
      const BRN2 = 0x8e6c50;
      const WHT = 0xf4f2ec;
      const BLK = 0x222026;
      return {
        body: {
          pivot: [0, 0.56, 0],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.04, 0, 0.58, 0.62, 0.46, BRN);
            // Iconic vertical toothy mouth!
            addBox(b, 0, -0.02, 0.235, 0.16, 0.28, 0.03, WHT);
            addBox(b, 0, -0.02, 0.248, 0.03, 0.26, 0.015, BLK);
            addEyes(b, 0.18, 0.235, 0.16, 0.085, BLK);
            // Huge jagged white stag-beetle pincer horns on crown!
            addBox(b, -0.2, 0.52, 0.02, 0.14, 0.44, 0.14, WHT);
            addBox(b, 0.2, 0.52, 0.02, 0.14, 0.44, 0.14, WHT);
            addBox(b, -0.1, 0.52, 0.02, 0.08, 0.08, 0.08, WHT);
            addBox(b, 0.1, 0.52, 0.02, 0.08, 0.08, 0.08, WHT);
            addBox(b, -0.36, 0.06, 0.1, 0.16, 0.28, 0.2, BRN2);
            addBox(b, 0.36, 0.06, 0.1, 0.16, 0.28, 0.2, BRN2);
          }),
        },
        legL: { pivot: [-0.18, 0.24, 0], geo: buildGeo(function (b) { addBox(b, 0, -0.12, 0.02, 0.18, 0.24, 0.22, BRN2); }) },
        legR: { pivot: [0.18, 0.24, 0], geo: buildGeo(function (b) { addBox(b, 0, -0.12, 0.02, 0.18, 0.24, 0.22, BRN2); }) },
      };
    },

    // Kabutops (#141): sleek brown fossil mantis with curved crescent helmet head & twin white bone scythes!
    p141: function () {
      const BRN = 0xa87c4c;
      const BRN2 = 0x7c5834;
      const WHT = 0xf4f2e8;
      const BLK = 0x222026;
      return {
        body: {
          pivot: [0, 0.62, 0],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.04, 0, 0.44, 0.54, 0.32, BRN);
            addBox(b, 0, -0.02, 0.165, 0.34, 0.34, 0.04, BRN2);
            // Twin gleaming white bone scythe arms!
            addBox(b, -0.3, 0.14, 0.12, 0.12, 0.12, 0.28, BRN2);
            addBox(b, -0.32, 0.0, 0.4, 0.07, 0.28, 0.42, WHT);
            addBox(b, 0.3, 0.14, 0.12, 0.12, 0.12, 0.28, BRN2);
            addBox(b, 0.32, 0.0, 0.4, 0.07, 0.28, 0.42, WHT);
          }),
        },
        head: {
          pivot: [0, 0.94, 0.04],
          geo: buildGeo(function (b) {
            // Iconic wide flat crescent fossil helmet!
            addBox(b, 0, 0.14, 0, 0.68, 0.18, 0.42, BRN);
            addBox(b, -0.28, 0.14, -0.24, 0.14, 0.14, 0.28, BRN2);
            addBox(b, 0.28, 0.14, -0.24, 0.14, 0.14, 0.28, BRN2);
            addEyes(b, 0.12, 0.215, 0.14, 0.07, BLK);
          }),
        },
        tail: { pivot: [0, 0.36, -0.2], geo: buildGeo(function (b) { addBox(b, 0, 0, -0.2, 0.14, 0.14, 0.4, BRN2); }) },
        legL: { pivot: [-0.16, 0.32, 0], geo: buildGeo(function (b) { addBox(b, 0, -0.16, 0.02, 0.14, 0.32, 0.18, BRN2); }) },
        legR: { pivot: [0.16, 0.32, 0], geo: buildGeo(function (b) { addBox(b, 0, -0.16, 0.02, 0.14, 0.32, 0.18, BRN2); }) },
      };
    },

    // Aerodactyl (#142): slate-gray pterosaur with wide purple bat wings, jagged jaw & arrow-tipped tail!
    p142: function () {
      const GRY = 0xa89cb8;
      const GRY2 = 0x847896;
      const PRP = 0x7c5ca0;
      const WHT = 0xffffff;
      return {
        body: {
          pivot: [0, 0.68, 0],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0, 0, 0.42, 0.44, 0.62, GRY);
          }),
        },
        head: {
          pivot: [0, 0.94, 0.34],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.12, 0.14, 0.36, 0.26, 0.56, GRY);
            addBox(b, -0.16, 0.26, -0.18, 0.09, 0.12, 0.34, GRY2);
            addBox(b, 0.16, 0.26, -0.18, 0.09, 0.12, 0.34, GRY2);
            addBox(b, -0.1, 0.0, 0.34, 0.05, 0.07, 0.05, WHT);
            addBox(b, 0.1, 0.0, 0.34, 0.05, 0.07, 0.05, WHT);
            addEyes(b, 0.18, 0.425, 0.12, 0.075, 0x222228);
          }),
        },
        wingL: {
          pivot: [-0.22, 0.78, 0],
          geo: buildGeo(function (b) {
            addBox(b, -0.6, 0.08, 0.08, 1.16, 0.09, 0.12, GRY2);
            addBox(b, -0.58, 0.06, -0.14, 1.1, 0.05, 0.42, PRP);
          }),
        },
        wingR: {
          pivot: [0.22, 0.78, 0],
          geo: buildGeo(function (b) {
            addBox(b, 0.6, 0.08, 0.08, 1.16, 0.09, 0.12, GRY2);
            addBox(b, 0.58, 0.06, -0.14, 1.1, 0.05, 0.42, PRP);
          }),
        },
        tail: {
          pivot: [0, 0.62, -0.34],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0, -0.28, 0.12, 0.12, 0.56, GRY2);
            addBox(b, 0, 0.02, -0.6, 0.28, 0.08, 0.22, GRY);
          }),
        },
      };
    },

    // Pidgeotto (#17): brown-and-cream falcon with sweeping pink head crest & red-and-yellow tail!
    p17: function () {
      const BRN = 0xb47c4c;
      const CRM = 0xf6e6c0;
      const PNK = 0xe85874;
      const YEL = 0xf4cc3c;
      return {
        body: {
          pivot: [0, 0.48, 0],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0, 0, 0.36, 0.4, 0.46, BRN);
            addBox(b, 0, -0.02, 0.235, 0.28, 0.32, 0.04, CRM);
          }),
        },
        head: {
          pivot: [0, 0.74, 0.12],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.12, 0, 0.3, 0.26, 0.3, CRM);
            addBox(b, 0, 0.09, 0.2, 0.12, 0.09, 0.14, 0xf0b844);
            addBox(b, 0, 0.28, -0.14, 0.14, 0.1, 0.36, PNK);
            addEyes(b, 0.14, 0.155, 0.1, 0.065, 0x222228);
          }),
        },
        wingL: { pivot: [-0.18, 0.56, 0], geo: buildGeo(function (b) { addBox(b, -0.36, 0.05, -0.04, 0.68, 0.09, 0.34, BRN); }) },
        wingR: { pivot: [0.18, 0.56, 0], geo: buildGeo(function (b) { addBox(b, 0.36, 0.05, -0.04, 0.68, 0.09, 0.34, BRN); }) },
        tail: { pivot: [0, 0.38, -0.24], geo: buildGeo(function (b) { addBox(b, 0, 0.02, -0.2, 0.34, 0.06, 0.38, PNK); addBox(b, 0, 0.03, -0.22, 0.14, 0.07, 0.36, YEL); }) },
        legL: { pivot: [-0.1, 0.2, 0.02], geo: buildGeo(function (b) { addBox(b, 0, -0.1, 0.02, 0.08, 0.2, 0.12, 0x8e5c34); }) },
        legR: { pivot: [0.1, 0.2, 0.02], geo: buildGeo(function (b) { addBox(b, 0, -0.1, 0.02, 0.08, 0.2, 0.12, 0x8e5c34); }) },
      };
    },

    // --- High-Fidelity Official Gen 3 Models (#251-#386) ---

    // Celebi (#251): onion-shaped light-green fairy, blue-tipped antennae, tiny translucent fairy wings & big blue eyes
    p251: function () {
      const GRN = 0x94dc64;
      const GRN2 = 0x58b448;
      const BLU = 0x4898dc;
      const WHT = 0xe8f6ff;
      return {
        body: {
          pivot: [0, 0.42, 0],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0, 0, 0.26, 0.3, 0.24, GRN);
            addBox(b, 0, -0.1, 0, 0.2, 0.14, 0.2, GRN2);
            // Tiny stubby legs
            addBox(b, -0.08, -0.2, 0.02, 0.08, 0.12, 0.09, GRN2);
            addBox(b, 0.08, -0.2, 0.02, 0.08, 0.12, 0.09, GRN2);
            // Arms
            addBox(b, -0.18, 0.02, 0.04, 0.1, 0.18, 0.08, GRN);
            addBox(b, 0.18, 0.02, 0.04, 0.1, 0.18, 0.08, GRN);
          }),
        },
        head: {
          pivot: [0, 0.58, 0],
          geo: buildGeo(function (b) {
            // Iconic onion/teardrop green head
            addBox(b, 0, 0.14, 0, 0.34, 0.28, 0.32, GRN);
            addBox(b, 0, 0.32, -0.02, 0.22, 0.16, 0.22, GRN);
            addBox(b, 0, 0.44, -0.06, 0.12, 0.14, 0.12, GRN2);
            // Blue-rimmed face & big blue eyes
            addBox(b, 0, 0.14, 0.165, 0.28, 0.16, 0.02, 0x2c4830);
            addEyes(b, 0.15, 0.175, 0.085, 0.09, BLU);
            // Blue-tipped curved antennae
            addBox(b, -0.12, 0.36, 0.1, 0.05, 0.22, 0.05, GRN);
            addBox(b, -0.12, 0.48, 0.13, 0.07, 0.09, 0.07, BLU);
            addBox(b, 0.12, 0.36, 0.1, 0.05, 0.22, 0.05, GRN);
            addBox(b, 0.12, 0.48, 0.13, 0.07, 0.09, 0.07, BLU);
          }),
        },
        wingL: { pivot: [-0.14, 0.48, -0.12], geo: buildGeo(function (b) { addBox(b, -0.16, 0.04, -0.04, 0.28, 0.22, 0.04, WHT); }) },
        wingR: { pivot: [0.14, 0.48, -0.12], geo: buildGeo(function (b) { addBox(b, 0.16, 0.04, -0.04, 0.28, 0.22, 0.04, WHT); }) },
      };
    },

    // Sceptile (#254): tall green forest gecko-dragon, red belly band, yellow seed orbs on back, leaf-blade arms & pine-tree tail
    p254: function () {
      const GRN = 0x58b848;
      const GRN2 = 0x3b8c30;
      const RED = 0xd84848;
      const YEL = 0xf4d444;
      const LIME = 0x80dc54;
      return {
        body: {
          pivot: [0, 0.56, 0],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.04, 0, 0.36, 0.48, 0.3, GRN);
            addBox(b, 0, 0.04, 0.155, 0.28, 0.24, 0.03, RED);
            addBox(b, 0, 0.22, 0.155, 0.3, 0.08, 0.03, YEL);
            // Iconic yellow seed orbs along back!
            addBox(b, -0.12, 0.22, -0.16, 0.1, 0.1, 0.1, YEL);
            addBox(b, 0.12, 0.22, -0.16, 0.1, 0.1, 0.1, YEL);
            addBox(b, -0.1, 0.04, -0.16, 0.1, 0.1, 0.1, YEL);
            addBox(b, 0.1, 0.04, -0.16, 0.1, 0.1, 0.1, YEL);
          }),
        },
        head: {
          pivot: [0, 0.86, 0.06],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.12, 0.06, 0.3, 0.24, 0.42, GRN);
            addBox(b, 0, 0.02, 0.08, 0.28, 0.07, 0.38, RED);
            addBox(b, 0, 0.26, -0.12, 0.2, 0.1, 0.26, GRN2);
            addEyes(b, 0.16, 0.275, 0.095, 0.075, YEL);
          }),
        },
        wingL: {
          pivot: [-0.22, 0.72, 0.02],
          geo: buildGeo(function (b) {
            addBox(b, -0.12, -0.12, 0.06, 0.11, 0.32, 0.11, GRN);
            // Leaf blades on forearm
            addBox(b, -0.22, -0.1, 0.12, 0.18, 0.08, 0.22, LIME);
            addBox(b, -0.2, -0.2, 0.14, 0.16, 0.08, 0.2, GRN2);
          }),
        },
        wingR: {
          pivot: [0.22, 0.72, 0.02],
          geo: buildGeo(function (b) {
            addBox(b, 0.12, -0.12, 0.06, 0.11, 0.32, 0.11, GRN);
            addBox(b, 0.22, -0.1, 0.12, 0.18, 0.08, 0.22, LIME);
            addBox(b, 0.2, -0.2, 0.14, 0.16, 0.08, 0.2, GRN2);
          }),
        },
        tail: {
          pivot: [0, 0.4, -0.18],
          geo: buildGeo(function (b) {
            // Iconic huge spiky pine-tree tail
            addBox(b, 0, 0.06, -0.24, 0.28, 0.22, 0.38, GRN2);
            addBox(b, 0, 0.1, -0.5, 0.38, 0.26, 0.32, GRN);
            addBox(b, 0, 0.12, -0.74, 0.24, 0.18, 0.26, LIME);
            addBox(b, 0, 0.14, -0.92, 0.12, 0.12, 0.18, GRN2);
          }),
        },
        legL: { pivot: [-0.14, 0.32, 0], geo: buildGeo(function (b) { addBox(b, 0, -0.14, 0, 0.14, 0.32, 0.16, GRN2); addBox(b, 0, -0.3, 0.06, 0.16, 0.08, 0.22, GRN); }) },
        legR: { pivot: [0.14, 0.32, 0], geo: buildGeo(function (b) { addBox(b, 0, -0.14, 0, 0.14, 0.32, 0.16, GRN2); addBox(b, 0, -0.3, 0.06, 0.16, 0.08, 0.22, GRN); }) },
      };
    },

    // Blaziken (#257): tall red/cream martial-arts rooster, V-shaped yellow crest, long white mane, flaming wrists & feathered legs
    p257: function () {
      const RED = 0xd84838;
      const CRM = 0xf4f0e4;
      const YEL = 0xf8d464;
      const FLM = 0xff8c20;
      const BLK = 0x222228;
      return {
        body: {
          pivot: [0, 0.66, 0],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.04, 0, 0.34, 0.44, 0.28, RED);
            // Fluffy white chest & mane feathers
            addBox(b, 0, 0.24, 0.02, 0.42, 0.24, 0.34, CRM);
            addBox(b, 0, 0.14, -0.16, 0.36, 0.36, 0.18, CRM);
          }),
        },
        head: {
          pivot: [0, 0.96, 0.04],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.12, 0.02, 0.28, 0.26, 0.28, RED);
            addBox(b, 0, 0.08, 0.2, 0.12, 0.1, 0.14, YEL);
            // Iconic V-shaped yellow head crest
            addBox(b, -0.12, 0.32, 0.02, 0.08, 0.26, 0.08, YEL);
            addBox(b, 0.12, 0.32, 0.02, 0.08, 0.26, 0.08, YEL);
            addEyes(b, 0.15, 0.165, 0.085, 0.065, BLK);
          }),
        },
        wingL: {
          pivot: [-0.22, 0.78, 0.02],
          glow: true,
          geo: buildGeo(function (b) {
            addBox(b, -0.08, -0.14, 0.06, 0.12, 0.34, 0.12, RED);
            // Blazing wrist flames!
            addBox(b, -0.08, -0.32, 0.08, 0.16, 0.16, 0.16, FLM);
            addBox(b, -0.08, -0.4, 0.08, 0.1, 0.1, 0.1, YEL);
          }),
        },
        wingR: {
          pivot: [0.22, 0.78, 0.02],
          glow: true,
          geo: buildGeo(function (b) {
            addBox(b, 0.08, -0.14, 0.06, 0.12, 0.34, 0.12, RED);
            addBox(b, 0.08, -0.32, 0.08, 0.16, 0.16, 0.16, FLM);
            addBox(b, 0.08, -0.4, 0.08, 0.1, 0.1, 0.1, YEL);
          }),
        },
        legL: { pivot: [-0.14, 0.42, 0], geo: buildGeo(function (b) { addBox(b, 0, -0.14, 0, 0.16, 0.34, 0.18, RED); addBox(b, 0, -0.3, 0.02, 0.18, 0.16, 0.2, YEL); addBox(b, 0, -0.4, 0.08, 0.16, 0.07, 0.22, YEL); }) },
        legR: { pivot: [0.14, 0.42, 0], geo: buildGeo(function (b) { addBox(b, 0, -0.14, 0, 0.16, 0.34, 0.18, RED); addBox(b, 0, -0.3, 0.02, 0.18, 0.16, 0.2, YEL); addBox(b, 0, -0.4, 0.08, 0.16, 0.07, 0.22, YEL); }) },
      };
    },

    // Swampert (#260): wide muscular blue mudfish-amphibian, orange cheek gills, twin black head fins, orange arm pads & tail fin
    p260: function () {
      const BLU = 0x4890d0;
      const BLU2 = 0x346ca4;
      const LT = 0xd8ecf8;
      const ORG = 0xf49038;
      const BLK = 0x262834;
      return {
        body: {
          pivot: [0, 0.48, 0],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.04, 0, 0.54, 0.46, 0.44, BLU);
            addBox(b, 0, -0.02, 0.225, 0.4, 0.34, 0.03, LT);
            // Dorsal fin
            addBox(b, 0, 0.32, -0.04, 0.1, 0.18, 0.34, BLK);
          }),
        },
        head: {
          pivot: [0, 0.72, 0.08],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.12, 0.06, 0.46, 0.28, 0.4, BLU);
            addBox(b, 0, 0.02, 0.1, 0.42, 0.1, 0.34, LT);
            // Twin swept-back dark head fins
            addBox(b, -0.16, 0.34, -0.06, 0.1, 0.26, 0.22, BLK);
            addBox(b, 0.16, 0.34, -0.06, 0.1, 0.26, 0.22, BLK);
            // Iconic orange cheek gills
            addBox(b, -0.28, 0.08, 0.1, 0.16, 0.14, 0.09, ORG);
            addBox(b, 0.28, 0.08, 0.1, 0.16, 0.14, 0.09, ORG);
            addEyes(b, 0.18, 0.265, 0.12, 0.075, ORG);
          }),
        },
        wingL: {
          pivot: [-0.3, 0.56, 0.06],
          geo: buildGeo(function (b) {
            addBox(b, -0.12, -0.12, 0.08, 0.22, 0.34, 0.22, BLU);
            addBox(b, -0.14, -0.24, 0.18, 0.24, 0.1, 0.1, ORG);
          }),
        },
        wingR: {
          pivot: [0.3, 0.56, 0.06],
          geo: buildGeo(function (b) {
            addBox(b, 0.12, -0.12, 0.08, 0.22, 0.34, 0.22, BLU);
            addBox(b, 0.14, -0.24, 0.18, 0.24, 0.1, 0.1, ORG);
          }),
        },
        tail: { pivot: [0, 0.42, -0.24], geo: buildGeo(function (b) { addBox(b, 0, 0.06, -0.16, 0.1, 0.34, 0.32, BLU2); }) },
        legL: { pivot: [-0.18, 0.24, 0], geo: buildGeo(function (b) { addBox(b, 0, -0.12, 0, 0.18, 0.24, 0.2, BLU2); addBox(b, 0, -0.2, 0.1, 0.2, 0.08, 0.12, ORG); }) },
        legR: { pivot: [0.18, 0.24, 0], geo: buildGeo(function (b) { addBox(b, 0, -0.12, 0, 0.18, 0.24, 0.2, BLU2); addBox(b, 0, -0.2, 0.1, 0.2, 0.08, 0.12, ORG); }) },
      };
    },

    // Beautifly (#267): dark-gray butterfly body, coiled proboscis & iconic yellow/black/red/blue patterned wings!
    p267: function () {
      const DRK = 0x48444c;
      const YEL = 0xf4d838;
      const RED = 0xe84444;
      const BLU = 0x4898dc;
      const BLK = 0x1e1c24;
      return {
        body: {
          pivot: [0, 0.48, 0],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0, 0, 0.16, 0.38, 0.18, DRK);
            addBox(b, 0, 0.24, 0.04, 0.18, 0.16, 0.18, DRK);
            addBox(b, -0.06, 0.38, 0.06, 0.03, 0.18, 0.03, BLK);
            addBox(b, 0.06, 0.38, 0.06, 0.03, 0.18, 0.03, BLK);
            addBox(b, 0, 0.16, 0.15, 0.04, 0.12, 0.08, BLK);
            addEyes(b, 0.26, 0.135, 0.065, 0.075, BLU);
          }),
        },
        wingL: {
          pivot: [-0.09, 0.54, -0.04],
          geo: buildGeo(function (b) {
            addBox(b, -0.28, 0.16, -0.02, 0.5, 0.38, 0.04, YEL);
            addBox(b, -0.28, 0.3, -0.01, 0.52, 0.08, 0.045, BLK);
            addBox(b, -0.26, 0.16, 0.0, 0.14, 0.14, 0.045, RED);
            addBox(b, -0.4, 0.1, 0.0, 0.1, 0.1, 0.045, BLU);
            addBox(b, -0.22, -0.14, -0.02, 0.36, 0.26, 0.04, YEL);
            addBox(b, -0.22, -0.16, 0.0, 0.12, 0.1, 0.045, RED);
          }),
        },
        wingR: {
          pivot: [0.09, 0.54, -0.04],
          geo: buildGeo(function (b) {
            addBox(b, 0.28, 0.16, -0.02, 0.5, 0.38, 0.04, YEL);
            addBox(b, 0.28, 0.3, -0.01, 0.52, 0.08, 0.045, BLK);
            addBox(b, 0.26, 0.16, 0.0, 0.14, 0.14, 0.045, RED);
            addBox(b, 0.4, 0.1, 0.0, 0.1, 0.1, 0.045, BLU);
            addBox(b, 0.22, -0.14, -0.02, 0.36, 0.26, 0.04, YEL);
            addBox(b, 0.22, -0.16, 0.0, 0.12, 0.1, 0.045, RED);
          }),
        },
      };
    },

    // Ludicolo (#272): joyful lily-pad sombrero fiesta duck with brown fluffy poncho & cream face
    p272: function () {
      const GRN = 0x58b848;
      const GRN2 = 0x3b8c30;
      const PON = 0xc8a464;
      const CRM = 0xf4e8a4;
      const BLK = 0x222228;
      return {
        body: {
          pivot: [0, 0.44, 0],
          geo: buildGeo(function (b) {
            addBox(b, 0, -0.02, 0, 0.56, 0.5, 0.5, PON);
            addBox(b, 0, 0.08, 0.255, 0.36, 0.24, 0.05, CRM);
            addBox(b, 0, -0.14, 0.255, 0.44, 0.08, 0.04, GRN2);
            // Yellow duck beak
            addBox(b, 0, 0.02, 0.31, 0.22, 0.07, 0.1, 0xf4c838);
            addEyes(b, 0.13, 0.285, 0.11, 0.075, BLK);
            // Giant iconic lily-pad sombrero!
            addBox(b, 0, 0.32, 0, 0.86, 0.08, 0.84, GRN);
            addBox(b, 0, 0.38, 0, 0.36, 0.12, 0.36, GRN2);
            addBox(b, 0, 0.33, 0.36, 0.18, 0.09, 0.16, 0xc8a464);
          }),
        },
        wingL: { pivot: [-0.3, 0.46, 0.04], geo: buildGeo(function (b) { addBox(b, -0.1, -0.06, 0.06, 0.18, 0.18, 0.18, PON); addBox(b, -0.18, -0.06, 0.1, 0.1, 0.12, 0.12, CRM); }) },
        wingR: { pivot: [0.3, 0.46, 0.04], geo: buildGeo(function (b) { addBox(b, 0.1, -0.06, 0.06, 0.18, 0.18, 0.18, PON); addBox(b, 0.18, -0.06, 0.1, 0.1, 0.12, 0.12, CRM); }) },
        legL: { pivot: [-0.14, 0.16, 0], geo: buildGeo(function (b) { addBox(b, 0, -0.08, 0.04, 0.16, 0.16, 0.22, GRN2); }) },
        legR: { pivot: [0.14, 0.16, 0], geo: buildGeo(function (b) { addBox(b, 0, -0.08, 0.04, 0.16, 0.16, 0.22, GRN2); }) },
      };
    },

    // Breloom (#286): wide green mushroom-cap head with red spots, cream belly, kangaroo stance & seed-balled tail
    p286: function () {
      const GRN = 0x5ca848;
      const CRM = 0xf4ecd0;
      const RED = 0xd84444;
      const BLK = 0x222228;
      return {
        body: {
          pivot: [0, 0.44, 0],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0, 0, 0.36, 0.4, 0.32, CRM);
            addBox(b, 0, 0.22, 0, 0.34, 0.1, 0.3, GRN);
          }),
        },
        head: {
          pivot: [0, 0.72, 0.04],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.08, 0.04, 0.28, 0.22, 0.28, CRM);
            addEyes(b, 0.1, 0.185, 0.09, 0.065, BLK);
            // Iconic wide mushroom umbrella cap!
            addBox(b, 0, 0.24, 0, 0.56, 0.14, 0.52, GRN);
            addBox(b, 0, 0.32, 0, 0.36, 0.08, 0.34, GRN);
            addBox(b, -0.18, 0.25, 0.16, 0.12, 0.12, 0.08, RED);
            addBox(b, 0.18, 0.25, 0.16, 0.12, 0.12, 0.08, RED);
            addBox(b, 0, 0.33, -0.1, 0.12, 0.08, 0.12, RED);
          }),
        },
        wingL: { pivot: [-0.2, 0.52, 0.06], geo: buildGeo(function (b) { addBox(b, -0.06, -0.08, 0.12, 0.11, 0.12, 0.24, CRM); addBox(b, -0.06, -0.08, 0.26, 0.14, 0.14, 0.14, RED); }) },
        wingR: { pivot: [0.2, 0.52, 0.06], geo: buildGeo(function (b) { addBox(b, 0.06, -0.08, 0.12, 0.11, 0.12, 0.24, CRM); addBox(b, 0.06, -0.08, 0.26, 0.14, 0.14, 0.14, RED); }) },
        tail: {
          pivot: [0, 0.32, -0.18],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0, -0.22, 0.14, 0.14, 0.38, GRN);
            addBox(b, -0.1, 0.02, -0.44, 0.12, 0.12, 0.12, CRM);
            addBox(b, 0.1, 0.02, -0.44, 0.12, 0.12, 0.12, CRM);
          }),
        },
        legL: { pivot: [-0.14, 0.24, 0], geo: buildGeo(function (b) { addBox(b, 0, -0.12, 0.02, 0.14, 0.24, 0.18, GRN); }) },
        legR: { pivot: [0.14, 0.24, 0], geo: buildGeo(function (b) { addBox(b, 0, -0.12, 0.02, 0.14, 0.24, 0.18, GRN); }) },
      };
    },

    // Sableye (#302): small purple imp with HUGE glowing cyan diamond eyes & bright red ruby chest gem!
    p302: function () {
      const PRP = 0x7860a8;
      const PRP2 = 0x584484;
      const GEM = 0x58e4ff;
      const RUBY = 0xe83048;
      return {
        body: {
          pivot: [0, 0.36, 0],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0, 0, 0.3, 0.32, 0.24, PRP);
            // Iconic giant red ruby crystal on chest!
            addBox(b, 0, 0.04, 0.135, 0.14, 0.14, 0.06, RUBY);
            addBox(b, 0, -0.02, -0.14, 0.08, 0.08, 0.08, GEM);
          }),
        },
        head: {
          pivot: [0, 0.56, 0.02],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.14, 0, 0.38, 0.28, 0.3, PRP);
            // Wide jagged grin
            addBox(b, 0, 0.05, 0.155, 0.28, 0.06, 0.02, 0xf8f8f4);
            // Pointed goblin ears
            addBox(b, -0.26, 0.16, -0.02, 0.16, 0.08, 0.08, PRP2);
            addBox(b, 0.26, 0.16, -0.02, 0.16, 0.08, 0.08, PRP2);
          }),
        },
        eyes: {
          parent: "head",
          pivot: [0, 0.16, 0.16],
          glow: true,
          geo: buildGeo(function (b) {
            addBox(b, -0.09, 0, 0, 0.12, 0.12, 0.03, GEM);
            addBox(b, 0.09, 0, 0, 0.12, 0.12, 0.03, GEM);
          }),
        },
        wingL: { pivot: [-0.18, 0.44, 0], geo: buildGeo(function (b) { addBox(b, -0.06, -0.1, 0.06, 0.09, 0.24, 0.09, PRP2); }) },
        wingR: { pivot: [0.18, 0.44, 0], geo: buildGeo(function (b) { addBox(b, 0.06, -0.1, 0.06, 0.09, 0.24, 0.09, PRP2); }) },
        legL: { pivot: [-0.09, 0.2, 0], geo: buildGeo(function (b) { addBox(b, 0, -0.1, 0.03, 0.09, 0.2, 0.12, PRP2); }) },
        legR: { pivot: [0.09, 0.2, 0], geo: buildGeo(function (b) { addBox(b, 0, -0.1, 0.03, 0.09, 0.2, 0.12, PRP2); }) },
      };
    },

    // Mawile (#303): cute black/yellow kimono body with its unmistakable giant toothed black secondary jaw behind its head!
    p303: function () {
      const BLK = 0x2c2c34;
      const YEL = 0xf4d458;
      const RED = 0xe84858;
      const WHT = 0xf8f8f4;
      return {
        body: {
          pivot: [0, 0.36, 0],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0, 0, 0.28, 0.32, 0.26, YEL);
            addBox(b, 0, -0.12, 0, 0.34, 0.16, 0.3, BLK);
          }),
        },
        head: {
          pivot: [0, 0.56, 0.04],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.12, 0.02, 0.26, 0.24, 0.26, YEL);
            addBox(b, 0, 0.2, 0.02, 0.28, 0.12, 0.28, BLK);
            addEyes(b, 0.1, 0.155, 0.08, 0.07, RED);
          }),
        },
        tail: {
          parent: "head",
          pivot: [0, 0.22, -0.12],
          geo: buildGeo(function (b) {
            // Iconic HUGE black toothed back-jaw!
            addBox(b, 0, 0.14, -0.28, 0.34, 0.22, 0.52, BLK);
            addBox(b, 0, -0.06, -0.28, 0.34, 0.16, 0.5, BLK);
            addBox(b, -0.12, 0.04, -0.44, 0.08, 0.08, 0.08, WHT);
            addBox(b, 0.12, 0.04, -0.44, 0.08, 0.08, 0.08, WHT);
            addBox(b, -0.12, 0.04, -0.26, 0.08, 0.08, 0.08, WHT);
            addBox(b, 0.12, 0.04, -0.26, 0.08, 0.08, 0.08, WHT);
            addBox(b, 0, 0.26, -0.18, 0.18, 0.08, 0.12, YEL);
          }),
        },
        legL: { pivot: [-0.09, 0.18, 0], geo: buildGeo(function (b) { addBox(b, 0, -0.09, 0, 0.09, 0.18, 0.1, BLK); }) },
        legR: { pivot: [0.09, 0.18, 0], geo: buildGeo(function (b) { addBox(b, 0, -0.09, 0, 0.09, 0.18, 0.1, BLK); }) },
      };
    },

    // Aggron (#306): heavy silver-steel armored dinosaur with dark charcoal underbody, horned helmet crest & shoulder armor!
    p306: function () {
      const SLV = 0xa8b0bc;
      const SLV2 = 0xd4dce6;
      const DRK = 0x3c404c;
      const BLU = 0x58a8e8;
      return {
        body: {
          pivot: [0, 0.62, 0],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.04, 0, 0.56, 0.58, 0.44, DRK);
            addBox(b, 0, 0.16, 0.225, 0.46, 0.34, 0.06, SLV);
            addBox(b, 0, 0.24, -0.24, 0.22, 0.32, 0.16, SLV2);
            // Massive silver shoulder pauldrons
            addBox(b, -0.34, 0.24, 0, 0.22, 0.22, 0.32, SLV2);
            addBox(b, 0.34, 0.24, 0, 0.22, 0.22, 0.32, SLV2);
          }),
        },
        head: {
          pivot: [0, 0.96, 0.1],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.12, 0.06, 0.42, 0.28, 0.42, SLV2);
            addBox(b, 0, 0.02, 0.14, 0.38, 0.1, 0.28, DRK);
            // Sweeping steel helmet horns
            addBox(b, -0.18, 0.26, 0.12, 0.09, 0.12, 0.3, SLV);
            addBox(b, 0.18, 0.26, 0.12, 0.09, 0.12, 0.3, SLV);
            addEyes(b, 0.14, 0.275, 0.12, 0.075, BLU);
          }),
        },
        wingL: { pivot: [-0.36, 0.72, 0.06], geo: buildGeo(function (b) { addBox(b, -0.1, -0.16, 0.06, 0.18, 0.38, 0.18, DRK); addBox(b, -0.12, -0.32, 0.08, 0.22, 0.12, 0.22, SLV); }) },
        wingR: { pivot: [0.36, 0.72, 0.06], geo: buildGeo(function (b) { addBox(b, 0.1, -0.16, 0.06, 0.18, 0.38, 0.18, DRK); addBox(b, 0.12, -0.32, 0.08, 0.22, 0.12, 0.22, SLV); }) },
        tail: { pivot: [0, 0.42, -0.26], geo: buildGeo(function (b) { addBox(b, 0, -0.02, -0.26, 0.28, 0.24, 0.46, SLV); addBox(b, 0, 0.0, -0.56, 0.18, 0.18, 0.28, DRK); }) },
        legL: { pivot: [-0.18, 0.34, 0], geo: buildGeo(function (b) { addBox(b, 0, -0.17, 0.02, 0.2, 0.34, 0.22, DRK); addBox(b, 0, -0.28, 0.06, 0.22, 0.12, 0.24, SLV); }) },
        legR: { pivot: [0.18, 0.34, 0], geo: buildGeo(function (b) { addBox(b, 0, -0.17, 0.02, 0.2, 0.34, 0.22, DRK); addBox(b, 0, -0.28, 0.06, 0.22, 0.12, 0.24, SLV); }) },
      };
    },

    // Plusle (#311): cream electric bunny with red-tipped tall ears, red '+' cheeks & '+' tail!
    p311: function () {
      const CRM = 0xf8f0c0;
      const RED = 0xe84444;
      const BLK = 0x222228;
      return {
        body: { pivot: [0, 0.3, 0], geo: buildGeo(function (b) { addBox(b, 0, 0, 0, 0.28, 0.28, 0.26, CRM); }) },
        head: {
          pivot: [0, 0.48, 0.02],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.12, 0, 0.32, 0.26, 0.28, CRM);
            addEyes(b, 0.14, 0.145, 0.09, 0.07, BLK);
            addBox(b, -0.12, 0.08, 0.145, 0.09, 0.09, 0.02, RED);
            addBox(b, 0.12, 0.08, 0.145, 0.09, 0.09, 0.02, RED);
          }),
        },
        earL: { parent: "head", pivot: [-0.11, 0.26, 0], geo: buildGeo(function (b) { addBox(b, -0.02, 0.16, 0, 0.08, 0.34, 0.07, RED); }) },
        earR: { parent: "head", pivot: [0.11, 0.26, 0], geo: buildGeo(function (b) { addBox(b, 0.02, 0.16, 0, 0.08, 0.34, 0.07, RED); }) },
        tail: { pivot: [0, 0.26, -0.15], geo: buildGeo(function (b) { addBox(b, 0, 0.06, -0.12, 0.06, 0.2, 0.06, RED); addBox(b, 0, 0.06, -0.12, 0.2, 0.06, 0.06, RED); }) },
        legL: { pivot: [-0.08, 0.16, 0], geo: buildGeo(function (b) { addBox(b, 0, -0.08, 0.02, 0.09, 0.16, 0.12, CRM); }) },
        legR: { pivot: [0.08, 0.16, 0], geo: buildGeo(function (b) { addBox(b, 0, -0.08, 0.02, 0.09, 0.16, 0.12, CRM); }) },
      };
    },

    // Minun (#312): cream electric bunny with blue-tipped tall ears, blue '-' cheeks & '-' tail!
    p312: function () {
      const CRM = 0xf8f0c0;
      const BLU = 0x4898e4;
      const BLK = 0x222228;
      return {
        body: { pivot: [0, 0.3, 0], geo: buildGeo(function (b) { addBox(b, 0, 0, 0, 0.28, 0.28, 0.26, CRM); }) },
        head: {
          pivot: [0, 0.48, 0.02],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.12, 0, 0.32, 0.26, 0.28, CRM);
            addEyes(b, 0.14, 0.145, 0.09, 0.07, BLK);
            addBox(b, -0.12, 0.08, 0.145, 0.09, 0.09, 0.02, BLU);
            addBox(b, 0.12, 0.08, 0.145, 0.09, 0.09, 0.02, BLU);
          }),
        },
        earL: { parent: "head", pivot: [-0.11, 0.26, 0], geo: buildGeo(function (b) { addBox(b, -0.02, 0.16, 0, 0.08, 0.34, 0.07, BLU); }) },
        earR: { parent: "head", pivot: [0.11, 0.26, 0], geo: buildGeo(function (b) { addBox(b, 0.02, 0.16, 0, 0.08, 0.34, 0.07, BLU); }) },
        tail: { pivot: [0, 0.26, -0.15], geo: buildGeo(function (b) { addBox(b, 0, 0.06, -0.12, 0.22, 0.07, 0.06, BLU); }) },
        legL: { pivot: [-0.08, 0.16, 0], geo: buildGeo(function (b) { addBox(b, 0, -0.08, 0.02, 0.09, 0.16, 0.12, CRM); }) },
        legR: { pivot: [0.08, 0.16, 0], geo: buildGeo(function (b) { addBox(b, 0, -0.08, 0.02, 0.09, 0.16, 0.12, CRM); }) },
      };
    },

    // Sharpedo (#319): sleek torpedo blue shark head-body, white belly, yellow forehead star, notched dorsal fin & teeth!
    p319: function () {
      const BLU = 0x3868b0;
      const WHT = 0xf4f6f8;
      const YEL = 0xf4d448;
      const RED = 0xe83838;
      return {
        body: {
          pivot: [0, 0.36, 0],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.02, 0, 0.44, 0.42, 0.64, BLU);
            addBox(b, 0, -0.14, 0.04, 0.4, 0.14, 0.56, WHT);
            // Yellow forehead star
            addBox(b, 0, 0.14, 0.325, 0.12, 0.12, 0.02, YEL);
            // Fierce jagged shark teeth
            addBox(b, 0, -0.06, 0.325, 0.32, 0.08, 0.03, WHT);
            // Notched tall dorsal fin
            addBox(b, 0, 0.36, -0.06, 0.08, 0.3, 0.24, BLU);
            addBox(b, 0, 0.34, -0.18, 0.07, 0.14, 0.12, YEL);
            addEyes(b, 0.1, 0.325, 0.14, 0.08, RED);
          }),
        },
        wingL: { pivot: [-0.24, 0.34, 0.0], geo: buildGeo(function (b) { addBox(b, -0.18, -0.02, -0.04, 0.32, 0.07, 0.22, BLU); }) },
        wingR: { pivot: [0.24, 0.34, 0.0], geo: buildGeo(function (b) { addBox(b, 0.18, -0.02, -0.04, 0.32, 0.07, 0.22, BLU); }) },
        tail: { pivot: [0, 0.34, -0.34], geo: buildGeo(function (b) { addBox(b, 0, 0.02, -0.14, 0.18, 0.14, 0.26, YEL); }) },
      };
    },

    // Wailord (#321): giant elongated sky-blue whale with ribbed cream belly, white spots & wide fluke tail!
    p321: function () {
      const BLU = 0x4488d4;
      const CRM = 0xf4ecd4;
      const WHT = 0xf8f8fc;
      const BLK = 0x1e2430;
      return {
        body: {
          pivot: [0, 0.56, 0],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.08, 0, 0.92, 0.72, 1.56, BLU);
            // Ribbed cream lower jaw & belly
            addBox(b, 0, -0.22, 0.04, 0.86, 0.24, 1.48, CRM);
            addBox(b, -0.465, -0.16, 0.24, 0.02, 0.1, 0.9, 0xd8cca8);
            addBox(b, 0.465, -0.16, 0.24, 0.02, 0.1, 0.9, 0xd8cca8);
            // Iconic white dorsal spots
            addBox(b, -0.2, 0.45, 0.32, 0.12, 0.03, 0.12, WHT);
            addBox(b, 0.2, 0.45, 0.12, 0.12, 0.03, 0.12, WHT);
            addBox(b, -0.14, 0.45, -0.22, 0.12, 0.03, 0.12, WHT);
            addBox(b, 0.18, 0.45, -0.44, 0.12, 0.03, 0.12, WHT);
            // Side eyes
            addBox(b, -0.47, 0.06, 0.54, 0.03, 0.08, 0.08, BLK);
            addBox(b, 0.47, 0.06, 0.54, 0.03, 0.08, 0.08, BLK);
          }),
        },
        wingL: { pivot: [-0.48, 0.42, 0.18], geo: buildGeo(function (b) { addBox(b, -0.28, -0.02, -0.04, 0.5, 0.1, 0.28, BLU); }) },
        wingR: { pivot: [0.48, 0.42, 0.18], geo: buildGeo(function (b) { addBox(b, 0.28, -0.02, -0.04, 0.5, 0.1, 0.28, BLU); }) },
        tail: { pivot: [0, 0.54, -0.82], geo: buildGeo(function (b) { addBox(b, 0, 0, -0.18, 0.42, 0.36, 0.34, BLU); addBox(b, 0, 0.04, -0.42, 0.96, 0.1, 0.28, BLU); }) },
      };
    },

    // Flygon (#330): lime-green desert dragon with iconic translucent red eye goggles, sweeping antennae & diamond wings!
    p330: function () {
      const GRN = 0x78cc64;
      const GRN2 = 0x489c48;
      const RED = 0xe84444;
      const LIME = 0xa8e878;
      return {
        body: {
          pivot: [0, 0.54, 0],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0, 0, 0.3, 0.42, 0.36, GRN);
            addBox(b, 0, -0.02, 0.185, 0.22, 0.32, 0.02, LIME);
          }),
        },
        head: {
          pivot: [0, 0.82, 0.1],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.12, 0.06, 0.28, 0.22, 0.32, GRN);
            // Iconic red dome goggles!
            addBox(b, -0.11, 0.14, 0.22, 0.12, 0.12, 0.07, RED);
            addBox(b, 0.11, 0.14, 0.22, 0.12, 0.12, 0.07, RED);
            // Sweeping long antennae
            addBox(b, -0.1, 0.28, -0.12, 0.05, 0.08, 0.36, GRN2);
            addBox(b, 0.1, 0.28, -0.12, 0.05, 0.08, 0.36, GRN2);
          }),
        },
        wingL: {
          pivot: [-0.16, 0.68, -0.06],
          geo: buildGeo(function (b) {
            addBox(b, -0.34, 0.1, -0.04, 0.62, 0.06, 0.36, LIME);
            addBox(b, -0.34, 0.11, -0.22, 0.64, 0.07, 0.07, RED);
          }),
        },
        wingR: {
          pivot: [0.16, 0.68, -0.06],
          geo: buildGeo(function (b) {
            addBox(b, 0.34, 0.1, -0.04, 0.62, 0.06, 0.36, LIME);
            addBox(b, 0.34, 0.11, -0.22, 0.64, 0.07, 0.07, RED);
          }),
        },
        tail: {
          pivot: [0, 0.4, -0.2],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.02, -0.22, 0.16, 0.16, 0.38, GRN);
            addBox(b, 0, 0.02, -0.44, 0.14, 0.14, 0.14, GRN2);
            // Triple leaf fan tail tip
            addBox(b, -0.14, 0.04, -0.6, 0.14, 0.06, 0.24, LIME);
            addBox(b, 0.14, 0.04, -0.6, 0.14, 0.06, 0.24, LIME);
            addBox(b, 0, 0.04, -0.64, 0.14, 0.06, 0.28, RED);
          }),
        },
        legL: { pivot: [-0.12, 0.26, 0], geo: buildGeo(function (b) { addBox(b, 0, -0.13, 0, 0.11, 0.26, 0.14, GRN2); }) },
        legR: { pivot: [0.12, 0.26, 0], geo: buildGeo(function (b) { addBox(b, 0, -0.13, 0, 0.11, 0.26, 0.14, GRN2); }) },
      };
    },

    // Altaria (#334): sky-blue bird with long white head ribbons & giant fluffy white cloud wings enveloping its body!
    p334: function () {
      const BLU = 0x68b8e8;
      const WHT = 0xf8fafc;
      const YEL = 0xf4cc44;
      const BLK = 0x222228;
      return {
        body: {
          pivot: [0, 0.56, 0],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0, 0, 0.44, 0.34, 0.46, WHT);
            addBox(b, 0, -0.06, 0.12, 0.34, 0.22, 0.24, BLU);
          }),
        },
        head: {
          pivot: [0, 0.78, 0.18],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.14, 0, 0.16, 0.32, 0.16, BLU);
            addBox(b, 0, 0.3, 0.04, 0.22, 0.2, 0.22, BLU);
            addBox(b, 0, 0.26, 0.19, 0.09, 0.07, 0.12, YEL);
            // Twin flowing head ribbon plumes
            addBox(b, -0.09, 0.4, -0.14, 0.07, 0.08, 0.38, WHT);
            addBox(b, 0.09, 0.4, -0.14, 0.07, 0.08, 0.38, WHT);
            addEyes(b, 0.32, 0.155, 0.07, 0.055, BLK);
          }),
        },
        wingL: { pivot: [-0.24, 0.58, 0], geo: buildGeo(function (b) { addBox(b, -0.26, 0.06, 0, 0.46, 0.32, 0.52, WHT); addBox(b, -0.44, 0.02, -0.04, 0.26, 0.24, 0.38, WHT); }) },
        wingR: { pivot: [0.24, 0.58, 0], geo: buildGeo(function (b) { addBox(b, 0.26, 0.06, 0, 0.46, 0.32, 0.52, WHT); addBox(b, 0.44, 0.02, -0.04, 0.26, 0.24, 0.38, WHT); }) },
        tail: { pivot: [0, 0.52, -0.28], geo: buildGeo(function (b) { addBox(b, 0, 0, -0.22, 0.28, 0.07, 0.42, WHT); }) },
      };
    },

    // Milotic (#350): graceful cream serpent with long crimson-pink hair fins, red eyebrows & rainbow blue/pink fan tail!
    p350: function () {
      const CRM = 0xf4ecd0;
      const PNK = 0xe8647c;
      const BLU = 0x58a8e4;
      const RED = 0xd83c48;
      return {
        body: {
          pivot: [0, 0.38, 0],
          geo: buildGeo(function (b) {
            addBox(b, 0, -0.1, 0.14, 0.22, 0.42, 0.22, CRM);
            addBox(b, 0, -0.18, -0.14, 0.2, 0.22, 0.44, CRM);
          }),
        },
        head: {
          pivot: [0, 0.62, 0.16],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.2, 0, 0.18, 0.36, 0.18, CRM);
            addBox(b, 0, 0.42, 0.06, 0.24, 0.22, 0.32, CRM);
            addBox(b, 0, 0.52, 0.04, 0.12, 0.16, 0.14, RED);
            // Flowing pink-red side hair fins
            addBox(b, -0.16, 0.34, -0.06, 0.07, 0.46, 0.12, PNK);
            addBox(b, 0.16, 0.34, -0.06, 0.07, 0.46, 0.12, PNK);
            addEyes(b, 0.44, 0.225, 0.08, 0.065, RED);
          }),
        },
        tail: {
          pivot: [0, 0.24, -0.36],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.0, -0.22, 0.18, 0.16, 0.4, BLU);
            addBox(b, -0.16, 0.02, -0.48, 0.16, 0.07, 0.28, PNK);
            addBox(b, 0.16, 0.02, -0.48, 0.16, 0.07, 0.28, PNK);
            addBox(b, 0, 0.02, -0.5, 0.18, 0.07, 0.32, BLU);
          }),
        },
      };
    },

    // Absol (#359): sleek white quadruped with dark slate face & paws, iconic curved black scythe horn & scythe tail!
    p359: function () {
      const WHT = 0xf4f6f8;
      const DRK = 0x3c4458;
      const RED = 0xe84448;
      return {
        body: {
          pivot: [0, 0.4, 0],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0, -0.02, 0.34, 0.3, 0.62, WHT);
            addBox(b, 0, 0.08, 0.22, 0.38, 0.32, 0.22, WHT);
          }),
        },
        head: {
          pivot: [0, 0.56, 0.3],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.12, 0.08, 0.3, 0.28, 0.3, DRK);
            addBox(b, 0, 0.16, 0.02, 0.32, 0.24, 0.18, WHT);
            addBox(b, 0, 0.22, 0.235, 0.07, 0.07, 0.02, WHT);
            // Iconic single curved black scythe horn on right side!
            addBox(b, 0.18, 0.26, -0.04, 0.06, 0.38, 0.12, DRK);
            addBox(b, 0.18, 0.44, 0.06, 0.06, 0.09, 0.26, DRK);
            addEyes(b, 0.12, 0.235, 0.085, 0.065, RED);
          }),
        },
        tail: { pivot: [0, 0.44, -0.34], geo: buildGeo(function (b) { addBox(b, 0, 0.12, -0.18, 0.07, 0.3, 0.2, DRK); addBox(b, 0, 0.26, -0.26, 0.07, 0.14, 0.24, DRK); }) },
        legFL: { pivot: [-0.12, 0.24, 0.2], geo: buildGeo(function (b) { addBox(b, 0, -0.12, 0, 0.1, 0.24, 0.1, WHT); addBox(b, 0, -0.22, 0.02, 0.11, 0.08, 0.14, DRK); }) },
        legFR: { pivot: [0.12, 0.24, 0.2], geo: buildGeo(function (b) { addBox(b, 0, -0.12, 0, 0.1, 0.24, 0.1, WHT); addBox(b, 0, -0.22, 0.02, 0.11, 0.08, 0.14, DRK); }) },
        legBL: { pivot: [-0.12, 0.24, -0.22], geo: buildGeo(function (b) { addBox(b, 0, -0.12, 0, 0.1, 0.24, 0.1, WHT); addBox(b, 0, -0.22, 0.02, 0.11, 0.08, 0.14, DRK); }) },
        legBR: { pivot: [0.12, 0.24, -0.22], geo: buildGeo(function (b) { addBox(b, 0, -0.12, 0, 0.1, 0.24, 0.1, WHT); addBox(b, 0, -0.22, 0.02, 0.11, 0.08, 0.14, DRK); }) },
      };
    },

    // Salamence (#373): deep-blue dragon with crimson belly armor plates, silver crest & HUGE bright-red angular wings!
    p373: function () {
      const BLU = 0x4c88c8;
      const RED = 0xe84c44;
      const CRM = 0xf4e4a0;
      const SLV = 0xdce4ec;
      return {
        body: {
          pivot: [0, 0.5, 0],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0, 0, 0.5, 0.42, 0.78, BLU);
            addBox(b, 0, -0.16, 0.02, 0.44, 0.14, 0.68, CRM);
          }),
        },
        head: {
          pivot: [0, 0.64, 0.42],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.08, 0.14, 0.38, 0.26, 0.42, BLU);
            addBox(b, 0, -0.02, 0.16, 0.34, 0.08, 0.38, CRM);
            // Sweeping red cheek fins & silver crown
            addBox(b, -0.26, 0.08, -0.02, 0.16, 0.12, 0.3, RED);
            addBox(b, 0.26, 0.08, -0.02, 0.16, 0.12, 0.3, RED);
            addBox(b, 0, 0.23, -0.02, 0.22, 0.08, 0.26, SLV);
            addEyes(b, 0.12, 0.355, 0.12, 0.075, 0xf4c838);
          }),
        },
        wingL: {
          pivot: [-0.26, 0.68, 0.06],
          geo: buildGeo(function (b) {
            addBox(b, -0.46, 0.18, -0.04, 0.86, 0.09, 0.42, RED);
            addBox(b, -0.82, 0.28, -0.12, 0.32, 0.08, 0.34, RED);
          }),
        },
        wingR: {
          pivot: [0.26, 0.68, 0.06],
          geo: buildGeo(function (b) {
            addBox(b, 0.46, 0.18, -0.04, 0.86, 0.09, 0.42, RED);
            addBox(b, 0.82, 0.28, -0.12, 0.32, 0.08, 0.34, RED);
          }),
        },
        tail: { pivot: [0, 0.46, -0.42], geo: buildGeo(function (b) { addBox(b, 0, 0, -0.26, 0.26, 0.22, 0.48, BLU); addBox(b, 0, -0.02, -0.58, 0.14, 0.14, 0.28, BLU); }) },
        legFL: { pivot: [-0.2, 0.26, 0.24], geo: buildGeo(function (b) { addBox(b, 0, -0.13, 0, 0.18, 0.26, 0.18, BLU); }) },
        legFR: { pivot: [0.2, 0.26, 0.24], geo: buildGeo(function (b) { addBox(b, 0, -0.13, 0, 0.18, 0.26, 0.18, BLU); }) },
        legBL: { pivot: [-0.2, 0.26, -0.24], geo: buildGeo(function (b) { addBox(b, 0, -0.13, 0, 0.18, 0.26, 0.18, BLU); }) },
        legBR: { pivot: [0.2, 0.26, -0.24], geo: buildGeo(function (b) { addBox(b, 0, -0.13, 0, 0.18, 0.26, 0.18, BLU); }) },
      };
    },

    // Latias (#380): sleek red-and-white jet-dragon, triangular red ear-crests, blue chest triangle & swept wings!
    p380: function () {
      const RED = 0xd84848;
      const WHT = 0xf4f6f8;
      const BLU = 0x4888d4;
      return {
        body: {
          pivot: [0, 0.68, 0],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0, 0.08, 0.28, 0.28, 0.44, WHT);
            addBox(b, 0, 0.02, 0.305, 0.14, 0.14, 0.03, BLU);
            addBox(b, 0, -0.04, -0.32, 0.32, 0.24, 0.48, RED);
          }),
        },
        head: {
          pivot: [0, 0.92, 0.28],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.12, 0.06, 0.24, 0.22, 0.34, RED);
            addBox(b, 0, 0.06, 0.14, 0.2, 0.1, 0.18, WHT);
            addBox(b, -0.14, 0.28, -0.08, 0.07, 0.24, 0.2, RED);
            addBox(b, 0.14, 0.28, -0.08, 0.07, 0.24, 0.2, RED);
            addEyes(b, 0.14, 0.235, 0.09, 0.06, 0xf4d444);
          }),
        },
        wingL: { pivot: [-0.18, 0.66, -0.14], geo: buildGeo(function (b) { addBox(b, -0.44, 0.02, -0.16, 0.78, 0.07, 0.32, RED); }) },
        wingR: { pivot: [0.18, 0.66, -0.14], geo: buildGeo(function (b) { addBox(b, 0.44, 0.02, -0.16, 0.78, 0.07, 0.32, RED); }) },
      };
    },

    // Latios (#381): sleek blue-and-white jet-dragon, angular blue ear-crests, red chest triangle & swept jet wings!
    p381: function () {
      const BLU = 0x4c88dc;
      const WHT = 0xf4f6f8;
      const RED = 0xd84444;
      return {
        body: {
          pivot: [0, 0.72, 0],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0, 0.08, 0.3, 0.3, 0.48, WHT);
            addBox(b, 0, 0.02, 0.325, 0.14, 0.14, 0.03, RED);
            addBox(b, 0, -0.04, -0.34, 0.34, 0.26, 0.54, BLU);
          }),
        },
        head: {
          pivot: [0, 0.98, 0.3],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.12, 0.06, 0.26, 0.24, 0.36, BLU);
            addBox(b, 0, 0.06, 0.14, 0.22, 0.1, 0.18, WHT);
            addBox(b, -0.16, 0.32, -0.1, 0.08, 0.3, 0.24, BLU);
            addBox(b, 0.16, 0.32, -0.1, 0.08, 0.3, 0.24, BLU);
            addEyes(b, 0.14, 0.245, 0.095, 0.06, RED);
          }),
        },
        wingL: { pivot: [-0.2, 0.7, -0.16], geo: buildGeo(function (b) { addBox(b, -0.5, 0.02, -0.18, 0.9, 0.07, 0.36, BLU); }) },
        wingR: { pivot: [0.2, 0.7, -0.16], geo: buildGeo(function (b) { addBox(b, 0.5, 0.02, -0.18, 0.9, 0.07, 0.36, BLU); }) },
      };
    },

    // Kyogre (#382): massive deep-blue orca leviathan, white chin/belly, huge winged fins with glowing crimson lines!
    p382: function () {
      const BLU = 0x3868b8;
      const WHT = 0xf4f6f8;
      const RED = 0xff3c48;
      return {
        body: {
          pivot: [0, 0.44, 0],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.04, 0, 0.78, 0.44, 1.06, BLU);
            addBox(b, 0, -0.14, 0.06, 0.72, 0.18, 0.96, WHT);
            // White oval eye spots
            addBox(b, -0.26, 0.265, 0.24, 0.16, 0.02, 0.18, WHT);
            addBox(b, 0.26, 0.265, 0.24, 0.16, 0.02, 0.18, WHT);
            addEyes(b, 0.08, 0.535, 0.22, 0.09, 0xf4d444);
          }),
        },
        glowLines: {
          parent: "body",
          pivot: [0, 0.27, 0],
          glow: true,
          geo: buildGeo(function (b) {
            addBox(b, -0.28, 0, -0.1, 0.08, 0.03, 0.68, RED);
            addBox(b, 0.28, 0, -0.1, 0.08, 0.03, 0.68, RED);
          }),
        },
        wingL: {
          pivot: [-0.42, 0.46, 0.12],
          geo: buildGeo(function (b) {
            addBox(b, -0.44, 0, -0.06, 0.84, 0.09, 0.46, BLU);
            addBox(b, -0.48, 0.05, -0.06, 0.64, 0.02, 0.09, RED);
            addBox(b, -0.78, 0, 0.08, 0.16, 0.09, 0.18, WHT);
          }),
        },
        wingR: {
          pivot: [0.42, 0.46, 0.12],
          geo: buildGeo(function (b) {
            addBox(b, 0.44, 0, -0.06, 0.84, 0.09, 0.46, BLU);
            addBox(b, 0.48, 0.05, -0.06, 0.64, 0.02, 0.09, RED);
            addBox(b, 0.78, 0, 0.08, 0.16, 0.09, 0.18, WHT);
          }),
        },
        tail: {
          pivot: [0, 0.44, -0.56],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0, -0.24, 0.34, 0.12, 0.44, BLU);
            addBox(b, -0.24, 0, -0.52, 0.28, 0.09, 0.34, BLU);
            addBox(b, 0.24, 0, -0.52, 0.28, 0.09, 0.34, BLU);
          }),
        },
      };
    },

    // Groudon (#383): massive crimson armored colossus, dark-gray underbelly, glowing yellow fissures & spiked tail!
    p383: function () {
      const RED = 0xd84034;
      const DRK = 0x383840;
      const YEL = 0xf4d444;
      const WHT = 0xf4f4f0;
      return {
        body: {
          pivot: [0, 0.68, 0],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.06, 0, 0.68, 0.64, 0.56, RED);
            addBox(b, 0, -0.04, 0.285, 0.52, 0.44, 0.06, DRK);
            // White shoulder spikes
            addBox(b, -0.36, 0.28, 0.06, 0.16, 0.22, 0.24, RED);
            addBox(b, 0.36, 0.28, 0.06, 0.16, 0.22, 0.24, RED);
            addBox(b, 0, 0.4, -0.08, 0.12, 0.16, 0.12, WHT);
          }),
        },
        head: {
          pivot: [0, 1.06, 0.16],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.12, 0.08, 0.48, 0.32, 0.48, RED);
            addBox(b, 0, 0.0, 0.16, 0.44, 0.12, 0.32, DRK);
            addBox(b, -0.22, 0.26, -0.14, 0.12, 0.12, 0.34, RED);
            addBox(b, 0.22, 0.26, -0.14, 0.12, 0.12, 0.34, RED);
            addEyes(b, 0.16, 0.325, 0.14, 0.08, YEL);
          }),
        },
        wingL: { pivot: [-0.4, 0.78, 0.06], geo: buildGeo(function (b) { addBox(b, -0.14, -0.14, 0.1, 0.24, 0.36, 0.26, RED); addBox(b, -0.16, -0.3, 0.24, 0.22, 0.1, 0.14, WHT); }) },
        wingR: { pivot: [0.4, 0.78, 0.06], geo: buildGeo(function (b) { addBox(b, 0.14, -0.14, 0.1, 0.24, 0.36, 0.26, RED); addBox(b, 0.16, -0.3, 0.24, 0.22, 0.1, 0.14, WHT); }) },
        tail: {
          pivot: [0, 0.48, -0.32],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0, -0.28, 0.42, 0.28, 0.54, RED);
            addBox(b, 0, 0.02, -0.66, 0.56, 0.16, 0.3, RED);
          }),
        },
        legL: { pivot: [-0.22, 0.36, 0], geo: buildGeo(function (b) { addBox(b, 0, -0.18, 0.02, 0.24, 0.36, 0.26, RED); addBox(b, 0, -0.32, 0.14, 0.22, 0.09, 0.14, WHT); }) },
        legR: { pivot: [0.22, 0.36, 0], geo: buildGeo(function (b) { addBox(b, 0, -0.18, 0.02, 0.24, 0.36, 0.26, RED); addBox(b, 0, -0.32, 0.14, 0.22, 0.09, 0.14, WHT); }) },
      };
    },

    // Jirachi (#385): small floating wish sprite, iconic 3-pointed bright-yellow star crown & teal wish-tags!
    p385: function () {
      const WHT = 0xf4f6f8;
      const YEL = 0xf4d444;
      const TEAL = 0x58b8c8;
      const BLK = 0x222228;
      return {
        body: {
          pivot: [0, 0.42, 0],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0, 0, 0.24, 0.28, 0.22, WHT);
            // Floating white cape streamers
            addBox(b, -0.18, -0.02, -0.14, 0.14, 0.24, 0.05, WHT);
            addBox(b, 0.18, -0.02, -0.14, 0.14, 0.24, 0.05, WHT);
          }),
        },
        head: {
          pivot: [0, 0.62, 0],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.12, 0, 0.32, 0.28, 0.28, WHT);
            addEyes(b, 0.12, 0.145, 0.09, 0.07, BLK);
            addBox(b, -0.1, 0.07, 0.145, 0.07, 0.07, 0.02, TEAL);
            addBox(b, 0.1, 0.07, 0.145, 0.07, 0.07, 0.02, TEAL);
            // Iconic 3-pointed golden star wish crown!
            addBox(b, 0, 0.3, 0, 0.54, 0.16, 0.18, YEL);
            addBox(b, 0, 0.46, 0, 0.2, 0.22, 0.14, YEL);
            addBox(b, -0.34, 0.34, 0, 0.18, 0.18, 0.12, YEL);
            addBox(b, 0.34, 0.34, 0, 0.18, 0.18, 0.12, YEL);
            // Teal hanging wish-tag ribbons
            addBox(b, -0.36, 0.18, 0, 0.09, 0.22, 0.04, TEAL);
            addBox(b, 0.36, 0.18, 0, 0.09, 0.22, 0.04, TEAL);
            addBox(b, 0, 0.6, 0, 0.09, 0.16, 0.04, TEAL);
          }),
        },
      };
    },

    // --- High-Fidelity Official Gen 4 & Gen 5 Models (#387-#500) ---

    // Turtwig (#387): bright lime-green turtle, yellow jaw, brown soil shell with yellow rim & twin-leaf twig on head!
    p387: function () {
      const GRN = 0x88cc54;
      const YEL = 0xf4e488;
      const BRN = 0x9c7448;
      const BRN2 = 0x6c4c2c;
      const LEAF = 0x58b848;
      return {
        body: {
          pivot: [0, 0.3, 0],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.06, -0.02, 0.44, 0.26, 0.5, BRN);
            addBox(b, 0, -0.06, -0.02, 0.46, 0.07, 0.52, YEL);
            addBox(b, 0, 0.2, -0.02, 0.32, 0.08, 0.36, BRN2);
            addBox(b, 0, -0.12, -0.02, 0.4, 0.1, 0.46, GRN);
          }),
        },
        head: {
          pivot: [0, 0.38, 0.26],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.1, 0.06, 0.32, 0.26, 0.3, GRN);
            addBox(b, 0, 0.02, 0.08, 0.3, 0.1, 0.26, YEL);
            // Iconic twin-leaf head twig!
            addBox(b, 0, 0.28, 0.04, 0.05, 0.16, 0.05, BRN2);
            addBox(b, -0.12, 0.38, 0.04, 0.16, 0.06, 0.1, LEAF);
            addBox(b, 0.12, 0.38, 0.04, 0.16, 0.06, 0.1, LEAF);
            addEyes(b, 0.14, 0.215, 0.095, 0.07, 0x222228);
          }),
        },
        legFL: { pivot: [-0.15, 0.16, 0.16], geo: buildGeo(function (b) { addBox(b, 0, -0.08, 0, 0.11, 0.16, 0.12, GRN); }) },
        legFR: { pivot: [0.15, 0.16, 0.16], geo: buildGeo(function (b) { addBox(b, 0, -0.08, 0, 0.11, 0.16, 0.12, GRN); }) },
        legBL: { pivot: [-0.15, 0.16, -0.18], geo: buildGeo(function (b) { addBox(b, 0, -0.08, 0, 0.11, 0.16, 0.12, GRN); }) },
        legBR: { pivot: [0.15, 0.16, -0.18], geo: buildGeo(function (b) { addBox(b, 0, -0.08, 0, 0.11, 0.16, 0.12, GRN); }) },
      };
    },

    // Torterra (#389): massive green continent tortoise with rocky mountains & a miniature oak tree growing on its shell!
    p389: function () {
      const GRN = 0x68a848;
      const GRN2 = 0x488838;
      const SHELL = 0x8c6844;
      const ROCK = 0x7a8088;
      const TRUNK = 0x6c4c2c;
      const CANOPY = 0x4ca844;
      return {
        body: {
          pivot: [0, 0.44, 0],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.02, 0, 0.86, 0.34, 0.92, SHELL);
            addBox(b, 0, 0.2, 0, 0.78, 0.08, 0.84, GRN2);
            // 3 gray rocky mountain peaks on shell!
            addBox(b, -0.22, 0.36, -0.08, 0.24, 0.28, 0.24, ROCK);
            addBox(b, -0.22, 0.54, -0.08, 0.12, 0.14, 0.12, ROCK);
            addBox(b, -0.04, 0.32, -0.24, 0.18, 0.2, 0.18, ROCK);
            // Iconic miniature oak tree growing on right side of shell!
            addBox(b, 0.22, 0.36, 0.04, 0.11, 0.32, 0.11, TRUNK);
            addBox(b, 0.22, 0.58, 0.04, 0.42, 0.24, 0.42, CANOPY);
            addBox(b, 0.22, 0.74, 0.04, 0.28, 0.12, 0.28, GRN);
          }),
        },
        head: {
          pivot: [0, 0.46, 0.5],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.06, 0.12, 0.38, 0.28, 0.36, GRN);
            addBox(b, -0.22, 0.06, 0.04, 0.12, 0.08, 0.14, 0xf4f4e8);
            addBox(b, 0.22, 0.06, 0.04, 0.12, 0.08, 0.14, 0xf4f4e8);
            addEyes(b, 0.12, 0.305, 0.11, 0.075, 0xd83838);
          }),
        },
        tail: { pivot: [0, 0.38, -0.48], geo: buildGeo(function (b) { addBox(b, 0, 0, -0.14, 0.22, 0.18, 0.26, GRN2); }) },
        legFL: { pivot: [-0.3, 0.22, 0.32], geo: buildGeo(function (b) { addBox(b, 0, -0.11, 0, 0.22, 0.22, 0.22, GRN2); }) },
        legFR: { pivot: [0.3, 0.22, 0.32], geo: buildGeo(function (b) { addBox(b, 0, -0.11, 0, 0.22, 0.22, 0.22, GRN2); }) },
        legBL: { pivot: [-0.3, 0.22, -0.32], geo: buildGeo(function (b) { addBox(b, 0, -0.11, 0, 0.22, 0.22, 0.22, GRN2); }) },
        legBR: { pivot: [0.3, 0.22, -0.32], geo: buildGeo(function (b) { addBox(b, 0, -0.11, 0, 0.22, 0.22, 0.22, GRN2); }) },
      };
    },

    // Chimchar (#390): playful orange chimp with cream face/belly, head swirl tuft & glowing fiery tail!
    p390: function () {
      const ORG = 0xf0843c;
      const CRM = 0xf8e0a4;
      const RED = 0xd83c28;
      const FLM = 0xff6818;
      const YEL = 0xffe044;
      return {
        body: { pivot: [0, 0.36, 0], geo: buildGeo(function (b) { addBox(b, 0, 0, 0, 0.28, 0.3, 0.24, ORG); addBox(b, 0, -0.02, 0.125, 0.2, 0.22, 0.02, CRM); }) },
        head: {
          pivot: [0, 0.56, 0.02],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.14, 0, 0.32, 0.28, 0.3, ORG);
            addBox(b, 0, 0.1, 0.155, 0.26, 0.18, 0.02, CRM);
            // Big ears with red interior
            addBox(b, -0.2, 0.16, 0, 0.1, 0.14, 0.07, ORG);
            addBox(b, -0.2, 0.16, 0.04, 0.06, 0.09, 0.02, RED);
            addBox(b, 0.2, 0.16, 0, 0.1, 0.14, 0.07, ORG);
            addBox(b, 0.2, 0.16, 0.04, 0.06, 0.09, 0.02, RED);
            // Head curl tuft
            addBox(b, 0, 0.32, 0.04, 0.1, 0.12, 0.1, ORG);
            addEyes(b, 0.13, 0.17, 0.085, 0.075, 0x222228);
          }),
        },
        wingL: { pivot: [-0.18, 0.44, 0], geo: buildGeo(function (b) { addBox(b, -0.06, -0.1, 0.04, 0.09, 0.24, 0.09, ORG); }) },
        wingR: { pivot: [0.18, 0.44, 0], geo: buildGeo(function (b) { addBox(b, 0.06, -0.1, 0.04, 0.09, 0.24, 0.09, ORG); }) },
        tail: {
          pivot: [0, 0.32, -0.14],
          glow: true,
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.06, -0.12, 0.16, 0.18, 0.16, FLM);
            addBox(b, 0, 0.16, -0.14, 0.1, 0.12, 0.1, YEL);
          }),
        },
        legL: { pivot: [-0.09, 0.2, 0], geo: buildGeo(function (b) { addBox(b, 0, -0.1, 0.02, 0.1, 0.2, 0.13, ORG); }) },
        legR: { pivot: [0.09, 0.2, 0], geo: buildGeo(function (b) { addBox(b, 0, -0.1, 0.02, 0.1, 0.2, 0.13, ORG); }) },
      };
    },

    // Infernape (#392): martial-arts fire monkey, blazing flame crown, white/orange fur & golden shoulder/chest armor!
    p392: function () {
      const ORG = 0xe86834;
      const WHT = 0xf4f0e4;
      const GLD = 0xf4cc44;
      const FLM = 0xff6c1c;
      const YEL = 0xffe448;
      return {
        body: {
          pivot: [0, 0.56, 0],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.02, 0, 0.34, 0.4, 0.28, WHT);
            addBox(b, 0, 0.1, 0.145, 0.28, 0.22, 0.03, ORG);
            // Gold shoulder armor & chest plates
            addBox(b, -0.22, 0.18, 0, 0.18, 0.16, 0.24, GLD);
            addBox(b, 0.22, 0.18, 0, 0.18, 0.16, 0.24, GLD);
            addBox(b, 0, 0.22, 0.14, 0.24, 0.1, 0.05, GLD);
          }),
        },
        head: {
          pivot: [0, 0.84, 0.04],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.1, 0.02, 0.28, 0.24, 0.28, WHT);
            addBox(b, 0, 0.12, 0.165, 0.22, 0.12, 0.02, 0xd83c28);
            addEyes(b, 0.12, 0.18, 0.085, 0.065, 0x222228);
          }),
        },
        flameCrown: {
          parent: "head",
          pivot: [0, 0.28, 0],
          glow: true,
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.08, 0, 0.22, 0.22, 0.22, FLM);
            addBox(b, 0, 0.24, 0, 0.14, 0.18, 0.14, YEL);
          }),
        },
        wingL: { pivot: [-0.24, 0.68, 0], geo: buildGeo(function (b) { addBox(b, -0.06, -0.16, 0.06, 0.11, 0.36, 0.11, ORG); addBox(b, -0.06, -0.32, 0.08, 0.13, 0.1, 0.13, GLD); }) },
        wingR: { pivot: [0.24, 0.68, 0], geo: buildGeo(function (b) { addBox(b, 0.06, -0.16, 0.06, 0.11, 0.36, 0.11, ORG); addBox(b, 0.06, -0.32, 0.08, 0.13, 0.1, 0.13, GLD); }) },
        tail: { pivot: [0, 0.42, -0.16], geo: buildGeo(function (b) { addBox(b, 0, 0.02, -0.26, 0.07, 0.07, 0.44, ORG); }) },
        legL: { pivot: [-0.12, 0.32, 0], geo: buildGeo(function (b) { addBox(b, 0, -0.16, 0, 0.12, 0.32, 0.14, WHT); addBox(b, 0, -0.16, 0.08, 0.13, 0.09, 0.05, GLD); }) },
        legR: { pivot: [0.12, 0.32, 0], geo: buildGeo(function (b) { addBox(b, 0, -0.16, 0, 0.12, 0.32, 0.14, WHT); addBox(b, 0, -0.16, 0.08, 0.13, 0.09, 0.05, GLD); }) },
      };
    },

    // Empoleon (#395): regal navy-blue emperor penguin, tuxedo belly, sharp flippers & iconic golden 3-pronged face trident!
    p395: function () {
      const NAVY = 0x385078;
      const BLU = 0x68a4dc;
      const GLD = 0xf4cc44;
      const BLK = 0x1e222c;
      return {
        body: {
          pivot: [0, 0.56, 0],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0, 0, 0.48, 0.62, 0.42, NAVY);
            addBox(b, 0, 0.02, 0.215, 0.34, 0.52, 0.03, BLU);
            addBox(b, 0, 0.2, 0.23, 0.22, 0.14, 0.03, GLD);
          }),
        },
        head: {
          pivot: [0, 0.94, 0.04],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.12, 0, 0.34, 0.28, 0.32, NAVY);
            // Iconic huge golden 3-pronged emperor trident crown!
            addBox(b, 0, 0.1, 0.18, 0.12, 0.1, 0.16, GLD);
            addBox(b, 0, 0.32, 0.12, 0.09, 0.28, 0.09, GLD);
            addBox(b, -0.18, 0.24, 0.12, 0.08, 0.2, 0.09, GLD);
            addBox(b, 0.18, 0.24, 0.12, 0.08, 0.2, 0.09, GLD);
            addEyes(b, 0.14, 0.165, 0.1, 0.065, BLK);
          }),
        },
        wingL: { pivot: [-0.28, 0.72, 0], geo: buildGeo(function (b) { addBox(b, -0.1, -0.18, 0.02, 0.12, 0.46, 0.22, NAVY); addBox(b, -0.12, -0.34, 0.04, 0.1, 0.18, 0.2, BLU); }) },
        wingR: { pivot: [0.28, 0.72, 0], geo: buildGeo(function (b) { addBox(b, 0.1, -0.18, 0.02, 0.12, 0.46, 0.22, NAVY); addBox(b, 0.12, -0.34, 0.04, 0.1, 0.18, 0.2, BLU); }) },
        legL: { pivot: [-0.14, 0.22, 0.04], geo: buildGeo(function (b) { addBox(b, 0, -0.12, 0.04, 0.14, 0.12, 0.22, GLD); }) },
        legR: { pivot: [0.14, 0.22, 0.04], geo: buildGeo(function (b) { addBox(b, 0, -0.12, 0.04, 0.14, 0.12, 0.22, GLD); }) },
      };
    },

    // Luxray (#405): sleek black-and-blue electric lion, spiky black mane, yellow leg bands & glowing star tail!
    p405: function () {
      const BLU = 0x3c588c;
      const BLK = 0x242430;
      const YEL = 0xf8d438;
      return {
        body: {
          pivot: [0, 0.44, 0],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0, -0.04, 0.36, 0.3, 0.62, BLU);
            addBox(b, 0, 0.08, 0.22, 0.46, 0.42, 0.3, BLK);
          }),
        },
        head: {
          pivot: [0, 0.62, 0.32],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.1, 0.08, 0.34, 0.28, 0.32, BLU);
            // Spiky black lion mane crest
            addBox(b, 0, 0.28, 0.0, 0.38, 0.16, 0.28, BLK);
            addBox(b, 0, 0.4, -0.06, 0.18, 0.16, 0.18, BLK);
            addEyes(b, 0.12, 0.245, 0.1, 0.075, YEL);
          }),
        },
        earL: { parent: "head", pivot: [-0.15, 0.24, 0.02], geo: buildGeo(function (b) { addBox(b, -0.04, 0.08, 0, 0.11, 0.14, 0.08, BLK); addBox(b, -0.04, 0.08, 0.045, 0.06, 0.08, 0.02, YEL); }) },
        earR: { parent: "head", pivot: [0.15, 0.24, 0.02], geo: buildGeo(function (b) { addBox(b, 0.04, 0.08, 0, 0.11, 0.14, 0.08, BLK); addBox(b, 0.04, 0.08, 0.045, 0.06, 0.08, 0.02, YEL); }) },
        tail: {
          pivot: [0, 0.42, -0.36],
          glow: true,
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.06, -0.22, 0.06, 0.06, 0.4, BLK);
            // Iconic 4-pointed yellow electric star tail tip!
            addBox(b, 0, 0.1, -0.46, 0.28, 0.09, 0.09, YEL);
            addBox(b, 0, 0.1, -0.46, 0.09, 0.28, 0.09, YEL);
          }),
        },
        legFL: { pivot: [-0.13, 0.24, 0.2], geo: buildGeo(function (b) { addBox(b, 0, -0.12, 0, 0.11, 0.26, 0.11, BLU); addBox(b, 0, -0.16, 0, 0.12, 0.06, 0.12, YEL); }) },
        legFR: { pivot: [0.13, 0.24, 0.2], geo: buildGeo(function (b) { addBox(b, 0, -0.12, 0, 0.11, 0.26, 0.11, BLU); addBox(b, 0, -0.16, 0, 0.12, 0.06, 0.12, YEL); }) },
        legBL: { pivot: [-0.13, 0.24, -0.22], geo: buildGeo(function (b) { addBox(b, 0, -0.12, 0, 0.11, 0.26, 0.11, BLU); }) },
        legBR: { pivot: [0.13, 0.24, -0.22], geo: buildGeo(function (b) { addBox(b, 0, -0.12, 0, 0.11, 0.26, 0.11, BLU); }) },
      };
    },

    // Pachirisu (#417): cute white electric squirrel, pale-blue dorsal stripe, yellow cheeks & giant curled fluffy tail!
    p417: function () {
      const WHT = 0xf4f6f8;
      const BLU = 0x78c4f0;
      const YEL = 0xf4d448;
      const BLK = 0x222228;
      return {
        body: { pivot: [0, 0.28, 0], geo: buildGeo(function (b) { addBox(b, 0, 0, 0, 0.26, 0.24, 0.34, WHT); addBox(b, 0, 0.125, -0.02, 0.09, 0.03, 0.32, BLU); }) },
        head: {
          pivot: [0, 0.44, 0.14],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.12, 0.04, 0.32, 0.26, 0.28, WHT);
            addBox(b, 0, 0.255, 0.04, 0.09, 0.03, 0.28, BLU);
            addBox(b, -0.13, 0.08, 0.185, 0.09, 0.08, 0.02, YEL);
            addBox(b, 0.13, 0.08, 0.185, 0.09, 0.08, 0.02, YEL);
            addEyes(b, 0.14, 0.185, 0.085, 0.065, BLK);
          }),
        },
        earL: { parent: "head", pivot: [-0.11, 0.26, 0], geo: buildGeo(function (b) { addBox(b, -0.02, 0.1, 0, 0.08, 0.2, 0.06, WHT); addBox(b, -0.02, 0.18, 0, 0.08, 0.07, 0.065, BLU); }) },
        earR: { parent: "head", pivot: [0.11, 0.26, 0], geo: buildGeo(function (b) { addBox(b, 0.02, 0.1, 0, 0.08, 0.2, 0.06, WHT); addBox(b, 0.02, 0.18, 0, 0.08, 0.07, 0.065, BLU); }) },
        tail: {
          pivot: [0, 0.32, -0.18],
          geo: buildGeo(function (b) {
            // Iconic huge curled fluffy squirrel tail!
            addBox(b, 0, 0.2, -0.16, 0.28, 0.42, 0.28, WHT);
            addBox(b, 0, 0.42, -0.06, 0.26, 0.18, 0.24, BLU);
          }),
        },
        legFL: { pivot: [-0.09, 0.16, 0.1], geo: buildGeo(function (b) { addBox(b, 0, -0.08, 0, 0.08, 0.16, 0.08, WHT); }) },
        legFR: { pivot: [0.09, 0.16, 0.1], geo: buildGeo(function (b) { addBox(b, 0, -0.08, 0, 0.08, 0.16, 0.08, WHT); }) },
        legBL: { pivot: [-0.09, 0.16, -0.12], geo: buildGeo(function (b) { addBox(b, 0, -0.08, 0, 0.08, 0.16, 0.08, WHT); }) },
        legBR: { pivot: [0.09, 0.16, -0.12], geo: buildGeo(function (b) { addBox(b, 0, -0.08, 0, 0.08, 0.16, 0.08, WHT); }) },
      };
    },

    // Drifloon (#425): floating purple balloon with yellow 'X' tape, fluffy white cloud hat & dangling yellow heart strings!
    p425: function () {
      const PRP = 0x8c64c4;
      const YEL = 0xf4d83c;
      const WHT = 0xf4f6f8;
      const BLK = 0x1e1c24;
      return {
        body: {
          pivot: [0, 0.72, 0],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0, 0, 0.44, 0.44, 0.42, PRP);
            // Iconic yellow 'X' tape over mouth!
            addBox(b, 0, -0.04, 0.215, 0.18, 0.05, 0.02, YEL);
            addBox(b, 0, -0.04, 0.215, 0.05, 0.18, 0.02, YEL);
            // Fluffy white cloud puff on top
            addBox(b, 0, 0.26, 0, 0.28, 0.16, 0.26, WHT);
            addBox(b, -0.1, 0.28, 0.04, 0.16, 0.12, 0.16, WHT);
            addBox(b, 0.1, 0.28, 0.04, 0.16, 0.12, 0.16, WHT);
            addEyes(b, 0.08, 0.215, 0.12, 0.06, BLK);
            // Two dangling yellow string arms with heart tips
            addBox(b, -0.1, -0.34, 0, 0.04, 0.28, 0.04, PRP);
            addBox(b, 0.1, -0.34, 0, 0.04, 0.28, 0.04, PRP);
            addBox(b, -0.1, -0.5, 0, 0.1, 0.09, 0.05, YEL);
            addBox(b, 0.1, -0.5, 0, 0.1, 0.09, 0.05, YEL);
          }),
        },
      };
    },

    // Weavile (#461): sleek dark-slate weasel, iconic bright-red fan feather crown, red collar & twin red tail feathers!
    p461: function () {
      const DRK = 0x384054;
      const RED = 0xe84858;
      const GLD = 0xf4d444;
      return {
        body: {
          pivot: [0, 0.42, 0],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0, 0, 0.26, 0.34, 0.22, DRK);
            addBox(b, 0, 0.16, 0.02, 0.32, 0.12, 0.26, RED);
          }),
        },
        head: {
          pivot: [0, 0.64, 0.02],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.12, 0, 0.26, 0.24, 0.24, DRK);
            addBox(b, 0, 0.2, 0.125, 0.07, 0.07, 0.02, GLD);
            // Iconic red fan feather crest!
            addBox(b, 0, 0.34, -0.02, 0.48, 0.22, 0.07, RED);
            addBox(b, 0, 0.44, -0.02, 0.24, 0.12, 0.07, RED);
            addEyes(b, 0.12, 0.125, 0.08, 0.065, RED);
          }),
        },
        wingL: { pivot: [-0.16, 0.5, 0], geo: buildGeo(function (b) { addBox(b, -0.06, -0.1, 0.06, 0.08, 0.24, 0.08, DRK); addBox(b, -0.06, -0.22, 0.12, 0.1, 0.06, 0.14, 0xf8f8f4); }) },
        wingR: { pivot: [0.16, 0.5, 0], geo: buildGeo(function (b) { addBox(b, 0.06, -0.1, 0.06, 0.08, 0.24, 0.08, DRK); addBox(b, 0.06, -0.22, 0.12, 0.1, 0.06, 0.14, 0xf8f8f4); }) },
        tail: { pivot: [0, 0.32, -0.14], geo: buildGeo(function (b) { addBox(b, -0.08, 0.08, -0.18, 0.06, 0.18, 0.28, RED); addBox(b, 0.08, 0.08, -0.18, 0.06, 0.18, 0.28, RED); }) },
        legL: { pivot: [-0.09, 0.22, 0], geo: buildGeo(function (b) { addBox(b, 0, -0.11, 0.02, 0.09, 0.22, 0.12, DRK); }) },
        legR: { pivot: [0.09, 0.22, 0], geo: buildGeo(function (b) { addBox(b, 0, -0.11, 0.02, 0.09, 0.22, 0.12, DRK); }) },
      };
    },

    // Electivire (#466): bulky yellow electric yeti with bold black lightning stripes, antennae & glowing red-tipped twin cable tails!
    p466: function () {
      const YEL = 0xf4cc34;
      const BLK = 0x26262e;
      const RED = 0xe84434;
      return {
        body: {
          pivot: [0, 0.62, 0],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.04, 0, 0.64, 0.56, 0.48, YEL);
            addBox(b, 0, 0.14, 0.245, 0.54, 0.08, 0.02, BLK);
            addBox(b, 0, -0.08, 0.245, 0.54, 0.08, 0.02, BLK);
            addBox(b, 0, 0.04, -0.245, 0.46, 0.28, 0.03, BLK);
          }),
        },
        head: {
          pivot: [0, 0.96, 0.04],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.12, 0.02, 0.4, 0.3, 0.36, YEL);
            addBox(b, 0, 0.22, 0.02, 0.42, 0.08, 0.38, BLK);
            addBox(b, -0.1, 0.36, 0, 0.05, 0.22, 0.05, BLK);
            addBox(b, 0.1, 0.36, 0, 0.05, 0.22, 0.05, BLK);
            addEyes(b, 0.12, 0.205, 0.11, 0.075, RED);
          }),
        },
        wingL: { pivot: [-0.38, 0.72, 0], geo: buildGeo(function (b) { addBox(b, -0.12, -0.14, 0.04, 0.22, 0.42, 0.22, YEL); addBox(b, -0.12, -0.14, 0.04, 0.23, 0.08, 0.23, BLK); }) },
        wingR: { pivot: [0.38, 0.72, 0], geo: buildGeo(function (b) { addBox(b, 0.12, -0.14, 0.04, 0.22, 0.42, 0.22, YEL); addBox(b, 0.12, -0.14, 0.04, 0.23, 0.08, 0.23, BLK); }) },
        tail: {
          pivot: [0, 0.56, -0.26],
          glow: true,
          geo: buildGeo(function (b) {
            addBox(b, -0.16, 0.1, -0.2, 0.07, 0.07, 0.38, BLK);
            addBox(b, -0.16, 0.1, -0.42, 0.12, 0.12, 0.12, RED);
            addBox(b, 0.16, 0.1, -0.2, 0.07, 0.07, 0.38, BLK);
            addBox(b, 0.16, 0.1, -0.42, 0.12, 0.12, 0.12, RED);
          }),
        },
        legL: { pivot: [-0.18, 0.32, 0], geo: buildGeo(function (b) { addBox(b, 0, -0.16, 0, 0.2, 0.32, 0.22, YEL); addBox(b, 0, -0.2, 0, 0.21, 0.07, 0.23, BLK); }) },
        legR: { pivot: [0.18, 0.32, 0], geo: buildGeo(function (b) { addBox(b, 0, -0.16, 0, 0.2, 0.32, 0.22, YEL); addBox(b, 0, -0.2, 0, 0.21, 0.07, 0.23, BLK); }) },
      };
    },

    // Magmortar (#467): bulky red/yellow flame titan with magenta shoulder flames & dark-gray twin arm cannons!
    p467: function () {
      const RED = 0xe84834;
      const YEL = 0xf8c834;
      const MAG = 0xd84888;
      const DRK = 0x383840;
      const FLM = 0xff7818;
      return {
        body: {
          pivot: [0, 0.58, 0],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0, 0, 0.58, 0.56, 0.46, RED);
            addBox(b, 0, -0.04, 0.235, 0.42, 0.34, 0.03, YEL);
            // Magenta shoulder flame flares
            addBox(b, -0.3, 0.28, -0.04, 0.2, 0.24, 0.2, MAG);
            addBox(b, 0.3, 0.28, -0.04, 0.2, 0.24, 0.2, MAG);
          }),
        },
        head: {
          pivot: [0, 0.92, 0.04],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.12, 0.02, 0.38, 0.28, 0.36, RED);
            addBox(b, 0, 0.02, 0.18, 0.26, 0.12, 0.14, YEL);
            addBox(b, 0, 0.3, -0.02, 0.3, 0.16, 0.24, MAG);
            addEyes(b, 0.15, 0.205, 0.11, 0.07, 0x222228);
          }),
        },
        wingL: {
          pivot: [-0.36, 0.66, 0.06],
          glow: true,
          geo: buildGeo(function (b) {
            addBox(b, -0.1, -0.06, 0.12, 0.22, 0.22, 0.38, DRK);
            addBox(b, -0.1, -0.06, 0.34, 0.16, 0.16, 0.08, FLM);
          }),
        },
        wingR: {
          pivot: [0.36, 0.66, 0.06],
          glow: true,
          geo: buildGeo(function (b) {
            addBox(b, 0.1, -0.06, 0.12, 0.22, 0.22, 0.38, DRK);
            addBox(b, 0.1, -0.06, 0.34, 0.16, 0.16, 0.08, FLM);
          }),
        },
        legL: { pivot: [-0.18, 0.28, 0], geo: buildGeo(function (b) { addBox(b, 0, -0.14, 0, 0.18, 0.28, 0.22, YEL); }) },
        legR: { pivot: [0.18, 0.28, 0], geo: buildGeo(function (b) { addBox(b, 0, -0.14, 0, 0.18, 0.28, 0.22, YEL); }) },
      };
    },

    // Leafeon (#470): cream forest fox with leafy emerald ears, forehead leaf curl, brown paws & broad green leaf tail!
    p470: function () {
      const CRM = 0xf4e4a8;
      const GRN = 0x58b84c;
      const GRN2 = 0x3b8434;
      const BRN = 0x6c4c2c;
      return {
        body: { pivot: [0, 0.36, 0], geo: buildGeo(function (b) { addBox(b, 0, 0, -0.02, 0.38, 0.32, 0.58, CRM); addBox(b, 0, 0.14, 0.14, 0.16, 0.06, 0.12, GRN); }) },
        head: {
          pivot: [0, 0.52, 0.28],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.16, 0.08, 0.38, 0.34, 0.36, CRM);
            addBox(b, 0, 0.36, 0.16, 0.09, 0.22, 0.1, GRN);
            addEyes(b, 0.18, 0.265, 0.11, 0.085, BRN);
          }),
        },
        earL: { parent: "head", pivot: [-0.14, 0.32, 0.04], geo: buildGeo(function (b) { addBox(b, -0.05, 0.18, 0, 0.13, 0.38, 0.07, GRN); addBox(b, -0.05, 0.32, 0, 0.08, 0.14, 0.06, GRN2); }) },
        earR: { parent: "head", pivot: [0.14, 0.32, 0.04], geo: buildGeo(function (b) { addBox(b, 0.05, 0.18, 0, 0.13, 0.38, 0.07, GRN); addBox(b, 0.05, 0.32, 0, 0.08, 0.14, 0.06, GRN2); }) },
        tail: { pivot: [0, 0.4, -0.32], geo: buildGeo(function (b) { addBox(b, 0, 0.12, -0.24, 0.22, 0.08, 0.44, GRN); addBox(b, 0, 0.16, -0.44, 0.14, 0.07, 0.18, GRN2); }) },
        legFL: { pivot: [-0.12, 0.2, 0.18], geo: buildGeo(function (b) { addBox(b, 0, -0.06, 0, 0.11, 0.14, 0.11, CRM); addBox(b, 0, -0.16, 0, 0.11, 0.1, 0.11, BRN); }) },
        legFR: { pivot: [0.12, 0.2, 0.18], geo: buildGeo(function (b) { addBox(b, 0, -0.06, 0, 0.11, 0.14, 0.11, CRM); addBox(b, 0, -0.16, 0, 0.11, 0.1, 0.11, BRN); }) },
        legBL: { pivot: [-0.12, 0.2, -0.2], geo: buildGeo(function (b) { addBox(b, 0, -0.06, 0, 0.11, 0.14, 0.11, CRM); addBox(b, 0, -0.16, 0, 0.11, 0.1, 0.11, BRN); }) },
        legBR: { pivot: [0.12, 0.2, -0.2], geo: buildGeo(function (b) { addBox(b, 0, -0.06, 0, 0.11, 0.14, 0.11, CRM); addBox(b, 0, -0.16, 0, 0.11, 0.1, 0.11, BRN); }) },
      };
    },

    // Dialga (#483): towering steel-blue time dragon, silver armor chestplate, glowing cyan time-diamond & dorsal crest!
    p483: function () {
      const BLU = 0x486498;
      const SLV = 0xa8b8cc;
      const CYN = 0x68e4ff;
      return {
        body: {
          pivot: [0, 0.64, 0],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0, 0, 0.5, 0.44, 0.84, BLU);
            addBox(b, 0, 0.08, 0.425, 0.42, 0.34, 0.1, SLV);
            // Iconic metallic dorsal time fan crest!
            addBox(b, 0, 0.44, -0.06, 0.14, 0.46, 0.56, BLU);
            addBox(b, 0, 0.46, -0.06, 0.16, 0.12, 0.58, CYN);
          }),
        },
        gem: { parent: "body", pivot: [0, 0.1, 0.485], glow: true, geo: buildGeo(function (b) { addBox(b, 0, 0, 0, 0.18, 0.22, 0.05, CYN); }) },
        head: {
          pivot: [0, 0.96, 0.46],
          geo: buildGeo(function (b) {
            addBox(b, 0, -0.16, -0.06, 0.24, 0.44, 0.24, BLU);
            addBox(b, 0, 0.14, 0.08, 0.32, 0.24, 0.42, BLU);
            addBox(b, 0, 0.3, -0.04, 0.12, 0.22, 0.34, SLV);
            addEyes(b, 0.16, 0.295, 0.1, 0.065, 0xe84444);
          }),
        },
        tail: { pivot: [0, 0.56, -0.44], geo: buildGeo(function (b) { addBox(b, 0, 0.04, -0.26, 0.22, 0.18, 0.5, BLU); addBox(b, 0, 0.04, -0.54, 0.12, 0.12, 0.22, CYN); }) },
        legFL: { pivot: [-0.2, 0.32, 0.26], geo: buildGeo(function (b) { addBox(b, 0, -0.16, 0, 0.18, 0.34, 0.18, BLU); addBox(b, 0, -0.32, 0.06, 0.18, 0.08, 0.2, SLV); }) },
        legFR: { pivot: [0.2, 0.32, 0.26], geo: buildGeo(function (b) { addBox(b, 0, -0.16, 0, 0.18, 0.34, 0.18, BLU); addBox(b, 0, -0.32, 0.06, 0.18, 0.08, 0.2, SLV); }) },
        legBL: { pivot: [-0.2, 0.32, -0.26], geo: buildGeo(function (b) { addBox(b, 0, -0.16, 0, 0.18, 0.34, 0.18, BLU); addBox(b, 0, -0.32, 0.06, 0.18, 0.08, 0.2, SLV); }) },
        legBR: { pivot: [0.2, 0.32, -0.26], geo: buildGeo(function (b) { addBox(b, 0, -0.16, 0, 0.18, 0.34, 0.18, BLU); addBox(b, 0, -0.32, 0.06, 0.18, 0.08, 0.2, SLV); }) },
      };
    },

    // Palkia (#484): towering pearl-white/lilac bipedal space dragon, glowing pink shoulder pearls & back fins!
    p484: function () {
      const WHT = 0xf0e4f4;
      const LIL = 0x9c68b4;
      const PNK = 0xff64a8;
      return {
        body: {
          pivot: [0, 0.68, 0],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.06, 0, 0.44, 0.56, 0.38, WHT);
            addBox(b, 0, 0.06, 0.195, 0.12, 0.44, 0.03, PNK);
            addBox(b, -0.3, 0.22, 0, 0.2, 0.22, 0.26, WHT);
            addBox(b, 0.3, 0.22, 0, 0.2, 0.22, 0.26, WHT);
          }),
        },
        pearls: {
          parent: "body",
          pivot: [0, 0.22, 0],
          glow: true,
          geo: buildGeo(function (b) {
            addBox(b, -0.42, 0, 0, 0.14, 0.16, 0.16, PNK);
            addBox(b, 0.42, 0, 0, 0.14, 0.16, 0.16, PNK);
          }),
        },
        head: {
          pivot: [0, 1.04, 0.06],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.14, 0.04, 0.28, 0.24, 0.36, WHT);
            addBox(b, 0, 0.3, -0.06, 0.1, 0.18, 0.32, LIL);
            addEyes(b, 0.14, 0.225, 0.09, 0.065, 0xe84444);
          }),
        },
        wingL: { pivot: [-0.24, 0.8, -0.18], geo: buildGeo(function (b) { addBox(b, -0.26, 0.16, -0.12, 0.46, 0.42, 0.07, WHT); addBox(b, -0.28, 0.16, -0.12, 0.14, 0.38, 0.08, PNK); }) },
        wingR: { pivot: [0.24, 0.8, -0.18], geo: buildGeo(function (b) { addBox(b, 0.26, 0.16, -0.12, 0.46, 0.42, 0.07, WHT); addBox(b, 0.28, 0.16, -0.12, 0.14, 0.38, 0.08, PNK); }) },
        tail: { pivot: [0, 0.46, -0.2], geo: buildGeo(function (b) { addBox(b, 0, -0.04, -0.28, 0.26, 0.2, 0.52, WHT); addBox(b, 0, -0.04, -0.28, 0.28, 0.06, 0.5, PNK); }) },
        legL: { pivot: [-0.16, 0.36, 0], geo: buildGeo(function (b) { addBox(b, 0, -0.18, 0, 0.16, 0.36, 0.18, WHT); }) },
        legR: { pivot: [0.16, 0.36, 0], geo: buildGeo(function (b) { addBox(b, 0, -0.18, 0, 0.16, 0.36, 0.18, WHT); }) },
      };
    },

    // Giratina (#487): massive gray/black ghostly dragon, golden rib rings & crown, giant black wings tipped with red claws!
    p487: function () {
      const GRY = 0x64606c;
      const BLK = 0x1e1c24;
      const GLD = 0xf4cc44;
      const RED = 0xd83c44;
      return {
        body: {
          pivot: [0, 0.62, 0],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0, 0, 0.56, 0.48, 0.88, GRY);
            addBox(b, 0, 0.04, 0.22, 0.58, 0.1, 0.12, GLD);
            addBox(b, 0, 0.04, -0.04, 0.58, 0.1, 0.12, GLD);
            addBox(b, 0, 0.04, -0.28, 0.58, 0.1, 0.12, GLD);
            addBox(b, 0, 0.0, 0.445, 0.36, 0.34, 0.05, BLK);
            addBox(b, 0, 0.08, 0.475, 0.38, 0.07, 0.03, RED);
          }),
        },
        head: {
          pivot: [0, 0.94, 0.46],
          geo: buildGeo(function (b) {
            addBox(b, 0, -0.14, -0.06, 0.24, 0.36, 0.24, GRY);
            addBox(b, 0, 0.12, 0.06, 0.3, 0.24, 0.36, GRY);
            // Iconic golden horned mask crown
            addBox(b, 0, 0.2, 0.12, 0.34, 0.14, 0.24, GLD);
            addBox(b, -0.22, 0.26, -0.02, 0.14, 0.12, 0.28, GLD);
            addBox(b, 0.22, 0.26, -0.02, 0.14, 0.12, 0.28, GLD);
            addEyes(b, 0.12, 0.245, 0.095, 0.065, RED);
          }),
        },
        wingL: {
          pivot: [-0.3, 0.82, 0.02],
          geo: buildGeo(function (b) {
            addBox(b, -0.52, 0.22, -0.04, 0.96, 0.12, 0.42, BLK);
            addBox(b, -0.98, 0.28, 0.12, 0.16, 0.14, 0.18, RED);
            addBox(b, -0.68, 0.28, 0.18, 0.14, 0.12, 0.16, RED);
          }),
        },
        wingR: {
          pivot: [0.3, 0.82, 0.02],
          geo: buildGeo(function (b) {
            addBox(b, 0.52, 0.22, -0.04, 0.96, 0.12, 0.42, BLK);
            addBox(b, 0.98, 0.28, 0.12, 0.16, 0.14, 0.18, RED);
            addBox(b, 0.68, 0.28, 0.18, 0.14, 0.12, 0.16, RED);
          }),
        },
        tail: { pivot: [0, 0.56, -0.46], geo: buildGeo(function (b) { addBox(b, 0, -0.02, -0.32, 0.24, 0.2, 0.58, GRY); addBox(b, 0, 0.02, -0.36, 0.26, 0.07, 0.12, RED); }) },
        legFL: { pivot: [-0.22, 0.3, 0.28], geo: buildGeo(function (b) { addBox(b, 0, -0.15, 0, 0.2, 0.3, 0.2, GRY); addBox(b, 0, -0.26, 0.1, 0.18, 0.09, 0.12, GLD); }) },
        legFR: { pivot: [0.22, 0.3, 0.28], geo: buildGeo(function (b) { addBox(b, 0, -0.15, 0, 0.2, 0.3, 0.2, GRY); addBox(b, 0, -0.26, 0.1, 0.18, 0.09, 0.12, GLD); }) },
        legBL: { pivot: [-0.22, 0.3, -0.28], geo: buildGeo(function (b) { addBox(b, 0, -0.15, 0, 0.2, 0.3, 0.2, GRY); addBox(b, 0, -0.26, 0.1, 0.18, 0.09, 0.12, GLD); }) },
        legBR: { pivot: [0.22, 0.3, -0.28], geo: buildGeo(function (b) { addBox(b, 0, -0.15, 0, 0.2, 0.3, 0.2, GRY); addBox(b, 0, -0.26, 0.1, 0.18, 0.09, 0.12, GLD); }) },
      };
    },

    // Darkrai (#491): floating pitch-black shadow deity, jagged red collar, billowing white hair-crest & piercing cyan eye!
    p491: function () {
      const BLK = 0x24242c;
      const WHT = 0xf4f6f8;
      const RED = 0xe83844;
      const CYN = 0x48e0ff;
      return {
        body: {
          pivot: [0, 0.68, 0],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.06, 0, 0.34, 0.48, 0.26, BLK);
            // Jagged crimson collar spikes
            addBox(b, 0, 0.28, 0, 0.42, 0.14, 0.32, RED);
            // Flowing tattered shadow cloak
            addBox(b, 0, -0.26, 0, 0.28, 0.28, 0.2, BLK);
            addBox(b, 0, -0.44, -0.04, 0.16, 0.18, 0.12, BLK);
          }),
        },
        head: {
          pivot: [0, 1.04, 0],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.1, 0, 0.26, 0.24, 0.24, BLK);
            // Iconic billowing white smoke crest sweeping across one side!
            addBox(b, 0.06, 0.26, 0.0, 0.34, 0.18, 0.28, WHT);
            addBox(b, 0.18, 0.38, -0.1, 0.22, 0.18, 0.32, WHT);
            addBox(b, 0.08, 0.12, 0.12, 0.12, 0.18, 0.04, WHT);
          }),
        },
        eye: { parent: "head", pivot: [-0.06, 0.12, 0.128], glow: true, geo: buildGeo(function (b) { addBox(b, 0, 0, 0, 0.08, 0.07, 0.02, CYN); }) },
        wingL: { pivot: [-0.22, 0.84, 0], geo: buildGeo(function (b) { addBox(b, -0.14, -0.06, 0.06, 0.28, 0.12, 0.14, BLK); addBox(b, -0.26, -0.06, 0.02, 0.14, 0.28, 0.08, BLK); }) },
        wingR: { pivot: [0.22, 0.84, 0], geo: buildGeo(function (b) { addBox(b, 0.14, -0.06, 0.06, 0.28, 0.12, 0.14, BLK); addBox(b, 0.26, -0.06, 0.02, 0.14, 0.28, 0.08, BLK); }) },
      };
    },

    // Arceus (#493): majestic white deity quadruped with dark-gray belly & iconic glowing golden wheel encircling waist!
    p493: function () {
      const WHT = 0xf6f6f2;
      const DRK = 0x5c606c;
      const GLD = 0xf4cc44;
      const GRN = 0x58c868;
      return {
        body: {
          pivot: [0, 0.66, 0],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.04, 0, 0.34, 0.32, 0.72, WHT);
            addBox(b, 0, -0.04, 0, 0.36, 0.2, 0.42, DRK);
          }),
        },
        wheel: {
          parent: "body",
          pivot: [0, 0.08, -0.02],
          glow: true,
          geo: buildGeo(function (b) {
            // Iconic golden cross-wheel with green gems!
            addBox(b, 0, 0.42, 0, 0.78, 0.09, 0.09, GLD);
            addBox(b, 0, -0.28, 0, 0.78, 0.09, 0.09, GLD);
            addBox(b, -0.4, 0.07, 0, 0.09, 0.74, 0.09, GLD);
            addBox(b, 0.4, 0.07, 0, 0.09, 0.74, 0.09, GLD);
            addBox(b, -0.4, 0.07, 0.05, 0.12, 0.12, 0.04, GRN);
            addBox(b, 0.4, 0.07, 0.05, 0.12, 0.12, 0.04, GRN);
            addBox(b, 0, 0.42, 0.05, 0.12, 0.12, 0.04, GRN);
          }),
        },
        head: {
          pivot: [0, 1.0, 0.36],
          geo: buildGeo(function (b) {
            addBox(b, 0, -0.18, -0.04, 0.2, 0.48, 0.2, WHT);
            addBox(b, 0, 0.14, 0.08, 0.22, 0.2, 0.32, WHT);
            addBox(b, 0, 0.28, -0.14, 0.1, 0.14, 0.34, WHT);
            addEyes(b, 0.15, 0.245, 0.08, 0.055, GRN);
          }),
        },
        tail: { pivot: [0, 0.72, -0.38], geo: buildGeo(function (b) { addBox(b, 0, 0.08, -0.22, 0.12, 0.18, 0.42, WHT); }) },
        legFL: { pivot: [-0.12, 0.38, 0.26], geo: buildGeo(function (b) { addBox(b, 0, -0.18, 0, 0.1, 0.46, 0.1, WHT); addBox(b, 0, -0.38, 0.02, 0.12, 0.09, 0.13, GLD); }) },
        legFR: { pivot: [0.12, 0.38, 0.26], geo: buildGeo(function (b) { addBox(b, 0, -0.18, 0, 0.1, 0.46, 0.1, WHT); addBox(b, 0, -0.38, 0.02, 0.12, 0.09, 0.13, GLD); }) },
        legBL: { pivot: [-0.12, 0.38, -0.26], geo: buildGeo(function (b) { addBox(b, 0, -0.18, 0, 0.1, 0.46, 0.1, WHT); addBox(b, 0, -0.38, 0.02, 0.12, 0.09, 0.13, GLD); }) },
        legBR: { pivot: [0.12, 0.38, -0.26], geo: buildGeo(function (b) { addBox(b, 0, -0.18, 0, 0.1, 0.46, 0.1, WHT); addBox(b, 0, -0.38, 0.02, 0.12, 0.09, 0.13, GLD); }) },
      };
    },

    // Victini (#494): small cream/orange victory sprite with HUGE bright-orange V-shaped ears & tiny white angel wings!
    p494: function () {
      const CRM = 0xf8e8c0;
      const ORG = 0xf07834;
      const BLU = 0x4898dc;
      return {
        body: { pivot: [0, 0.32, 0], geo: buildGeo(function (b) { addBox(b, 0, 0, 0, 0.24, 0.26, 0.22, CRM); addBox(b, 0, -0.1, 0, 0.2, 0.1, 0.2, ORG); }) },
        head: {
          pivot: [0, 0.48, 0],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.12, 0, 0.32, 0.26, 0.28, CRM);
            addEyes(b, 0.12, 0.145, 0.09, 0.085, BLU);
          }),
        },
        earL: { parent: "head", pivot: [-0.14, 0.24, 0], geo: buildGeo(function (b) { addBox(b, -0.09, 0.2, 0, 0.14, 0.42, 0.09, ORG); }) },
        earR: { parent: "head", pivot: [0.14, 0.24, 0], geo: buildGeo(function (b) { addBox(b, 0.09, 0.2, 0, 0.14, 0.42, 0.09, ORG); }) },
        wingL: { pivot: [-0.12, 0.28, -0.14], geo: buildGeo(function (b) { addBox(b, -0.1, 0.04, -0.04, 0.18, 0.12, 0.04, 0xf8fafc); }) },
        wingR: { pivot: [0.12, 0.28, -0.14], geo: buildGeo(function (b) { addBox(b, 0.1, 0.04, -0.04, 0.18, 0.12, 0.04, 0xf8fafc); }) },
        legL: { pivot: [-0.08, 0.16, 0], geo: buildGeo(function (b) { addBox(b, 0, -0.08, 0.02, 0.09, 0.16, 0.12, ORG); }) },
        legR: { pivot: [0.08, 0.16, 0], geo: buildGeo(function (b) { addBox(b, 0, -0.08, 0.02, 0.09, 0.16, 0.12, ORG); }) },
      };
    },

    // Snivy (#495): sleek green grass snake with cream belly, curled yellow collar & pointy leaf tail!
    p495: function () {
      const GRN = 0x68c458;
      const CRM = 0xf4ec9c;
      const YEL = 0xf4c838;
      return {
        body: {
          pivot: [0, 0.34, 0],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0, 0, 0.24, 0.34, 0.24, GRN);
            addBox(b, 0, 0, 0.125, 0.18, 0.28, 0.02, CRM);
            addBox(b, -0.14, 0.16, 0.04, 0.1, 0.1, 0.12, YEL);
            addBox(b, 0.14, 0.16, 0.04, 0.1, 0.1, 0.12, YEL);
          }),
        },
        head: {
          pivot: [0, 0.56, 0.04],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.12, 0.06, 0.26, 0.22, 0.32, GRN);
            addBox(b, 0, 0.04, 0.08, 0.22, 0.08, 0.28, CRM);
            addEyes(b, 0.13, 0.225, 0.09, 0.065, 0xd84838);
          }),
        },
        tail: { pivot: [0, 0.24, -0.14], geo: buildGeo(function (b) { addBox(b, 0, 0.02, -0.18, 0.12, 0.12, 0.34, GRN); addBox(b, 0, 0.08, -0.38, 0.22, 0.06, 0.24, GRN); }) },
        legL: { pivot: [-0.08, 0.14, 0], geo: buildGeo(function (b) { addBox(b, 0, -0.07, 0.02, 0.08, 0.14, 0.1, GRN); }) },
        legR: { pivot: [0.08, 0.14, 0], geo: buildGeo(function (b) { addBox(b, 0, -0.07, 0.02, 0.08, 0.14, 0.1, GRN); }) },
      };
    },

    // Serperior (#497): regal long green royal serpent, pale-cream underside, ornate flared yellow collar & triple-leaf tail!
    p497: function () {
      const GRN = 0x4ca844;
      const GRN2 = 0x327c30;
      const CRM = 0xf4f0b8;
      const GLD = 0xf4c838;
      return {
        body: {
          pivot: [0, 0.42, 0],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.04, 0.12, 0.26, 0.56, 0.26, GRN);
            addBox(b, 0, 0.04, 0.255, 0.2, 0.5, 0.03, CRM);
            addBox(b, 0, -0.22, -0.22, 0.24, 0.2, 0.56, GRN);
            // Iconic flared royal yellow collar!
            addBox(b, -0.22, 0.28, 0.1, 0.16, 0.22, 0.16, GLD);
            addBox(b, 0.22, 0.28, 0.1, 0.16, 0.22, 0.16, GLD);
          }),
        },
        head: {
          pivot: [0, 0.78, 0.12],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.16, 0.06, 0.24, 0.2, 0.38, GRN);
            addBox(b, 0, 0.08, 0.08, 0.22, 0.07, 0.34, CRM);
            addBox(b, 0, 0.28, -0.06, 0.18, 0.1, 0.24, GLD);
            addEyes(b, 0.16, 0.255, 0.085, 0.06, 0xd83838);
          }),
        },
        tail: {
          pivot: [0, 0.24, -0.52],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0, -0.22, 0.2, 0.16, 0.42, GRN2);
            addBox(b, -0.14, 0.06, -0.46, 0.14, 0.06, 0.22, GRN);
            addBox(b, 0.14, 0.06, -0.46, 0.14, 0.06, 0.22, GRN);
            addBox(b, 0, 0.06, -0.5, 0.14, 0.06, 0.26, GLD);
          }),
        },
      };
    },

    // Tepig (#498): plump orange fire pig with dark-brown ears/snout-band/pants, red nose & glowing orb tail!
    p498: function () {
      const ORG = 0xf07834;
      const BRN = 0x383438;
      const RED = 0xd83c38;
      const FLM = 0xff8420;
      return {
        body: {
          pivot: [0, 0.3, 0],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0, 0.06, 0.36, 0.3, 0.36, ORG);
            addBox(b, 0, 0, -0.14, 0.36, 0.3, 0.18, BRN);
          }),
        },
        head: {
          pivot: [0, 0.44, 0.24],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.1, 0.04, 0.34, 0.28, 0.28, ORG);
            addBox(b, 0, 0.06, 0.185, 0.18, 0.1, 0.06, BRN);
            addBox(b, 0, 0.06, 0.22, 0.1, 0.07, 0.03, RED);
            addEyes(b, 0.15, 0.185, 0.095, 0.065, 0x222228);
          }),
        },
        earL: { parent: "head", pivot: [-0.13, 0.26, 0.02], geo: buildGeo(function (b) { addBox(b, -0.02, 0.1, 0, 0.09, 0.2, 0.06, BRN); }) },
        earR: { parent: "head", pivot: [0.13, 0.26, 0.02], geo: buildGeo(function (b) { addBox(b, 0.02, 0.1, 0, 0.09, 0.2, 0.06, BRN); }) },
        tail: { pivot: [0, 0.34, -0.24], glow: true, geo: buildGeo(function (b) { addBox(b, 0, 0.06, -0.14, 0.06, 0.06, 0.16, BRN); addBox(b, 0, 0.1, -0.24, 0.13, 0.13, 0.13, FLM); }) },
        legFL: { pivot: [-0.12, 0.14, 0.12], geo: buildGeo(function (b) { addBox(b, 0, -0.07, 0, 0.1, 0.14, 0.1, BRN); }) },
        legFR: { pivot: [0.12, 0.14, 0.12], geo: buildGeo(function (b) { addBox(b, 0, -0.07, 0, 0.1, 0.14, 0.1, BRN); }) },
        legBL: { pivot: [-0.12, 0.14, -0.12], geo: buildGeo(function (b) { addBox(b, 0, -0.07, 0, 0.1, 0.14, 0.1, BRN); }) },
        legBR: { pivot: [0.12, 0.14, -0.12], geo: buildGeo(function (b) { addBox(b, 0, -0.07, 0, 0.1, 0.14, 0.1, BRN); }) },
      };
    },

    // Emboar (#500): massive burly orange-and-black fire boar with gold belly swirls & blazing neck/shoulder flame beard!
    p500: function () {
      const ORG = 0xd84c2c;
      const BLK = 0x343038;
      const GLD = 0xffc834;
      const FLM = 0xff6818;
      return {
        body: {
          pivot: [0, 0.62, 0],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.04, 0, 0.72, 0.62, 0.56, BLK);
            addBox(b, 0, 0.04, 0.285, 0.54, 0.44, 0.03, ORG);
            addBox(b, 0, 0.04, 0.305, 0.38, 0.16, 0.02, GLD);
          }),
        },
        flameBeard: {
          parent: "body",
          pivot: [0, 0.34, 0.06],
          glow: true,
          geo: buildGeo(function (b) {
            // Iconic roaring ring of flames around Emboar's neck & shoulders!
            addBox(b, 0, 0.04, 0, 0.84, 0.22, 0.62, FLM);
            addBox(b, -0.34, 0.18, 0.04, 0.18, 0.18, 0.24, GLD);
            addBox(b, 0.34, 0.18, 0.04, 0.18, 0.18, 0.24, GLD);
          }),
        },
        head: {
          pivot: [0, 1.0, 0.12],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.12, 0.06, 0.44, 0.32, 0.4, ORG);
            addBox(b, 0, 0.06, 0.27, 0.24, 0.12, 0.08, BLK);
            addBox(b, -0.18, 0.02, 0.24, 0.08, 0.14, 0.08, 0xf8f8f0);
            addBox(b, 0.18, 0.02, 0.24, 0.08, 0.14, 0.08, 0xf8f8f0);
            addEyes(b, 0.16, 0.265, 0.12, 0.075, GLD);
          }),
        },
        wingL: { pivot: [-0.42, 0.72, 0.04], geo: buildGeo(function (b) { addBox(b, -0.12, -0.14, 0.06, 0.24, 0.42, 0.24, BLK); addBox(b, -0.12, -0.32, 0.08, 0.26, 0.1, 0.26, GLD); }) },
        wingR: { pivot: [0.42, 0.72, 0.04], geo: buildGeo(function (b) { addBox(b, 0.12, -0.14, 0.06, 0.24, 0.42, 0.24, BLK); addBox(b, 0.12, -0.32, 0.08, 0.26, 0.1, 0.26, GLD); }) },
        legL: { pivot: [-0.22, 0.3, 0], geo: buildGeo(function (b) { addBox(b, 0, -0.15, 0, 0.24, 0.3, 0.26, BLK); }) },
        legR: { pivot: [0.22, 0.3, 0], geo: buildGeo(function (b) { addBox(b, 0, -0.15, 0, 0.24, 0.3, 0.26, BLK); }) },
      };
    },

    // --- High-Fidelity Official Models (#102-#185) ---

    // Exeggcute (#102): cluster of 6 pale-pink eggs with cute faces & a cracked yolk-showing egg in front!
    p102: function () {
      const PNK = 0xf4b4c4;
      const CRM = 0xf8e8d8;
      const YEL = 0xf4cc3c;
      const BLK = 0x222228;
      return {
        body: {
          pivot: [0, 0.22, 0],
          geo: buildGeo(function (b) {
            // Center back egg
            addBox(b, 0, 0.06, -0.06, 0.22, 0.26, 0.22, PNK);
            addEyes(b, 0.08, 0.055, 0.055, 0.045, BLK);
            // Left egg
            addBox(b, -0.22, 0.0, 0.04, 0.2, 0.24, 0.2, PNK);
            addBox(b, -0.26, 0.02, 0.145, 0.04, 0.04, 0.02, BLK);
            addBox(b, -0.18, 0.02, 0.145, 0.04, 0.04, 0.02, BLK);
            // Right egg
            addBox(b, 0.22, 0.0, 0.04, 0.2, 0.24, 0.2, PNK);
            addBox(b, 0.18, 0.02, 0.145, 0.04, 0.04, 0.02, BLK);
            addBox(b, 0.26, 0.02, 0.145, 0.04, 0.04, 0.02, BLK);
            // Front-left cracked egg showing bright yellow yolk!
            addBox(b, -0.09, -0.02, 0.2, 0.2, 0.2, 0.2, CRM);
            addBox(b, -0.09, 0.09, 0.2, 0.16, 0.04, 0.16, YEL);
            // Back-left & back-right eggs
            addBox(b, -0.18, 0.02, -0.2, 0.19, 0.23, 0.19, PNK);
            addBox(b, 0.18, 0.02, -0.2, 0.19, 0.23, 0.19, PNK);
            // Front-right cute egg
            addBox(b, 0.12, -0.01, 0.22, 0.18, 0.21, 0.18, PNK);
          }),
        },
      };
    },

    // Marowak (#105): brown bipedal lizard wearing white skull helmet, spiked ridge, cream belly & bone club!
    p105: function () {
      const BRN = 0xb08050;
      const BNE = 0xf4f0e4;
      const BRN2 = 0x845c34;
      const BLK = 0x1e1c22;
      return {
        body: { pivot: [0, 0.36, 0], geo: buildGeo(function (b) { addBox(b, 0, 0, 0, 0.32, 0.32, 0.26, BRN); addBox(b, 0, -0.02, 0.135, 0.24, 0.24, 0.02, BNE); }) },
        head: {
          pivot: [0, 0.56, 0.02],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.12, 0.04, 0.34, 0.28, 0.36, BNE);
            addBox(b, 0, 0.06, 0.24, 0.24, 0.14, 0.14, BNE);
            addBox(b, -0.15, 0.28, -0.08, 0.08, 0.14, 0.09, BNE);
            addBox(b, 0.15, 0.28, -0.08, 0.08, 0.14, 0.09, BNE);
            // Eye holes in skull
            addBox(b, -0.1, 0.15, 0.225, 0.08, 0.07, 0.02, BLK);
            addBox(b, 0.1, 0.15, 0.225, 0.08, 0.07, 0.02, BLK);
          }),
        },
        wingL: { pivot: [-0.2, 0.44, 0], geo: buildGeo(function (b) { addBox(b, -0.06, -0.08, 0.06, 0.09, 0.22, 0.09, BRN); }) },
        wingR: {
          pivot: [0.2, 0.44, 0.04],
          geo: buildGeo(function (b) {
            addBox(b, 0.06, -0.06, 0.06, 0.09, 0.22, 0.09, BRN);
            // Iconic white bone club!
            addBox(b, 0.1, 0.04, 0.2, 0.07, 0.07, 0.42, BNE);
            addBox(b, 0.1, 0.04, 0.42, 0.14, 0.1, 0.08, BNE);
          }),
        },
        tail: { pivot: [0, 0.28, -0.16], geo: buildGeo(function (b) { addBox(b, 0, -0.02, -0.18, 0.14, 0.14, 0.34, BRN2); }) },
        legL: { pivot: [-0.1, 0.18, 0], geo: buildGeo(function (b) { addBox(b, 0, -0.09, 0.02, 0.12, 0.18, 0.14, BRN2); }) },
        legR: { pivot: [0.1, 0.18, 0], geo: buildGeo(function (b) { addBox(b, 0, -0.09, 0.02, 0.12, 0.18, 0.14, BRN2); }) },
      };
    },

    // Rhyhorn (#111): chunky gray rock-plated quadruped rhino with big nose horn & stumpy armored legs!
    p111: function () {
      const GRY = 0x949ca8;
      const DRK = 0x68707c;
      const HORN = 0xd8dce4;
      const BLK = 0x1e1c24;
      return {
        body: {
          pivot: [0, 0.38, 0],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.04, 0, 0.56, 0.44, 0.72, GRY);
            addBox(b, 0, 0.16, -0.04, 0.46, 0.24, 0.3, DRK);
            addBox(b, 0, 0.28, 0.16, 0.18, 0.1, 0.24, HORN);
          }),
        },
        head: {
          pivot: [0, 0.44, 0.38],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.06, 0.1, 0.42, 0.34, 0.36, GRY);
            // Iconic large rhino nose horn!
            addBox(b, 0, 0.18, 0.32, 0.14, 0.24, 0.14, HORN);
            addBox(b, -0.18, 0.26, 0.0, 0.1, 0.12, 0.08, DRK);
            addBox(b, 0.18, 0.26, 0.0, 0.1, 0.12, 0.08, DRK);
            addEyes(b, 0.1, 0.285, 0.13, 0.07, BLK);
          }),
        },
        legFL: { pivot: [-0.2, 0.18, 0.24], geo: buildGeo(function (b) { addBox(b, 0, -0.09, 0, 0.18, 0.2, 0.18, DRK); }) },
        legFR: { pivot: [0.2, 0.18, 0.24], geo: buildGeo(function (b) { addBox(b, 0, -0.09, 0, 0.18, 0.2, 0.18, DRK); }) },
        legBL: { pivot: [-0.2, 0.18, -0.24], geo: buildGeo(function (b) { addBox(b, 0, -0.09, 0, 0.18, 0.2, 0.18, DRK); }) },
        legBR: { pivot: [0.2, 0.18, -0.24], geo: buildGeo(function (b) { addBox(b, 0, -0.09, 0, 0.18, 0.2, 0.18, DRK); }) },
      };
    },

    // Seadra (#117): spiky blue seahorse with tubular snout, sharp dorsal fins, ribbed cream belly & curled tail!
    p117: function () {
      const BLU = 0x509cd4;
      const BLU2 = 0x2c6ca4;
      const CRM = 0xf4e8b8;
      const RED = 0xd84444;
      return {
        body: {
          pivot: [0, 0.42, 0],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.02, 0, 0.26, 0.36, 0.24, BLU);
            addBox(b, 0, 0.02, 0.125, 0.2, 0.3, 0.02, CRM);
          }),
        },
        head: {
          pivot: [0, 0.66, 0.02],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.12, 0, 0.28, 0.26, 0.28, BLU);
            // Tubular snout
            addBox(b, 0, 0.08, 0.26, 0.11, 0.11, 0.28, BLU);
            // Spiky crown quills
            addBox(b, 0, 0.3, -0.06, 0.08, 0.18, 0.18, BLU2);
            addBox(b, -0.18, 0.16, -0.06, 0.12, 0.1, 0.14, BLU2);
            addBox(b, 0.18, 0.16, -0.06, 0.12, 0.1, 0.14, BLU2);
            addEyes(b, 0.15, 0.145, 0.09, 0.065, RED);
          }),
        },
        wingL: { pivot: [-0.16, 0.46, -0.06], geo: buildGeo(function (b) { addBox(b, -0.16, 0.02, -0.06, 0.26, 0.24, 0.05, BLU2); }) },
        wingR: { pivot: [0.16, 0.46, -0.06], geo: buildGeo(function (b) { addBox(b, 0.16, 0.02, -0.06, 0.26, 0.24, 0.05, BLU2); }) },
        tail: { pivot: [0, 0.22, -0.08], geo: buildGeo(function (b) { addBox(b, 0, -0.06, -0.14, 0.14, 0.14, 0.22, BLU); addBox(b, 0, 0.02, -0.26, 0.12, 0.18, 0.12, BLU2); }) },
      };
    },

    // Goldeen (#118): graceful white-and-orange koi fish with forehead horn & flowing fan tail!
    p118: function () {
      const WHT = 0xf4f6f8;
      const ORG = 0xe86434;
      const BLK = 0x222228;
      return {
        body: {
          pivot: [0, 0.34, 0],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0, 0, 0.3, 0.34, 0.48, WHT);
            addBox(b, 0, 0.1, 0.04, 0.31, 0.16, 0.26, ORG);
            addBox(b, 0, 0.26, -0.02, 0.05, 0.18, 0.28, ORG);
            // Iconic pearl forehead horn
            addBox(b, 0, 0.14, 0.28, 0.07, 0.09, 0.14, 0xf8f0dc);
            addEyes(b, 0.06, 0.245, 0.1, 0.075, BLK);
          }),
        },
        wingL: { pivot: [-0.17, 0.3, 0.06], geo: buildGeo(function (b) { addBox(b, -0.18, -0.02, -0.04, 0.3, 0.06, 0.22, WHT); }) },
        wingR: { pivot: [0.17, 0.3, 0.06], geo: buildGeo(function (b) { addBox(b, 0.18, -0.02, -0.04, 0.3, 0.06, 0.22, WHT); }) },
        tail: { pivot: [0, 0.34, -0.26], geo: buildGeo(function (b) { addBox(b, 0, 0.06, -0.24, 0.1, 0.38, 0.4, ORG); addBox(b, 0, 0.06, -0.34, 0.11, 0.22, 0.24, WHT); }) },
      };
    },

    // Omanyte (#138): coiled beige ammonite spiral shell, sky-blue face, big cute eyes & wiggling tentacles!
    p138: function () {
      const SHL = 0xdcc8a4;
      const SHL2 = 0xb8a27c;
      const BLU = 0x58a8e4;
      const BLK = 0x1e1c24;
      return {
        body: {
          pivot: [0, 0.34, 0],
          geo: buildGeo(function (b) {
            // Iconic spiral snail/ammonite shell
            addBox(b, 0, 0.1, -0.08, 0.42, 0.44, 0.44, SHL);
            addBox(b, -0.22, 0.12, -0.1, 0.04, 0.24, 0.24, SHL2);
            addBox(b, 0.22, 0.12, -0.1, 0.04, 0.24, 0.24, SHL2);
            // Sky-blue face peeking out front
            addBox(b, 0, -0.02, 0.16, 0.3, 0.22, 0.16, BLU);
            addEyes(b, 0.02, 0.245, 0.09, 0.095, BLK);
            // Wiggling tentacles underneath
            addBox(b, -0.12, -0.2, 0.18, 0.07, 0.18, 0.08, BLU);
            addBox(b, 0, -0.2, 0.2, 0.07, 0.18, 0.08, BLU);
            addBox(b, 0.12, -0.2, 0.18, 0.07, 0.18, 0.08, BLU);
          }),
        },
      };
    },

    // Kabuto (#140): rounded brown horseshoe-crab shell with dark underside & glowing red eyes!
    p140: function () {
      const BRN = 0xa87444;
      const DRK = 0x2c2420;
      const RED = 0xff3434;
      return {
        body: {
          pivot: [0, 0.26, 0],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.08, 0, 0.5, 0.22, 0.56, BRN);
            addBox(b, 0, 0.22, -0.02, 0.32, 0.09, 0.36, BRN);
            addBox(b, 0, -0.06, 0, 0.42, 0.1, 0.46, DRK);
            addBox(b, -0.16, -0.16, 0.12, 0.06, 0.14, 0.06, DRK);
            addBox(b, 0.16, -0.16, 0.12, 0.06, 0.14, 0.06, DRK);
            addBox(b, -0.16, -0.16, -0.12, 0.06, 0.14, 0.06, DRK);
            addBox(b, 0.16, -0.16, -0.12, 0.06, 0.14, 0.06, DRK);
          }),
        },
        eyes: {
          parent: "body",
          pivot: [0, 0.1, 0.285],
          glow: true,
          geo: buildGeo(function (b) {
            addBox(b, -0.11, 0, 0, 0.08, 0.08, 0.02, RED);
            addBox(b, 0.11, 0, 0, 0.08, 0.08, 0.02, RED);
          }),
        },
      };
    },

    // Dratini (#147): sky-blue baby dragon serpent with cream belly, white wing-ears & round white snout!
    p147: function () {
      const BLU = 0x6c9ce8;
      const WHT = 0xf4f8ff;
      const BLK = 0x222228;
      return {
        body: {
          pivot: [0, 0.26, 0],
          geo: buildGeo(function (b) {
            addBox(b, 0, -0.04, 0.08, 0.22, 0.34, 0.22, BLU);
            addBox(b, 0, -0.04, 0.195, 0.16, 0.28, 0.02, WHT);
            addBox(b, 0, -0.12, -0.18, 0.2, 0.18, 0.42, BLU);
          }),
        },
        head: {
          pivot: [0, 0.46, 0.08],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.12, 0.02, 0.28, 0.26, 0.28, BLU);
            addBox(b, 0, 0.06, 0.2, 0.16, 0.12, 0.12, WHT);
            addBox(b, -0.19, 0.16, 0, 0.14, 0.14, 0.05, WHT);
            addBox(b, 0.19, 0.16, 0, 0.14, 0.14, 0.05, WHT);
            addBox(b, 0, 0.22, 0.165, 0.06, 0.06, 0.02, WHT);
            addEyes(b, 0.14, 0.165, 0.09, 0.07, BLK);
          }),
        },
        tail: { pivot: [0, 0.14, -0.38], geo: buildGeo(function (b) { addBox(b, 0, 0, -0.16, 0.14, 0.14, 0.32, BLU); }) },
      };
    },

    // Meganium (#154): lime-green sauropod with giant pink-and-yellow flower collar around neck & stamen antennae!
    p154: function () {
      const GRN = 0x88cc54;
      const PNK = 0xf47898;
      const YEL = 0xf4d848;
      const BLK = 0x222228;
      return {
        body: { pivot: [0, 0.44, 0], geo: buildGeo(function (b) { addBox(b, 0, 0, 0, 0.48, 0.38, 0.72, GRN); }) },
        head: {
          pivot: [0, 0.68, 0.34],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.08, 0, 0.24, 0.46, 0.24, GRN);
            // Iconic giant pink flower collar!
            addBox(b, 0, 0.04, 0.02, 0.68, 0.12, 0.68, PNK);
            addBox(b, 0, 0.11, 0.02, 0.44, 0.06, 0.44, YEL);
            addBox(b, 0, 0.38, 0.08, 0.28, 0.24, 0.32, GRN);
            addBox(b, -0.09, 0.56, 0.18, 0.04, 0.18, 0.04, YEL);
            addBox(b, 0.09, 0.56, 0.18, 0.04, 0.18, 0.04, YEL);
            addEyes(b, 0.4, 0.245, 0.1, 0.065, BLK);
          }),
        },
        tail: { pivot: [0, 0.42, -0.38], geo: buildGeo(function (b) { addBox(b, 0, 0, -0.2, 0.18, 0.16, 0.36, GRN); }) },
        legFL: { pivot: [-0.16, 0.22, 0.22], geo: buildGeo(function (b) { addBox(b, 0, -0.11, 0, 0.14, 0.24, 0.14, GRN); }) },
        legFR: { pivot: [0.16, 0.22, 0.22], geo: buildGeo(function (b) { addBox(b, 0, -0.11, 0, 0.14, 0.24, 0.14, GRN); }) },
        legBL: { pivot: [-0.16, 0.22, -0.22], geo: buildGeo(function (b) { addBox(b, 0, -0.11, 0, 0.14, 0.24, 0.14, GRN); }) },
        legBR: { pivot: [0.16, 0.22, -0.22], geo: buildGeo(function (b) { addBox(b, 0, -0.11, 0, 0.14, 0.24, 0.14, GRN); }) },
      };
    },

    // Typhlosion (#157): tall navy-and-cream fiery badger with roaring glowing red-yellow back flame collar!
    p157: function () {
      const NAVY = 0x344868;
      const CRM = 0xf8e4a0;
      const FLM = 0xff5420;
      const YEL = 0xffe048;
      return {
        body: {
          pivot: [0, 0.56, 0],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0, 0, 0.48, 0.6, 0.4, NAVY);
            addBox(b, 0, 0.0, 0.205, 0.36, 0.5, 0.03, CRM);
          }),
        },
        flames: {
          parent: "body",
          pivot: [0, 0.32, -0.18],
          glow: true,
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.08, 0, 0.56, 0.26, 0.22, FLM);
            addBox(b, -0.2, 0.22, 0.02, 0.16, 0.16, 0.16, YEL);
            addBox(b, 0.2, 0.22, 0.02, 0.16, 0.16, 0.16, YEL);
            addBox(b, 0, 0.26, 0.02, 0.2, 0.2, 0.16, YEL);
          }),
        },
        head: {
          pivot: [0, 0.9, 0.06],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.1, 0.04, 0.34, 0.26, 0.36, NAVY);
            addBox(b, 0, 0.02, 0.12, 0.3, 0.1, 0.28, CRM);
            addEyes(b, 0.14, 0.225, 0.11, 0.065, 0xd83838);
          }),
        },
        wingL: { pivot: [-0.28, 0.66, 0.04], geo: buildGeo(function (b) { addBox(b, -0.06, -0.12, 0.08, 0.12, 0.28, 0.12, NAVY); }) },
        wingR: { pivot: [0.28, 0.66, 0.04], geo: buildGeo(function (b) { addBox(b, 0.06, -0.12, 0.08, 0.12, 0.28, 0.12, NAVY); }) },
        legL: { pivot: [-0.16, 0.24, 0], geo: buildGeo(function (b) { addBox(b, 0, -0.12, 0.04, 0.16, 0.24, 0.22, NAVY); }) },
        legR: { pivot: [0.16, 0.24, 0], geo: buildGeo(function (b) { addBox(b, 0, -0.12, 0.04, 0.16, 0.24, 0.22, NAVY); }) },
      };
    },

    // Feraligatr (#160): massive blue alligator with wide yellow-lined jaw, cream chest V-scales & red back crests!
    p160: function () {
      const BLU = 0x4490cc;
      const CRM = 0xf4dc84;
      const RED = 0xe84444;
      const WHT = 0xf8f8f0;
      return {
        body: {
          pivot: [0, 0.58, 0],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0, 0, 0.56, 0.58, 0.44, BLU);
            addBox(b, 0, 0.02, 0.225, 0.4, 0.44, 0.03, CRM);
            addBox(b, 0, 0.2, -0.25, 0.12, 0.22, 0.14, RED);
            addBox(b, 0, -0.06, -0.25, 0.12, 0.22, 0.14, RED);
          }),
        },
        head: {
          pivot: [0, 0.92, 0.08],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.14, 0.12, 0.42, 0.24, 0.5, BLU);
            addBox(b, 0, 0.02, 0.16, 0.4, 0.09, 0.44, WHT);
            addBox(b, 0, 0.28, -0.06, 0.12, 0.14, 0.26, RED);
            addEyes(b, 0.18, 0.375, 0.13, 0.075, RED);
          }),
        },
        wingL: { pivot: [-0.34, 0.68, 0.04], geo: buildGeo(function (b) { addBox(b, -0.1, -0.14, 0.08, 0.18, 0.34, 0.18, BLU); }) },
        wingR: { pivot: [0.34, 0.68, 0.04], geo: buildGeo(function (b) { addBox(b, 0.1, -0.14, 0.08, 0.18, 0.34, 0.18, BLU); }) },
        tail: { pivot: [0, 0.38, -0.26], geo: buildGeo(function (b) { addBox(b, 0, -0.02, -0.28, 0.28, 0.22, 0.5, BLU); addBox(b, 0, 0.14, -0.3, 0.1, 0.14, 0.22, RED); }) },
        legL: { pivot: [-0.18, 0.28, 0], geo: buildGeo(function (b) { addBox(b, 0, -0.14, 0.04, 0.2, 0.28, 0.24, BLU); }) },
        legR: { pivot: [0.18, 0.28, 0], geo: buildGeo(function (b) { addBox(b, 0, -0.14, 0.04, 0.2, 0.28, 0.24, BLU); }) },
      };
    },

    // Noctowl (#164): regal brown owl with big yellow eyes, V-shaped black eyebrow horns & cream patterned belly!
    p164: function () {
      const BRN = 0x8c6440;
      const CRM = 0xf4e4c0;
      const BLK = 0x242024;
      const YEL = 0xf4cc3c;
      return {
        body: {
          pivot: [0, 0.52, 0],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0, 0, 0.42, 0.52, 0.38, BRN);
            addBox(b, 0, -0.04, 0.195, 0.32, 0.38, 0.03, CRM);
          }),
        },
        head: {
          pivot: [0, 0.84, 0.02],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.12, 0, 0.34, 0.28, 0.32, BRN);
            addBox(b, 0, 0.08, 0.2, 0.1, 0.1, 0.12, 0x5c4434);
            // Iconic V-shaped dark horn eyebrows!
            addBox(b, -0.14, 0.28, 0.12, 0.14, 0.1, 0.08, BLK);
            addBox(b, 0.14, 0.28, 0.12, 0.14, 0.1, 0.08, BLK);
            addEyes(b, 0.14, 0.165, 0.09, 0.08, YEL);
          }),
        },
        wingL: { pivot: [-0.22, 0.62, 0], geo: buildGeo(function (b) { addBox(b, -0.34, 0.04, -0.04, 0.62, 0.08, 0.3, BRN); }) },
        wingR: { pivot: [0.22, 0.62, 0], geo: buildGeo(function (b) { addBox(b, 0.34, 0.04, -0.04, 0.62, 0.08, 0.3, BRN); }) },
        tail: { pivot: [0, 0.38, -0.2], geo: buildGeo(function (b) { addBox(b, 0, 0, -0.18, 0.24, 0.07, 0.32, BRN); }) },
        legL: { pivot: [-0.1, 0.2, 0.02], geo: buildGeo(function (b) { addBox(b, 0, -0.1, 0.02, 0.09, 0.2, 0.12, 0x5c4434); }) },
        legR: { pivot: [0.1, 0.2, 0.02], geo: buildGeo(function (b) { addBox(b, 0, -0.1, 0.02, 0.09, 0.2, 0.12, 0x5c4434); }) },
      };
    },

    // Crobat (#169): sleek purple 4-winged X-bat with fierce yellow eyes & grinning fangs!
    p169: function () {
      const PRP = 0x7854a8;
      const DRK = 0x4c3474;
      const YEL = 0xf4d438;
      const WHT = 0xf8f8f4;
      return {
        body: {
          pivot: [0, 0.72, 0],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0, 0, 0.36, 0.36, 0.34, PRP);
            addBox(b, -0.12, 0.24, 0, 0.09, 0.16, 0.07, PRP);
            addBox(b, 0.12, 0.24, 0, 0.09, 0.16, 0.07, PRP);
            addBox(b, 0, -0.06, 0.175, 0.22, 0.06, 0.02, WHT);
            addEyes(b, 0.08, 0.175, 0.1, 0.07, YEL);
          }),
        },
        wingL: { pivot: [-0.19, 0.78, 0], geo: buildGeo(function (b) { addBox(b, -0.34, 0.14, -0.02, 0.62, 0.22, 0.06, DRK); addBox(b, -0.26, -0.18, -0.02, 0.46, 0.16, 0.05, DRK); }) },
        wingR: { pivot: [0.19, 0.78, 0], geo: buildGeo(function (b) { addBox(b, 0.34, 0.14, -0.02, 0.62, 0.22, 0.06, DRK); addBox(b, 0.26, -0.18, -0.02, 0.46, 0.16, 0.05, DRK); }) },
      };
    },

    // Lanturn (#171): deep-blue anglerfish with yellow belly & iconic glowing twin yellow lantern bulbs!
    p171: function () {
      const BLU = 0x3c68b8;
      const YEL = 0xf8e858;
      const DRK = 0x243c70;
      return {
        body: {
          pivot: [0, 0.34, 0],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0, 0, 0.44, 0.32, 0.56, BLU);
            addBox(b, 0, -0.12, 0.02, 0.38, 0.1, 0.46, YEL);
            addBox(b, 0, 0.12, 0.285, 0.36, 0.12, 0.02, DRK);
            addBox(b, 0, 0.22, -0.06, 0.08, 0.14, 0.22, DRK);
            addEyes(b, 0.06, 0.285, 0.13, 0.075, YEL);
          }),
        },
        lantern: {
          parent: "body",
          pivot: [0, 0.24, 0.24],
          glow: true,
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.14, -0.12, 0.05, 0.24, 0.05, BLU);
            addBox(b, 0, 0.26, 0.06, 0.05, 0.05, 0.34, BLU);
            addBox(b, -0.1, 0.22, 0.2, 0.12, 0.12, 0.12, YEL);
            addBox(b, 0.1, 0.22, 0.2, 0.12, 0.12, 0.12, YEL);
          }),
        },
        wingL: { pivot: [-0.24, 0.3, 0.04], geo: buildGeo(function (b) { addBox(b, -0.14, 0, -0.04, 0.24, 0.06, 0.18, DRK); }) },
        wingR: { pivot: [0.24, 0.3, 0.04], geo: buildGeo(function (b) { addBox(b, 0.14, 0, -0.04, 0.24, 0.06, 0.18, DRK); }) },
        tail: { pivot: [0, 0.34, -0.3], geo: buildGeo(function (b) { addBox(b, 0, 0.02, -0.18, 0.14, 0.2, 0.32, BLU); addBox(b, 0, 0.02, -0.32, 0.28, 0.08, 0.14, YEL); }) },
      };
    },

    // Pichu (#172): tiny pale-yellow baby Pikachu with huge black-edged diamond ears, pink cheeks & black neck tuft!
    p172: function () {
      const YEL = 0xf8dc48;
      const BLK = 0x24242c;
      const PNK = 0xf08898;
      return {
        body: { pivot: [0, 0.24, 0], geo: buildGeo(function (b) { addBox(b, 0, 0, 0, 0.26, 0.24, 0.24, YEL); addBox(b, 0, 0.12, 0.08, 0.28, 0.09, 0.14, BLK); }) },
        head: {
          pivot: [0, 0.4, 0],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.12, 0, 0.32, 0.26, 0.28, YEL);
            addBox(b, -0.12, 0.08, 0.145, 0.09, 0.07, 0.02, PNK);
            addBox(b, 0.12, 0.08, 0.145, 0.09, 0.07, 0.02, PNK);
            addEyes(b, 0.14, 0.145, 0.09, 0.07, BLK);
          }),
        },
        earL: { parent: "head", pivot: [-0.14, 0.24, 0], geo: buildGeo(function (b) { addBox(b, -0.06, 0.16, 0, 0.16, 0.3, 0.06, BLK); addBox(b, -0.06, 0.15, 0.01, 0.09, 0.18, 0.065, YEL); }) },
        earR: { parent: "head", pivot: [0.14, 0.24, 0], geo: buildGeo(function (b) { addBox(b, 0.06, 0.16, 0, 0.16, 0.3, 0.06, BLK); addBox(b, 0.06, 0.15, 0.01, 0.09, 0.18, 0.065, YEL); }) },
        tail: { pivot: [0, 0.2, -0.13], geo: buildGeo(function (b) { addBox(b, 0, 0.08, -0.08, 0.08, 0.18, 0.06, BLK); }) },
        legL: { pivot: [-0.08, 0.12, 0], geo: buildGeo(function (b) { addBox(b, 0, -0.06, 0.02, 0.08, 0.12, 0.12, YEL); }) },
        legR: { pivot: [0.08, 0.12, 0], geo: buildGeo(function (b) { addBox(b, 0, -0.06, 0.02, 0.08, 0.12, 0.12, YEL); }) },
      };
    },

    // Togetic (#176): white fairy with red/blue egg triangles on torso, 3 head spikes & cute angel wings!
    p176: function () {
      const WHT = 0xf6f6f2;
      const RED = 0xe84444;
      const BLU = 0x4c94dc;
      const BLK = 0x222228;
      return {
        body: {
          pivot: [0, 0.44, 0],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0, 0, 0.3, 0.36, 0.26, WHT);
            addBox(b, -0.07, 0.04, 0.135, 0.09, 0.09, 0.02, RED);
            addBox(b, 0.07, -0.04, 0.135, 0.09, 0.09, 0.02, BLU);
          }),
        },
        head: {
          pivot: [0, 0.66, 0],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.12, 0, 0.26, 0.24, 0.26, WHT);
            addBox(b, 0, 0.3, 0, 0.08, 0.16, 0.08, WHT);
            addBox(b, -0.1, 0.28, -0.02, 0.07, 0.14, 0.07, RED);
            addBox(b, 0.1, 0.28, -0.02, 0.07, 0.14, 0.07, BLU);
            addEyes(b, 0.12, 0.135, 0.08, 0.065, BLK);
          }),
        },
        wingL: { pivot: [-0.17, 0.5, -0.08], geo: buildGeo(function (b) { addBox(b, -0.22, 0.08, -0.04, 0.38, 0.24, 0.05, WHT); }) },
        wingR: { pivot: [0.17, 0.5, -0.08], geo: buildGeo(function (b) { addBox(b, 0.22, 0.08, -0.04, 0.38, 0.24, 0.05, WHT); }) },
        legL: { pivot: [-0.08, 0.22, 0], geo: buildGeo(function (b) { addBox(b, 0, -0.1, 0.02, 0.09, 0.2, 0.13, WHT); }) },
        legR: { pivot: [0.08, 0.22, 0], geo: buildGeo(function (b) { addBox(b, 0, -0.1, 0.02, 0.09, 0.2, 0.13, WHT); }) },
      };
    },

    // Mareep (#179): fluffy cream wool sheep with blue face/ears/legs, striped ears & glowing yellow orb tail!
    p179: function () {
      const WOOL = 0xf6f4d0;
      const BLU = 0x4c78c4;
      const YEL = 0xffcc38;
      const BLK = 0x222228;
      return {
        body: { pivot: [0, 0.34, 0], geo: buildGeo(function (b) { addBox(b, 0, 0.02, -0.02, 0.48, 0.4, 0.56, WOOL); }) },
        head: {
          pivot: [0, 0.44, 0.28],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.04, 0.08, 0.28, 0.24, 0.26, BLU);
            addBox(b, 0, 0.2, 0.06, 0.3, 0.14, 0.26, WOOL);
            addBox(b, -0.2, 0.08, 0.04, 0.16, 0.08, 0.08, YEL);
            addBox(b, 0.2, 0.08, 0.04, 0.16, 0.08, 0.08, YEL);
            addEyes(b, 0.08, 0.215, 0.09, 0.06, BLK);
          }),
        },
        tail: { pivot: [0, 0.36, -0.32], glow: true, geo: buildGeo(function (b) { addBox(b, 0, 0.06, -0.12, 0.08, 0.08, 0.2, BLU); addBox(b, 0, 0.1, -0.26, 0.16, 0.16, 0.16, YEL); }) },
        legFL: { pivot: [-0.14, 0.14, 0.16], geo: buildGeo(function (b) { addBox(b, 0, -0.07, 0, 0.11, 0.16, 0.11, BLU); }) },
        legFR: { pivot: [0.14, 0.14, 0.16], geo: buildGeo(function (b) { addBox(b, 0, -0.07, 0, 0.11, 0.16, 0.11, BLU); }) },
        legBL: { pivot: [-0.14, 0.14, -0.18], geo: buildGeo(function (b) { addBox(b, 0, -0.07, 0, 0.11, 0.16, 0.11, BLU); }) },
        legBR: { pivot: [0.14, 0.14, -0.18], geo: buildGeo(function (b) { addBox(b, 0, -0.07, 0, 0.11, 0.16, 0.11, BLU); }) },
      };
    },

    // Ampharos (#181): tall yellow giraffe-sheep with black neck/tail rings, white belly & glowing red gems!
    p181: function () {
      const YEL = 0xf8d43c;
      const WHT = 0xf6f6f0;
      const BLK = 0x24242c;
      const RED = 0xff3434;
      return {
        body: { pivot: [0, 0.52, 0], geo: buildGeo(function (b) { addBox(b, 0, 0, 0, 0.36, 0.48, 0.34, YEL); addBox(b, 0, -0.02, 0.175, 0.28, 0.38, 0.02, WHT); }) },
        head: {
          pivot: [0, 0.84, 0.04],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.06, 0, 0.18, 0.26, 0.18, YEL);
            addBox(b, 0, 0.1, 0, 0.19, 0.07, 0.19, BLK);
            addBox(b, 0, 0.28, 0.04, 0.28, 0.24, 0.3, YEL);
            addBox(b, -0.14, 0.38, -0.06, 0.08, 0.18, 0.12, BLK);
            addBox(b, 0.14, 0.38, -0.06, 0.08, 0.18, 0.12, BLK);
            addEyes(b, 0.28, 0.195, 0.09, 0.065, BLK);
          }),
        },
        gem: { parent: "head", pivot: [0, 0.38, 0.195], glow: true, geo: buildGeo(function (b) { addBox(b, 0, 0, 0, 0.09, 0.09, 0.05, RED); }) },
        tail: { pivot: [0, 0.38, -0.18], glow: true, geo: buildGeo(function (b) { addBox(b, 0, 0, -0.22, 0.1, 0.1, 0.4, YEL); addBox(b, 0, 0, -0.26, 0.11, 0.11, 0.08, BLK); addBox(b, 0, 0.02, -0.46, 0.16, 0.16, 0.16, RED); }) },
        wingL: { pivot: [-0.22, 0.66, 0], geo: buildGeo(function (b) { addBox(b, -0.06, -0.1, 0.04, 0.1, 0.26, 0.1, YEL); }) },
        wingR: { pivot: [0.22, 0.66, 0], geo: buildGeo(function (b) { addBox(b, 0.06, -0.1, 0.04, 0.1, 0.26, 0.1, YEL); }) },
        legL: { pivot: [-0.12, 0.24, 0], geo: buildGeo(function (b) { addBox(b, 0, -0.12, 0.02, 0.12, 0.24, 0.16, YEL); }) },
        legR: { pivot: [0.12, 0.24, 0], geo: buildGeo(function (b) { addBox(b, 0, -0.12, 0.02, 0.12, 0.24, 0.16, YEL); }) },
      };
    },

    // Bellossom (#182): cute green hula sprite with twin red head flowers, yellow collar & layered leaf skirt!
    p182: function () {
      const GRN = 0x58b848;
      const YEL = 0xf4d438;
      const RED = 0xe84444;
      const BLK = 0x222228;
      return {
        body: {
          pivot: [0, 0.28, 0],
          geo: buildGeo(function (b) {
            // Layered green & yellow hula leaf skirt!
            addBox(b, 0, -0.06, 0, 0.42, 0.22, 0.42, GRN);
            addBox(b, 0, 0.04, 0, 0.34, 0.12, 0.34, YEL);
            addBox(b, 0, 0.14, 0, 0.26, 0.14, 0.24, GRN);
          }),
        },
        head: {
          pivot: [0, 0.48, 0],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.12, 0, 0.28, 0.26, 0.26, GRN);
            // Twin bright-red hibiscus flowers on head!
            addBox(b, -0.16, 0.22, 0, 0.14, 0.14, 0.12, RED);
            addBox(b, 0.16, 0.22, 0, 0.14, 0.14, 0.12, RED);
            addEyes(b, 0.12, 0.135, 0.08, 0.06, BLK);
          }),
        },
      };
    },

    // Azumarill (#184): plump blue water bunny with tall pink-lined ears, white bubble belly & orb tail!
    p184: function () {
      const BLU = 0x4898dc;
      const WHT = 0xf6f8fc;
      const PNK = 0xf08898;
      const BLK = 0x222228;
      return {
        body: {
          pivot: [0, 0.36, 0],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0, 0, 0.44, 0.42, 0.42, BLU);
            addBox(b, 0, -0.04, 0.215, 0.32, 0.28, 0.03, WHT);
            addEyes(b, 0.11, 0.215, 0.11, 0.07, BLK);
          }),
        },
        earL: { parent: "body", pivot: [-0.14, 0.22, 0], geo: buildGeo(function (b) { addBox(b, 0, 0.22, 0, 0.1, 0.42, 0.08, BLU); addBox(b, 0, 0.22, 0.045, 0.06, 0.3, 0.02, PNK); }) },
        earR: { parent: "body", pivot: [0.14, 0.22, 0], geo: buildGeo(function (b) { addBox(b, 0, 0.22, 0, 0.1, 0.42, 0.08, BLU); addBox(b, 0, 0.22, 0.045, 0.06, 0.3, 0.02, PNK); }) },
        tail: { pivot: [0, 0.3, -0.22], geo: buildGeo(function (b) { addBox(b, 0, 0.04, -0.14, 0.05, 0.05, 0.24, BLK); addBox(b, 0, 0.08, -0.3, 0.2, 0.2, 0.2, BLU); }) },
        legL: { pivot: [-0.12, 0.14, 0], geo: buildGeo(function (b) { addBox(b, 0, -0.07, 0.04, 0.12, 0.14, 0.18, BLU); }) },
        legR: { pivot: [0.12, 0.14, 0], geo: buildGeo(function (b) { addBox(b, 0, -0.07, 0.04, 0.12, 0.14, 0.18, BLU); }) },
      };
    },

    // Sudowoodo (#185): brown fake-tree rock creature with Y-shaped branch head, yellow spots & leafy ball hands!
    p185: function () {
      const BRN = 0xa47c48;
      const GRN = 0x58a844;
      const YEL = 0xf4d448;
      const BLK = 0x222228;
      return {
        body: {
          pivot: [0, 0.56, 0],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.02, 0, 0.28, 0.62, 0.26, BRN);
            addBox(b, -0.08, 0.08, 0.135, 0.08, 0.08, 0.02, YEL);
            addBox(b, 0.08, -0.08, 0.135, 0.08, 0.08, 0.02, YEL);
            // Y-shaped branch head crest
            addBox(b, 0, 0.42, 0, 0.12, 0.2, 0.12, BRN);
            addBox(b, -0.1, 0.54, 0, 0.09, 0.18, 0.09, BRN);
            addBox(b, 0.1, 0.54, 0, 0.09, 0.18, 0.09, BRN);
            addEyes(b, 0.2, 0.135, 0.08, 0.06, BLK);
          }),
        },
        wingL: { pivot: [-0.16, 0.68, 0], geo: buildGeo(function (b) { addBox(b, -0.14, 0.04, 0, 0.24, 0.09, 0.09, BRN); addBox(b, -0.28, 0.04, 0, 0.18, 0.18, 0.18, GRN); }) },
        wingR: { pivot: [0.16, 0.68, 0], geo: buildGeo(function (b) { addBox(b, 0.14, 0.04, 0, 0.24, 0.09, 0.09, BRN); addBox(b, 0.28, 0.04, 0, 0.18, 0.18, 0.18, GRN); }) },
        legL: { pivot: [-0.1, 0.22, 0], geo: buildGeo(function (b) { addBox(b, 0, -0.11, 0.02, 0.1, 0.22, 0.12, BRN); }) },
        legR: { pivot: [0.1, 0.22, 0], geo: buildGeo(function (b) { addBox(b, 0, -0.11, 0.02, 0.1, 0.22, 0.12, BRN); }) },
      };
    },

    // --- High-Fidelity Official Models (#186-#245) ---

    // Politoed (#186): cheerful green frog with yellow chest swirl, pink cheeks & curled blue-green head antenna!
    p186: function () {
      const GRN = 0x58c058;
      const YEL = 0xf4e878;
      const PNK = 0xf088a4;
      const BLU = 0x3898c8;
      const BLK = 0x222228;
      return {
        body: {
          pivot: [0, 0.42, 0],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0, 0, 0.42, 0.42, 0.36, GRN);
            addBox(b, 0, -0.02, 0.185, 0.32, 0.3, 0.03, YEL);
            addBox(b, 0, -0.02, 0.205, 0.14, 0.14, 0.02, GRN);
          }),
        },
        head: {
          pivot: [0, 0.68, 0.02],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.12, 0, 0.36, 0.26, 0.32, GRN);
            addBox(b, 0, 0.06, 0.165, 0.3, 0.1, 0.02, YEL);
            addBox(b, -0.14, 0.1, 0.165, 0.07, 0.06, 0.02, PNK);
            addBox(b, 0.14, 0.1, 0.165, 0.07, 0.06, 0.02, PNK);
            // Iconic curled blue antenna
            addBox(b, 0, 0.32, 0, 0.07, 0.18, 0.07, BLU);
            addBox(b, 0.06, 0.38, 0.04, 0.09, 0.07, 0.09, BLU);
            addEyes(b, 0.16, 0.165, 0.11, 0.07, BLK);
          }),
        },
        wingL: { pivot: [-0.24, 0.5, 0], geo: buildGeo(function (b) { addBox(b, -0.08, -0.08, 0.06, 0.12, 0.24, 0.12, GRN); }) },
        wingR: { pivot: [0.24, 0.5, 0], geo: buildGeo(function (b) { addBox(b, 0.08, -0.08, 0.06, 0.12, 0.24, 0.12, GRN); }) },
        legL: { pivot: [-0.14, 0.2, 0], geo: buildGeo(function (b) { addBox(b, 0, -0.1, 0.04, 0.14, 0.2, 0.22, GRN); }) },
        legR: { pivot: [0.14, 0.2, 0], geo: buildGeo(function (b) { addBox(b, 0, -0.1, 0.04, 0.14, 0.2, 0.22, GRN); }) },
      };
    },

    // Jumpluff (#189): blue floating dandelion sprite with 3 huge fluffy white cotton-ball puffs!
    p189: function () {
      const BLU = 0x5888d4;
      const WHT = 0xf6f8fc;
      const YEL = 0xf4d444;
      const RED = 0xe84444;
      return {
        body: {
          pivot: [0, 0.62, 0],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0, 0, 0.28, 0.28, 0.28, BLU);
            addBox(b, 0, -0.05, 0.145, 0.12, 0.05, 0.02, YEL);
            addEyes(b, 0.05, 0.145, 0.085, 0.06, RED);
            // Giant fluffy head cotton puff
            addBox(b, 0, 0.3, 0, 0.38, 0.32, 0.38, WHT);
            // Floating stubby feet
            addBox(b, -0.08, -0.2, 0, 0.08, 0.14, 0.08, BLU);
            addBox(b, 0.08, -0.2, 0, 0.08, 0.14, 0.08, BLU);
          }),
        },
        wingL: { pivot: [-0.22, 0.66, 0], geo: buildGeo(function (b) { addBox(b, -0.16, 0.02, 0, 0.32, 0.3, 0.32, WHT); }) },
        wingR: { pivot: [0.22, 0.66, 0], geo: buildGeo(function (b) { addBox(b, 0.16, 0.02, 0, 0.32, 0.3, 0.32, WHT); }) },
      };
    },

    // Aipom (#190): purple monkey with big cream-lined ears, wide grin & iconic giant 3-fingered tail hand!
    p190: function () {
      const PRP = 0x9c68c4;
      const CRM = 0xf4e4a8;
      const BLK = 0x222228;
      return {
        body: { pivot: [0, 0.34, 0], geo: buildGeo(function (b) { addBox(b, 0, 0, 0, 0.28, 0.3, 0.26, PRP); addBox(b, 0, -0.02, 0.135, 0.2, 0.22, 0.02, CRM); }) },
        head: {
          pivot: [0, 0.56, 0.02],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.12, 0, 0.32, 0.28, 0.28, PRP);
            addBox(b, 0, 0.08, 0.145, 0.26, 0.16, 0.02, CRM);
            addBox(b, -0.22, 0.14, 0, 0.14, 0.16, 0.06, PRP);
            addBox(b, -0.22, 0.14, 0.035, 0.08, 0.1, 0.02, CRM);
            addBox(b, 0.22, 0.14, 0, 0.14, 0.16, 0.06, PRP);
            addBox(b, 0.22, 0.14, 0.035, 0.08, 0.1, 0.02, CRM);
            addEyes(b, 0.12, 0.16, 0.085, 0.07, BLK);
          }),
        },
        tail: {
          pivot: [0, 0.3, -0.16],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.18, -0.12, 0.08, 0.38, 0.08, PRP);
            // Giant iconic 3-fingered cream tail-hand!
            addBox(b, 0, 0.44, -0.12, 0.26, 0.22, 0.12, CRM);
            addBox(b, -0.09, 0.58, -0.12, 0.06, 0.12, 0.08, CRM);
            addBox(b, 0, 0.6, -0.12, 0.06, 0.14, 0.08, CRM);
            addBox(b, 0.09, 0.58, -0.12, 0.06, 0.12, 0.08, CRM);
          }),
        },
        legL: { pivot: [-0.09, 0.18, 0], geo: buildGeo(function (b) { addBox(b, 0, -0.09, 0.02, 0.1, 0.18, 0.14, PRP); }) },
        legR: { pivot: [0.09, 0.18, 0], geo: buildGeo(function (b) { addBox(b, 0, -0.09, 0.02, 0.1, 0.18, 0.14, PRP); }) },
      };
    },

    // Quagsire (#195): derpy smiling sky-blue salamander with dark-purple dorsal fin & wide friendly grin!
    p195: function () {
      const BLU = 0x5ca8dc;
      const PRP = 0x4c4884;
      const BLK = 0x1e1c24;
      return {
        body: {
          pivot: [0, 0.44, 0],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0, 0, 0.46, 0.54, 0.38, BLU);
            addBox(b, 0, 0.08, -0.22, 0.14, 0.44, 0.12, PRP);
          }),
        },
        head: {
          pivot: [0, 0.78, 0.02],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.12, 0, 0.42, 0.26, 0.34, BLU);
            addBox(b, 0, 0.06, 0.175, 0.28, 0.04, 0.02, BLK);
            addEyes(b, 0.16, 0.175, 0.12, 0.055, BLK);
          }),
        },
        wingL: { pivot: [-0.26, 0.56, 0], geo: buildGeo(function (b) { addBox(b, -0.08, -0.08, 0.06, 0.14, 0.24, 0.14, BLU); }) },
        wingR: { pivot: [0.26, 0.56, 0], geo: buildGeo(function (b) { addBox(b, 0.08, -0.08, 0.06, 0.14, 0.24, 0.14, BLU); }) },
        tail: { pivot: [0, 0.28, -0.22], geo: buildGeo(function (b) { addBox(b, 0, -0.04, -0.22, 0.22, 0.22, 0.42, BLU); addBox(b, 0, 0.1, -0.22, 0.09, 0.12, 0.38, PRP); }) },
        legL: { pivot: [-0.14, 0.18, 0], geo: buildGeo(function (b) { addBox(b, 0, -0.09, 0.04, 0.14, 0.18, 0.2, BLU); }) },
        legR: { pivot: [0.14, 0.18, 0], geo: buildGeo(function (b) { addBox(b, 0, -0.09, 0.04, 0.14, 0.18, 0.2, BLU); }) },
      };
    },

    // Murkrow (#198): dark navy-black crow with iconic witch-hat feather crest, yellow beak & broom tail!
    p198: function () {
      const BLK = 0x282c3c;
      const YEL = 0xf4cc38;
      const RED = 0xd83844;
      return {
        body: { pivot: [0, 0.38, 0], geo: buildGeo(function (b) { addBox(b, 0, 0, 0, 0.3, 0.32, 0.32, BLK); }) },
        head: {
          pivot: [0, 0.58, 0.04],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.1, 0, 0.28, 0.24, 0.28, BLK);
            // Iconic wide witch-hat feather crest!
            addBox(b, 0, 0.26, -0.02, 0.44, 0.09, 0.42, BLK);
            addBox(b, 0, 0.36, -0.06, 0.2, 0.16, 0.24, BLK);
            addBox(b, 0, 0.08, 0.2, 0.1, 0.08, 0.14, YEL);
            addEyes(b, 0.13, 0.145, 0.09, 0.065, RED);
          }),
        },
        wingL: { pivot: [-0.18, 0.44, 0], geo: buildGeo(function (b) { addBox(b, -0.22, 0.02, -0.04, 0.42, 0.07, 0.24, BLK); }) },
        wingR: { pivot: [0.18, 0.44, 0], geo: buildGeo(function (b) { addBox(b, 0.22, 0.02, -0.04, 0.42, 0.07, 0.24, BLK); }) },
        tail: { pivot: [0, 0.32, -0.18], geo: buildGeo(function (b) { addBox(b, 0, 0, -0.2, 0.22, 0.08, 0.34, BLK); }) },
        legL: { pivot: [-0.08, 0.18, 0], geo: buildGeo(function (b) { addBox(b, 0, -0.09, 0.02, 0.07, 0.18, 0.11, YEL); }) },
        legR: { pivot: [0.08, 0.18, 0], geo: buildGeo(function (b) { addBox(b, 0, -0.09, 0.02, 0.07, 0.18, 0.11, YEL); }) },
      };
    },

    // Slowking (#199): pink bipedal hippo with red/white striped royal ruff collar & gray Shellder crown with red gem!
    p199: function () {
      const PNK = 0xf498b4;
      const CRM = 0xf8ecd4;
      const GRY = 0x8c94a4;
      const RED = 0xe84444;
      const WHT = 0xf4f4f0;
      const BLK = 0x222228;
      return {
        body: {
          pivot: [0, 0.46, 0],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0, 0, 0.46, 0.48, 0.4, PNK);
            addBox(b, 0, -0.02, 0.205, 0.34, 0.36, 0.03, CRM);
            // Iconic red & white royal ruff collar
            addBox(b, 0, 0.24, 0, 0.56, 0.12, 0.48, WHT);
            addBox(b, 0, 0.25, 0, 0.58, 0.05, 0.5, RED);
          }),
        },
        head: {
          pivot: [0, 0.78, 0.04],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.1, 0, 0.34, 0.26, 0.32, PNK);
            addBox(b, 0, 0.06, 0.19, 0.28, 0.14, 0.12, CRM);
            // Iconic gray Shellder crown with bright red gem!
            addBox(b, 0, 0.34, 0, 0.34, 0.24, 0.32, GRY);
            addBox(b, 0, 0.34, 0.17, 0.12, 0.12, 0.05, RED);
            addEyes(b, 0.14, 0.165, 0.1, 0.07, BLK);
          }),
        },
        wingL: { pivot: [-0.26, 0.56, 0], geo: buildGeo(function (b) { addBox(b, -0.08, -0.1, 0.06, 0.12, 0.26, 0.12, PNK); }) },
        wingR: { pivot: [0.26, 0.56, 0], geo: buildGeo(function (b) { addBox(b, 0.08, -0.1, 0.06, 0.12, 0.26, 0.12, PNK); }) },
        tail: { pivot: [0, 0.28, -0.22], geo: buildGeo(function (b) { addBox(b, 0, 0, -0.22, 0.14, 0.14, 0.38, PNK); }) },
        legL: { pivot: [-0.14, 0.2, 0], geo: buildGeo(function (b) { addBox(b, 0, -0.1, 0.02, 0.14, 0.2, 0.18, PNK); }) },
        legR: { pivot: [0.14, 0.2, 0], geo: buildGeo(function (b) { addBox(b, 0, -0.1, 0.02, 0.14, 0.2, 0.18, PNK); }) },
      };
    },

    // Misdreavus (#200): floating dark-teal ghost with flowing magenta hair wisps & glowing red-pearl necklace!
    p200: function () {
      const TEAL = 0x3c587c;
      const MAG = 0xe84868;
      const RED = 0xff3448;
      return {
        body: {
          pivot: [0, 0.62, 0],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.12, 0, 0.34, 0.32, 0.32, TEAL);
            addBox(b, 0, -0.12, 0, 0.38, 0.22, 0.32, TEAL);
            addBox(b, -0.22, 0.22, -0.02, 0.16, 0.28, 0.14, MAG);
            addBox(b, 0.22, 0.22, -0.02, 0.16, 0.28, 0.14, MAG);
            addBox(b, 0, 0.32, -0.04, 0.24, 0.14, 0.18, MAG);
            addEyes(b, 0.14, 0.165, 0.09, 0.075, RED);
          }),
        },
        pearls: {
          parent: "body",
          pivot: [0, -0.02, 0.17],
          glow: true,
          geo: buildGeo(function (b) {
            addBox(b, -0.12, 0.02, 0, 0.08, 0.08, 0.05, RED);
            addBox(b, 0, 0, 0.02, 0.09, 0.09, 0.05, RED);
            addBox(b, 0.12, 0.02, 0, 0.08, 0.08, 0.05, RED);
          }),
        },
      };
    },

    // Unown (#201): iconic flat black hieroglyphic 'A' symbol with single big white staring eye in center!
    p201: function () {
      const BLK = 0x24242c;
      const WHT = 0xf4f4f0;
      return {
        body: {
          pivot: [0, 0.68, 0],
          geo: buildGeo(function (b) {
            // Flat 'A' glyph silhouette
            addBox(b, 0, 0.0, 0, 0.32, 0.32, 0.09, BLK);
            addBox(b, 0, 0.24, 0, 0.08, 0.2, 0.08, BLK);
            addBox(b, -0.18, -0.16, 0, 0.08, 0.24, 0.08, BLK);
            addBox(b, 0.18, -0.16, 0, 0.08, 0.24, 0.08, BLK);
            addBox(b, -0.1, 0.16, 0, 0.08, 0.18, 0.08, BLK);
            addBox(b, 0.1, 0.16, 0, 0.08, 0.18, 0.08, BLK);
            // Single staring white eye
            addBox(b, 0, 0, 0.05, 0.18, 0.18, 0.02, WHT);
            addBox(b, 0, 0, 0.065, 0.07, 0.07, 0.015, BLK);
          }),
        },
      };
    },

    // Steelix (#208): giant segmented silver iron serpent with jutting steel jaw, red eyes & iron body spikes!
    p208: function () {
      const SLV = 0x9ca4b0;
      const DRK = 0x646c78;
      const RED = 0xd83838;
      return {
        body: {
          pivot: [0, 0.48, 0],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.16, 0.14, 0.44, 0.62, 0.44, SLV);
            addBox(b, 0, -0.18, -0.22, 0.42, 0.4, 0.44, DRK);
            addBox(b, -0.3, 0.2, 0.14, 0.18, 0.12, 0.12, DRK);
            addBox(b, 0.3, 0.2, 0.14, 0.18, 0.12, 0.12, DRK);
          }),
        },
        head: {
          pivot: [0, 0.96, 0.2],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.18, 0.12, 0.48, 0.36, 0.56, SLV);
            // Massive jutting iron lower jaw
            addBox(b, 0, -0.02, 0.18, 0.52, 0.16, 0.62, DRK);
            addBox(b, -0.16, 0.06, 0.38, 0.08, 0.09, 0.08, 0xf8f8f4);
            addBox(b, 0.16, 0.06, 0.38, 0.08, 0.09, 0.08, 0xf8f8f4);
            addEyes(b, 0.24, 0.405, 0.14, 0.08, RED);
          }),
        },
        tail: { pivot: [0, 0.3, -0.46], geo: buildGeo(function (b) { addBox(b, 0, 0, -0.22, 0.34, 0.32, 0.44, SLV); addBox(b, 0, 0, -0.58, 0.22, 0.2, 0.34, DRK); }) },
      };
    },

    // Shuckle (#213): rounded red Swiss-cheese shell with white-rimmed holes & yellow noodle head/legs peeking out!
    p213: function () {
      const RED = 0xd83834;
      const YEL = 0xf4d848;
      const WHT = 0xf4f4f0;
      const BLK = 0x222228;
      return {
        body: {
          pivot: [0, 0.32, 0],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.06, -0.04, 0.48, 0.42, 0.46, RED);
            addBox(b, -0.245, 0.12, -0.06, 0.03, 0.14, 0.14, WHT);
            addBox(b, 0.245, 0.12, -0.06, 0.03, 0.14, 0.14, WHT);
            addBox(b, 0, 0.275, -0.04, 0.16, 0.03, 0.16, WHT);
          }),
        },
        head: {
          pivot: [0, 0.36, 0.2],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.08, 0.08, 0.16, 0.2, 0.18, YEL);
            addEyes(b, 0.1, 0.175, 0.055, 0.045, BLK);
          }),
        },
        legFL: { pivot: [-0.16, 0.14, 0.14], geo: buildGeo(function (b) { addBox(b, 0, -0.07, 0.04, 0.09, 0.14, 0.14, YEL); }) },
        legFR: { pivot: [0.16, 0.14, 0.14], geo: buildGeo(function (b) { addBox(b, 0, -0.07, 0.04, 0.09, 0.14, 0.14, YEL); }) },
        legBL: { pivot: [-0.16, 0.14, -0.18], geo: buildGeo(function (b) { addBox(b, 0, -0.07, 0, 0.09, 0.14, 0.12, YEL); }) },
        legBR: { pivot: [0.16, 0.14, -0.18], geo: buildGeo(function (b) { addBox(b, 0, -0.07, 0, 0.09, 0.14, 0.12, YEL); }) },
      };
    },

    // Heracross (#214): deep-blue stag beetle with huge iconic Y-shaped forehead horn & yellow eyes!
    p214: function () {
      const BLU = 0x4468a8;
      const BLU2 = 0x344c84;
      const YEL = 0xf4cc44;
      return {
        body: { pivot: [0, 0.48, 0], geo: buildGeo(function (b) { addBox(b, 0, 0, 0, 0.42, 0.44, 0.36, BLU); }) },
        head: {
          pivot: [0, 0.74, 0.04],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.1, 0, 0.34, 0.24, 0.28, BLU);
            // Iconic giant Y-shaped beetle horn!
            addBox(b, 0, 0.34, 0.04, 0.1, 0.28, 0.1, BLU2);
            addBox(b, 0, 0.5, 0.04, 0.38, 0.09, 0.1, BLU2);
            addEyes(b, 0.1, 0.145, 0.1, 0.07, YEL);
          }),
        },
        wingL: { pivot: [-0.24, 0.58, 0], geo: buildGeo(function (b) { addBox(b, -0.08, -0.12, 0.04, 0.12, 0.3, 0.12, BLU2); }) },
        wingR: { pivot: [0.24, 0.58, 0], geo: buildGeo(function (b) { addBox(b, 0.08, -0.12, 0.04, 0.12, 0.3, 0.12, BLU2); }) },
        legL: { pivot: [-0.14, 0.24, 0], geo: buildGeo(function (b) { addBox(b, 0, -0.12, 0.02, 0.14, 0.24, 0.18, BLU2); }) },
        legR: { pivot: [0.14, 0.24, 0], geo: buildGeo(function (b) { addBox(b, 0, -0.12, 0.02, 0.14, 0.24, 0.18, BLU2); }) },
      };
    },

    // Sneasel (#215): dark-teal sharp-clawed weasel with single bright-red feather ear & gold forehead jewel!
    p215: function () {
      const TEAL = 0x3c5068;
      const RED = 0xe84858;
      const GLD = 0xf4d444;
      const WHT = 0xf8f8f4;
      return {
        body: { pivot: [0, 0.36, 0], geo: buildGeo(function (b) { addBox(b, 0, 0, 0, 0.24, 0.3, 0.22, TEAL); }) },
        head: {
          pivot: [0, 0.56, 0.02],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.12, 0, 0.26, 0.24, 0.24, TEAL);
            addBox(b, 0, 0.2, 0.125, 0.06, 0.06, 0.02, GLD);
            // Iconic single red feather ear on left side!
            addBox(b, -0.14, 0.32, -0.02, 0.08, 0.26, 0.06, RED);
            addBox(b, 0.12, 0.26, 0, 0.07, 0.12, 0.06, TEAL);
            addEyes(b, 0.12, 0.125, 0.08, 0.06, RED);
          }),
        },
        wingL: { pivot: [-0.15, 0.44, 0], geo: buildGeo(function (b) { addBox(b, -0.05, -0.1, 0.06, 0.08, 0.22, 0.08, TEAL); addBox(b, -0.05, -0.2, 0.12, 0.09, 0.05, 0.14, WHT); }) },
        wingR: { pivot: [0.15, 0.44, 0], geo: buildGeo(function (b) { addBox(b, 0.05, -0.1, 0.06, 0.08, 0.22, 0.08, TEAL); addBox(b, 0.05, -0.2, 0.12, 0.09, 0.05, 0.14, WHT); }) },
        tail: { pivot: [0, 0.3, -0.12], geo: buildGeo(function (b) { addBox(b, 0, 0.08, -0.16, 0.08, 0.18, 0.24, RED); }) },
        legL: { pivot: [-0.08, 0.18, 0], geo: buildGeo(function (b) { addBox(b, 0, -0.09, 0.02, 0.08, 0.18, 0.12, TEAL); }) },
        legR: { pivot: [0.08, 0.18, 0], geo: buildGeo(function (b) { addBox(b, 0, -0.09, 0.02, 0.08, 0.18, 0.12, TEAL); }) },
      };
    },

    // Teddiursa (#216): cute orange-brown teddy bear with cream snout & bright cream crescent moon on forehead!
    p216: function () {
      const BRN = 0xd49454;
      const CRM = 0xf4e4b8;
      const BLK = 0x222228;
      return {
        body: { pivot: [0, 0.28, 0], geo: buildGeo(function (b) { addBox(b, 0, 0, 0, 0.3, 0.28, 0.26, BRN); }) },
        head: {
          pivot: [0, 0.46, 0.02],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.12, 0, 0.34, 0.28, 0.3, BRN);
            addBox(b, -0.15, 0.28, 0, 0.1, 0.1, 0.07, BRN);
            addBox(b, 0.15, 0.28, 0, 0.1, 0.1, 0.07, BRN);
            addBox(b, 0, 0.06, 0.155, 0.18, 0.12, 0.05, CRM);
            // Iconic crescent moon forehead mark!
            addBox(b, 0, 0.19, 0.155, 0.12, 0.08, 0.02, CRM);
            addEyes(b, 0.12, 0.155, 0.09, 0.06, BLK);
          }),
        },
        legL: { pivot: [-0.09, 0.14, 0], geo: buildGeo(function (b) { addBox(b, 0, -0.07, 0.02, 0.1, 0.14, 0.12, BRN); }) },
        legR: { pivot: [0.09, 0.14, 0], geo: buildGeo(function (b) { addBox(b, 0, -0.07, 0.02, 0.1, 0.14, 0.12, BRN); }) },
      };
    },

    // Ursaring (#217): massive brown grizzly bear with round ears & iconic bright yellow ring on chest!
    p217: function () {
      const BRN = 0x9c6c44;
      const DRK = 0x5c3c24;
      const YEL = 0xf4cc38;
      const BLK = 0x222228;
      return {
        body: {
          pivot: [0, 0.58, 0],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0, 0, 0.62, 0.66, 0.48, BRN);
            // Iconic yellow chest ring!
            addBox(b, 0, 0.12, 0.245, 0.28, 0.28, 0.02, YEL);
            addBox(b, 0, 0.12, 0.26, 0.14, 0.14, 0.015, BRN);
          }),
        },
        head: {
          pivot: [0, 0.98, 0.04],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.12, 0, 0.42, 0.32, 0.36, BRN);
            addBox(b, -0.19, 0.3, 0, 0.12, 0.12, 0.08, BRN);
            addBox(b, 0.19, 0.3, 0, 0.12, 0.12, 0.08, BRN);
            addBox(b, 0, 0.05, 0.19, 0.22, 0.14, 0.08, 0xd8c4a0);
            addEyes(b, 0.16, 0.185, 0.11, 0.07, BLK);
          }),
        },
        wingL: { pivot: [-0.36, 0.72, 0], geo: buildGeo(function (b) { addBox(b, -0.1, -0.18, 0.04, 0.2, 0.42, 0.2, BRN); }) },
        wingR: { pivot: [0.36, 0.72, 0], geo: buildGeo(function (b) { addBox(b, 0.1, -0.18, 0.04, 0.2, 0.42, 0.2, BRN); }) },
        legL: { pivot: [-0.18, 0.26, 0], geo: buildGeo(function (b) { addBox(b, 0, -0.13, 0.02, 0.2, 0.26, 0.22, DRK); }) },
        legR: { pivot: [0.18, 0.26, 0], geo: buildGeo(function (b) { addBox(b, 0, -0.13, 0.02, 0.2, 0.26, 0.22, DRK); }) },
      };
    },

    // Delibird (#225): red-and-white Santa penguin carrying its big white sack tail over its back!
    p225: function () {
      const RED = 0xd83838;
      const WHT = 0xf6f6f2;
      const YEL = 0xf4c838;
      const BLK = 0x222228;
      return {
        body: { pivot: [0, 0.38, 0], geo: buildGeo(function (b) { addBox(b, 0, 0, 0, 0.34, 0.42, 0.32, RED); addBox(b, 0, -0.02, 0.165, 0.24, 0.3, 0.02, WHT); }) },
        head: {
          pivot: [0, 0.64, 0.02],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.1, 0, 0.28, 0.24, 0.26, RED);
            addBox(b, 0, 0.12, 0.135, 0.22, 0.16, 0.02, WHT);
            addBox(b, 0, 0.08, 0.18, 0.1, 0.07, 0.1, YEL);
            addEyes(b, 0.14, 0.15, 0.08, 0.055, BLK);
          }),
        },
        // Iconic white gift sack tail
        tail: { pivot: [0, 0.36, -0.18], geo: buildGeo(function (b) { addBox(b, 0, 0.06, -0.18, 0.32, 0.36, 0.26, WHT); }) },
        legL: { pivot: [-0.1, 0.14, 0], geo: buildGeo(function (b) { addBox(b, 0, -0.07, 0.04, 0.12, 0.1, 0.18, YEL); }) },
        legR: { pivot: [0.1, 0.14, 0], geo: buildGeo(function (b) { addBox(b, 0, -0.07, 0.04, 0.12, 0.1, 0.18, YEL); }) },
      };
    },

    // Skarmory (#227): sleek silver steel condor with crested helmet head & bright-red blade-feathered wings!
    p227: function () {
      const SLV = 0xb4bcc4;
      const DRK = 0x6c7480;
      const RED = 0xd83838;
      const YEL = 0xf4cc38;
      return {
        body: { pivot: [0, 0.56, 0], geo: buildGeo(function (b) { addBox(b, 0, 0, 0, 0.34, 0.44, 0.4, SLV); }) },
        head: {
          pivot: [0, 0.86, 0.12],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.1, 0.04, 0.24, 0.22, 0.32, SLV);
            addBox(b, 0, 0.06, 0.26, 0.09, 0.09, 0.22, DRK);
            addBox(b, 0, 0.28, -0.08, 0.08, 0.2, 0.24, SLV);
            addEyes(b, 0.12, 0.205, 0.09, 0.06, YEL);
          }),
        },
        wingL: { pivot: [-0.19, 0.64, 0], geo: buildGeo(function (b) { addBox(b, -0.44, 0.08, -0.04, 0.82, 0.07, 0.32, SLV); addBox(b, -0.44, 0.06, -0.16, 0.78, 0.06, 0.14, RED); }) },
        wingR: { pivot: [0.19, 0.64, 0], geo: buildGeo(function (b) { addBox(b, 0.44, 0.08, -0.04, 0.82, 0.07, 0.32, SLV); addBox(b, 0.44, 0.06, -0.16, 0.78, 0.06, 0.14, RED); }) },
        tail: { pivot: [0, 0.46, -0.22], geo: buildGeo(function (b) { addBox(b, 0, 0.04, -0.22, 0.18, 0.07, 0.42, SLV); }) },
        legL: { pivot: [-0.1, 0.24, 0], geo: buildGeo(function (b) { addBox(b, 0, -0.12, 0.02, 0.09, 0.24, 0.12, DRK); }) },
        legR: { pivot: [0.1, 0.24, 0], geo: buildGeo(function (b) { addBox(b, 0, -0.12, 0.02, 0.09, 0.24, 0.12, DRK); }) },
      };
    },

    // Donphan (#232): gray armored elephant with wide black tire-tread stripe down trunk & back + white tusks!
    p232: function () {
      const GRY = 0x7c8490;
      const BLK = 0x2c2c34;
      const WHT = 0xf4f4f0;
      return {
        body: {
          pivot: [0, 0.36, 0],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.02, 0, 0.56, 0.42, 0.58, GRY);
            // Iconic tire tread strip wrapping over top & down trunk!
            addBox(b, 0, 0.24, 0, 0.22, 0.06, 0.62, BLK);
            addBox(b, 0, 0.06, 0.34, 0.18, 0.36, 0.16, BLK);
            // White elephant tusks
            addBox(b, -0.18, -0.02, 0.36, 0.08, 0.08, 0.24, WHT);
            addBox(b, 0.18, -0.02, 0.36, 0.08, 0.08, 0.24, WHT);
            addEyes(b, 0.1, 0.295, 0.16, 0.065, BLK);
          }),
        },
        earL: { parent: "body", pivot: [-0.3, 0.14, 0.12], geo: buildGeo(function (b) { addBox(b, -0.08, -0.06, -0.04, 0.09, 0.26, 0.24, GRY); }) },
        earR: { parent: "body", pivot: [0.3, 0.14, 0.12], geo: buildGeo(function (b) { addBox(b, 0.08, -0.06, -0.04, 0.09, 0.26, 0.24, GRY); }) },
        legFL: { pivot: [-0.18, 0.16, 0.18], geo: buildGeo(function (b) { addBox(b, 0, -0.08, 0, 0.18, 0.18, 0.18, GRY); }) },
        legFR: { pivot: [0.18, 0.16, 0.18], geo: buildGeo(function (b) { addBox(b, 0, -0.08, 0, 0.18, 0.18, 0.18, GRY); }) },
        legBL: { pivot: [-0.18, 0.16, -0.18], geo: buildGeo(function (b) { addBox(b, 0, -0.08, 0, 0.18, 0.18, 0.18, GRY); }) },
        legBR: { pivot: [0.18, 0.16, -0.18], geo: buildGeo(function (b) { addBox(b, 0, -0.08, 0, 0.18, 0.18, 0.18, GRY); }) },
      };
    },

    // Miltank (#241): pink-and-cream dairy cow with black-tipped ears, horns & cute snout!
    p241: function () {
      const PNK = 0xf4a4b8;
      const CRM = 0xf4e4b4;
      const BLK = 0x2c2c34;
      return {
        body: { pivot: [0, 0.44, 0], geo: buildGeo(function (b) { addBox(b, 0, 0, 0, 0.48, 0.48, 0.4, PNK); addBox(b, 0, -0.04, 0.205, 0.36, 0.34, 0.03, CRM); addBox(b, 0, -0.02, -0.205, 0.34, 0.34, 0.03, BLK); }) },
        head: {
          pivot: [0, 0.72, 0.04],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.12, 0, 0.34, 0.26, 0.3, PNK);
            addBox(b, 0, 0.06, 0.16, 0.24, 0.12, 0.07, CRM);
            addBox(b, -0.18, 0.22, 0, 0.1, 0.1, 0.08, BLK);
            addBox(b, 0.18, 0.22, 0, 0.1, 0.1, 0.08, BLK);
            addEyes(b, 0.14, 0.155, 0.09, 0.06, BLK);
          }),
        },
        legL: { pivot: [-0.14, 0.2, 0], geo: buildGeo(function (b) { addBox(b, 0, -0.1, 0.02, 0.14, 0.2, 0.16, PNK); addBox(b, 0, -0.18, 0.04, 0.14, 0.06, 0.16, BLK); }) },
        legR: { pivot: [0.14, 0.2, 0], geo: buildGeo(function (b) { addBox(b, 0, -0.1, 0.02, 0.14, 0.2, 0.16, PNK); addBox(b, 0, -0.18, 0.04, 0.14, 0.06, 0.16, BLK); }) },
      };
    },

    // Raikou (#243): yellow-and-black thunder tiger with purple thundercloud cape, blue face mask, sabre fangs & lightning tail!
    p243: function () {
      const YEL = 0xf8d438;
      const BLK = 0x24242c;
      const PRP = 0x7858b4;
      const BLU = 0x58b8e8;
      const WHT = 0xf8f8f4;
      return {
        body: {
          pivot: [0, 0.5, 0],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0, 0, 0.42, 0.36, 0.72, YEL);
            addBox(b, 0, 0.04, 0.12, 0.44, 0.12, 0.08, BLK);
            addBox(b, 0, 0.04, -0.12, 0.44, 0.12, 0.08, BLK);
            // Iconic purple thundercloud back mane!
            addBox(b, 0, 0.26, -0.02, 0.54, 0.2, 0.68, PRP);
          }),
        },
        head: {
          pivot: [0, 0.66, 0.38],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.1, 0.08, 0.36, 0.3, 0.36, WHT);
            // Dark forehead crest & blue sabre mask
            addBox(b, 0, 0.26, 0.12, 0.38, 0.12, 0.24, BLK);
            addBox(b, -0.11, -0.08, 0.22, 0.07, 0.16, 0.07, WHT);
            addBox(b, 0.11, -0.08, 0.22, 0.07, 0.16, 0.07, WHT);
            addEyes(b, 0.14, 0.265, 0.1, 0.07, 0xd83838);
          }),
        },
        tail: { pivot: [0, 0.54, -0.38], glow: true, geo: buildGeo(function (b) { addBox(b, 0, 0.12, -0.22, 0.07, 0.07, 0.44, BLU); addBox(b, 0, 0.22, -0.44, 0.16, 0.16, 0.16, BLU); }) },
        legFL: { pivot: [-0.15, 0.26, 0.24], geo: buildGeo(function (b) { addBox(b, 0, -0.13, 0, 0.14, 0.28, 0.14, YEL); }) },
        legFR: { pivot: [0.15, 0.26, 0.24], geo: buildGeo(function (b) { addBox(b, 0, -0.13, 0, 0.14, 0.28, 0.14, YEL); }) },
        legBL: { pivot: [-0.15, 0.26, -0.24], geo: buildGeo(function (b) { addBox(b, 0, -0.13, 0, 0.14, 0.28, 0.14, YEL); }) },
        legBR: { pivot: [0.15, 0.26, -0.24], geo: buildGeo(function (b) { addBox(b, 0, -0.13, 0, 0.14, 0.28, 0.14, YEL); }) },
      };
    },

    // Entei (#244): massive brown/red volcano lion with billowing white smoke back-mane, golden crest & red face plates!
    p244: function () {
      const BRN = 0xb47448;
      const RED = 0xd84434;
      const WHT = 0xf4f4f0;
      const GLD = 0xf4cc44;
      const BLK = 0x2a2424;
      return {
        body: {
          pivot: [0, 0.52, 0],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0, 0, 0.48, 0.4, 0.78, BRN);
            // Billowing white smoke cloud back mane!
            addBox(b, 0, 0.26, 0.04, 0.58, 0.26, 0.66, WHT);
            addBox(b, 0, 0.12, 0.3, 0.54, 0.38, 0.28, BRN);
          }),
        },
        head: {
          pivot: [0, 0.68, 0.42],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.1, 0.08, 0.38, 0.32, 0.34, BRN);
            // Iconic golden star forehead crest & red cheek plates!
            addBox(b, 0, 0.3, 0.24, 0.32, 0.16, 0.07, GLD);
            addBox(b, -0.22, 0.06, 0.16, 0.12, 0.16, 0.12, RED);
            addBox(b, 0.22, 0.06, 0.16, 0.12, 0.16, 0.12, RED);
            addEyes(b, 0.14, 0.255, 0.1, 0.065, BLK);
          }),
        },
        legFL: { pivot: [-0.17, 0.26, 0.26], geo: buildGeo(function (b) { addBox(b, 0, -0.13, 0, 0.16, 0.28, 0.16, BRN); addBox(b, 0, -0.2, 0, 0.17, 0.08, 0.17, BLK); }) },
        legFR: { pivot: [0.17, 0.26, 0.26], geo: buildGeo(function (b) { addBox(b, 0, -0.13, 0, 0.16, 0.28, 0.16, BRN); addBox(b, 0, -0.2, 0, 0.17, 0.08, 0.17, BLK); }) },
        legBL: { pivot: [-0.17, 0.26, -0.26], geo: buildGeo(function (b) { addBox(b, 0, -0.13, 0, 0.16, 0.28, 0.16, BRN); addBox(b, 0, -0.2, 0, 0.17, 0.08, 0.17, BLK); }) },
        legBR: { pivot: [0.17, 0.26, -0.26], geo: buildGeo(function (b) { addBox(b, 0, -0.13, 0, 0.16, 0.28, 0.16, BRN); addBox(b, 0, -0.2, 0, 0.17, 0.08, 0.17, BLK); }) },
      };
    },

    // Suicune (#245): graceful cyan-blue aurora wolf with tall crystal head crest, flowing purple mane & white ribbon tails!
    p245: function () {
      const BLU = 0x58b8e8;
      const PRP = 0x8c58c4;
      const WHT = 0xf4f6f8;
      const RED = 0xd83848;
      return {
        body: {
          pivot: [0, 0.5, 0],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0, 0, 0.36, 0.32, 0.72, BLU);
            addBox(b, 0, -0.1, 0.04, 0.32, 0.14, 0.62, WHT);
            // Iconic flowing purple aurora mane!
            addBox(b, 0, 0.22, -0.02, 0.34, 0.18, 0.72, PRP);
          }),
        },
        head: {
          pivot: [0, 0.72, 0.38],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.1, 0.08, 0.26, 0.24, 0.34, BLU);
            // Iconic tall cyan crystal forehead crest!
            addBox(b, 0, 0.32, 0.18, 0.28, 0.24, 0.09, 0x88e4ff);
            addEyes(b, 0.12, 0.255, 0.09, 0.06, RED);
          }),
        },
        tail: {
          pivot: [0, 0.52, -0.38],
          geo: buildGeo(function (b) {
            addBox(b, -0.18, 0.08, -0.26, 0.09, 0.08, 0.54, WHT);
            addBox(b, 0.18, 0.08, -0.26, 0.09, 0.08, 0.54, WHT);
          }),
        },
        legFL: { pivot: [-0.12, 0.26, 0.24], geo: buildGeo(function (b) { addBox(b, 0, -0.13, 0, 0.1, 0.28, 0.1, BLU); }) },
        legFR: { pivot: [0.12, 0.26, 0.24], geo: buildGeo(function (b) { addBox(b, 0, -0.13, 0, 0.1, 0.28, 0.1, BLU); }) },
        legBL: { pivot: [-0.12, 0.26, -0.24], geo: buildGeo(function (b) { addBox(b, 0, -0.13, 0, 0.1, 0.28, 0.1, BLU); }) },
        legBR: { pivot: [0.12, 0.26, -0.24], geo: buildGeo(function (b) { addBox(b, 0, -0.13, 0, 0.1, 0.28, 0.1, BLU); }) },
      };
    },

    // Tentacruel (#73): giant turquoise-blue jellyfish dome, huge glowing crimson gems, fierce face & dangling tentacles!
    p73: function () {
      const BLU = 0x4c9cd8;
      const DRK = 0x2c6498;
      const TNT = 0x889cc0;
      const RED = 0xe83044;
      const YEL = 0xf8e048;
      return {
        body: {
          pivot: [0, 0.68, 0],
          geo: buildGeo(function (b) {
            // Iconic wide jellyfish dome cap
            addBox(b, 0, 0.26, 0, 0.58, 0.36, 0.52, BLU);
            addBox(b, 0, 0.46, 0, 0.4, 0.12, 0.38, BLU);
            // Dark-blue brim & fierce lower jaw/beak
            addBox(b, 0, 0.08, 0, 0.54, 0.08, 0.48, DRK);
            addBox(b, 0, -0.02, 0, 0.44, 0.16, 0.4, BLU);
            addBox(b, 0, -0.1, 0.14, 0.16, 0.1, 0.18, DRK);
            addEyes(b, 0.01, 0.205, 0.13, 0.065, YEL);
            // 6 long dangling jellyfish tentacles!
            addBox(b, -0.22, -0.34, 0.12, 0.07, 0.52, 0.07, TNT);
            addBox(b, -0.08, -0.38, 0.14, 0.07, 0.6, 0.07, TNT);
            addBox(b, 0.08, -0.38, 0.14, 0.07, 0.6, 0.07, TNT);
            addBox(b, 0.22, -0.34, 0.12, 0.07, 0.52, 0.07, TNT);
            addBox(b, -0.16, -0.36, -0.12, 0.07, 0.56, 0.07, TNT);
            addBox(b, 0.16, -0.36, -0.12, 0.07, 0.56, 0.07, TNT);
            // Red pincer accents on front outer tentacles
            addBox(b, -0.22, -0.58, 0.12, 0.08, 0.1, 0.08, RED);
            addBox(b, 0.22, -0.58, 0.12, 0.08, 0.1, 0.08, RED);
          }),
        },
        gems: {
          parent: "body",
          pivot: [0, 0.28, 0],
          glow: true,
          geo: buildGeo(function (b) {
            // Iconic giant crimson side crystal domes + front red gem!
            addBox(b, -0.31, 0, 0.02, 0.12, 0.2, 0.24, RED);
            addBox(b, 0.31, 0, 0.02, 0.12, 0.2, 0.24, RED);
            addBox(b, 0, -0.02, 0.27, 0.12, 0.14, 0.06, RED);
          }),
        },
        wingL: { pivot: [-0.28, 0.56, 0], geo: buildGeo(function (b) { addBox(b, -0.08, -0.24, -0.04, 0.08, 0.48, 0.08, TNT); }) },
        wingR: { pivot: [0.28, 0.56, 0], geo: buildGeo(function (b) { addBox(b, 0.08, -0.24, -0.04, 0.08, 0.48, 0.08, TNT); }) },
      };
    },

    // Slakoth (#287): iconic flat lounging tan sloth with brown stripes, sleepy eye mask, pink nose & clawed arms!
    p287: function () {
      const TAN = 0xc4a484;
      const CRM = 0xe8d4b8;
      const BRN = 0x7c5c3c;
      const PNK = 0xf08898;
      const BLK = 0x222228;
      return {
        body: {
          pivot: [0, 0.14, 0],
          geo: buildGeo(function (b) {
            // Flat lounging sloth body hugging the ground
            addBox(b, 0, 0, -0.02, 0.42, 0.2, 0.56, TAN);
            addBox(b, 0, 0.105, -0.08, 0.32, 0.04, 0.12, BRN);
            addBox(b, 0, 0.105, 0.1, 0.32, 0.04, 0.12, BRN);
            addBox(b, 0, -0.06, 0.0, 0.34, 0.09, 0.48, CRM);
          }),
        },
        head: {
          pivot: [0, 0.18, 0.28],
          geo: buildGeo(function (b) {
            addBox(b, 0, 0.04, 0.08, 0.34, 0.22, 0.26, TAN);
            addBox(b, 0, 0.02, 0.215, 0.28, 0.16, 0.02, CRM);
            // Iconic dark brown sleepy eye patches & bright pink nose!
            addBox(b, -0.09, 0.06, 0.225, 0.1, 0.08, 0.02, BRN);
            addBox(b, 0.09, 0.06, 0.225, 0.1, 0.08, 0.02, BRN);
            addBox(b, -0.08, 0.06, 0.238, 0.05, 0.025, 0.015, BLK);
            addBox(b, 0.08, 0.06, 0.238, 0.05, 0.025, 0.015, BLK);
            addBox(b, 0, 0.0, 0.232, 0.09, 0.06, 0.03, PNK);
            // Cute spiky hair tuft on top
            addBox(b, 0, 0.18, 0.04, 0.12, 0.09, 0.14, BRN);
          }),
        },
        wingL: { pivot: [-0.24, 0.1, 0.18], geo: buildGeo(function (b) { addBox(b, -0.06, -0.02, 0.18, 0.12, 0.1, 0.36, TAN); addBox(b, -0.06, -0.03, 0.38, 0.13, 0.06, 0.08, CRM); }) },
        wingR: { pivot: [0.24, 0.1, 0.18], geo: buildGeo(function (b) { addBox(b, 0.06, -0.02, 0.18, 0.12, 0.1, 0.36, TAN); addBox(b, 0.06, -0.03, 0.38, 0.13, 0.06, 0.08, CRM); }) },
        legL: { pivot: [-0.22, 0.09, -0.22], geo: buildGeo(function (b) { addBox(b, -0.04, -0.01, -0.1, 0.12, 0.1, 0.24, TAN); }) },
        legR: { pivot: [0.22, 0.09, -0.22], geo: buildGeo(function (b) { addBox(b, 0.04, -0.01, -0.1, 0.12, 0.1, 0.24, TAN); }) },
      };
    },
  };

  function buildBallMon(topHex, botHex, inverted) {
    const BLK = 0x222228;
    const WHT = 0xffffff;
    return {
      body: {
        pivot: [0, 0.3, 0],
        geo: buildGeo(function (b) {
          addBox(b, 0, 0.12, 0, 0.52, 0.26, 0.52, topHex);
          addBox(b, 0, -0.13, 0, 0.52, 0.26, 0.52, botHex);
          addBox(b, 0, 0, 0, 0.53, 0.03, 0.53, BLK);
          addEyes(b, 0.1, 0.268, 0.14, 0.1, BLK);
          if (inverted) {
            // Electrode's iconic wide smirk!
            addBox(b, 0, -0.06, 0.268, 0.34, 0.09, 0.02, WHT);
            addBox(b, 0, -0.06, 0.278, 0.34, 0.02, 0.015, BLK);
          }
        }),
      },
    };
  }

  function buildEeveelution(c1, c2, c3, style) {
    const c1d = shadeHex(c1, 0.84);
    const eyeHex = style === "rings" ? 0xe83344 : 0x222228;
    return {
      body: {
        pivot: [0, 0.36, 0],
        geo: buildGeo(function (b) {
          addBox(b, 0, 0, -0.02, 0.38, 0.32, 0.58, c1);
          if (style === "fluffy" || style === "spiky" || style === "fin") {
            addBox(b, 0, 0.08, 0.22, 0.5, 0.34, 0.22, c2);
          }
          if (style === "fin") addBox(b, 0, 0.2, -0.04, 0.06, 0.14, 0.44, c3);
          if (style === "rings") {
            addBox(b, -0.195, 0.04, -0.12, 0.02, 0.1, 0.1, c3);
            addBox(b, 0.195, 0.04, -0.12, 0.02, 0.1, 0.1, c3);
          }
        }),
      },
      head: {
        pivot: [0, 0.52, 0.28],
        geo: buildGeo(function (b) {
          addBox(b, 0, 0.16, 0.08, 0.38, 0.34, 0.36, c1);
          addEyes(b, 0.18, 0.265, 0.11, 0.085, eyeHex);
          addBox(b, 0, 0.12, 0.27, 0.05, 0.03, 0.02, 0x222228);
          if (style === "gem" || style === "rings") addBox(b, 0, 0.26, 0.265, 0.08, 0.08, 0.025, c3);
        }),
      },
      earL: {
        parent: "head",
        pivot: [-0.14, 0.32, 0.06],
        geo: buildGeo(function (b) {
          addBox(b, -0.05, 0.18, 0, 0.11, 0.36, 0.08, style === "fin" ? c2 : c1);
          if (style === "rings") addBox(b, -0.05, 0.24, 0.04, 0.115, 0.07, 0.085, c3);
        }),
      },
      earR: {
        parent: "head",
        pivot: [0.14, 0.32, 0.06],
        geo: buildGeo(function (b) {
          addBox(b, 0.05, 0.18, 0, 0.11, 0.36, 0.08, style === "fin" ? c2 : c1);
          if (style === "rings") addBox(b, 0.05, 0.24, 0.04, 0.115, 0.07, 0.085, c3);
        }),
      },
      tail: {
        pivot: [0, 0.38, -0.32],
        geo: buildGeo(function (b) {
          if (style === "fin") {
            addBox(b, 0, 0.02, -0.18, 0.16, 0.14, 0.34, c1);
            addBox(b, 0, 0.04, -0.4, 0.32, 0.08, 0.2, c3);
          } else if (style === "fluffy") {
            addBox(b, 0, 0.12, -0.18, 0.28, 0.28, 0.34, c2);
          } else {
            addBox(b, 0, 0.14, -0.18, 0.12, 0.14, 0.34, c1);
            if (style === "rings") addBox(b, 0, 0.18, -0.26, 0.13, 0.15, 0.08, c3);
          }
        }),
      },
      legFL: { pivot: [-0.12, 0.2, 0.18], geo: buildGeo(function (b) { addBox(b, 0, -0.1, 0, 0.11, 0.22, 0.11, c1d); }) },
      legFR: { pivot: [0.12, 0.2, 0.18], geo: buildGeo(function (b) { addBox(b, 0, -0.1, 0, 0.11, 0.22, 0.11, c1d); }) },
      legBL: { pivot: [-0.12, 0.2, -0.2], geo: buildGeo(function (b) { addBox(b, 0, -0.1, 0, 0.11, 0.22, 0.11, c1d); }) },
      legBR: { pivot: [0.12, 0.2, -0.2], geo: buildGeo(function (b) { addBox(b, 0, -0.1, 0, 0.11, 0.22, 0.11, c1d); }) },
    };
  }

  function instantiateMesh(speciesId) {
    ensureMaterials();
    const tpl = getSpeciesTemplate(speciesId);
    const root = new THREE.Group();
    const parts = {};
    const keys = Object.keys(tpl);
    for (let i = 0; i < keys.length; i++) {
      const k = keys[i];
      const spec = tpl[k];
      const mesh = new THREE.Mesh(spec.geo, spec.glow ? glowMat : sharedMat);
      mesh.position.set(spec.pivot[0], spec.pivot[1], spec.pivot[2]);
      mesh.frustumCulled = true;
      parts[k] = { mesh: mesh, parent: spec.parent || null, baseY: spec.pivot[1], baseX: spec.pivot[0], baseZ: spec.pivot[2] };
    }
    for (let i = 0; i < keys.length; i++) {
      const p = parts[keys[i]];
      if (p.parent && parts[p.parent]) parts[p.parent].mesh.add(p.mesh);
      else root.add(p.mesh);
    }
    const sc = (FC.POKEMON_SPECIES[speciesId] && FC.POKEMON_SPECIES[speciesId].scale) || 1;
    root.scale.set(sc, sc, sc);
    const shadow = new THREE.Mesh(shadowGeo, shadowMat);
    shadow.rotation.y = 0;
    shadow.renderOrder = 1;
    return { root: root, parts: parts, shadow: shadow };
  }

  function findSurfaceY(world, bx, bz, expectWater) {
    const info = world.columnInfo(bx, bz);
    if (expectWater) {
      if (world.get(bx, FC.WATER_LEVEL - 1, bz) !== FC.WATER) return null;
      if (world.get(bx, FC.WATER_LEVEL, bz) !== FC.AIR) return null;
      return FC.WATER_LEVEL - 0.55;
    }
    // Search near expected terrain height for open air above solid ground (avoiding tree canopies).
    const start = Math.min(FC.HEIGHT - 3, Math.max(2, info.h + 4));
    const end = Math.max(2, info.h - 4);
    for (let y = start; y >= end; y--) {
      const below = world.get(bx, y - 1, bz);
      const cur = world.get(bx, y, bz);
      const above = world.get(bx, y + 1, bz);
      if (FC.isSolid(below) && below !== FC.LEAVES && below !== FC.PINE_LEAVES && !FC.isSolid(cur) && cur !== FC.WATER && !FC.isSolid(above) && above !== FC.WATER) {
        return y;
      }
    }
    return null;
  }

  function isWalkableAt(world, x, y, z, radius, height) {
    const minX = Math.floor(x - radius);
    const maxX = Math.floor(x + radius);
    const minZ = Math.floor(z - radius);
    const maxZ = Math.floor(z + radius);
    const minY = Math.floor(y + 0.05);
    const maxY = Math.floor(y + height - 0.05);
    for (let by = minY; by <= maxY; by++) {
      for (let bz = minZ; bz <= maxZ; bz++) {
        for (let bx = minX; bx <= maxX; bx++) {
          if (FC.isSolid(world.get(bx, by, bz))) return false;
        }
      }
    }
    return true;
  }

  function groundBelow(world, x, y, z) {
    const bx = Math.floor(x);
    const bz = Math.floor(z);
    const startY = Math.floor(y + 0.25);
    for (let by = startY; by >= Math.max(0, startY - 3); by--) {
      const id = world.get(bx, by, bz);
      if (FC.isSolid(id)) return by + 1;
    }
    return null;
  }

  function wrapAngle(a) {
    while (a > Math.PI) a -= Math.PI * 2;
    while (a < -Math.PI) a += Math.PI * 2;
    return a;
  }

  const pokeballGeos = {};
  function getPokeballGeometry(variant) {
    const key = variant || "red";
    if (pokeballGeos[key]) return pokeballGeos[key];
    const topHex = key === "blue" ? 0x2c78d8 : key === "black" ? 0x282a34 : 0xe83834;
    const stripeHex = key === "blue" ? 0xe83834 : key === "black" ? 0xf6c82e : null;
    pokeballGeos[key] = buildGeo(function (b) {
      // Crisp Minecraft-style cubic Pokéball (0.30 x 0.30 x 0.30)
      addBox(b, 0, 0.085, 0, 0.3, 0.13, 0.3, topHex); // colored top
      if (stripeHex !== null) {
        // Distinctive Great-Ball (red) or Ultra-Ball (gold) top stripes
        addBox(b, -0.095, 0.105, 0, 0.055, 0.105, 0.31, stripeHex);
        addBox(b, 0.095, 0.105, 0, 0.055, 0.105, 0.31, stripeHex);
        addBox(b, 0, 0.155, 0, 0.24, 0.02, 0.07, stripeHex);
      }
      addBox(b, 0, -0.085, 0, 0.3, 0.13, 0.3, 0xf6f6f2); // white bottom
      addBox(b, 0, 0, 0, 0.312, 0.055, 0.312, 0x222228); // black center band
      addBox(b, 0, 0, 0.155, 0.11, 0.11, 0.025, 0x222228); // button rim
      addBox(b, 0, 0, 0.168, 0.068, 0.068, 0.02, 0xffffff); // white button
    });
    return pokeballGeos[key];
  }

  function createPokeballMesh(scale, variant) {
    ensureMaterials();
    const mesh = new THREE.Mesh(getPokeballGeometry(variant), sharedMat);
    const s = scale || 1;
    mesh.scale.set(s, s, s);
    return mesh;
  }

  function createPokemonSystem(world, scene, callbacks) {
    ensureMaterials();
    const cb = callbacks || {};
    const list = [];
    const balls = [];
    const fx = [];
    const fxGeo = new THREE.BoxGeometry(0.12, 0.12, 0.12);
    const FX_POOL_SIZE = 72;
    for (let i = 0; i < FX_POOL_SIZE; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, fog: true });
      const mesh = new THREE.Mesh(fxGeo, mat);
      mesh.visible = false;
      scene.add(mesh);
      fx.push({ mesh: mesh, mat: mat, vx: 0, vy: 0, vz: 0, life: 0, maxLife: 0.7 });
    }
    let fxCursor = 0;

    // Pooled 3D hollow voxel water-ripple rings on the water surface
    const WATER_SURFACE = FC.WATER_LEVEL - 0.12;
    const rippleGeo = buildGeo(function (b) {
      const s = 0.5;
      const t = 0.055;
      addBox(b, 0, 0, s, s * 2 + t, 0.015, t, 0xe8fbff);
      addBox(b, 0, 0, -s, s * 2 + t, 0.015, t, 0xe8fbff);
      addBox(b, s, 0, 0, t, 0.015, s * 2 - t, 0xe8fbff);
      addBox(b, -s, 0, 0, t, 0.015, s * 2 - t, 0xe8fbff);
    });
    const RIPPLE_POOL_SIZE = 32;
    const ripples = [];
    for (let i = 0; i < RIPPLE_POOL_SIZE; i++) {
      const rmat = new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        fog: true,
      });
      const rmesh = new THREE.Mesh(rippleGeo, rmat);
      rmesh.visible = false;
      rmesh.renderOrder = 3;
      scene.add(rmesh);
      ripples.push({ mesh: rmesh, mat: rmat, life: 0, maxLife: 0.9, startScale: 0.45, endScale: 1.8 });
    }
    let rippleCursor = 0;

    function spawnRipple(x, z, startScale, endScale, dur, surfY) {
      const r = ripples[rippleCursor];
      rippleCursor = (rippleCursor + 1) % RIPPLE_POOL_SIZE;
      r.mesh.position.set(x, (surfY != null ? surfY : WATER_SURFACE) + 0.018, z);
      r.startScale = startScale || 0.42;
      r.endScale = endScale || 1.65;
      r.maxLife = dur || 0.95;
      r.life = r.maxLife;
      r.mesh.scale.set(r.startScale, 1, r.startScale);
      r.mat.opacity = 0.68;
      r.mesh.visible = true;
    }

    function updateRipples(dt) {
      for (let i = 0; i < RIPPLE_POOL_SIZE; i++) {
        const r = ripples[i];
        if (r.life <= 0) continue;
        r.life -= dt;
        if (r.life <= 0) {
          r.mesh.visible = false;
          continue;
        }
        const t = 1 - r.life / r.maxLife;
        const sc = r.startScale + (r.endScale - r.startScale) * t;
        r.mesh.scale.set(sc, 1, sc);
        r.mat.opacity = (1 - t) * 0.62;
      }
    }

    function waterTopAt(bx, refY, bz) {
      const topSearch = Math.min(FC.HEIGHT - 2, Math.max(FC.WATER_LEVEL, Math.floor(refY) + 3));
      const botSearch = Math.max(1, Math.min(FC.WATER_LEVEL - 2, Math.floor(refY) - 3));
      for (let y = topSearch; y >= botSearch; y--) {
        if (world.get(bx, y, bz) === FC.WATER) return y + 1 - 0.12;
      }
      return WATER_SURFACE;
    }

    function waterBedY(bx, bz, refY) {
      const start = refY != null ? Math.floor(refY) : FC.WATER_LEVEL - 1;
      for (let y = start; y >= Math.max(1, start - 12); y--) {
        if (FC.isSolid(world.get(bx, y, bz))) return y + 1;
      }
      return Math.max(1, start - 4);
    }
    const MAX_COUNT = 30;
    const MAX_PER_CHUNK = 2;
    const DESPAWN_DIST = 64;
    const SPAWN_MIN = 9;
    const SPAWN_MAX = 46;
    let spawnTimer = 0;
    let pruneTimer = 0;
    let initialized = false;

    function spawnFx(x, y, z, colors, count, speed) {
      for (let i = 0; i < count; i++) {
        const p = fx[fxCursor];
        fxCursor = (fxCursor + 1) % FX_POOL_SIZE;
        p.mat.color.setHex(colors[(Math.random() * colors.length) | 0]);
        p.mesh.position.set(x + (Math.random() - 0.5) * 0.3, y + (Math.random() - 0.5) * 0.3, z + (Math.random() - 0.5) * 0.3);
        p.mesh.scale.set(1, 1, 1);
        p.mesh.visible = true;
        p.vx = (Math.random() - 0.5) * speed;
        p.vy = (0.4 + Math.random() * 0.9) * speed * 0.7;
        p.vz = (Math.random() - 0.5) * speed;
        p.life = 0.35 + Math.random() * 0.35;
        p.maxLife = p.life;
      }
    }

    function updateFx(dt) {
      for (let i = 0; i < FX_POOL_SIZE; i++) {
        const p = fx[i];
        if (p.life <= 0) continue;
        p.life -= dt;
        if (p.life <= 0) {
          p.mesh.visible = false;
          continue;
        }
        p.vy -= 14 * dt;
        p.mesh.position.x += p.vx * dt;
        p.mesh.position.y += p.vy * dt;
        p.mesh.position.z += p.vz * dt;
        const s = Math.max(0.15, p.life / p.maxLife);
        p.mesh.scale.set(s, s, s);
      }
    }

    function throwBall(origin, dir, playerVel, variant) {
      const mesh = createPokeballMesh(1.0, variant || "red");
      mesh.position.copy(origin);
      scene.add(mesh);
      const speed = 17.5;
      const vx = dir.x * speed + (playerVel ? playerVel.x * 0.25 : 0);
      const vy = dir.y * speed + 3.6 + (playerVel ? playerVel.y * 0.15 : 0);
      const vz = dir.z * speed + (playerVel ? playerVel.z * 0.25 : 0);
      balls.push({
        mesh: mesh,
        x: origin.x,
        y: origin.y,
        z: origin.z,
        vx: vx,
        vy: vy,
        vz: vz,
        state: "fly",
        timer: 0,
        bounces: 0,
        target: null,
        wobbleTick: 0,
      });
    }

    function removeBallAt(index) {
      scene.remove(balls[index].mesh);
      balls.splice(index, 1);
    }

    function updateBalls(dt) {
      for (let i = balls.length - 1; i >= 0; i--) {
        const b = balls[i];
        b.timer += dt;

        if (b.state === "fly") {
          b.vy -= 24 * dt;
          const nx = b.x + b.vx * dt;
          const ny = b.y + b.vy * dt;
          const nz = b.z + b.vz * dt;

          // Check hit against roaming Pokémon (scaled to species size)
          let hitMon = null;
          for (let j = 0; j < list.length; j++) {
            const m = list[j];
            if (m.capturing) continue;
            const sc = m.spec.scale || 1;
            const dx = nx - m.x;
            const dz = nz - m.z;
            const hitR = m.spec.radius * sc + 0.48;
            if (dx * dx + dz * dz <= hitR * hitR && ny >= m.y - 0.15 && ny <= m.y + m.spec.height * sc + 0.45) {
              hitMon = m;
              break;
            }
          }

          if (hitMon) {
            hitMon.capturing = true;
            if (hitMon.shadow) hitMon.shadow.visible = false;
            b.target = hitMon;
            b.state = "absorb";
            b.timer = 0;
            b.x = hitMon.x;
            b.y = hitMon.y + hitMon.spec.height * 0.55;
            b.z = hitMon.z;
            b.vx = 0;
            b.vy = 0;
            b.vz = 0;
            b.mesh.position.set(b.x, b.y, b.z);
            b.mesh.rotation.set(0, hitMon.yaw, 0);
            spawnFx(b.x, b.y, b.z, [0xff5044, 0xffffff, 0xffdf54], 12, 4.2);
            if (cb.onHit) cb.onHit(hitMon);
            continue;
          }

          // Water surface splash when a thrown Pokéball enters any water body (river, ocean, or park pond)
          const bxSplash = Math.floor(nx);
          const bzSplash = Math.floor(nz);
          if (world.get(bxSplash, Math.floor(ny), bzSplash) === FC.WATER && world.get(bxSplash, Math.floor(b.y), bzSplash) !== FC.WATER) {
            const surfY = waterTopAt(bxSplash, ny, bzSplash);
            spawnRipple(nx, nz, 0.35, 1.9, 0.9, surfY);
            spawnFx(nx, surfY + 0.05, nz, [0xffffff, 0x9cf2ff, 0x4ad8ff], 6, 2.8);
          }

          // Terrain collision
          const bx = Math.floor(nx);
          const by = Math.floor(ny);
          const bz = Math.floor(nz);
          if (FC.isSolid(world.get(bx, by, bz))) {
            b.bounces++;
            if (b.bounces <= 1) {
              b.vy = Math.abs(b.vy) * 0.35;
              b.vx *= 0.45;
              b.vz *= 0.45;
              b.y = by + 1.15;
              spawnFx(b.x, b.y, b.z, [0xffffff, 0xe83834], 4, 2.2);
            } else {
              b.state = "miss";
              b.timer = 0;
            }
          } else {
            b.x = nx;
            b.y = ny;
            b.z = nz;
          }

          b.mesh.position.set(b.x, b.y, b.z);
          b.mesh.rotation.x += dt * 11;
          b.mesh.rotation.y += dt * 6;

          if (b.timer > 4.5 || b.y < 1) {
            removeBallAt(i);
          }
        } else if (b.state === "miss") {
          if (b.timer > 0.65) {
            spawnFx(b.x, b.y, b.z, [0xffffff], 5, 2.0);
            removeBallAt(i);
          }
        } else if (b.state === "absorb") {
          const m = b.target;
          const t = Math.min(1, b.timer / 0.24);
          if (m) {
            const sc = (m.spec.scale || 1) * (1 - t);
            m.root.scale.set(Math.max(0.01, sc), Math.max(0.01, sc), Math.max(0.01, sc));
            m.root.position.set(
              m.x + (b.x - m.x) * t,
              m.y + (b.y - m.y) * t,
              m.z + (b.z - m.z) * t
            );
          }
          b.mesh.rotation.y += dt * 8;
          if (b.timer >= 0.24) {
            if (m) m.root.visible = false;
            b.state = "wobble";
            b.timer = 0;
            b.wobbleTick = 0;
            // Settle onto ground or water surface (supports both sea-level water and elevated park ponds)
            const g = groundBelow(world, b.x, b.y, b.z);
            const inW = world.get(Math.floor(b.x), Math.floor(b.y), Math.floor(b.z)) === FC.WATER;
            b.y = inW ? waterTopAt(Math.floor(b.x), b.y, Math.floor(b.z)) + 0.02 : g !== null ? g + 0.15 : b.y;
            b.mesh.position.set(b.x, b.y, b.z);
            b.mesh.rotation.x = 0;
          }
        } else if (b.state === "wobble") {
          // 3 distinct wobbles over 1.35 seconds
          const dur = 1.35;
          const phase = (b.timer / dur) * Math.PI * 6;
          const damp = 1 - (b.timer / dur) * 0.25;
          b.mesh.rotation.z = Math.sin(phase) * 0.42 * damp;
          b.mesh.position.set(b.x, b.y + Math.abs(Math.sin(phase)) * 0.06, b.z);

          const tick = Math.floor(b.timer / 0.44);
          if (tick > b.wobbleTick && tick <= 2) {
            b.wobbleTick = tick;
            spawnFx(b.x, b.y + 0.2, b.z, [0xffffff, 0xffdf54], 4, 2.4);
            if (cb.onWobble) cb.onWobble();
          }

          if (b.timer >= dur) {
            const m = b.target;
            spawnFx(b.x, b.y + 0.25, b.z, [0xffd23f, 0xfff4a8, 0xffffff], 18, 5.2);
            if (m) {
              const idx = list.indexOf(m);
              if (idx >= 0) removeAt(idx);
              if (cb.onCatch) cb.onCatch(m.id, m.spec);
            }
            removeBallAt(i);
          }
        }
      }
    }

    function pickSpecies(biome, nightMix) {
      const byBiome = FC.POKEMON_BY_BIOME || {};
      const pool = byBiome[biome] || byBiome.plains || [];
      if (!pool.length) return "pikachu";
      // Extra chance for Ghost/Dark types at night in forests/hills/mountains
      if (nightMix > 0.5 && (biome === "forest" || biome === "hills" || biome === "mountain") && Math.random() < 0.28) {
        for (let t = 0; t < 8; t++) {
          const pick = pool[(Math.random() * pool.length) | 0];
          const s = FC.POKEMON_SPECIES[pick];
          if (s && (s.typeKey === "ghost" || s.typeKey === "dark")) return pick;
        }
      }
      return pool[(Math.random() * pool.length) | 0];
    }

    function countInChunk(cx, cz) {
      let n = 0;
      for (let i = 0; i < list.length; i++) {
        if (Math.floor(list[i].x / FC.CS) === cx && Math.floor(list[i].z / FC.CS) === cz) n++;
      }
      return n;
    }

    function trySpawnOne(px, pz, minD, maxD, nightMix, preferFrontYaw) {
      for (let attempt = 0; attempt < 10; attempt++) {
        let ang;
        if (preferFrontYaw != null && attempt < 4) {
          // Camera forward is (-sin yaw, -cos yaw)
          const baseAng = Math.atan2(-Math.cos(preferFrontYaw), -Math.sin(preferFrontYaw));
          ang = baseAng + (Math.random() - 0.5) * 1.4;
        } else {
          ang = Math.random() * Math.PI * 2;
        }
        const dist = minD + Math.random() * (maxD - minD);
        const wx = Math.floor(px + Math.cos(ang) * dist);
        const wz = Math.floor(pz + Math.sin(ang) * dist);

        // Only spawn inside already-loaded chunks and enforce chunk-based spawn cap
        const cx = Math.floor(wx / FC.CS);
        const cz = Math.floor(wz / FC.CS);
        const chunk = world.chunks.get(cx + "," + cz);
        if (!chunk || !chunk.meshed) continue;
        if (countInChunk(cx, cz) >= MAX_PER_CHUNK) continue;

        // Keep random wild Pokémon outside the Conservation Park & Team Rocket Hideout so curated residents aren't crowded
        if (FC.PARK && wx >= FC.PARK.minX - 2 && wx <= FC.PARK.maxX + 20 && wz >= FC.PARK.minZ - 2 && wz <= FC.PARK.maxZ + 2) {
          continue;
        }

        // Avoid spawning right on top of another Pokémon
        let tooClose = false;
        for (let i = 0; i < list.length; i++) {
          const dx = list[i].x - (wx + 0.5);
          const dz = list[i].z - (wz + 0.5);
          if (dx * dx + dz * dz < 16) {
            tooClose = true;
            break;
          }
        }
        if (tooClose) continue;

        const info = world.columnInfo(wx, wz);
        const speciesId = pickSpecies(info.biome, nightMix);
        const spec = FC.POKEMON_SPECIES[speciesId];
        if (!spec) continue;
        const isWaterBiome = info.biome === "river" || info.biome === "lake" || info.biome === "ocean";
        const expectWater = spec.habitat === "water" || (spec.habitat === "amphibious" && isWaterBiome);
        const sy = findSurfaceY(world, wx, wz, expectWater);
        if (sy === null) continue;

        const built = instantiateMesh(speciesId);
        const yaw = Math.random() * Math.PI * 2;
        built.root.position.set(wx + 0.5, sy, wz + 0.5);
        built.root.rotation.y = yaw;
        scene.add(built.root);
        built.shadow.position.set(wx + 0.5, sy + 0.02, wz + 0.5);
        built.shadow.visible = !expectWater;
        scene.add(built.shadow);

        list.push({
          id: speciesId,
          spec: spec,
          root: built.root,
          parts: built.parts,
          shadow: built.shadow,
          x: wx + 0.5,
          y: sy,
          z: wz + 0.5,
          vx: 0,
          vy: 0,
          vz: 0,
          yaw: yaw,
          targetYaw: yaw,
          state: expectWater ? "swim" : "idle",
          timer: 0.8 + Math.random() * 2.5,
          phase: Math.random() * Math.PI * 2,
          squash: 0,
          swimBlend: expectWater ? 1 : 0,
          wakeTimer: 0.2 + Math.random() * 0.4,
          onGround: !expectWater,
          inWater: expectWater,
        });
        return true;
      }
      return false;
    }

    let parkRotationEpoch = (Math.random() * 997) | 0;
    let parkRotationTimer = 95;
    let playerWasInPark = false;

    function pickRotatedParkSpecies(h, slotIdx, nightMix, existingIds) {
      const raining = !!(FC.WEATHER_STATE && FC.WEATHER_STATE.rainIntensity > 0.2);
      const isNight = nightMix > 0.5;
      let pool = h.species || [];
      if (h.rareSpecies && h.rareSpecies.length && Math.random() < 0.14) {
        pool = h.rareSpecies;
      } else if (raining && h.rainSpecies && h.rainSpecies.length && Math.random() < 0.55) {
        pool = h.rainSpecies;
      } else if (isNight && h.nightSpecies && h.nightSpecies.length && Math.random() < 0.55) {
        pool = h.nightSpecies;
      }
      if (!pool.length) return "pikachu";
      const base = (parkRotationEpoch + slotIdx * 3 + ((Math.random() * pool.length) | 0)) % pool.length;
      for (let k = 0; k < pool.length; k++) {
        const cand = pool[(base + k) % pool.length];
        if (!existingIds.has(cand) && FC.POKEMON_SPECIES[cand]) return cand;
      }
      return pool[base];
    }

    function trySpawnParkResidents(px, pz, nightMix) {
      const park = FC.PARK;
      if (!park || !park.habitats) return;
      const dxp = px - park.cx;
      const dzp = pz - park.cz;
      const distPark2 = dxp * dxp + dzp * dzp;
      if (distPark2 > 118 * 118) {
        if (playerWasInPark) {
          // Player left the park: advance rotation epoch so next visit features fresh Pokémon!
          playerWasInPark = false;
          parkRotationEpoch++;
        }
        return;
      }
      playerWasInPark = true;

      const parkSpawnMax2 = (DESPAWN_DIST - 6) * (DESPAWN_DIST - 6);
      for (let hIdx = 0; hIdx < park.habitats.length; hIdx++) {
        const h = park.habitats[hIdx];
        const dxh = px - h.cx;
        const dzh = pz - h.cz;
        if (dxh * dxh + dzh * dzh > parkSpawnMax2) continue;
        let count = 0;
        const existingIds = new Set();
        for (let i = 0; i < list.length; i++) {
          if (list[i].parkHabitat === h) {
            count++;
            existingIds.add(list[i].id);
          }
        }
        const cap = h.cap || 2;
        if (count >= cap) continue;

        const speciesId = pickRotatedParkSpecies(h, count, nightMix || 0, existingIds);
        const spec = FC.POKEMON_SPECIES[speciesId];
        if (!spec) continue;

        const isFlyer =
          !!h.flying ||
          speciesId === "p144" ||
          speciesId === "p145" ||
          speciesId === "p146" ||
          speciesId === "p249" ||
          speciesId === "p250" ||
          speciesId === "p384" ||
          speciesId === "dragonite" ||
          speciesId === "mew" ||
          speciesId === "mewtwo";

        for (let attempt = 0; attempt < 8; attempt++) {
          const wx = Math.floor(h.wMinX + 2 + Math.random() * Math.max(2, h.wMaxX - h.wMinX - 4));
          const wz = Math.floor(h.wMinZ + 2 + Math.random() * Math.max(2, h.wMaxZ - h.wMinZ - 4));
          const chunk = world.chunks.get(Math.floor(wx / FC.CS) + "," + Math.floor(wz / FC.CS));
          if (!chunk || !chunk.meshed) continue;

          let sy = null;
          let inW = false;
          if (h.aquatic) {
            // Pure aquatic species spawn in the deep lagoon (>=2 blocks deep); smaller amphibious Pokémon use both pools
            const hasWaterTop = world.get(wx, h.y - 1, wz) === FC.WATER && world.get(wx, h.y, wz) === FC.AIR;
            const deepEnough = spec.habitat !== "water" || world.get(wx, h.y - 2, wz) === FC.WATER;
            if (hasWaterTop && deepEnough) {
              sy = h.y - 0.55;
              inW = true;
            } else if (spec.habitat !== "water" && FC.isSolid(world.get(wx, h.y - 1, wz)) && !FC.isSolid(world.get(wx, h.y, wz))) {
              sy = h.y;
            }
          } else if (isFlyer) {
            sy = h.y + 2.2 + Math.random() * 1.6;
          } else {
            if (FC.isSolid(world.get(wx, h.y - 1, wz)) && !FC.isSolid(world.get(wx, h.y, wz)) && !FC.isSolid(world.get(wx, h.y + 1, wz))) {
              sy = h.y;
            }
          }
          if (sy === null) continue;

          const built = instantiateMesh(speciesId);
          const yaw = Math.random() * Math.PI * 2;
          built.root.position.set(wx + 0.5, sy, wz + 0.5);
          built.root.rotation.y = yaw;
          scene.add(built.root);
          built.shadow.position.set(wx + 0.5, h.y + 0.02, wz + 0.5);
          built.shadow.visible = !inW;
          scene.add(built.shadow);

          list.push({
            id: speciesId,
            spec: spec,
            root: built.root,
            parts: built.parts,
            shadow: built.shadow,
            x: wx + 0.5,
            y: sy,
            z: wz + 0.5,
            vx: 0,
            vy: 0,
            vz: 0,
            yaw: yaw,
            targetYaw: yaw,
            state: inW ? "swim" : isFlyer ? "wander" : "idle",
            timer: 1.0 + Math.random() * 2.4,
            phase: Math.random() * Math.PI * 2,
            squash: 0,
            swimBlend: inW ? 1 : 0,
            wakeTimer: 0.25,
            onGround: !inW && !isFlyer,
            inWater: inW,
            parkHabitat: h,
            canFly: isFlyer,
          });
          break;
        }
      }

      // Also populate the hidden Team Rocket Hideout outdoor yard with Jessie & James's iconic Pokémon
      const rh = park.rocketHideout;
      if (rh && rh.species) {
        const dxr = px - rh.cx;
        const dzr = pz - rh.cz;
        if (dxr * dxr + dzr * dzr <= parkSpawnMax2) {
          for (let sIdx = 0; sIdx < rh.species.length; sIdx++) {
            const speciesId = rh.species[sIdx];
            let exists = false;
            for (let i = 0; i < list.length; i++) {
              if (list[i].parkHabitat === rh && list[i].id === speciesId) {
                exists = true;
                break;
              }
            }
            if (exists) continue;
            const spec = FC.POKEMON_SPECIES[speciesId];
            if (!spec) continue;
            const isFly = speciesId === "p269"; // Dustox flies above the hideout yard
            const isHover = speciesId === "p109" || speciesId === "p110"; // Koffing & Weezing float gently
            for (let attempt = 0; attempt < 6; attempt++) {
              const wx = Math.floor(rh.yardMinX + 1 + Math.random() * Math.max(2, rh.yardMaxX - rh.yardMinX - 2));
              const wz = Math.floor(rh.yardMinZ + 1 + Math.random() * Math.max(2, rh.yardMaxZ - rh.yardMinZ - 2));
              const chunk = world.chunks.get(Math.floor(wx / FC.CS) + "," + Math.floor(wz / FC.CS));
              if (!chunk || !chunk.meshed) continue;
              let sy = null;
              if (isFly) {
                sy = rh.y + 2.0 + Math.random() * 1.1;
              } else if (isHover) {
                sy = rh.y + 0.55;
              } else if (FC.isSolid(world.get(wx, rh.y - 1, wz)) && !FC.isSolid(world.get(wx, rh.y, wz))) {
                sy = rh.y;
              }
              if (sy === null) continue;

              const built = instantiateMesh(speciesId);
              const yaw = Math.random() * Math.PI * 2;
              built.root.position.set(wx + 0.5, sy, wz + 0.5);
              built.root.rotation.y = yaw;
              scene.add(built.root);
              built.shadow.position.set(wx + 0.5, rh.y + 0.02, wz + 0.5);
              built.shadow.visible = true;
              scene.add(built.shadow);

              list.push({
                id: speciesId,
                spec: spec,
                root: built.root,
                parts: built.parts,
                shadow: built.shadow,
                x: wx + 0.5,
                y: sy,
                z: wz + 0.5,
                vx: 0,
                vy: 0,
                vz: 0,
                yaw: yaw,
                targetYaw: yaw,
                state: isFly || speciesId === "meowth" ? "wander" : "idle",
                timer: 0.7 + Math.random() * 2.0,
                phase: Math.random() * Math.PI * 2,
                squash: 0,
                swimBlend: 0,
                wakeTimer: 0.25,
                onGround: !isFly && !isHover,
                inWater: false,
                parkHabitat: rh,
                canFly: isFly,
                hoverBoost: isHover ? 0.35 : 0,
                isRocketMeowth: speciesId === "meowth",
              });
              break;
            }
          }
        }
      }
    }

    function removeAt(index) {
      const m = list[index];
      scene.remove(m.root);
      if (m.shadow) scene.remove(m.shadow);
      list.splice(index, 1);
    }

    function clear() {
      recallCompanion(false);
      for (let i = list.length - 1; i >= 0; i--) {
        scene.remove(list[i].root);
        if (list[i].shadow) scene.remove(list[i].shadow);
      }
      list.length = 0;
      for (let i = balls.length - 1; i >= 0; i--) {
        scene.remove(balls[i].mesh);
      }
      balls.length = 0;
      for (let i = 0; i < FX_POOL_SIZE; i++) {
        fx[i].life = 0;
        fx[i].mesh.visible = false;
      }
      for (let i = 0; i < RIPPLE_POOL_SIZE; i++) {
        ripples[i].life = 0;
        ripples[i].mesh.visible = false;
      }
      initialized = false;
      spawnTimer = 0;
    }

    function setSkyTint(color) {
      ensureMaterials();
      sharedMat.color.copy(color);
      // Flame stays bright and warm even at night
      glowMat.color.setHex(0xffffff);
    }

    function hasOverheadShelter(bx, by, bz) {
      const top = Math.min(FC.HEIGHT - 2, by + 9);
      for (let y = by + 2; y <= top; y++) {
        if (FC.isSolid(world.get(bx, y, bz))) return true;
      }
      return false;
    }

    function chooseNextBehavior(m, px, pz) {
      const spec = m.spec;
      const raining = !!(FC.WEATHER_STATE && FC.WEATHER_STATE.rainIntensity > 0.2);
      const lovesRain = spec.typeKey === "water" || spec.typeKey === "grass" || spec.habitat === "water" || spec.habitat === "amphibious";
      const seeksShelter = raining && !lovesRain && (spec.typeKey === "fire" || Math.random() < 0.45);

      if (spec.habitat === "water") {
        m.state = "swim";
        m.targetYaw = m.yaw + (Math.random() - 0.5) * 2.2;
        m.timer = 1.8 + Math.random() * 2.8;
        if (Math.random() < spec.hopChance * (raining ? 1.85 : 1) && m.inWater) {
          m.vy = spec.jump;
          m.inWater = false;
        }
        return;
      }

      // Fire & shelter-seeking land Pokémon look for overhead tree canopies or roofs during rainfall
      if (seeksShelter && !m.canFly) {
        const bx = Math.floor(m.x);
        const by = Math.floor(m.y);
        const bz = Math.floor(m.z);
        if (hasOverheadShelter(bx, by, bz)) {
          // Stay cozy under shelter while it rains
          m.state = "idle";
          m.timer = 2.6 + Math.random() * 3.0;
          return;
        }
        // Probe 4 directions (~5 blocks out) for nearby tree canopy or cabin roof
        const dirs = [[5, 0], [-5, 0], [0, 5], [0, -5]];
        for (let i = 0; i < 4; i++) {
          if (hasOverheadShelter(bx + dirs[i][0], by, bz + dirs[i][1])) {
            m.state = "wander";
            m.targetYaw = Math.atan2(dirs[i][0], dirs[i][1]);
            m.timer = 2.2 + Math.random() * 1.4;
            return;
          }
        }
      }

      const rainHopMul = raining && lovesRain ? 1.85 : 1;
      if (m.state === "idle") {
        // Start wandering
        m.state = "wander";
        m.targetYaw = Math.random() * Math.PI * 2;
        m.timer = 2.0 + Math.random() * 3.5;
        if (Math.random() < spec.hopChance * rainHopMul && m.onGround) {
          m.vy = spec.jump * (0.8 + Math.random() * 0.25);
          m.onGround = false;
        }
      } else {
        // Pause to idle, look around, maybe do a cute idle hop
        m.state = "idle";
        m.timer = raining && lovesRain ? 0.9 + Math.random() * 1.6 : 1.4 + Math.random() * 3.0;
        const dx = px - m.x;
        const dz = pz - m.z;
        const d2 = dx * dx + dz * dz;
        if (d2 < 100 && Math.random() < 0.45) {
          // Curious glance toward the player
          m.targetYaw = Math.atan2(dx, dz);
        }
        if (Math.random() < spec.hopChance * 0.65 * rainHopMul && m.onGround) {
          m.vy = spec.jump * 0.72;
          m.onGround = false;
        }
      }
    }

    function updateOne(m, dt, px, pz) {
      const spec = m.spec;
      m.timer -= dt;
      if (m.timer <= 0) {
        chooseNextBehavior(m, px, pz);
      }

      // Smoothly rotate toward target yaw
      const diff = wrapAngle(m.targetYaw - m.yaw);
      m.yaw += diff * Math.min(1, dt * (m.inWater ? 4.2 : 6.5));

      // Keep Conservation Park & Team Rocket Hideout residents naturally within their sanctuary zone
      if (m.parkHabitat) {
        const hb = m.parkHabitat;
        const bMinX = hb.yardMinX != null ? hb.yardMinX : hb.wMinX;
        const bMaxX = hb.yardMaxX != null ? hb.yardMaxX : hb.wMaxX;
        const bMinZ = hb.yardMinZ != null ? hb.yardMinZ : hb.wMinZ;
        const bMaxZ = hb.yardMaxZ != null ? hb.yardMaxZ : hb.wMaxZ;
        if (m.x < bMinX + 1.4 || m.x > bMaxX - 1.4 || m.z < bMinZ + 1.4 || m.z > bMaxZ - 1.4) {
          m.targetYaw = Math.atan2(hb.cx - m.x, hb.cz - m.z);
        }
      }

      const fwdX = Math.sin(m.yaw);
      const fwdZ = Math.cos(m.yaw);
      const bx = Math.floor(m.x);
      const bz = Math.floor(m.z);
      const wasInWater = m.inWater;
      const inWater =
        !m.canFly &&
        (world.get(bx, Math.floor(m.y + 0.1), bz) === FC.WATER ||
          world.get(bx, Math.floor(m.y - 0.15), bz) === FC.WATER ||
          (m.y <= FC.WATER_LEVEL + 0.08 && world.get(bx, FC.WATER_LEVEL - 1, bz) === FC.WATER));
      m.inWater = inWater;
      const localSurf = inWater ? waterTopAt(bx, m.y, bz) : WATER_SURFACE;

      // Splash burst + expanding ripple ring when entering water
      if (!wasInWater && inWater) {
        spawnRipple(m.x, m.z, 0.45, 2.1, 1.0, localSurf);
        spawnFx(m.x, localSurf + 0.05, m.z, [0xffffff, 0x9cf2ff, 0x4ad8ff], 7, 2.8);
      }

      // Amphibious Pokémon prefer continuous swimming while in rivers/lakes/ponds
      if (inWater && spec.habitat === "amphibious" && m.state === "idle" && m.timer < 0.8) {
        m.state = "swim";
        m.timer = 2.4 + Math.random() * 3.0;
        m.targetYaw = m.yaw + (Math.random() - 0.5) * 1.8;
      }

      const moving = m.canFly || m.state === "wander" || m.state === "swim" || (inWater && spec.habitat === "land");
      let speed = moving ? spec.speed : 0;
      if (inWater && spec.habitat === "land") speed *= 0.55;
      else if (inWater && spec.habitat === "amphibious") speed *= 0.92;
      const baseSc = spec.scale || 1;

      // Flying Zone airborne Pokémon glide & circle gracefully above trees and platforms
      if (m.canFly) {
        const nx = m.x + fwdX * speed * 1.15 * dt;
        const nz = m.z + fwdZ * speed * 1.15 * dt;
        const hb = m.parkHabitat;
        const targetAlt = (hb ? hb.y : m.y) + 2.4 + Math.sin(m.phase * 0.4) * 1.1;
        m.y += (targetAlt - m.y) * Math.min(1, dt * 3);
        if (isWalkableAt(world, nx, m.y, nz, spec.radius, spec.height)) {
          m.x = nx;
          m.z = nz;
        } else {
          m.targetYaw = m.yaw + Math.PI * 0.7;
        }
        m.onGround = false;
      } else if (spec.habitat === "water") {
        // Water-only Pokémon (Magikarp, Gyarados, etc.)
        const nx = m.x + fwdX * speed * dt;
        const nz = m.z + fwdZ * speed * dt;
        const waterY = Math.floor(localSurf);
        const probeDist = Math.max(0.5, spec.radius * baseSc + 0.35);
        const aheadBlock = world.get(Math.floor(nx + fwdX * probeDist), waterY, Math.floor(nz + fwdZ * probeDist));
        const aheadAbove = world.get(Math.floor(nx + fwdX * probeDist), waterY + 1, Math.floor(nz + fwdZ * probeDist));
        if (aheadBlock === FC.WATER && aheadAbove === FC.AIR) {
          m.x = nx;
          m.z = nz;
        } else {
          // Steer smoothly along river channel by probing left vs right
          const leftYaw = m.yaw + 0.9;
          const rightYaw = m.yaw - 0.9;
          const leftOk = world.get(Math.floor(m.x + Math.sin(leftYaw) * 1.3), waterY, Math.floor(m.z + Math.cos(leftYaw) * 1.3)) === FC.WATER;
          const rightOk = world.get(Math.floor(m.x + Math.sin(rightYaw) * 1.3), waterY, Math.floor(m.z + Math.cos(rightYaw) * 1.3)) === FC.WATER;
          if (leftOk && !rightOk) m.targetYaw = leftYaw;
          else if (rightOk && !leftOk) m.targetYaw = rightYaw;
          else m.targetYaw = m.yaw + Math.PI * (0.65 + Math.random() * 0.7);
          m.timer = 1.2 + Math.random() * 1.5;
        }
        // Depth-accurate submerged glide & splashy leaps
        const bed = waterBedY(Math.floor(m.x), Math.floor(m.z), waterY);
        const depth = Math.max(0.5, localSurf - bed);
        const diveWave = depth > 1.8 ? Math.sin(m.phase * 0.32) * 0.22 : 0;
        const idealY = localSurf - spec.height * baseSc * 0.62 - Math.max(0, diveWave);
        const surfaceY = Math.max(bed + 0.08, Math.min(localSurf - 0.35, idealY));
        if (m.y > surfaceY + 0.08 || m.vy > 0) {
          m.vy -= 22 * dt;
          m.y += m.vy * dt;
          if (m.y <= surfaceY) {
            m.y = surfaceY;
            m.vy = 0;
            m.inWater = true;
            spawnRipple(m.x, m.z, 0.5, 2.3, 1.05, localSurf);
            spawnFx(m.x, localSurf + 0.05, m.z, [0xffffff, 0x9cf2ff, 0x4ad8ff], 8, 3.1);
          }
        } else {
          m.y += (surfaceY - m.y) * Math.min(1, dt * 6);
        }
      } else {
        // Land and amphibious Pokémon
        if (moving) {
          const nx = m.x + fwdX * speed * dt;
          const nz = m.z + fwdZ * speed * dt;
          const lookAhead = spec.habitat === "land" ? spec.radius * baseSc + 0.45 : spec.radius * baseSc;
          const aheadX = Math.floor(nx + fwdX * lookAhead);
          const aheadZ = Math.floor(nz + fwdZ * lookAhead);
          const aheadWater = world.get(aheadX, Math.floor(m.y), aheadZ) === FC.WATER || world.get(aheadX, Math.floor(m.y - 1), aheadZ) === FC.WATER;

          // Land Pokémon proactively avoid stepping into rivers/lakes
          if (aheadWater && spec.habitat === "land" && !inWater) {
            m.targetYaw = m.yaw + Math.PI * (0.6 + Math.random() * 0.8);
            m.timer = 1.2 + Math.random() * 1.4;
          } else if (isWalkableAt(world, nx, m.y, nz, spec.radius, spec.height)) {
            const nextGround = groundBelow(world, nx, m.y, nz);
            if (nextGround !== null || spec.habitat === "amphibious" || inWater) {
              m.x = nx;
              m.z = nz;
            } else {
              m.targetYaw = m.yaw + Math.PI * (0.65 + Math.random() * 0.7);
              m.timer = 1.2;
            }
          } else if ((m.onGround || inWater) && isWalkableAt(world, nx, m.y + 1.02, nz, spec.radius, spec.height)) {
            // Hop cleanly up a 1-block ledge or climb onto a riverbank
            m.vy = Math.max(m.vy, spec.jump * 0.92);
            m.onGround = false;
            m.x = nx;
            m.z = nz;
          } else {
            m.targetYaw = m.yaw + Math.PI * (0.55 + Math.random() * 0.9);
            m.timer = 1.0 + Math.random() * 1.5;
          }
        }

        // Vertical physics: depth-accurate buoyant swimming in water, gravity on land
        if (inWater && m.vy <= 0.5) {
          const bed = waterBedY(Math.floor(m.x), Math.floor(m.z), Math.floor(localSurf));
          const submerge = spec.habitat === "amphibious" ? 0.44 : 0.48;
          const targetY = Math.max(bed + 0.02, localSurf - spec.height * baseSc * submerge);
          m.y += (targetY - m.y) * Math.min(1, dt * 6.5);
          m.vy = 0;
          m.onGround = true;
        } else {
          m.vy -= 22 * dt;
          if (m.vy < -16) m.vy = -16;
          const nextY = m.y + m.vy * dt;
          if (m.vy <= 0) {
            const g = groundBelow(world, m.x, m.y, m.z);
            if (g !== null && nextY <= g) {
              m.y = g;
              m.vy = 0;
              m.onGround = true;
            } else {
              m.y = nextY;
              m.onGround = false;
            }
          } else {
            if (isWalkableAt(world, m.x, nextY, m.z, spec.radius, spec.height)) {
              m.y = nextY;
            } else {
              m.vy = 0;
            }
            m.onGround = false;
          }
          // Safety unstick if a Pokémon ever overlaps a solid block at its feet
          if (FC.isSolid(world.get(Math.floor(m.x), Math.floor(m.y + 0.05), Math.floor(m.z)))) {
            m.y = Math.floor(m.y + 0.05) + 1;
            m.vy = Math.max(0, m.vy);
            m.onGround = true;
          }
        }

        // Occasional cheerful hop while wandering on land (Team Rocket's Meowth is extra bouncy & expressive!)
        const hopBoost = m.isRocketMeowth ? 2.4 : 1;
        if (m.state === "wander" && m.onGround && !inWater && Math.random() < spec.hopChance * dt * 0.7 * hopBoost) {
          m.vy = spec.jump * (0.75 + Math.random() * 0.25);
          m.onGround = false;
        }
      }

      // Smooth swim posture blend (0 = land, 1 = swimming in water)
      const swimmingNow = m.inWater && (spec.habitat !== "water" || m.y <= localSurf - 0.25);
      const targetSwim = swimmingNow ? 1 : 0;
      m.swimBlend = (m.swimBlend || 0) + (targetSwim - (m.swimBlend || 0)) * Math.min(1, dt * 7);

      // Dynamic expanding water ripple rings & wake droplets while swimming
      if (swimmingNow) {
        m.wakeTimer = (m.wakeTimer || 0) - dt;
        if (m.wakeTimer <= 0) {
          m.wakeTimer = moving ? 0.34 + Math.random() * 0.2 : 0.85 + Math.random() * 0.45;
          spawnRipple(m.x - fwdX * (moving ? 0.2 : 0), m.z - fwdZ * (moving ? 0.2 : 0), 0.38 * baseSc, 1.55 * baseSc, 0.9, localSurf);
          if (moving) {
            spawnFx(m.x - fwdX * 0.32, localSurf + 0.02, m.z - fwdZ * 0.32, [0xffffff, 0xc8f7ff, 0x7eeaff], 2, 1.25);
          }
        }
      }

      // Animate parts + squash/stretch + fluid sludge ooze + swimming posture + grounded contact shadow
      const wasGround = m.onGround;
      const isSludge = m.id === "p89" || m.id === "p88" || m.id === "ditto";
      m.phase += dt * (isSludge ? (moving ? 4.2 : 2.1) : swimmingNow ? (moving ? 6.2 : 2.8) : moving ? 8.5 : 3.2);
      const waveBob = swimmingNow ? Math.sin(m.phase * 0.75) * 0.065 : 0;
      const hoverAmt = (spec.hover || 0) + (m.hoverBoost || 0);
      const bob = swimmingNow
        ? waveBob
        : hoverAmt > 0
          ? hoverAmt + Math.sin(m.phase * 0.9) * 0.1
          : moving && m.onGround && !isSludge
            ? Math.abs(Math.sin(m.phase)) * 0.05
            : 0;

      if (!wasGround && m.vy > 2) m.squash = 0.14;
      else m.squash *= Math.max(0, 1 - dt * 10);
      if (isSludge) {
        // Organic viscous sludge-oozing squash & stretch!
        const ooze = Math.sin(m.phase * 0.85) * (moving ? 0.085 : 0.055);
        const oozeZ = Math.cos(m.phase * 0.7) * (moving ? 0.06 : 0.035);
        m.root.scale.set(baseSc * (1 - ooze * 0.75), baseSc * (1 + ooze), baseSc * (1 + oozeZ));
      } else {
        const sy = baseSc * (1 + m.squash);
        const sxz = baseSc * (1 - m.squash * 0.45);
        m.root.scale.set(sxz, sy, sxz);
      }
      m.root.position.set(m.x, m.y + bob, m.z);
      m.root.rotation.y = m.yaw;

      // Tilt forward & gently roll when swimming (fish roll/sway horizontally without nose-diving)
      if (spec.habitat === "water") {
        m.root.rotation.x = m.vy !== 0 ? -Math.max(-0.55, Math.min(0.55, m.vy * 0.08)) : 0;
        m.root.rotation.z = swimmingNow ? Math.sin(m.phase * 1.1) * 0.16 : 0;
      } else {
        m.root.rotation.x = m.swimBlend * 0.42;
        m.root.rotation.z = m.swimBlend * Math.sin(m.phase * 0.85) * 0.14;
      }

      if (m.shadow) {
        const gY = groundBelow(world, m.x, m.y + 0.1, m.z);
        if (gY !== null && !m.inWater && spec.habitat !== "water") {
          const lift = Math.max(0, m.y + bob - gY);
          const sScale = Math.max(0.35, spec.radius * 2.5 * Math.max(0.4, 1 - lift * 0.25));
          m.shadow.visible = true;
          m.shadow.position.set(m.x, gY + 0.025, m.z);
          m.shadow.scale.set(sScale, 1, sScale);
        } else {
          m.shadow.visible = false;
        }
      }

      const p = m.parts;
      const landSwing = moving ? Math.sin(m.phase) * 0.55 : 0;
      const kick = Math.sin(m.phase * 1.55) * 0.34;
      const swimKickL = 0.55 + kick;
      const swimKickR = 0.55 - kick;
      const sb = m.swimBlend;

      if (p.legL) p.legL.mesh.rotation.x = landSwing * (1 - sb) + swimKickL * sb;
      if (p.legR) p.legR.mesh.rotation.x = -landSwing * (1 - sb) + swimKickR * sb;
      if (p.legFL) p.legFL.mesh.rotation.x = landSwing * (1 - sb) + (0.35 + kick) * sb;
      if (p.legFR) p.legFR.mesh.rotation.x = -landSwing * (1 - sb) + (0.35 - kick) * sb;
      if (p.legBL) p.legBL.mesh.rotation.x = -landSwing * (1 - sb) + swimKickL * sb;
      if (p.legBR) p.legBR.mesh.rotation.x = landSwing * (1 - sb) + swimKickR * sb;

      if (p.head) {
        p.head.mesh.rotation.y = moving ? Math.sin(m.phase * 0.5) * 0.08 : Math.sin(m.phase * 0.7) * 0.22;
        const baseHeadX = !m.onGround && m.vy > 0 ? -0.14 : Math.sin(m.phase * 0.45) * 0.05;
        // Counter-tilt head upward while body leans forward to swim
        p.head.mesh.rotation.x = baseHeadX - sb * 0.36;
      }
      if (p.earL) p.earL.mesh.rotation.z = 0.14 + Math.sin(m.phase * 1.1) * 0.08;
      if (p.earR) p.earR.mesh.rotation.z = -0.14 - Math.sin(m.phase * 1.1) * 0.08;
      if (p.tail) {
        const tailFreq = spec.habitat === "water" ? 1.9 : swimmingNow ? 1.5 : 1.0;
        const tailAmp = spec.habitat === "water" ? 0.46 : swimmingNow ? 0.36 : 0.24;
        p.tail.mesh.rotation.y = Math.sin(m.phase * tailFreq) * tailAmp;
      }
      if (p.wingL && p.wingR) {
        const flap = !m.onGround || m.id === "geodude" ? Math.sin(m.phase * 2.4) * 0.48 : Math.sin(m.phase * 0.8) * 0.12;
        p.wingL.mesh.rotation.z = flap;
        p.wingR.mesh.rotation.z = -flap;
      }
      if (p.flame) {
        const flick = 0.86 + Math.sin(m.phase * 4.5) * 0.16;
        p.flame.mesh.scale.set(1, flick, 1);
      }
      if (p.starBack) {
        p.starBack.mesh.rotation.z += dt * (swimmingNow ? 2.6 : 1.1);
      }
    }

    function update(dt, playerPos, cameraYaw, nightMix) {
      const px = playerPos.x;
      const pz = playerPos.z;

      // Initial burst of Pokémon once nearby chunks are meshed
      if (!initialized) {
        let spawned = 0;
        for (let i = 0; i < 16; i++) {
          if (trySpawnOne(px, pz, 8, 34, nightMix, i < 6 ? cameraYaw : null)) spawned++;
        }
        if (spawned >= 4) initialized = true;
      }

      // Despawn far Pokémon (skip ones currently being captured)
      const maxD2 = DESPAWN_DIST * DESPAWN_DIST;
      for (let i = list.length - 1; i >= 0; i--) {
        const m = list[i];
        if (m.capturing) continue;
        const dx = m.x - px;
        const dz = m.z - pz;
        if (dx * dx + dz * dz > maxD2 || m.y < 1) {
          removeAt(i);
        }
      }

      // Advance Conservation Park dynamic rotation epoch periodically (never visibly popping nearby Pokémon)
      parkRotationTimer -= dt;
      if (parkRotationTimer <= 0) {
        parkRotationTimer = 85 + Math.random() * 55;
        parkRotationEpoch++;
      }

      // Gradually top up Pokémon around the player as they explore (+ Conservation Park residents)
      spawnTimer -= dt;
      if (spawnTimer <= 0) {
        spawnTimer = 0.45;
        trySpawnParkResidents(px, pz, nightMix);
        if (list.length < MAX_COUNT) {
          trySpawnOne(px, pz, SPAWN_MIN, SPAWN_MAX, nightMix, null);
        }
      }

      // Update active Pokémon
      for (let i = 0; i < list.length; i++) {
        if (!list[i].capturing) updateOne(list[i], dt, px, pz);
      }

      updateCompanion(dt, playerPos, cameraYaw);
      updateBalls(dt);
      updateFx(dt);
      updateRipples(dt);

      pruneTimer += dt;
      if (pruneTimer > 12) {
        pruneTimer = 0;
        if (companion) {
          list.push(companion);
          pruneModelCache(list);
          list.pop();
        } else {
          pruneModelCache(list);
        }
      }
    }

    function findLookedAt(origin, dir, maxDist) {
      let best = null;
      let bestDist = maxDist || 18;
      for (let i = 0; i < list.length; i++) {
        const m = list[i];
        if (m.capturing) continue;
        const sc = m.spec.scale || 1;
        const cx = m.x - origin.x;
        const cy = m.y + m.spec.height * sc * 0.5 - origin.y;
        const cz = m.z - origin.z;
        const proj = cx * dir.x + cy * dir.y + cz * dir.z;
        if (proj < 0.8 || proj > bestDist) continue;
        const px = cx - dir.x * proj;
        const py = cy - dir.y * proj;
        const pz = cz - dir.z * proj;
        const r = m.spec.radius * sc + 0.42;
        if (px * px + py * py + pz * pz <= r * r) {
          bestDist = proj;
          best = m;
        }
      }
      if (companion && !companion.releasing) {
        const sc = companion.spec.scale || 1;
        const cx = companion.x - origin.x;
        const cy = companion.y + companion.spec.height * sc * 0.5 - origin.y;
        const cz = companion.z - origin.z;
        const proj = cx * dir.x + cy * dir.y + cz * dir.z;
        if (proj >= 0.8 && proj <= bestDist) {
          const px = cx - dir.x * proj;
          const py = cy - dir.y * proj;
          const pz = cz - dir.z * proj;
          const r = companion.spec.radius * sc + 0.42;
          if (px * px + py * py + pz * pz <= r * r) {
            best = companion;
          }
        }
      }
      return best;
    }

    // --- Pokémon Companion System (works for all 500 captured species) ---
    let companion = null;
    let releaseAnim = null;

    function classifyCompanionMode(id, spec) {
      const pureFly =
        spec.typeKey === "flying" ||
        spec.archetype === "bird" ||
        id === "p12" ||
        id === "p15" ||
        id === "p49" ||
        id === "p269" ||
        id === "p144" ||
        id === "p145" ||
        id === "p146" ||
        id === "p149" ||
        id === "mew" ||
        id === "mewtwo";
      const hybridFly = id === "charizard" || id === "dragonair" || id === "p123" || id === "p142" || id === "p373" || id === "p384";
      const slither =
        spec.archetype === "serpent" || id === "p23" || id === "p24" || id === "p336" || id === "onix" || id === "dragonair";
      const aquaticHover = spec.habitat === "water" || id === "starmie" || id === "staryu";
      const hoverAlt =
        spec.hover > 0
          ? spec.hover
          : id === "starmie" || id === "staryu" || id === "p109" || id === "p110" || id === "magnemite" || id === "gastly" || id === "haunter"
            ? 0.42
            : spec.habitat === "water"
              ? 0.34
              : 0;
      return { pureFly: pureFly, hybridFly: hybridFly, slither: slither, aquaticHover: aquaticHover, hoverAlt: hoverAlt };
    }

    function findSafeCompanionSpot(playerPos, cameraYaw, isAir) {
      // Camera forward is (-sin yaw, -cos yaw); try right-front, left-front, right-back, behind
      const fx = -Math.sin(cameraYaw || 0);
      const fz = -Math.cos(cameraYaw || 0);
      const rx = -fz;
      const rz = fx;
      const offsets = [
        [fx * 2.5 + rx * 1.1, fz * 2.5 + rz * 1.1],
        [fx * 2.5 - rx * 1.1, fz * 2.5 - rz * 1.1],
        [rx * 2.2 + fx * 1.2, rz * 2.2 + fz * 1.2],
        [-fx * 2.4 + rx * 1.2, -fz * 2.4 + rz * 1.2],
        [rx * 1.6, rz * 1.6],
      ];
      for (let i = 0; i < offsets.length; i++) {
        const tx = playerPos.x + offsets[i][0];
        const tz = playerPos.z + offsets[i][1];
        const bx = Math.floor(tx);
        const bz = Math.floor(tz);
        if (isAir) {
          const ay = Math.min(FC.HEIGHT - 4, playerPos.y + 1.4);
          if (!FC.isSolid(world.get(bx, Math.floor(ay), bz))) return { x: tx, y: ay, z: tz };
        }
        const startY = Math.min(FC.HEIGHT - 3, Math.floor(playerPos.y + 3));
        const endY = Math.max(2, Math.floor(playerPos.y - 4));
        for (let y = startY; y >= endY; y--) {
          const below = world.get(bx, y - 1, bz);
          const cur = world.get(bx, y, bz);
          const above = world.get(bx, y + 1, bz);
          if ((FC.isSolid(below) || below === FC.WATER) && !FC.isSolid(cur) && !FC.isSolid(above)) {
            return { x: tx, y: below === FC.WATER ? y - 0.35 : y, z: tz };
          }
        }
      }
      return { x: playerPos.x + rx * 1.8, y: playerPos.y + (isAir ? 1.2 : 0.1), z: playerPos.z + rz * 1.8 };
    }

    function clearReleaseAnim() {
      if (releaseAnim) {
        scene.remove(releaseAnim.mesh);
        releaseAnim = null;
      }
    }

    function recallCompanion(withAnim) {
      clearReleaseAnim();
      if (!companion) return false;
      if (withAnim !== false) {
        spawnFx(companion.x, companion.y + 0.5, companion.z, [0xff5044, 0xffffff, 0xffdf54], 14, 4.0);
      }
      scene.remove(companion.root);
      if (companion.shadow) scene.remove(companion.shadow);
      companion = null;
      return true;
    }

    function setCompanion(speciesId, playerPos, cameraYaw, withAnim) {
      const spec = FC.POKEMON_SPECIES[speciesId];
      if (!spec) return null;
      if (companion) recallCompanion(false);

      const mode = classifyCompanionMode(speciesId, spec);
      const spot = findSafeCompanionSpot(playerPos, cameraYaw, mode.pureFly);
      const built = instantiateMesh(speciesId);
      const yaw = Math.atan2(playerPos.x - spot.x, playerPos.z - spot.z);
      built.root.position.set(spot.x, spot.y, spot.z);
      built.root.rotation.y = yaw;
      scene.add(built.root);
      built.shadow.position.set(spot.x, spot.y + 0.025, spot.z);
      scene.add(built.shadow);

      companion = {
        id: speciesId,
        spec: spec,
        mode: mode,
        isCompanion: true,
        root: built.root,
        parts: built.parts,
        shadow: built.shadow,
        x: spot.x,
        y: spot.y,
        z: spot.z,
        vy: 0,
        yaw: yaw,
        targetYaw: yaw,
        phase: 0,
        squash: 0,
        swimBlend: 0,
        wakeTimer: 0.25,
        onGround: !mode.pureFly,
        inWater: false,
        flyingNow: mode.pureFly,
        flyTimer: 0,
        stuckTime: 0,
        lastPlayerX: playerPos.x,
        lastPlayerZ: playerPos.z,
        stillTime: 0,
        resting: false,
        idleHopTimer: 2.5,
        releasing: withAnim !== false,
        releaseScale: withAnim !== false ? 0.04 : 1,
      };

      if (withAnim !== false) {
        built.root.visible = false;
        built.shadow.visible = false;
        const ballMesh = createPokeballMesh(1.0, "red");
        const startX = playerPos.x - Math.sin(cameraYaw || 0) * 0.5;
        const startY = playerPos.y + 1.2;
        const startZ = playerPos.z - Math.cos(cameraYaw || 0) * 0.5;
        ballMesh.position.set(startX, startY, startZ);
        scene.add(ballMesh);
        releaseAnim = {
          mesh: ballMesh,
          sx: startX,
          sy: startY,
          sz: startZ,
          tx: spot.x,
          ty: spot.y + 0.35,
          tz: spot.z,
          t: 0,
          dur: 0.28,
        };
      } else {
        spawnFx(spot.x, spot.y + 0.45, spot.z, [0xff5044, 0xffffff, 0xffdf54], 10, 3.2);
      }
      return companion;
    }

    function updateCompanion(dt, playerPos, cameraYaw) {
      if (releaseAnim && companion) {
        releaseAnim.t += dt;
        const u = Math.min(1, releaseAnim.t / releaseAnim.dur);
        const arc = Math.sin(u * Math.PI) * 0.95;
        releaseAnim.mesh.position.set(
          releaseAnim.sx + (releaseAnim.tx - releaseAnim.sx) * u,
          releaseAnim.sy + (releaseAnim.ty - releaseAnim.sy) * u + arc,
          releaseAnim.sz + (releaseAnim.tz - releaseAnim.sz) * u
        );
        releaseAnim.mesh.rotation.x += dt * 14;
        releaseAnim.mesh.rotation.y += dt * 9;
        if (u >= 1) {
          spawnFx(companion.x, companion.y + 0.45, companion.z, [0xff5044, 0xffffff, 0xffdf54], 16, 4.4);
          clearReleaseAnim();
          companion.releasing = false;
          companion.root.visible = true;
          companion.shadow.visible = true;
        }
        return;
      }

      if (!companion) return;
      const c = companion;
      const spec = c.spec;
      const mode = c.mode;
      const baseSc = spec.scale || 1;

      if (c.releaseScale < 1) {
        c.releaseScale = Math.min(1, c.releaseScale + dt * 4.5);
      }

      // Detect whether player is stationary for resting/idle optimization
      const pMoved = Math.hypot(playerPos.x - c.lastPlayerX, playerPos.z - c.lastPlayerZ);
      c.lastPlayerX = playerPos.x;
      c.lastPlayerZ = playerPos.z;
      if (pMoved > 0.025) {
        c.stillTime = 0;
        c.resting = false;
      } else {
        c.stillTime += dt;
      }

      const dx = playerPos.x - c.x;
      const dz = playerPos.z - c.z;
      const dy = playerPos.y - c.y;
      const distXZ = Math.hypot(dx, dz);

      // Safe teleport if companion falls too far behind (avoid mid-air teleport-fall loops while player is flying high)
      const playerGrounded = mode.pureFly || groundBelow(world, playerPos.x, playerPos.y, playerPos.z) !== null;
      if (playerGrounded && (distXZ > 18 || Math.abs(dy) > 12 || c.stuckTime > 1.8)) {
        const spot = findSafeCompanionSpot(playerPos, cameraYaw, mode.pureFly);
        c.x = spot.x;
        c.y = spot.y;
        c.z = spot.z;
        c.vy = 0;
        c.stuckTime = 0;
        c.resting = false;
        spawnFx(c.x, c.y + 0.4, c.z, [0xffffff, 0xffdf54], 8, 2.8);
      }

      // Natural target distance behind/beside player so companion never crowds the crosshair
      const followStop = 2.6;
      const followStart = 3.3;
      const needsFollow = c.moving ? distXZ > followStop : distXZ > followStart;
      c.moving = needsFollow;

      // Hybrid flyers (e.g. Charizard, Dragonair) take flight when catching up fast or periodically soaring
      if (mode.hybridFly) {
        c.flyTimer -= dt;
        if (distXZ > 6.5 || playerPos.y - c.y > 2.2) {
          c.flyingNow = true;
          c.flyTimer = 3.5;
        } else if (c.flyTimer <= 0 && c.moving && Math.random() < 0.015) {
          c.flyingNow = !c.flyingNow;
          c.flyTimer = c.flyingNow ? 4.5 : 6.0;
        } else if (!c.moving && c.stillTime > 2.0) {
          c.flyingNow = false;
        }
      } else {
        c.flyingNow = mode.pureFly;
      }

      const bx = Math.floor(c.x);
      const bz = Math.floor(c.z);
      const wasInWater = c.inWater;
      const inWater =
        !c.flyingNow &&
        (world.get(bx, Math.floor(c.y + 0.1), bz) === FC.WATER ||
          world.get(bx, Math.floor(c.y - 0.15), bz) === FC.WATER ||
          (c.y <= FC.WATER_LEVEL + 0.08 && world.get(bx, FC.WATER_LEVEL - 1, bz) === FC.WATER));
      c.inWater = inWater;
      const localSurf = inWater ? waterTopAt(bx, c.y, bz) : WATER_SURFACE;

      if (!wasInWater && inWater) {
        spawnRipple(c.x, c.z, 0.42, 1.9, 0.95, localSurf);
        spawnFx(c.x, localSurf + 0.05, c.z, [0xffffff, 0x9cf2ff, 0x4ad8ff], 6, 2.5);
      }

      // Resting state when stationary & close to player (lightweight early animation path)
      if (!c.moving && !inWater && !c.flyingNow && c.stillTime > 5.0) {
        c.resting = true;
      }

      // Face player attentively when nearby, or face travel direction toward player when following
      c.targetYaw = Math.atan2(dx, dz);
      c.yaw += wrapAngle(c.targetYaw - c.yaw) * Math.min(1, dt * 8);

      const fwdX = Math.sin(c.yaw);
      const fwdZ = Math.cos(c.yaw);

      // Speed scales smoothly with distance so companion walks when close and sprints to catch up
      const baseSpeed = Math.max(2.6, spec.speed * 1.45);
      const speed = c.moving ? (distXZ > 6 ? baseSpeed * 1.65 : baseSpeed) : 0;

      if (c.flyingNow) {
        // Smooth airborne flight alongside & slightly above the player
        const targetAlt = playerPos.y + (c.moving ? 1.45 : 1.15) + Math.sin(c.phase * 0.45) * 0.28;
        c.y += (targetAlt - c.y) * Math.min(1, dt * 4.5);
        if (c.moving) {
          const nx = c.x + fwdX * speed * dt;
          const nz = c.z + fwdZ * speed * dt;
          if (!FC.isSolid(world.get(Math.floor(nx), Math.floor(c.y + 0.3), Math.floor(nz)))) {
            c.x = nx;
            c.z = nz;
            c.stuckTime = Math.max(0, c.stuckTime - dt * 2);
          } else {
            c.y += dt * 3.5;
            c.stuckTime += dt;
          }
        }
        c.onGround = false;
      } else {
        // Ground, slither, hover, or aquatic swimming movement with obstacle avoidance
        if (c.moving) {
          const nx = c.x + fwdX * speed * dt;
          const nz = c.z + fwdZ * speed * dt;
          if (isWalkableAt(world, nx, c.y, nz, spec.radius * 0.85, spec.height)) {
            c.x = nx;
            c.z = nz;
            c.stuckTime = Math.max(0, c.stuckTime - dt * 2);
          } else if ((c.onGround || inWater) && isWalkableAt(world, nx, c.y + 1.05, nz, spec.radius * 0.85, spec.height)) {
            // Cleanly hop over 1-block ledges/stairs
            c.vy = Math.max(c.vy, Math.max(6.2, spec.jump * 1.05));
            c.onGround = false;
            c.x = nx;
            c.z = nz;
            c.stuckTime = Math.max(0, c.stuckTime - dt);
          } else {
            // Steer left or right around trees, rocks, or walls
            const leftYaw = c.yaw + 0.85;
            const rightYaw = c.yaw - 0.85;
            const lx = c.x + Math.sin(leftYaw) * speed * dt;
            const lz = c.z + Math.cos(leftYaw) * speed * dt;
            const rx = c.x + Math.sin(rightYaw) * speed * dt;
            const rz = c.z + Math.cos(rightYaw) * speed * dt;
            if (isWalkableAt(world, lx, c.y, lz, spec.radius * 0.85, spec.height)) {
              c.x = lx;
              c.z = lz;
              c.yaw = leftYaw;
            } else if (isWalkableAt(world, rx, c.y, rz, spec.radius * 0.85, spec.height)) {
              c.x = rx;
              c.z = rz;
              c.yaw = rightYaw;
            } else {
              c.stuckTime += dt;
            }
          }
        } else {
          c.stuckTime = 0;
        }

        // Vertical physics: buoyant swimming in water, gravity on land
        if (inWater && c.vy <= 0.5) {
          const bed = waterBedY(Math.floor(c.x), Math.floor(c.z), Math.floor(localSurf));
          const submerge = spec.habitat === "water" ? 0.55 : 0.44;
          const targetY = Math.max(bed + 0.04, localSurf - spec.height * baseSc * submerge);
          c.y += (targetY - c.y) * Math.min(1, dt * 6.5);
          c.vy = 0;
          c.onGround = true;
        } else {
          c.vy -= 22 * dt;
          if (c.vy < -16) c.vy = -16;
          const nextY = c.y + c.vy * dt;
          if (c.vy <= 0) {
            const g = groundBelow(world, c.x, c.y, c.z);
            if (g !== null && nextY <= g) {
              c.y = g;
              c.vy = 0;
              c.onGround = true;
            } else {
              c.y = nextY;
              c.onGround = false;
            }
          } else {
            if (isWalkableAt(world, c.x, nextY, c.z, spec.radius * 0.85, spec.height)) c.y = nextY;
            else c.vy = 0;
            c.onGround = false;
          }
          if (FC.isSolid(world.get(Math.floor(c.x), Math.floor(c.y + 0.05), Math.floor(c.z)))) {
            c.y = Math.floor(c.y + 0.05) + 1;
            c.vy = Math.max(0, c.vy);
            c.onGround = true;
          }
        }

        // Cute occasional idle hop when standing attentively near the player
        if (!c.moving && !c.resting && c.onGround && !inWater && !mode.slither && mode.hoverAlt <= 0) {
          c.idleHopTimer -= dt;
          if (c.idleHopTimer <= 0) {
            c.idleHopTimer = 3.2 + Math.random() * 3.5;
            if (Math.random() < 0.55) {
              c.vy = spec.jump * 0.62;
              c.onGround = false;
            }
          }
        }
      }

      // Swim posture & ripples
      const swimmingNow = c.inWater && !c.flyingNow;
      c.swimBlend += ((swimmingNow ? 1 : 0) - c.swimBlend) * Math.min(1, dt * 7);
      if (swimmingNow) {
        c.wakeTimer -= dt;
        if (c.wakeTimer <= 0) {
          c.wakeTimer = c.moving ? 0.34 : 0.9;
          spawnRipple(c.x, c.z, 0.38 * baseSc, 1.55 * baseSc, 0.9, localSurf);
        }
      }

      // Animate parts according to species locomotion (walk/run, fly, swim, slither, sludge ooze, hover, rest)
      const isSludge = c.id === "p89" || c.id === "p88" || c.id === "ditto";
      const phaseRate = c.resting ? 1.8 : isSludge ? (c.moving ? 4.4 : 2.2) : c.flyingNow ? 9.5 : swimmingNow ? (c.moving ? 6.5 : 2.8) : c.moving ? (distXZ > 6 ? 12.5 : 9.2) : 3.2;
      c.phase += dt * phaseRate;

      const restDrop = c.resting ? -0.07 : 0;
      const hoverBob = !swimmingNow && !c.flyingNow && mode.hoverAlt > 0 ? mode.hoverAlt + Math.sin(c.phase * 0.9) * 0.09 : 0;
      const bob = swimmingNow
        ? Math.sin(c.phase * 0.75) * 0.06
        : c.flyingNow
          ? Math.sin(c.phase * 0.6) * 0.08
          : hoverBob > 0
            ? hoverBob
            : c.moving && c.onGround && !mode.slither && !isSludge
              ? Math.abs(Math.sin(c.phase)) * 0.06
              : restDrop;

      const scFinal = baseSc * c.releaseScale;
      if (isSludge) {
        const ooze = Math.sin(c.phase * 0.85) * (c.moving ? 0.085 : 0.05);
        const oozeZ = Math.cos(c.phase * 0.7) * (c.moving ? 0.06 : 0.035);
        c.root.scale.set(scFinal * (1 - ooze * 0.75), scFinal * (1 + ooze), scFinal * (1 + oozeZ));
      } else {
        const breath = c.resting ? 1 + Math.sin(c.phase) * 0.035 : 1;
        c.root.scale.set(scFinal, scFinal * breath, scFinal);
      }
      c.root.position.set(c.x, c.y + bob, c.z);
      // Slithering serpents (Arbok, Ekans, Seviper) weave their yaw smoothly as they move!
      const slitherYaw = mode.slither && c.moving ? Math.sin(c.phase * 1.1) * 0.24 : 0;
      c.root.rotation.y = c.yaw + slitherYaw;
      c.root.rotation.x = c.flyingNow && c.moving ? 0.16 : c.swimBlend * 0.38;
      c.root.rotation.z = mode.slither && c.moving ? Math.sin(c.phase * 1.1) * 0.08 : c.swimBlend * Math.sin(c.phase * 0.85) * 0.14;

      if (c.shadow) {
        const gY = groundBelow(world, c.x, c.y + 0.1, c.z);
        if (gY !== null && !swimmingNow) {
          const lift = Math.max(0, c.y + bob - gY);
          const sScale = Math.max(0.32, spec.radius * 2.5 * Math.max(0.35, 1 - lift * 0.2));
          c.shadow.visible = true;
          c.shadow.position.set(c.x, gY + 0.025, c.z);
          c.shadow.scale.set(sScale, 1, sScale);
        } else {
          c.shadow.visible = false;
        }
      }

      const p = c.parts;
      const landSwing = c.moving && !c.flyingNow ? Math.sin(c.phase) * 0.6 : 0;
      const kick = Math.sin(c.phase * 1.55) * 0.34;
      const sb = c.swimBlend;
      if (p.legL) p.legL.mesh.rotation.x = landSwing * (1 - sb) + (0.55 + kick) * sb;
      if (p.legR) p.legR.mesh.rotation.x = -landSwing * (1 - sb) + (0.55 - kick) * sb;
      if (p.legFL) p.legFL.mesh.rotation.x = landSwing * (1 - sb) + (0.35 + kick) * sb;
      if (p.legFR) p.legFR.mesh.rotation.x = -landSwing * (1 - sb) + (0.35 - kick) * sb;
      if (p.legBL) p.legBL.mesh.rotation.x = -landSwing * (1 - sb) + (0.55 + kick) * sb;
      if (p.legBR) p.legBR.mesh.rotation.x = landSwing * (1 - sb) + (0.55 - kick) * sb;
      if (p.head) {
        p.head.mesh.rotation.y = c.resting ? Math.sin(c.phase * 0.4) * 0.08 : c.moving ? Math.sin(c.phase * 0.5) * 0.08 : Math.sin(c.phase * 0.7) * 0.22;
        p.head.mesh.rotation.x = c.resting ? 0.14 : -sb * 0.36;
      }
      if (p.earL) p.earL.mesh.rotation.z = 0.14 + Math.sin(c.phase * 1.1) * 0.08;
      if (p.earR) p.earR.mesh.rotation.z = -0.14 - Math.sin(c.phase * 1.1) * 0.08;
      if (p.tail) {
        const tailAmp = mode.slither ? 0.52 : swimmingNow ? 0.4 : 0.28;
        p.tail.mesh.rotation.y = Math.sin(c.phase * (mode.slither ? 1.4 : 1.1)) * tailAmp;
      }
      if (p.wingL && p.wingR) {
        const flap = c.flyingNow ? Math.sin(c.phase * 1.8) * 0.58 : Math.sin(c.phase * 0.8) * 0.12;
        p.wingL.mesh.rotation.z = flap;
        p.wingR.mesh.rotation.z = -flap;
      } else if (p.wingR) {
        // Wobbuffet's iconic saluting arm bob
        p.wingR.mesh.rotation.z = Math.sin(c.phase * 0.9) * 0.14;
      }
      if (p.flame) {
        p.flame.mesh.scale.set(1, 0.86 + Math.sin(c.phase * 4.5) * 0.16, 1);
      }
      if (p.starBack) {
        p.starBack.mesh.rotation.z += dt * (c.moving || swimmingNow ? 3.2 : 1.2);
      }
    }

    return {
      list: list,
      balls: balls,
      update: update,
      throwBall: throwBall,
      findLookedAt: findLookedAt,
      clear: clear,
      setSkyTint: setSkyTint,
      setCompanion: setCompanion,
      recallCompanion: recallCompanion,
      getCompanion: function () {
        return companion;
      },
    };
  }

  // Offscreen 3D thumbnail renderer (fallback when offline or image fails to load)
  const THUMB_CACHE = new Map();
  let thumbRenderer = null;
  let thumbScene = null;
  let thumbCam = null;

  function renderPokemonThumb(speciesId) {
    if (THUMB_CACHE.has(speciesId)) return THUMB_CACHE.get(speciesId);
    try {
      if (!thumbRenderer) {
        thumbRenderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
        thumbRenderer.setSize(96, 96);
        thumbRenderer.outputColorSpace = THREE.SRGBColorSpace;
        thumbRenderer.setClearColor(0x000000, 0);
        thumbScene = new THREE.Scene();
        thumbCam = new THREE.PerspectiveCamera(36, 1, 0.05, 50);
      }
      ensureMaterials();
      const prevColor = sharedMat.color.getHex();
      sharedMat.color.setHex(0xffffff);
      const built = instantiateMesh(speciesId);
      built.root.rotation.y = 0.48;
      thumbScene.add(built.root);
      built.root.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(built.root);
      const center = new THREE.Vector3();
      const size = new THREE.Vector3();
      box.getCenter(center);
      box.getSize(size);
      const maxDim = Math.max(size.x, size.y, size.z, 0.5);
      const dist = maxDim * 2.05;
      thumbCam.position.set(center.x, center.y + maxDim * 0.22, center.z + dist);
      thumbCam.lookAt(center);
      thumbRenderer.render(thumbScene, thumbCam);
      const url = thumbRenderer.domElement.toDataURL("image/png");
      thumbScene.remove(built.root);
      sharedMat.color.setHex(prevColor);
      THUMB_CACHE.set(speciesId, url);
      return url;
    } catch (err) {
      return "";
    }
  }

  FC.createPokeballMesh = createPokeballMesh;
  FC.createPokemonSystem = createPokemonSystem;
  FC.renderPokemonThumb = renderPokemonThumb;
})();
