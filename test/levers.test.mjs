// Power lever tests: the controller's controls and default mapping against the pretend controller.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PowerLevers, createMockLevers, LEVER_CONTROLS, VERSION } from '../src/index.js';

const tick = (ms = 5) => new Promise((r) => setTimeout(r, ms));
const setup = async () => {
  const bus = createMockLevers(1);
  const levers = new PowerLevers({ hid: bus.hid, gamepads: bus.gamepads });
  const d = await levers.connect();
  await tick();
  return { bus, levers, d, m: bus.devices[0] };
};

test('VERSION matches package.json', () => {
  const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
  assert.equal(VERSION, pkg.version);
  assert.equal(pkg.name, '@lewismoten/avioweave-power-levers');
});

test('first report gives every lever its starting position', async () => {
  const { d } = await setup();
  assert.equal(d.values.throttle, 0);
  assert.equal(d.values.prop, 1);
  assert.ok(Math.abs(d.values.trim - 0.5) < 0.002);
  assert.equal(d.values.flaps, 'center');
  assert.deepEqual(LEVER_CONTROLS.map((c) => c.name), ['throttle', 'prop', 'mixture', 'trim', 'flaps']);
  assert.match(d.diagnostics(), /^AvioWeave Power Levers 0\.1\.0/);
  assert.equal(d.id, 'levers 1');
});

test('levers, trim and flaps through the default mapping', async () => {
  const { d, m } = await setup();
  const seen = [];
  d.addEventListener('lever', (e) => seen.push([e.detail.control, Math.round(e.detail.value * 100)]));
  const flaps = [];
  d.addEventListener('updown', (e) => flaps.push(e.detail.position));
  m.setLever('throttle', 0.8); m.setLever('mixture', 0.25); m.setLever('trim', 0.6);
  m.flaps('down'); m.flaps('center'); m.flaps('up');
  assert.deepEqual(seen, [['throttle', 80], ['mixture', 25], ['trim', 60]]);
  assert.deepEqual(flaps, ['down', 'center', 'up']);
});

test('small jitter below leverStep sends no event; Flip and Teach work on levers', async () => {
  const { d, m } = await setup();
  let n = 0;
  d.addEventListener('lever', () => n++);
  m.setLever('throttle', 0.001);                       // 1/1023 is below the 0.002 step
  assert.equal(n, 0);
  const p = d.teach('prop'); m.axis('Rx', 0.95);
  assert.deepEqual(await p, { type: 'axis', axis: 'Rx', invert: false });
  d.setMapping('prop', { type: 'axis', axis: 'Rx', invert: true });
  m.axis('Rx', 0.1);
  assert.ok(Math.abs(d.values.prop - 0.9) < 0.002);
});
