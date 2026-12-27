// AvioWeave Power Levers: read a USB throttle / propeller / mixture controller with trim wheel and flaps switch
// from a web page. Plain ES modules, no build step. Input only: the library never sends anything to the device.
export const VERSION = '0.1.0';

export { PowerLevers, LEVER_CONTROLS, DEFAULT_LEVER_MAPPING, MOCK_LEVER_COLLECTIONS, createMockLevers } from './levers.js';
export { Controllers, GAME_CONTROLLER_FILTERS } from './controllers.js';
export { Controller, describeEntry } from './controller.js';
export { inputLayout, layoutSummary, decodeInputReport, encodeInputReport, describeDevice, readBits, toHex, AXIS_NAMES } from './hid-layout.js';
export { controlEvents, checkEntry, axisSteps, findMovedAxis, newlyPressed } from './mapping.js';
export { gamepadFrame, frameKey, GAMEPAD_AXES } from './gamepad.js';
export { createMockDevices } from './mock.js';
