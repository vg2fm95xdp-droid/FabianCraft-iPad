/* Expanded Pokémon Wildlife Conservation Park (96x96 miniature national park & recreation reserve):
 * - 8 expanded themed Pokémon habitats with enrichment/activity areas & unique shelters
 * - Pokémon Water Park (deep lagoon, shallow splash pool, water slide, waterfall, fountain & bridge)
 * - Children's Playground (voxel slide, swing set, seesaw, climbing gym, playhouse & picnic area)
 * - Visitor Welcome Center, Souvenir Shop, Central Fountain & Elevated Scenic Observation Deck
 * - Preserved hidden Team Rocket Hideout annex behind the Ghost Zone
 * Stamped deterministically before player edits so player builds are always preserved.
 */
(function () {
  const FC = (window.FC = window.FC || {});

  // Expanded 96x96 sanctuary nestled naturally inside the infinite open world
  const HALF = 48;

  function initPark(world) {
    if (FC.PARK) return FC.PARK;
    const sp = world.findSpawn();
    const baseX = Math.round(sp.x);
    const baseZ = Math.round(sp.z);
    let bestX = baseX + 64;
    let bestZ = baseZ - 16;
    let bestScore = -1e9;

    const candidates = [
      [68, 0], [-68, 0], [0, 68], [0, -68],
      [58, 44], [58, -44], [-58, 44], [-58, -44],
      [76, 20], [-76, 20], [20, 76], [20, -76],
    ];
    for (let i = 0; i < candidates.length; i++) {
      const cx = baseX + candidates[i][0];
      const cz = baseZ + candidates[i][1];
      const info = world.columnInfo(cx, cz);
      if (info.h < FC.WATER_LEVEL + 2 || info.h > 64) continue;
      let waterCount = 0;
      let maxDiff = 0;
      for (let dz = -36; dz <= 36; dz += 18) {
        for (let dx = -36; dx <= 36; dx += 18) {
          const s = world.columnInfo(cx + dx, cz + dz);
          if (s.h < FC.WATER_LEVEL) waterCount++;
          const d = Math.abs(s.h - info.h);
          if (d > maxDiff) maxDiff = d;
        }
      }
      const score = 40 - waterCount * 5 - maxDiff * 1.4 + (info.top === "grass" ? 12 : 0);
      if (score > bestScore) {
        bestScore = score;
        bestX = cx;
        bestZ = cz;
      }
    }

    const centerInfo = world.columnInfo(bestX, bestZ);
    const groundY = Math.max(FC.WATER_LEVEL + 2, Math.min(58, centerInfo.h));

    // 8 expanded themed habitats with rich species pools, rare visitors, and time/weather preferences
    const habitats = [
      {
        id: "electric",
        title: "Electric Zone",
        icon: "⚡",
        accent: "#f7d02c",
        minX: -44, maxX: -18, minZ: -44, maxZ: -18,
        cap: 2,
        species: ["pikachu", "p26", "jolteon", "magnemite", "p82", "voltorb", "electrode", "p125"],
        nightSpecies: ["magnemite", "p82", "p125", "electrode"],
        rainSpecies: ["pikachu", "p26", "jolteon", "p125"],
        rareSpecies: ["p145"], // Zapdos
        flying: false,
        aquatic: false,
      },
      {
        id: "grass",
        title: "Grass Zone",
        icon: "🌿",
        accent: "#58c454",
        minX: -12, maxX: 12, minZ: -44, maxZ: -18,
        cap: 2,
        species: ["bulbasaur", "p2", "venusaur", "oddish", "caterpie", "p103", "p114", "p152", "p252"],
        nightSpecies: ["oddish", "p114", "venusaur", "p123"],
        rainSpecies: ["bulbasaur", "p2", "oddish", "p152", "p252"],
        rareSpecies: ["p123", "p212"], // Scyther, Scizor
        flying: false,
        aquatic: false,
      },
      {
        id: "water",
        title: "Water Park & Lagoon",
        icon: "🌊",
        accent: "#38b6f0",
        minX: 18, maxX: 44, minZ: -44, maxZ: -18,
        cap: 3,
        species: ["squirtle", "p8", "blastoise", "vaporeon", "staryu", "starmie", "magikarp", "poliwag", "horsea", "p183", "p194", "p258", "p393"],
        nightSpecies: ["starmie", "staryu", "tentacool", "p90", "p91", "gyarados"],
        rainSpecies: ["squirtle", "p8", "vaporeon", "p183", "p194", "p258", "p393", "gyarados"],
        rareSpecies: ["gyarados", "lapras", "blastoise"],
        flying: false,
        aquatic: true,
      },
      {
        id: "fire",
        title: "Fire Zone",
        icon: "🔥",
        accent: "#f27935",
        minX: -44, maxX: -18, minZ: -12, maxZ: 12,
        cap: 2,
        species: ["charmander", "p5", "charizard", "vulpix", "p38", "flareon", "p59", "p126", "p155", "p255"],
        nightSpecies: ["p38", "p59", "p126", "p229", "charizard"],
        rainSpecies: ["charmander", "p5", "flareon", "p155"],
        rareSpecies: ["p146", "charizard", "p59"], // Moltres, Charizard, Arcanine
        flying: false,
        aquatic: false,
      },
      {
        id: "flying",
        title: "Flying Zone",
        icon: "🪽",
        accent: "#7ec8f4",
        minX: 18, maxX: 44, minZ: -12, maxZ: 12,
        cap: 2,
        species: ["pidgey", "p17", "p18", "p12", "p142", "p269", "dragonite"],
        nightSpecies: ["p142", "p269", "dragonite", "p249"],
        rainSpecies: ["p18", "p144", "p145", "dragonite"],
        rareSpecies: ["p145", "p249", "p250", "p384"], // Zapdos, Lugia, Ho-Oh, Rayquaza
        flying: true,
        aquatic: false,
      },
      {
        id: "rock",
        title: "Rock/Ground Zone",
        icon: "🪨",
        accent: "#b89668",
        minX: -44, maxX: -18, minZ: 18, maxZ: 44,
        cap: 2,
        species: ["geodude", "onix", "cubone", "diglett", "p51", "p112", "p141", "p248"],
        nightSpecies: ["onix", "cubone", "p141", "p248"],
        rainSpecies: ["diglett", "p51", "p112", "p141"],
        rareSpecies: ["p248", "p445", "p376"], // Tyranitar, Garchomp, Metagross
        flying: false,
        aquatic: false,
      },
      {
        id: "ice",
        title: "Ice Zone",
        icon: "❄️",
        accent: "#8ee8ff",
        minX: 5, maxX: 15, minZ: 18, maxZ: 36,
        cap: 2,
        species: ["lapras", "p471", "p124", "p91", "p393"],
        nightSpecies: ["p471", "p124", "p144"],
        rainSpecies: ["lapras", "p471", "p393"],
        rareSpecies: ["p144"], // Articuno
        flying: false,
        aquatic: false,
      },
      {
        id: "ghost",
        title: "Ghost Zone",
        icon: "👻",
        accent: "#8e6ec4",
        minX: 18, maxX: 44, minZ: 18, maxZ: 44,
        cap: 2,
        species: ["gengar", "haunter", "gastly", "umbreon", "espeon", "p229", "p89"],
        nightSpecies: ["gengar", "haunter", "gastly", "umbreon", "p229", "mewtwo"],
        rainSpecies: ["gengar", "haunter", "p88", "p89"],
        rareSpecies: ["mew", "mewtwo", "p282"], // Mew, Mewtwo, Gardevoir
        flying: false,
        aquatic: false,
      },
      {
        id: "playground",
        title: "Kids Playground",
        icon: "🛝",
        accent: "#f4789c",
        minX: -15, maxX: -5, minZ: 18, maxZ: 36,
        cap: 2,
        species: ["eevee", "jigglypuff", "p35", "p175", "p209", "p113", "p122", "snorlax"],
        nightSpecies: ["jigglypuff", "p35", "snorlax", "p122"],
        rainSpecies: ["p175", "p183", "p113", "eevee"],
        rareSpecies: ["p113", "p448", "mew"], // Chansey, Lucario, Mew
        flying: false,
        aquatic: false,
      },
    ];

    for (let i = 0; i < habitats.length; i++) {
      const h = habitats[i];
      h.wMinX = bestX + h.minX;
      h.wMaxX = bestX + h.maxX;
      h.wMinZ = bestZ + h.minZ;
      h.wMaxZ = bestZ + h.maxZ;
      h.cx = Math.round((h.wMinX + h.wMaxX) * 0.5);
      h.cz = Math.round((h.wMinZ + h.wMaxZ) * 0.5);
      h.y = groundY;
    }

    // Preserved secret Team Rocket Hideout annex tucked behind the Ghost Zone (rx = 49..66, rz = 22..38)
    const rocketHideout = {
      id: "team_rocket",
      title: "Team Rocket Hideout",
      minX: 49, maxX: 66, minZ: 22, maxZ: 38,
      wMinX: bestX + 49, wMaxX: bestX + 66,
      wMinZ: bestZ + 22, wMaxZ: bestZ + 38,
      yardMinX: bestX + 50, yardMaxX: bestX + 58,
      yardMinZ: bestZ + 24, yardMaxZ: bestZ + 36,
      cx: bestX + 54,
      cz: bestZ + 30,
      cabinX: bestX + 62,
      cabinZ: bestZ + 30,
      y: groundY,
      species: ["meowth", "p202", "p23", "p24", "p109", "p110", "p71", "p331", "p336", "p269"],
    };

    FC.PARK = {
      cx: bestX,
      cz: bestZ,
      y: groundY,
      half: HALF,
      minX: bestX - HALF,
      maxX: bestX + HALF,
      minZ: bestZ - HALF,
      maxZ: bestZ + HALF,
      entranceX: bestX,
      entranceZ: bestZ + HALF,
      habitats: habitats,
      rocketHideout: rocketHideout,
    };
    return FC.PARK;
  }

  function createChunkWriter(blocks, x0, z0, idxFn) {
    const CS = FC.CS;
    const H = FC.HEIGHT;
    return function setB(wx, wy, wz, id) {
      const lx = wx - x0;
      const lz = wz - z0;
      if (lx < 0 || lz < 0 || lx >= CS || lz >= CS || wy < 1 || wy >= H - 1) return;
      blocks[idxFn(lx, wy, lz)] = id;
    };
  }

  function fillBox(setB, x0, y0, z0, x1, y1, z1, id) {
    for (let y = y0; y <= y1; y++) {
      for (let z = z0; z <= z1; z++) {
        for (let x = x0; x <= x1; x++) {
          setB(x, y, z, id);
        }
      }
    }
  }

  function buildShelter(setB, cx, y, cz, wallMat, roofMat, cornerMat, floorMat, doorSide, interiorBed) {
    const x0 = cx - 2;
    const x1 = cx + 2;
    const z0 = cz - 2;
    const z1 = cz + 2;
    fillBox(setB, x0, y - 1, z0, x1, y - 1, z1, floorMat);
    fillBox(setB, x0, y, z0, x1, y + 4, z1, FC.AIR);
    for (let dy = 0; dy <= 2; dy++) {
      for (let x = x0; x <= x1; x++) {
        setB(x, y + dy, z0, x === x0 || x === x1 ? cornerMat : wallMat);
        setB(x, y + dy, z1, x === x0 || x === x1 ? cornerMat : wallMat);
      }
      for (let z = z0 + 1; z < z1; z++) {
        setB(x0, y + dy, z, wallMat);
        setB(x1, y + dy, z, wallMat);
      }
    }
    if (doorSide !== "south") setB(cx, y + 1, z1, FC.WINDOW_X);
    if (doorSide !== "north") setB(cx, y + 1, z0, FC.WINDOW_X);
    if (doorSide !== "west") setB(x0, y + 1, cz, FC.WINDOW_Z);
    if (doorSide !== "east") setB(x1, y + 1, cz, FC.WINDOW_Z);

    if (doorSide === "south") {
      setB(cx, y, z1, FC.DOOR_X_CLOSED);
      setB(cx, y + 1, z1, FC.AIR);
    } else if (doorSide === "north") {
      setB(cx, y, z0, FC.DOOR_X_CLOSED);
      setB(cx, y + 1, z0, FC.AIR);
    } else if (doorSide === "west") {
      setB(x0, y, cz, FC.DOOR_Z_CLOSED);
      setB(x0, y + 1, cz, FC.AIR);
    } else {
      setB(x1, y, cz, FC.DOOR_Z_CLOSED);
      setB(x1, y + 1, cz, FC.AIR);
    }

    fillBox(setB, x0 - 1, y + 3, z0 - 1, x1 + 1, y + 3, z1 + 1, roofMat);
    fillBox(setB, x0, y + 4, z0, x1, y + 4, z1, roofMat);

    if (interiorBed) {
      setB(x0 + 1, y, z0 + 1, FC.BED);
      setB(x1 - 1, y, z0 + 1, FC.BOOKSHELF);
    }
  }

  function buildTree(setB, tx, y, tz, logMat, leafMat, tall) {
    const h = tall ? 6 : 4;
    for (let i = 0; i < h; i++) setB(tx, y + i, tz, logMat);
    const top = y + h;
    for (let dy = -1; dy <= 1; dy++) {
      const r = dy === 1 ? 1 : 2;
      for (let dz = -r; dz <= r; dz++) {
        for (let dx = -r; dx <= r; dx++) {
          if (Math.abs(dx) === r && Math.abs(dz) === r && dy >= 0) continue;
          if (dx === 0 && dz === 0 && dy < 0) continue;
          setB(tx + dx, top + dy, tz + dz, leafMat);
        }
      }
    }
  }

  function stampPark(blocks, cx, cz, idxFn) {
    const park = FC.PARK;
    if (!park) return;
    const CS = FC.CS;
    const x0 = cx * CS;
    const z0 = cz * CS;
    const x1 = x0 + CS - 1;
    const z1 = z0 + CS - 1;

    // Fast AABB reject for chunks outside the 96x96 conservation park (+12 south forecourt, +22 east Rocket Hideout)
    if (x1 < park.minX - 4 || x0 > park.maxX + 22 || z1 < park.minZ - 4 || z0 > park.maxZ + 12) {
      return;
    }

    const setB = createChunkWriter(blocks, x0, z0, idxFn);
    const px = park.cx;
    const pz = park.cz;
    const py = park.y;

    // 1. Level the expanded 96x96 park terrace, trails, forecourt, and Team Rocket annex
    for (let lz = 0; lz < CS; lz++) {
      const wz = z0 + lz;
      const rz = wz - pz;
      if (rz < -(HALF + 3) || rz > HALF + 11) continue;
      for (let lx = 0; lx < CS; lx++) {
        const wx = x0 + lx;
        const rx = wx - px;
        if (rx < -(HALF + 3) || rx > HALF + 21) continue;

        // Hidden Team Rocket Hideout annex tucked behind the Ghost Zone (rx = 49..66, rz = 22..38)
        const inRocket = rx >= 49 && rx <= 66 && rz >= 22 && rz <= 38;
        const inRocketBlend = !inRocket && rx >= 49 && rx <= 69 && rz >= 19 && rz <= 41;
        if (inRocket) {
          for (let y = Math.max(2, py - 8); y < py - 1; y++) setB(wx, y, wz, FC.STONE);
          const isTrail = rx <= 59 && rz >= 29 && rz <= 31;
          const surf = isTrail
            ? ((wx + wz) % 2 === 0 ? FC.VOLCANIC : FC.GRAVEL)
            : ((wx * 3 + wz) % 4 === 0 ? FC.VOLCANIC : (wx + wz) % 3 === 0 ? FC.GRAVEL : FC.DIRT);
          setB(wx, py - 1, wz, surf);
          for (let y = py; y <= Math.min(FC.HEIGHT - 2, py + 16); y++) setB(wx, y, wz, FC.AIR);
          const onRocketEdge = rx === 66 || rz === 22 || rz === 38 || (rx === 49 && !(rz >= 29 && rz <= 31));
          if (onRocketEdge) {
            setB(wx, py, wz, (wx + wz) % 3 === 0 ? FC.STEEL : FC.VOLCANIC);
            if ((wx + wz) % 6 === 0) setB(wx, py + 1, wz, FC.STEEL);
          }
          continue;
        }
        if (inRocketBlend) {
          const dX = rx > 66 ? rx - 66 : 0;
          const dZ = rz < 22 ? 22 - rz : rz > 38 ? rz - 38 : 0;
          const drop = Math.max(dX, dZ);
          for (let y = Math.max(2, py - 6); y < py - drop; y++) {
            setB(wx, y, wz, y === py - drop - 1 ? FC.GRASS : FC.DIRT);
          }
          continue;
        }

        if (rx > HALF + 3) continue;

        const edgeDist = Math.max(Math.abs(rx), Math.abs(rz));
        const inForecourt = rz > HALF && rz <= HALF + 11 && Math.abs(rx) <= 8;
        if (inForecourt) {
          for (let y = Math.max(2, py - 6); y < py - 1; y++) {
            setB(wx, y, wz, y < py - 3 ? FC.STONE : FC.DIRT);
          }
          const isWalk = Math.abs(rx) <= 3;
          setB(wx, py - 1, wz, isWalk ? ((wx + wz) % 3 === 0 ? FC.GRAVEL : FC.SANDSTONE) : FC.GRASS);
          for (let y = py; y <= Math.min(FC.HEIGHT - 2, py + 16); y++) setB(wx, y, wz, FC.AIR);
          if (Math.abs(rx) === 5 && (rz === HALF + 3 || rz === HALF + 6 || rz === HALF + 9)) {
            setB(wx, py, wz, rz === HALF + 6 ? FC.FLOWER_Y : FC.FLOWER_R);
          }
          continue;
        }
        if (Math.abs(rz) > HALF + 3) continue;

        if (edgeDist <= HALF) {
          let surface = FC.GRASS;
          let sub = FC.DIRT;
          // Scenic wide trail loop (ring at |rx|=15 / |rz|=15 + central plaza + grand south entrance boulevard)
          const onRing =
            (Math.abs(Math.abs(rx) - 15) <= 1 && Math.abs(rz) <= 45) ||
            (Math.abs(Math.abs(rz) - 15) <= 1 && Math.abs(rx) <= 45);
          const onPlaza = Math.abs(rx) <= 11 && Math.abs(rz) <= 11;
          const onBoulevard = Math.abs(rx) <= 3 && rz >= 11 && rz <= HALF;

          if (onRing || onBoulevard) {
            surface = (wx + wz) % 3 === 0 ? FC.GRAVEL : FC.SANDSTONE;
          } else if (onPlaza) {
            surface = (Math.abs(rx) === 11 || Math.abs(rz) === 11) ? FC.COBBLE : FC.SANDSTONE;
          } else if (rx >= -44 && rx <= -18 && rz >= -12 && rz <= 12) {
            // Fire Zone volcanic ground
            surface = (wx * 3 + wz) % 5 === 0 ? FC.VOLCANIC : FC.SANDSTONE;
            sub = FC.STONE;
          } else if (rx >= -44 && rx <= -18 && rz >= 18 && rz <= 44) {
            // Rock/Ground Zone rugged stone ground
            surface = (wx + wz * 2) % 3 === 0 ? FC.COBBLE : FC.GRAVEL;
            sub = FC.STONE;
          } else if (rx >= 5 && rx <= 15 && rz >= 18 && rz <= 36) {
            // Ice Zone snowy terrain
            surface = FC.SNOW;
            sub = FC.STONE;
          } else if (rx >= -15 && rx <= -5 && rz >= 18 && rz <= 36) {
            // Children's Playground soft sand & grass court
            surface = (Math.abs(rx + 10) <= 3 && Math.abs(rz - 27) <= 5) ? FC.SAND : FC.GRASS;
          } else if (rx >= 18 && rx <= 44 && rz >= 18 && rz <= 44) {
            // Ghost Zone dark woodland ground
            surface = (wx + wz) % 4 === 0 ? FC.DIRT : FC.GRASS;
          }

          for (let y = Math.max(2, py - 8); y < py - 1; y++) {
            setB(wx, y, wz, y < py - 4 ? FC.STONE : sub);
          }
          setB(wx, py - 1, wz, surface);
          for (let y = py; y <= Math.min(FC.HEIGHT - 2, py + 18); y++) setB(wx, y, wz, FC.AIR);

          // Park perimeter rustic wooden fence (openings at south grand entrance & discreet Team Rocket gate)
          const isSouthGate = rz === HALF && Math.abs(rx) <= 4;
          const isRocketGate = rx === HALF && rz >= 29 && rz <= 31;
          if (edgeDist === HALF && !isSouthGate && !isRocketGate) {
            setB(wx, py, wz, (wx + wz) % 4 === 0 ? FC.LOG : FC.PLANKS);
          }
        } else {
          const drop = edgeDist - HALF;
          for (let y = Math.max(2, py - 6); y < py - drop; y++) {
            setB(wx, y, wz, y === py - drop - 1 ? FC.GRASS : FC.DIRT);
          }
        }
      }
    }

    // 2. Grand South Entrance Arch ("Pokémon Conservation Park")
    const ez = pz + HALF;
    fillBox(setB, px - 5, py, ez, px - 5, py + 4, ez, FC.LOG);
    fillBox(setB, px + 5, py, ez, px + 5, py + 4, ez, FC.LOG);
    fillBox(setB, px - 5, py + 4, ez, px + 5, py + 5, ez, FC.PLANKS);
    fillBox(setB, px - 6, py + 5, ez, px + 6, py + 5, ez, FC.GOLD);
    setB(px - 6, py, ez, FC.FIRE_PIT);
    setB(px + 6, py, ez, FC.FIRE_PIT);

    // 2b. Visitor Welcome Center (SW of entrance boulevard) & Pokémon Souvenir Shop (SE of entrance boulevard)
    buildShelter(setB, px - 9, py, pz + 42, FC.PLANKS, FC.COPPER, FC.LOG, FC.SANDSTONE, "east", true);
    buildShelter(setB, px + 9, py, pz + 42, FC.SANDSTONE, FC.GOLD, FC.LOG, FC.PLANKS, "west", true);
    // Shaded picnic tables & benches along the entrance promenade
    setB(px - 5, py, pz + 45, FC.PLANKS);
    setB(px + 5, py, pz + 45, FC.PLANKS);

    // 3. Central Sanctuary Plaza: Central Water Fountain, Elevated Scenic Observation Deck, Gardens & Picnic Tables
    // Ornate central water fountain (px-2..px+2, pz-2..pz+2)
    fillBox(setB, px - 3, py, pz - 3, px + 3, py, pz + 3, FC.COBBLE);
    fillBox(setB, px - 2, py, pz - 2, px + 2, py, pz + 2, FC.WATER);
    fillBox(setB, px, py, pz, px, py + 2, pz, FC.STONE);
    setB(px, py + 3, pz, FC.WATER);
    // Elevated wooden Scenic Observation Deck on the north edge of the plaza (stairs + balcony overlooking the park!)
    fillBox(setB, px - 4, py, pz - 10, px - 4, py + 3, pz - 10, FC.LOG);
    fillBox(setB, px + 4, py, pz - 10, px + 4, py + 3, pz - 10, FC.LOG);
    fillBox(setB, px - 4, py, pz - 7, px - 4, py + 3, pz - 7, FC.LOG);
    fillBox(setB, px + 4, py, pz - 7, px + 4, py + 3, pz - 7, FC.LOG);
    fillBox(setB, px - 4, py + 3, pz - 10, px + 4, py + 3, pz - 7, FC.PLANKS);
    // Stepped wooden stairs up to the observation deck (with clear headroom opening in the deck floor!)
    fillBox(setB, px - 1, py, pz - 6, px + 1, py, pz - 6, FC.PLANKS);
    fillBox(setB, px - 1, py + 1, pz - 7, px + 1, py + 1, pz - 7, FC.PLANKS);
    fillBox(setB, px - 1, py + 2, pz - 8, px + 1, py + 2, pz - 8, FC.PLANKS);
    fillBox(setB, px - 1, py + 2, pz - 7, px + 1, py + 5, pz - 7, FC.AIR);
    fillBox(setB, px - 1, py + 3, pz - 8, px + 1, py + 5, pz - 8, FC.AIR);
    // Plaza flowers, benches & warm fire pits
    setB(px - 6, py, pz - 2, FC.FLOWER_Y);
    setB(px + 6, py, pz - 2, FC.FLOWER_R);
    setB(px - 6, py, pz + 4, FC.FLOWER_B);
    setB(px + 6, py, pz + 4, FC.FLOWER_P);
    fillBox(setB, px - 8, py, pz - 1, px - 8, py, pz + 1, FC.PLANKS);
    fillBox(setB, px + 8, py, pz - 1, px + 8, py, pz + 1, FC.PLANKS);
    setB(px - 6, py, pz + 7, FC.FIRE_PIT);
    setB(px + 6, py, pz + 7, FC.FIRE_PIT);

    // 4. ⚡ EXPANDED ELECTRIC ZONE (NW: -44..-18, -44..-18) — Shelter + Energy Playground & Twin Lightning Towers
    buildShelter(setB, px - 34, py, pz - 36, FC.GOLD, FC.COPPER, FC.STEEL, FC.PLANKS, "south", true);
    fillBox(setB, px - 34, py + 5, pz - 36, px - 34, py + 8, pz - 36, FC.GOLD);
    // Twin Energy Playground Towers + overhead Copper Spark Arch for Electric Pokémon!
    fillBox(setB, px - 24, py, pz - 26, px - 24, py + 5, pz - 26, FC.STEEL);
    fillBox(setB, px - 32, py, pz - 26, px - 32, py + 5, pz - 26, FC.STEEL);
    fillBox(setB, px - 32, py + 5, pz - 26, px - 24, py + 5, pz - 26, FC.COPPER);
    setB(px - 28, py + 6, pz - 26, FC.GOLD);
    // Copper stepping pillars & wildflowers
    setB(px - 28, py, pz - 22, FC.COPPER);
    setB(px - 25, py, pz - 22, FC.GOLD);
    setB(px - 31, py, pz - 22, FC.GOLD);
    buildTree(setB, px - 40, py, pz - 24, FC.LOG, FC.LEAVES, false);
    setB(px - 22, py, pz - 34, FC.FLOWER_Y);
    setB(px - 26, py, pz - 32, FC.FLOWER_Y);

    // 5. 🌿 EXPANDED GRASS ZONE (N: -12..12, -44..-18) — Arboretum, Greenhouse & Log Obstacle Course
    buildShelter(setB, px, py, pz - 38, FC.GLASS, FC.LEAVES, FC.LOG, FC.PLANKS, "south", true);
    buildTree(setB, px - 9, py, pz - 34, FC.LOG, FC.LEAVES, true);
    buildTree(setB, px + 9, py, pz - 34, FC.LOG, FC.LEAVES, true);
    buildTree(setB, px - 8, py, pz - 23, FC.LOG, FC.LEAVES, false);
    buildTree(setB, px + 8, py, pz - 23, FC.PINE_LOG, FC.PINE_LEAVES, false);
    // Natural Wooden Log Obstacle Course & Botanical Flower Garden
    fillBox(setB, px - 4, py, pz - 26, px - 2, py, pz - 26, FC.LOG);
    fillBox(setB, px + 2, py, pz - 29, px + 4, py, pz - 29, FC.LOG);
    fillBox(setB, px - 1, py, pz - 23, px + 1, py, pz - 23, FC.LOG);
    for (let dx = -6; dx <= 6; dx += 2) {
      setB(px + dx, py, pz - 20, dx % 4 === 0 ? FC.FLOWER_R : FC.FLOWER_P);
      setB(px + dx, py, pz - 31, FC.TALLGRASS);
    }

    // 6. 🌊 POKÉMON WATER PARK & LAGOON (NE: 18..44, -44..-18)
    // Main deep aquatic lagoon (20x13, 3 blocks deep) for large Water Pokémon
    fillBox(setB, px + 21, py - 3, pz - 38, px + 40, py - 1, pz - 26, FC.WATER);
    fillBox(setB, px + 21, py - 4, pz - 38, px + 40, py - 4, pz - 26, FC.SAND);
    // Separate shallow splash pool (11x5, 1 block deep) for smaller Pokémon!
    fillBox(setB, px + 21, py - 1, pz - 23, px + 31, py - 1, pz - 19, FC.WATER);
    fillBox(setB, px + 21, py - 2, pz - 23, px + 31, py - 2, pz - 19, FC.DIAMOND);
    // Towering Pokémon Water Slide cascading into the lagoon!
    fillBox(setB, px + 34, py, pz - 42, px + 38, py + 5, pz - 40, FC.STONE);
    fillBox(setB, px + 35, py + 5, pz - 40, px + 37, py + 5, pz - 39, FC.DIAMOND);
    fillBox(setB, px + 35, py + 4, pz - 39, px + 37, py + 4, pz - 38, FC.WATER);
    fillBox(setB, px + 35, py + 3, pz - 38, px + 37, py + 3, pz - 37, FC.WATER);
    fillBox(setB, px + 35, py + 1, pz - 37, px + 37, py + 2, pz - 37, FC.WATER);
    // Natural stone waterfall cliff on north-west edge of the lagoon
    fillBox(setB, px + 23, py - 1, pz - 41, px + 27, py + 4, pz - 40, FC.STONE);
    fillBox(setB, px + 24, py, pz - 39, px + 26, py + 4, pz - 39, FC.WATER);
    // Lagoon central fountain jet & wooden observation footbridge
    fillBox(setB, px + 30, py - 3, pz - 32, px + 30, py + 1, pz - 32, FC.STONE);
    setB(px + 30, py + 2, pz - 32, FC.WATER);
    fillBox(setB, px + 20, py, pz - 30, px + 41, py, pz - 29, FC.PLANKS);
    // Lakeside Water Park Pavilion shelter
    buildShelter(setB, px + 38, py, pz - 21, FC.PLANKS, FC.DIAMOND, FC.LOG, FC.PLANKS, "west", true);

    // 7. 🔥 EXPANDED FIRE ZONE (W: -44..-18, -12..12) — Volcanic Crater, Basalt Course & Fire Shelter
    buildShelter(setB, px - 36, py, pz, FC.VOLCANIC, FC.COPPER, FC.BRONZE, FC.VOLCANIC, "east", true);
    // Miniature Volcanic Crater Mound with glowing summit fire pit!
    fillBox(setB, px - 30, py, pz - 8, px - 24, py + 1, pz - 2, FC.VOLCANIC);
    fillBox(setB, px - 29, py + 2, pz - 7, px - 25, py + 2, pz - 3, FC.VOLCANIC);
    setB(px - 27, py + 3, pz - 5, FC.FIRE_PIT);
    // Safe basalt stepping-stone activity zone & glowing braziers
    setB(px - 22, py, pz + 4, FC.FIRE_PIT);
    setB(px - 28, py, pz + 7, FC.FIRE_PIT);
    setB(px - 36, py, pz + 8, FC.FIRE_PIT);
    fillBox(setB, px - 25, py, pz + 2, px - 24, py + 1, pz + 3, FC.BRONZE);
    fillBox(setB, px - 29, py, pz + 5, px - 28, py + 1, pz + 6, FC.COPPER);

    // 8. 🪽 EXPANDED FLYING ZONE (E: 18..44, -12..12) — Tall Canopy Trees, Sky-Bridges & Observation House
    buildShelter(setB, px + 38, py, pz + 4, FC.PLANKS, FC.LOG, FC.LOG, FC.PLANKS, "west", true);
    buildTree(setB, px + 22, py, pz - 8, FC.LOG, FC.LEAVES, true);
    buildTree(setB, px + 38, py, pz - 8, FC.PINE_LOG, FC.PINE_LEAVES, true);
    buildTree(setB, px + 23, py, pz + 8, FC.PINE_LOG, FC.PINE_LEAVES, true);
    // Multi-tier elevated nesting platforms connected by an aerial sky-bridge!
    fillBox(setB, px + 24, py, pz, px + 24, py + 4, pz, FC.LOG);
    fillBox(setB, px + 23, py + 5, pz - 1, px + 25, py + 5, pz + 1, FC.PLANKS);
    fillBox(setB, px + 32, py, pz - 2, px + 32, py + 5, pz - 2, FC.LOG);
    fillBox(setB, px + 31, py + 6, pz - 3, px + 33, py + 6, pz - 1, FC.PLANKS);
    fillBox(setB, px + 26, py + 5, pz - 1, px + 30, py + 5, pz - 1, FC.PLANKS);

    // 9. 🪨 EXPANDED ROCK/GROUND ZONE (SW: -44..-18, 18..44) — Explorable Cave Tunnel, Climbing Crag & Rocky Shelter
    buildShelter(setB, px - 36, py, pz + 36, FC.COBBLE, FC.STONE, FC.BRONZE, FC.STONE, "north", true);
    // Explorable Rocky Cave Tunnel
    fillBox(setB, px - 30, py, pz + 22, px - 22, py + 4, pz + 29, FC.STONE);
    fillBox(setB, px - 29, py + 5, pz + 23, px - 23, py + 5, pz + 28, FC.COBBLE);
    fillBox(setB, px - 28, py, pz + 22, px - 24, py + 2, pz + 29, FC.AIR);
    setB(px - 26, py, pz + 25, FC.FIRE_PIT);
    // Stepped Stone Climbing Crag for Rock/Ground Pokémon
    fillBox(setB, px - 40, py, pz + 24, px - 35, py + 1, pz + 29, FC.COBBLE);
    fillBox(setB, px - 39, py + 2, pz + 25, px - 36, py + 3, pz + 28, FC.STONE);

    // 10. 🛝 CHILDREN'S PLAYGROUND & PICNIC PARK (S-West: -15..-5, 18..36)
    // Colorful Voxel Slide (ladders/steps up + bright gold/copper slide chute!)
    fillBox(setB, px - 13, py, pz + 22, px - 13, py + 3, pz + 22, FC.LOG);
    fillBox(setB, px - 13, py + 3, pz + 23, px - 12, py + 3, pz + 23, FC.GOLD);
    setB(px - 12, py + 2, pz + 24, FC.GOLD);
    setB(px - 12, py + 1, pz + 25, FC.GOLD);
    setB(px - 12, py, pz + 26, FC.GOLD);
    // Swing Set Frame (steel A-frame with hanging wooden seats)
    fillBox(setB, px - 7, py, pz + 21, px - 7, py + 3, pz + 21, FC.STEEL);
    fillBox(setB, px - 7, py, pz + 26, px - 7, py + 3, pz + 26, FC.STEEL);
    fillBox(setB, px - 7, py + 3, pz + 21, px - 7, py + 3, pz + 26, FC.COPPER);
    setB(px - 7, py + 1, pz + 23, FC.PLANKS);
    setB(px - 7, py + 1, pz + 25, FC.PLANKS);
    // Seesaw & Climbing Jungle Gym
    setB(px - 10, py, pz + 29, FC.BRONZE);
    fillBox(setB, px - 12, py + 1, pz + 29, px - 8, py + 1, pz + 29, FC.COPPER);
    // Cute Colorful Pokémon-Themed Playhouse & Picnic Benches
    buildShelter(setB, px - 10, py, pz + 34, FC.GOLD, FC.DIAMOND, FC.COPPER, FC.PLANKS, "east", false);
    setB(px - 6, py, pz + 31, FC.FLOWER_R);
    setB(px - 6, py, pz + 33, FC.FLOWER_Y);
    buildTree(setB, px - 14, py, pz + 31, FC.LOG, FC.LEAVES, false);

    // 11. ❄️ ICE ZONE (S-East: 5..15, 18..36) — Snowy Reserve, Frozen Pond, Ice Spires & Winter Cabin
    fillBox(setB, px + 6, py - 2, pz + 20, px + 11, py - 1, pz + 26, FC.WATER);
    fillBox(setB, px + 6, py - 3, pz + 20, px + 11, py - 3, pz + 26, FC.DIAMOND);
    fillBox(setB, px + 13, py, pz + 21, px + 13, py + 4, pz + 21, FC.DIAMOND);
    fillBox(setB, px + 14, py, pz + 23, px + 14, py + 2, pz + 23, FC.DIAMOND);
    buildShelter(setB, px + 11, py, pz + 32, FC.SNOW, FC.DIAMOND, FC.PINE_LOG, FC.PLANKS, "west", true);

    // 12. 👻 EXPANDED GHOST ZONE (SE: 18..44, 18..44) — Mysterious Pine Woodland, Lanterns & Dark Cabin
    buildShelter(setB, px + 34, py, pz + 36, FC.PINE_LOG, FC.VOLCANIC, FC.VOLCANIC, FC.PLANKS, "north", true);
    buildTree(setB, px + 22, py, pz + 22, FC.PINE_LOG, FC.PINE_LEAVES, true);
    buildTree(setB, px + 38, py, pz + 22, FC.PINE_LOG, FC.PINE_LEAVES, true);
    buildTree(setB, px + 24, py, pz + 38, FC.PINE_LOG, FC.PINE_LEAVES, true);
    buildTree(setB, px + 40, py, pz + 38, FC.PINE_LOG, FC.PINE_LEAVES, false);
    setB(px + 28, py, pz + 28, FC.FIRE_PIT);
    setB(px + 36, py, pz + 26, FC.FIRE_PIT);

    // 13. 🚀 PRESERVED SECRET TEAM ROCKET HIDEOUT (East annex behind Ghost Zone: rx = 49..66, rz = 22..38)
    for (let tx = 43; tx <= 49; tx++) {
      for (let tz = 29; tz <= 31; tz++) {
        setB(px + tx, py - 1, pz + tz, (tx + tz) % 2 === 0 ? FC.GRAVEL : FC.VOLCANIC);
      }
    }
    fillBox(setB, px + 48, py, pz + 28, px + 48, py + 2, pz + 28, FC.VOLCANIC);
    setB(px + 48, py + 3, pz + 28, FC.STEEL);
    fillBox(setB, px + 48, py, pz + 32, px + 48, py + 2, pz + 32, FC.VOLCANIC);
    setB(px + 48, py + 3, pz + 32, FC.STEEL);

    const hx0 = px + 59, hx1 = px + 65, hz0 = pz + 27, hz1 = pz + 33;
    fillBox(setB, hx0, py - 1, hz0, hx1, py - 1, hz1, FC.STEEL);
    fillBox(setB, hx0, py, hz0, hx1, py + 4, hz1, FC.AIR);
    for (let dy = 0; dy <= 3; dy++) {
      for (let x = hx0; x <= hx1; x++) {
        const isCorner = x === hx0 || x === hx1;
        setB(x, py + dy, hz0, isCorner ? FC.STEEL : FC.VOLCANIC);
        setB(x, py + dy, hz1, isCorner ? FC.STEEL : FC.VOLCANIC);
      }
      for (let z = hz0 + 1; z < hz1; z++) {
        setB(hx0, py + dy, z, dy === 3 ? FC.STEEL : FC.VOLCANIC);
        setB(hx1, py + dy, z, FC.VOLCANIC);
      }
    }
    setB(hx0, py, pz + 30, FC.DOOR_Z_CLOSED);
    setB(hx0, py + 1, pz + 30, FC.AIR);
    setB(hx0, py + 1, pz + 28, FC.WINDOW_Z);
    setB(hx0, py + 1, pz + 32, FC.WINDOW_Z);
    setB(px + 62, py + 1, hz0, FC.WINDOW_X);
    setB(px + 62, py + 1, hz1, FC.WINDOW_X);
    fillBox(setB, hx0 - 1, py + 4, hz0 - 1, hx1 + 1, py + 4, hz1 + 1, FC.VOLCANIC);
    fillBox(setB, hx0, py + 5, hz0, hx1, py + 5, hz1, FC.STEEL);
    fillBox(setB, px + 62, py + 6, pz + 30, px + 62, py + 7, pz + 30, FC.STEEL);
    setB(px + 62, py + 8, pz + 30, FC.GOLD);
    setB(hx1 - 1, py, hz0 + 1, FC.BED);
    setB(hx1 - 1, py, hz1 - 1, FC.BED);
    setB(hx1 - 1, py, pz + 30, FC.BOOKSHELF);
    setB(hx1 - 1, py + 1, pz + 30, FC.BOOKSHELF);
    setB(hx0 - 1, py, pz + 28, FC.FIRE_PIT);
    setB(hx0 - 1, py, pz + 32, FC.FIRE_PIT);
    buildTree(setB, px + 52, py, pz + 24, FC.PINE_LOG, FC.PINE_LEAVES, false);
    buildTree(setB, px + 52, py, pz + 36, FC.PINE_LOG, FC.PINE_LEAVES, false);
  }

  function makeSignMesh(title, subtitle, accentHex, width, height, depthArg) {
    const canvas = document.createElement("canvas");
    canvas.width = 512;
    canvas.height = 144;
    const ctx = canvas.getContext("2d");

    ctx.fillStyle = "#5a381c";
    ctx.fillRect(0, 0, 512, 144);
    ctx.fillStyle = "#8c5a30";
    ctx.fillRect(8, 8, 496, 128);
    ctx.fillStyle = "#fff8ea";
    ctx.fillRect(16, 16, 480, 112);

    ctx.fillStyle = accentHex || "#2f8a3e";
    ctx.fillRect(16, 16, 480, 14);

    ctx.fillStyle = "#1c3b28";
    ctx.font = "bold 33px 'Trebuchet MS', 'Segoe UI', sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(title, 256, subtitle ? 64 : 78);

    if (subtitle) {
      ctx.fillStyle = "#3d6248";
      ctx.font = "bold 21px 'Trebuchet MS', 'Segoe UI', sans-serif";
      ctx.fillText(subtitle, 256, 102);
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    const matFront = new THREE.MeshBasicMaterial({ map: tex, fog: true });
    const matWood = new THREE.MeshBasicMaterial({ color: 0x7c4e28, fog: true });
    const depth = depthArg || 0.14;
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(width, height, depth),
      [matWood, matWood, matWood, matWood, matFront, matFront]
    );
    return { mesh: mesh, matFront: matFront, matWood: matWood };
  }

  function createParkSigns(scene) {
    const park = FC.PARK;
    if (!park) return null;
    const group = new THREE.Group();
    const frontMats = [];
    const woodMats = [];
    const woodBase = new THREE.Color(0x7c4e28);

    // Grand entrance sign: "Pokémon Conservation Park"
    const mainSign = makeSignMesh("Pokémon Conservation Park", "Wildlife Reserve · Water Park · Playground", "#2f8a3e", 9.0, 1.85, 1.18);
    mainSign.mesh.position.set(park.entranceX + 0.5, park.y + 4.85, park.entranceZ + 0.5);
    group.add(mainSign.mesh);
    frontMats.push(mainSign.matFront);
    woodMats.push(mainSign.matWood);

    const postGeo = new THREE.BoxGeometry(0.18, 1.8, 0.18);
    const postMat = new THREE.MeshBasicMaterial({ color: 0x7c4e28, fog: true });
    woodMats.push(postMat);

    function addPostSign(title, sub, accent, wx, wz, rotY) {
      const s = makeSignMesh(title, sub, accent, 3.0, 0.9, 0.14);
      const post = new THREE.Mesh(postGeo, postMat);
      post.position.set(wx + 0.5, park.y + 0.9, wz + 0.5);
      s.mesh.position.set(wx + 0.5, park.y + 1.95, wz + 0.5);
      if (rotY) s.mesh.rotation.y = rotY;
      group.add(post);
      group.add(s.mesh);
      frontMats.push(s.matFront);
      woodMats.push(s.matWood);
    }

    // Habitat & attraction signs
    for (let i = 0; i < park.habitats.length; i++) {
      const h = park.habitats[i];
      let sx = h.cx < park.cx ? h.wMaxX - 1 : h.cx > park.cx ? h.wMinX + 1 : h.cx;
      let sz = h.cz < park.cz ? h.wMaxZ - 1 : h.cz > park.cz ? h.wMinZ + 1 : h.cz;
      if (h.id === "ice") {
        sx = park.cx + 5;
        sz = park.cz + 22;
      }
      const rotY = h.id === "ice" || Math.abs(h.cx - park.cx) > Math.abs(h.cz - park.cz) ? Math.PI * 0.5 : 0;
      addPostSign(h.icon + " " + h.title, null, h.accent, sx, sz, rotY);
    }

    // Visitor facilities signs (Welcome Center, Souvenir Shop, Scenic Lookout)
    addPostSign("🏡 Visitor Center", "Maps & Park Info", "#d47c2c", park.cx - 5, park.cz + 42, Math.PI * 0.5);
    addPostSign("🛍️ Poké Shop & Café", "Souvenirs & Rest", "#e0a828", park.cx + 5, park.cz + 42, Math.PI * 0.5);
    addPostSign("🔭 Observation Deck", "Scenic Park View", "#2f8a3e", park.cx + 4, park.cz - 6, 0);

    // Preserved Team Rocket Hideout crimson 'R' emblem & discreet trail sign
    if (park.rocketHideout) {
      const rCanvas = document.createElement("canvas");
      rCanvas.width = 256;
      rCanvas.height = 256;
      const rctx = rCanvas.getContext("2d");
      rctx.fillStyle = "#181820";
      rctx.fillRect(0, 0, 256, 256);
      rctx.strokeStyle = "#e02430";
      rctx.lineWidth = 14;
      rctx.strokeRect(12, 12, 232, 232);
      rctx.fillStyle = "#f8f8fa";
      rctx.fillRect(26, 26, 204, 204);
      rctx.fillStyle = "#e0202c";
      rctx.font = "900 184px 'Arial Black', 'Trebuchet MS', sans-serif";
      rctx.textAlign = "center";
      rctx.textBaseline = "middle";
      rctx.fillText("R", 128, 140);
      const rTex = new THREE.CanvasTexture(rCanvas);
      rTex.colorSpace = THREE.SRGBColorSpace;
      const rMat = new THREE.MeshBasicMaterial({ map: rTex, fog: true });
      const rEdge = new THREE.MeshBasicMaterial({ color: 0x22222c, fog: true });
      const rMesh = new THREE.Mesh(
        new THREE.BoxGeometry(0.14, 1.85, 1.85),
        [rMat, rMat, rEdge, rEdge, rEdge, rEdge]
      );
      rMesh.position.set(park.cx + 58.92, park.y + 3.05, park.cz + 30.5);
      group.add(rMesh);
      frontMats.push(rMat);

      addPostSign("R  Team Rocket Hideout", "Secret Base · Keep Out!", "#d9202c", park.cx + 47, park.cz + 28, Math.PI * 0.5);
    }

    scene.add(group);
    return {
      group: group,
      setSkyTint: function (color) {
        for (let i = 0; i < frontMats.length; i++) frontMats[i].color.copy(color);
        for (let i = 0; i < woodMats.length; i++) woodMats[i].color.copy(woodBase).multiply(color);
      },
    };
  }

  FC.initPark = initPark;
  FC.stampPark = stampPark;
  FC.createParkSigns = createParkSigns;
})();
