import {
  AmbientLight,
  TextureLoader,
  SRGBColorSpace,
  PointLight,
  BufferGeometry,
  Float32BufferAttribute,
  Points,
  PointsMaterial,
  BoxGeometry,
  DirectionalLight,
  Mesh,
  MeshStandardMaterial,
  OrthographicCamera,
  Scene,
  WebGLRenderer,
} from 'three';
import { tarotBack } from '../../materials/tarotBack';
import { quality } from '../../core/quality';
import { pose } from './layout';

export type State = {
  back: string | null;
  page: number;
  fan: number[];
  choices: number[];
  focus: number;
};
export function mount(
  canvas: HTMLCanvasElement,
  initial: State,
  ready: () => void,
  fail: () => void
) {
  const stage = canvas.parentElement!;
  const level = quality(navigator.hardwareConcurrency, window.devicePixelRatio);
  const renderer = new WebGLRenderer({
    canvas,
    alpha: true,
    antialias: level.fps === 60,
    powerPreference: 'low-power',
  });
  renderer.setPixelRatio(level.ratio);
  const scene = new Scene();
  const camera = new OrthographicCamera(-1, 1, 1, -1, 1, 2000);
  camera.position.z = 1000;
  const key = new DirectionalLight(0xffedcd, 2.4);
  const glint = new PointLight(0xffcf77, 0, 0, 2);
  scene.add(glint, key, new AmbientLight(0xffedff, 1.8));
  const map = tarotBack();
  const edge = new MeshStandardMaterial({
    color: 0xe9ad59,
    roughness: 0.43,
    metalness: 0.28,
  });
  const geometry = new BoxGeometry(1, 1.65, 0.029);
  const cards = Array.from({ length: 6 }, () => {
    const back = new MeshStandardMaterial({
      map,
      roughness: 0.5,
      transparent: true,
    });
    const mesh = new Mesh(geometry, [edge, edge, edge, edge, back, edge]);
    scene.add(mesh);
    return { mesh, back, lift: 0, taken: 0 };
  });
  // A single short burst follows the chosen slot. No ambient render loop.
  const sparksGeometry = new BufferGeometry();
  const positions = new Float32BufferAttribute(new Float32Array(24 * 3), 3);
  sparksGeometry.setAttribute('position', positions);
  const gold = new PointsMaterial({
    color: 0xffdd91,
    transparent: true,
    size: 2,
    depthWrite: false,
  });
  const sparks = new Points(sparksGeometry, gold);
  sparks.frustumCulled = false;
  scene.add(sparks);
  let pickedAt = -Infinity,
    pickedSlot = -1;
  let state = initial,
    start = performance.now(),
    previous = 0,
    frame = 0,
    visible = true,
    disposed = false;
  let width = 0,
    first = true,
    intro = true,
    reshuffle = false;
  let direction = 0;
  // Only public same-origin artwork. Leave the engraved plate visible on failure.
  const source = initial.back && new URL(initial.back, location.href);
  const artwork =
    source && source.origin === location.origin
      ? new TextureLoader().load(source.href, (texture) => {
          if (disposed) {
            texture.dispose();
            return;
          }
          texture.colorSpace = SRGBColorSpace;
          for (const card of cards) card.back.map = texture;
          schedule();
        })
      : undefined;
  function schedule() {
    if (!frame && !disposed && visible && !document.hidden)
      frame = requestAnimationFrame(render);
  }
  function render(now: number) {
    frame = 0;
    if (now - previous < 1000 / level.fps - 1) {
      schedule();
      return;
    }
    const ease = 1 - Math.exp(-Math.min(60, now - previous) / 72);
    previous = now;
    let moving = false;
    const time = Math.max(0, now - start);
    const life = (now - pickedAt) / 640;
    sparks.visible = pickedSlot >= 0 && life < 1;
    if (sparks.visible) {
      moving = true;
      gold.opacity = 1 - life;
      const center = pose(pickedSlot, 1, 0, 0, width);
      for (let i = 0; i < positions.count; i++) {
        const angle = i * 2.4;
        const r = width * (0.32 + life * (0.38 + (i % 5) * 0.1));
        positions.setXYZ(
          i,
          center.x + r * Math.cos(angle),
          center.y + r * Math.sin(angle) + life * width * 0.32,
          width * 2
        );
      }
      positions.needsUpdate = true;
    }
    key.position.set(
      Math.sin(Math.min(1, time / 800) * Math.PI * 1.3 - 2),
      0.42,
      1.3
    );
    glint.intensity = 0;
    cards.forEach((card, i) => {
      const progress = direction
        ? Math.min(
            1,
            Math.max(0, (time - (direction > 0 ? i : 5 - i) * 21) / 310)
          )
        : Math.min(1, Math.max(0, (time - i * 29) / 580));
      const slide = direction * (1 - progress) ** 3;
      const open = !state.fan.length
        ? 0
        : direction
        ? 1
        : reshuffle
        ? Math.cos(Math.PI * progress) ** 2
        : 1 - (1 - progress) ** 3;
      const taken = Number(state.choices.includes(state.fan[i]));
      const lift = Number(state.focus === i && !!state.fan.length && !taken);
      card.lift += (lift - card.lift) * ease;
      card.taken += (taken - card.taken) * ease;
      if (Math.abs(lift - card.lift) + Math.abs(taken - card.taken) > 0.002)
        moving = true;
      const p = pose(i, open, card.lift, card.taken, width);
      const rise = intro ? (1 - progress) ** 3 : 0;
      const sweep = reshuffle
        ? Math.sin(progress * Math.PI * 2) * (i % 2 ? 1 : -1) * width * 0.61
        : 0;
      card.mesh.position.set(
        p.x + sweep + slide * width * 6.4,
        p.y + rise * width,
        p.z + rise * width * 0.7
      );
      card.mesh.rotation.set(
        p.tilt + rise * 0.85,
        (sweep / width) * 0.38 + slide * 0.65,
        p.rotation
      );
      card.mesh.scale.setScalar(width * p.scale);
      // A local reflection travels across the lifted back, then fades with it.
      if (i === pickedSlot && life >= 0 && life < 0.32) {
        const t = life / 0.32;
        glint.position.copy(card.mesh.position);
        glint.position.x += width * (t - 0.5);
        glint.position.y += width * (t - 0.5) * 1.4;
        glint.position.z += width * 0.31;
        glint.distance = width * 0.8;
        glint.intensity = width ** 2 * 0.32 * Math.sin(Math.PI * t);
      }
      card.mesh.visible = card.taken < 0.985;
      card.back.opacity = 1 - card.taken;
      card.back.emissive.setRGB(0.13, 0.058, 0.018).multiplyScalar(card.lift);
    });
    try {
      renderer.render(scene, camera);
    } catch {
      fail();
      return;
    }
    if (first) {
      first = false;
      ready();
    }
    if (moving || time < 820) schedule();
  }
  function resize() {
    const w = stage.clientWidth,
      h = stage.clientHeight;
    width = stage.querySelector('button')?.offsetWidth || w / 6;
    if (!w || !h || !width) return;
    renderer.setSize(w, h, false);
    Object.assign(camera, {
      left: -w / 2,
      right: w / 2,
      top: h / 2,
      bottom: -h / 2,
    });
    camera.updateProjectionMatrix();
    schedule();
  }
  const sizes = new ResizeObserver(resize);
  sizes.observe(stage);
  const visibility = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    schedule();
  });
  visibility.observe(stage);
  canvas.addEventListener('webglcontextlost', fail);
  document.addEventListener('visibilitychange', schedule);
  resize();
  return {
    update(next: State) {
      if (next.fan !== state.fan) {
        start = performance.now();
        intro = false;
        direction =
          next.page === state.page
            ? 0
            : (next.page - state.page + 13) % 13 === 1
            ? 1
            : -1;
        reshuffle = !!state.fan.length && !direction;
        for (const [i, card] of cards.entries()) {
          card.lift = 0;
          card.taken = Number(next.choices.includes(next.fan[i]));
        }
      }
      if (next.choices.length > state.choices.length) {
        pickedSlot = next.fan.indexOf(next.choices[next.choices.length - 1]);
        pickedAt = performance.now();
      } else if (next.choices !== state.choices || next.fan !== state.fan)
        pickedSlot = -1;
      state = next;
      schedule();
    },
    dispose() {
      disposed = true;
      cancelAnimationFrame(frame);
      sizes.disconnect();
      visibility.disconnect();
      canvas.removeEventListener('webglcontextlost', fail);
      document.removeEventListener('visibilitychange', schedule);
      cards.forEach((c) => c.back.dispose());
      sparksGeometry.dispose();
      gold.dispose();
      geometry.dispose();
      artwork?.dispose();
      map.dispose();
      edge.dispose();
      renderer.dispose();
    },
  };
}
