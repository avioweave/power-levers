// picture.js - a simple drawing of the power lever controller that follows the real controls, in the box's physical
// order left to right: the trim wheel in its tall housing with a pointer, the black, blue and red push-pull handles
// (default names throttle, propeller, mixture) sliding in and out of the front face, and the flaps switch. Not to scale; drawn from the maker's
// description and product photo layout (looked at, not copied).
import { trimLabels, trimPitch } from '../src/levers.js';

export const PICTURE_W = 760;
export const PICTURE_H = 360;

/**
 * What the picture shows, from a Controller: lever values 0..1 and the flaps switch. The picture draws 1 as pushed
 * all the way in (forward), which is how a real board counts: pulling a handle out lowers its value.
 */
export function viewState(device) {
  const v = device?.values || {};
  const num = (x) => (typeof x === 'number' ? x : null);
  const noseUpAt = device?.trimNoseUpAt || 'down';
  return { throttle: num(v.throttle), prop: num(v.prop), mixture: num(v.mixture), trim: num(v.trim), flaps: v.flaps || 'center',
    trimLabels: trimLabels(noseUpAt), trimPitch: trimPitch(num(v.trim), noseUpAt) };
}

const KNOBS = [                                       // physical order: black, blue, red (after the trim wheel)
  { name: 'throttle', label: 'BLACK', role: 'throttle', color: '#1b1f24', rim: '#8b949e', x: 250 },
  { name: 'prop', label: 'BLUE', role: 'propeller', color: '#1f6feb', rim: '#79c0ff', x: 400 },
  { name: 'mixture', label: 'RED', role: 'mixture', color: '#c93c37', rim: '#ff7b72', x: 550 },
];

export function drawPicture(ctx, s) {
  ctx.clearRect(0, 0, PICTURE_W, PICTURE_H);
  ctx.fillStyle = '#0f141a'; ctx.fillRect(0, 0, PICTURE_W, PICTURE_H);
  const face = 70;                                     // top of the front face
  // the box, seen from above-front: a long body with a tall trim housing at the left end
  ctx.fillStyle = '#1c2128'; ctx.strokeStyle = '#3a4048'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.roundRect(150, face, 580, 70, 8); ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.roundRect(30, 20, 120, 160, 8); ctx.fill(); ctx.stroke();
  ctx.font = '600 13px system-ui, sans-serif'; ctx.textAlign = 'center';

  // trim wheel: a ridged wheel edge in a slot, rolled by the trim value, with a pointer on a scale labeled NOSE DOWN /
  // NOSE UP at its ends (which end is which follows trimNoseUpAt). 100% = wheel slid down = pointer at the bottom.
  const t = s.trim ?? 0.5;
  const labels = s.trimLabels || trimLabels('down');
  ctx.fillStyle = '#0b0e12'; ctx.fillRect(56, 34, 30, 132);
  ctx.save(); ctx.beginPath(); ctx.rect(56, 34, 30, 132); ctx.clip();
  ctx.strokeStyle = '#6e7681'; ctx.lineWidth = 3;
  const roll = (t * 7.5 * 132) % 12;                   // 7.5 turns end to end (maker's spec), drawn as ridges sliding by
  for (let y = 34 - 12 + roll; y < 170; y += 12) { ctx.beginPath(); ctx.moveTo(58, y); ctx.lineTo(84, y); ctx.stroke(); }
  ctx.restore();
  ctx.strokeStyle = '#8b949e'; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(110, 40); ctx.lineTo(110, 160); ctx.stroke();
  const py = 40 + t * 120;
  ctx.font = '600 10px system-ui, sans-serif'; ctx.fillStyle = '#e6edf3';
  ctx.fillText(labels.top, 90, 15);                    // above the housing
  ctx.fillText(labels.bottom, 90, 252);                // below the readout
  ctx.strokeStyle = '#8b949e'; ctx.beginPath(); ctx.moveTo(104, 100); ctx.lineTo(116, 100); ctx.stroke();   // neutral tick
  ctx.fillStyle = '#ffd166'; ctx.beginPath(); ctx.moveTo(98, py); ctx.lineTo(112, py - 6); ctx.lineTo(112, py + 6); ctx.fill();
  ctx.fillStyle = '#e6edf3'; ctx.fillText('TRIM', 90, 198);
  ctx.font = '11px system-ui, sans-serif'; ctx.fillStyle = '#8b949e';
  ctx.fillText('wheel', 90, 213);
  ctx.font = '13px ui-monospace, monospace'; ctx.fillStyle = '#ffd166';
  ctx.fillText(s.trim === null ? '?' : `${Math.round(t * 100)}%`, 90, 232);
  if (typeof s.trimPitch === 'number') {
    ctx.font = '11px system-ui, sans-serif'; ctx.fillStyle = '#8b949e';
    const p = Math.round(s.trimPitch * 100);
    ctx.fillText(p === 0 ? 'neutral' : `${Math.abs(p)}% nose ${p > 0 ? 'up' : 'down'}`, 90, 270);
  }

  // knobs: shaft length shows how far each is pulled out (value 1 = pushed all the way in)
  for (const k of KNOBS) {
    const v = s[k.name];
    const out = 20 + (1 - (v ?? 0.5)) * 150;          // shaft length below the face
    const y0 = face + 70;
    ctx.fillStyle = '#c9d1d9'; ctx.fillRect(k.x - 4, y0, 8, out);
    ctx.fillStyle = '#8b949e'; ctx.fillRect(k.x - 12, y0, 24, 8);                 // panel nut
    const ky = y0 + out;
    ctx.fillStyle = k.color; ctx.strokeStyle = k.rim; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.roundRect(k.x - 26, ky, 52, 34, 8); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#d0d7de'; ctx.beginPath(); ctx.arc(k.x, ky + 17, 8, 0, Math.PI * 2); ctx.fill();   // center button
    ctx.font = '600 13px system-ui, sans-serif'; ctx.fillStyle = '#e6edf3';
    ctx.fillText(k.label, k.x, face + 16);
    ctx.font = '11px system-ui, sans-serif'; ctx.fillStyle = '#8b949e';
    ctx.fillText(k.role, k.x, face + 30);
    ctx.font = '13px ui-monospace, monospace'; ctx.fillStyle = k.rim;
    ctx.fillText(v === null || v === undefined ? '?' : `${Math.round(v * 100)}%`, k.x, face + 48);
  }

  // flaps switch: a white paddle up, centered or down
  const fx = 680, fy = face + 35;
  ctx.font = '600 13px system-ui, sans-serif'; ctx.fillStyle = '#e6edf3';
  ctx.fillText('FLAPS', fx, face - 8);
  ctx.fillStyle = '#0b0e12'; ctx.fillRect(fx - 10, fy - 28, 20, 56);
  const dy = s.flaps === 'up' ? -18 : s.flaps === 'down' ? 18 : 0;
  ctx.fillStyle = '#f0f3f6'; ctx.beginPath(); ctx.roundRect(fx - 16, fy + dy - 12, 32, 24, 5); ctx.fill();
  ctx.font = '11px system-ui, sans-serif'; ctx.fillStyle = s.flaps === 'up' ? '#ffd166' : '#8b949e';
  ctx.fillText('UP', fx + 34, fy - 14);
  ctx.fillStyle = s.flaps === 'down' ? '#ffd166' : '#8b949e';
  ctx.fillText('DN', fx + 34, fy + 22);
  ctx.font = '13px ui-monospace, monospace'; ctx.fillStyle = '#ffd166';
  ctx.fillText(s.flaps, fx, fy + 52);
}
