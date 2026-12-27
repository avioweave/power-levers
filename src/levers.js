// levers.js - the power lever controller: its controls, the starting mapping guess, and a PowerLevers class.
//
// Three push-pull knobs (throttle, propeller, mixture), an elevator trim wheel and a flaps switch that springs back
// to center. The knobs, the wheel and the switch are read as a plain USB game controller: three or four analog axes
// and two buttons.
//
// The starting mapping is a GUESS (no public source gives this device's HID layout, and hobby-built devices may
// differ between batches): axes X, Y, Z, Rx in left-to-right order and buttons 1 / 2 for flaps up / down. Click
// Teach in the demo, or call levers.teach('throttle'), to learn the real one; then paste the demo's Copy report
// back so the default can be fixed.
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
  throttle: { type: 'axis', axis: 'X', invert: false },
  prop: { type: 'axis', axis: 'Y', invert: false },
  mixture: { type: 'axis', axis: 'Z', invert: false },
  trim: { type: 'axis', axis: 'Rx', invert: false },
  flaps: { type: 'buttons', up: 1, down: 2 },
};

// A MADE-UP descriptor for the pretend controller: report 1 = four 10-bit axes (X Y Z Rx) in 16-bit fields and
// 8 one-bit buttons, inside a Joystick collection. Replace it with the real one once the lab's "Ask the device"
// has been run on the real controller.
const u = (pageId, id) => ((pageId << 16) | id) >>> 0;
export const MOCK_LEVER_COLLECTIONS = [{
  usagePage: 0x01, usage: 0x04, type: 1, children: [], outputReports: [], featureReports: [],
  inputReports: [{ reportId: 1, items: [
    { usages: [u(1, 0x30), u(1, 0x31), u(1, 0x32), u(1, 0x33)], reportSize: 16, reportCount: 4, logicalMinimum: 0, logicalMaximum: 1023 },
    { isRange: true, usageMinimum: u(0x09, 1), usageMaximum: u(0x09, 8), usages: [], reportSize: 1, reportCount: 8, logicalMinimum: 0, logicalMaximum: 1 },
  ] }],
}];

/** Finds power lever controllers (WebHID chooser for any game controller, plus the Gamepad API fallback). */
export class PowerLevers extends Controllers {
  constructor(o = {}) {
    super({
      ...o, name: 'levers', controls: LEVER_CONTROLS, mapping: o.mapping || DEFAULT_LEVER_MAPPING,
      library: `AvioWeave Power Levers ${VERSION}`,
    });
  }
}

/** n pretend controllers (made-up descriptor above). Mock methods: setLever(name, 0..1), flaps('up'|'down'|'center'). */
export function createMockLevers(n = 1, opts = {}) {
  const bus = createMockDevices(n, {
    collections: MOCK_LEVER_COLLECTIONS, productName: 'Power levers (mock)', startAxes: { X: 0, Y: 1, Z: 1, Rx: 0.5 }, ...opts,
  });
  for (const m of bus.devices) {
    m.setLever = (name, value) => m.axis(DEFAULT_LEVER_MAPPING[name].axis, value);
    m.flaps = (position) => {
      const { up, down } = DEFAULT_LEVER_MAPPING.flaps;
      m.hold(up, position === 'up'); m.hold(down, position === 'down');
    };
  }
  return bus;
}
