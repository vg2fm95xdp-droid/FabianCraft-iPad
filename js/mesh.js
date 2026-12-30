/* Chunk meshes and the hand-painted block atlas. Face corners are CCW from the outside. */
(function () {
  const FC = window.FC;
  const AO = [0.66, 0.78, 0.9, 1];

  // Cross-product checked: +Y (0,1,0),(0,1,1),(1,1,1) → (0,1,0); +X (1,0,1),(1,0,0),(1,1,0) → (1,0,0).
  const FACES = [
    { name: "py", nx: 0, ny: 1, nz: 0, light: 1, verts: [[0, 1, 0], [0, 1, 1], [1, 1, 1], [1, 1, 0]], uv: [[0, 0], [0, 1], [1, 1], [1, 0]] },
    { name: "ny", nx: 0, ny: -1, nz: 0, light: 0.64, verts: [[0, 0, 1], [0, 0, 0], [1, 0, 0], [1, 0, 1]], uv: [[0, 1], [0, 0], [1, 0], [1, 1]] },
    { name: "px", nx: 1, ny: 0, nz: 0, light: 0.8, verts: [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]], uv: [[0, 0], [1, 0], [1, 1], [0, 1]] },
    { name: "nx", nx: -1, ny: 0, nz: 0, light: 0.8, verts: [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]], uv: [[0, 0], [1, 0], [1, 1], [0, 1]] },
    { name: "pz", nx: 0, ny: 0, nz: 1, light: 0.9, verts: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]], uv: [[0, 0], [1, 0], [1, 1], [0, 1]] },
    { name: "nz", nx: 0, ny: 0, nz: -1, light: 0.9, verts: [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]], uv: [[0, 0], [1, 0], [1, 1], [0, 1]] },
  ];

  function createAtlas() {
    const cols = 16;
    const rows = 8;
    const tile = 16;
    const canvas = document.createElement("canvas");
    canvas.width = cols * tile;
    canvas.height = rows * tile;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    let seed = 1234567;
    function rnd() {
      seed = (seed * 16807 + 13) % 2147483647;
      return seed / 2147483647;
    }
    function origin(id) {
      return { x: (id % cols) * tile, y: Math.floor(id / cols) * tile };
    }
    function px(id, x, y, color) {
      if (x < 0 || y < 0 || x > 15 || y > 15) return;
      const o = origin(id);
      ctx.fillStyle = color;
      ctx.fillRect(o.x + x, o.y + y, 1, 1);
    }
    function fill(id, color) {
      const o = origin(id);
      ctx.fillStyle = color;
      ctx.fillRect(o.x, o.y, tile, tile);
    }
    function speck(id, colors, n) {
      for (let i = 0; i < n; i++) px(id, (rnd() * 16) | 0, (rnd() * 16) | 0, colors[(rnd() * colors.length) | 0]);
    }
    function clearTile(id) {
      const o = origin(id);
      ctx.clearRect(o.x, o.y, tile, tile);
    }

    const T = FC.TILE;
    fill(T.grassTop, "#5ec83d");
    speck(T.grassTop, ["#72dc52", "#4bb332", "#8ae86a", "#3fa02c"], 90);
    px(T.grassTop, 3, 4, "#ffe566");
    px(T.grassTop, 11, 9, "#ff8ab8");
    px(T.grassTop, 6, 12, "#fff2a8");

    fill(T.grassSide, "#d3924e");
    speck(T.grassSide, ["#c47d3a", "#e2a55e", "#b86e34"], 40);
    for (let x = 0; x < 16; x++) {
      const edge = 3 + ((x * 5 + 2) % 3 === 0 ? 1 : 0) - (x % 5 === 0 ? 1 : 0);
      for (let y = 0; y < edge; y++) px(T.grassSide, x, y, y === 0 ? "#6ed24a" : "#54be38");
    }

    fill(T.dirt, "#d3924e");
    speck(T.dirt, ["#c47d3a", "#e4a862", "#b56b32", "#e8b56e"], 70);

    fill(T.stone, "#c5c9d4");
    speck(T.stone, ["#b0b5c2", "#dde1ea", "#9aa0ae", "#eef1f6"], 64);
    for (let i = 0; i < 5; i++) {
      const x = 2 + ((i * 3) % 10);
      const y = 3 + i * 2;
      px(T.stone, x, y, "#9aa1b0");
      px(T.stone, x + 1, y, "#aeb4c2");
    }

    fill(T.sand, "#f6d56a");
    speck(T.sand, ["#ffe792", "#e8c24e", "#fff4c4", "#efcf62"], 70);

    fill(T.water, "#1bc8f8");
    for (let y = 0; y < 16; y++) {
      for (let x = 0; x < 16; x++) {
        if ((x * 3 + y * 5) % 11 < 3) px(T.water, x, y, "#15b4e8");
      }
    }
    for (let y = 2; y < 16; y += 5) {
      for (let x = 0; x < 16; x++) if ((x * 3 + y) % 7 < 4) px(T.water, x, y, "#9cf2ff");
    }
    px(T.water, 4, 5, "#ffffff");
    px(T.water, 5, 5, "#d8fbff");
    px(T.water, 12, 10, "#ffffff");
    px(T.water, 11, 10, "#d8fbff");

    fill(T.logSide, "#e0a15c");
    for (let x = 0; x < 16; x++) {
      const stripe = x % 4 === 0;
      for (let y = 0; y < 16; y++) px(T.logSide, x, y, stripe ? "#b8743a" : (x + y) % 6 === 0 ? "#f0bc78" : "#e0a15c");
    }
    fill(T.logTop, "#e7c48a");
    for (let y = 0; y < 16; y++) {
      for (let x = 0; x < 16; x++) {
        const dx = x - 7.5;
        const dy = y - 7.5;
        const r = Math.sqrt(dx * dx + dy * dy);
        if (r > 6.4) px(T.logTop, x, y, "#c48a48");
        else if (r > 4.2 && r < 5.1) px(T.logTop, x, y, "#d7a868");
        else if (r < 1.4) px(T.logTop, x, y, "#f3ddb0");
      }
    }

    fill(T.leaves, "#43c94e");
    speck(T.leaves, ["#7aee6a", "#2ea83c", "#5ed85f", "#238a32"], 80);
    for (let i = 0; i < 22; i++) {
      const o = origin(T.leaves);
      ctx.clearRect(o.x + ((rnd() * 16) | 0), o.y + ((rnd() * 16) | 0), 1, 1);
    }

    fill(T.snow, "#f7fbff");
    speck(T.snow, ["#d9e9f6", "#ffffff", "#e7f2fb"], 40);

    fill(T.planks, "#f0c27a");
    for (let y = 0; y < 16; y++) {
      for (let x = 0; x < 16; x++) {
        if (y % 4 === 3) px(T.planks, x, y, "#c8924a");
        else if (x === 2 || x === 11) px(T.planks, x, y, "#e2b168");
        else if ((x + y) % 7 === 0) px(T.planks, x, y, "#f8d7a0");
      }
    }

    clearTile(T.glass);
    for (let i = 0; i < 16; i++) {
      px(T.glass, i, 0, "rgba(236,248,255,0.9)");
      px(T.glass, i, 15, "rgba(236,248,255,0.9)");
      px(T.glass, 0, i, "rgba(210,234,255,0.85)");
      px(T.glass, 15, i, "rgba(210,234,255,0.85)");
    }
    for (let i = 2; i < 8; i++) px(T.glass, i, i, "rgba(255,255,255,0.75)");

    fill(T.cobble, "#b7bdc8");
    for (let i = 0; i < 8; i++) {
      const cx = 2 + ((i * 5) % 12);
      const cy = 2 + ((i * 3) % 12);
      const col = i % 2 ? "#d5dae3" : "#9aa2b0";
      for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) px(T.cobble, cx + x, cy + y, col);
      px(T.cobble, cx, cy, "#e7ebf2");
    }

    fill(T.gravel, "#e2cba8");
    speck(T.gravel, ["#c9ae86", "#f3e2c4", "#b89772"], 28);
    const pebbles = [[2, 3, "#8f8474"], [8, 5, "#6f655c"], [13, 2, "#a89884"], [4, 11, "#75685c"], [10, 12, "#8a7c6c"], [13, 9, "#5e564e"]];
    for (let i = 0; i < pebbles.length; i++) {
      const px0 = pebbles[i][0];
      const py0 = pebbles[i][1];
      const col = pebbles[i][2];
      px(T.gravel, px0, py0, col);
      px(T.gravel, px0 + 1, py0, col);
      px(T.gravel, px0, py0 + 1, "#f6ead4");
      px(T.gravel, px0 + 1, py0 + 1, col);
    }

    fill(T.sandstone, "#f0d59a");
    for (let y = 0; y < 16; y++) {
      if (y % 5 === 4) for (let x = 0; x < 16; x++) px(T.sandstone, x, y, "#e2bf74");
      else if (y % 2 === 0) for (let x = 0; x < 16; x++) if (x % 3 === 0) px(T.sandstone, x, y, "#f8e4b4");
    }

    function flower(id, petal) {
      clearTile(id);
      const stem = "#2f9a3c";
      const leaf = "#5ed25a";
      const heart = "#ffb000";
      for (let y = 7; y < 16; y++) px(id, 8, y, stem);
      px(id, 7, 11, leaf);
      px(id, 6, 12, leaf);
      px(id, 5, 12, leaf);
      px(id, 9, 11, leaf);
      px(id, 10, 12, leaf);
      px(id, 11, 12, leaf);
      const petals = [
        [7, 0], [8, 0], [6, 1], [7, 1], [8, 1], [9, 1],
        [3, 3], [4, 2], [4, 3], [5, 2], [5, 3],
        [11, 2], [11, 3], [12, 3], [10, 2], [10, 3],
        [5, 5], [5, 6], [6, 5], [6, 6],
        [10, 5], [10, 6], [9, 5], [9, 6],
      ];
      for (let i = 0; i < petals.length; i++) px(id, petals[i][0], petals[i][1], petal);
      px(id, 7, 3, heart);
      px(id, 8, 3, heart);
      px(id, 7, 4, heart);
      px(id, 8, 4, heart);
    }
    flower(T.flowerY, "#ffe14a");
    flower(T.flowerR, "#ff4b5c");
    flower(T.flowerB, "#4d86ff");
    flower(T.flowerP, "#ff78c4");

    clearTile(T.tallgrass);
    const blades = [[3, 4, "#3cb844"], [4, 2, "#67d85a"], [7, 1, "#2f9a3a"], [8, 3, "#7ee86a"], [11, 5, "#49c44e"], [12, 2, "#8af07a"]];
    for (let b = 0; b < blades.length; b++) {
      const x = blades[b][0];
      const top = blades[b][1];
      for (let y = top; y < 16; y++) px(T.tallgrass, x, y, blades[b][2]);
    }

    fill(T.pineSide, "#c48448");
    for (let x = 0; x < 16; x++) {
      for (let y = 0; y < 16; y++) if (x % 3 === 0 || (y + x) % 8 === 0) px(T.pineSide, x, y, "#8d5a30");
    }
    fill(T.pineTop, "#e6c098");
    for (let y = 0; y < 16; y++) {
      for (let x = 0; x < 16; x++) {
        const r = Math.hypot(x - 7.5, y - 7.5);
        if (r > 6.2) px(T.pineTop, x, y, "#a86a38");
        else if (Math.abs(r - 3.5) < 0.7) px(T.pineTop, x, y, "#d7a56e");
      }
    }

    fill(T.pineLeaves, "#2f9a55");
    speck(T.pineLeaves, ["#1f7a42", "#46c878", "#17663a", "#6edc96"], 80);
    for (let i = 0; i < 16; i++) {
      const o = origin(T.pineLeaves);
      ctx.clearRect(o.x + ((rnd() * 16) | 0), o.y + ((rnd() * 16) | 0), 1, 1);
    }

    fill(T.clay, "#e07a58");
    speck(T.clay, ["#c85c42", "#f09474", "#b84e38"], 50);

    fill(T.bedrock, "#3a3d48");
    speck(T.bedrock, ["#2a2c34", "#4a4e5c", "#1c1e24"], 50);

    fill(T.cloud, "#ffffff");
    speck(T.cloud, ["#e7f3ff", "#f4f8ff", "#d5e6f8"], 36);
    for (let x = 0; x < 16; x++) px(T.cloud, x, 15, "#d4e6f8");

    // Helper for crisp beveled metallic / crystal blocks
    function metalTile(id, base, hi, lo, edge, rivet) {
      fill(id, base);
      for (let i = 0; i < 16; i++) {
        px(id, i, 0, hi);
        px(id, 0, i, hi);
        px(id, i, 15, edge);
        px(id, 15, i, edge);
      }
      for (let y = 2; y < 14; y++) {
        for (let x = 2; x < 14; x++) {
          if ((x + y) % 7 === 0) px(id, x, y, hi);
          else if ((x + y) % 7 === 4) px(id, x, y, lo);
        }
      }
      if (rivet) {
        [[2, 2], [13, 2], [2, 13], [13, 13]].forEach(function (pt) {
          px(id, pt[0], pt[1], rivet);
        });
      }
    }

    // Copper: rich reddish-brown metallic block
    metalTile(T.copper, "#c86d44", "#ea9668", "#a4512e", "#7c381c", "#f4b48a");
    // Diamond: bright crystalline light-blue block
    metalTile(T.diamond, "#5ce4f4", "#c8fcff", "#34b8d8", "#248eb0", "#ffffff");
    px(T.diamond, 5, 5, "#ffffff");
    px(T.diamond, 6, 5, "#dffeff");
    px(T.diamond, 10, 9, "#ffffff");
    // Steel: smooth silver-gray metallic block
    metalTile(T.steel, "#b8c2cc", "#e4ecf2", "#9aa4b0", "#6e7884", "#ffffff");
    // Bronze: warm brown metallic block
    metalTile(T.bronze, "#b88248", "#dca86c", "#946432", "#6e4620", "#f0c894");
    // Gold: shiny golden block
    metalTile(T.gold, "#f6c834", "#fff49c", "#d89c1c", "#a87010", "#ffffff");

    // Volcanic Rock: dark rugged basalt with subtle glowing magma fissures
    fill(T.volcanic, "#2a2830");
    speck(T.volcanic, ["#1c1a22", "#3a3642", "#484250", "#141218"], 95);
    [[3, 4], [4, 5], [5, 5], [10, 10], [11, 10], [11, 11], [7, 12]].forEach(function (pt) {
      px(T.volcanic, pt[0], pt[1], "#e8501c");
      px(T.volcanic, pt[0] + 1, pt[1], "#ff9830");
    });

    // Window Pane: transparent glass with wooden frame & diagonal shine
    clearTile(T.windowPane);
    for (let i = 0; i < 16; i++) {
      px(T.windowPane, i, 0, "#9c6638");
      px(T.windowPane, i, 1, "#b87c46");
      px(T.windowPane, i, 14, "#b87c46");
      px(T.windowPane, i, 15, "#7c4c24");
      px(T.windowPane, 0, i, "#9c6638");
      px(T.windowPane, 1, i, "#b87c46");
      px(T.windowPane, 14, i, "#b87c46");
      px(T.windowPane, 15, i, "#7c4c24");
    }
    for (let i = 2; i < 14; i++) {
      px(T.windowPane, 7, i, "#9c6638");
      px(T.windowPane, 8, i, "#b87c46");
      px(T.windowPane, i, 7, "#9c6638");
      px(T.windowPane, i, 8, "#b87c46");
    }
    px(T.windowPane, 3, 3, "rgba(220,248,255,0.85)");
    px(T.windowPane, 4, 4, "rgba(255,255,255,0.9)");
    px(T.windowPane, 10, 10, "rgba(220,248,255,0.85)");
    px(T.windowPane, 11, 11, "rgba(255,255,255,0.9)");

    // Door Panel: warm wooden door with inset panels & golden handle
    fill(T.doorPanel, "#a86c3a");
    for (let i = 0; i < 16; i++) {
      px(T.doorPanel, i, 0, "#7c4c24");
      px(T.doorPanel, i, 15, "#7c4c24");
      px(T.doorPanel, 0, i, "#7c4c24");
      px(T.doorPanel, 15, i, "#7c4c24");
    }
    for (let y = 2; y <= 6; y++) for (let x = 3; x <= 12; x++) px(T.doorPanel, x, y, y === 2 || x === 3 ? "#8c562c" : "#be824c");
    for (let y = 9; y <= 13; y++) for (let x = 3; x <= 12; x++) px(T.doorPanel, x, y, y === 9 || x === 3 ? "#8c562c" : "#be824c");
    px(T.doorPanel, 12, 8, "#ffd23f");
    px(T.doorPanel, 13, 8, "#f0a818");

    // Bed Blanket (plush crimson quilt) & White Pillow
    fill(T.bedTop, "#d83c3c");
    speck(T.bedTop, ["#e85454", "#b82c2c", "#f06868"], 40);
    for (let x = 0; x < 16; x++) {
      px(T.bedTop, x, 0, "#f4f4f0");
      px(T.bedTop, x, 1, "#f4f4f0");
      px(T.bedTop, x, 2, "#e0e0d8");
    }
    fill(T.bedPillow, "#fafaf6");
    speck(T.bedPillow, ["#e6eaef", "#ffffff"], 28);

    // Bookshelf Side: wooden shelves packed with colorful books
    fill(T.bookshelfSide, "#c89054");
    for (let x = 0; x < 16; x++) {
      px(T.bookshelfSide, x, 0, "#9c6834");
      px(T.bookshelfSide, x, 7, "#9c6834");
      px(T.bookshelfSide, x, 8, "#e0aa6c");
      px(T.bookshelfSide, x, 15, "#9c6834");
    }
    const bookCols = ["#d83c3c", "#3c78d8", "#48a848", "#e8b434", "#9854c4", "#e86c34"];
    for (let shelf = 0; shelf < 2; shelf++) {
      const y0 = shelf === 0 ? 1 : 9;
      for (let x = 1; x < 15; x++) {
        const col = bookCols[(x * 3 + shelf * 2) % bookCols.length];
        const h = x % 3 === 0 ? 5 : 6;
        for (let dy = 6 - h; dy < 6; dy++) {
          px(T.bookshelfSide, x, y0 + dy, dy === 6 - h ? "#f4ecd4" : col);
        }
      }
    }

    // Fire Pit glowing embers
    fill(T.fireEmber, "#342824");
    speck(T.fireEmber, ["#e84c18", "#ff9424", "#ffd23f", "#4a3028"], 75);

    const texture = new THREE.CanvasTexture(canvas);
    texture.magFilter = THREE.NearestFilter;
    texture.minFilter = THREE.NearestFilter;
    texture.generateMipmaps = false;
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.needsUpdate = true;
    return { canvas: canvas, texture: texture, cols: cols, rows: rows, tile: tile };
  }

  // Dedicated seamless 32x32 voxel water texture with layered waves, caustics, and sky reflections
  function createWaterTexture() {
    const size = 32;
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");

    function paint(framePhase) {
      // Base rich aqua-cerulean fill
      ctx.fillStyle = "#1cb8ee";
      ctx.fillRect(0, 0, size, size);

      // Subtle caustic depth bands
      for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
          const w1 = Math.sin((x / size) * Math.PI * 2 + framePhase) + Math.cos((y / size) * Math.PI * 2 - framePhase * 0.7);
          if (w1 > 0.85) {
            ctx.fillStyle = "#48d4ff";
            ctx.fillRect(x, y, 1, 1);
          } else if (w1 < -0.95) {
            ctx.fillStyle = "#149ad6";
            ctx.fillRect(x, y, 1, 1);
          }
        }
      }

      // Crisp voxel wave crests & sunlit sky reflections
      const shift = Math.floor((framePhase / (Math.PI * 2)) * size) & 31;
      for (let row = 0; row < 4; row++) {
        const y = (row * 8 + 2) & 31;
        const x0 = (row * 9 + shift) & 31;
        for (let k = 0; k < 7; k++) {
          const x = (x0 + k) & 31;
          ctx.fillStyle = k === 2 || k === 3 ? "#dffbff" : "#9ceeff";
          ctx.fillRect(x, y, 1, 1);
        }
        // Soft shadow right under wave crest
        for (let k = 1; k < 6; k++) {
          const x = (x0 + k) & 31;
          ctx.fillStyle = "#128ec8";
          ctx.fillRect(x, (y + 1) & 31, 1, 1);
        }
      }

      // Sparkling specular glint pixels
      const gx1 = (6 + shift * 2) & 31;
      const gy1 = 11;
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(gx1, gy1, 2, 1);
      const gx2 = (21 - shift) & 31;
      const gy2 = 25;
      ctx.fillRect(gx2, gy2, 2, 1);
    }

    paint(0);
    const texture = new THREE.CanvasTexture(canvas);
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    texture.magFilter = THREE.NearestFilter;
    texture.minFilter = THREE.NearestFilter;
    texture.generateMipmaps = false;
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.needsUpdate = true;
    return { texture: texture, paint: paint };
  }

  function tileUV(tileId) {
    const col = tileId % 16;
    const row = (tileId / 16) | 0;
    const inset = 0.5;
    const u0 = (col * 16 + inset) / 256;
    const u1 = (col * 16 + 16 - inset) / 256;
    const vTop = 1 - (row * 16 + inset) / 128;
    const vBot = 1 - ((row + 1) * 16 - inset) / 128;
    return [u0, u1, vBot, vTop];
  }

  function aoAt(world, wx, wy, wz, face, vx, vy, vz) {
    const dirs = [];
    if (face.nx === 0) dirs.push([vx === 0 ? -1 : 1, 0, 0]);
    if (face.ny === 0) dirs.push([0, vy === 0 ? -1 : 1, 0]);
    if (face.nz === 0) dirs.push([0, 0, vz === 0 ? -1 : 1]);
    const ox = wx + face.nx;
    const oy = wy + face.ny;
    const oz = wz + face.nz;
    const s1 = FC.isSolid(world.get(ox + dirs[0][0], oy + dirs[0][1], oz + dirs[0][2]));
    const s2 = FC.isSolid(world.get(ox + dirs[1][0], oy + dirs[1][1], oz + dirs[1][2]));
    const corner = FC.isSolid(
      world.get(
        ox + dirs[0][0] + dirs[1][0],
        oy + dirs[0][1] + dirs[1][1],
        oz + dirs[0][2] + dirs[1][2]
      )
    );
    if (s1 && s2) return 0;
    return 3 - ((s1 ? 1 : 0) + (s2 ? 1 : 0) + (corner ? 1 : 0));
  }

  function tint(id, faceName, wx, wz, light) {
    let r = 1;
    let g = 1;
    let b = 1;
    if (id === FC.GRASS && faceName === "py") {
      const m = FC.noise2(wx * 0.02 + 3, wz * 0.02);
      r = 0.84 + (1 - m) * 0.22;
      g = 0.98 + m * 0.08;
      b = 0.8 + m * 0.08;
    } else if (id === FC.LEAVES || id === FC.PINE_LEAVES) {
      const m = FC.hash2(wx, wz);
      r = 0.9;
      g = 0.96 + m * 0.08;
      b = 0.88;
    } else if (id === FC.WATER) {
      const m = FC.noise2(wx * 0.045, wz * 0.045);
      r = 0.72 + m * 0.14;
      g = 0.94 + m * 0.08;
      b = 1.0;
    } else {
      const m = 0.96 + FC.hash2(wx * 3 + id, wz) * 0.08;
      r = g = b = m;
    }
    return [Math.min(1, r * light), Math.min(1, g * light), Math.min(1, b * light)];
  }

  function pushQuad(dst, corners, uvs, colors) {
    const base = dst.pos.length / 3;
    for (let i = 0; i < 4; i++) {
      dst.pos.push(corners[i][0], corners[i][1], corners[i][2]);
      dst.uv.push(uvs[i][0], uvs[i][1]);
      dst.col.push(colors[i][0], colors[i][1], colors[i][2]);
    }
    dst.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }

  function toGeometry(dst) {
    if (!dst.idx.length) return null;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(dst.pos, 3));
    geo.setAttribute("uv", new THREE.Float32BufferAttribute(dst.uv, 2));
    geo.setAttribute("color", new THREE.Float32BufferAttribute(dst.col, 3));
    const index = dst.pos.length / 3 > 65535 ? new Uint32Array(dst.idx) : new Uint16Array(dst.idx);
    geo.setIndex(new THREE.BufferAttribute(index, 1));
    geo.computeBoundingSphere();
    return geo;
  }

  function blank() {
    return { pos: [], uv: [], col: [], idx: [] };
  }

  function buildChunkGeometry(world, cx, cz) {
    const chunk = world.ensureData(cx, cz);
    const blocks = chunk.blocks;
    const x0 = cx * FC.CS;
    const z0 = cz * FC.CS;
    const solid = blank();
    const water = blank();
    const plants = blank();
    const firePits = [];
    const CS = FC.CS;

    function pushSubBox(dst, lx, y, lz, x0, y0, z0, x1, y1, z1, tileTop, tileSide, wx, wz) {
      for (let f = 0; f < FACES.length; f++) {
        const face = FACES[f];
        const tId = face.ny !== 0 ? tileTop : tileSide;
        const uv = tileUV(tId);
        const corners = new Array(4);
        const uvs = new Array(4);
        const colors = new Array(4);
        const c = tint(FC.PLANKS, face.name, wx, wz, face.light);
        for (let v = 0; v < 4; v++) {
          const vert = face.verts[v];
          corners[v] = [
            lx + (vert[0] ? x1 : x0),
            y + (vert[1] ? y1 : y0),
            lz + (vert[2] ? z1 : z0),
          ];
          uvs[v] = [face.uv[v][0] ? uv[1] : uv[0], face.uv[v][1] ? uv[3] : uv[2]];
          colors[v] = c;
        }
        pushQuad(dst, corners, uvs, colors);
      }
    }

    function at(lx, y, lz) {
      if (y < 0 || y >= FC.HEIGHT) return y < 0 ? FC.BEDROCK : FC.AIR;
      if (lx < 0 || lz < 0 || lx >= CS || lz >= CS) return world.get(x0 + lx, y, z0 + lz);
      return blocks[lx + lz * CS + y * CS * CS];
    }

    for (let y = 0; y < FC.HEIGHT; y++) {
      for (let lz = 0; lz < CS; lz++) {
        for (let lx = 0; lx < CS; lx++) {
          const id = blocks[lx + lz * CS + y * CS * CS];
          if (id === FC.AIR) continue;
          const wx = x0 + lx;
          const wz = z0 + lz;
          if (FC.isPlant(id)) {
            const uv = tileUV(FC.plantTile(id));
            const u0 = uv[0];
            const u1 = uv[1];
            const vBot = uv[2];
            const vTop = uv[3];
            const col = tint(id, "py", wx, wz, 1);
            const flower = id !== FC.TALLGRASS;
            const inset = flower ? 0.3 : 0.16;
            const top = y + (flower ? 0.64 : 0.9);
            const a = inset;
            const b = 1 - inset;
            const quads = [
              [[lx + a, y, lz + a], [lx + b, y, lz + b], [lx + b, top, lz + b], [lx + a, top, lz + a]],
              [[lx + b, y, lz + a], [lx + a, y, lz + b], [lx + a, top, lz + b], [lx + b, top, lz + a]],
            ];
            for (let q = 0; q < quads.length; q++) {
              pushQuad(
                plants,
                quads[q],
                [[u0, vBot], [u1, vBot], [u1, vTop], [u0, vTop]],
                [col, col, col, col]
              );
            }
            continue;
          }
          if (FC.isCustomShape(id)) {
            const T = FC.TILE;
            if (id === FC.WINDOW_X) {
              pushSubBox(solid, lx, y, lz, 0, 0, 0.42, 1, 1, 0.58, T.planks, T.windowPane, wx, wz);
            } else if (id === FC.WINDOW_Z) {
              pushSubBox(solid, lx, y, lz, 0.42, 0, 0, 0.58, 1, 1, T.planks, T.windowPane, wx, wz);
            } else if (id === FC.DOOR_X_CLOSED) {
              pushSubBox(solid, lx, y, lz, 0, 0, 0.42, 1, 1, 0.58, T.planks, T.doorPanel, wx, wz);
            } else if (id === FC.DOOR_X_OPEN) {
              pushSubBox(solid, lx, y, lz, 0.02, 0, 0.02, 0.18, 1, 0.98, T.planks, T.doorPanel, wx, wz);
            } else if (id === FC.DOOR_Z_CLOSED) {
              pushSubBox(solid, lx, y, lz, 0.42, 0, 0, 0.58, 1, 1, T.planks, T.doorPanel, wx, wz);
            } else if (id === FC.DOOR_Z_OPEN) {
              pushSubBox(solid, lx, y, lz, 0.02, 0, 0.02, 0.98, 1, 0.18, T.planks, T.doorPanel, wx, wz);
            } else if (id === FC.BED) {
              // 4 wooden corner legs + wooden frame + red quilt mattress + crisp white pillow
              pushSubBox(solid, lx, y, lz, 0.06, 0, 0.06, 0.2, 0.2, 0.2, T.logSide, T.logSide, wx, wz);
              pushSubBox(solid, lx, y, lz, 0.8, 0, 0.06, 0.94, 0.2, 0.2, T.logSide, T.logSide, wx, wz);
              pushSubBox(solid, lx, y, lz, 0.06, 0, 0.8, 0.2, 0.2, 0.94, T.logSide, T.logSide, wx, wz);
              pushSubBox(solid, lx, y, lz, 0.8, 0, 0.8, 0.94, 0.2, 0.94, T.logSide, T.logSide, wx, wz);
              pushSubBox(solid, lx, y, lz, 0.04, 0.18, 0.04, 0.96, 0.34, 0.96, T.planks, T.planks, wx, wz);
              pushSubBox(solid, lx, y, lz, 0.06, 0.34, 0.06, 0.94, 0.56, 0.94, T.bedTop, T.bedTop, wx, wz);
              pushSubBox(solid, lx, y, lz, 0.14, 0.54, 0.1, 0.86, 0.68, 0.36, T.bedPillow, T.bedPillow, wx, wz);
            } else if (id === FC.FIRE_PIT) {
              // Stone ring + crossed wooden logs + glowing ember pit
              pushSubBox(solid, lx, y, lz, 0.04, 0, 0.04, 0.96, 0.22, 0.22, T.volcanic, T.cobble, wx, wz);
              pushSubBox(solid, lx, y, lz, 0.04, 0, 0.78, 0.96, 0.22, 0.96, T.volcanic, T.cobble, wx, wz);
              pushSubBox(solid, lx, y, lz, 0.04, 0, 0.22, 0.22, 0.22, 0.78, T.volcanic, T.cobble, wx, wz);
              pushSubBox(solid, lx, y, lz, 0.78, 0, 0.22, 0.96, 0.22, 0.78, T.volcanic, T.cobble, wx, wz);
              pushSubBox(solid, lx, y, lz, 0.2, 0.02, 0.2, 0.8, 0.22, 0.8, T.fireEmber, T.fireEmber, wx, wz);
              pushSubBox(solid, lx, y, lz, 0.22, 0.2, 0.42, 0.78, 0.36, 0.58, T.logSide, T.logSide, wx, wz);
              pushSubBox(solid, lx, y, lz, 0.42, 0.22, 0.22, 0.58, 0.38, 0.78, T.logSide, T.logSide, wx, wz);
              firePits.push([wx, y, wz]);
            }
            continue;
          }
          for (let f = 0; f < FACES.length; f++) {
            const face = FACES[f];
            const nb = at(lx + face.nx, y + face.ny, lz + face.nz);
            if (id === FC.WATER) {
              if (nb === FC.WATER || FC.isSolid(nb)) continue;
            } else if (FC.hidesFace(id, nb)) continue;
            const uv = tileUV(FC.tileFor(id, face.name));
            const corners = new Array(4);
            const uvs = new Array(4);
            const colors = new Array(4);
            let depthTint = 1;
            let waterDrop = 0;
            if (id === FC.WATER) {
              const below = at(lx, y - 1, lz);
              const below2 = at(lx, y - 2, lz);
              const below3 = at(lx, y - 3, lz);
              const above = at(lx, y + 1, lz);
              if (above !== FC.WATER) waterDrop = 0.12;
              // Crystal-bright shallows transitioning smoothly to deep cerulean/sapphire
              depthTint = below !== FC.WATER ? 1.06 : below2 !== FC.WATER ? 0.94 : below3 !== FC.WATER ? 0.84 : 0.76;
            }
            for (let v = 0; v < 4; v++) {
              const vert = face.verts[v];
              const vy = vert[1] === 1 && waterDrop > 0 ? 1 - waterDrop : vert[1];
              corners[v] = [lx + vert[0], y + vy, lz + vert[2]];
              if (id === FC.WATER) {
                // Seamless world-space UVs for the dedicated animated water texture
                uvs[v] = face.ny !== 0 ? [(lx + vert[0]) * 0.5, (lz + vert[2]) * 0.5] : [(lx + vert[0] + lz + vert[2]) * 0.5, (y + vy) * 0.5];
              } else {
                const uu = face.uv[v][0] ? uv[1] : uv[0];
                const vv = face.uv[v][1] ? uv[3] : uv[2];
                uvs[v] = [uu, vv];
              }
              const ao = id === FC.WATER ? 3 : aoAt(world, wx, y, wz, face, vert[0], vert[1], vert[2]);
              const light = face.light * AO[ao] * depthTint;
              colors[v] = tint(id, face.name, wx, wz, light);
            }
            pushQuad(id === FC.WATER ? water : solid, corners, uvs, colors);
          }
        }
      }
    }

    return { opaque: toGeometry(solid), water: toGeometry(water), plants: toGeometry(plants), firePits: firePits };
  }

  function sampleTileColor(canvas, tileId) {
    const col = tileId % 16;
    const row = (tileId / 16) | 0;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    const data = ctx.getImageData(col * 16 + 8, row * 16 + 8, 1, 1).data;
    return (data[0] << 16) | (data[1] << 8) | data[2];
  }

  FC.FACES = FACES;
  FC.createAtlas = createAtlas;
  FC.createWaterTexture = createWaterTexture;
  FC.buildChunkGeometry = buildChunkGeometry;
  FC.sampleTileColor = sampleTileColor;
})();
