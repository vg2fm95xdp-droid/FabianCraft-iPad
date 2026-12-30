/* First-person movement. The camera is the only facing frame. */
(function () {
  const FC = window.FC;
  const UP = new THREE.Vector3(0, 1, 0);
  const RADIUS = 0.3;
  const HEIGHT = 1.72;
  const EYE = 1.56;
  const GRAVITY = 28;
  const JUMP = 8.55;

  function createPlayer() {
    return {
      pos: new THREE.Vector3(0.5, 8, 0.5),
      vel: new THREE.Vector3(),
      onGround: false,
      flying: false,
      coyote: 0,
      jumpBuffer: 0,
      lastTap: -10,
      time: 0,
      bob: 0,
      justToggledFly: false,
      radius: RADIUS,
      height: HEIGHT,
      eye: EYE,
    };
  }

  // fwd (0,0,-1) × up (0,1,0) = right (1,0,0). crossVectors(fwd, UP) is that order.
  // If the look vector is straight up, horizontal forward is up × right from the camera matrix.
  function cameraBasis(camera, outFwd, outRight) {
    camera.updateWorldMatrix(true, false);
    camera.getWorldDirection(outFwd);
    outFwd.y = 0;
    if (outFwd.lengthSq() < 1e-8) {
      const e = camera.matrixWorld.elements;
      outRight.set(e[0], 0, e[2]);
      if (outRight.lengthSq() < 1e-8) {
        outFwd.set(0, 0, -1);
        outRight.set(1, 0, 0);
        return;
      }
      outRight.normalize();
      outFwd.set(outRight.z, 0, -outRight.x);
      if (outFwd.lengthSq() > 0) outFwd.normalize();
      return;
    }
    outFwd.normalize();
    outRight.crossVectors(outFwd, UP);
    if (outRight.lengthSq() > 0) outRight.normalize();
  }

  function overlaps(world, x, y, z, radius, height) {
    const minX = Math.floor(x - radius + 1e-4);
    const maxX = Math.floor(x + radius - 1e-4);
    const minY = Math.floor(y + 1e-4);
    const maxY = Math.floor(y + height - 1e-4);
    const minZ = Math.floor(z - radius + 1e-4);
    const maxZ = Math.floor(z + radius - 1e-4);
    for (let by = minY; by <= maxY; by++) {
      for (let bz = minZ; bz <= maxZ; bz++) {
        for (let bx = minX; bx <= maxX; bx++) {
          if (FC.isSolid(world.get(bx, by, bz))) return true;
        }
      }
    }
    return false;
  }

  function blocked(world, player) {
    return overlaps(world, player.pos.x, player.pos.y, player.pos.z, player.radius, player.height);
  }

  function moveAxis(world, player, axis, delta, allowStep) {
    if (delta === 0) return;
    const start = player.pos[axis];
    const startY = player.pos.y;
    player.pos[axis] = start + delta;
    if (!blocked(world, player)) return;

    player.pos[axis] = start;
    if (allowStep && axis !== "y") {
      player.pos.y = startY + 1;
      player.pos[axis] = start + delta;
      if (!blocked(world, player)) return;
      player.pos.y = startY;
      player.pos[axis] = start;
    }

    let lo = 0;
    let hi = 1;
    for (let i = 0; i < 10; i++) {
      const t = (lo + hi) * 0.5;
      player.pos[axis] = start + delta * t;
      if (blocked(world, player)) hi = t;
      else lo = t;
    }
    player.pos[axis] = start + delta * lo;
    if (axis === "y") {
      player.vel.y = 0;
      if (delta < 0) player.onGround = true;
    } else {
      player.vel[axis] = 0;
    }
  }

  function stickToGround(world, player, swimming) {
    if (player.flying || player.vel.y > 0) {
      player.onGround = false;
      return;
    }
    const startY = player.pos.y;
    const maxDrop = player.onGround && !swimming ? 1.05 : 0.12;
    player.pos.y = startY - maxDrop;
    const deep = blocked(world, player);
    player.pos.y = startY;
    if (!deep) {
      player.pos.y = startY - 0.08;
      const near = blocked(world, player);
      player.pos.y = startY;
      if (!near) {
        player.onGround = false;
        return;
      }
    }
    if (blocked(world, player)) {
      let lo = startY;
      let hi = startY + 3;
      for (let i = 0; i < 10; i++) {
        const mid = (lo + hi) * 0.5;
        player.pos.y = mid;
        if (blocked(world, player)) lo = mid;
        else hi = mid;
      }
      player.pos.y = hi;
      player.onGround = true;
      if (player.vel.y < 0) player.vel.y = 0;
      return;
    }
    let lo = startY - maxDrop;
    let hi = startY;
    for (let i = 0; i < 10; i++) {
      const mid = (lo + hi) * 0.5;
      player.pos.y = mid;
      if (blocked(world, player)) lo = mid;
      else hi = mid;
    }
    player.pos.y = hi;
    player.onGround = true;
    if (player.vel.y < 0) player.vel.y = 0;
  }

  function approach(cur, target, maxDelta) {
    const d = target - cur;
    if (Math.abs(d) <= maxDelta) return target;
    return cur + Math.sign(d) * maxDelta;
  }

  const _fwd = new THREE.Vector3();
  const _right = new THREE.Vector3();

  function updatePlayer(player, world, camera, input, dt) {
    player.justToggledFly = false;
    player.jumped = false;
    player.time += dt;
    if (input.jumpPressed) {
      if (player.time - player.lastTap < 0.28) {
        player.flying = !player.flying;
        player.vel.y = 0;
        player.justToggledFly = true;
        player.jumpBuffer = 0;
      } else {
        player.jumpBuffer = 0.14;
      }
      player.lastTap = player.time;
    } else if (player.jumpBuffer > 0) {
      player.jumpBuffer -= dt;
    }

    cameraBasis(camera, _fwd, _right);
    let ix = input.strafe;
    let iz = input.forward;
    const mag = Math.hypot(ix, iz);
    if (mag > 1) {
      ix /= mag;
      iz /= mag;
    }
    const wishX = _right.x * ix + _fwd.x * iz;
    const wishZ = _right.z * ix + _fwd.z * iz;

    const fx = Math.floor(player.pos.x);
    const fz = Math.floor(player.pos.z);
    const bodyWater = world.get(fx, Math.floor(player.pos.y + 0.35), fz) === FC.WATER;
    const headWater = world.get(fx, Math.floor(player.pos.y + player.eye), fz) === FC.WATER;
    const swimming = !player.flying && (bodyWater || headWater);

    let speed = input.sprint ? 8.4 : input.sneak ? 2.15 : 5.7;
    if (player.flying) speed = input.sprint ? 16 : 11.5;
    if (swimming) speed *= 0.58;

    const accel = player.flying ? 48 : player.onGround ? 90 : swimming ? 30 : 18;
    player.vel.x = approach(player.vel.x, wishX * speed, accel * dt);
    player.vel.z = approach(player.vel.z, wishZ * speed, accel * dt);

    if (player.flying) {
      player.vel.y = 0;
      if (input.jump) player.vel.y += speed;
      if (input.flyDown) player.vel.y -= speed;
      player.onGround = false;
    } else if (swimming) {
      player.vel.y -= 7 * dt;
      if (player.vel.y < -2.4) player.vel.y = -2.4;
      if (input.jump) player.vel.y = 4.6;
      else if (!headWater && bodyWater) {
        player.vel.y += 10 * dt;
        if (player.vel.y > 1.4) player.vel.y = 1.4;
      }
    } else {
      player.vel.y -= GRAVITY * dt;
      if (player.vel.y < -18) player.vel.y = -18;
      if (player.onGround) player.coyote = 0.1;
      else player.coyote -= dt;
      if (player.jumpBuffer > 0 && (player.onGround || player.coyote > 0)) {
        player.vel.y = JUMP;
        player.onGround = false;
        player.coyote = 0;
        player.jumpBuffer = 0;
        player.jumped = true;
      } else {
        player.jumped = false;
      }
    }

    const allowStep = player.onGround && !player.flying && !input.sneak && !swimming;
    player.onGround = false;
    moveAxis(world, player, "x", player.vel.x * dt, allowStep);
    moveAxis(world, player, "z", player.vel.z * dt, allowStep);
    moveAxis(world, player, "y", player.vel.y * dt, false);
    stickToGround(world, player, swimming);

    const speedH = Math.hypot(player.vel.x, player.vel.z);
    if (player.onGround && speedH > 0.8 && !input.reducedMotion) player.bob += dt * speedH * 1.55;
    const bob = player.onGround && speedH > 0.8 && !input.reducedMotion ? Math.sin(player.bob) * 0.04 : 0;
    camera.position.set(player.pos.x, player.pos.y + player.eye + bob, player.pos.z);
  }

  function raycast(world, ox, oy, oz, dx, dy, dz, maxDist, ignoreWater) {
    let x = Math.floor(ox);
    let y = Math.floor(oy);
    let z = Math.floor(oz);
    const stepX = dx >= 0 ? 1 : -1;
    const stepY = dy >= 0 ? 1 : -1;
    const stepZ = dz >= 0 ? 1 : -1;
    const tDeltaX = dx === 0 ? Infinity : Math.abs(1 / dx);
    const tDeltaY = dy === 0 ? Infinity : Math.abs(1 / dy);
    const tDeltaZ = dz === 0 ? Infinity : Math.abs(1 / dz);
    let tMaxX = dx === 0 ? Infinity : (dx > 0 ? x + 1 - ox : ox - x) * tDeltaX;
    let tMaxY = dy === 0 ? Infinity : (dy > 0 ? y + 1 - oy : oy - y) * tDeltaY;
    let tMaxZ = dz === 0 ? Infinity : (dz > 0 ? z + 1 - oz : oz - z) * tDeltaZ;
    let dist = 0;
    let nx = 0;
    let ny = 0;
    let nz = 0;
    for (let i = 0; i < 48; i++) {
      if (tMaxX < tMaxY && tMaxX < tMaxZ) {
        if (tMaxX > maxDist) return null;
        x += stepX;
        dist = tMaxX;
        tMaxX += tDeltaX;
        nx = -stepX;
        ny = 0;
        nz = 0;
      } else if (tMaxY < tMaxZ) {
        if (tMaxY > maxDist) return null;
        y += stepY;
        dist = tMaxY;
        tMaxY += tDeltaY;
        nx = 0;
        ny = -stepY;
        nz = 0;
      } else {
        if (tMaxZ > maxDist) return null;
        z += stepZ;
        dist = tMaxZ;
        tMaxZ += tDeltaZ;
        nx = 0;
        ny = 0;
        nz = -stepZ;
      }
      const id = world.get(x, y, z);
      if (id !== FC.AIR && (!ignoreWater || id !== FC.WATER)) {
        return { x: x, y: y, z: z, nx: nx, ny: ny, nz: nz, dist: dist, id: id };
      }
    }
    return null;
  }

  function blockHitsPlayer(player, bx, by, bz) {
    return (
      player.pos.x + player.radius > bx &&
      player.pos.x - player.radius < bx + 1 &&
      player.pos.y + player.height > by &&
      player.pos.y < by + 1 &&
      player.pos.z + player.radius > bz &&
      player.pos.z - player.radius < bz + 1
    );
  }

  FC.createPlayer = createPlayer;
  FC.cameraBasis = cameraBasis;
  FC.updatePlayer = updatePlayer;
  FC.raycast = raycast;
  FC.blockHitsPlayer = blockHitsPlayer;
  FC.playerOverlaps = overlaps;
})();
