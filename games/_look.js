import * as THREE from 'three';

export function canvasTexture(paint, width = 1024, height = 1024) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  paint(canvas.getContext('2d'), width, height);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

function flecks(draw, w, h, count, colors) {
  let seed = 569;
  for (let i = 0; i < count; i++) {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    const x = seed % w;
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    const y = (seed >>> 11) % h;
    draw.fillStyle = colors[i % colors.length];
    draw.fillRect(x, y, 1 + (seed >>> 28) % 4, 1 + i % 3);
  }
}

export const woodTexture = () => canvasTexture((draw, w, h) => {
  const boards = ['#e7b378', '#edc28b', '#dfaa73', '#efbf89', '#eab885', '#e2a779'];
  const board = w / 15;
  for (let i = 0; i < 15; i++) {
    const x = i * board;
    draw.fillStyle = boards[i % boards.length];
    draw.fillRect(x, 0, board + 1, h);
    draw.fillStyle = '#83502c61';
    draw.fillRect(x, 0, 1.7, h);
    for (let grain = 0; grain < 8; grain++) {
      const offset = 5 + grain * 7;
      draw.strokeStyle = grain % 2 ? '#fff1bc42' : '#98572b30';
      draw.beginPath();
      draw.moveTo(x + offset, 0);
      draw.bezierCurveTo(x + offset + 5, h * .34, x + offset - 4, h * .7, x + offset + 1, h);
      draw.stroke();
    }
    for (let joint = i % 4 * 105; joint < h; joint += 408) draw.fillRect(x, joint, board, 2);
  }
  flecks(draw, w, h, 2200, ['#60391722', '#fff7ce42']);
});

export const courtTexture = () => canvasTexture((draw, w, h) => {
  draw.fillStyle = '#278da1';
  draw.fillRect(0, 0, w, h);
  const left = w * .065, right = w * .935, top = h * .038, bottom = h * .962;
  draw.fillStyle = '#328ca6';
  draw.fillRect(left, top, right - left, bottom - top);
  draw.fillStyle = '#387a9c';
  draw.fillRect(left + w * .11, top, right - left - w * .22, bottom - top);
  flecks(draw, w, h, 13000, ['#e6f6dc1b', '#142c3825']);
  draw.strokeStyle = '#fff5d6';
  draw.lineWidth = 5;
  draw.strokeRect(left, top, right - left, bottom - top);
  for (const x of [left + w * .11, right - w * .11]) {
    draw.beginPath(); draw.moveTo(x, top); draw.lineTo(x, bottom); draw.stroke();
  }
  for (const y of [h * .269, h * .731]) {
    draw.beginPath(); draw.moveTo(left + w * .11, y); draw.lineTo(right - w * .11, y); draw.stroke();
  }
  draw.beginPath(); draw.moveTo(w / 2, h * .269); draw.lineTo(w / 2, h * .731); draw.stroke();
});

export const ringTexture = () => canvasTexture((draw, w, h) => {
  draw.fillStyle = '#a5c28e';
  draw.fillRect(0, 0, w, h);
  draw.fillStyle = '#d7e6ad';
  draw.fillRect(28, 28, w - 56, h - 56);
  flecks(draw, w, h, 16000, ['#515e3320', '#fffdf52b']);
  draw.strokeStyle = '#f8f0c7';
  draw.lineWidth = 6;
  draw.strokeRect(44, 44, w - 88, h - 88);
  draw.beginPath();
  draw.arc(w / 2, h / 2, 119, 0, Math.PI * 2);
  draw.stroke();
  draw.font = '900 76px system-ui';
  draw.textAlign = 'center';
  draw.textBaseline = 'middle';
  draw.fillStyle = '#5369498c';
  draw.fillText('SWING', w / 2, h / 2);
});

export const fieldTexture = () => canvasTexture((draw, w, h) => {
  for (let y = 0; y < h; y += 64) {
    draw.fillStyle = y % 128 ? '#78b978' : '#86c282';
    draw.fillRect(0, y, w, 64);
  }
  const x = w / 2, home = h * .83, run = h * .17;
  draw.fillStyle = '#dcb078';
  draw.beginPath();
  draw.moveTo(x, home + 22); draw.lineTo(x - run - 22, home - run);
  draw.lineTo(x, home - run * 2 - 22); draw.lineTo(x + run + 22, home - run); draw.closePath(); draw.fill();
  draw.fillStyle = '#84bd79';
  draw.beginPath();
  const center = home - run, infield = run - 39;
  draw.moveTo(x, center + infield); draw.lineTo(x - infield, center);
  draw.lineTo(x, center - infield); draw.lineTo(x + infield, center); draw.closePath(); draw.fill();
  flecks(draw, w, h, 22000, ['#28463421', '#fdf8ce38']);
  draw.strokeStyle = '#fff9df';
  draw.lineWidth = 3;
  draw.beginPath(); draw.moveTo(x - home, 0); draw.lineTo(x, home); draw.lineTo(x + home, 0); draw.stroke();
});

export const skyTexture = () => canvasTexture((draw, w, h) => {
  const gradient = draw.createLinearGradient(0, 0, 0, h);
  gradient.addColorStop(0, '#65bada');
  gradient.addColorStop(.72, '#a9deed');
  gradient.addColorStop(1, '#f8eac2');
  draw.fillStyle = gradient;
  draw.fillRect(0, 0, w, h);
  for (const [u, v, s] of [[.13,.24,.84],[.43,.38,.62],[.78,.19,1.1],[.9,.67,1.05],[.24,.78,1.13]]) {
    const x = u * w, y = v * h;
    for (const [ox, oy, r] of [[-92, 4, 49],[-44,-13,74],[21,-29,78],[90,5,54]]) {
      const cloud = draw.createRadialGradient(x + ox*s, y + oy*s, 1, x + ox*s, y + oy*s, r*s);
      cloud.addColorStop(0, '#fff8e1ba');
      cloud.addColorStop(1, '#fff8e100');
      draw.fillStyle = cloud;
      draw.fillRect(x + (ox-r)*s, y + (oy-r)*s, 2*r*s, 2*r*s);
    }
  }
}, 1024, 640);

export function surface(parent, texture, width, depth, x = 0, y = .012, z = 0) {
  const object = new THREE.Mesh(new THREE.PlaneGeometry(width, depth),
    new THREE.MeshStandardMaterial({ map: texture, roughness: .86 }));
  object.rotation.x = -Math.PI / 2;
  object.position.set(x, y, z);
  object.receiveShadow = true;
  parent.add(object);
  return object;
}
