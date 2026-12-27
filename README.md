# AvioWeave Power Levers

AvioWeave Power Levers. Part of the AvioWeave family of browser-based flight simulator peripherals. AvioWeave is a
collection of open-source libraries that connects physical flight simulator hardware to web browsers, enabling
cross-platform cockpit integration without manufacturer-specific desktop software.

This library reads a USB engine-control box straight from a web page: the push-pull **throttle**, **propeller** and
**mixture** knobs of a small propeller airplane, an elevator **trim wheel** and a **flaps** switch. It turns the
device's raw reports into plain events (`lever` with a value from 0 to 1, `updown` for the flaps switch) through a
mapping table you can edit or *teach*, and it shows you every raw report so you can see exactly what the hardware
says. Plain JavaScript modules (WebHID, with a Gamepad API fallback), no dependencies, no build step. **Input
only:** the library never sends anything to the device.

Written for the **Flight Sim Stuff "Throttle, Prop & Mixture with Flaps and Trim"** controller (reviewed by FSElite
as the "Throttle, Prop, Mixture, T/F Controller"; T/F = trim and flaps). Not made, endorsed or supported by Flight
Sim Stuff; the name is used only to say which hardware this was written for.

> Status: 0.1.0, early. Built from public information and tested against pretend (mock) controllers only. **Not yet
> tested on real hardware** (see Tested hardware). The device is hand built in small batches, so its exact USB
> layout may differ from one batch to the next: the library reads whatever layout the device describes, and the
> mapping table can be taught.

## What the controller is

In a small propeller airplane like a Cessna 172 or 182, the engine is run with a row of **push-pull knobs** on the
lower instrument panel. You push a knob in toward the panel for more, pull it out toward you for less. They are
color coded so a pilot can find them without looking:

- **Throttle** (black): engine power. In = full power for takeoff, out = idle.
- **Propeller** (blue): how fast the propeller may turn. In = high rpm for takeoff and climb; pulled out a little =
  lower rpm, quieter and more efficient in cruise. Only airplanes with a "constant speed" propeller have it.
- **Mixture** (red): how much fuel goes in with the air. In = rich (full fuel). Leaned out a bit as you climb into
  thinner air; all the way out = "idle cut-off", which starves the engine and stops it. That is how you switch off
  a piston engine.

The **trim wheel** takes the pressure off the controls: roll it until the airplane holds its nose where you want
it without you pushing or pulling. The **flaps** are panels on the back of the wing that slide out to let the
airplane fly slower for landing; this switch moves them one notch per press and springs back to the middle.

To the computer the box is a plain USB game controller: three or four analog axes and two buttons. It knows
nothing about engines; your page decides what the numbers mean. The demo just draws the knobs where they are.

### What it looks like

From the maker's product photo and description (see Sources), seen from the pilot's seat. The demo's picture
follows this layout (not to scale):

- A long, low black box (about 12 x 6.5 x 2 inches) with a desktop mount.
- At its **left end** a taller housing (about 5 inches) with the **trim wheel** standing upright in its left side,
  like a slice of a wheel, and a trim indicator.
- Along the **front face**, left to right: the black **throttle** knob (with a twist-to-lock friction nut on its
  shaft), the blue **propeller** knob, the red **mixture** knob, each on a steel shaft, and at the right end a white
  **flaps** paddle switch.

### A tour of the controls, for people who have never flown

| Control | What you do | What the library reports (default mapping, a guess) |
| --- | --- | --- |
| **Throttle** (black) | Push in / pull out; twist the nut on the shaft to lock it | `lever` `{ control: 'throttle', value }`, 0 to 1 |
| **Propeller** (blue) | Twist for fine steps; press the center button and push or pull for big moves | `lever` `{ control: 'prop', value }` |
| **Mixture** (red) | Same vernier action as the propeller | `lever` `{ control: 'mixture', value }` |
| **Trim wheel** | Roll it; about 7.5 full turns from end to end | `lever` `{ control: 'trim', value }` |
| **Flaps** switch | Push up = flaps up one notch, push down = down one notch; springs back to center | `updown` `{ control: 'flaps', position: 'up' \| 'down' \| 'center' }` |

The **vernier** button and the friction lock are mechanical as far as the sources say: the maker's setup guide
only binds axes and the two flaps directions, so we expect the computer never sees those buttons (not yet
confirmed). Which way is "1" for each lever depends on how the device was built; tick **Flip** if a knob reads 100%
when pulled out.

There are **no lights or other outputs** (confirmed by the owner of the test unit; the maker describes none), so
there is nothing to send to it. A "carb heat" version replaces the blue propeller knob with a carburetor heat knob;
the same library reads it, just rename or ignore that control.

## About the name

Avio represents aviation, while Weave represents both the World Wide Web and the interconnection of individual
cockpit components into a unified experience.

## Tested hardware

Written for the Flight Sim Stuff "Throttle, Prop & Mixture with Flaps and Trim" (Amazon lists the model as
**TPMTFC**; the label on the test unit has not been checked yet). Hand built and 3D printed in small batches, so a
unit from another batch may use different USB ids or a different axis order: that is why nothing here depends on
fixed ids or byte positions. USB vendor and product ids: not published (Windows shows the device as "FlightSimStuff
Controller").

| System | Status |
| --- | --- |
| macOS + Chrome | **Not yet tested on real hardware.** |
| Windows + Chrome/Edge | Not yet tested on real hardware. |
| Linux + Chrome | Not yet tested on real hardware. |

### Hands-on test (for the first time on real hardware)

Quit any simulator first (it may hold the device).

1. Serve the repo (`python3 -m http.server 8000`) and open `http://localhost:8000/` in Chrome.
2. Click **Connect controller**. Is it in the chooser's list, and under what name? Pick it; a card appears. (If it
   is not listed, try **Show every HID device**.)
3. Click **Ask the device**, then **Copy report**, and paste the text back. This is the device's own description:
   the most useful thing to send.
4. Move each control on its own, all the way and back: throttle, propeller, mixture, then roll the trim wheel from
   one end to the other, then flaps up once and down once. After each, look at the "Axes / Buttons held" line under
   the picture and write down which axis or button changed.
5. Does each knob move the right knob in the picture? If not, click **Teach** on that row and follow the yellow
   prompt. If a knob reads 100% when pulled **out**, tick **Flip**. Write down what you changed.
6. Press the center button of the blue and red knobs, and twist the throttle's lock nut. Does any button or axis
   change? (We expect not.)
7. Click **Copy report** again and paste it: it now holds the raw reports from steps 4 to 6 and your mapping.
8. Reload the page: the controller should come back without a click. Then click **Use as game controller instead**
   (after **Forget all** and a reload) and move a knob: does a "(game controller)" card appear, and do the knobs
   work there too? Write down the name line from the log.

## Try the demo

Serve `index.html` through any web server (static files, relative paths):

```sh
python3 -m http.server 8000     # then open http://localhost:8000/
```

Click **Try without hardware** for a pretend controller with on-screen sliders (Throttle, Prop, Mixture, Trim) and
Flaps up/down buttons, or add `?mock=1` to the address for a pretend controller behind the **Connect** button (the
same code path as a real one). The pretend controller's HID description is **made up** (four 10-bit axes X, Y, Z, Rx
and eight buttons in report 1); it is replaced once the real one has been read.

Each connected controller gets a card with:

- **The picture**: the three knobs slide in and out, the trim wheel rolls with its pointer, the flaps paddle moves.
- **Mapping**: which axis or button is each control, with **Teach**, lists to pick from, **Flip**, and **Back to
  the default guess**.
- **Lab**: **Ask the device** prints the vendor and product ids and the full HID description, item by item (bit
  range, data or padding, usages, logical range; the same format as the AvioWeave switch panel's lab); **Raw
  reports** shows every input report live; **Copy report** puts the description, the mapping, the last 60 raw
  reports and the library log on the clipboard.

There is no "read back" button on purpose. Asking a device for a feature report once stalled an AvioWeave panel
on macOS Chrome until it was unplugged; this device has nothing to read back anyway, so the page never asks.

## Install

The package name is **`@lewismoten/avioweave-power-levers`**. It is plain ES modules with no build step, so you can
also copy the `src/` folder into your project, or install straight from GitHub (it is not on the npm registry):

```sh
npm install github:lewismoten/avioweave-power-levers
```

```js
import { PowerLevers } from '@lewismoten/avioweave-power-levers';
```

## Connect and read the levers

```js
import { PowerLevers } from './src/index.js';

const levers = new PowerLevers();
connectButton.onclick = async () => {                    // browsers only show a chooser after a click
  const box = await levers.connect();                    // pick the controller in Chrome's window
  box.addEventListener('lever', (e) => console.log(e.detail.control, e.detail.value));      // 'mixture', 0.82
  box.addEventListener('updown', (e) => console.log(e.detail.control, e.detail.position));  // 'flaps', 'down'
  box.addEventListener('raw', (e) => console.log(e.detail.reportId, e.detail.hex));         // every report
};
levers.reconnect();                                      // next visit: reopens allowed devices, no clicks at all
```

## API in short

- `new PowerLevers(options)`: finds controllers. Options: `mapping` (start table), `filters` (extra WebHID
  filters), `leverStep` (smallest change that sends a `lever` event, default 0.002), `hid`, `gamepads`,
  `gamepadMatch` (RegExp or function choosing Gamepad API controllers; default every one, e.g. `/flightsimstuff/i`).
  - `connect()` shows the chooser (any USB game controller); `connect({ any: true })` lists every HID device
  - `reconnect()`, `useGamepad()` / `stopGamepad()`, `forget(device)`, `forgetAll()`
  - `devices` lists the open controllers; events `connect`, `disconnect`, `error`; `PowerLevers.support()`
- A controller (`Controller`):
  - `id` (`levers 1` …), `number`, `source` (`'hid'` or `'gamepad'`), `hidDevice`, `layout`, `frame` (`{ buttons, axes }`)
  - events `lever` `{control, value}`, `updown` `{control, position}`, `control` (both), `input` (every decoded
    report, after the control events), `raw` `{time, reportId, bytes, hex}`, `teach` `{control, step, prompt}`,
    `log`, `disconnect`
  - `values` (`{ throttle, prop, mixture, trim, flaps }`), `rawLog` (last 200 reports)
  - `mapping`, `setMapping(name, entry)`, `setMappings(table)`, `resetMapping()`, `teach(name)`, `cancelTeach()`
  - `diagnostics()` (the Copy report text), `close()`, `forget()`, `userData`
- `createMockLevers(n)`: pretend controllers for tests (`setLever(name, value)`, `flaps(position)`, `axis`,
  `press`, `release`, `raw`, `asGamepad`, `unplug`, `plugIn`, `counts`).
- Pure helpers: `inputLayout`, `decodeInputReport`, `encodeInputReport`, `describeDevice`, `layoutSummary`
  (hid-layout.js); `controlEvents`, `findMovedAxis` (mapping.js); `gamepadFrame` (gamepad.js).

### The mapping table

Nobody has published this device's layout, so the default is a guess: the axes in the order a joystick program
usually lists them, left to right on the box.

| Control | Default guess |
| --- | --- |
| `throttle` | axis X |
| `prop` | axis Y |
| `mixture` | axis Z |
| `trim` | axis Rx (the maker's separate trim wheel product reports "Wheel", an older one "Slider") |
| `flaps` | button 1 = up, button 2 = down |

```js
box.setMapping('trim', { type: 'axis', axis: 'Wheel', invert: true });
box.setMapping('flaps', { type: 'buttons', up: 2, down: 1 });
await box.teach('mixture');     // or: move it end to end when prompted
```

## Browser support

| Browser | Power levers |
| --- | --- |
| Chrome, Edge (desktop) | yes (WebHID: full description and raw reports) |
| Firefox, Safari | Gamepad API path (numbered axes and buttons only); the pretend controller always works |

WebHID needs a **secure context**: `https://…` or `http://localhost`, and a click the first time. On Linux your
user needs permission to open the device (a udev rule for its vendor and product id, then replug). The maker's
calibration step is a Windows setting used by simulators; this library reads the raw values and does not use it.

## How it works

Every USB HID device carries a *report descriptor*: a small table that says, for example, "my reports are 9 bytes
long; the first 64 bits are four axes X, Y, Z, Rx from 0 to 1023; then 8 buttons". Chrome hands that table to the
page as `HIDDevice.collections`. The library walks it (Generic Desktop usages X, Y, Z, Rx, Ry, Rz, Slider, Dial,
Wheel become named axes scaled to 0-1; Button page usages become button numbers starting at 1), decodes every input
report from it, and then runs the mapping table over the result. That is the standard USB HID format, nothing
specific to this product, so the same code reads any layout a batch of devices happens to use.

### Research findings (with how sure we are)

| Fact | Confidence | Source |
| --- | --- | --- |
| A plain USB game controller: "no drivers are needed", calibrated in Windows "Set up USB Game Controllers", where it is listed as "FlightSimStuff Controller"; works on Mac (X-Plane) | High | maker's setup guide and product pages |
| Throttle, prop, mixture and trim are analog axes; flaps up and down are two buttons ("Decrease Flaps" / "Increase Flaps" bound by pressing the switch) | High | setup guide |
| The descriptor may declare more axes than are used (X-Plane shows "1 or more Axis that are not used") | Medium | setup guide |
| USB vendor / product ids | **Unknown** (not published) | - |
| Built on an Arduino-style board | Unconfirmed (owner's guess; fits "hand made" and the generic game controller behavior) | - |
| USB cable (10 ft included); no Bluetooth or wireless | High | product pages |
| No lights or outputs | High | owner of the test unit; the maker describes none |
| Prop and mixture "true vernier": twist for fine, press center button and push/pull for large; throttle twist friction lock | High (mechanical; that the buttons are not electrical is our inference) | product pages |
| Flaps switch is momentary and returns to center | High | product pages |
| Trim wheel about 7.5 turns end to end, with a trim indicator | Medium (product page 7.5; the Amazon listing says 10; an older version had about 4 or a 10-turn upgrade) | product pages, Amazon listing |
| Hand made, 3D printed (mostly ABS, some nylon and PLA) in Ionia, Michigan | High | product pages, homepage, FSElite review |
| The maker's separate trim wheel reports its wheel as "Wheel" (older version "Slider") | High for that product; unknown for the integrated wheel | setup guide |

### Sources

Read on 2026-12-27. No code was copied from any of them.

- Flight Sim Stuff, [Throttle, Prop & Mixture with Flaps and Trim](https://flightsimstuff.com/products/flight-simulator-controller-vernier-throttle-prop-mixture-flaps-trim)
  product page: controls, vernier and friction lock, flaps switch, trim wheel turns and indicator, size, USB cable,
  no drivers, materials; its product photo for the layout in "What it looks like" (looked at, not copied).
- Flight Sim Stuff, [Controller Setup for MSFS 2020 / 2024 and X-Plane](https://flightsimstuff.com/pages/microsoft-flight-simulator-2020-controller-setup):
  Windows game controller calibration, the "FlightSimStuff Controller" name, axes and flaps buttons, unused axes,
  "Wheel" / "Slider" on the separate trim wheel.
- Flight Sim Stuff, [homepage](https://flightsimstuff.com/) and the older
  [permanent mount TPM, flaps and trim](https://flightsimstuff.com/collections/frontpage/products/throttle-propeller-mixture-tpm-flaps-and-trim-controller-for-flight-simulators)
  listing: product range, carb heat variant, earlier trim wheel versions, "plug and play in Windows and Mac".
- Amazon, [Flight Sim Stuff Vernier Controls Throttle, Prop, Mixture, Flaps and Trim](https://www.amazon.com/dp/B0948BHW2T)
  listing: model TPMTFC, trim wheel turns.
- FSElite, [Review: Flight Sim Stuff Throttle, Prop, Mixture, T/F Controller](https://fselite.net/content/review-flight-sim-stuff-throttle-prop-mixture-t-f-controller):
  handmade, 3D printed, plug and play USB.
- USB-IF, *Device Class Definition for HID 1.11* and *HID Usage Tables*: report descriptors, usage pages.
- Chrome for Developers, [Connecting to uncommon HID devices](https://developer.chrome.com/docs/capabilities/hid)
  (WebHID).
- Chromium, `device/gamepad` (BSD-3-Clause): the Gamepad API's axis order.

**White room.** Only public documentation and product pages were read. No GPL code was opened (the joystick
libraries hobby boards often run are LGPL or GPL; none was read). We did not and will not reverse engineer the
maker's firmware, and the only way this library learns the layout is the descriptor the device itself hands to
the browser.

## Tests

```sh
npm test                                   # = node --test test/: library against pretend controllers
node test/browser-demo.mjs URL [shotsdir]  # demo page test with Playwright (pretend controller, lab, Teach,
                                           # ?mock=1, Gamepad fallback); needs Playwright installed
```

## License

MIT, see [LICENSE](LICENSE).
