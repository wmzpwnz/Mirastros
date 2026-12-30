import * as T from 'three';
import { quality } from '../../core/quality';

// The timeline only illustrates the selected pair. No draw or reading happens here.
export function mountRoute(
  canvas: HTMLCanvasElement,
  ship: number,
  ready: () => void
) {
  const renderer = new T.WebGLRenderer({
    canvas,
    alpha: true,
    antialias: true,
    powerPreference: 'low-power',
  });
  const options = quality(
    navigator.hardwareConcurrency,
    window.devicePixelRatio || 1
  );
  renderer.setPixelRatio(options.ratio);
  const scene = new T.Scene(),
    camera = new T.OrthographicCamera(-4.5, 4.5, 1.5, -1.5, 0.1, 40);
  camera.position.set(0, 1.3, 10);
  camera.lookAt(0, 0, 0);
  const light = new T.DirectionalLight(0xffedcc, 3.8);
  light.position.set(-2, 5, 4);
  scene.add(light, new T.HemisphereLight(0xc3ceff, 0x855640, 2));
  const gold = new T.MeshStandardMaterial({
    color: 0xe9b359,
    metalness: 0.48,
    roughness: 0.36,
  });
  const ivory = new T.MeshStandardMaterial({
    color: 0xffe6be,
    side: T.DoubleSide,
  });
  const thread = new T.LineBasicMaterial({ color: 0xe9bd78 });
  const wave = new T.LineBasicMaterial({
    color: 0xa299e2,
    transparent: true,
    opacity: 0.46,
  });
  function line(parent: T.Object3D, points: T.Vector3[], material = thread) {
    const node = new T.Line(
      new T.BufferGeometry().setFromPoints(points),
      material
    );
    parent.add(node);
    return node;
  }
  function mesh(
    parent: T.Object3D,
    geometry: T.BufferGeometry,
    x: number,
    y: number,
    z: number,
    material = gold
  ) {
    const node = new T.Mesh(geometry, material);
    node.position.set(x, y, z);
    parent.add(node);
    return node;
  }
  const water = new T.Group();
  scene.add(water);
  for (let row = 0; row < 8; row++) {
    line(
      water,
      Array.from(
        { length: 100 },
        (_, i) =>
          new T.Vector3(
            (i - 50) * 0.1,
            -0.77 + 0.065 * Math.sin(i * 0.26 + row),
            row * 0.56 - 1
          )
      ),
      wave
    );
  }
  const curve = new T.QuadraticBezierCurve3(
    new T.Vector3(-3.4, -0.14, 0),
    new T.Vector3(0, 2.52, -2),
    new T.Vector3(3.4, -0.14, 0)
  );
  const path = line(scene, curve.getPoints(90));
  const flare = mesh(scene, new T.OctahedronGeometry(0.12), 0, 0, 0, ivory);
  const symbols = [-1, 1].map((side, i) => {
    const group = new T.Group();
    scene.add(group);
    group.position.set(side * 3.4, -0.42, 0);
    if (ship === i) {
      const hull = new T.CylinderGeometry(0.68, 0.4, 0.32, 8);
      hull.scale(1, 1, 0.46);
      mesh(group, hull, 0, -0.17, 0);
      mesh(group, new T.CylinderGeometry(0.017, 0.027, 1.22, 8), 0, 0.55, 0);
      for (const dir of [-1, 1]) {
        const sail = new T.Shape();
        sail.moveTo(0.05 * dir, 0.12);
        sail.lineTo(0.05 * dir, dir === 1 ? 0.93 : 1.13);
        sail.quadraticCurveTo(0.29 * dir, 0.42, 0.54 * dir, 0.12);
        mesh(group, new T.ShapeGeometry(sail), 0, 0, 0, ivory);
      }
    } else if (ship !== -1) {
      mesh(group, new T.BoxGeometry(1.13, 0.77, 0.1), 0, 0.2, 0, ivory);
      line(group, [
        new T.Vector3(-0.55, 0.57, 0.06),
        new T.Vector3(0, 0.15, 0.07),
        new T.Vector3(0.55, 0.57, 0.06),
      ]);
      mesh(
        group,
        new T.CylinderGeometry(0.115, 0.115, 0.08, 16).rotateX(Math.PI / 2),
        0,
        0.16,
        0.08
      );
    } else {
      mesh(group, new T.TorusGeometry(0.45, 0.018, 8, 56), 0, 0.25, 0);
      mesh(group, new T.OctahedronGeometry(0.28), 0, 0.25, 0, ivory);
    }
    return group;
  });
  let start = 0,
    last = 0,
    frame = 0,
    active = false;
  function draw(now: number) {
    if (!active) return;
    if (!start) start = now;
    const t = Math.min((now - start) / 2600, 1);
    if (t < 1) frame = requestAnimationFrame(draw);
    if (t < 1 && now - last < 1000 / options.fps) return;
    last = now;
    const f = t * t * (3 - 2 * t);
    path.geometry.setDrawRange(0, 1 + Math.round(90 * f));
    flare.position.copy(curve.getPoint(f));
    flare.rotation.y = t * 10;
    symbols.forEach((g, i) => {
      const phase = Math.min(1, Math.max(0, (t - i * 0.45) * 2));
      g.rotation.y = (1 - phase) ** 3 * 1.35;
      g.rotation.z = Math.sin(t * 12 + i) * 0.075;
    });
    water.position.x = Math.sin(t * 6) * 0.18;
    renderer.render(scene, camera);
    ready();
  }
  const resize = new ResizeObserver(() => {
    if (!canvas.clientWidth) return;
    renderer.setSize(canvas.clientWidth, canvas.clientHeight, false);
    if (active) {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(draw);
    }
  });
  resize.observe(canvas);
  const observer = new IntersectionObserver(([entry]) => {
    active = entry.isIntersecting;
    cancelAnimationFrame(frame);
    if (active) frame = requestAnimationFrame(draw);
  });
  observer.observe(canvas);
  return () => {
    active = false;
    cancelAnimationFrame(frame);
    observer.disconnect();
    resize.disconnect();
    const materials = new Set<T.Material>();
    scene.traverse((node) => {
      if (node instanceof T.Mesh || node instanceof T.Line) {
        node.geometry.dispose();
        materials.add(node.material);
      }
    });
    materials.forEach((m) => m.dispose());
    renderer.dispose();
  };
}
