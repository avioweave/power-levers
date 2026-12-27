// Power lever tests: the controller's controls and default mapping against the pretend controller.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PowerLevers, createMockLevers, LEVER_CONTROLS, VERSION, DEFAULT_LEVER_MAPPING, BU0836_FILTERS, GAME_CONTROLLER_FILTERS, FLAPS_AS_BUTTONS } from '../src/index.js';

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
  assert.match(d.diagnostics(), /^AvioWeave Power Levers 0\.2\.0/);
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
  assert.deepEqual(await p, { type: 'axis', axis: 3, invert: false });
  d.setMapping('prop', { type: 'axis', axis: 'Rx', invert: true });            // a name works too
  m.axis('Rx', 0.1);
  assert.ok(Math.abs(d.values.prop - 0.9) < 0.002);
});

test('owner-reported default: axis 0 mixture, 1 prop, 2 throttle (flipped), 3 trim (flipped), flaps on Hat up/down', () => {
  assert.deepEqual(DEFAULT_LEVER_MAPPING, {
    throttle: { type: 'axis', axis: 2, invert: true },
    prop: { type: 'axis', axis: 1, invert: false },
    mixture: { type: 'axis', axis: 0, invert: false },
    trim: { type: 'axis', axis: 3, invert: true },
    flaps: { type: 'hat', hat: 'Hat', up: 'up', down: 'down' },
  });
});

test('flipped axes: raw Z and Rx read backwards, X and Y read straight', async () => {
  const { d, m } = await setup();
  m.axis('Z', 0.8);                                    // axis 2 = throttle, flipped
  assert.ok(Math.abs(d.values.throttle - 0.2) < 0.001);
  m.axis('Rx', 0.1);                                   // axis 3 = trim, flipped
  assert.ok(Math.abs(d.values.trim - 0.9) < 0.001);
  m.axis('X', 0.3);                                    // axis 0 = mixture
  assert.ok(Math.abs(d.values.mixture - 0.3) < 0.001);
  m.axis('Y', 0.6);                                    // axis 1 = prop
  assert.ok(Math.abs(d.values.prop - 0.6) < 0.001);
  m.axis('Z', 0); assert.equal(d.values.throttle, 1);  // raw ends map to the opposite control ends
  m.axis('Z', 1); assert.equal(d.values.throttle, 0);
  assert.equal(m.leverValue('throttle'), 0);
  assert.deepEqual([...m.bytes.slice(4, 6)], [0xff, 0x0f]);   // Z at 4095 (12-bit), least significant byte first
});

test('flaps through the hat; switching flaps to two buttons; chooser lists game controllers and BU0836 boards', async () => {
  const { bus, d, m } = await setup();
  const flaps = [];
  d.addEventListener('updown', (e) => flaps.push(e.detail.position));
  m.hat('up'); m.hat('center'); m.hat('down'); m.hat('center');
  assert.deepEqual(flaps, ['up', 'center', 'down', 'center']);
  d.setMapping('flaps', FLAPS_AS_BUTTONS);
  m.press(1); m.release(1);
  assert.deepEqual(flaps.slice(4), ['up', 'center']);
  const filters = bus.requests[0].filters;
  assert.deepEqual(filters.slice(0, 3), GAME_CONTROLLER_FILTERS);
  assert.deepEqual(filters.slice(3), BU0836_FILTERS);
  assert.deepEqual(BU0836_FILTERS, [{ vendorId: 0x1dd2 }, { vendorId: 0x16c0, productId: 0x05b5 }]);
  assert.match(d.diagnostics(), /vendor 0x1dd2 product 0x1001/);
});
