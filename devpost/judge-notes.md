# Judging the build (the brief's "After the build" step)

## Round 1 (2026-12-01)

**Does it work?** CLAD ran one LEAF scenario per done criterion in the preview. All five pass:

| Done criterion | LEAF scenario | Result |
|---|---|---|
| 1. Two hooks: 8% sag, bulbs every 30.5 cm | `c1-hooks-and-default-sag` | pass (281.4 cm span, 22.5 cm dip) |
| 2. Drag the lowest bulb down: span lengthens, readout | `c2-drag-lowest-bulb` | pass (bulb down 16 cm, span 203.4 → 213.1 cm) |
| 3. Bulbs under the walk-under line turn red; lifting clears | `c3-clearance-red-bulbs` | pass |
| 4. Done card matches the engine; rings at the hooks | `c4-done-card-matches-planrun` | pass |
| 5. Lights hides everything but bulbs; Plan restores | `c5-lights-and-plan` | pass |

No test yet: the string-type button, Undo, the walk-under slider.

**Walk around it.** I walked the whole flow in Interactive Preview (Sunlit Room) and captured each step.

- **It uses what I'm looking at.** Yes. Hooks land on the wall I point at, and the string hangs from them.
- **It puts something in my space, where it belongs.** Yes. The string hangs at real size, and from 4 m back the
  whole run reads like a real string of lights.
- **It lets me keep my eyes up and my hands free.** Yes. You point, pinch and walk; there is nothing to hold.
- **Would it be as good on a phone?** No. You can't walk under a phone to see whether your head clears.

**Comfort check: what failed**
1. **The control strip doesn't fit the view.** SPECS sees a narrow slice of the room. At 55 cm the strip is wider
   than the view, so Type and Done are cut off at the edges. The slider's labels are hidden under the slider.
2. **Text vanishes on light walls.** The drag readout ("Span 2: 3.20 m"), the hook labels and the card are thin
   white text with no backing. Over a white poster or light wood they can't be read.
3. **The red state isn't explained.** The strip should say how many bulbs are too low and on which span, but that
   line never shows. The red walk-under line is solid and thin, so it reads as a second, taut string.
4. **Lights looks the same as Plan.** The bulbs keep the same flat salmon colour, with no glow. Light is what an
   additive display draws best, and this is the moment to show it.
5. **The shopping card repeats itself** (string line and hooks twice), has no hierarchy, and covers the string.
6. Hooks are tiny and hard to see. Nothing stops a bulb being dragged below the floor. The drag readout fades the
   moment you let go (the brief says it holds 1.5 s). The stand-in outline sits about 20 cm off the room's real
   corner.

**Design notes sent to CLAD (round 1)**
1. **Strip fits the view.** Everything on the strip (buttons, slider, labels) sits inside the middle 70% of the view
   when looking straight ahead, with nothing clipped. Move it to 65 cm away and 22 cm below eye level, and make it
   compact: Type, Undo, Lights and Done in one row, the walk-under slider below with "Walk-under" on the left and
   the value on the right, both above the slider. Undo looks enabled once a hook exists. Done looks enabled once two
   hooks exist.
2. **One status line above the strip**, bright, twice the current text size:
   - no hooks: "Pinch high on a wall to place the first hook"
   - one hook: "Now pinch where the string ends"
   - bulbs too low: "3 bulbs under 2.00 m on span 2: pull it up 18 cm"
   - all clear: "All bulbs clear 2.00 m"
3. **Readable text everywhere.** Every text in the room (drag readout, hook labels, card) sits on a dark translucent
   backing plate with bold white text, at least 1.2 cm tall per metre of distance. The drag readout sits 8 cm to the
   right of the dragged bulb, holds 1.5 s after release, then fades.
4. **Walk-under line.** A dashed line (5 cm dashes), 40% opacity, only under spans with red bulbs, labelled
   "2.00 m" at its right end. It must never look like a string.
5. **Bulb colours.** Clear bulbs are warm amber and bright. Bulbs that are too low are bright red with a gentle 1 Hz
   pulse.
6. **Lights mode looks lit.** Every bulb is warm amber at full brightness with a soft round glow about three times
   the bulb's size. The wire dims to 30%. The red state, the line, the rings and the labels hide. One small "Plan"
   button stays fully in view, bottom centre.
7. **Shopping card.** Write each item once, in this order:
   - the title, "What to buy"
   - "1 × Bistro string (7.6 m, 25 bulbs)"
   - "3 hooks"
   - smaller: "Spare 3.93 m: wrap it at the last hook"
   - then Edit

   Make it about 30 × 20 cm on a solid backing, beside the plug-end hook rather than over the string, facing me.
8. **Hooks you can see.** A 4 cm bright ring around each hook. After Done, the rings turn cyan and are labelled on a
   backing plate, for example "hook 2 · 2.41 m up".
9. **Drag limits.** The lowest point stops 30 cm above the floor, and the string can't be pulled tighter than
   straight. At either limit the readout says so.
10. **Stand-in outline.** Show it only if the room's hit test finds no surface in the first 2 s. When hits work in
    the Sunlit Room, hide it.

Then re-run all five LEAF scenarios. Change a test only where the visible design changed, and never to make it weaker.

## Round 2 (2026-12-01)

**Does it work?** CLAD made all ten changes. LEAF is now 7 of 7: the five done criteria plus two new scenarios, the
walk-under slider (`c6`) and Undo (`c7`). In the Sunlit Room, hooks are placed by a World Query hit on the room's real
walls ("hook 1 placed via worldquery at -69.9, 104.9, -503.3"), so the stand-in outline now stays hidden.

**What I saw.** The string reads as real lights: warm amber bulbs and a gentle sag. When bulbs are too low they pulse
red, and the status line says "5 bulbs under 2.00 m on span 1: pull it up 24 cm". Lights mode now glows. The strip
fits the view.

**What I learned about the view.** The preview's view is only about 31° wide. A 2.5 m span fits in view from about
5 m back; closer than that, you turn your head along the string. That matches how you'd check real lights, but it
means anything I want read from across the room has to come to me rather than stay on the far wall.

**What still fails**
1. From 5 m the Done card is unreadable, because it sits on the far wall.
2. Hook labels sit beside their rings and get clipped at the edge of the view.
3. The floor is assumed to be 160 cm below my eyes rather than measured. Every height ("2.00 m", "2.40 m up")
   depends on it.
4. Lights mode glows, but only faintly on a light wall.
5. The disabled Undo and Done buttons look the same as the enabled ones. The dashed line is faint on a light wall.

**Design notes sent to CLAD (round 2)**
1. **Card comes to me.** On Done, the card appears about 1 m in front of me at eye level, to the lower left of the
   string so it doesn't cover the bulbs. It then stays put in the room. Its text is at least as big as the strip's.
2. **Hook labels under the rings.** Centre each label 10 cm below its ring, so it is in view whenever the ring is.
3. **Measure the real floor.** At start, hit-test straight down. If it finds a floor, measure the walk-under line
   and every "m up" label from it. If not, keep the 160 cm guess and add "(floor assumed)" to the status line.
4. **Lights brighter.** Make the halo about four times the bulb and twice as bright, with fully saturated amber
   bulbs, so the change from Plan is obvious even on a light wall.
5. **Clear button states.** Disabled buttons at 40% opacity, enabled ones at full white. Make the dashed line 60%
   opacity and 2 cm thick.

## Round 3: trying it by hand (2026-12-01)

All seven LEAF scenarios passed, so I tried the Lens the way a judge would: with the mouse, in Interactive Preview.
Three things broke that no test had caught.

1. **Hooks landed in the middle of the view, not where I pinched.** The hook is placed when the pinch ends, and by
   then no input is "triggering", so the code took the first input in the list, whose ray points straight ahead. The
   preview's hit test also pulled hits toward the centre of the view. CLAD now remembers the pinching ray and
   intersects it with the wall the hit test found. A tap a quarter of the way across now lands a quarter of the way
   across.
2. **Pressing a button also dropped a hook on the wall behind it.** A pinch that starts over a button now counts as a
   button press only.
3. **The belly couldn't be grabbed with the mouse.** The drag handle never received the mouse ray, even from 2 m. The
   LEAF drag test passed only because it grabs the handle by its ID. I asked for a forgiving grab target, at least
   about 4° across, with a ring on the lowest bulb while it's hovered, and for a test that drags through the same path
   a mouse uses.

**Lesson:** LEAF proves the logic. Only a hand on the controls proves the interaction.

## Round 4: design notes after a judge-style review (2026-12-01)

I had a reviewer score the build against the hackathon criteria. The biggest point: "walk under it" was a fixed line
that didn't react to me. My own brief's moment is "the bulbs that would brush my head glow red", so:

1. **Your head, live.** When I stand under a span, meaning my eyes are within 40 cm sideways of the line between its
   hooks, the bulb nearest above my head shows a small label underneath:
   - "clears your head by 14 cm", in amber
   - "hits your head", in red, with the chime

   It measures from the top of my head (eye height + 11 cm), so it needs no floor. It updates as I walk, and hides
   when I step out from under the string. Q and E (lower and raise the eye in the preview) stand in for a taller or
   shorter person.
2. **Hook labels above the rings.** Below the rings they overlapped the first bulb.
3. **Done card on a solid plate.** It's still see-through over the posters in the preview.
4. **Slider you can see.** The walk-under slider needs a visible track as well as the thumb.
5. **Status line on a plate,** so it reads over the posters and the wood.
