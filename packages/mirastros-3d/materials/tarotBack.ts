import { CanvasTexture, SRGBColorSpace } from 'three';

// Draw once and share the same gilded plate across the deck.
export function tarotBack() {
  const sheet = document.createElement('canvas');
  sheet.width = 384;
  sheet.height = 640;
  const c = sheet.getContext('2d')!;
  c.translate(192, 320);
  const silk = c.createRadialGradient(0, 0, 8, 0, 0, 360);
  silk.addColorStop(0, '#301327');
  silk.addColorStop(0.58, '#762d49');
  silk.addColorStop(1, '#180b23');
  c.fillStyle = silk;
  c.fillRect(-192, -320, 384, 640);
  const gold = c.createLinearGradient(-165, -300, 150, 300);
  ['#986039', '#fff1b1', '#c78a48', '#ffdf97', '#a4653c'].forEach((v, i) =>
    gold.addColorStop(i / 4, v)
  );
  c.strokeStyle = c.fillStyle = gold;
  function ring(radius: number) {
    c.beginPath();
    c.arc(0, 0, radius, 0, Math.PI * 2);
    c.stroke();
  }
  function star(size: number) {
    c.beginPath();
    for (let i = 0; i < 16; i++) {
      const a = (i * Math.PI) / 8,
        r = size * (i % 2 ? 0.24 : i % 4 ? 0.6 : 1);
      c.lineTo(r * Math.cos(a), r * Math.sin(a));
    }
    c.closePath();
    c.fill();
  }
  for (const inset of [7, 17, 29]) {
    c.lineWidth = inset === 17 ? 3 : 6;
    c.strokeRect(inset - 192, inset - 320, 384 - 2 * inset, 640 - 2 * inset);
  }
  for (const side of [1, -1]) {
    c.save();
    c.scale(1, side);
    c.lineWidth = 3;
    c.beginPath();
    c.moveTo(-162, 80);
    c.quadraticCurveTo(-128, 166, 0, 271);
    c.quadraticCurveTo(128, 166, 162, 80);
    c.stroke();
    for (const x of [-123, 123, 0]) {
      c.save();
      c.translate(x, x ? 251 : 200);
      ring(24);
      star(20);
      c.restore();
    }
    c.restore();
  }
  for (let i = 0; i < 48; i++) {
    c.rotate(Math.PI / 24);
    c.fillRect(-2, 111, 4, i % 4 ? 17 : 36);
    if (i % 4 === 0) {
      c.save();
      c.translate(0, 69);
      c.lineWidth = 2;
      ring(72);
      c.restore();
    }
  }
  c.lineWidth = 5;
  ring(146);
  ring(105);
  ring(58);
  star(93);
  const texture = new CanvasTexture(sheet);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}
