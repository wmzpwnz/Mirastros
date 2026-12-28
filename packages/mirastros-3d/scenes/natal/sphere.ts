import * as T from 'three';
import { quality } from '../../core/quality';
import { houseArc, point, connections, radii, type Sky } from './geometry';

const hues: Record<string, number> = {
  sun: 0xffbd51,
  moon: 0xe9f3ff,
  mercury: 0xc2b3a5,
  venus: 0xffd5a5,
  mars: 0xe77251,
  jupiter: 0xe9b789,
  saturn: 0xffdaa0,
  uranus: 0x99eced,
  neptune: 0x679cff,
  pluto: 0xc6a3bd,
};
const tau = Math.PI * 2;
export function mount(
  canvas: HTMLCanvasElement,
  sky: Sky,
  select: (key: string) => void,
  failed: () => void
) {
  const renderer = new T.WebGLRenderer({
    canvas,
    alpha: true,
    antialias: true,
    powerPreference: 'low-power',
  });
  const profile = quality(navigator.hardwareConcurrency, devicePixelRatio);
  renderer.setPixelRatio(profile.ratio);
  const scene = new T.Scene(),
    globe = new T.Group();
  scene.add(globe);
  const camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 20);
  camera.position.z = 5;
  const lamp = new T.DirectionalLight(0xffefd6, 3);
  lamp.position.set(-4, 6, 3);
  scene.add(lamp, new T.AmbientLight(0xc3d7ff, 0.72));
  const resources = new Set<{ dispose(): void }>();
  function track<A extends { dispose(): void }>(a: A) {
    resources.add(a);
    return a;
  }
  const vec = (longitude: number, r: number) =>
    new T.Vector3(...point(longitude, sky.asc, r));
  function stroke(points: T.Vector3[], color: number, opacity: number) {
    const line = new T.Line(
      track(new T.BufferGeometry().setFromPoints(points)),
      track(
        new T.LineBasicMaterial({
          color,
          opacity,
          transparent: true,
          depthWrite: false,
        })
      )
    );
    globe.add(line);
    return line;
  }
  function orbit(radius: number, color: number, opacity: number) {
    return stroke(
      Array.from({ length: 129 }, (_, i) => vec((i * 360) / 128, radius)),
      color,
      opacity
    );
  }
  // Meridian cage, latitude parallels and graduated ecliptic.
  for (let i = 0; i < 8; i++) {
    const circle = orbit(1, 0x709bce, 0.19);
    circle.rotation.set(Math.PI / 2, 0, (i * tau) / 16, 'ZXY');
  }
  for (const z of [-0.8, -0.52, -0.27, 0.27, 0.52, 0.8])
    orbit(Math.sqrt(1 - z * z), 0x92c1f5, 0.13).position.z = z;
  for (const r of [0.825, 0.851, 1, 1.022]) orbit(r, 0xe6bb78, 0.76);
  const ticks: T.Vector3[] = [];
  for (let i = 0; i < 360; i += 2)
    ticks.push(
      vec(i, 1),
      vec(i, i % 30 === 0 ? 0.85 : i % 10 === 0 ? 0.957 : 0.981)
    );
  for (const lon of sky.houses.filter(Number.isFinite))
    ticks.push(vec(lon, 0.83), vec(lon, 0.693));
  globe.add(
    new T.LineSegments(
      track(new T.BufferGeometry().setFromPoints(ticks)),
      track(
        new T.LineBasicMaterial({
          color: 0xeec47c,
          transparent: true,
          opacity: 0.72,
        })
      )
    )
  );
  function symbol(text: string, pos: T.Vector3, size: number, color: string) {
    const image = document.createElement('canvas');
    image.width = image.height = 96;
    const ctx = image.getContext('2d')!;
    ctx.font = '68px "DejaVu Sans",serif';
    ctx.fillStyle = color;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text + '\uFE0E', 48, 51);
    const texture = track(new T.CanvasTexture(image));
    texture.colorSpace = T.SRGBColorSpace;
    const sprite = new T.Sprite(
      track(
        new T.SpriteMaterial({
          map: texture,
          transparent: true,
          depthTest: false,
          depthWrite: false,
        })
      )
    );
    sprite.position.copy(pos);
    sprite.scale.setScalar(size);
    sprite.renderOrder = 3;
    globe.add(sprite);
    return sprite;
  }
  Array.from('♈♉♊♋♌♍♎♏♐♑♒♓').forEach((glyph, i) =>
    symbol(glyph, vec(i * 30 + 15, 0.908), 0.116, '#ffdea6')
  );
  // Soft limb glow, shared by every marker. No external texture requests.
  const plate = document.createElement('canvas');
  plate.width = plate.height = 128;
  const brush = plate.getContext('2d')!;
  const fade = brush.createRadialGradient(64, 64, 0, 64, 64, 64);
  fade.addColorStop(0, '#ffffff');
  fade.addColorStop(0.38, '#ffffff60');
  fade.addColorStop(1, '#ffffff00');
  brush.fillStyle = fade;
  brush.fillRect(0, 0, 128, 128);
  const glowMap = track(new T.CanvasTexture(plate));
  const ball = track(new T.SphereGeometry(1, 32, 24));
  const levels = radii(sky);
  const nodes = sky.planets.map(({ key, longitude, glyph }, i) => {
    const orb = new T.Mesh(
      ball,
      track(
        new T.MeshStandardMaterial({
          color: hues[key] || 0xc8dfff,
          roughness: 0.7,
          transparent: true,
        })
      )
    );
    orb.position.copy(vec(longitude, levels[i]));
    orb.scale.setScalar(key === 'sun' ? 0.067 : 0.051);
    globe.add(orb);
    const glow = new T.Sprite(
      track(
        new T.SpriteMaterial({
          map: glowMap,
          color: hues[key] || 0xc8dfff,
          depthWrite: false,
          blending: T.AdditiveBlending,
        })
      )
    );
    glow.position.copy(orb.position);
    glow.scale.setScalar(key === 'sun' ? 0.41 : 0.29);
    globe.add(glow);
    const label = symbol(
      glyph,
      vec(longitude, levels[i] - 0.115),
      0.129,
      '#ebf3ff'
    );
    const ring = orbit(0.087, 0xffdb94, 1);
    ring.position.copy(orb.position);
    if (key === 'saturn') {
      const band = orbit(0.09, 0xe4c282, 0.95);
      band.rotation.x = 1.2;
      orb.add(band);
      band.scale.setScalar(1 / orb.scale.x);
    }
    return { key, orb, label, ring, glow };
  });
  const byKey = new Map(nodes.map((n) => [n.key, n]));
  const links = connections(sky).map((a) => {
    const start = byKey.get(a.planet1)!.orb.position,
      end = byKey.get(a.planet2)!.orb.position;
    const mid = start.clone().lerp(end, 0.5);
    mid.z = 0.48;
    const color =
      a.type === 'square' || a.type === 'opposition'
        ? 0xff8e9e
        : a.type === 'conjunction'
        ? 0xffdf8f
        : 0x8fdafe;
    return {
      a,
      line: stroke(
        new T.QuadraticBezierCurve3(start, mid, end).getPoints(40),
        color,
        0.6
      ),
    };
  });
  let tilt = -0.56,
    turn = 0,
    zoom = 1,
    token = 0,
    visible = true,
    disposed = false;
  function draw() {
    if (token || !visible || document.hidden || disposed) return;
    token = requestAnimationFrame(() => {
      token = 0;
      globe.rotation.set(tilt, 0, turn);
      camera.zoom = zoom;
      camera.updateProjectionMatrix();
      try {
        renderer.render(scene, camera);
      } catch {
        failed();
      }
    });
  }
  const sectors = Array.from({ length: 12 }, (_, i) => {
    const arc = houseArc(sky.houses, i + 1);
    if (!arc.length) return null;
    const points = arc.map((lon) => vec(lon, 0.83));
    const strip = track(
      new T.BufferGeometry().setFromPoints([
        ...points,
        ...arc.map((lon) => vec(lon, 0.693)),
      ])
    );
    const triangles: number[] = [];
    for (let j = 1; j < arc.length; j++) {
      const k = j + arc.length;
      triangles.push(j - 1, j, k, k, k - 1, j - 1);
    }
    strip.setIndex(triangles);
    const band = new T.Mesh(
      strip,
      track(
        new T.MeshBasicMaterial({
          color: 0xffbc58,
          transparent: true,
          opacity: 0.32,
          side: T.DoubleSide,
          depthWrite: false,
        })
      )
    );
    band.visible = false;
    globe.add(band);
    return band;
  });
  function focus(key?: string) {
    const house = sky.planets.find((p) => p.key === key)?.house;
    sectors.forEach((s, i) => {
      if (s) s.visible = i + 1 === house;
    });

    const related = new Set(
      connections(sky, key).flatMap((a) => [a.planet1, a.planet2])
    );
    for (const { a, line } of links) {
      line.visible = !key || a.planet1 === key || a.planet2 === key;
      line.material.opacity = key ? 1 : 0.54;
    }
    for (const n of nodes) {
      n.ring.visible = n.key === key;
      n.glow.material.opacity =
        n.key === key ? 0.94 : !key || related.has(n.key) ? 0.44 : 0.05;
      n.orb.children.forEach((b) => {
        b.visible = !key || n.key === key || related.has(n.key);
      });
      n.label.material.opacity = n.orb.material.opacity =
        !key || n.key === key || related.has(n.key) ? 1 : 0.26;
    }
    draw();
  }
  function resize() {
    const w = canvas.clientWidth,
      h = canvas.clientHeight;
    if (!w || !h) return;
    const unit = Math.min(w, h) / 2.16;
    Object.assign(camera, {
      left: -w / 2 / unit,
      right: w / 2 / unit,
      top: h / 2 / unit,
      bottom: -h / 2 / unit,
    });
    renderer.setSize(w, h, false);
    draw();
  }
  const sizes = new ResizeObserver(resize);
  sizes.observe(canvas);
  const observer = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    draw();
  });
  observer.observe(canvas);
  const abort = new AbortController(),
    options = { signal: abort.signal };
  document.addEventListener('visibilitychange', draw, options);
  canvas.addEventListener('webglcontextlost', failed, options);
  let drag:
    | {
        id: number;
        x: number;
        y: number;
        turn: number;
        tilt: number;
        moved: boolean;
      }
    | undefined;
  canvas.addEventListener(
    'pointerdown',
    (e) => {
      if (!e.isPrimary) return;
      canvas.setPointerCapture(e.pointerId);
      drag = {
        id: e.pointerId,
        x: e.clientX,
        y: e.clientY,
        tilt,
        turn,
        moved: false,
      };
    },
    options
  );
  canvas.addEventListener(
    'pointermove',
    (e) => {
      if (drag?.id !== e.pointerId) return;
      const dx = e.clientX - drag.x,
        dy = e.clientY - drag.y;
      if (Math.hypot(dx, dy) < 5 && !drag.moved) return;
      drag.moved = true;
      turn = drag.turn + dx * 0.009;
      tilt = T.MathUtils.clamp(drag.tilt + dy * 0.008, -1.15, 1.15);
      draw();
    },
    options
  );
  canvas.addEventListener(
    'pointercancel',
    () => {
      drag = undefined;
    },
    options
  );
  canvas.addEventListener(
    'pointerup',
    (e) => {
      if (drag?.id !== e.pointerId) return;
      const moved = drag.moved;
      drag = undefined;
      if (moved) return;
      const rect = canvas.getBoundingClientRect();
      let best = 21,
        key = '';
      for (const n of nodes)
        for (const obj of [n.orb, n.label]) {
          const p = obj.getWorldPosition(new T.Vector3()).project(camera);
          const d = Math.hypot(
            ((p.x + 1) * rect.width) / 2 + rect.left - e.clientX,
            ((1 - p.y) * rect.height) / 2 + rect.top - e.clientY
          );
          if (d < best) {
            key = n.key;
            best = d;
          }
        }
      if (key) select(key);
    },
    options
  );
  resize();
  return {
    focus,
    control(action: string) {
      if (action === 'reset') {
        turn = 0;
        tilt = -0.56;
        zoom = 1;
      }
      if (action === 'left') turn += tau / 12;
      if (action === 'right') turn -= tau / 12;
      if (action === 'zoom') zoom = zoom === 1 ? 1.32 : 1;
      if (action === 'tilt') tilt = tilt === 0 ? -0.56 : 0;
      draw();
    },
    dispose() {
      disposed = true;
      cancelAnimationFrame(token);
      abort.abort();
      sizes.disconnect();
      observer.disconnect();
      resources.forEach((r) => r.dispose());
      renderer.dispose();
    },
  };
}
