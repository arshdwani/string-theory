# String Theory

**See exactly how your string lights will hang before you climb the ladder.**

A SPECS Lens for Learn AR with SPECS (Round 2). It was planned with the Devpost `plan-lens` skill and built by Snap's
CLAD agents through the Lens Studio MCP. Each done criterion has a LEAF scenario, and all eight scenarios pass in Lens
Studio's preview.

![String Theory in Lights mode: glowing bulbs hanging across the Sunlit Room in Lens Studio's SPECS preview](docs/01-lights.png)

**Demo video (2:25):** https://youtu.be/KOZ2f4t7Soc

## What it does

A string of lights never hangs straight. Between two hooks it falls into a curve called a catenary, and nobody can
picture that curve. So people buy the wrong length, the lowest bulbs end up at head height, and they go back up the
ladder to move the hooks.

- **Pinch two spots high on a wall.** A hook appears at each one, and the string droops between them at real size in
  its true shape, with every bulb where it will actually hang.
- **Check the walk-under line.** Any bulb whose bottom would sit under the walk-under line (2.00 m by default, adjustable from
  1.80 to 2.40 m) turns red. On SPECS, World Query finds the floor. The preview's room returns walls but no
  floor, so there the Lens assumes a 160 cm eye height and says "(floor assumed)" on screen. The status line says how many bulbs are too low, on which span, and how far to lift it.
- **Walk under it.** Stand under the string and the bulb above you says "clears your head by 37 cm", or "hits your
  head". It measures from your eyes, so it needs no floor and always uses your own height.
- **Pull the belly up.** Pinch the lowest bulb and drag. The hooks stay where they are: that span uses less string and
  hangs tighter, and a readout next to your hand shows its length.
- **Keep going.** Each extra hook carries the string further, for example around a corner. Bistro, cafe and fairy
  strings change the bulb spacing and how far each bulb hangs.
- **Done.** A card lists what to buy: whole strings, the spare to wrap at the last hook, and the hooks. A labelled
  ring stays on the wall where each hook goes.
- **Lights.** Everything else hides and only the glowing bulbs stay. SPECS has an additive display, so light is what
  it draws best.

| | |
|---|---|
| ![Two hooks, true catenary](docs/03-hooks.png) | ![Bulbs under the walk-under line turn red](docs/04-red.png) |
| ![Grab the belly and lift it](docs/05-grab.png) | ![Walk under it: the head check](docs/06-head.png) |
| ![Done: what to buy](docs/08-done.png) | ![Before and after judging](docs/11-before-after.png) |

## Try it in Lens Studio

1. Open `StringTheory.esproj` in Lens Studio 5.25 or later.
2. In the Preview panel choose **SPECS**, then **Interactive Preview** and the **Sunlit Room**.
3. Click two spots high on a wall; a click is a pinch. Use WASD to walk, Q and E to go down and up, and right-drag to
   look around.
4. Drag the lowest bulb down until bulbs turn red, then drag it back up.
5. Press **Done**, then **Lights**.

## How it was made

| Step | Tool | Output |
|---|---|---|
| Plan | Devpost skill pack, `plan-lens` (interview in Claude Code, inside this project) | [`devpost/design-brief.md`](devpost/design-brief.md), approved, with five done criteria |
| Build | Snap's CLAD plugin (`ls-clad`) through the Lens Studio MCP | Scene, scripts, UI, sounds, from the brief's hand-off prompt in a fresh chat |
| Test | LEAF, one scenario per done criterion | [`Assets/Scripts/Leaf/`](Assets/Scripts/Leaf/), run in the preview |
| Judge | The brief's "After the build" checklist, then hand-testing with the mouse | [`devpost/judge-notes.md`](devpost/judge-notes.md): what I saw and the design notes I sent back to CLAD |

CLAD ran its step agents in order: init → plan → assets → sounds → icons → scripts → UI → scene bootstrap → static
audit → LEAF → runtime audit. Later fixes came from design notes and hand-testing, and the same CLAD session made them.
In that session the main agent often edited the scripts directly, then recompiled and re-ran LEAF through the MCP.

### The maths

[`Assets/Scripts/Core/StringTheoryCore.ts`](Assets/Scripts/Core/StringTheoryCore.ts) is plain TypeScript with no Lens
Studio dependency, so the same file runs in the Lens and under Node's test runner. I wrote and tested it before the build, and
the brief told CLAD to read every string number from it and leave it unchanged.

Why it matters: on a 2.8 m span, 5 cm of extra string drops the middle 10 cm, and 20 cm of extra string drops it
30 cm.

- **Shape.** For a span with horizontal distance `h`, height difference `v` and string length `L`, it solves
  `sinh(z)/z = √(L² − v²)/h` for `z`. Then `a = h/(2z)`, and the lowest point is at `x₀ = h/2 − a·atanh(v/L)`.
- **Heights.** It uses `cosh p − cosh q = 2·sinh((p+q)/2)·sinh((p−q)/2)`, so nearly taut strings stay exact.
- **Bulbs.** Bulbs are placed by arc length and carried across hooks, so the spacing along the wire is exact.
  Positions come from inverting the arc length with Newton's method plus bisection.
- **Dragging.** Dragging the belly solves, by bisection, for the string length that puts the lowest point where your
  hand is.
- **Clearance.** The check uses the bottom of each bulb. The fix lifts a span by its lowest point plus one bulb drop,
  which clears every bulb on it.

```bash
node --test tests/core.test.ts   # Node 24 or later; 15 tests
```

## Project layout

- `Assets/Scripts/Core/StringTheoryCore.ts`: the engine (catenary, bulbs, clearance, shopping list)
- `Assets/Scripts/StringTheory*.ts`: the Lens (hooks, string view, bulb drag, controls, card, labels, audio)
- `Assets/Scripts/Leaf/`: LEAF scenarios, one per done criterion
- `devpost/`: design brief and judging notes
- `.agents/skills/plan-lens/`: the Devpost skill pack used for planning
- `tests/`: Node tests for the engine

## License

The code in `Assets/Scripts/` and `tests/` is MIT licensed. The packages in `Packages/` (Spectacles Interaction Kit,
UI Kit, LEAF and others) and the skill pack keep their own licenses.
