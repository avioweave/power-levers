// lab.js - the demo page's shared parts: Connect buttons, one card per device with its picture, the mapping table
// with Teach, and the lab (Ask the device, live raw-report log, Copy report). The device's main.js passes in what
// differs: the library class, the mock, the picture and the pretend controls.
//
// Chatty devices: a board may send a report every millisecond. The page draws at most once per animation frame,
// logs control changes at most once per frame (the newest value of each control), and redraws the raw log at most
// 20 times a second; identical reports are counted by the library, not shown one by one.
//
// This page never reads anything back from a device (no receiveFeatureReport) and never writes to one: the devices
// have no lights or outputs, and on macOS Chrome an automatic feature read once stalled an AvioWeave panel until it
// was unplugged.
import { describeDevice, layoutSummary, AXIS_NAMES, HAT_DIRECTIONS } from '../src/hid-layout.js';
import { describeEntry } from '../src/controller.js';

const $ = (id) => document.getElementById(id);
const el = (tag, props = {}, ...kids) => {
  const e = Object.assign(document.createElement(tag), props);
  for (const k of kids) e.append(k);
  return e;
};
const time = (ms) => new Date(ms).toISOString().slice(11, 23);

export function startDemo(cfg) {
  const params = new URLSearchParams(location.search);
  const mockN = params.has('mock') ? Number(params.get('mock')) || 1 : 0;
  const realHid = !!navigator.hid && !mockN;
  // ?mock=1: pretend devices behind Connect (same code path as real ones); "Try without hardware" uses its own bus
  const bus = mockN ? cfg.createMock(mockN, { revealed: params.has('padreveal') }) : null;
  const lib = new cfg.Library(bus ? { hid: bus.hid, gamepads: bus.gamepads } : {});
  const demo = { lib, bus, cards: new Map(), lastCopy: '', pretend: null, stats: { draws: 0, logLines: 0 } };
  window.demo = demo;

  const logList = $('log');
  const log = (msg) => { logList.prepend(el('li', { textContent: `${time(Date.now())}  ${msg}` })); while (logList.children.length > 80) logList.lastChild.remove(); };

  // ---- support and connect buttons
  const support = cfg.Library.support();
  if (!support.hid && !mockN) $('noHid').hidden = false;
  $('connect').disabled = !(realHid || mockN);
  $('connectAny').disabled = !(realHid || mockN);
  const tryConnect = (any) => lib.connect({ any }).catch((e) => { if (e.name !== 'NotFoundError') log(`Could not connect: ${e.message}`); else log(e.message); });
  $('connect').onclick = () => tryConnect(false);
  $('connectAny').onclick = () => tryConnect(true);
  $('useGamepad').onclick = () => {
    try { lib.useGamepad(); log(`Watching game controllers. Move a control or press a button on the ${cfg.name} so the browser shows it.`); }
    catch (e) { log(e.message); }
  };
  $('forgetAll').onclick = async () => { await lib.forgetAll(); log(`Every ${cfg.name} picked on this page was disconnected and forgotten; other demos' devices stay allowed.`); };
  $('pretend').onclick = () => openPretend();

  lib.addEventListener('connect', (e) => addCard(e.detail.device, demo.pretend?.device === e.detail.device ? demo.pretend.mock : bus?.devices[e.detail.device.number - 1]));
  lib.addEventListener('disconnect', (e) => { demo.cards.get(e.detail.device)?.root.remove(); demo.cards.delete(e.detail.device); log(`${e.detail.device.id} disconnected.`); });
  lib.addEventListener('error', (e) => log(e.detail.message));
  if (realHid) lib.reconnect();

  // a pretend device with on-screen controls; runs through the library exactly like a real one
  async function openPretend() {
    if (demo.pretend) return;
    const pbus = cfg.createMock(1, {});
    const plib = new cfg.Library({ hid: pbus.hid, gamepads: null });
    plib.addEventListener('connect', (e) => { demo.pretend = { device: e.detail.device, mock: pbus.devices[0], lib: plib }; addCard(e.detail.device, pbus.devices[0], true); });
    plib.addEventListener('disconnect', (e) => { demo.cards.get(e.detail.device)?.root.remove(); demo.cards.delete(e.detail.device); demo.pretend = null; });
    await plib.connect();
  }

  // ---- one card per device
  function addCard(device, mock, pretend = false) {
    const canvas = el('canvas', { width: cfg.pictureSize[0], height: cfg.pictureSize[1], className: 'picture' });
    const readout = el('p', { className: 'readout' });
    const prompt = el('p', { className: 'prompt', hidden: true });
    const mapBody = el('tbody');
    const described = el('pre', { className: 'described' });
    const rawPre = el('pre', { className: 'raw' });
    const status = el('span', { className: 'hint' });
    const rate = el('p', { className: 'hint rate' });
    const root = el('section', { className: 'card' },
      el('h3', { textContent: pretend ? `Pretend ${cfg.name}` : device.id }, el('small', { textContent: pretend ? ` (${cfg.pretendNote || 'made-up descriptor'}, same code path as WebHID)` : device.source === 'hid' ? ' WebHID' : ' game controller (Gamepad API)' })),
      canvas, readout, rate);
    if (cfg.cardOptions) root.append(cfg.cardOptions(device, () => draw()));   // device-specific settings (redraws)
    if (pretend && mock) root.append(cfg.pretendControls(mock));
    root.append(
      el('details', { open: true, className: 'mapping' }, el('summary', { textContent: 'Mapping (which axis or button is which control)' }),
        el('p', { className: 'hint', textContent: cfg.mappingHint || `Nobody has published this ${cfg.name}'s exact layout, so the table starts with a guess. Click Teach and follow the prompt, or pick from the lists. Flip turns a lever around.` }),
        el('table', {}, el('thead', {}, el('tr', {}, ...['Control', 'Reads', '', ''].map((t) => el('th', { textContent: t })))), mapBody),
        prompt,
        el('p', {}, el('button', { type: 'button', className: 'resetMap', textContent: cfg.resetLabel || 'Back to the default guess', onclick: () => { device.resetMapping(); renderMap(); } }))),
      el('details', { open: true, className: 'lab' }, el('summary', { textContent: 'Lab: what the device says' }),
        el('p', { className: 'hint', innerHTML: 'Paste the <b>Copy report</b> text back to the developer: it holds the device\'s own description, the mapping and the last raw reports. This page only listens: it never reads back from the device and never sends anything to it.' }),
        el('p', {},
          el('button', { type: 'button', className: 'describe', textContent: 'Ask the device', onclick: () => { described.textContent = askText(); } }), ' ',
          el('button', { type: 'button', className: 'copy', textContent: 'Copy report', onclick: copyReport }), ' ',
          el('button', { type: 'button', className: 'clearRaw', textContent: 'Clear raw log', onclick: () => { device.rawLog.length = 0; rawPre.textContent = ''; } }), ' ',
          status),
        described,
        el('h4', { textContent: 'Raw reports (newest at the bottom)' }),
        rawPre),
      el('p', {},
        el('button', { type: 'button', textContent: 'Disconnect', onclick: () => device.close() }), ' ',
        el('button', { type: 'button', textContent: 'Disconnect and forget', onclick: () => device.forget() })));
    (pretend ? $('cards').prepend(root) : $('cards').append(root));

    const askText = () => (device.hidDevice ? `${describeDevice(device.hidDevice)}\nDecoded as: ${layoutSummary(device.layout)}`
      : `Game controller "${device.gamepadId}". The Gamepad API gives no HID description; use Connect (WebHID) in Chrome or Edge for that.`);
    async function copyReport() {
      const text = device.diagnostics();
      demo.lastCopy = text;
      try { await navigator.clipboard.writeText(text); status.textContent = 'Copied. Paste it into your reply.'; }
      catch { described.textContent = text; status.textContent = 'The browser blocked the clipboard: the report is shown above; select it and copy.'; }
    }

    // mapping table: one row per control, a list per field (axis, button, hat, direction), Flip, Teach.
    // Axes are listed by their place in the device's axis order ("axis 2 (Z)"), the way the mapping stores them.
    const layoutFields = (kind) => [...device.layout.values()].flatMap((r) => r.fields.filter((f) => f.kind === kind));
    function choices(field) {
      if (field === 'axis') {
        const order = device.frame?.axisOrder?.length ? device.frame.axisOrder : device.axisOrder?.length ? device.axisOrder : AXIS_NAMES;
        return order.map((name, i) => ({ value: i, label: `axis ${i}${name ? ` (${name})` : ' (hat)'}` })).filter((o, i) => order[i]);
      }
      if (field === 'hat') {
        const names = new Set([...layoutFields('hat').map((f) => f.name), ...Object.keys(device.frame?.hats || {})]);
        if (!names.size) names.add('Hat');
        return [...names].map((n) => ({ value: n, label: n }));
      }
      if (field === 'direction') return HAT_DIRECTIONS.map((d) => ({ value: d, label: d }));
      const max = Math.max(16, ...[...device.layout.values()].flatMap((r) => r.fields.filter((f) => f.kind === 'button').map((f) => f.number)));
      return Array.from({ length: max }, (_, i) => ({ value: i + 1, label: `button ${i + 1}` }));
    }
    const parse = (field, v) => (field === 'button' || (field === 'axis' && /^\d+$/.test(v)) ? Number(v) : v);
    function renderMap() {
      mapBody.textContent = '';
      for (const c of device.controls) {
        const entry = device.mapping[c.name];
        const cell = el('td', { className: 'entry' });
        if (c.kind === 'updown') {
          // a switch can be two buttons or two directions of a hat switch
          const kind = el('select', { title: 'reads', className: 'f-type' },
            el('option', { value: 'buttons', textContent: 'buttons', selected: entry?.type === 'buttons' }),
            el('option', { value: 'hat', textContent: 'hat switch', selected: entry?.type === 'hat' }));
          kind.onchange = () => trySet(c.name, kind.value === 'hat'
            ? { type: 'hat', hat: choices('hat')[0].value, up: 'up', down: 'down' } : { type: 'buttons', up: 1, down: 2 });
          cell.append(kind, ' ');
        }
        if (entry) {
          for (const [k, v] of Object.entries(entry)) {
            if (k === 'type' || k === 'invert' || k === 'min' || k === 'max' || k === 'logical') continue;
            const field = k === 'axis' ? 'axis' : k === 'hat' ? 'hat' : entry.type === 'hat' ? 'direction' : 'button';
            const opts = choices(field);
            // an axis named in the mapping ('Ry') selects its numbered entry, and keeps the name if left alone
            if (field === 'axis' && typeof v === 'string') for (const o of opts) if (o.label.endsWith(` (${v})`)) o.value = v;
            if (!opts.some((o) => o.value === v)) opts.push({ value: v, label: field === 'axis' ? `axis ${v}` : field === 'button' ? `button ${v}` : String(v) });
            const sel = el('select', { title: k, className: `f-${k}` }, ...opts.map((o) => el('option', { value: o.value, textContent: o.label, selected: o.value === v })));
            sel.onchange = () => { const m = device.mapping[c.name]; m[k] = parse(field, sel.value); trySet(c.name, m); };
            const word = { cw: 'clockwise', ccw: 'counter-clockwise', up: 'up', down: 'down' }[k];
            cell.append(word ? el('label', {}, `${word} `, sel) : sel, ' ');
          }
          if (entry.type === 'axis') {
            const flip = el('input', { type: 'checkbox', checked: !!entry.invert, className: 'flip' });
            flip.onchange = () => { const m = device.mapping[c.name]; m.invert = flip.checked; trySet(c.name, m); };
            cell.append(el('label', {}, flip, ' Flip'));
            // calibration: the raw counts at the lever's two stops (blank = the full range)
            for (const k of ['min', 'max']) {
              const box = el('input', { type: 'number', className: `f-${k}`, value: entry[k] ?? '', placeholder: k === 'min' ? 'low' : 'high', title: `raw ${k}` });
              box.style.width = '5.5em';
              box.onchange = () => {
                const m = device.mapping[c.name];
                const lo = k === 'min' ? box.value : m.min, hi = k === 'max' ? box.value : m.max;
                if (box.value === '') { delete m.min; delete m.max; } else { m.min = Number(lo ?? 0); m.max = Number(hi ?? 1023); }
                trySet(c.name, m);
              };
              cell.append(' ', el('label', {}, `raw ${k} `, box));
            }
          }
        }
        const teach = el('button', { type: 'button', className: 'teach', textContent: 'Teach' });
        teach.dataset.control = c.name;
        teach.onclick = () => {
          prompt.hidden = false;
          device.teach(c.name).then(() => renderMap()).catch((e) => { prompt.textContent = e.message; });
        };
        mapBody.append(el('tr', { className: `row-${c.name}` }, el('td', { textContent: c.label }), cell, el('td', {}, teach), el('td', { className: 'value' })));
      }
      fillValues();
    }
    function fillValues() {
      for (const c of device.controls) {
        const td = mapBody.querySelector(`.row-${c.name} .value`);
        const v = device.values[c.name];
        if (td) td.textContent = v === undefined ? '' : typeof v === 'number' && c.kind === 'lever' ? `${(v * 100).toFixed(0)}%` : String(v);
      }
    }
    function trySet(name, entry) { try { device.setMapping(name, entry); } catch (e) { log(e.message); } renderMap(); }
    device.addEventListener('teach', (e) => { prompt.hidden = false; prompt.textContent = e.detail.prompt; });
    renderMap();

    // live readouts
    const draw = () => cfg.drawPicture(canvas.getContext('2d'), cfg.viewState(device));
    const showFrame = () => {
      const f = device.frame;
      readout.textContent = f
        ? `Axes: ${(f.axisOrder?.length ? f.axisOrder.map((k, i) => (k ? `${i} ${k} ${(f.axes[k] * 100).toFixed(0)}%` : null)).filter(Boolean) : Object.entries(f.axes).map(([k, v]) => `${k} ${(v * 100).toFixed(0)}%`)).join('  ') || 'none'}   Hat: ${Object.entries(f.hats || {}).map(([k, v]) => (k === 'Hat' ? v : `${k} ${v}`)).join(', ') || 'none'}   Buttons held: ${[...f.buttons].join(' ') || 'none'}`
        : 'Waiting for the first report: move any control.';
      fillValues();
      draw();
    };
    // at most one draw per animation frame, however many reports arrive
    let drawQueued = false;
    const queueDraw = () => {
      if (drawQueued) return;
      drawQueued = true;
      requestAnimationFrame(() => { drawQueued = false; demo.stats.draws++; showFrame(); });
    };
    device.addEventListener('input', queueDraw);
    // control changes go to the log once per frame: the newest text per control (a turn knob keeps every click)
    const pendingLog = new Map();
    let logQueued = false, logSeq = 0;
    device.addEventListener('control', (e) => {
      const d = e.detail;
      const text = `${device.id}: ${d.control} ${d.kind === 'lever' ? (d.value * 100).toFixed(0) + '%' : d.kind === 'turn' ? (d.delta > 0 ? '+1 (clockwise)' : '-1 (counter-clockwise)') : d.kind === 'button' ? (d.pressed ? 'pressed' : 'released') : d.position}`;
      const key = d.kind === 'lever' ? d.control : `${d.control}#${++logSeq}`;
      if (d.kind === 'lever') pendingLog.delete(key);      // keep the order of the newest change
      pendingLog.set(key, text);
      if (logQueued) return;
      logQueued = true;
      requestAnimationFrame(() => {
        logQueued = false;
        for (const t of pendingLog.values()) { demo.stats.logLines++; log(t); }
        pendingLog.clear();
      });
    });
    // how chatty the device is: reports per second, and how many of them differed
    let lastStats = { ...device.stats, at: Date.now() };
    const rateTimer = setInterval(() => {
      if (device.closed) { clearInterval(rateTimer); return; }
      const now = Date.now(), s = device.stats, secs = Math.max(0.001, (now - lastStats.at) / 1000);
      rate.textContent = device.source === 'hid' ? `Reports: ${Math.round((s.reports - lastStats.reports) / secs)} a second, ${Math.round((s.changed - lastStats.changed) / secs)} of them different (repeats are counted, not shown).` : '';
      lastStats = { ...s, at: now };
    }, 1000);
    let rawTimer = 0;
    device.addEventListener('raw', () => {
      if (rawTimer) return;
      rawTimer = setTimeout(() => {
        rawTimer = 0;
        rawPre.textContent = device.rawLog.slice(-40).map((r) => `${time(r.time)}  id ${r.reportId}  ${r.hex}${r.repeats ? `  x${r.repeats + 1}` : ''}`).join('\n');
        rawPre.scrollTop = rawPre.scrollHeight;
      }, 50);
    });
    device.history.forEach((h) => log(`${device.id}: ${h.message}`));
    device.addEventListener('log', (e) => log(`${device.id}: ${e.detail.message}`));
    showFrame();
    demo.cards.set(device, { root, canvas, draw, renderMap, mock });
    log(`${device.id} connected${device.source === 'gamepad' ? ` as a game controller ("${device.gamepadId}")` : ''}.`);
  }
  return demo;
}

export { describeEntry };
