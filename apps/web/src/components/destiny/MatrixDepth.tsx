'use client';
import { useEffect, useRef, useState } from 'react';
import type { Node } from '../../../../../packages/mirastros-3d/scenes/matrix/geometry';
import type { mount } from '../../../../../packages/mirastros-3d/scenes/matrix/scene';
import styles from './MatrixAtlas.module.css';
export function MatrixDepth({
  nodes,
  selected,
  angle,
  onFail,
}: {
  nodes: Node[];
  selected: string;
  angle: number;
  onFail: () => void;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const scene = useRef<ReturnType<typeof mount>>();
  const current = useRef({ selected, angle });
  useEffect(() => {
    current.current = { selected, angle };
    scene.current?.update(selected, angle);
  }, [selected, angle]);
  useEffect(() => {
    const canvas = ref.current!,
      host = canvas.parentElement!;
    let live = true;
    const fail = () => {
      if (live) onFail();
    };
    if (!window.WebGL2RenderingContext || !window.ResizeObserver) {
      fail();
      return;
    }
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    canvas.addEventListener('webglcontextlost', fail);
    motion.addEventListener?.('change', fail);
    import('../../../../../packages/mirastros-3d/scenes/matrix/scene')
      .then(({ mount }) => {
        if (!live) return;
        const { selected, angle } = current.current;
        scene.current = mount(canvas, nodes, selected, motion.matches);
        scene.current.update(selected, angle);
        host.dataset.depth = 'true';
      })
      .catch(fail);
    return () => {
      live = false;
      delete host.dataset.depth;
      motion.removeEventListener?.('change', fail);
      canvas.removeEventListener('webglcontextlost', fail);
      scene.current?.dispose();
      scene.current = undefined;
    };
  }, [nodes, onFail]);
  return <canvas aria-hidden="true" ref={ref} className={styles.depth} />;
}
export function MatrixMode({
  active,
  change,
  rotate,
}: {
  active: boolean;
  change: (active: boolean) => void;
  rotate: (n: number) => void;
}) {
  const [angle, setAngle] = useState(0);
  function move(n: number) {
    setAngle(n);
    rotate(n);
  }
  return (
    <div className={styles.mode}>
      <button aria-pressed={!active} onClick={() => change(false)}>
        2D · Схема
      </button>
      <button aria-pressed={active} onClick={() => change(true)}>
        3D · Рельеф
      </button>
      {active && (
        <div>
          {[-1, 0, 1].map((n, i) => (
            <button
              key={n}
              aria-label={['Наклон влево', 'По центру', 'Наклон вправо'][i]}
              aria-pressed={angle === n}
              onClick={() => move(n)}
            >
              {['↶', '◎', '↷'][i]}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
