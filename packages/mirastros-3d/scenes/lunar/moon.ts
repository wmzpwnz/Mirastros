import * as T from 'three';
import { quality } from '../../core/quality';
import { direction } from './phase';

export function mount(
  canvas: HTMLCanvasElement,
  percent: number,
  waxing: boolean,
  ready: () => void,
  fail: () => void
) {
  const { x, z } = direction(percent, waxing);
  const renderer = new T.WebGLRenderer({
    canvas,
    alpha: true,
    antialias: true,
    powerPreference: 'low-power',
  });
  const profile = quality(navigator.hardwareConcurrency, devicePixelRatio);
  renderer.setPixelRatio(profile.ratio);
  const scene = new T.Scene(),
    camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 10);
  camera.position.z = 4;
  const sun = new T.DirectionalLight(0xfff9ec, 5.6);
  sun.position.set(x, 0, z);
  const geometry = new T.SphereGeometry(0.99, 96, 64);
  const loader = new T.TextureLoader();
  let live = true,
    loaded = 0;
  function draw() {
    if (!live || loaded < 2) return;
    try {
      renderer.render(scene, camera);
      ready();
    } catch {
      fail();
    }
  }
  function complete() {
    loaded++;
    draw();
  }
  const map = loader.load(
    '/images/lunar/albedo.jpg',
    complete,
    undefined,
    fail
  );
  map.colorSpace = T.SRGBColorSpace;
  const bumpMap = loader.load(
    '/images/lunar/relief.jpg',
    complete,
    undefined,
    fail
  );
  const material = new T.MeshPhongMaterial({
    map,
    bumpMap,
    bumpScale: 0.012,
    specular: 0x050506,
  });
  const moon = new T.Mesh(geometry, material);
  moon.rotation.y = -Math.PI / 2;
  scene.add(sun, new T.AmbientLight(0x8496cf, 0.55), moon);
  function resize() {
    const size = canvas.clientWidth;
    if (size) {
      renderer.setSize(size, size, false);
      draw();
    }
  }
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  resize();
  canvas.addEventListener('webglcontextlost', fail);
  return () => {
    live = false;
    observer.disconnect();
    canvas.removeEventListener('webglcontextlost', fail);
    geometry.dispose();
    map.dispose();
    bumpMap.dispose();
    material.dispose();
    renderer.dispose();
  };
}
