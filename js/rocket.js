/* Team Rocket Hideout NPCs (Jessie & James) and humorous motto interactions.
 * Strictly localized to the hidden Team Rocket Hideout annex inside the Conservation Park.
 */
(function () {
  const FC = (window.FC = window.FC || {});

  function addBox(buf, cx, cy, cz, sx, sy, sz, hex) {
    const r = ((hex >> 16) & 255) / 255;
    const g = ((hex >> 8) & 255) / 255;
    const b = (hex & 255) / 255;
    const hx = sx * 0.5;
    const hy = sy * 0.5;
    const hz = sz * 0.5;
    const faces = [
      { n: [1, 0, 0], shade: 0.86, v: [[hx, -hy, hz], [hx, -hy, -hz], [hx, hy, -hz], [hx, hy, hz]] },
      { n: [-1, 0, 0], shade: 0.82, v: [[-hx, -hy, -hz], [-hx, -hy, hz], [-hx, hy, hz], [-hx, hy, -hz]] },
      { n: [0, 1, 0], shade: 1.0, v: [[-hx, hy, hz], [hx, hy, hz], [hx, hy, -hz], [-hx, hy, -hz]] },
      { n: [0, -1, 0], shade: 0.64, v: [[-hx, -hy, -hz], [hx, -hy, -hz], [hx, -hy, hz], [-hx, -hy, hz]] },
      { n: [0, 0, 1], shade: 0.94, v: [[-hx, -hy, hz], [hx, -hy, hz], [hx, hy, hz], [-hx, hy, hz]] },
      { n: [0, 0, -1], shade: 0.78, v: [[hx, -hy, -hz], [-hx, -hy, -hz], [-hx, hy, -hz], [hx, hy, -hz]] },
    ];
    for (let f = 0; f < 6; f++) {
      const face = faces[f];
      const base = buf.pos.length / 3;
      const cr = r * face.shade;
      const cg = g * face.shade;
      const cb = b * face.shade;
      for (let i = 0; i < 4; i++) {
        buf.pos.push(cx + face.v[i][0], cy + face.v[i][1], cz + face.v[i][2]);
        buf.col.push(cr, cg, cb);
      }
      buf.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
    }
  }

  function buildGeo(fn) {
    const buf = { pos: [], col: [], idx: [] };
    fn(buf);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(buf.pos, 3));
    geo.setAttribute("color", new THREE.Float32BufferAttribute(buf.col, 3));
    geo.setIndex(buf.idx);
    geo.computeBoundingSphere();
    return geo;
  }

  // Draws a crisp red 'R' pixel emblem on the chest of a Team Rocket uniform
  function addChestR(b, y, z) {
    const RED = 0xe0202c;
    // Vertical stem
    addBox(b, -0.07, y, z, 0.045, 0.22, 0.02, RED);
    // Top bar & loop
    addBox(b, 0.0, y + 0.09, z, 0.14, 0.04, 0.02, RED);
    addBox(b, 0.06, y + 0.045, z, 0.04, 0.09, 0.02, RED);
    addBox(b, 0.0, y, z, 0.14, 0.04, 0.02, RED);
    // Diagonal leg
    addBox(b, 0.04, y - 0.06, z, 0.05, 0.1, 0.02, RED);
    addBox(b, 0.075, y - 0.09, z, 0.045, 0.05, 0.02, RED);
  }

  function buildCharacter(isJessie, mat) {
    const SKIN = 0xf8d4b4;
    const WHT = 0xf6f6fa;
    const BLK = 0x1e2028;
    const HAIR = isJessie ? 0xc82464 : 0x7c86d8;
    const HAIR2 = isJessie ? 0x9e184c : 0x5c66b8;
    const EYE = isJessie ? 0x2c78d8 : 0x2c9c58;
    const RED = 0xe02430;
    const GRN = 0x348838;

    const root = new THREE.Group();
    const parts = {};

    function part(name, pivot, geo, parent) {
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(pivot[0], pivot[1], pivot[2]);
      if (parent && parts[parent]) parts[parent].mesh.add(mesh);
      else root.add(mesh);
      parts[name] = { mesh: mesh, baseY: pivot[1] };
    }

    // Torso (iconic white Team Rocket uniform with red 'R')
    part(
      "body",
      [0, 0.92, 0],
      buildGeo(function (b) {
        if (isJessie) {
          // Cropped white Team Rocket top, dark midriff, white mini-skirt
          addBox(b, 0, 0.12, 0, 0.44, 0.34, 0.24, WHT);
          addBox(b, 0, -0.09, 0, 0.38, 0.12, 0.21, BLK);
          addBox(b, 0, -0.24, 0, 0.46, 0.22, 0.26, WHT);
          addChestR(b, 0.12, 0.128);
        } else {
          // Crisp white Team Rocket tunic + dark belt
          addBox(b, 0, 0.04, 0, 0.46, 0.56, 0.25, WHT);
          addBox(b, 0, -0.18, 0, 0.47, 0.08, 0.26, BLK);
          addChestR(b, 0.11, 0.132);
        }
      })
    );

    // Head + iconic hairstyles
    part(
      "head",
      [0, 1.32, 0],
      buildGeo(function (b) {
        addBox(b, 0, 0.18, 0, 0.38, 0.36, 0.36, SKIN);
        // Eyes & brows
        addBox(b, -0.09, 0.18, 0.185, 0.075, 0.08, 0.02, 0xffffff);
        addBox(b, 0.09, 0.18, 0.185, 0.075, 0.08, 0.02, 0xffffff);
        addBox(b, -0.09, 0.18, 0.195, 0.04, 0.055, 0.015, EYE);
        addBox(b, 0.09, 0.18, 0.195, 0.04, 0.055, 0.015, EYE);
        addBox(b, 0, 0.07, 0.185, 0.11, 0.03, 0.02, isJessie ? 0xd83c58 : 0xb86c58);

        if (isJessie) {
          // Jessie's unmistakable sweeping magenta-red hair & curved back plume!
          addBox(b, 0, 0.37, -0.02, 0.42, 0.12, 0.42, HAIR);
          addBox(b, -0.2, 0.2, -0.04, 0.08, 0.36, 0.36, HAIR);
          addBox(b, 0.2, 0.2, -0.04, 0.08, 0.36, 0.36, HAIR);
          addBox(b, 0, 0.14, -0.24, 0.38, 0.42, 0.16, HAIR);
          // Sweeping arched side/back ponytail
          addBox(b, 0.12, -0.14, -0.34, 0.26, 0.34, 0.18, HAIR2);
          addBox(b, 0.24, -0.26, -0.24, 0.24, 0.22, 0.16, HAIR);
          // Green earrings
          addBox(b, -0.21, 0.09, 0.04, 0.05, 0.06, 0.05, 0x38d868);
          addBox(b, 0.21, 0.09, 0.04, 0.05, 0.06, 0.05, 0x38d868);
        } else {
          // James's periwinkle-lavender hair with dramatic parted bangs!
          addBox(b, 0, 0.37, -0.02, 0.43, 0.12, 0.42, HAIR);
          addBox(b, -0.2, 0.2, -0.02, 0.09, 0.34, 0.38, HAIR);
          addBox(b, 0.2, 0.2, -0.02, 0.09, 0.34, 0.38, HAIR);
          addBox(b, 0, 0.16, -0.22, 0.4, 0.38, 0.12, HAIR2);
          // Parted front bangs
          addBox(b, -0.14, 0.28, 0.19, 0.16, 0.12, 0.06, HAIR);
          addBox(b, 0.14, 0.28, 0.19, 0.16, 0.12, 0.06, HAIR);
        }
      })
    );

    // Arms (white upper sleeve + iconic long black Team Rocket gloves)
    part(
      "armL",
      [-0.31, 1.18, 0],
      buildGeo(function (b) {
        addBox(b, 0, -0.12, 0, 0.15, 0.24, 0.15, WHT);
        addBox(b, 0, -0.36, 0, 0.14, 0.28, 0.14, BLK);
      })
    );
    part(
      "armR",
      [0.31, 1.18, 0],
      buildGeo(function (b) {
        addBox(b, 0, -0.12, 0, 0.15, 0.24, 0.15, WHT);
        addBox(b, 0, -0.36, 0, 0.14, 0.28, 0.14, BLK);
        if (!isJessie) {
          // James's iconic red rose held in his right hand!
          addBox(b, 0, -0.44, 0.16, 0.035, 0.035, 0.26, GRN);
          addBox(b, 0, -0.42, 0.31, 0.11, 0.11, 0.1, RED);
        }
      })
    );

    // Legs (tall black Team Rocket boots)
    const legGeo = buildGeo(function (b) {
      addBox(b, 0, -0.14, 0, 0.17, 0.28, 0.17, isJessie ? SKIN : WHT);
      addBox(b, 0, -0.42, 0.02, 0.18, 0.34, 0.2, BLK);
    });
    part("legL", [-0.12, 0.6, 0], legGeo);
    part("legR", [0.12, 0.6, 0], legGeo);

    return { root: root, parts: parts };
  }

  function makeBubbleMesh() {
    const canvas = document.createElement("canvas");
    canvas.width = 512;
    canvas.height = 112;
    const ctx = canvas.getContext("2d");
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, fog: true });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(3.5, 0.78), mat);
    mesh.visible = false;
    mesh.renderOrder = 4;

    function setText(speaker, line, accent) {
      ctx.clearRect(0, 0, 512, 112);
      // Rounded comic speech bubble
      ctx.fillStyle = "rgba(24, 24, 34, 0.88)";
      ctx.fillRect(8, 8, 496, 92);
      ctx.strokeStyle = accent || "#e02430";
      ctx.lineWidth = 6;
      ctx.strokeRect(8, 8, 496, 92);
      ctx.fillStyle = accent || "#ff5a64";
      ctx.font = "bold 22px 'Trebuchet MS', 'Segoe UI', sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(speaker, 256, 33);
      ctx.fillStyle = "#ffffff";
      ctx.font = "bold 25px 'Trebuchet MS', 'Segoe UI', sans-serif";
      ctx.fillText(line, 256, 70);
      tex.needsUpdate = true;
    }

    return { mesh: mesh, mat: mat, setText: setText };
  }

  function createTeamRocketSystem(world, scene) {
    const park = FC.PARK;
    const hideout = park && park.rocketHideout;
    if (!hideout) return null;

    const mat = new THREE.MeshBasicMaterial({ vertexColors: true, fog: true });
    const shadowGeo = new THREE.CircleGeometry(0.45, 12);
    shadowGeo.rotateX(-Math.PI / 2);
    const shadowMat = new THREE.MeshBasicMaterial({ color: 0x101812, transparent: true, opacity: 0.28, depthWrite: false, fog: true });

    const jessieModel = buildCharacter(true, mat);
    const jamesModel = buildCharacter(false, mat);

    const chars = [
      {
        id: "jessie",
        name: "Jessie",
        accent: "#e84488",
        root: jessieModel.root,
        parts: jessieModel.parts,
        shadow: new THREE.Mesh(shadowGeo, shadowMat),
        x: hideout.cx - 1.2,
        y: hideout.y,
        z: hideout.cz - 1.5,
        yaw: 0.4,
        targetYaw: 0.4,
        state: "idle",
        timer: 1.8,
        phase: 0,
        poseTimer: 0,
      },
      {
        id: "james",
        name: "James",
        accent: "#7c86f4",
        root: jamesModel.root,
        parts: jamesModel.parts,
        shadow: new THREE.Mesh(shadowGeo, shadowMat),
        x: hideout.cx + 1.2,
        y: hideout.y,
        z: hideout.cz + 1.5,
        yaw: -2.4,
        targetYaw: -2.4,
        state: "idle",
        timer: 2.2,
        phase: 1.7,
        poseTimer: 0,
      },
    ];

    for (let i = 0; i < chars.length; i++) {
      const c = chars[i];
      c.root.position.set(c.x, c.y, c.z);
      c.shadow.position.set(c.x, c.y + 0.025, c.z);
      scene.add(c.root);
      scene.add(c.shadow);
    }

    // Humorous Team Rocket motto & banter scripts
    const SCRIPTS = [
      [
        { who: "jessie", text: "¡Prepárense para los problemas!", dur: 2.7 },
        { who: "james", text: "¡Y más vale que teman!", dur: 2.5 },
        { who: "meowth", text: "¡Meowth, así es!", dur: 2.4 },
        { who: "wobbuffet", text: "¡Woooobbuffet!", dur: 2.2 },
      ],
      [
        { who: "james", text: "¡Mi rosa luce fabulosa hoy!", dur: 2.6 },
        { who: "jessie", text: "¡James, concéntrate en el plan!", dur: 2.8 },
        { who: "meowth", text: "¡A mí nadie me escucha aquí!", dur: 2.5 },
      ],
      [
        { who: "jessie", text: "¡Este parque tiene Pokémon raros!", dur: 2.7 },
        { who: "james", text: "¡Esta vez nada puede salir mal!", dur: 2.6 },
        { who: "wobbuffet", text: "¡Wobbuffet!", dur: 2.1 },
      ],
    ];

    const bubble = makeBubbleMesh();
    scene.add(bubble.mesh);
    let scriptIdx = 0;
    let lineIdx = -1;
    let lineTimer = 2.0;

    function wrapAngle(a) {
      while (a > Math.PI) a -= Math.PI * 2;
      while (a < -Math.PI) a += Math.PI * 2;
      return a;
    }

    function update(dt, playerPos, camera, pokemonSystem) {
      const dxp = playerPos.x - hideout.cx;
      const dzp = playerPos.z - hideout.cz;
      const dist2 = dxp * dxp + dzp * dzp;
      const nearby = dist2 < 68 * 68;
      for (let i = 0; i < chars.length; i++) {
        chars[i].root.visible = nearby;
        chars[i].shadow.visible = nearby;
      }
      if (!nearby) {
        bubble.mesh.visible = false;
        return;
      }

      // Find Team Rocket's Meowth & Wobbuffet if spawned nearby
      let meowthMon = null;
      let wobMon = null;
      if (pokemonSystem && pokemonSystem.list) {
        for (let i = 0; i < pokemonSystem.list.length; i++) {
          const m = pokemonSystem.list[i];
          if (m.parkHabitat !== hideout) continue;
          if (m.id === "meowth") meowthMon = m;
          else if (m.id === "p202") wobMon = m;
        }
      }

      // Update Jessie & James patrol & dramatic poses inside the hideout yard
      for (let i = 0; i < chars.length; i++) {
        const c = chars[i];
        c.timer -= dt;
        if (c.poseTimer > 0) c.poseTimer = Math.max(0, c.poseTimer - dt);

        if (c.timer <= 0) {
          if (c.state === "idle") {
            c.state = "walk";
            c.targetYaw = Math.random() * Math.PI * 2;
            c.timer = 1.8 + Math.random() * 2.4;
          } else {
            c.state = "idle";
            c.timer = 1.6 + Math.random() * 2.6;
            // Face partner, Meowth, or the player!
            const other = chars[1 - i];
            const target = dist2 < 144 && Math.random() < 0.45 ? playerPos : meowthMon && Math.random() < 0.45 ? meowthMon : other;
            c.targetYaw = Math.atan2(target.x - c.x, target.z - c.z);
          }
        }

        // Keep gently inside the Team Rocket outdoor yard
        if (c.x < hideout.yardMinX + 1.2 || c.x > hideout.yardMaxX - 1.2 || c.z < hideout.yardMinZ + 1.2 || c.z > hideout.yardMaxZ - 1.2) {
          c.targetYaw = Math.atan2(hideout.cx - c.x, hideout.cz - c.z);
        }

        const diff = wrapAngle(c.targetYaw - c.yaw);
        c.yaw += diff * Math.min(1, dt * 6);

        const walking = c.state === "walk" && c.poseTimer <= 0;
        if (walking) {
          const spd = 1.65;
          const nx = c.x + Math.sin(c.yaw) * spd * dt;
          const nz = c.z + Math.cos(c.yaw) * spd * dt;
          const margin = 0.32;
          const clear =
            !FC.isSolid(world.get(Math.floor(nx - margin), hideout.y, Math.floor(nz - margin))) &&
            !FC.isSolid(world.get(Math.floor(nx + margin), hideout.y, Math.floor(nz + margin))) &&
            !FC.isSolid(world.get(Math.floor(nx - margin), hideout.y, Math.floor(nz + margin))) &&
            !FC.isSolid(world.get(Math.floor(nx + margin), hideout.y, Math.floor(nz - margin))) &&
            !FC.isSolid(world.get(Math.floor(nx), hideout.y + 1, Math.floor(nz))) &&
            FC.isSolid(world.get(Math.floor(nx), hideout.y - 1, Math.floor(nz)));
          if (clear) {
            c.x = nx;
            c.z = nz;
          } else {
            c.targetYaw = c.yaw + Math.PI * 0.7;
          }
        }

        c.phase += dt * (walking ? 7.5 : 3.0);
        const swing = walking ? Math.sin(c.phase) * 0.55 : 0;
        const p = c.parts;
        p.legL.mesh.rotation.x = swing;
        p.legR.mesh.rotation.x = -swing;
        if (c.poseTimer > 0) {
          // Dramatic Team Rocket motto pose!
          p.armL.mesh.rotation.x = -0.95 + Math.sin(c.phase * 1.4) * 0.14;
          p.armR.mesh.rotation.x = -1.35 + Math.cos(c.phase * 1.4) * 0.14;
          p.head.mesh.rotation.y = Math.sin(c.phase) * 0.15;
        } else {
          p.armL.mesh.rotation.x = -swing * 0.7;
          p.armR.mesh.rotation.x = c.id === "james" ? -0.55 + swing * 0.25 : swing * 0.7;
          p.head.mesh.rotation.y = Math.sin(c.phase * 0.55) * 0.16;
        }
        c.root.position.set(c.x, hideout.y + (walking ? Math.abs(Math.sin(c.phase)) * 0.04 : 0), c.z);
        c.root.rotation.y = c.yaw;
        c.shadow.position.set(c.x, hideout.y + 0.025, c.z);
      }

      // Humorous Team Rocket motto / banter speech bubbles when player is within 26 blocks
      if (dist2 < 26 * 26) {
        lineTimer -= dt;
        const script = SCRIPTS[scriptIdx];
        if (lineTimer <= 0) {
          lineIdx++;
          // Skip Meowth/Wobbuffet lines cleanly if they aren't currently in the yard (e.g. just caught)
          while (
            lineIdx < script.length &&
            ((script[lineIdx].who === "meowth" && !meowthMon) || (script[lineIdx].who === "wobbuffet" && !wobMon))
          ) {
            lineIdx++;
          }
          if (lineIdx >= script.length) {
            lineIdx = -1;
            scriptIdx = (scriptIdx + 1) % SCRIPTS.length;
            lineTimer = 4.5;
            bubble.mesh.visible = false;
          } else {
            const entry = script[lineIdx];
            lineTimer = entry.dur;
            const speakerLabel =
              entry.who === "jessie" ? "Jessie" : entry.who === "james" ? "James" : entry.who === "meowth" ? "Meowth" : "Wobbuffet";
            const accent =
              entry.who === "jessie" ? "#e84488" : entry.who === "james" ? "#7c86f4" : entry.who === "meowth" ? "#ffd23f" : "#4ca8e8";
            bubble.setText(speakerLabel, entry.text, accent);
            bubble.mesh.visible = true;
            if (entry.who === "jessie") {
              chars[0].poseTimer = entry.dur;
              chars[0].targetYaw = Math.atan2(playerPos.x - chars[0].x, playerPos.z - chars[0].z);
            } else if (entry.who === "james") {
              chars[1].poseTimer = entry.dur;
              chars[1].targetYaw = Math.atan2(playerPos.x - chars[1].x, playerPos.z - chars[1].z);
            }
          }
        }
        if (lineIdx >= 0 && bubble.mesh.visible) {
          const entry = script[lineIdx];
          let anchor = chars[0];
          let yOff = 2.4;
          if (entry.who === "james") anchor = chars[1];
          else if (entry.who === "meowth" && meowthMon) {
            anchor = meowthMon;
            yOff = 1.7;
          } else if (entry.who === "wobbuffet" && wobMon) {
            anchor = wobMon;
            yOff = 1.9;
          }
          bubble.mesh.position.set(anchor.x, anchor.y + yOff, anchor.z);
          if (camera) bubble.mesh.quaternion.copy(camera.quaternion);
        }
      } else {
        bubble.mesh.visible = false;
      }
    }

    function setSkyTint(color) {
      mat.color.copy(color);
    }

    return {
      chars: chars,
      update: update,
      setSkyTint: setSkyTint,
    };
  }

  FC.createTeamRocketSystem = createTeamRocketSystem;
})();
