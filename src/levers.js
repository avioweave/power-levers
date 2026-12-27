// levers.js - the power lever controller: its controls, the starting mapping, and a PowerLevers class.
//
// Three push-pull knobs (throttle, propeller, mixture), an elevator trim wheel and a flaps switch that springs back
// to center. They are read as a plain USB game controller: four analog axes and (probably) a hat switch.
//
// The starting mapping is what the OWNER REPORTED from his own device (not yet confirmed in this demo): the board
// is probably a Leo Bodnar BU0836-family joystick interface; axis 0 = mixture, 1 = prop, 2 = throttle (reversed),
// 3 = elevator trim (reversed); flaps (uncertain) on Hat Switch 0, hat up = flaps up, hat down = flaps down.
// "Axis N" is the Nth axis the device reports (see mapping.js). Click Teach in the demo, or call
// levers.teach('flaps'), if a unit differs; then paste the demo's Copy report back so the default can be fixed.
import { Controllers } from './controllers.js';
import { createMockDevices } from './mock.js';
import { VERSION } from './index.js';

export const LEVER_CONTROLS = [
  { name: 'throttle', kind: 'lever', label: 'the throttle (black knob)' },
  { name: 'prop', kind: 'lever', label: 'the propeller (blue knob)' },
  { name: 'mixture', kind: 'lever', label: 'the mixture (red knob)' },
  { name: 'trim', kind: 'lever', label: 'the trim wheel', teach: ['Roll the trim wheel a few turns one way.'] },
  { name: 'flaps', kind: 'updown', label: 'the flaps switch' },
];

export const DEFAULT_LEVER_MAPPING = {
  throttle: { type: 'axis', axis: 2, invert: true },
  prop: { type: 'axis', axis: 1, invert: false },
  mixture: { type: 'axis', axis: 0, invert: false },
  trim: { type: 'axis', axis: 3, invert: true },
  flaps: { type: 'hat', hat: 'Hat', up: 'up', down: 'down' },
};

// The flaps mapping to switch to if the switch turns out to be two buttons instead of a hat (the maker's setup
// guide binds "Decrease Flaps" / "Increase Flaps" by pressing the switch, which fits either).
export const FLAPS_AS_BUTTONS = { type: 'buttons', up: 1, down: 2 };

// Leo Bodnar Electronics' USB vendor id (linux-usb.org usb.ids: "1dd2 Leo Bodnar Electronics Ltd"). Product ids
// differ by board and firmware (public logs show 0x1001 for a "BU0836X Interface", and others), so the filter
// takes every product of that vendor. The first BU0836 boards used the shared V-USB/VOTI vendor id 0x16c0 with
// product 0x05b5 (usb.ids: "05b5 BU0836"); many hobby devices share that vendor id, so the product id is part of
// that filter. The usage filters (any joystick, gamepad or multi-axis controller) stay in the chooser too.
export const BODNAR_VENDOR_ID = 0x1dd2;
export const BU0836_FILTERS = [{ vendorId: BODNAR_VENDOR_ID }, { vendorId: 0x16c0, productId: 0x05b5 }];

// A MADE-UP descriptor shaped like a BU0836-family board with four pots wired (the boards hide unconnected analog
// inputs) and the hat in use: report 1 = four 12-bit axes X Y Z Rx (0-4095) in 16-bit fields, one 4-bit hat
// (logical 0-7, physical 0-315 degrees, null state when centered) + 4 padding bits, 32 one-bit buttons; inside a
// Joystick collection. Vendor 0x1dd2, product 0x1001. Replace it with the real one once the lab's "Ask the device"
// has been run on the real controller.
const u = (pageId, id) => ((pageId << 16) | id) >>> 0;
export const MOCK_LEVER_COLLECTIONS = [{
  usagePage: 0x01, usage: 0x04, type: 1, children: [], outputReports: [], featureReports: [],
  inputReports: [{ reportId: 1, items: [
    { usages: [u(1, 0x30), u(1, 0x31), u(1, 0x32), u(1, 0x33)], reportSize: 16, reportCount: 4, logicalMinimum: 0, logicalMaximum: 4095 },
    { usages: [u(1, 0x39)], reportSize: 4, reportCount: 1, logicalMinimum: 0, logicalMaximum: 7, physicalMinimum: 0, physicalMaximum: 315, hasNull: true },
    { isConstant: true, usages: [], reportSize: 4, reportCount: 1 },
    { isRange: true, usageMinimum: u(0x09, 1), usageMaximum: u(0x09, 32), usages: [], reportSize: 1, reportCount: 32, logicalMinimum: 0, logicalMaximum: 1 },
  ] }],
}];

/** Finds power lever controllers (WebHID chooser: any game controller or a BU0836 board; Gamepad API fallback). */
export class PowerLevers extends Controllers {
  constructor(o = {}) {
    super({
      ...o, name: 'levers', controls: LEVER_CONTROLS, mapping: o.mapping || DEFAULT_LEVER_MAPPING,
      filters: [...BU0836_FILTERS, ...(o.filters || [])],
      library: `AvioWeave Power Levers ${VERSION}`,
    });
  }
}

/**
 * n pretend controllers (the made-up BU0836-like descriptor above). Mock methods: setLever(name, 0..1) moves a
 * lever to that CONTROL value through the default mapping (a reversed axis gets 1 - value), leverValue(name),
 * flaps('up'|'down'|'center') pushes the hat; plus everything from createMockDevices (axisAt, hat, press ...).
 */
export function createMockLevers(n = 1, opts = {}) {
  const bus = createMockDevices(n, {
    collections: MOCK_LEVER_COLLECTIONS, productName: 'BU0836X Interface (mock)', vendorId: BODNAR_VENDOR_ID, productId: 0x1001,
    startAxes: { X: 1, Y: 1, Z: 1, Rx: 0.5 }, ...opts,                // mixture rich, prop high, throttle idle, trim middle
  });
  for (const m of bus.devices) {
    m.setLever = (name, value) => { const e = DEFAULT_LEVER_MAPPING[name]; m.axisAt(e.axis, e.invert ? 1 - value : value); };
    m.leverValue = (name) => { const e = DEFAULT_LEVER_MAPPING[name]; const v = m.axes[m.axisOrder[e.axis]]; return e.invert ? 1 - v : v; };
    m.flaps = (position) => m.hat(position === 'up' || position === 'down' ? position : 'center');
  }
  return bus;
}
