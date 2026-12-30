/* Seeded value noise. Returns values in 0..1. */
(function () {
  const FC = (window.FC = window.FC || {});
  const SEED = 20261221;

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function fade(t) {
    return t * t * (3 - 2 * t);
  }

  function hash2(ix, iz) {
    let n = Math.imul(ix | 0, 374761393) + Math.imul(iz | 0, 668265263) + SEED;
    n = Math.imul(n ^ (n >>> 13), 1274126177);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
  }

  function hash3(ix, iy, iz) {
    let n =
      Math.imul(ix | 0, 374761393) +
      Math.imul(iy | 0, 668265263) +
      Math.imul(iz | 0, 1440662683) +
      SEED;
    n = Math.imul(n ^ (n >>> 13), 1274126177);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
  }

  function noise2(x, z) {
    const x0 = Math.floor(x);
    const z0 = Math.floor(z);
    const ux = fade(x - x0);
    const uz = fade(z - z0);
    const a = hash2(x0, z0);
    const b = hash2(x0 + 1, z0);
    const c = hash2(x0, z0 + 1);
    const d = hash2(x0 + 1, z0 + 1);
    return lerp(lerp(a, b, ux), lerp(c, d, ux), uz);
  }

  function noise3(x, y, z) {
    const x0 = Math.floor(x);
    const y0 = Math.floor(y);
    const z0 = Math.floor(z);
    const ux = fade(x - x0);
    const uy = fade(y - y0);
    const uz = fade(z - z0);
    const x00 = lerp(hash3(x0, y0, z0), hash3(x0 + 1, y0, z0), ux);
    const x10 = lerp(hash3(x0, y0 + 1, z0), hash3(x0 + 1, y0 + 1, z0), ux);
    const x01 = lerp(hash3(x0, y0, z0 + 1), hash3(x0 + 1, y0, z0 + 1), ux);
    const x11 = lerp(hash3(x0, y0 + 1, z0 + 1), hash3(x0 + 1, y0 + 1, z0 + 1), ux);
    return lerp(lerp(x00, x10, uy), lerp(x01, x11, uy), uz);
  }

  function fbm(x, z, octaves, freq, lacunarity, gain, ox, oz) {
    let amp = 1;
    let sum = 0;
    let norm = 0;
    let f = freq;
    for (let i = 0; i < octaves; i++) {
      sum += amp * noise2(x * f + ox, z * f + oz);
      norm += amp;
      amp *= gain;
      f *= lacunarity;
    }
    return sum / norm;
  }

  function smoothstep(edge0, edge1, x) {
    const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
    return t * t * (3 - 2 * t);
  }

  FC.SEED = SEED;
  FC.lerp = lerp;
  FC.hash2 = hash2;
  FC.noise2 = noise2;
  FC.noise3 = noise3;
  FC.fbm = fbm;
  FC.smoothstep = smoothstep;
})();
