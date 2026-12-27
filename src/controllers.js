// controllers.js - finds game controllers and keeps one Controller per physical device.
//
//   const devices = new Controllers({ controls, mapping });
//   button.onclick = async () => { const d = await devices.connect(); d.addEventListener('lever', ...); };
//   devices.reconnect();     // on page load: reopens devices the site may already use, no clicks
//   devices.useGamepad();    // fallback without WebHID: the Gamepad API
//
// The chooser lists any USB game controller (Generic Desktop joystick, gamepad or multi-axis controller), plus any
// extra filters a device file adds (for example a board maker's vendor id): hobby-built devices often use a board
// maker's generic USB ids, which may differ between batches, so the usage filters stay in every chooser.
// connect({ any: true }) lists every HID device the browser allows, for a device that describes itself some other way.
//
// Events: 'connect' { device }, 'disconnect' { device }, 'error' { message }.
import { Controller } from './controller.js';
import { gamepadFrame, frameKey } from './gamepad.js';

// HID Usage Tables, Generic Desktop page: 0x04 Joystick, 0x05 Game Pad, 0x08 Multi-axis Controller
export const GAME_CONTROLLER_FILTERS = [{ usagePage: 0x01, usage: 0x04 }, { usagePage: 0x01, usage: 0x05 }, { usagePage: 0x01, usage: 0x08 }];

export class Controllers extends EventTarget {
  /**
   * @param {object} o { controls, mapping, leverStep, library, name ('knob'), filters (extra WebHID filters, added
   *                   to the game controller ones), hid (default navigator.hid; tests pass a mock), gamepads
   *                   (default navigator; anything with getGamepads()), gamepadMatch (RegExp or function picking
   *                   which Gamepad API controllers to use; default every one) }
   */
  constructor(o = {}) {
    super();
    this.hid = o.hid !== undefined ? o.hid : (globalThis.navigator?.hid || null);
    this.gamepads = o.gamepads !== undefined ? o.gamepads : (globalThis.navigator?.getGamepads ? globalThis.navigator : null);
    this.name = o.name || 'device';
    this.filters = [...GAME_CONTROLLER_FILTERS, ...(o.filters || [])];
    this.gamepadMatch = o.gamepadMatch || null;
    this.options = { controls: o.controls, mapping: o.mapping, leverStep: o.leverStep, library: o.library };
    this.devices = [];
    this.opening = new Set();             // devices being opened right now (a plug-in event can race connect())
    if (this.hid) {
      // a device the site was allowed to use is plugged in again: open it without a click
      this.hid.addEventListener('connect', (e) => { this._open(e.device).catch((err) => this._error(err.message)); });
      this.hid.addEventListener('disconnect', (e) => { this.devices.find((d) => d.hidDevice === e.device)?.close(); });
    }
  }

  /** What this browser can do: { hid, gamepad, secure } (WebHID needs Chrome or Edge, over https or localhost). */
  static support() {
    return { hid: !!globalThis.navigator?.hid, gamepad: !!globalThis.navigator?.getGamepads, secure: globalThis.isSecureContext !== false };
  }

  _emit(type, detail) { const e = new Event(type); e.detail = detail; this.dispatchEvent(e); }
  _error(message) { this._emit('error', { message }); }
  _freeNumber() { let n = 1; while (this.devices.some((d) => d.number === n)) n++; return n; }
  _add(d) {
    d.addEventListener('disconnect', () => { this.devices = this.devices.filter((x) => x !== d); this._emit('disconnect', { device: d }); });
    this.devices.push(d);
    this._emit('connect', { device: d });
    return d;
  }

  /** Shows the browser's chooser (call it from a click). Resolves with the new Controller. */
  async connect({ any = false } = {}) {
    if (!this.hid) throw new Error('This browser has no WebHID. Use Chrome or Edge on a computer, or useGamepad().');
    const picked = await this.hid.requestDevice({ filters: any ? [] : this.filters });
    if (!picked.length) throw new DOMException(`No ${this.name} was picked.`, 'NotFoundError');
    const fresh = picked.filter((d) => !this.devices.some((x) => x.hidDevice === d));
    if (!fresh.length) throw new Error(`That ${this.name} is already connected.`);
    const opened = [];
    for (const d of fresh) opened.push(await this._open(d));
    return opened[0];
  }

  /** Reopens every device the site is already allowed to use (no chooser, no click needed). */
  async reconnect() {
    if (!this.hid) return [];
    const out = [];
    for (const d of await this.hid.getDevices()) out.push(await this._open(d).catch((e) => { this._error(e.message); return null; }));
    return out.filter(Boolean);
  }

  async _open(hidDevice) {
    const known = this.devices.find((d) => d.hidDevice === hidDevice);
    if (known || this.opening.has(hidDevice)) return known;
    this.opening.add(hidDevice);
    try {
      const number = this._freeNumber();
      const d = new Controller({ ...this.options, hidDevice, number, id: `${this.name} ${number}` });
      await d.open();
      return this._add(d);
    } finally { this.opening.delete(hidDevice); }
  }

  _matches(gp) {
    if (!gp) return false;
    if (!this.gamepadMatch) return true;
    return typeof this.gamepadMatch === 'function' ? this.gamepadMatch(gp) : this.gamepadMatch.test(gp.id);
  }

  /**
   * Fallback: watch the Gamepad API (no chooser, no HID description). A controller shows up as a 'connect' event
   * after the user first moves a control or presses a button. Call stopGamepad() to end it.
   */
  useGamepad({ intervalMs = 16 } = {}) {
    if (!this.gamepads) throw new Error('This browser has no Gamepad API.');
    if (this._padTimer) {
      for (const [index, entry] of this._pads) if (entry.device.closed) this._pads.delete(index);
      return;
    }
    this._pads = new Map();               // gamepad index -> { device, key }
    const poll = () => {
      const list = [...(this.gamepads.getGamepads() || [])];
      for (const [index, entry] of this._pads) {
        if (!this._matches(list[index])) { this._pads.delete(index); entry.device.close(); }
      }
      list.forEach((gp, index) => {
        if (!this._matches(gp)) return;
        let entry = this._pads.get(index);
        if (!entry) {
          const number = this._freeNumber();
          const d = new Controller({ ...this.options, number, id: `${this.name} ${number} (game controller)` });
          d.gamepadIndex = index; d.gamepadId = gp.id;
          d.log(`game controller: "${gp.id}", ${gp.axes.length} axes, ${gp.buttons.length} buttons, mapping "${gp.mapping}"`);
          entry = { device: d, key: '', hatAxes: new Set() };
          this._pads.set(index, entry);
          this._add(d);
        }
        if (entry.device.closed) return;
        const key = frameKey(gp);
        if (key !== entry.key) { entry.key = key; entry.device.handleFrame(gamepadFrame(gp, entry.hatAxes)); }
      });
    };
    this._padTimer = setInterval(poll, intervalMs);
    poll();
  }

  stopGamepad() {
    clearInterval(this._padTimer); this._padTimer = null;
    for (const { device } of this._pads?.values() || []) device.close();
    this._pads = new Map();
  }

  /** Disconnect one device and drop the browser's permission for it. */
  async forget(device) { await device.forget(); }

  /** Disconnect every device and drop every device permission of this site (clean slate for testing). */
  async forgetAll() {
    for (const d of [...this.devices]) await d.forget();
    if (this.hid) for (const d of await this.hid.getDevices()) await d.forget?.();
  }
}
