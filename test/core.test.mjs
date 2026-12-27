// Shared library tests: descriptor decoding, the mapping table, Teach, the Gamepad API path, and the input-only
// rule (no feature reads, no writes). Runs against pretend devices; no browser needed.  node --test test/
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { inputLayout, decodeInputReport, encodeInputReport, describeDevice, layoutSummary } from '../src/hid-layout.js';
import { controlEvents, axisSteps, checkEntry } from '../src/mapping.js';
import { Controllers, GAME_CONTROLLER_FILTERS } from '../src/controllers.js';
import { createMockDevices } from '../src/mock.js';
import { gamepadFrame } from '../src/gamepad.js';

const u = (p, id) => ((p << 16) | id) >>> 0;
// a typical hobby joystick descriptor: id 3, four 10-bit axes in 16-bit fields, 6 buttons + 2 padding bits, a
// second Slider, and a nested collection
const COLLECTIONS = [{
  usagePage: 1, usage: 4, children: [{
    usagePage: 1, usage: 0, children: [],
    inputReports: [{ reportId: 3, items: [{ usages: [u(1, 0x36)], reportSize: 8, reportCount: 1, logicalMinimum: 0, logicalMaximum: 255 }] }],
  }],
  inputReports: [{ reportId: 3, items: [
    { usages: [u(1, 0x30), u(1, 0x31), u(1, 0x32), u(1, 0x36)], reportSize: 16, reportCount: 4, logicalMinimum: 0, logicalMaximum: 1023 },
    { isRange: true, usageMinimum: u(9, 1), usageMaximum: u(9, 6), usages: [], reportSize: 1, reportCount: 6, logicalMinimum: 0, logicalMaximum: 1 },
    { isConstant: true, reportSize: 1, reportCount: 2 },
  ] }],
}];
const CONTROLS = [
  { name: 'throttle', kind: 'lever', label: 'throttle' }, { name: 'push', kind: 'button', label: 'push' },
  { name: 'knob', kind: 'turn', label: 'knob' }, { name: 'flaps', kind: 'updown', label: 'flaps' },
];
const MAPPING = { throttle: { type: 'axis', axis: 'X' }, push: { type: 'button', button: 5 }, knob: { type: 'buttons', cw: 1, ccw: 2 }, flaps: { type: 'buttons', up: 3, down: 4 } };
const tick = (ms = 5) => new Promise((r) => setTimeout(r, ms));
const setup = async (opts = {}) => {
  const bus = createMockDevices(1, { collections: COLLECTIONS, ...opts });
  const lib = new Controllers({ hid: bus.hid, gamepads: bus.gamepads, controls: CONTROLS, mapping: MAPPING, name: 'test' });
  const d = await lib.connect();
  await tick();
  return { bus, lib, d, m: bus.devices[0] };
};

test('layout follows the descriptor: axes, numbered buttons, padding, nested items, repeated usages', () => {
  const layout = inputLayout(COLLECTIONS);
  const r = layout.get(3);
  assert.equal(r.bits, 64 + 8 + 8);
  assert.deepEqual(r.fields.filter((f) => f.kind === 'axis').map((f) => f.name), ['X', 'Y', 'Z', 'Slider', 'Slider2']);
  assert.deepEqual(r.fields.filter((f) => f.kind === 'button').map((f) => f.number), [1, 2, 3, 4, 5, 6]);
  assert.match(layoutSummary(layout), /report 3: 5 axes \(X Y Z Slider Slider2\), 6 buttons, 10 bytes/);
});

test('encode and decode are inverses; values scale by the logical range', () => {
  const layout = inputLayout(COLLECTIONS);
  const bytes = encodeInputReport(layout, 3, { buttons: new Set([2, 6]), axes: { X: 1, Y: 0.5, Slider2: 1 } });
  assert.equal(bytes.length, 10);
  assert.deepEqual([bytes[0], bytes[1]], [0xff, 0x03]);           // 1023, least significant byte first
  const f = decodeInputReport(layout, 3, bytes);
  assert.deepEqual([...f.buttons], [2, 6]);
  assert.equal(f.axes.X, 1); assert.equal(f.raw.X, 1023);
  assert.ok(Math.abs(f.axes.Y - 0.5) < 0.001);
  assert.equal(f.axes.Slider2, 1);
  assert.equal(decodeInputReport(layout, 9, bytes), null);
});

test('describeDevice prints every item in the switch panel lab format', () => {
  const text = describeDevice({ productName: 'Thing', vendorId: 0x2341, productId: 0x8036, collections: COLLECTIONS });
  assert.match(text, /^Thing {2}vendor 0x2341 product 0x8036/);
  assert.match(text, /collection: usage page 0x0001, usage 0x0004/);
  assert.match(text, /in \(device -> computer\): report id 3, 9 bytes/);
  assert.match(text, /bits 0-63: 4x16 bits, data, usages 0x00010030 0x00010031 0x00010032 0x00010036, logical 0\.\.1023/);
  assert.match(text, /bits 70-71: 2x1 bits, PADDING \(constant\)/);
  assert.match(text, / {2}collection: usage page 0x0001, usage 0x0000/);    // nested, indented
});

test('the chooser asks for any game controller, not fixed vendor ids; any=true lists every HID device', async () => {
  const { bus, lib } = await setup();
  assert.deepEqual(bus.requests[0].filters.slice(0, 3), GAME_CONTROLLER_FILTERS);
  await lib.connect({ any: true }).catch(() => {});
  assert.deepEqual(bus.requests[1].filters, []);
});

test('named events: lever, button, turn (one per click), updown', async () => {
  const { d, m } = await setup();
  const seen = [];
  d.addEventListener('control', (e) => seen.push(e.detail));
  m.axis('X', 0.75);
  m.click(1); m.click(1); m.click(2);
  m.press(5); m.release(5);
  m.press(3); m.release(3); m.press(4);
  const lever = seen.find((e) => e.kind === 'lever');
  assert.ok(Math.abs(lever.value - 0.75) < 0.002);
  assert.deepEqual(seen.filter((e) => e.kind === 'turn').map((e) => e.delta), [1, 1, -1]);
  assert.deepEqual(seen.filter((e) => e.kind === 'button').map((e) => e.pressed), [true, false]);
  assert.deepEqual(seen.filter((e) => e.kind === 'updown').map((e) => e.position), ['up', 'center', 'down']);
  assert.equal(d.values.knob, 1);
});

test('the mapping table can be edited; Flip turns a lever around; bad entries throw', async () => {
  const { d, m } = await setup();
  d.setMapping('throttle', { type: 'axis', axis: 'Y', invert: true });
  m.axis('Y', 0.2);
  assert.ok(Math.abs(d.values.throttle - 0.8) < 0.002);
  assert.throws(() => d.setMapping('throttle', { type: 'button', button: 1 }), /can't use/);
  assert.throws(() => d.setMapping('nope', { type: 'button', button: 1 }), /Unknown control/);
  assert.throws(() => checkEntry('turn', { type: 'buttons', cw: 1 }), /can't use/);
  d.resetMapping();
  assert.equal(d.mapping.throttle.axis, 'X');
});

test('Teach learns a lever, a button, a two-step knob and an axis knob', async () => {
  const { d, m } = await setup();
  const prompts = [];
  d.addEventListener('teach', (e) => prompts.push(e.detail.prompt));
  let p = d.teach('throttle'); m.axis('Z', 0.9);
  assert.deepEqual(await p, { type: 'axis', axis: 'Z', invert: false });
  p = d.teach('push'); m.press(6); m.release(6);
  assert.deepEqual(await p, { type: 'button', button: 6 });
  p = d.teach('knob'); m.click(4); await tick(); m.click(4); m.click(3);
  assert.deepEqual(await p, { type: 'buttons', cw: 4, ccw: 3 });
  assert.match(prompts.join('|'), /one click clockwise.*counter-clockwise/);
  p = d.teach('knob'); m.axis('Slider', 0.1);
  assert.deepEqual(await p, { type: 'axis', axis: 'Slider', invert: false });
  assert.equal(d.mapping.knob.axis, 'Slider');
  await assert.rejects(d.teach('push', { timeoutMs: 20 }), /Nothing moved/);
});

test('a knob that counts on an axis: steps from the raw value, wrapping at the end of the range', () => {
  const f = (raw) => ({ axes: { Dial: raw / 255 }, raw: { Dial: raw }, ranges: { Dial: [0, 255] }, buttons: new Set() });
  assert.equal(axisSteps(f(10), f(12), 'Dial'), 2);
  assert.equal(axisSteps(f(255), f(0), 'Dial'), 1);
  assert.equal(axisSteps(f(0), f(255), 'Dial'), -1);
  const ev = controlEvents([{ name: 'k', kind: 'turn' }], { k: { type: 'axis', axis: 'Dial', invert: true } }, f(5), f(6));
  assert.deepEqual(ev, [{ kind: 'turn', control: 'k', delta: -1 }]);
});

test('raw reports are logged and exposed; diagnostics holds descriptor, mapping and raw lines', async () => {
  const { d, m } = await setup();
  const raws = [];
  d.addEventListener('raw', (e) => raws.push(e.detail));
  m.press(1);
  assert.equal(raws.at(-1).reportId, 3);
  assert.match(raws.at(-1).hex, /^00 00 00 00 00 00 00 00 01/);
  const text = d.diagnostics();
  assert.match(text, /== Ask the device \(HID description\) ==/);
  assert.match(text, /vendor 0x2341 product 0x8036/);
  assert.match(text, /throttle \(lever\): axis X/);
  assert.match(text, /id 3 {2}00 00/);
});

test('input only: the library never reads or writes feature or output reports', async () => {
  const { d, m } = await setup();
  m.axis('X', 0.3); m.click(1);
  await d.teach('push', { timeoutMs: 10 }).catch(() => {});
  d.diagnostics();
  assert.deepEqual([m.counts.featureCalls, m.counts.outputCalls], [0, 0]);
  for (const file of readdirSync(new URL('../src/', import.meta.url))) {
    const src = readFileSync(new URL(`../src/${file}`, import.meta.url), 'utf8');
    assert.doesNotMatch(src, /\.(receiveFeatureReport|sendFeatureReport|sendReport)\(/, file);
  }
  for (const file of readdirSync(new URL('../demo/', import.meta.url)).filter((f) => f.endsWith('.js'))) {
    const src = readFileSync(new URL(`../demo/${file}`, import.meta.url), 'utf8');
    assert.doesNotMatch(src, /\.(receiveFeatureReport|sendFeatureReport|sendReport|transferOut|claimInterface)\(/, file);
  }
});

test('reconnect, unplug and plug back in', async () => {
  const { bus, lib, m } = await setup();
  m.unplug(); await tick();
  assert.equal(lib.devices.length, 0);
  m.plugIn(); await tick();
  assert.equal(lib.devices.length, 1);
  const lib2 = new Controllers({ hid: bus.hid, gamepads: null, controls: CONTROLS, mapping: MAPPING });
  await lib2.reconnect();
  assert.equal(lib2.devices.length, 1);
});

test('Gamepad API fallback: same mapping, 1-based buttons, axes by HID order', async () => {
  const bus = createMockDevices(1, { collections: COLLECTIONS, revealed: true });
  const lib = new Controllers({ hid: null, gamepads: bus.gamepads, controls: CONTROLS, mapping: MAPPING });
  const seen = [];
  lib.addEventListener('connect', (e) => e.detail.device.addEventListener('control', (ev) => seen.push(ev.detail)));
  lib.useGamepad({ intervalMs: 2 });
  await tick(10);
  assert.equal(lib.devices.length, 1);
  assert.equal(lib.devices[0].source, 'gamepad');
  const gp = bus.devices[0].asGamepad();
  gp.buttons[4].pressed = true;
  assert.deepEqual([...gamepadFrame(gp).buttons], [5]);
  lib.devices[0].handleFrame(gamepadFrame(gp));
  assert.ok(seen.some((e) => e.control === 'push' && e.pressed));
  assert.match(lib.devices[0].diagnostics(), /Gamepad API gives no HID description/);
  lib.stopGamepad();
});
