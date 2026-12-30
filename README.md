<a href="https://avioweave.github.io/"><img src="https://avioweave.github.io/brand/avioweave-icon-rounded.svg" width="32" height="32" alt="AvioWeave" align="left"></a>

# AvioWeave Power Levers

<img src="icon.svg" width="72" height="72" alt="icon" align="right">


![AvioWeave Power Levers: From browser to cockpit](docs/social-preview-640.jpg)

AvioWeave Power Levers. Part of the AvioWeave family of browser-based flight simulator peripherals. AvioWeave is a
collection of open-source libraries that connects physical flight simulator hardware to web browsers, enabling
cross-platform cockpit integration without manufacturer-specific desktop software.

**See the family together:** [AvioWeave Sim](https://github.com/avioweave/sim) is a browser sim where you drive and fly a real county (Warren County, Virginia). Live demo: https://avioweave.github.io/sim/ All AvioWeave libraries: https://github.com/avioweave and https://avioweave.github.io/

**Try it: <https://avioweave.github.io/power-levers/>** (open it in Chrome or Edge on a computer; click
**Try without hardware**, or add `?mock=1` to the address, to use a pretend controller).

This library reads a USB engine-control box straight from a web page: three push-pull **handles** (black, blue and
red), an elevator **trim wheel** and a **flaps** switch. It turns the device's raw reports into plain events
(`lever` with a value from 0 to 1, `updown` for the flaps switch) through a mapping table you can edit or *teach*,
and it shows you every raw report so you can see exactly what the hardware says. Plain JavaScript modules (WebHID,
with a Gamepad API fallback), no dependencies, no build step. **Input only:** the library never sends anything to
the device.

Written for the **Flight Sim Stuff "Throttle, Prop & Mixture with Flaps and Trim"** controller (reviewed by FSElite
as the "Throttle, Prop, Mixture, T/F Controller"; T/F = trim and flaps). Not made, endorsed or supported by Flight
Sim Stuff; the name is used only to say which hardware this was written for.

> Status: 0.4.1, early. **The demo works with a real board** (macOS + Chrome): responsive, and several levers moved
> at once all register together. The USB description, ids and byte layout below were read from that board with the
> AvioWeave USB tester, and the pretend controller uses exactly that description. Buttons 1 and 3, the second
> Slider, and Windows and Linux are not confirmed yet. The device is hand built in small batches, so another batch
> may differ: the library reads whatever layout the device describes, and the mapping table can be taught.

## What the controller is

In a small propeller airplane, the engine is run with a row of **push-pull knobs** on the lower instrument panel.
You push a knob in toward the panel for more and pull it out toward you for less. They are color coded so a pilot
can grab the right one without looking. The usual light-aircraft color code is:

- **Black = throttle**: engine power. In = full power for takeoff, out = idle.
- **Blue = propeller**: how fast the propeller may turn. In = high rpm for takeoff and climb; pulled out a little =
  lower rpm, quieter and more efficient in cruise.
- **Red = mixture**: how much fuel goes in with the air. In = rich (full fuel). All the way out = "idle cut-off",
  which starves the engine and stops it. That is how you switch off a piston engine.

The **trim wheel** holds the nose up or down so the pilot doesn't have to keep pressure on the controls. Without
trim, holding a climb or a slow descent means pushing or pulling the control wheel the whole time; roll the trim
wheel until the airplane holds its nose where you want it on its own, and you can let go. The **flaps** are panels on the back of the wing that slide out so the airplane can
fly slower for landing; this switch moves them one notch per press and springs back to the middle.

**This library names the levers by handle color first.** The default names `throttle`, `prop` and `mixture` come
from the usual light-aircraft color code, which matches this board's left-to-right order (black, blue, red). Nobody
has confirmed what each handle is meant to be on this unit; rename them in your own page if yours differ.

To the computer the box is a plain USB joystick: five analog axes (four in use) and four buttons. It knows nothing
about engines; your page decides what the numbers mean. The demo just draws the handles where they are.

### What it looks like

Seen from the pilot's seat, left to right: the **trim wheel** (standing upright in a taller housing at the left end,
with a trim indicator), the **black** handle (with a twist-to-lock friction nut), the **blue** handle, the **red**
handle, and a white **flaps** paddle switch at the right end. A long, low black box, about 12 x 6.5 x 2 inches. The
demo's picture follows this order (not to scale).

## Seen on a real board

These facts come from one real unit, read with the AvioWeave USB tester (WebHID) while each control was moved by
hand, and then from the live demo on the same unit. Nothing else in this section is a guess.

- **The demo works with the real board** on macOS + Chrome. In the tester's words: "looks fine. very responsive,
  and i can pull multiple levers at the same time." Several levers moved at once all register together. Directions
  and stops are as recorded below.

- **Name and ids:** "FlightSimStuff Controller", USB **vendor 0x04D8, product 0xE7E5**. 0x04D8 is Microchip
  Technology's vendor id, used by many hobby boards built on its chips, so the chooser filter always includes the
  product id. (The public USB id list has no entry for product 0xE7E5.)
- **Collection:** Generic Desktop / Joystick (usage page 0x0001, usage 0x0004).
- **Input report id 0**, device to computer, **88 bits = 11 bytes**. The browser's description, item by item:

  ```
  FlightSimStuff Controller  vendor 0x04d8 product 0xe7e5
  collection (Application): Generic Desktop / Joystick  [page 0x0001, usage 0x0004]
    input report id 0 (device -> computer): 88 bits = 11 bytes
      byte 0 bits 0-3: 4x1 bits, data, Button 1 to Button 4 (0x00090001-0x00090004), logical 0..1
      byte 0 bits 4-7: 4x1 bits, PADDING (constant)
      bytes 1-10: 5x16 bits, data, Rx (0x00010033), Ry (0x00010034), Rz (0x00010035), Slider (0x00010036), Slider (0x00010036), logical 0..1023
  ```

- **Physical order, left to right:** trim wheel, black handle, blue handle, red handle, flaps switch.
- **Which bytes move with which control:**

  | Control (left to right) | Bytes | HID usage | Observed travel (of 0..1023) |
  | --- | --- | --- | --- |
  | Trim wheel | 7-8 | first Slider | raw 0 slid up all the way .. 100% slid down |
  | Black handle | 3-4 | Ry | raw 78 (0x4e) pulled out .. about 100% pushed forward |
  | Blue handle | 1-2 | Rx | raw 83 (0x53) pulled out .. about 97% pushed forward |
  | Red handle | 5-6 | Rz | raw 80 (0x50) pulled out .. about 97% pushed forward |
  | Flaps switch down | byte 0 | Button 4 | - |
  | Flaps switch up | byte 0 | Button 2 | - |
  | (nothing seen) | 9-10 | second Slider | - |

  Note that the **data order (Rx, Ry, Rz, Slider) differs from the physical order** (trim, black, blue, red): the
  blue handle comes first in the report, the trim wheel last. Each 16-bit value is least significant byte first.
- **Lever direction:** pulling a handle out (toward you) lowers its value, so pushing it forward raises it. In the
  tester's words: "pulling black out Ry went down to 8%. Pulling blue out Rx went down to 8%, Pulling red out Rz
  went down to 8%". The same holds for all three handles, so with `invert: false` a handle pushed forward reads
  100%.
- **Trim wheel direction**, in the tester's words: "sliding trim down, Slider 7-8 went up to 100%. sliding trim up
  all the way the Slider bytes 7-8 went down to 0%." Raw 0 was seen at the top.
- **The flaps switch is two buttons**, not a hat switch.
- **Byte 0 reads 0x40 at rest; the padding bits are not always zero.** Bit 6 is set even though bits 4-7 are
  declared as padding. Buttons are decoded from bits 0-3 only, so the padding never shows up as a press.
- **A logged flaps-up press and a trim movement** (newest first; all three handles pulled back, trim slid up):

  ```
  17:54:03.230 id 0  40 53 00 4e 00 50 00 00 00 00 00  Button 2 = off
  17:54:03.229 id 0  42 53 00 4e 00 50 00 00 00 00 00  Button 2 = on
  17:53:59.337 id 0  40 53 00 4e 00 50 00 00 00 00 00  Slider = 0 ...
  17:53:59.322 id 0  40 53 00 4e 00 50 00 03 00 00 00  Slider = 3 ...
  ```

  Read left to right: byte 0 = 0x40 (0x42 with Button 2), Rx = 0x0053 = 83, Ry = 0x004e = 78, Rz = 0x0050 = 80,
  Slider = 3 then 0, second Slider = 0.
- **The board is chatty:** it sends an input report about **every millisecond**, all the time, even when nothing
  moves.

## Not confirmed yet

- **Lever names vs colors.** Black = throttle, blue = propeller, red = mixture is the usual light-aircraft color
  code, which matches this board's left-to-right order. It has not been confirmed for this unit.
- **Trim: which way is nose up is a choice, not a measurement.** The wheel's raw direction is known (slid down =
  100%, slid up = 0%). The library's default (wheel down = nose up) follows the common light-aircraft trim wheel;
  the owner can change it with `trimNoseUpAt: 'up'` or the demo's picker (see "Trim direction").
- **Buttons 1 and 3.** The description declares four buttons; only 2 (flaps up) and 4 (flaps down) were seen to
  change. Buttons 1 and 3 are not mapped. (The push buttons in the blue and red handles look mechanical; whether
  they reach the computer is unknown.)
- **The second Slider** (bytes 9-10). Nothing was seen moving it. Not mapped.
- **Windows and Linux.** The board was read in one browser on one system. Windows and Linux have not been tried,
  and the Gamepad API axis numbers for this board are unconfirmed on every system (see Browser support).

## Trim direction

The `trim` value is simply where the wheel is: **100% = slid all the way down** (toward the pilot), **0% = slid all
the way up**, as seen on the real board. What that means for the airplane is a setting, `trimNoseUpAt`:

| `trimNoseUpAt` | Wheel down (100%) | Wheel up (0%) | Middle (50%) |
| --- | --- | --- | --- |
| `'down'` (default) | nose up | nose down | neutral |
| `'up'` | nose down | nose up | neutral |

The default follows the common light-aircraft trim wheel: on a Cessna-style wheel, rolling the top of the wheel
back (down, toward the pilot) trims nose up, and rolling it forward trims nose down. At least one other desktop
throttle quadrant's trim display puts "Nose Up" at the bottom, too. If your simulator or your habit is the
other way round, flip it:

```js
const levers = new PowerLevers({ trimNoseUpAt: 'up' });   // wheel up = nose up
levers.trimNoseUpAt = 'down';                             // change it any time (every controller follows)
box.trimNoseUpAt = 'up';                                  // or for one controller only (null = follow the library)

box.trimPitch();                                          // -1 full nose down .. 0 neutral .. +1 full nose up
box.addEventListener('trim', (e) => console.log(e.detail));   // { value: 0.8, pitch: 0.6, noseUpAt: 'down' }
trimPitch(0.8, 'down');                                   // 0.6 (pure helper); trimLabels('down') -> { top, bottom }
```

The setting never changes the `trim` lever value itself, only `trimPitch()`, the `trim` event and the demo's
picture. In the demo, the **Trim: wheel down = nose up / nose down** picker under the picture flips it; the trim scale
is labeled **NOSE DOWN** at the top and **NOSE UP** at the bottom by default, and the labels swap when you flip it.

## Calibration: making a lever read 0% and 100% at its stops

A pot (the sensor inside each handle) rarely reaches both ends of its electrical range. On the real board the blue
handle only travels from raw 83 to about 97% of 0..1023, so without help it would never read 0% or 100%. Each lever's
mapping entry can carry the **raw counts at its two stops**:

```js
{ type: 'axis', axis: 'Rx', invert: false, min: 83, max: 992 }    // blue handle: raw 83 = 0, raw 992 = 1
```

A raw value at or past `min` reads 0, at or past `max` reads 1, and everything between scales evenly. The flip
(`invert`) is applied after calibration. The defaults are the observed travel (`OBSERVED_LEVER_RANGES`):

| Control | Axis | Default `min` .. `max` | Why |
| --- | --- | --- | --- |
| `throttle` (black) | `Ry` | 78 .. 1023 | raw 78 seen pulled out; about 100% pushed forward |
| `prop` (blue) | `Rx` | 83 .. 992 | raw 83 seen pulled out; about 97% pushed forward |
| `mixture` (red) | `Rz` | 80 .. 992 | raw 80 seen pulled out; about 97% pushed forward |
| `trim` | `Slider` | 0 .. 1023 | raw 0 seen slid up; 100% reached slid down |

(97% of 1023 is 992.) Units differ, so check yours: watch the raw numbers in the lab's raw log or in
**Copy report** while you move each lever to both stops, then type them into the **raw min / raw max** boxes in the
demo's mapping table, or call `setMapping`. Leave both out (or clear the boxes) to use the full range. On the
Gamepad API path there are no raw numbers, so the library works them back from the 0..1 axis with the entry's
`logical` range (default `[0, 1023]`). **Teach** keeps a lever's calibration when it learns a new axis.

## Chatty devices: a report every millisecond

The real board sends about a thousand reports a second, nearly all identical. The library keeps that cheap:

- A report with the **same bytes** as the previous one is only counted (`stats.reports`, and `repeats` on the last
  raw log entry). It is not decoded and fires no `raw`, `input` or control events.
- A **lever event** fires only when the calibrated value moved at least `leverStep` (default 0.002, about two raw
  counts) away from the **last value it reported**, or reached 0 or 1. Comparing with the last reported value (not
  the previous report) means a pot flickering by one count stays quiet, while a slow drift still gets through.
- `input` fires for every report that differs, so a page that draws should **draw at most once per animation
  frame**. The demo does: it queues one `requestAnimationFrame` per card, logs control changes at most once per
  frame (the newest value of each control), and shows "Reports: N a second, M of them different" under the picture.

The pretend controller imitates this: it repeats its current report every 4 ms while open (`chatterMs`, 0 = off).

## About the name

Avio represents aviation, while Weave represents both the World Wide Web and the interconnection of individual
cockpit components into a unified experience.

## Tested hardware

Written for the Flight Sim Stuff "Throttle, Prop & Mixture with Flaps and Trim" (Amazon lists the model as
**TPMTFC**). Hand built and 3D printed in small batches, so a unit from another batch may use different USB ids or a
different axis order. That is why decoding never depends on fixed ids or byte positions: the chooser lists the known
ids **and** any USB joystick, gamepad or multi-axis controller.

| System | Status |
| --- | --- |
| A real board in the AvioWeave USB tester (WebHID) | Description, ids, byte layout and travel read (see "Seen on a real board") |
| This demo on real hardware, macOS + Chrome | Works: responsive, several levers at once register together |
| Windows + Chrome/Edge | Not yet tested |
| Linux + Chrome | Not yet tested |

### Hands-on test (for a new unit, or Windows and Linux)

Quit any simulator first (it may hold the device). Write down "yes" or what you saw instead.

1. Serve the repo (`python3 -m http.server 8000`) and open `http://localhost:8000/` in Chrome.
2. Click **Connect controller**. It should be listed as "FlightSimStuff Controller". Pick it; a card appears.
3. Click **Ask the device**. Does it match the description in "Seen on a real board"? The line under the picture
   should say about 1000 reports a second.
4. Move each handle from one stop to the other, watching the picture and the mapping table's values. Does each one
   read **0% at one stop and 100% at the other**? If not, note the raw numbers at the stops (raw log) and type them
   into **raw min / raw max**. Does **pushed forward** read 100%, as on the first board? If not, tick **Flip** and write down which ones.
5. Roll the trim wheel to both ends. Note the raw numbers at each end and which way counts up.
6. Push the flaps switch up and down. The table should say `up` and `down`, and "Buttons held" should show 2 and 4.
7. Press the buttons in the blue and red handles. Do buttons 1 or 3 (or anything else) change?
8. Click **Copy report** and paste it back.
9. Reload: the controller should come back without a click. Then **Forget all**, reload, click **Use as game
   controller instead** and move a handle. Do the four controls work? Paste **Copy report** from that card too.

## Try the demo

Serve `index.html` through any web server (static files, relative paths):

```sh
python3 -m http.server 8000     # then open http://localhost:8000/
```

Click **Try without hardware** for a pretend controller with on-screen sliders (Trim wheel, Black, Blue, Red) and
Flaps up/down buttons, or add `?mock=1` to the address for a pretend controller behind the **Connect** button (the
same code path as a real one). The pretend controller uses the real board's description and ids exactly
(productName "FlightSimStuff Controller (mock)") and repeats its report every few milliseconds like the real one.

Each connected controller gets a card with:

- **The picture**, in the box's physical order: the trim wheel rolls with its pointer between NOSE DOWN and NOSE UP
  labels (and reads "N% nose up / down"), the black, blue and red
  handles slide in and out, the flaps paddle moves.
- **Mapping**: which axis or button is each control, with **Teach**, lists to pick from (axes by place and name,
  e.g. "axis 1 (Ry)"), **Flip**, **raw min / raw max** for calibration, and **Back to the default**.
- **Lab**: **Ask the device** prints the vendor and product ids and the full HID description, item by item;
  **Raw reports** shows every report that differs from the one before (with `xN` for repeats); **Copy report** puts
  the description, the mapping, report counts, the last 60 raw reports and the library log on the clipboard.

There is no "read back" button on purpose. Asking a device for a feature report once stalled an AvioWeave panel
on macOS Chrome until it was unplugged; this device has nothing to read back anyway, so the page never asks.

## Install

The package name is **`@avioweave/power-levers`**. It is plain ES modules with no build step, so you can
copy the `src/` folder into your project (it is not on the npm registry).

```js
import { PowerLevers } from './src/index.js';
```

## Connect and read the levers

```js
import { PowerLevers } from './src/index.js';

const levers = new PowerLevers();
connectButton.onclick = async () => {                    // browsers only show a chooser after a click
  const box = await levers.connect();                    // pick the controller in Chrome's window
  box.addEventListener('lever', (e) => console.log(e.detail.control, e.detail.value));      // 'mixture', 0.82
  box.addEventListener('updown', (e) => console.log(e.detail.control, e.detail.position));  // 'flaps', 'down'
  let queued = false;                                    // draw at most once per frame: the board is chatty
  box.addEventListener('input', () => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => { queued = false; draw(box.values); });
  });
};
levers.reconnect();                                      // next visit: reopens allowed devices, no clicks at all
```

## API in short

- `new PowerLevers(options)`: finds controllers. Options: `mapping` (start table), `filters` (extra WebHID
  filters, added to the game controller ones and `LEVER_FILTERS`), `trimNoseUpAt` (`'down'` default | `'up'`, see Trim direction), `leverStep` (smallest change that sends a `lever`
  event, default 0.002), `hid`, `gamepads`, `gamepadMatch` (RegExp or function choosing Gamepad API controllers;
  default every one, e.g. `/flightsimstuff/i`), `storageKey` (default `LEVER_STORAGE_KEY`), `storage` (default
  `localStorage` for the real `navigator.hid`, memory otherwise).
  - `connect()` shows the chooser (the known board ids or any USB joystick); `connect({ any: true })` lists every
    HID device
  - `reconnect()`, `useGamepad()` / `stopGamepad()`, `forget(device)`, `forgetAll()`, `grantedDevices()`,
    `isOurs(hidDevice)`, `pickedKeys()` (see Shared site permissions)
  - `devices` lists the open controllers; events `connect`, `disconnect`, `error`; `PowerLevers.support()`
- A controller (`Controller`):
  - `id` (`levers 1` …), `number`, `source` (`'hid'` or `'gamepad'`), `hidDevice`, `layout`, `axisOrder`, `frame`
  - events `lever` `{control, value}`, `updown` `{control, position}`, `control` (both), `input` (every report that
    differs, after the control events), `raw` `{time, reportId, bytes, hex}` (every report that differs), `teach`
    `{control, step, prompt}`, `log`, `disconnect`
  - `trimNoseUpAt` (this controller's setting; `null` = follow the library), `trimPitch()` (-1 .. +1, + = nose up),
    event `trim` `{value, pitch, noseUpAt}`
  - `values` (`{ throttle, prop, mixture, trim, flaps }`), `rawLog` (last 200 different reports, each with
    `repeats`), `stats` (`{ reports, changed, since }`)
  - `mapping`, `setMapping(name, entry)`, `setMappings(table)`, `resetMapping()`, `teach(name)`, `cancelTeach()`
  - `diagnostics()` (the Copy report text), `close()`, `forget()`, `userData`
- `createMockLevers(n, { chatterMs, gamepadAxes })`: pretend controllers with the real description
  (`setLever(name, value)` sets a control value through the default mapping, calibration included;
  `leverValue(name)`; `flaps(position)` holds button 2 or 4; `axis`, `press`, `release`, `raw`, `asGamepad`,
  `unplug`, `plugIn`, `counts`).
- Constants: `TRIM_NOSE_UP_AT` (`['down', 'up']`), `DEFAULT_TRIM_NOSE_UP_AT`, `LEVER_CONTROLS` (each lever has a `color`), `LEVER_BY_COLOR` (`{ black: 'throttle', blue: 'prop',
  red: 'mixture' }`), `DEFAULT_LEVER_MAPPING`, `OBSERVED_LEVER_RANGES`, `LEVER_FILTERS`, `LEVER_VENDOR_ID`,
  `LEVER_PRODUCT_ID`, `MOCK_LEVER_COLLECTIONS` (the real description).
- Pure helpers: `inputLayout`, `decodeInputReport`, `encodeInputReport`, `describeDevice`, `layoutSummary`
  (hid-layout.js); `controlEvents`, `leverValue`, `findMovedAxis` (mapping.js); `trimPitch`, `trimLabels` (levers.js); `gamepadFrame` (gamepad.js).

### The mapping table

| Control | Default | From |
| --- | --- | --- |
| `throttle` (black handle) | axis `Ry`, raw 78 .. 1023 | real board; name from the color code |
| `prop` (blue handle) | axis `Rx`, raw 83 .. 992 | real board; name from the color code |
| `mixture` (red handle) | axis `Rz`, raw 80 .. 992 | real board; name from the color code |
| `trim` | axis `Slider` (the first one), raw 0 .. 1023 | real board |
| `flaps` | button 2 = up, button 4 = down | real board |

Nothing is flipped: on the real board a handle pushed forward reads high (100%), and the trim wheel reads 0% slid
up and 100% slid down. Axes are named (`'Ry'`) rather than numbered,
so the same table works on WebHID and on the Gamepad API in Chromium on macOS and Windows. An axis can also be a
number: its place in the device's axis order (WebHID: `0 Rx, 1 Ry, 2 Rz, 3 Slider, 4 Slider2` for this board;
Gamepad API: the `axes[]` index). **Teach** stores numbers. The second Slider is called `Slider2`.

```js
box.setMapping('throttle', { type: 'axis', axis: 'Ry', invert: true, min: 90, max: 1015 });   // flip + recalibrate
box.setMapping('flaps', { type: 'buttons', up: 4, down: 2 });                                // swap the flaps
await box.teach('mixture');     // or: move the red handle end to end when prompted
```

## Shared site permissions

Every AvioWeave demo lives on the same web address, so Chrome hands each demo page the devices allowed on any of
them: a yoke, rudder pedals, a throttle quadrant, panels. They are game controllers too, so the chooser filter alone
cannot tell them apart. The library only opens on its own (`reconnect()`, plugging back in) and only forgets
(`forgetAll()`) a device with the real board's ids (`04d8:e7e5`) or one picked on this library's chooser. Picked
devices are remembered as vendor:product in `localStorage` under `avioweave-power-levers:picked`. Another batch
with other ids comes back on its own once it has been picked here. Other demos' devices are never opened or
forgotten.

## Browser support

| Browser | Power levers |
| --- | --- |
| Chrome, Edge (desktop) | yes (WebHID: full description and raw reports) |
| Firefox, Safari | Gamepad API path (numbered axes and buttons); the pretend controller always works |

**Gamepad API axis numbers are unconfirmed for this board.** The browser numbers the axes, and how depends on the
system. Chromium on macOS and Windows usually places an axis by its HID usage (X = 0, Y = 1, Z = 2, Rx = 3, Ry = 4,
Rz = 5, Slider = 6), which puts this board's blue, black and red handles at `axes[3]`, `[4]`, `[5]` and the trim at
`[6]`; the library names them that way, so the default mapping works there. Linux usually numbers only the axes that
exist (Rx = 0, Ry = 1 ...), so there the names are off: click **Teach** on each row. Where the second Slider lands
is unknown. None of this has been checked with the real board yet.

WebHID needs a **secure context**: `https://…` or `http://localhost`, and a click the first time. On Linux your
user needs permission to open the device (a udev rule for vendor 04d8 product e7e5, then replug).

## How it works

Every USB HID device carries a *report descriptor*: a small table that says, for example, "my reports are 11 bytes
long; the first 4 bits are buttons 1 to 4; then five 16-bit axes Rx, Ry, Rz, Slider, Slider from 0 to 1023". Chrome
hands that table to the page as `HIDDevice.collections`. The library walks it (Generic Desktop usages X, Y, Z, Rx,
Ry, Rz, Slider, Dial, Wheel become named axes scaled to 0-1; a repeated usage gets a number, `Slider2`; Button page
usages become button numbers starting at 1; a Hat switch becomes a direction), decodes every report that differs
from the one before, and then runs the mapping table (calibration, flip) over the result. That is the standard USB
HID format, nothing specific to this product, so the same code reads any layout a batch happens to use.

### Research findings (with how sure we are)

| Fact | Confidence | Source |
| --- | --- | --- |
| Description, ids, byte layout, flaps buttons, report rate and lever travel | High (one unit) | "Seen on a real board" |
| Vendor 0x04D8 = Microchip Technology, Inc.; product 0xE7E5 not listed | High | linux-usb.org `usb.ids` |
| A plain USB game controller, "no drivers are needed", listed in Windows as "FlightSimStuff Controller"; works on Mac (X-Plane) | High | maker's setup guide and product pages |
| Handle push buttons are a "true vernier": twist for fine moves, press the center button and push/pull for big moves; the black handle has a twist friction lock | High (mechanical) | product pages |
| Flaps switch is momentary and returns to center | High | product pages |
| Trim wheel about 7.5 turns end to end, with a trim indicator | Medium (the Amazon listing says 10) | product pages, Amazon listing |
| No lights or outputs | High | owner of the test unit; the maker describes none |
| Hand made, 3D printed, in small batches | High | product pages, FSElite review |

### Sources

No code was copied from any of them.

- Flight Sim Stuff, [Throttle, Prop & Mixture with Flaps and Trim](https://flightsimstuff.com/products/flight-simulator-controller-vernier-throttle-prop-mixture-flaps-trim)
  product page: controls, vernier and friction lock, flaps switch, trim wheel, size, no drivers; its product photo
  for the layout (looked at, not copied).
- Flight Sim Stuff, [Controller Setup for MSFS 2020 / 2024 and X-Plane](https://flightsimstuff.com/pages/microsoft-flight-simulator-2020-controller-setup):
  the "FlightSimStuff Controller" name, Windows calibration, axes and flaps bindings.
- Amazon, [Flight Sim Stuff Vernier Controls Throttle, Prop, Mixture, Flaps and Trim](https://www.amazon.com/dp/B0948BHW2T)
  listing: model TPMTFC, trim wheel turns.
- FSElite, [Review: Flight Sim Stuff Throttle, Prop, Mixture, T/F Controller](https://fselite.net/content/review-flight-sim-stuff-throttle-prop-mixture-t-f-controller).
- Linux USB ID Repository, [usb.ids](http://www.linux-usb.org/usb.ids): `04d8 Microchip Technology, Inc.`
- USB-IF, *Device Class Definition for HID 1.11* and *HID Usage Tables*: report descriptors, usage pages.
- Chrome for Developers, [Connecting to uncommon HID devices](https://developer.chrome.com/docs/capabilities/hid)
  (WebHID).
- Chromium, `device/gamepad` (BSD-3-Clause): how the Gamepad API orders axes.

**White room.** Only public documentation, product pages, public id lists and the description the real board hands
to the browser were used. No GPL code was opened or copied. We did not and will not reverse engineer the maker's
firmware.

## Changes

- **0.4.1**: shared site fix. `reconnect()`, plug-in events and **Forget all** used every device the site was
  allowed, so a yoke or rudder pedals allowed on another AvioWeave demo were opened here and Forget all dropped their
  permission. Now only the levers' own ids or devices picked on this page are touched (see Shared site permissions).
- **0.4.0**: trim direction setting `trimNoseUpAt` (`'down'` default = wheel down is nose up, the common
  light-aircraft wheel; `'up'` flips it), per controller too; `trimPitch()`, a `trim` event, `trimPitch` /
  `trimLabels` helpers; the demo picture labels the trim scale NOSE DOWN / NOSE UP and has a picker to flip it.
- **0.3.1**: more from the real board. Lever direction confirmed (pulled out = low, so forward reads 100% with no
  flip); trim direction recorded (slid down = 100%, slid up = raw 0); calibration minimums from the logged stops
  (black 78, blue 83, red 80); byte 0 reads 0x40 at rest, and a test proves the padding bit is never a button; the
  pretend controller starts at the logged line `40 53 00 4e 00 50 00 00 00 00 00`.
- **0.3.0**: matches a real board. Real description and ids (04d8:e7e5) in the chooser filter and the pretend
  controller; levers named by handle color, default axes Rx / Ry / Rz / Slider; flaps on buttons 2 (up) and 4 (down)
  instead of a hat; per-lever calibration from the observed travel; repeated reports are counted, not decoded; lever
  events only on real changes; the demo draws once per animation frame. The earlier board guess, its id filters and
  `FLAPS_AS_BUTTONS` were removed.

## Tests

```sh
npm test                                   # = node --test test/: decoding, the real description, calibration,
                                           # chattiness, Teach, Gamepad fallback
node test/browser-demo.mjs URL [shotsdir]  # demo page test with Playwright (pretend controller, lab, Teach,
                                           # calibration boxes, ?mock=1, draw-once-per-frame, Gamepad fallback)
```

## License

MIT, see [LICENSE](LICENSE).
