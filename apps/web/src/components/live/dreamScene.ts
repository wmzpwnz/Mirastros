import { motifs } from './links';

// Keep the dream on the device. Only the motif and a numeric seed reach the painter.
export function dreamImages(text: string) {
  return motifs
    .map(([label, pattern]) => ({ label, index: text.search(pattern) }))
    .filter((v) => v.index >= 0)
    .sort((a, b) => a.index - b.index)
    .map((v) => v.label);
}
export function dreamSeed(text: string) {
  let s = 17;
  for (const ch of text) s = (Math.imul(s, 31) + ch.charCodeAt(0)) >>> 0;
  return s;
}
export function paintDream(
  canvas: HTMLCanvasElement,
  theme: string,
  seed: number,
  t: number
) {
  const c = canvas.getContext('2d');
  if (!c) return;
  let state = seed;
  function rand() {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  }
  const tau = Math.PI * 2,
    phase = t * tau;
  const gold = '#ffdda5',
    ink = '#110e2a';
  function ellipse(x: number, y: number, r: number, color: string, h = r) {
    c!.beginPath();
    c!.ellipse(x, y, r, h, 0, 0, tau);
    c!.fillStyle = color;
    c!.fill();
  }
  function path(d: string, fill: string, stroke = '', w = 1) {
    const p = new Path2D(d);
    if (fill) {
      c!.fillStyle = fill;
      c!.fill(p);
    }
    if (stroke) {
      c!.lineWidth = w;
      c!.strokeStyle = stroke;
      c!.stroke(p);
    }
  }
  function glow(x: number, y: number, r: number, color: string) {
    const g = c!.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, color);
    g.addColorStop(1, '#c7abff00');
    c!.fillStyle = g;
    c!.fillRect(x - r, y - r, 2 * r, 2 * r);
  }
  c.save();
  c.scale(canvas.width / 960, canvas.height / 540);
  const sky = c.createLinearGradient(0, 0, 0, 540);
  ['#070a24', '#30265e', '#966ba0', '#f4ac98', '#453765', '#0a1028'].forEach(
    (col, i) => sky.addColorStop([0, 0.31, 0.52, 0.62, 0.7, 1][i], col)
  );
  c.fillStyle = sky;
  c.fillRect(0, 0, 960, 540);
  const moonX = 250 + rand() * 460,
    moonY = 115 + rand() * 60 - 23 * t;
  glow(moonX, moonY, 248, '#edc3ffd9');
  for (let i = 0; i < 206; i++) {
    const x = rand() * 960,
      y = rand() * 291,
      r = rand() ** 3 * 1.6 + 0.3;
    c.globalAlpha = 0.54 + 0.42 * Math.cos(phase * 2 + i);
    ellipse(x, y, r, '#fff6eb');
    if (i % 18 === 0) {
      ellipse(x, y, r * 0.33, gold, r * 5);
      ellipse(x, y, r * 3, gold, r * 0.4);
    }
  }
  c.globalAlpha = 1;
  ellipse(moonX, moonY, 48, '#ffeac9');
  for (let i = 0; i < 62; i++) {
    const a = rand() * tau,
      d = rand() * 39;
    ellipse(
      moonX + Math.cos(a) * d,
      moonY + Math.sin(a) * d,
      rand() * 8,
      '#cf9d8933'
    );
  }
  for (const r of [56, 61, 83]) {
    c.strokeStyle = '#ffdeae7a';
    c.beginPath();
    c.arc(moonX, moonY, r, 0, tau);
    c.stroke();
  }
  for (let i = 0; i < 3; i++) {
    const shift = rand() * 9;
    c.beginPath();
    c.moveTo(-2, 356);
    for (let x = -2; x <= 968; x += 8) {
      const z = x + t * 32 * (i + 1);
      const y =
        245 +
        i * 36 +
        Math.sin(z / 62 + shift) * 21 +
        Math.cos(z / 29 + shift) * 12 +
        Math.sin(z / 124) * 22 +
        rand() * 9;
      c.lineTo(x, y);
    }
    c.lineTo(968, 357);
    c.fillStyle = ['#604781', '#372d61', '#201e46'][i];
    c.fill();
  }
  const water = c.createLinearGradient(0, 347, 0, 540);
  water.addColorStop(0, '#84679d');
  water.addColorStop(1, '#101333');
  c.fillStyle = water;
  c.fillRect(0, 347, 960, 193);
  for (let i = 0; i < 460; i++) {
    const y = rand() * 190,
      x = rand() * 960;
    ellipse(
      x + 8 * Math.sin(phase * 2 + y),
      348 + y,
      rand() * 38 + 2,
      Math.abs(x - moonX) < 31 + y * 0.48 ? '#ffd9a78a' : '#d9b8ff29',
      rand() * 1.5
    );
  }
  function pine(x: number, y: number, size: number) {
    c!.save();
    c!.translate(x, y);
    c!.scale(size, size);
    path(
      'M0 -140 L-19 -82 L-9 -87 L-32 -44 L-16 -51 L-41 -5 L-3 -11 L-3 0 H3 V-11 L41 -5 L16 -51 L32 -44 L9 -87 L19 -82Z',
      ink
    );
    c!.restore();
  }
  c.save();
  c.translate(480, 350);
  c.scale(1 + t * 0.1, 1 + t * 0.1);
  if (theme === 'Мост') {
    path(
      'M-410 -69 Q0 -159 410 -69 L410 2 H315 Q226 -140 130 2 H95 Q0 -156 -95 2 H-130 Q-226 -140 -315 2 H-410Z',
      ink,
      gold,
      2
    );
    for (let i = -6; i <= 6; i++) {
      const x = i * 55;
      ellipse(x, -120 + x * x * 0.00027, 3, gold);
      glow(x, -120 + x * x * 0.00027, 15, '#ffc586');
    }
  } else if (theme === 'Дом' || theme === 'Маяк') {
    ellipse(0, 0, 166, ink, 23);
    if (theme === 'Маяк') {
      path(
        'M-34 0 L-17 -155 H17 L34 0Z M-25 -179 L0 -207 L25 -179Z',
        ink,
        gold
      );
      path('M-15 -176 H15 V-156 H-15Z', gold);
      c.save();
      c.translate(0, -166);
      c.scale(Math.cos(phase), 1);
      path('M0 0 L460 -64 V4Z', '#fff1b94f');
      c.restore();
      glow(0, -166, 56, '#ffecab');
    } else {
      path(
        'M-85 0 V-80 L0 -148 L85 -80 V0Z M39 -109 V-145 H59 V-95Z',
        ink,
        gold
      );
      for (const x of [-47, 0, 47]) {
        c.fillStyle = gold;
        c.fillRect(x - 9, -64, 18, 32);
        glow(x, -48, 42, '#ffbc7277');
      }
      pine(108, 0, 1.3);
      pine(-105, 0, 0.92);
    }
  } else if (theme === 'Корабль') {
    c.translate((t - 0.5) * 178, Math.sin(phase * 2) * 4);
    path(
      'M-111 -14 Q0 0 111 -18 L72 14 H-70Z M0 -22 V-181 Q-116 -81 -96 -23Z',
      ink,
      gold,
      2
    );
    path('M7 -166 L90 -32 H7Z', '#f3d9b8');
  } else if (
    theme === 'Дорога' ||
    theme === 'Лестница' ||
    theme === 'Лес' ||
    theme === 'Сад'
  ) {
    path('M-500 0 H500 V210 H-500Z', '#1d193a');
    path(
      'M0 0 Q234 34 27 81 Q-49 120 186 200 H-192 Q-196 130 -38 86 Q157 30 0 0',
      '#a48cb0',
      gold
    );
    if (theme === 'Лестница')
      for (let j = 1; j < 16; j++) {
        const h = (j + t) ** 2 * 0.67;
        path(
          'M' + -h + ' ' + (-167 + h) + 'h' + 2 * h + 'v10h-' + 2 * h + 'Z',
          ink,
          gold
        );
      }
    for (const side of [-1, 1])
      for (let i = 0; i < 15; i++) {
        const x = side * (130 + rand() * 338),
          y = rand() * 160;
        if (theme === 'Сад') {
          for (let j = 0; j < 12; j++)
            ellipse(x + rand() * 68, y - rand() * 54, rand() * 6, '#eca3bc');
        } else pine(x, y, 0.4 + y / 141);
      }
  } else if (theme === 'Дверь' || theme === 'Зеркало') {
    path(
      'M-76 0 V-139 A76 76 0 0 1 76 -139 V0Z',
      theme === 'Зеркало' ? '#d1dfff94' : ink,
      gold,
      4
    );
    glow(0, -78, 91, '#ffebc5');
    path('M-66 -5 L40 -178 M-38 -5 L58 -160', '', '#fff7dd88', 3);
  } else if (theme === 'Ключ') {
    c.translate(0, -100 + Math.cos(phase) * 12);
    c.rotate(0.7);
    path(
      'M0 -36 A35 35 0 1 1 -.1 -36 M0 33 V144 H43 V119 H19',
      '',
      '#ffdd9e',
      10
    );
  } else if (theme === 'Фонтан') {
    ellipse(0, 0, 130, ink, 12);
    for (let i = 0; i < 250; i++) {
      const f = (t * 2 + rand()) % 1;
      ellipse(
        (i % 2 ? 1 : -1) * f * (42 + rand() * 70),
        -f * (1 - f) * rand() * 650,
        2,
        '#ede5ffbc'
      );
    }
  } else if (theme === 'Гора') {
    path('M-330 0 L0 -258 L300 0Z', '#251b46', '#e9c4da');
    path('M-99 -180 L0 -258 L98 -174 L37 -203 L0 -164 L-26 -204Z', '#ddc9ed');
  } else {
    for (let j = 0; j < 6; j++) {
      const r = ((t + j / 6) % 1) * 210;
      c.strokeStyle = '#fff0c299';
      c.beginPath();
      c.ellipse(0, 62, r, r * 0.18, 0, 0, tau);
      c.stroke();
    }
  }
  c.restore();
  for (const side of [0, 960])
    for (let j = 0; j < 10; j++)
      pine(
        side + (side ? -1 : 1) * (rand() * 117 - 20 + t * 17),
        548,
        rand() * 2.2 + 0.65
      );
  for (let i = 0; i < 37; i++) {
    const x = rand() * 960 + Math.sin(phase + i) * 14,
      y = 540 - rand() * 234 - t * 65;
    glow(x, y, 9, '#ffca65a1');
    ellipse(x, y, 1.6, gold);
  }
  c.restore();
}
