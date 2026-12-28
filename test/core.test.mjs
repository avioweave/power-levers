// Shared library tests: descriptor decoding, the mapping table, Teach, the Gamepad API path, and the input-only
// rule (no feature reads, no writes). Runs against pretend devices; no browser needed.  node --test test/
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { inputLayout, decodeInputReport, encodeInputReport, describeDevice, layoutSummary, hatDirection, hatValue, axisOrderOf, HAT_DIRECTIONS } from '../src/hid-layout.js';
import { controlEvents, axisSteps, checkEntry, hatIs } from '../src/mapping.js';
import { Controllers, GAME_CONTROLLER_FILTERS, memoryStorage } from '../src/controllers.js';
import { createMockDevices } from '../src/mock.js';
import { gamepadFrame, hatAxisDirection, hatAxisValue, dpadDirection } from '../src/gamepad.js';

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
  assert.deepEqual(await p, { type: 'axis', axis: 2, invert: false });       // stored by place in the axis order
  p = d.teach('push'); m.press(6); m.release(6);
  assert.deepEqual(await p, { type: 'button', button: 6 });
  p = d.teach('knob'); m.click(4); await tick(); m.click(4); m.click(3);
  assert.deepEqual(await p, { type: 'buttons', cw: 4, ccw: 3 });
  assert.match(prompts.join('|'), /one click clockwise.*counter-clockwise/);
  p = d.teach('knob'); m.axis('Slider', 0.1);
  assert.deepEqual(await p, { type: 'axis', axis: 3, invert: false });
  assert.equal(d.mapping.knob.axis, 3);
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
  const lib2 = new Controllers({ hid: bus.hid, gamepads: null, controls: CONTROLS, mapping: MAPPING, name: 'test', storage: lib.storage });
  await lib2.reconnect();
  assert.equal(lib2.devices.length, 1);
});

// ---- shared origin: every AvioWeave demo is on one site, so getDevices() also returns other demos' devices
const YOKE = { vendorId: 0x294b, productId: 0x1900, productName: 'Yoke (mock)' };
const PEDALS = { vendorId: 0x06a3, productId: 0x0763, productName: 'Rudder pedals (mock)' };
const sharedOrigin = () => {
  const bus = createMockDevices(3, { collections: COLLECTIONS, each: [{}, YOKE, PEDALS] });
  bus.grant(1); bus.grant(2);                          // allowed earlier on the yoke and pedals demos
  return bus;
};

test('shared origin: reconnect opens only the device picked on this page, and remembers it by vendor:product', async () => {
  const bus = sharedOrigin(), storage = memoryStorage();
  const before = new Controllers({ hid: bus.hid, gamepads: null, controls: CONTROLS, mapping: MAPPING, name: 'test', storage });
  assert.deepEqual(await before.reconnect(), []);      // nothing picked here yet: the yoke and pedals stay closed
  assert.equal(bus.devices[1].counts.opens + bus.devices[2].counts.opens, 0);
  bus.pickNext(0); await before.connect();
  assert.deepEqual(JSON.parse(storage.getItem('avioweave-test:picked')), ['2341:8036']);
  await before.devices[0].close();
  const lib = new Controllers({ hid: bus.hid, gamepads: null, controls: CONTROLS, mapping: MAPPING, name: 'test', storage });
  const opened = await lib.reconnect();
  assert.deepEqual(opened.map((d) => d.hidDevice), [bus.devices[0].hidDevice]);
  assert.deepEqual((await lib.grantedDevices()).map((d) => d.productName), ['Game controller (mock)']);
  assert.equal(bus.devices[1].counts.opens, 0);
  assert.equal(bus.devices[2].counts.opens, 0);
  bus.devices[1].unplug(); bus.devices[1].plugIn(); await tick();   // the yoke plugged back in: not ours
  assert.equal(bus.devices[1].counts.opens, 0);
  assert.equal(lib.devices.length, 1);
});

test('shared origin: forgetAll and forget(device) leave other demos\' devices allowed', async () => {
  const bus = sharedOrigin(), storage = memoryStorage();
  const lib = new Controllers({ hid: bus.hid, gamepads: null, controls: CONTROLS, mapping: MAPPING, name: 'test', storage });
  bus.pickNext(0); const d = await lib.connect();
  await lib.forget(d);
  assert.deepEqual((await bus.hid.getDevices()).map((x) => x.productName), ['Yoke (mock)', 'Rudder pedals (mock)']);
  assert.equal(storage.getItem('avioweave-test:picked'), null);
  bus.pickNext(0); await lib.connect();
  await lib.devices[0].close();                         // closed but still allowed: forgetAll must still drop it
  await lib.forgetAll();
  assert.deepEqual((await bus.hid.getDevices()).map((x) => x.productName), ['Yoke (mock)', 'Rudder pedals (mock)']);
  assert.equal(storage.getItem('avioweave-test:picked'), null);
});

test('shared origin: a device picked with connect({ any: true }) is remembered too; pretend libraries use memory', async () => {
  const bus = sharedOrigin(), storage = memoryStorage();
  const lib = new Controllers({ hid: bus.hid, gamepads: null, controls: CONTROLS, mapping: MAPPING, name: 'test', storage });
  bus.pickNext(1); await lib.connect({ any: true });   // the user chose the yoke here on purpose
  assert.deepEqual(lib.pickedKeys(), ['294b:1900']);
  const pretend = new Controllers({ hid: bus.hid, gamepads: null, controls: CONTROLS, mapping: MAPPING, name: 'test' });
  assert.notEqual(pretend.storage, globalThis.localStorage);
  assert.deepEqual(pretend.pickedKeys(), []);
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

// ---- hat switches (Generic Desktop 0x39)
const HAT_COLLECTIONS = (hatItem) => [{
  usagePage: 1, usage: 4, children: [],
  inputReports: [{ reportId: 0, items: [
    { usages: [u(1, 0x30), u(1, 0x31)], reportSize: 8, reportCount: 2, logicalMinimum: 0, logicalMaximum: 255 },
    { usages: [u(1, 0x39)], reportSize: 4, reportCount: 1, ...hatItem },
    { isConstant: true, reportSize: 4, reportCount: 1 },
    { isRange: true, usageMinimum: u(9, 1), usageMaximum: u(9, 4), usages: [], reportSize: 1, reportCount: 4, logicalMinimum: 0, logicalMaximum: 1 },
    { isConstant: true, reportSize: 1, reportCount: 4 },
  ] }],
}];
const STD_HAT = { logicalMinimum: 0, logicalMaximum: 7, physicalMinimum: 0, physicalMaximum: 315, hasNull: true };
const hatByte = (layout, v) => { const b = new Uint8Array(4); b[2] = v & 0x0f; return decodeInputReport(layout, 0, b); };

test('hat 0-7 with a null state: each of the 8 directions, and centered for 8 and 15', () => {
  const layout = inputLayout(HAT_COLLECTIONS(STD_HAT));
  const hat = layout.get(0).fields.find((f) => f.kind === 'hat');
  assert.deepEqual({ name: hat.name, offset: hat.offset, size: hat.size }, { name: 'Hat', offset: 16, size: 4 });
  assert.match(layoutSummary(layout), /2 axes \(X Y\), 1 hat, 4 buttons, 4 bytes/);
  const seen = [];
  for (let v = 0; v <= 7; v++) seen.push(hatByte(layout, v).hats.Hat);
  assert.deepEqual(seen, ['up', 'up-right', 'right', 'down-right', 'down', 'down-left', 'left', 'up-left']);
  assert.equal(hatByte(layout, 8).hats.Hat, 'center');
  assert.equal(hatByte(layout, 15).hats.Hat, 'center');
  assert.equal(hatByte(layout, 15).raw.Hat, 15);
  // the hat does not leak into axes or buttons
  assert.deepEqual(Object.keys(hatByte(layout, 0).axes), ['X', 'Y']);
  assert.equal(hatByte(layout, 0).buttons.size, 0);
  // encode is the inverse; centered encodes as a value outside 0..7
  for (const dir of [...HAT_DIRECTIONS, 'center']) {
    const bytes = encodeInputReport(layout, 0, { hats: { Hat: dir } });
    assert.equal(decodeInputReport(layout, 0, bytes).hats.Hat, dir, dir);
  }
  assert.equal(hatValue(hat, 'center'), 8);
});

test('hat variants: counted from 1 (0 = centered), degrees as logical values, a four-way hat, no physical range', () => {
  const from1 = inputLayout(HAT_COLLECTIONS({ logicalMinimum: 1, logicalMaximum: 8, physicalMinimum: 0, physicalMaximum: 315 })).get(0).fields.find((f) => f.kind === 'hat');
  assert.equal(hatDirection(from1, 0), 'center');
  assert.equal(hatDirection(from1, 1), 'up');
  assert.equal(hatDirection(from1, 5), 'down');
  assert.equal(hatDirection(from1, 8), 'up-left');
  assert.equal(hatValue(from1, 'center'), 9);
  const degrees = { min: 0, max: 315, physMin: 0, physMax: 315, size: 9 };          // the value is the angle itself
  assert.equal(hatDirection(degrees, 0), 'up');
  assert.equal(hatDirection(degrees, 180), 'down');
  assert.equal(hatDirection(degrees, 270), 'left');
  assert.equal(hatDirection(degrees, 511), 'center');
  const fourWay = { min: 0, max: 3, physMin: 0, physMax: 270, size: 4 };
  assert.deepEqual([0, 1, 2, 3, 4].map((v) => hatDirection(fourWay, v)), ['up', 'right', 'down', 'left', 'center']);
  const noPhys = { min: 0, max: 7, physMin: 0, physMax: 0, size: 4 };             // spread evenly: 360 / 8 steps
  assert.deepEqual([0, 2, 4, 6, 7, 9].map((v) => hatDirection(noPhys, v)), ['up', 'right', 'down', 'left', 'up-left', 'center']);
  assert.ok(hatIs('up-left', 'up') && hatIs('up-left', 'left') && !hatIs('up-left', 'down') && !hatIs('center', 'up'));
});

test('describeDevice shows a hat item with its physical range and null state; axis order follows the descriptor', () => {
  const text = describeDevice({ productName: 'Hat', vendorId: 0x1234, productId: 0x5678, collections: HAT_COLLECTIONS(STD_HAT) });
  assert.match(text, /bits 16-19: 1x4 bits, data, usages 0x00010039, logical 0\.\.7, physical 0\.\.315, null state/);
  assert.deepEqual(axisOrderOf(inputLayout(COLLECTIONS)), ['X', 'Y', 'Z', 'Slider', 'Slider2']);
});

test('flaps on a hat: up/down/center events, diagonals count, Teach picks hat directions or buttons', async () => {
  const bus = createMockDevices(1, { collections: HAT_COLLECTIONS(STD_HAT) });
  const controls = [{ name: 'flaps', kind: 'updown', label: 'flaps' }, { name: 'lever', kind: 'lever', label: 'lever' }];
  const lib = new Controllers({ hid: bus.hid, gamepads: null, controls, mapping: { flaps: { type: 'hat', hat: 'Hat', up: 'up', down: 'down' }, lever: { type: 'axis', axis: 1 } } });
  const d = await lib.connect(); await tick();
  const m = bus.devices[0];
  const seen = [];
  d.addEventListener('updown', (e) => seen.push(e.detail.position));
  m.hat('up'); m.hat('center'); m.hat('down-left'); m.hat('center'); m.hat('left');
  assert.deepEqual(seen, ['up', 'center', 'down', 'center']);           // left alone is neither: no event
  assert.equal(d.values.flaps, 'center');
  assert.throws(() => d.setMapping('flaps', { type: 'hat', hat: 'Hat', up: 'up', down: 'up' }), /can't use/);
  assert.throws(() => d.setMapping('flaps', { type: 'hat', hat: 'Hat', up: 'north', down: 'down' }), /can't use/);
  // Teach: a hat
  m.hat('center');
  let p = d.teach('flaps'); m.hat('left'); await tick(); m.hat('center'); m.hat('right');
  assert.deepEqual(await p, { type: 'hat', hat: 'Hat', up: 'left', down: 'right' });
  // Teach: two buttons instead
  m.hat('center');
  p = d.teach('flaps'); m.press(3); m.release(3); await tick(); m.press(4);
  assert.deepEqual(await p, { type: 'buttons', up: 3, down: 4 });
  m.release(4);
  // a lever taught on this device is stored by axis place, and the hat never counts as an axis
  p = d.teach('lever'); m.hat('up'); m.axis('X', 0.9);
  assert.deepEqual(await p, { type: 'axis', axis: 0, invert: false });
  assert.match(d.diagnostics(), /Axis order \("axis N" in the mapping\): 0 X, 1 Y/);
  assert.match(d.diagnostics(), /Hats now: Hat up \(raw 0\)/);
});

test('Gamepad API hats: as axes[9] (-1 .. 1, 9/7 centered) or as d-pad buttons 12-15', async () => {
  const levels = [-1, -0.714, -0.429, -0.143, 0.143, 0.429, 0.714, 1];
  assert.deepEqual(levels.map(hatAxisDirection), HAT_DIRECTIONS);
  assert.equal(hatAxisDirection(9 / 7), 'center');
  assert.equal(hatAxisDirection(1.28571), 'center');
  assert.equal(hatAxisDirection(0), 'center');                          // between two levels: not a direction
  for (const dir of HAT_DIRECTIONS) assert.equal(hatAxisDirection(hatAxisValue(dir)), dir);
  assert.deepEqual([dpadDirection(1, 0, 0, 0), dpadDirection(0, 1, 1, 0), dpadDirection(0, 0, 0, 1), dpadDirection(0, 0, 0, 0)], ['up', 'down-left', 'right', 'center']);
  // a centered hat at another index is found by its out-of-range value and remembered
  const hatAxes = new Set();
  const f1 = gamepadFrame({ buttons: [], axes: [0, 0.5, 9 / 7], mapping: '' }, hatAxes);
  assert.deepEqual(f1.hats, { Hat: 'center' });
  assert.deepEqual(f1.axisOrder, ['X', 'Y', null]);
  assert.ok(!('Z' in f1.axes));
  assert.deepEqual(gamepadFrame({ buttons: [], axes: [0, 0.5, -1], mapping: '' }, hatAxes).hats, { Hat: 'up' });
  // the mock in both styles, through the library
  for (const style of ['axis', 'dpad']) {
    const bus = createMockDevices(1, { collections: HAT_COLLECTIONS(STD_HAT), revealed: true, gamepadHat: style });
    const lib = new Controllers({ hid: null, gamepads: bus.gamepads, controls: [{ name: 'flaps', kind: 'updown', label: 'flaps' }], mapping: { flaps: { type: 'hat', hat: 'Hat', up: 'up', down: 'down' } } });
    lib.useGamepad({ intervalMs: 2 });
    await tick(10);
    const gp = bus.devices[0].asGamepad();
    if (style === 'axis') { assert.equal(gp.axes.length, 10); assert.ok(Math.abs(gp.axes[9] - 9 / 7) < 1e-9); }
    else { assert.equal(gp.mapping, 'standard'); assert.equal(gp.buttons.length, 16); }
    bus.devices[0].hidDevice.opened = true;
    bus.devices[0].hat('down'); await tick(10);
    assert.equal(lib.devices[0].values.flaps, 'down', style);
    bus.devices[0].hat('center'); await tick(10);
    assert.equal(lib.devices[0].values.flaps, 'center', style);
    lib.stopGamepad();
  }
});
