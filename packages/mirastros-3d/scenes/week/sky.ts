import * as T from 'three';
import { quality } from '../../core/quality';
import { points } from './geometry';

export function mount(
  canvas: HTMLCanvasElement,
  counts: number[],
  active: number
) {
  const renderer = new T.WebGLRenderer({
    canvas,
    alpha: true,
    antialias: true,
  });
  const scene = new T.Scene();
  const camera = new T.OrthographicCamera(0, 1, 100, 0, 1, 500);
  camera.position.z = 250;
  const budget = quality(navigator.hardwareConcurrency, devicePixelRatio);
  renderer.setPixelRatio(budget.ratio);
  const data = points(counts);
  const light = new T.DirectionalLight(0xffefd7, 3);
  light.position.set(-2, 3, 2);
  scene.add(light, new T.AmbientLight(0xc9bbff, 1.3));
  const geometry = new T.SphereGeometry(1, 28, 18);
  const gold = new T.MeshStandardMaterial({
    color: 0xffcb74,
    metalness: 0.3,
    roughness: 0.36,
  });
  const violet = new T.MeshStandardMaterial({
    color: 0xb6a5ff,
    metalness: 0.2,
    roughness: 0.44,
  });
  const dim = new T.MeshBasicMaterial({ color: 0x756489 });
  const stars = data.map(() => new T.Mesh(geometry, violet as T.Material));
  const halo = new T.Mesh(
    new T.TorusGeometry(1, 0.035, 6, 64),
    new T.MeshBasicMaterial({ color: 0xffde9d })
  );
  scene.add(...stars, halo);
  let frame = 0,
    width = 0;
  function paint(t: number) {
    stars.forEach((star, i) => {
      const p = data[i];
      star.position.set(p.x * width, 100 - p.y, i === active ? 15 : 0);
      star.material = i === active ? gold : p.filled ? violet : dim;
      star.scale.setScalar(
        p.radius * (i === active ? 1 + 0.27 * Math.sin(t * Math.PI) : 1)
      );
    });
    halo.position.copy(stars[active].position);
    halo.scale.setScalar(data[active].radius + 4);
    halo.rotation.x = 0.8 * Math.sin(t * Math.PI);
    renderer.render(scene, camera);
  }
  const resize = () => {
    width = canvas.clientWidth;
    if (!width) return;
    renderer.setSize(width, 100, false);
    camera.right = width;
    camera.updateProjectionMatrix();
    paint(1);
  };
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  resize();
  return {
    select(i: number) {
      cancelAnimationFrame(frame);
      active = i;
      const start = performance.now();
      let last = -Infinity;
      function tick(time: number) {
        const t = Math.min(1, Math.max(0, (time - start) / 460));
        if (t === 1 || time - last >= 1000 / budget.fps - 1) {
          last = time;
          paint(t);
        }
        if (t < 1) frame = requestAnimationFrame(tick);
      }
      frame = requestAnimationFrame(tick);
    },
    dispose() {
      cancelAnimationFrame(frame);
      observer.disconnect();
      for (const resource of [
        geometry,
        gold,
        violet,
        dim,
        halo.geometry,
        halo.material,
        renderer,
      ])
        resource.dispose();
    },
  };
}
