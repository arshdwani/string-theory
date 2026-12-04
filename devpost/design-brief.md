---
status: approved
---

# Design brief: String Theory

## The one spatial moment
It's evening in my living room. I'm standing on the floor holding the box of bistro lights, with no ladder yet. I pinch the spot above the window where the first hook should go, then the far corner, and a warm string of bulbs droops between the two points at real size, sagging exactly the way the real string will, with each bulb where it will actually hang. I walk underneath it, and the bulbs that would brush my head glow red. I pinch the lowest bulb and pull the string up until they turn warm again. When I press Done, a card says what to buy, and small rings stay on the wall where each hook goes. Then I climb the ladder once.

## Why it belongs on glasses
- Uses: shares your view (the hooks go where I'm actually looking and pointing on my own walls, and the walk-under line is measured from my real floor, so the check is about my room, not a diagram); draws in the world (a real-size string hung in my own room); leaves your body free (hands hold the box, I walk underneath the string to check clearance).
- Why it's better than the phone or laptop version: nobody can picture how much a string sags. A string of lights hangs in a curve called a catenary, and its sag depends on the string's length and where the hooks are. So people buy the wrong length, put hooks in the wrong place, find the lowest bulbs at head height, and climb the ladder again and again. A phone can draw a curve, but only glasses can hang it across my actual wall at the height my head actually is, so I can walk under it. Falls are a real cost: the US Consumer Product Safety Commission counts about 160 holiday-decorating injuries a day in the season, nearly half of them falls. The goal is to plan from the floor and climb the ladder once.

## Product or overlay
- Type: overlay. It plans a real string of lights on real walls.
- What the real version would sense: real walls, ceilings or beams, found by a World Query hit test along the hand ray. A hook goes where the hit test lands.
- Stand-in for the preview: first try the same World Query hit test against the simulated surfaces of the Interactive Preview **Sunlit Room**, a living room about the size I pictured. If hit tests return nothing in the preview, the stand-in is a real-size room corner: two walls meeting at 90°, each 400 cm wide and 260 cm high, a 120 cm wide window on one wall, and a floor. It's drawn as faint light outlines so it's obvious it's a stand-in. Either way, hooks snap to whichever surface the ray hits, and the floor height comes from the same room, so head height and the walk-under line are measured from the real (or stand-in) floor.

## Where things live
- Where the user is looking during the main task: up at the wall near the ceiling line while placing hooks, then at the string from below or from 2 to 3 m back. Standing back 2 to 3 m is the intended way to judge the whole string: a string at 240 cm sits only about 15° above eye level, and a 400 cm span fits in view.
- Hooks: on the wall, ceiling or beam surface where the pinch ray hits.
- String and bulbs: hang between the hooks at real size, in the shape from the catenary engine (see Build notes). The whole run is one string path from the plug end at the first hook to the last hook. Adding a third hook carries the string on around the corner. Bulbs are spaced along the wire per string type and hang below it (bistro bulbs about 9 cm under the wire).
- String types (cycled by a button): bistro (7.6 m, 25 bulbs), cafe (14.6 m, 15 bulbs) and fairy lights (10 m, 100 LEDs). The Lens reads every string number from the engine's `STRING_TYPES` table: length, bulb spacing, first-bulb offset, how far bulbs hang under the wire (bistro about 9 cm, cafe 14 cm, fairy LEDs 0.5 cm) and the end-to-end limit. Don't hard-code them.
- Controls strip: a slim strip about 55 cm in front of me and 20 cm below eye level, where my hands already are. It follows lazily: it stays put while I look around and catches up when I turn away by more than about 30°. It holds big buttons for string type, Undo, Lights and Done, plus the walk-under slider.
- Length readout: on the string itself, just under the bulb I'm dragging.
- Walk-under line: a faint horizontal line at the walk-under height (200 cm above the floor by default, so a 190 cm tall guest clears it with 10 cm to spare).
- Attention arrow and text: a small arrow on the edge of the strip pointing toward the lowest red bulb, with one line of text like "2 bulbs under 2.0 m, span 2".
- Shopping card: appears about 1 m in front of me at eye height near the plug-end hook, turned to face me.
- Hook rings: a small ring on the wall where each hook goes, labelled like "hook 2, 2.41 m up".

## Hands and input
- Place a hook: pinch with the hand ray on a wall, ceiling or beam (or the stand-in walls).
- Change a span's slack: pinch and drag the lowest bulb of a span. The hooks don't move. Dragging up makes that span use less string so it hangs tighter, and dragging down gives it more. If a span would need less string than the straight line between its hooks, the drag stops at nearly taut.
- String type: button that cycles bistro, cafe and fairy lights.
- Undo: button that removes the last action.
- Walk-under height: one small slider, 180 to 240 cm.
- Done: button that shows the shopping card and hook rings.
- Edit: button on the shopping card that closes it and goes back to planning.
- Lights: button that hides everything except the glowing bulbs. The strip shrinks to a single small Plan button, which brings the controls back.
- Targets are big and highlight when aimed at.
- Voice: none.

## When things show
- Length readout: shows only while dragging and fades 1.5 s after I let go.
- Walk-under line: appears only while some bulb is under it.
- Red bulbs: a bulb turns red when the bottom of the bulb, not just the wire, is below the walk-under line, and turns back to warm when it clears.
- Attention arrow and text: shows while any bulb is red and goes away once nothing is red.
- Shopping card: appears when I press Done and stays until I press Edit.
- Hook rings: appear when I press Done.
- Lights mode: hides the strip, card, line and rings, leaving only the lit bulbs and a small Plan button.
- If something needs attention out of view: when a bulb first turns red, a soft low chime plays, and the arrow on the strip points toward the lowest red bulb.

## Done criteria
Each one can be checked in Lens Studio's preview.
1. Pinching two points on the walls places two hooks and draws a sagging string between them. By default its lowest point dips 8% of the span below the lower hook, with bistro bulbs every 30.5 cm along the wire.
2. Dragging the lowest bulb of a span down by about 20 cm makes that span longer. The readout under the bulb shows the new length, and releasing keeps the new shape.
3. When a span hangs low enough that any bulb bottom is under the 2.0 m line, those bulbs turn red, the faint line appears, and the strip shows how many bulbs are under the line and which span. Dragging that span back up until all bulbs clear turns them warm again and hides the line.
4. Pressing Done shows a card with the number of strings, the spare length and the number of hooks, matching what the engine's `planRun` returns for the hooks placed, and leaves a labelled ring at each hook.
5. Pressing Lights hides the strip, card, line and rings and leaves only the lit bulbs. Pressing Plan brings the controls back.

## Out of scope
- Moving hooks after placing them (use Undo and place again).
- Remembering a plan between sessions or anchoring it to the room permanently.
- Recognizing real hooks, outlets or windows.
- Sharing a plan with another person.
- Live store prices or links.

## Risks and open questions
- **The catenary engine is in place** at `Assets/Scripts/Core/StringTheoryCore.ts` (it exports `STRING_TYPES`, `planRun` and the span solvers). Done criteria 1 and 4 depend on it.
- **World Query hit tests in the preview are unconfirmed.** It isn't known whether hit tests return the Sunlit Room's simulated surfaces. CLAD should check this early and fall back to the outlined 400 × 260 cm room corner if they don't.
- **Neck comfort.** Placing hooks near the ceiling means looking up. The brief relies on standing back 2 to 3 m to judge the string. Comfort over time is feel unproven.
- **Real hand-ray precision on a far wall.** Pinching a spot near the ceiling 2 to 3 m away with a real hand ray may be shakier than with a mouse. This is feel unproven.
- **Undefined numbers, given defaults:** the third and later hooks continue the same string path in pinch order (default); a new span starts at 8% sag (default); the chime plays once each time the red count goes from zero to more than zero (default).

## Build notes for CLAD
- Build for SPECS so it runs and can be demonstrated in Lens Studio's preview. No SPECS device is available.
- Use Spectacles Interaction Kit (SIK) and UI Kit for all interactions, so they work with the mouse in Interactive Preview and with LEAF.
- Build any stand-in exactly as described above, and keep it obvious in the scene.
- Use real-world scale in centimeters. Keep content inside the user's view during the main task.
- The display is additive: black renders as transparent. Don't rely on black or very dark content to be seen; keep text light and readable from where the user stands.
- Get the basic flow working first, then add detail.
- Write LEAF scenarios for each done criterion, run them in preview, and report which pass. Say which criteria have no test.
- Don't record, identify, or follow people.
- Use the provided catenary engine, `Assets/Scripts/Core/StringTheoryCore.ts` (plain TypeScript, already unit-tested in Node), for every string shape, span length, string type's numbers (`STRING_TYPES`) and the Done card's numbers (`planRun`). Don't write a separate approximation.

## After the build: judge it
This part is for you, after CLAD finishes.

1. **Does it work?** Ask your agent which LEAF tests passed and which done criteria have no test.
2. **Walk around it.** Open the preview in Interactive Preview. Use WASD to move, Q and E to go down and up, and right-drag (or hold Shift) to look around. Clicking acts as a pinch. Stand where a user would and look at the task.
3. **Ask the three questions.**
   - Does it use what I'm looking at?
   - Does it put something in my space, where it belongs?
   - Does it free my hands or let me keep my eyes up?
   - Would it be just as good on a phone? If so, what would make it need the glasses?
4. **Check comfort.**
   - Everything I need is in view while I do the task. Nothing sits at the edges, behind me, or stuck to my face.
   - Every control is within reach of someone standing there.
   - Text reads easily from where I stand. No dark UI disappearing.
   - Things show when needed and get out of the way.
5. **Label what you know.** Write "logic proven" next to anything the tests and preview show working, and "feel unproven" next to anything only real glasses could tell you (comfort over time, real hand tracking, real recognition).
6. **Fix with design notes, not code.** Tell your agent what to change in design terms, for example: "Move the step card 15 cm lower and next to the pan. Make the Next button twice as big. Re-run the tests." If a fix takes under a minute, like nudging a panel, do it yourself in the scene.
7. **Submit.** Record a video under 3 minutes of your Lens in the preview, public on YouTube. Make your repo public with your Lens Studio project and this `devpost/` folder. Details are on the hackathon site: https://learn-specs.devpost.com/resources
