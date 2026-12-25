// Original Beat Echo icon artwork: deep studio pad with acoustic echo rings and 3 drum voice dots.
import { deflateSync, crc32 } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';

function u32(n) {
  const b = Buffer.alloc(4);
  b.writeUInt32BE(n >>> 0);
  return b;
}

function chunk(type, data) {
  const input = Buffer.concat([Buffer.from(type), data]);
  return Buffer.concat([u32(data.length), input, u32(crc32(input))]);
}

function blend(bg, fg, alpha) {
  const a = Math.max(0, Math.min(1, alpha));
  return [
    Math.round(bg[0] * (1 - a) + fg[0] * a),
    Math.round(bg[1] * (1 - a) + fg[1] * a),
    Math.round(bg[2] * (1 - a) + fg[2] * a)
  ];
}

function smoothCoverage(dist, halfWidth, aa) {
  return Math.max(0, Math.min(1, (halfWidth - dist) / aa + 0.5));
}

function renderIcon(n) {
  const stride = n * 3 + 1;
  const raw = Buffer.alloc(stride * n);
  const bg = [0x22, 0x28, 0x25];       // Deep charcoal-forest studio hardware
  const rim = [0x33, 0x3b, 0x36];      // Subtle inner bezel
  const cream = [0xf4, 0xf1, 0xea];    // Acoustic echo rings
  const kickCol = [0xc9, 0x56, 0x3a];  // Kick terracotta
  const snareCol = [0x3c, 0x8d, 0xa2]; // Snare teal-slate
  const hatCol = [0xc9, 0xa0, 0x34];   // Hi-Hat ochre
  const cx = n * 0.5;
  const cy = n * 0.39;
  const aa = 1.25;

  // Three drum voice dots arranged horizontally along the lower third
  const padY = n * 0.785;
  const padR = n * 0.082;
  const padXs = [n * 0.27, n * 0.5, n * 0.73];
  const padCols = [kickCol, snareCol, hatCol];

  // Outer echo rings centered above the pads with generous clearance
  const ringRadii = [n * 0.078, n * 0.168, n * 0.258];
  const ringStroke = n * 0.023;

  for (let y = 0; y < n; y++) {
    raw[y * stride] = 0; // filter byte
    for (let x = 0; x < n; x++) {
      const px = x + 0.5;
      const py = y + 0.5;
      let col = bg;

      // Subtle rounded inner studio plate for depth
      const rx = Math.abs(px - n * 0.5) - n * 0.36;
      const ry = Math.abs(py - n * 0.5) - n * 0.36;
      const qx = Math.max(rx, 0);
      const qy = Math.max(ry, 0);
      const plateDist = Math.hypot(qx, qy) + Math.min(Math.max(rx, ry), 0) - n * 0.1;
      const plateEdge = Math.abs(plateDist);
      if (plateEdge < n * 0.015) {
        col = blend(col, rim, smoothCoverage(plateEdge, n * 0.008, aa) * 0.9);
      }

      // Soft upper echo arc motif (top 260 degrees)
      const dx = px - cx;
      const dy = py - cy;
      const d = Math.hypot(dx, dy);
      const angle = Math.atan2(dy, dx); // -PI..PI, bottom is PI/2
      const inArc = !(angle > Math.PI * 0.30 && angle < Math.PI * 0.70);

      if (d < ringRadii[0]) {
        col = blend(col, cream, smoothCoverage(d, ringRadii[0] * 0.78, aa));
      }
      if (inArc) {
        for (let i = 1; i < ringRadii.length; i++) {
          const ringDist = Math.abs(d - ringRadii[i]);
          const alpha = i === 1 ? 0.92 : 0.48;
          const cov = smoothCoverage(ringDist, ringStroke * 0.5, aa);
          if (cov > 0) col = blend(col, cream, cov * alpha);
        }
      }

      // Three voice pad indicators
      for (let i = 0; i < 3; i++) {
        const pd = Math.hypot(px - padXs[i], py - padY);
        const cov = smoothCoverage(pd, padR, aa);
        if (cov > 0) col = blend(col, padCols[i], cov);
        const hi = Math.hypot(px - padXs[i], py - (padY - padR * 0.18));
        const inner = smoothCoverage(hi, padR * 0.38, aa);
        if (inner > 0) col = blend(col, cream, inner * 0.22);
      }

      const off = y * stride + 1 + x * 3;
      raw[off] = col[0];
      raw[off + 1] = col[1];
      raw[off + 2] = col[2];
    }
  }

  return Buffer.concat([
    Buffer.from('89504e470d0a1a0a', 'hex'),
    chunk('IHDR', Buffer.concat([u32(n), u32(n), Buffer.from([8, 2, 0, 0, 0])])),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0))
  ]);
}

mkdirSync('icons', { recursive: true });
for (const n of [180, 192, 512]) {
  writeFileSync('icons/app-' + n + '.png', renderIcon(n));
}
console.log('Generated Beat Echo icons: 180, 192, 512');
