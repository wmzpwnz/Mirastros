import * as T from 'three';
import { quality } from '../../core/quality';

// Schematic zodiac sectors, not astronomical longitudes. Aries starts at noon.
export function mount(
  canvas: HTMLCanvasElement,
  natal: number,
  current: number
) {
  const renderer = new T.WebGLRenderer({
    canvas,
    alpha: true,
    antialias: true,
  });
  const scene = new T.Scene();
  const camera = new T.OrthographicCamera(-1.22, 1.22, 1.22, -1.22, 0.1, 10);
  camera.position.z = 5;
  const group = new T.Group();
  scene.add(group, new T.AmbientLight(0xffedff, 1.1));
  const light = new T.DirectionalLight(0xfff4dc, 3);
  light.position.set(-2, 4, 3);
  scene.add(light);
  const gold = 0xffc879,
    silver = 0xc3dcff;
  function bead(index: number, radius: number, size: number, color: number) {
    const ball = new T.Mesh(
      new T.SphereGeometry(size, 24, 16),
      new T.MeshStandardMaterial({ color, roughness: 0.36, metalness: 0.28 })
    );
    const a = (index * Math.PI) / 6;
    ball.position.set(Math.sin(a) * radius, Math.cos(a) * radius, 0);
    group.add(ball);
  }
  for (const [r, sign, color] of [
    [0.72, natal, gold],
    [1, current, silver],
  ]) {
    group.add(
      new T.Mesh(
        new T.TorusGeometry(r, 0.008, 8, 100),
        new T.MeshBasicMaterial({ color, transparent: true, opacity: 0.65 })
      )
    );
    for (let i = 0; i < 12; i++) bead(i, r, i === sign ? 0.095 : 0.023, color);
  }
  bead(0, 0, 0.24, 0x9481ed);
  const budget = quality(navigator.hardwareConcurrency, devicePixelRatio);
  renderer.setPixelRatio(budget.ratio);
  renderer.setSize(220, 220, false);
  const draw = (angle: number) => {
    group.rotation.x = angle;
    renderer.render(scene, camera);
  };
  draw(0);
  let frame = 0;
  let start = 0;
  let last = -Infinity;
  function tick(t: number) {
    if (!start) start = t;
    const progress = Math.min(1, (t - start) / 720);
    if (progress === 1 || t - last >= 1000 / budget.fps - 1) {
      last = t;
      draw(0.55 * Math.sin(progress * Math.PI));
    }
    if (progress < 1) frame = requestAnimationFrame(tick);
  }
  frame = requestAnimationFrame(tick);
  return () => {
    cancelAnimationFrame(frame);
    group.children.forEach((child) => {
      if (child instanceof T.Mesh) {
        child.geometry.dispose();
        child.material.dispose();
      }
    });
    renderer.dispose();
  };
}
