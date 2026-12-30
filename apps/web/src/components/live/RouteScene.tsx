import { useEffect, useRef } from 'react';
import styles from './Live.module.css';

export function RouteScene({ ship }: { ship: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (
      !window.WebGL2RenderingContext ||
      !window.matchMedia ||
      !window.IntersectionObserver ||
      !window.ResizeObserver
    )
      return;
    const canvas = ref.current!,
      host = canvas.parentElement!,
      motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const device = navigator as Navigator & {
      deviceMemory?: number;
      connection?: { saveData?: boolean };
    };
    if (device.connection?.saveData || (device.deviceMemory ?? 8) <= 2) return;
    let cleanup: (() => void) | undefined,
      version = 0;
    function stop() {
      version++;
      cleanup?.();
      cleanup = undefined;
      delete host.dataset.ready;
    }
    function load() {
      stop();
      if (motion.matches) return;
      const token = version;
      import('../../../../../packages/mirastros-3d/scenes/oracles/route')
        .then(({ mountRoute }) => {
          if (token === version)
            cleanup = mountRoute(canvas, ship, () => {
              if (version === token) host.dataset.ready = 'true';
            });
        })
        .catch(() => {
          if (token === version) stop();
        });
    }
    motion.addEventListener('change', load);
    canvas.addEventListener('webglcontextlost', stop);
    load();
    return () => {
      motion.removeEventListener('change', load);
      canvas.removeEventListener('webglcontextlost', stop);
      stop();
    };
  }, [ship]);
  return <canvas aria-hidden="true" ref={ref} className={styles.routeScene} />;
}
