# AvioWeave Power Levers

AvioWeave Power Levers. Part of the AvioWeave family of browser-based flight simulator peripherals. AvioWeave is a
collection of open-source libraries that connects physical flight simulator hardware to web browsers, enabling
cross-platform cockpit integration without manufacturer-specific desktop software.

This library reads a USB engine-control box straight from a web page: the push-pull **throttle**, **propeller** and
**mixture** knobs of a small propeller airplane, an elevator **trim wheel** and a **flaps** switch. It turns the
device's raw reports into plain events (`lever` with a value from 0 to 1, `updown` for the flaps switch, read from
two buttons or a hat switch) through a mapping table you can edit or *teach*, and it shows you every raw report so
you can see exactly what the hardware says. Plain JavaScript modules (WebHID, with a Gamepad API fallback), no
dependencies, no build step. **Input only:** the library never sends anything to the device.

Written for the **Flight Sim Stuff "Throttle, Prop & Mixture with Flaps and Trim"** controller (reviewed by FSElite
as the "Throttle, Prop, Mixture, T/F Controller"; T/F = trim and flaps). Not made, endorsed or supported by Flight
Sim Stuff; the name is used only to say which hardware this was written for.

> Status: 0.2.0, early. Built from public information plus what the owner of a test unit reported from his device,
> and tested against pretend (mock) controllers only. **Not yet tested on real hardware in this demo** (see Tested
> hardware). The device is hand built in small batches, so its exact USB layout may differ from one batch to the
> next: the library reads whatever layout the device describes, and the mapping table can be taught.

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

To the computer the box is a plain USB game controller: four analog axes and, probably, a hat switch for the flaps
(see "Reported by the owner"). It knows nothing about engines; your page decides what the numbers mean. The demo
just draws the knobs where they are.

### Reported by the owner from his device (not yet confirmed in this demo)

The owner of the test unit looked at his controller with his own tools and reported the following. None of it has
been seen in this demo yet; the hands-on test below is meant to confirm or correct each row.

| Finding | Status |
| --- | --- |
| The board inside is probably a **Leo Bodnar BU0836-family** USB joystick interface (a small commercial joystick encoder board: up to 8 analog axes, 32 buttons and one 8-way hat switch) | Reported, not confirmed |
| **Axis 0 = mixture** | Reported, not confirmed |
| **Axis 1 = propeller** | Reported, not confirmed |
| **Axis 2 = throttle, reversed** (reads backwards, so the default mapping flips it) | Reported, not confirmed |
| **Axis 3 = elevator trim, reversed** (flipped in the default mapping) | Reported, not confirmed |
| **Flaps up / down = Hat Switch 0** (Generic Desktop usage 0x39): hat up = flaps up, hat down = flaps down | **Uncertain** (the owner: "looks like it may be for Hat Switch 0") |

The default mapping follows this report. If the flaps turn out to be two buttons after all, pick **buttons** in the
flaps row of the mapping table (or click **Teach**); `FLAPS_AS_BUTTONS` holds that table entry for code.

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

| Control | What you do | What the library reports (default mapping, as reported by the owner) |
| --- | --- | --- |
| **Throttle** (black) | Push in / pull out; twist the nut on the shaft to lock it | `lever` `{ control: 'throttle', value }`, 0 to 1 (axis 2, flipped) |
| **Propeller** (blue) | Twist for fine steps; press the center button and push or pull for big moves | `lever` `{ control: 'prop', value }` (axis 1) |
| **Mixture** (red) | Same vernier action as the propeller | `lever` `{ control: 'mixture', value }` (axis 0) |
| **Trim wheel** | Roll it; about 7.5 full turns from end to end | `lever` `{ control: 'trim', value }` (axis 3, flipped) |
| **Flaps** switch | Push up = flaps up one notch, push down = down one notch; springs back to center | `updown` `{ control: 'flaps', position: 'up' \| 'down' \| 'center' }` (hat up / hat down; uncertain) |

The **vernier** button and the friction lock are mechanical as far as the sources say: the maker's setup guide
only binds axes and the two flaps directions, so we expect the computer never sees those buttons (not yet
confirmed). Which way is "1" for each lever depends on how the device was built (the owner reports the throttle and
trim axes reversed; the default mapping flips them); tick or untick **Flip** if a knob reads 100% when pulled out.

There are **no lights or other outputs** (confirmed by the owner of the test unit; the maker describes none), so
there is nothing to send to it. A "carb heat" version replaces the blue propeller knob with a carburetor heat knob;
the same library reads it, just rename or ignore that control.

## About the name

Avio represents aviation, while Weave represents both the World Wide Web and the interconnection of individual
cockpit components into a unified experience.

## Tested hardware

Written for the Flight Sim Stuff "Throttle, Prop & Mixture with Flaps and Trim" (Amazon lists the model as
**TPMTFC**; the label on the test unit has not been checked yet). Hand built and 3D printed in small batches, so a
unit from another batch may use different USB ids or a different axis order: that is why decoding never depends on
fixed ids or byte positions. Flight Sim Stuff publishes no USB ids (Windows shows the device as "FlightSimStuff
Controller"). The owner reports the board is probably a Leo Bodnar BU0836; those boards use the ids below, so the
chooser also lists them (in addition to any USB joystick or gamepad). **Which ids the test unit really uses is not
confirmed**: the lab's **Ask the device** first line shows them.

| USB id | What it is | Confidence | Source |
| --- | --- | --- | --- |
| Vendor **0x1DD2** | Leo Bodnar Electronics Ltd (all current boards) | High | linux-usb.org `usb.ids` |
| **0x16C0:0x05B5** | "BU0836" (the original board, on the shared V-USB/VOTI vendor id 0x16C0) | High that the entry exists; which boards still use it is unknown | linux-usb.org `usb.ids` |
| 0x1DD2:**0x1001** | "Leo Bodnar, BU0836X Interface" | Medium (one public log, opened and read) | VirtualHere forum log |
| 0x1DD2:0x22A0, 0x22A1, 0x2201-0x2203 | "BU0836X Interface" (others) | Low (seen only in search-engine excerpts of public forum logs, pages not opened) | X-Plane.org, Blue Robotics and Falcon BMS forum logs |
| BU0836A product id | - | **Unknown** (no public source found) | - |

Product ids differ between boards and firmware (Leo Bodnar also offers "renaming" firmware, BU0836A_1 to
BU0836A_10, that changes the name a board shows), which is why the chooser filter takes **every product of vendor
0x1DD2** and only the one known BU0836 product of the shared vendor 0x16C0.

| System | Status |
| --- | --- |
| macOS + Chrome | **Not yet tested on real hardware.** |
| Windows + Chrome/Edge | Not yet tested on real hardware. |
| Linux + Chrome | Not yet tested on real hardware. |

### Hands-on test (for the first time on real hardware)

Quit any simulator first (it may hold the device). Each step says what the owner's report predicts; write down
"yes" or what you saw instead.

1. Serve the repo (`python3 -m http.server 8000`) and open `http://localhost:8000/` in Chrome.
2. Click **Connect controller**. Is it in the chooser's list, and under what name ("BU0836...", "FlightSimStuff
   Controller", something else)? Pick it; a card appears. (If it is not listed, try **Show every HID device**.)
3. Click **Ask the device**. Is the first line `vendor 0x1dd2` (Leo Bodnar)? Is there a line with `usages
   0x00010039` (the hat switch), and what are its `logical`/`physical` ranges? Then click **Copy report** and paste
   the text back: the device's own description is the most useful thing to send.
4. Axes, one at a time, all the way and back, watching the "Axes:" line under the picture (it lists `0 X ..%  1 Y
   ..%` and so on) and the knob in the picture:
   - **Mixture**: does **axis 0** move? Pushed **in** = 100% in the picture?
   - **Propeller**: does **axis 1** move? Pushed in = 100%?
   - **Throttle**: does **axis 2** move? Pushed in = 100% (the default flips this axis because it reads backwards)?
   - **Trim wheel**: does **axis 3** move? Which way does the picture's pointer go when you roll nose down (the
     default flips this axis too)?
   If a knob moves the wrong picture knob, click **Teach** on that row and follow the yellow prompt. If it moves the
   right one but backwards, tick or untick **Flip**. Write down what you changed.
5. Flaps (uncertain): push the switch **up** once and let go, then **down** once. Watch "Hat:" on the line under the
   picture and the flaps paddle. Prediction: Hat goes `up` then back to `center`, then `down` and back to `center`,
   and the paddle follows. If "Hat" stays `center` (or says `none`) and instead "Buttons held" changes, pick
   **buttons** in the flaps row and click **Teach**, or tell us which buttons changed. If the hat moves but up and
   down are swapped, click **Teach** on the flaps row.
6. Press the center button of the blue and red knobs, and twist the throttle's lock nut. Does any button, hat or
   axis change? (We expect not.)
7. Click **Copy report** again and paste it: it now holds the raw reports from steps 4 to 6, the axis order, the
   hat state and your mapping.
8. Reload the page: the controller should come back without a click. Then click **Forget all**, reload, click
   **Use as game controller instead** and move a knob: does a "(game controller)" card appear, do the four axes work
   with the same numbers, and does the flaps switch work there too? Write down the name line from the log and paste
   **Copy report** from that card as well (it shows whether the browser gave the hat as an axis or as buttons).

## Try the demo

Serve `index.html` through any web server (static files, relative paths):

```sh
python3 -m http.server 8000     # then open http://localhost:8000/
```

Click **Try without hardware** for a pretend controller with on-screen sliders (Throttle, Prop, Mixture, Trim) and
Flaps up/down buttons, or add `?mock=1` to the address for a pretend controller behind the **Connect** button (the
same code path as a real one). The pretend controller's HID description is **made up**, shaped like a BU0836-family
board with four pots and the hat wired (vendor 0x1DD2 product 0x1001, report 1: four 12-bit axes X, Y, Z, Rx, one
4-bit hat switch 0-7 with a null state, 32 buttons); the Flaps buttons push its hat. It is replaced once the real
description has been read.

Each connected controller gets a card with:

- **The picture**: the three knobs slide in and out, the trim wheel rolls with its pointer, the flaps paddle moves.
- **Mapping**: which axis, button or hat direction is each control, with **Teach**, lists to pick from (axes by
  number, e.g. "axis 2 (Z)"; the flaps row can read **buttons** or a **hat switch**), **Flip**, and **Back to the
  default**.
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
  filters, added to the game controller and `BU0836_FILTERS` ones), `leverStep` (smallest change that sends a
  `lever` event, default 0.002), `hid`, `gamepads`, `gamepadMatch` (RegExp or function choosing Gamepad API
  controllers; default every one, e.g. `/flightsimstuff|bu0836/i`).
  - `connect()` shows the chooser (any USB game controller or BU0836 board); `connect({ any: true })` lists every
    HID device
  - `reconnect()`, `useGamepad()` / `stopGamepad()`, `forget(device)`, `forgetAll()`
  - `devices` lists the open controllers; events `connect`, `disconnect`, `error`; `PowerLevers.support()`
- A controller (`Controller`):
  - `id` (`levers 1` …), `number`, `source` (`'hid'` or `'gamepad'`), `hidDevice`, `layout`, `axisOrder`, `frame`
    (`{ buttons, axes, hats, axisOrder }`)
  - events `lever` `{control, value}`, `updown` `{control, position}`, `control` (both), `input` (every decoded
    report, after the control events), `raw` `{time, reportId, bytes, hex}`, `teach` `{control, step, prompt}`,
    `log`, `disconnect`
  - `values` (`{ throttle, prop, mixture, trim, flaps }`), `rawLog` (last 200 reports)
  - `mapping`, `setMapping(name, entry)`, `setMappings(table)`, `resetMapping()`, `teach(name)`, `cancelTeach()`
  - `diagnostics()` (the Copy report text), `close()`, `forget()`, `userData`
- `createMockLevers(n, { gamepadHat })`: pretend controllers for tests (`setLever(name, value)` sets a control
  value through the default mapping, `leverValue(name)`, `flaps(position)` pushes the hat, `axis`, `axisAt`, `hat`,
  `press`, `release`, `raw`, `asGamepad` (hat as `axes[9]`, or `gamepadHat: 'dpad'` for buttons 12-15), `unplug`,
  `plugIn`, `counts`).
- Constants: `DEFAULT_LEVER_MAPPING`, `FLAPS_AS_BUTTONS`, `BU0836_FILTERS`, `BODNAR_VENDOR_ID`, `HAT_DIRECTIONS`.
- Pure helpers: `inputLayout`, `decodeInputReport`, `encodeInputReport`, `hatDirection`, `hatValue`, `axisOrderOf`,
  `describeDevice`, `layoutSummary` (hid-layout.js); `controlEvents`, `hatIs`, `findMovedAxis` (mapping.js);
  `gamepadFrame`, `hatAxisDirection`, `dpadDirection` (gamepad.js).

### The mapping table

The default is what the owner reported from his device (see "Reported by the owner"; not yet confirmed here):

| Control | Default |
| --- | --- |
| `mixture` | axis 0 |
| `prop` | axis 1 |
| `throttle` | axis 2, flipped |
| `trim` | axis 3, flipped |
| `flaps` | Hat up = flaps up, Hat down = flaps down (uncertain; `FLAPS_AS_BUTTONS` = button 1 up, button 2 down) |

**Axis numbers.** "Axis N" is the Nth axis the device reports, counting from 0:

- WebHID: the order of the axis usages (X, Y, Z, Rx, Ry, Rz, Slider, Dial, Wheel) in the device's own description,
  lowest report id first. The lab's Copy report prints it as `Axis order: 0 X, 1 Y, 2 Z, 3 Rx`.
- Gamepad API: the index in `gamepad.axes[]`. Chromium on macOS and Windows places axes by usage (X = 0, Y = 1,
  Z = 2, Rx = 3 ...), and Linux numbers the axes that exist in order.

The two agree when the device's axes are X, Y, Z, Rx ... with none skipped, which is what a BU0836 with its first
four analog inputs wired should report (its unconnected inputs are hidden). If a unit skips a usage, the numbers can
differ between the two paths: click **Teach** on the row (it stores whatever number the current path uses). An
axis can also be named instead of numbered (`axis: 'Z'`).

**Hat switch.** A hat entry is `{ type: 'hat', hat: 'Hat', up: 'up', down: 'down' }`; directions are `up`,
`up-right`, `right`, `down-right`, `down`, `down-left`, `left`, `up-left`, and a diagonal counts for both of its
halves (`up-left` still means up). When the switch springs back to the middle the hat reads `center` and the flaps
`updown` event says `center` (no change to the flaps). **Teach** on the flaps row takes whichever you push first, a
hat direction or a button, and then asks for the other direction on the same kind.

```js
box.setMapping('trim', { type: 'axis', axis: 3, invert: false });     // un-flip the trim wheel
box.setMapping('flaps', { type: 'buttons', up: 2, down: 1 });         // flaps on two buttons instead of the hat
box.setMapping('flaps', { type: 'hat', hat: 'Hat', up: 'left', down: 'right' });
await box.teach('mixture');     // or: move it end to end when prompted
```

## Browser support

| Browser | Power levers |
| --- | --- |
| Chrome, Edge (desktop) | yes (WebHID: full description and raw reports) |
| Firefox, Safari | Gamepad API path (numbered axes, buttons and the hat as below); the pretend controller always works |

**Hats on the Gamepad API path.** The browser has no "hat" in the Gamepad API, so a hat switch arrives in one of two
ways and the library reads both into the same `Hat` direction:

- as **one more axis**: Chromium on macOS and Windows usually puts it at `axes[9]` (the Hat switch usage 0x39 minus
  0x30) with the eight directions as -1, -0.71, -0.43, -0.14, 0.14, 0.43, 0.71, 1 (up, up-right, right ... up-left)
  and about **1.29 (9/7) when centered**. Any axis that reads outside -1..1 is treated as a hat from then on, and
  hat axes are left out of the lever axes (so Teach on a lever ignores the flaps switch);
- as **d-pad buttons 12-15** (0-based: up, down, left, right) when the browser gives the controller the "standard"
  mapping.

Linux splits a hat into two plain axes (left/right and up/down, -1/0/1); those stay ordinary axes on this path, so
use WebHID there (it reads the hat from the description).

WebHID needs a **secure context**: `https://…` or `http://localhost`, and a click the first time. On Linux your
user needs permission to open the device (a udev rule for its vendor and product id, then replug). The maker's
calibration step is a Windows setting used by simulators; this library reads the raw values and does not use it.

## How it works

Every USB HID device carries a *report descriptor*: a small table that says, for example, "my reports are 9 bytes
long; the first 64 bits are four axes X, Y, Z, Rx from 0 to 1023; then 8 buttons". Chrome hands that table to the
page as `HIDDevice.collections`. The library walks it (Generic Desktop usages X, Y, Z, Rx, Ry, Rz, Slider, Dial,
Wheel become named axes scaled to 0-1 and numbered in descriptor order; usage 0x39 Hat switch becomes a direction;
Button page usages become button numbers starting at 1), decodes every input report from it, and then runs the
mapping table over the result. A hat is decoded from its own field: a value outside its logical range is the "null"
state (centered; the usual 4-bit hat sends 0-7 and 8 or 15 when let go), and the angle comes from its physical range
when it has one (often 0-315 degrees, or 0-270 for a four-way hat), otherwise the logical steps are spread evenly
around the circle; hats counting 1-8 with 0 = centered work the same way. That is the standard USB HID format, nothing
specific to this product, so the same code reads any layout a batch of devices happens to use.

### Research findings (with how sure we are)

| Fact | Confidence | Source |
| --- | --- | --- |
| A plain USB game controller: "no drivers are needed", calibrated in Windows "Set up USB Game Controllers", where it is listed as "FlightSimStuff Controller"; works on Mac (X-Plane) | High | maker's setup guide and product pages |
| Throttle, prop, mixture and trim are analog axes; flaps "Decrease Flaps" / "Increase Flaps" are bound by pressing the switch (that fits two buttons or two hat directions; the guide does not say which) | High (axes); the button-vs-hat reading is ours | setup guide |
| The descriptor may declare more axes than are used (X-Plane shows "1 or more Axis that are not used") | Medium | setup guide |
| USB vendor / product ids | **Not published** by the maker; if the board is a BU0836, see the id table under Tested hardware | - |
| Built on a Leo Bodnar BU0836-family board | **Reported by the owner from his device, not confirmed here** (his earlier guess was an Arduino-style board) | owner |
| BU0836 boards: up to 8 analog axes (10-bit BU0836, 12-bit BU0836A/X), 32 buttons, one 8-way point-of-view hat; plain USB joystick, no drivers; unconnected analog inputs are hidden from the computer | High | Leo Bodnar product pages |
| Axis 0 mixture, 1 prop, 2 throttle (reversed), 3 trim (reversed); flaps on Hat Switch 0 | Reported by the owner, not confirmed here; flaps **uncertain** | owner |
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
- Linux USB ID Repository, [usb.ids](http://www.linux-usb.org/usb.ids) (version 2026.12.25): `1dd2 Leo Bodnar
  Electronics Ltd` (no products listed) and `16c0` / `05b5 BU0836`.
- Leo Bodnar Electronics, [BU0836](http://www.leobodnar.com/products/BU0836/),
  [BU0836A](http://www.leobodnar.com/products/BU0836A/) and [BU0836X](http://www.leobodnar.com/products/BU0836X/)
  product pages, and the [BU0836A shop page](http://www.leobodnar.com/shop/index.php?main_page=product_info&products_id=204):
  axes, resolution, 32 buttons, 8-way hat ("last 4 contacts make up 8-direction point-of-view hat"), hidden unused
  analog inputs, the device name it shows, renaming firmware.
- VirtualHere forum, [Problem to connect devices](https://virtualhere.com/node/3249): a log line
  `Found Full speed device [1dd2:1001] "Leo Bodnar, BU0836X Interface"`.
- Search-engine excerpts only (pages not opened): an X-Plane.org forum attachment (FlyWithLua HID list,
  `vendor_id 0x1dd2 product_id 0x22a0 ... BU0836X Interface`), a Blue Robotics forum log (`BU0836X Interface 1 ...
  vendor: '1dd2' product: '22a1'`) and a Falcon BMS forum post (`BU0836X controller with VID_1DD2&PID_2201`, also
  2202 and 2203). Low confidence, listed so the ids can be checked against the test unit.
- USB-IF, *Device Class Definition for HID 1.11* and *HID Usage Tables*: report descriptors, usage pages, the Hat
  switch usage (0x39) and its null state.
- Chrome for Developers, [Connecting to uncommon HID devices](https://developer.chrome.com/docs/capabilities/hid)
  (WebHID).
- Chromium, `device/gamepad` (BSD-3-Clause): the Gamepad API's axis order.

**White room.** Only public documentation, product pages, public id lists and public log lines were read. No GPL
code was opened (the joystick libraries hobby boards often run are LGPL or GPL; none was read). We did not and will
not reverse engineer the maker's or the board maker's firmware, and the only way this library learns the layout is
the descriptor the device itself hands to the browser.

## Tests

```sh
npm test                                   # = node --test test/: library against pretend controllers, hat
                                           # decoding (8 directions + centered, several hat styles), flipped axes
node test/browser-demo.mjs URL [shotsdir]  # demo page test with Playwright (pretend controller, lab, Teach,
                                           # hat flaps, ?mock=1, Gamepad fallback); needs Playwright installed
```

## License

MIT, see [LICENSE](LICENSE).
