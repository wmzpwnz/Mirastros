import * as T from 'three';
import { quality } from '../../core/quality';
import { anchors, plotted, type Node } from './geometry';

export function mount(
  canvas: HTMLCanvasElement,
  nodes: Node[],
  selected: string,
  reduce: boolean
) {
  const host = canvas.parentElement!;
  const scene = new T.Scene(),
    board = new T.Group();
  const renderer = new T.WebGLRenderer({
    canvas,
    alpha: true,
    antialias: true,
    powerPreference: 'low-power',
  });
  const level = quality(navigator.hardwareConcurrency, devicePixelRatio);
  renderer.setPixelRatio(level.ratio);
  const camera = new T.OrthographicCamera(-50, 50, 50, -50, 1, 300);
  camera.position.z = 150;
  const light = new T.DirectionalLight(0xffedff, 3);
  light.position.set(-2, 3, 4);
  scene.add(board, light, new T.AmbientLight(0xc8bcff, 1.3));
  const metal = new T.MeshStandardMaterial({
    color: 0xaf9bcb,
    metalness: 0.6,
    roughness: 0.36,
  });
  const ivory = new T.MeshStandardMaterial({
    color: 0xffe6bd,
    emissive: 0x684639,
    metalness: 0.35,
  });
  const silver = new T.MeshStandardMaterial({
    color: 0xf2daff,
    emissive: 0x633f95,
  });
  const ring = new T.TorusGeometry(1, 0.018, 8, 56);
  const token = new T.CylinderGeometry(5.4, 5.6, 1.7, 48);
  token.rotateX(Math.PI / 2);
  const gems = nodes.filter(plotted).map((n) => {
    const el = Array.from(
      host.querySelectorAll<HTMLButtonElement>('[data-key]')
    ).find((e) => e.dataset.key === n.key)!;
    const body = new T.Mesh(token, metal);
    body.position.set(n.x - 50, 50 - n.y, 1);
    const rim = new T.Mesh(ring, silver);
    rim.scale.setScalar(6);
    rim.position.z = 1;
    body.add(rim);
    board.add(body);
    return { el, key: n.key, body, rim };
  });
  const grid = new T.LineBasicMaterial({
    color: 0xbba0de,
    transparent: true,
    opacity: 0.58,
  });
  const segments: T.Vector3[] = [];
  for (const radius of [10, 26, 43, 47]) {
    const hoop = new T.Mesh(new T.TorusGeometry(radius, 0.09, 6, 144), metal);
    board.add(hoop);
  }
  for (let i = 0; i < 120; i++) {
    const a = (i * Math.PI) / 60;
    for (const r of [45, i % 5 ? 45.6 : 46.8])
      segments.push(new T.Vector3(r * Math.cos(a), r * Math.sin(a), 0));
  }
  for (const [a, b] of [
    ['left', 'top'],
    ['top', 'right'],
    ['right', 'bottom'],
    ['bottom', 'left'],
    ['nw', 'ne'],
    ['ne', 'se'],
    ['se', 'sw'],
    ['sw', 'nw'],
    ['left', 'right'],
    ['top', 'bottom'],
    ['nw', 'se'],
    ['ne', 'sw'],
  ]) {
    const ends = [a, b].map((k) => gems.find((g) => g.key === k));
    if (ends[0] && ends[1])
      for (const e of ends) segments.push(e!.body.position.clone().setZ(0));
  }
  board.add(
    new T.LineSegments(new T.BufferGeometry().setFromPoints(segments), grid)
  );
  const cables = gems.map((g) => {
    const geo = new T.BufferGeometry();
    const points = new T.Float32BufferAttribute(new Float32Array(33 * 3), 3);
    geo.setAttribute('position', points);
    const line = new T.Line(geo, new T.LineBasicMaterial({ color: 0xffe1ae }));
    line.frustumCulled = false;
    board.add(line);
    return { line, points, g };
  });
  const ray = new T.Vector3();
  let frame = 0,
    tilt = 0;
  function paint() {
    board.rotation.set(-0.35, tilt * 0.3, 0);
    const target = gems.find((g) => g.key === selected);
    for (const { g, line, points } of cables) {
      line.visible = !!target && g.body.material === ivory;
      if (!line.visible || !target) continue;
      for (let i = 0; i <= 32; i++) {
        const t = i / 32;
        ray.lerpVectors(g.body.position, target.body.position, t);
        points.setXYZ(i, ray.x, ray.y, ray.z + Math.sin(Math.PI * t) * 5);
      }
      points.needsUpdate = true;
    }
    renderer.render(scene, camera);
    for (const { body, el } of gems) {
      ray.set(0, 0, 1).applyMatrix4(body.matrixWorld).project(camera);
      el.style.left = (ray.x + 1) * 50 + '%';
      el.style.top = (1 - ray.y) * 50 + '%';
    }
  }
  function update(key: string, angle: number) {
    selected = key;
    const sources = anchors(nodes, key);
    const from = gems.map((g) => g.body.position.z),
      startTilt = tilt;
    const to = gems.map((g) => {
      g.body.material =
        g.key === key ? silver : sources.includes(g.key) ? ivory : metal;
      g.rim.material = g.body.material;
      return g.key === key ? 9 : sources.includes(g.key) ? 5 : 1;
    });
    cancelAnimationFrame(frame);
    const start = performance.now();
    let last = -Infinity;
    function tick(now: number) {
      const t = reduce ? 1 : Math.min(1, Math.max(0, (now - start) / 440));
      if (t === 1 || now - last >= 1000 / level.fps - 1) {
        const ease = 1 - (1 - t) ** 3;
        gems.forEach(
          (g, i) => (g.body.position.z = from[i] + (to[i] - from[i]) * ease)
        );
        tilt = startTilt + (angle - startTilt) * ease;
        paint();
        last = now;
      }
      if (t < 1) frame = requestAnimationFrame(tick);
    }
    tick(start);
  }
  const resize = () => {
    renderer.setSize(canvas.clientWidth, canvas.clientHeight, false);
    paint();
  };
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  resize();
  return {
    update,
    dispose() {
      cancelAnimationFrame(frame);
      observer.disconnect();
      const resources = new Set<{ dispose: () => void }>([
        metal,
        ivory,
        silver,
        ring,
        token,
      ]);
      board.traverse((o) => {
        if (o instanceof T.Mesh || o instanceof T.Line) {
          resources.add(o.geometry);
          resources.add(o.material);
        }
      });
      resources.forEach((r) => r.dispose());
      renderer.dispose();
      for (const { el, key } of gems) {
        const n = nodes.find((p) => p.key === key)!;
        el.style.left = n.x + '%';
        el.style.top = n.y + '%';
      }
    },
  };
}
