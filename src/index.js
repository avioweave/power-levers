// AvioWeave Power Levers: read a USB throttle / propeller / mixture controller with trim wheel and flaps switch
// from a web page. Plain ES modules, no build step. Input only: the library never sends anything to the device.
export const VERSION = '0.2.0';

export { PowerLevers, LEVER_CONTROLS, DEFAULT_LEVER_MAPPING, FLAPS_AS_BUTTONS, MOCK_LEVER_COLLECTIONS, BU0836_FILTERS, BODNAR_VENDOR_ID, createMockLevers } from './levers.js';
export { Controllers, GAME_CONTROLLER_FILTERS } from './controllers.js';
export { Controller, describeEntry } from './controller.js';
export { inputLayout, layoutSummary, decodeInputReport, encodeInputReport, describeDevice, axisOrderOf, hatDirection, hatValue, readBits, toHex, AXIS_NAMES, HAT_DIRECTIONS } from './hid-layout.js';
export { controlEvents, checkEntry, axisSteps, axisName, hatIs, findMovedAxis, newlyPressed } from './mapping.js';
export { gamepadFrame, frameKey, hatAxisDirection, hatAxisValue, dpadDirection, GAMEPAD_AXES, GAMEPAD_HAT_AXIS, DPAD_BUTTONS } from './gamepad.js';
export { createMockDevices } from './mock.js';
