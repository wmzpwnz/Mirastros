import { useEffect, useRef } from 'react';
import type {
  Piece,
  mount,
} from '../../../../../packages/mirastros-3d/scenes/oracles/objects';
import styles from './Live.module.css';

export function Pieces({ items }: { items: Piece[] }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const scene = useRef<ReturnType<typeof mount>>();
  const latest = useRef(items);
  useEffect(() => {
    latest.current = items;
    scene.current?.update(items);
  }, [items]);
  const identity = JSON.stringify(
    items.map((p) => (p.coin ? 'coin' : [p.symbol, p.reversed]))
  );
  useEffect(() => {
    if (
      !window.WebGL2RenderingContext ||
      !window.ResizeObserver ||
      !window.matchMedia
    )
      return;
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const element = canvas.current!,
      host = element.parentElement!;
    let version = 0;
    function stop() {
      version++;
      delete host.dataset.gl;
      scene.current?.dispose();
      scene.current = undefined;
    }
    function load() {
      stop();
      if (motion.matches) return;
      const ticket = version;
      import('../../../../../packages/mirastros-3d/scenes/oracles/objects')
        .then(({ mount }) => {
          if (version === ticket)
            scene.current = mount(
              element,
              latest.current,
              () => {
                host.dataset.gl = 'true';
              },
              stop
            );
        })
        .catch(() => {
          if (ticket === version) stop();
        });
    }
    load();
    motion.addEventListener('change', load);
    return () => {
      stop();
      motion.removeEventListener('change', load);
    };
  }, [identity]);
  return <canvas aria-hidden="true" ref={canvas} className={styles.objects} />;
}
