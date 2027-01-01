# Cross-repo audit (2027-01-01)

Scope: verify this repo's tests and live demo for real, as part of a cross-audit of
avioweave/cockpit, avioweave/cockpit-designer, avioweave/power-levers, avioweave/instrument-panel
and avioweave/materials. No bugs found in this repo during this pass.

## Verified (fresh clone, head e41faa0)
- `npm test`: 36 tests, all pass.
- Live Pages (`https://avioweave.github.io/power-levers/`) `test/browser-demo.mjs`: 45/45 checks
  pass, 0 console/page errors — Teach, mapping table, flaps-on-hat, game-controller fallback, trim
  direction picker, idle-chatter/busy-lever event-rate behavior.

## Cross-repo consumption
This repo has no three.js materials (confirmed against avioweave/materials' own
`docs/AUDIT.md` inventory: listed among the 9 public repos with zero material sites) and is not a
consumer or producer for cockpit / cockpit-designer / instrument-panel's layout or config formats —
it's an input-only WebHID/Gamepad library with its own self-contained demo. No cross-repo gap found
for this repo.
