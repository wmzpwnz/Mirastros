import * as T from 'three';
import { quality } from '../../core/quality';
export type Piece = {
  symbol: string;
  turn?: number;
  coin: boolean;
  reversed?: boolean;
  open: boolean;
};
function engraving(piece: Piece) {
  const plate = document.createElement('canvas');
  plate.width = plate.height = 256;
  const c = plate.getContext('2d')!;
  c.translate(128, 128);
  if (piece.reversed) c.rotate(Math.PI);
  c.fillStyle = '#ffdd97';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.shadowColor = '#ffad46';
  c.shadowBlur = 12;
  if (piece.coin) {
    c.strokeStyle = '#ffce79';
    c.lineWidth = 6;
    for (const r of [109, 94]) {
      c.beginPath();
      c.arc(0, 0, r, 0, Math.PI * 2);
      c.stroke();
    }
    for (let i = 0; i < 32; i++) {
      c.rotate(Math.PI / 16);
      c.fillRect(0, 97, 3, 7);
    }
  }
  c.font = piece.coin ? 'bold 140px Georgia' : '160px serif';
  c.fillText(piece.symbol, 0, 4);
  const texture = new T.CanvasTexture(plate);
  texture.colorSpace = T.SRGBColorSpace;
  return texture;
}

export function mount(
  canvas: HTMLCanvasElement,
  pieces: Piece[],
  ready: () => void,
  fail: () => void
) {
  const renderer = new T.WebGLRenderer({
    canvas,
    alpha: true,
    antialias: true,
    powerPreference: 'low-power',
  });
  const config = quality(navigator.hardwareConcurrency, devicePixelRatio);
  renderer.setPixelRatio(config.ratio);
  const scene = new T.Scene(),
    camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 1000);
  camera.position.z = 500;
  const light = new T.DirectionalLight(0xffe6bc, 3.8);
  light.position.set(-2, 3, 4);
  const rim = new T.DirectionalLight(0x9eaaff, 3);
  rim.position.set(1, -1, 0.45);
  scene.add(light, rim, new T.AmbientLight(0xffedff, 0.65));
  const nodes = pieces.map((p) => {
    const group = new T.Group();
    const geo = p.coin
      ? new T.CylinderGeometry(0.46, 0.46, 0.11, 56).rotateX(Math.PI / 2)
      : new T.IcosahedronGeometry(0.46, 3).scale(0.97, 1.19, 0.49);
    const material = new T.MeshStandardMaterial({
      color: p.coin ? 0xc07832 : 0x393d50,
      roughness: p.coin ? 0.35 : 0.44,
      metalness: p.coin ? 0.53 : 0.26,
      flatShading: !p.coin,
    });
    group.add(new T.Mesh(geo, material));
    const texture = engraving(p);
    const glyph = new T.Mesh(
      new T.PlaneGeometry(p.coin ? 0.93 : 0.72, p.coin ? 0.93 : 0.86),
      new T.MeshBasicMaterial({ map: texture, transparent: true })
    );
    glyph.position.z = p.coin ? 0.061 : 0.229;
    group.add(glyph);
    scene.add(group);
    return {
      turn: p.turn,
      group,
      material,
      glyph,
      texture,
      geo,
      open: p.open,
      start: p.open ? performance.now() : -Infinity,
    };
  });
  let frame = 0,
    last = 0,
    dead = false;
  const host = canvas.parentElement!;
  function layout() {
    const rect = canvas.getBoundingClientRect();
    const { width: w, height: h } = rect;
    if (!w || !h) return;
    Object.assign(camera, {
      left: -w / 2,
      right: w / 2,
      top: h / 2,
      bottom: -h / 2,
    });
    camera.updateProjectionMatrix();
    renderer.setSize(w, h, false);
    host.querySelectorAll<HTMLElement>('[data-piece]').forEach((el, i) => {
      const b = el.getBoundingClientRect(),
        node = nodes[i];
      if (!node) return;
      node.group.position.set(
        b.left - rect.left + (b.width - w) / 2,
        rect.top - b.top + (h - b.height) / 2,
        0
      );
      node.group.scale.setScalar(b.width);
    });
    schedule();
  }
  function schedule() {
    if (!dead && !frame && !document.hidden)
      frame = requestAnimationFrame(render);
  }
  function render(now: number) {
    frame = 0;
    if (now - last < 1000 / config.fps - 1) {
      schedule();
      return;
    }
    last = now;
    let moving = false;
    nodes.forEach(({ group, open, start, glyph }, i) => {
      const t = open
        ? Math.min(1, Math.max(0, (now - start - i * 30) / 560))
        : 1;
      const spin = pieces[i].coin ? 4 : 1;
      group.rotation.set(
        0.08,
        (1 - t) ** 2 * spin * Math.PI,
        Math.sin(i * 8) * 0.055
      );
      group.position.z = Math.sin(Math.PI * t) * 24;
      glyph.visible = open && t > 0.25;
      moving ||= t < 1;
    });
    try {
      renderer.render(scene, camera);
      ready();
    } catch {
      fail();
      return;
    }
    if (moving) schedule();
  }
  const sizes = new ResizeObserver(layout);
  sizes.observe(host);
  canvas.addEventListener('webglcontextlost', fail);
  document.addEventListener('visibilitychange', schedule);
  layout();
  return {
    update(next: Piece[]) {
      nodes.forEach((node, i) => {
        const p = next[i];
        if (!p) return;
        if (p.coin && node.turn !== p.turn) {
          node.turn = p.turn;
          node.texture.dispose();
          node.texture = engraving(p);
          node.glyph.material.map = node.texture;
          node.start = performance.now();
        }
        if (node.open !== p.open) {
          node.open = next[i].open;
          node.start = performance.now();
        }
      });
      schedule();
    },
    dispose() {
      dead = true;
      cancelAnimationFrame(frame);
      sizes.disconnect();
      canvas.removeEventListener('webglcontextlost', fail);
      document.removeEventListener('visibilitychange', schedule);
      nodes.forEach((n) => {
        n.material.dispose();
        n.geo.dispose();
        n.texture.dispose();
        n.glyph.geometry.dispose();
        n.glyph.material.dispose();
      });
      renderer.dispose();
    },
  };
}
