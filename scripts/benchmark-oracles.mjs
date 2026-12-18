// Run in an isolated directory with @dimforge/rapier3d-compat@0.17.3.
import { performance } from 'node:perf_hooks';
const start = performance.now();
const { default: R } = await import('@dimforge/rapier3d-compat/rapier.es.js');
await R.init();
console.log('import + init ms', performance.now() - start);
for (const coin of [true, false]) {
  const n = coin ? 3 : 5;
  const world = new R.World({ x: 0, y: -9.81, z: 0 });
  world.createCollider(R.ColliderDesc.cuboid(10, 0.1, 10));
  const bodies = Array.from({ length: n }, (_, i) => {
    const body = world.createRigidBody(
      R.RigidBodyDesc.dynamic()
        .setTranslation(i - n / 2, 1.3, 0)
        .setAngvel({ x: 3, y: 6, z: 2 })
    );
    world.createCollider(
      coin ? R.ColliderDesc.cylinder(0.055, 0.46) : R.ColliderDesc.ball(0.46),
      body
    );
    return body;
  });
  let sum = 0;
  for (const physics of [false, true]) {
    const samples = [];
    for (let trial = 0; trial < 110; trial++) {
      bodies.forEach((b, i) => {
        b.setTranslation({ x: i - n / 2, y: 1.3, z: 0 }, true);
        b.setLinvel({ x: 0, y: 0, z: 0 }, true);
        b.setAngvel({ x: 3, y: 6, z: 2 }, true);
      });
      const begin = performance.now();
      for (let frame = 0; frame < 60; frame++) {
        if (physics) world.step();
        for (let i = 0; i < n; i++) {
          const t = Math.max(
            0,
            Math.min(1, ((frame * 1000) / 60 - i * 30) / 560)
          );
          sum += physics
            ? bodies[i].translation().y + bodies[i].rotation().y
            : Math.sin(Math.PI * t) * 24 +
              (1 - t) ** 2 * (coin ? 4 : 1) * Math.PI +
              Math.sin(i * 8) * 0.055;
        }
      }
      if (trial >= 10) samples.push(performance.now() - begin);
    }
    console.log(
      n,
      physics ? 'rapier' : 'curve',
      samples.sort((a, b) => a - b)[50],
      sum
    );
  }
  world.free();
}
