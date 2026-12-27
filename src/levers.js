// levers.js - the power lever controller: its controls, the starting mapping, and a PowerLevers class.
//
// Left to right: an elevator trim wheel, three push-pull levers (black, blue and red handles) and a flaps switch
// that springs back to center. To the computer it is a plain USB joystick. What a real board reported (see README "Seen on a real
// board"): vendor 0x04d8 product 0xe7e5, named "FlightSimStuff Controller"; input report id 0, 11 bytes:
//   byte 0      buttons 1-4 in bits 0-3 (bits 4-7 padding); flaps down = button 4, flaps up = button 2
//   bytes 1-2   Rx      blue handle    (moves about 8% .. 97% of 0..1023)
//   bytes 3-4   Ry      black handle  (about 8% .. 100%)
//   bytes 5-6   Rz      red handle     (about 8% .. 97%)
//   bytes 7-8   Slider  trim wheel
//   bytes 9-10  Slider  (a second one; nothing seen moving it)
// The board sends a report about every millisecond even when nothing moves; the Controller ignores repeats.
// Which way is "forward" for each lever is not confirmed: Flip in the demo, or invert: true.
import { Controllers } from './controllers.js';
import { createMockDevices } from './mock.js';
import { VERSION } from './index.js';

// Physical order on the box, left to right: trim wheel, black handle, blue handle, red handle, flaps switch. The
// levers are identified by handle color; throttle / propeller / mixture are default names from the usual
// light-aircraft color code (black, blue, red), which matches this board's left-to-right order. The data order in
// the report (Rx blue, Ry black, Rz red, Slider trim) differs from the physical order.
export const LEVER_CONTROLS = [
  { name: 'throttle', kind: 'lever', color: 'black', label: 'the black handle (throttle)' },
  { name: 'prop', kind: 'lever', color: 'blue', label: 'the blue handle (propeller)' },
  { name: 'mixture', kind: 'lever', color: 'red', label: 'the red handle (mixture)' },
  { name: 'trim', kind: 'lever', label: 'the trim wheel', teach: ['Roll the trim wheel a few turns one way.'] },
  { name: 'flaps', kind: 'updown', label: 'the flaps switch' },
];
/** Lever control names by handle color: LEVER_BY_COLOR.black === 'throttle'. */
export const LEVER_BY_COLOR = { black: 'throttle', blue: 'prop', red: 'mixture' };

// The raw range each lever was seen to travel on a real board (logical range 0..1023): about 8% to 97% or 100%.
// 8% of 1023 = 82, 97% = 992. A lever at either stop then reads 0 or 1. The trim wheel's travel was not reported,
// so it keeps the full range. Adjust per unit with setMapping (or the raw min/max boxes in the demo).
export const LEVER_LOGICAL_MAX = 1023;
export const OBSERVED_LEVER_RANGES = {
  throttle: { min: 82, max: 1023 },       // black handle, Ry: about 8% .. 100%
  prop: { min: 82, max: 992 },            // blue handle, Rx: about 8% .. 97%
  mixture: { min: 82, max: 992 },         // red handle, Rz: about 8% .. 97%
  trim: { min: 0, max: 1023 },            // trim wheel, Slider: travel not reported yet
};

// Axes are named, not numbered, so the same table works on WebHID and on the Gamepad API path in Chromium on
// macOS and Windows (which puts Rx at axes[3], Ry at 4, Rz at 5, Slider at 6). invert: false everywhere because
// the forward direction is not confirmed yet.
export const DEFAULT_LEVER_MAPPING = {
  throttle: { type: 'axis', axis: 'Ry', invert: false, ...OBSERVED_LEVER_RANGES.throttle },
  prop: { type: 'axis', axis: 'Rx', invert: false, ...OBSERVED_LEVER_RANGES.prop },
  mixture: { type: 'axis', axis: 'Rz', invert: false, ...OBSERVED_LEVER_RANGES.mixture },
  trim: { type: 'axis', axis: 'Slider', invert: false, ...OBSERVED_LEVER_RANGES.trim },
  flaps: { type: 'buttons', up: 2, down: 4 },
};

// USB ids the real board reported. 0x04d8 is Microchip Technology's vendor id, shared by many hobby boards built
// on its chips, so the filter always includes the product id. The chooser also lists any USB joystick, gamepad or
// multi-axis controller (Controllers adds those usage filters), in case another batch uses other ids.
export const LEVER_VENDOR_ID = 0x04d8;
export const LEVER_PRODUCT_ID = 0xe7e5;
export const LEVER_FILTERS = [{ vendorId: LEVER_VENDOR_ID, productId: LEVER_PRODUCT_ID }];

// The real board's HID description, item for item, as the browser handed it over (see README). The pretend
// controller uses it, so the mock and the hardware decode through the same code.
const u = (pageId, id) => ((pageId << 16) | id) >>> 0;
export const MOCK_LEVER_COLLECTIONS = [{
  usagePage: 0x01, usage: 0x04, type: 1, children: [], outputReports: [], featureReports: [],
  inputReports: [{ reportId: 0, items: [
    { isRange: true, usageMinimum: u(0x09, 1), usageMaximum: u(0x09, 4), usages: [], reportSize: 1, reportCount: 4, logicalMinimum: 0, logicalMaximum: 1 },
    { isConstant: true, usages: [], reportSize: 1, reportCount: 4 },
    { usages: [u(1, 0x33), u(1, 0x34), u(1, 0x35), u(1, 0x36), u(1, 0x36)], reportSize: 16, reportCount: 5, logicalMinimum: 0, logicalMaximum: 1023 },
  ] }],
}];

/** Finds power lever controllers (WebHID chooser: the known board ids or any joystick; Gamepad API fallback). */
export class PowerLevers extends Controllers {
  constructor(o = {}) {
    super({
      ...o, name: 'levers', controls: LEVER_CONTROLS, mapping: o.mapping || DEFAULT_LEVER_MAPPING,
      filters: [...LEVER_FILTERS, ...(o.filters || [])],
      library: `AvioWeave Power Levers ${VERSION}`,
    });
  }
}

const axisOf = (m, e) => (typeof e.axis === 'number' ? m.axisOrder[e.axis] : e.axis);

/**
 * n pretend controllers with the real board's description and ids. By default each one repeats its report every
 * 4 ms while open, like the real board (opts.chatterMs: 0 turns that off). Mock methods: setLever(name, 0..1) moves
 * a lever to that CONTROL value through the default mapping (calibration and flip included), leverValue(name),
 * flaps('up'|'down'|'center') holds button 2 or 4; plus everything from createMockDevices (axis, press ...).
 */
export function createMockLevers(n = 1, opts = {}) {
  const r = OBSERVED_LEVER_RANGES;
  const start = (name, v) => (r[name].min + v * (r[name].max - r[name].min)) / LEVER_LOGICAL_MAX;
  const bus = createMockDevices(n, {
    collections: MOCK_LEVER_COLLECTIONS, productName: 'FlightSimStuff Controller (mock)', vendorId: LEVER_VENDOR_ID, productId: LEVER_PRODUCT_ID,
    startAxes: { Ry: start('throttle', 0), Rx: start('prop', 1), Rz: start('mixture', 1), Slider: 0.5 },   // idle, full, full, middle
    chatterMs: 4, ...opts,
  });
  for (const m of bus.devices) {
    m.setLever = (name, value) => {
      const e = DEFAULT_LEVER_MAPPING[name];
      const v = e.invert ? 1 - value : value;
      m.axis(axisOf(m, e), (e.min + v * (e.max - e.min)) / LEVER_LOGICAL_MAX);
    };
    m.leverValue = (name) => {
      const e = DEFAULT_LEVER_MAPPING[name];
      const raw = Math.round(m.axes[axisOf(m, e)] * LEVER_LOGICAL_MAX);
      const v = Math.min(1, Math.max(0, (raw - e.min) / (e.max - e.min)));
      return e.invert ? 1 - v : v;
    };
    m.flaps = (position) => {
      const { up, down } = DEFAULT_LEVER_MAPPING.flaps;
      if (position !== 'up' && m.pressed.has(up)) m.release(up);
      if (position !== 'down' && m.pressed.has(down)) m.release(down);
      if (position === 'up') m.press(up);
      if (position === 'down') m.press(down);
    };
  }
  return bus;
}
