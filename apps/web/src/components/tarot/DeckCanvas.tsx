'use client';
import { useEffect, useRef } from 'react';
import type {
  State,
  mount,
} from '../../../../../packages/mirastros-3d/scenes/tarot/table';
import styles from './TarotRitual.module.css';

export function DeckCanvas(state: State) {
  const element = useRef<HTMLCanvasElement>(null);
  const scene = useRef<ReturnType<typeof mount>>();
  const latest = useRef(state);
  useEffect(() => {
    latest.current = state;
    scene.current?.update(state);
  }, [state]);
  useEffect(() => {
    const canvas = element.current!;
    const host = canvas.parentElement!;
    if (
      !window.matchMedia ||
      !window.ResizeObserver ||
      !window.IntersectionObserver ||
      !window.WebGL2RenderingContext
    )
      return;
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    let generation = 0;
    function stop() {
      generation++;
      delete host.dataset.rendered;
      scene.current?.dispose();
      scene.current = undefined;
    }
    function start() {
      stop();
      if (motion.matches) return;
      const ticket = generation;
      import('../../../../../packages/mirastros-3d/scenes/tarot/table')
        .then(({ mount }) => {
          if (ticket !== generation) return;
          scene.current = mount(
            canvas,
            latest.current,
            () => {
              host.dataset.rendered = 'true';
            },
            stop
          );
        })
        .catch(() => {
          if (ticket === generation) stop();
        });
    }
    start();
    motion.addEventListener('change', start);
    return () => {
      motion.removeEventListener('change', start);
      stop();
    };
  }, []);
  return (
    <canvas ref={element} className={styles.deckCanvas} aria-hidden="true" />
  );
}
