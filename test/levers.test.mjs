// Power lever tests: the real board's description, the default mapping, calibration and chattiness, against the
// pretend controller (which uses the real board's description and ids).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  PowerLevers, createMockLevers, LEVER_CONTROLS, VERSION, DEFAULT_LEVER_MAPPING, LEVER_FILTERS, LEVER_VENDOR_ID, LEVER_PRODUCT_ID,
  OBSERVED_LEVER_RANGES, LEVER_BY_COLOR, GAME_CONTROLLER_FILTERS, MOCK_LEVER_COLLECTIONS, inputLayout, layoutSummary, describeDevice, decodeInputReport,
  controlEvents, leverValue, gamepadFrame, trimPitch, trimLabels, TRIM_NOSE_UP_AT, DEFAULT_TRIM_NOSE_UP_AT, LEVER_STORAGE_KEY, memoryStorage,
} from '../src/index.js';

const tick = (ms = 5) => new Promise((r) => setTimeout(r, ms));
const setup = async (opts = { chatterMs: 0 }) => {
  const bus = createMockLevers(1, opts);
  const levers = new PowerLevers({ hid: bus.hid, gamepads: bus.gamepads });
  const d = await levers.connect();
  await tick();
  return { bus, levers, d, m: bus.devices[0] };
};
const near = (a, b, eps = 0.002) => Math.abs(a - b) < eps;

test('VERSION matches package.json', () => {
  const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
  assert.equal(VERSION, pkg.version);
  assert.equal(VERSION, '0.4.1');
  assert.equal(pkg.name, '@lewismoten/avioweave-power-levers');
});

test('the real board description: report id 0, 11 bytes, buttons 1-4, Rx Ry Rz Slider Slider at 0..1023', async () => {
  const layout = inputLayout(MOCK_LEVER_COLLECTIONS);
  assert.deepEqual([...layout.keys()], [0]);
  assert.equal(layout.get(0).bits, 88);
  assert.equal(layoutSummary(layout), 'report 0: 5 axes (Rx Ry Rz Slider Slider2), 4 buttons, 11 bytes');
  const axes = layout.get(0).fields.filter((f) => f.kind === 'axis');
  assert.deepEqual(axes.map((f) => [f.name, f.offset / 8, f.size, f.max]), [['Rx', 1, 16, 1023], ['Ry', 3, 16, 1023], ['Rz', 5, 16, 1023], ['Slider', 7, 16, 1023], ['Slider2', 9, 16, 1023]]);
  const { m } = await setup();
  const text = describeDevice(m.hidDevice);
  assert.match(text, /^FlightSimStuff Controller \(mock\) {2}vendor 0x04d8 product 0xe7e5/);
  assert.match(text, /in \(device -> computer\): report id 0, 11 bytes/);
  assert.match(text, /bits 0-3: 4x1 bits, data, usages 0x00090001-0x00090004, logical 0\.\.1/);
  assert.match(text, /bits 4-7: 4x1 bits, PADDING \(constant\)/);
  assert.match(text, /bits 8-87: 5x16 bits, data, usages 0x00010033 0x00010034 0x00010035 0x00010036 0x00010036, logical 0\.\.1023/);
  // bytes as the board sends them: byte 0 buttons, then little-endian 16-bit Rx, Ry, Rz, Slider, Slider
  const f = decodeInputReport(layout, 0, Uint8Array.from([0x0a, 0x52, 0x00, 0xff, 0x03, 0xe0, 0x03, 0x00, 0x02, 0x00, 0x00]));
  assert.deepEqual([...f.buttons].sort(), [2, 4]);
  assert.deepEqual(f.raw, { Rx: 82, Ry: 1023, Rz: 992, Slider: 512, Slider2: 0 });
});

test('first report matches the real board at rest: handles pulled back, trim slid up, byte 0 = 0x40', async () => {
  const { d, m } = await setup();
  assert.deepEqual([...m.bytes], [0x40, 0x53, 0x00, 0x4e, 0x00, 0x50, 0x00, 0x00, 0x00, 0x00, 0x00]);   // the logged line
  assert.equal(d.values.throttle, 0);
  assert.equal(d.values.prop, 0);
  assert.equal(d.values.mixture, 0);
  assert.equal(d.values.trim, 0);
  assert.equal(d.values.flaps, 'center');
  assert.deepEqual(LEVER_CONTROLS.map((c) => c.name), ['throttle', 'prop', 'mixture', 'trim', 'flaps']);
  assert.match(d.diagnostics(), /^AvioWeave Power Levers 0\.4\.1/);
  assert.equal(d.id, 'levers 1');
  assert.equal(d.frame.buttons.size, 0, 'the set padding bit is not a button');
});

test('byte 0: buttons come from bits 0-3 only; a set padding bit (0x40) is never a press', () => {
  const layout = inputLayout(MOCK_LEVER_COLLECTIONS);
  const line = (b0) => Uint8Array.from([b0, 0x53, 0x00, 0x4e, 0x00, 0x50, 0x00, 0x00, 0x00, 0x00, 0x00]);
  const rest = decodeInputReport(layout, 0, line(0x40));
  assert.deepEqual([...rest.buttons], []);
  assert.deepEqual(rest.raw, { Rx: 83, Ry: 78, Rz: 80, Slider: 0, Slider2: 0 });
  assert.deepEqual([...decodeInputReport(layout, 0, line(0x42)).buttons], [2]);           // Button 2 = on
  assert.deepEqual([...decodeInputReport(layout, 0, line(0xf0)).buttons], []);            // every padding bit set
  assert.deepEqual([...decodeInputReport(layout, 0, line(0xfa)).buttons].sort(), [2, 4]);
  assert.deepEqual(layout.get(0).fields.filter((f) => f.kind === 'button').map((f) => [f.number, f.offset]), [[1, 0], [2, 1], [3, 2], [4, 3]]);
  // through the default mapping: 0x40 -> 0x42 -> 0x40 is flaps up, then center (the logged press)
  const frame = (b0) => decodeInputReport(layout, 0, line(b0));
  const flaps = LEVER_CONTROLS.filter((c) => c.name === 'flaps');
  assert.deepEqual(controlEvents(flaps, DEFAULT_LEVER_MAPPING, frame(0x40), frame(0x42)), [{ kind: 'updown', control: 'flaps', position: 'up' }]);
  assert.deepEqual(controlEvents(flaps, DEFAULT_LEVER_MAPPING, frame(0x42), frame(0x40)), [{ kind: 'updown', control: 'flaps', position: 'center' }]);
  // the levers at those raw values read 0 (pulled back), the trim at raw 0 reads 0 (slid up)
  for (const [name, m] of Object.entries(DEFAULT_LEVER_MAPPING)) if (m.type === 'axis') assert.equal(leverValue(rest, m), 0, name);
});

test('default mapping: blue Rx = prop, black Ry = throttle, red Rz = mixture, Slider = trim, flaps buttons 2 up / 4 down', () => {
  assert.deepEqual(DEFAULT_LEVER_MAPPING, {
    throttle: { type: 'axis', axis: 'Ry', invert: false, min: 78, max: 1023 },
    prop: { type: 'axis', axis: 'Rx', invert: false, min: 83, max: 992 },
    mixture: { type: 'axis', axis: 'Rz', invert: false, min: 80, max: 992 },
    trim: { type: 'axis', axis: 'Slider', invert: false, min: 0, max: 1023 },
    flaps: { type: 'buttons', up: 2, down: 4 },
  });
  assert.deepEqual(OBSERVED_LEVER_RANGES, { throttle: { min: 78, max: 1023 }, prop: { min: 83, max: 992 }, mixture: { min: 80, max: 992 }, trim: { min: 0, max: 1023 } });
  // levers are named by handle color first; throttle / propeller / mixture are the default names
  assert.deepEqual(LEVER_BY_COLOR, { black: 'throttle', blue: 'prop', red: 'mixture' });
  assert.deepEqual(LEVER_CONTROLS.filter((c) => c.color).map((c) => [c.color, c.label]), [
    ['black', 'the black handle (throttle)'], ['blue', 'the blue handle (propeller)'], ['red', 'the red handle (mixture)']]);
});

test('direction: pulling a handle out lowers the value, so forward reads 100%; trim slid down reads 100%', async () => {
  const { d, m } = await setup();
  for (const [name, axis, out] of [['throttle', 'Ry', 78], ['prop', 'Rx', 83], ['mixture', 'Rz', 80]]) {
    assert.equal(DEFAULT_LEVER_MAPPING[name].invert, false);
    m.axis(axis, DEFAULT_LEVER_MAPPING[name].max / 1023); assert.equal(d.values[name], 1, `${name} forward`);
    m.axis(axis, out / 1023); assert.equal(d.values[name], 0, `${name} pulled out`);
  }
  m.axis('Slider', 1); assert.equal(d.values.trim, 1);          // slid down: Slider 100%
  m.axis('Slider', 3 / 1023); assert.ok(d.values.trim < 0.01);   // the logged "Slider = 3" on the way up
  m.axis('Slider', 0); assert.equal(d.values.trim, 0);           // slid up all the way: raw 0
});

test('calibration: raw at or past a stop clamps to 0 or 1, the middle scales between the stops', async () => {
  const { d, m } = await setup();
  const raw = (name, r) => m.axis(name, r / 1023);
  raw('Rx', 83); assert.equal(d.values.prop, 0);
  raw('Rx', 40); assert.equal(d.values.prop, 0);            // below the stop
  raw('Rx', 537); assert.ok(near(d.values.prop, 0.5));        // about (83 + 992) / 2
  raw('Rx', 992); assert.equal(d.values.prop, 1);
  raw('Ry', 1023); assert.equal(d.values.throttle, 1);
  raw('Rz', 1000); assert.equal(d.values.mixture, 1);         // past the stop
  d.setMapping('prop', { type: 'axis', axis: 'Rx', invert: true, min: 100, max: 900 });
  raw('Rx', 900); assert.equal(d.values.prop, 0);             // flipped after calibration
  raw('Rx', 300); assert.equal(d.values.prop, 0.75);
  assert.throws(() => d.setMapping('prop', { type: 'axis', axis: 'Rx', min: 900, max: 100 }), /can't use the mapping/);
  assert.match(d.diagnostics(), /prop \(lever\): axis Rx \(raw 100\.\.900\) \(flipped\)/);
  // the Gamepad path has no raw values: calibration works back from 0..1 with the logical range 0..1023
  const frame = { axes: { Rx: 537 / 1023 }, buttons: new Set(), axisOrder: ['Rx'] };
  assert.ok(near(leverValue(frame, DEFAULT_LEVER_MAPPING.prop), 0.5));
});

test('levers, trim and flaps buttons through the default mapping', async () => {
  const { d, m } = await setup();
  const seen = [];
  d.addEventListener('lever', (e) => seen.push([e.detail.control, Math.round(e.detail.value * 100)]));
  const flaps = [];
  d.addEventListener('updown', (e) => flaps.push(e.detail.position));
  m.setLever('throttle', 0.8); m.setLever('mixture', 0.25); m.setLever('trim', 0.6);
  m.flaps('down'); m.flaps('center'); m.flaps('up'); m.flaps('center');
  assert.deepEqual(seen, [['throttle', 80], ['mixture', 25], ['trim', 60]]);
  assert.deepEqual(flaps, ['down', 'center', 'up', 'center']);
  m.press(4); assert.equal(d.values.flaps, 'down'); m.release(4);
  m.press(1); m.press(3); m.release(1); m.release(3);         // buttons 1 and 3: unknown, mapped to nothing
  assert.equal(d.values.flaps, 'center');
});

test('chatty board: a report every few ms with nothing moving sends no events and logs one raw line', async () => {
  const { d, m } = await setup({ chatterMs: 1 });
  await tick(20);
  const counts = { lever: 0, updown: 0, input: 0, raw: 0 };
  for (const k of Object.keys(counts)) d.addEventListener(k, () => counts[k]++);
  const before = d.stats.reports, logLen = d.rawLog.length;
  await tick(120);
  assert.ok(d.stats.reports - before >= 20, `only ${d.stats.reports - before} reports arrived`);
  assert.deepEqual(counts, { lever: 0, updown: 0, input: 0, raw: 0 });
  assert.equal(d.rawLog.length, logLen);
  assert.ok(d.rawLog.at(-1).repeats >= 20);
  assert.match(d.diagnostics(), /then the same \d+ more times/);
  assert.match(d.diagnostics(), /Reports: \d+ received, \d+ different/);
  m.setLever('throttle', 0.5);                                 // one real change: exactly one event among the chatter
  await tick(30);
  assert.equal(counts.lever, 1);
  assert.equal(counts.raw, 1);
  await d.close();
  const sent = m.counts.sent; await tick(20);
  assert.equal(m.counts.sent, sent, 'the mock stops chattering when closed');
});

test('noise and drift: one-count flicker sends nothing, a slow drift still gets through, the ends always do', async () => {
  const { d, m } = await setup();
  const seen = [];
  d.addEventListener('lever', (e) => { if (e.detail.control === 'prop') seen.push(e.detail.value); });
  for (let i = 0; i < 50; i++) m.axis('Rx', (500 + (i % 2)) / 1023);        // flicker 500/501: 1/910 < leverStep
  assert.ok(seen.length <= 1, `flicker sent ${seen.length} events`);
  seen.length = 0;
  for (let r = 501; r <= 520; r++) m.axis('Rx', r / 1023);                   // drift one count per report
  assert.ok(seen.length >= 5 && seen.length <= 10, `drift sent ${seen.length} events`);
  for (const [a, b] of seen.slice(1).map((v, i) => [seen[i], v])) assert.ok(b - a >= 0.002);
  m.axis('Rx', 991 / 1023); m.axis('Rx', 992 / 1023);                       // the last count to the stop
  assert.equal(seen.at(-1), 1);
  // the pure function, frame to frame: same frame twice = no event
  const f = { axes: { Rx: 0.5 }, raw: { Rx: 511 }, ranges: { Rx: [0, 1023] }, buttons: new Set(), axisOrder: ['Rx'] };
  assert.deepEqual(controlEvents(LEVER_CONTROLS, DEFAULT_LEVER_MAPPING, f, f), []);
});

test('Teach learns a lever by axis number and keeps its calibration; Flip works', async () => {
  const { d, m } = await setup();
  const p = d.teach('trim'); await tick(); m.axis('Rz', 0.8);
  assert.deepEqual(await p, { type: 'axis', axis: 2, invert: false, min: 0, max: 1023 });
  const q = d.teach('prop'); await tick(); m.axis('Ry', 0.9);
  assert.deepEqual(await q, { type: 'axis', axis: 1, invert: false, min: 83, max: 992 });
  d.resetMapping();
  assert.equal(d.mapping.prop.axis, 'Rx');
});

test('chooser lists the known board ids plus any joystick; no feature reads or writes', async () => {
  const { bus, d, m } = await setup();
  const filters = bus.requests[0].filters;
  assert.deepEqual(filters.slice(0, 3), GAME_CONTROLLER_FILTERS);
  assert.deepEqual(filters[0], { usagePage: 1, usage: 4 });
  assert.deepEqual(filters.slice(3), LEVER_FILTERS);
  assert.deepEqual(LEVER_FILTERS, [{ vendorId: 0x04d8, productId: 0xe7e5 }]);
  assert.deepEqual([LEVER_VENDOR_ID, LEVER_PRODUCT_ID], [0x04d8, 0xe7e5]);
  assert.match(d.diagnostics(), /vendor 0x04d8 product 0xe7e5/);
  assert.deepEqual([m.counts.featureCalls, m.counts.outputCalls], [0, 0]);
  for (const f of ['../src/levers.js', '../src/index.js', '../README.md', '../demo/main.js', '../index.html']) {
    assert.doesNotMatch(readFileSync(new URL(f, import.meta.url), 'utf8'), /BU0836|Bodnar|0x1dd2/i, f);
  }
});

test('Gamepad API fallback: Chromium places Rx Ry Rz Slider at axes[3..6]; the named mapping reads them', async () => {
  const bus = createMockLevers(1, { chatterMs: 0, revealed: true });
  const gp = bus.devices[0].asGamepad();
  assert.equal(gp.axes.length, 7);
  assert.deepEqual(gamepadFrame(gp).axisOrder, ['X', 'Y', 'Z', 'Rx', 'Ry', 'Rz', 'Slider']);
  const levers = new PowerLevers({ hid: null, gamepads: bus.gamepads });
  levers.useGamepad({ intervalMs: 2 });
  await tick(10);
  const d = levers.devices[0];
  bus.devices[0].hidDevice.opened = true;
  bus.devices[0].setLever('mixture', 0.3); bus.devices[0].setLever('throttle', 0.6); bus.devices[0].flaps('down');
  await tick(20);
  assert.ok(near(d.values.mixture, 0.3, 0.005));
  assert.ok(near(d.values.throttle, 0.6, 0.005));
  assert.equal(d.values.flaps, 'down');
  levers.stopGamepad();
});

test("trim direction: default 'down' (wheel down = 100% = nose up), 'up' flips it; middle is neutral", async () => {
  assert.deepEqual(TRIM_NOSE_UP_AT, ['down', 'up']);
  assert.equal(DEFAULT_TRIM_NOSE_UP_AT, 'down');
  // the pure helpers
  assert.deepEqual([trimPitch(1), trimPitch(0), trimPitch(0.5), trimPitch(0.75)], [1, -1, 0, 0.5]);
  assert.deepEqual([trimPitch(1, 'up'), trimPitch(0, 'up'), trimPitch(0.5, 'up'), trimPitch(0.75, 'up')], [-1, 1, 0, -0.5]);
  assert.equal(trimPitch(null), null);
  assert.deepEqual(trimLabels(), { top: 'NOSE DOWN', bottom: 'NOSE UP' });
  assert.deepEqual(trimLabels('up'), { top: 'NOSE UP', bottom: 'NOSE DOWN' });
  assert.throws(() => trimPitch(0.5, 'sideways'), /trimNoseUpAt must be 'down' or 'up'/);
  // the library option, the per-controller override and the 'trim' event
  const { levers, d, m } = await setup();
  assert.equal(levers.trimNoseUpAt, 'down');
  assert.equal(d.trimNoseUpAt, 'down');
  const seen = [];
  d.addEventListener('trim', (e) => seen.push(e.detail));
  m.setLever('trim', 1);                                              // wheel slid down
  assert.equal(d.values.trim, 1);
  assert.equal(d.trimPitch(), 1);                                     // full nose up
  assert.deepEqual(seen.at(-1), { value: 1, pitch: 1, noseUpAt: 'down' });
  levers.trimNoseUpAt = 'up';                                         // library setting flips every controller
  assert.equal(d.trimNoseUpAt, 'up');
  assert.equal(d.values.trim, 1, 'the raw trim value never changes with the setting');
  assert.equal(d.trimPitch(), -1);                                    // now full nose down
  m.setLever('trim', 0);
  assert.deepEqual(seen.at(-1), { value: 0, pitch: 1, noseUpAt: 'up' });
  d.trimNoseUpAt = 'down';                                            // per-controller override
  assert.equal(levers.trimNoseUpAt, 'up');
  assert.equal(d.trimPitch(), -1);
  d.trimNoseUpAt = null;                                              // back to the library's setting
  assert.equal(d.trimNoseUpAt, 'up');
  assert.throws(() => { levers.trimNoseUpAt = 'left'; }, /must be 'down' or 'up'/);
  const bus2 = createMockLevers(1, { chatterMs: 0 });
  const up = new PowerLevers({ hid: bus2.hid, gamepads: null, trimNoseUpAt: 'up' });
  const d2 = await up.connect(); await tick();
  assert.equal(d2.trimNoseUpAt, 'up');
  assert.equal(d2.trimPitch(), 1);                                    // the mock starts with the wheel slid up
  assert.throws(() => new PowerLevers({ hid: bus2.hid, trimNoseUpAt: 'top' }), /must be 'down' or 'up'/);
});

test('shared origin: only the levers open on reconnect; Forget all leaves the yoke and pedals allowed', async () => {
  const YOKE = { vendorId: 0x294b, productId: 0x1900, productName: 'Yoke (mock)' };
  const PEDALS = { vendorId: 0x06a3, productId: 0x0763, productName: 'Rudder pedals (mock)' };
  const bus = createMockLevers(3, { chatterMs: 0, each: [{}, YOKE, PEDALS] });
  for (const i of [0, 1, 2]) bus.grant(i);             // all allowed on the same site; none picked on this page
  const storage = memoryStorage();
  const levers = new PowerLevers({ hid: bus.hid, gamepads: null, storage });
  const opened = await levers.reconnect();             // the real board's ids (04d8:e7e5) are the levers' own
  assert.deepEqual(opened.map((d) => d.hidDevice), [bus.devices[0].hidDevice]);
  assert.equal(bus.devices[1].counts.opens, 0);
  assert.equal(bus.devices[2].counts.opens, 0);
  await levers.forgetAll();
  assert.deepEqual((await bus.hid.getDevices()).map((d) => d.productName), ['Yoke (mock)', 'Rudder pedals (mock)']);
  assert.equal(levers.storageKey, LEVER_STORAGE_KEY);
  assert.equal(LEVER_STORAGE_KEY, 'avioweave-power-levers:picked');
});

test('shared origin: a board with other ids reopens only after it was picked on this page', async () => {
  const OTHER_BATCH = { vendorId: 0x2341, productId: 0x8036, productName: 'Other batch (mock)' };
  const bus = createMockLevers(2, { chatterMs: 0, each: [OTHER_BATCH, { vendorId: 0x294b, productId: 0x1900, productName: 'Yoke (mock)' }] });
  bus.grant(0); bus.grant(1);
  const storage = memoryStorage();
  assert.deepEqual(await new PowerLevers({ hid: bus.hid, gamepads: null, storage }).reconnect(), []);
  const page = new PowerLevers({ hid: bus.hid, gamepads: null, storage });
  bus.pickNext(0); await page.connect();
  assert.deepEqual(JSON.parse(storage.getItem(LEVER_STORAGE_KEY)), ['2341:8036']);
  await page.devices[0].close();
  const reload = new PowerLevers({ hid: bus.hid, gamepads: null, storage });
  assert.deepEqual((await reload.reconnect()).map((d) => d.hidDevice.productName), ['Other batch (mock)']);
  await reload.devices[0].forget();
  assert.deepEqual((await bus.hid.getDevices()).map((d) => d.productName), ['Yoke (mock)']);
  assert.equal(storage.getItem(LEVER_STORAGE_KEY), null);
});
