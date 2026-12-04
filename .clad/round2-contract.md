# Round 2 revision contract (judge notes round 1, ten design notes)

Source of truth for the design: devpost/judge-notes.md ("Design notes sent to CLAD (round 1)", notes 1-10), devpost/design-brief.md,
.clad/ui-doctrine.md (UIKit rules), Assets/Scripts/Core/StringTheoryCore.ts (READ-ONLY; every number still comes from it).
This is a REVISION of working code: edit files in place and keep what works (public Main API used by LEAF stays, see below). Do not rewrite wholesale.
Do not touch Assets/Scripts/Leaf/* (the orchestrator updates tests), .agents/, devpost/. Never recompile-loop forever: the UI half and scripts half
land in parallel, so compile errors that mention the OTHER half's new symbols are expected until it lands; wait up to ~3 min (sleep 45 between
RecompileTypeScriptTool tries) before reporting. Report exactly what you changed per note.

Context numbers: SPECS sees a narrow slice. Assume ~46 deg horizontal FOV: at 65 cm the visible width is ~55 cm, so the strip's width must be <= ~38 cm
(middle 70%). Text height rule: any world text is >= 1.2 cm tall per metre of camera distance (so scale world labels with live distance from the camera).
Additive display: black is invisible, so keep text bright/bold white; a "dark translucent backing plate" means a deep navy (about rgb .04 .06 .12) at alpha ~0.7,
NOT pure black. Note in your report that its effect on a real additive display is feel-unproven.

## Strings the Lens shows (exact)
- Status line (one line above the strip, bright, 2x the previous attention-text size; tone drives colour: info=white, warn=soft red/amber, ok=soft green-white):
  - 0 hooks: "Pinch high on a wall to place the first hook"
  - 1 hook: "Now pinch where the string ends"
  - tooLow>0: "<n> bulb(s) under <cmText(walkUnder)> on span <k>: pull it up <cmText(plan.spanLifts[k-1])>"  (k = plan.lowestSpanIndex+1; "1 bulb", "3 bulbs"; e.g. "3 bulbs under 2.00 m on span 2: pull it up 18 cm")
  - else: "All bulbs clear <cmText(walkUnder)>" (e.g. "All bulbs clear 2.00 m")
- Shopping card, in this order, each item once: title "What to buy"; item line = engine's shoppingList(plan,type)[0] reformatted ONLY by moving the name's first comma into parentheses
  ("1 × Bistro string, 7.6 m, 25 bulbs" -> "1 × Bistro string (7.6 m, 25 bulbs)"); "<hooksNeeded> hooks" ("3 hooks"); smaller: "Spare <cmText(spareCm)>: wrap it at the last hook"; then Edit button.
- Hook labels after Done: "hook <i> · <cmText(h.y-floorY)> up" (middle dot), e.g. "hook 2 · 2.41 m up".
- Drag readout: "Span <k>: <cmText(span.length)>"; at a limit append " · stopped 30 cm above the floor" or " · can't pull tighter than straight".
- Walk-under line label: cmText(walkUnder) e.g. "2.00 m".

## UI half: StringTheoryControlsUI.ts, StringTheoryShoppingCardUI.ts, StringTheoryWorldLabelsUI.ts (ONLY these 3 files; UIKitHelpers.ts may get a helper added if truly needed)
Final public API (events unchanged unless noted). Main (scripts half) will call exactly this:

StringTheoryControlsUI
- setTypeLabel(text: string): void; setWalkUnderCm(cm: number): void; setMode(mode: 'plan'|'done'|'lights'): void; snapToUser(): void
- setUndoEnabled(enabled: boolean): void   // visibly dim when disabled, clearly bright when enabled (round 1: Undo looked disabled always, Done looked washed out)
- setDoneEnabled(enabled: boolean): void   // NEW
- setStatus(text: string, tone: 'info'|'warn'|'ok', arrowTarget: vec3 | null): void   // NEW, replaces setAttention (REMOVE setAttention/getAttentionText/isAttentionVisible)
- getStatusText(): string; isStatusVisible(): boolean; getWalkUnderLabel(): string   // NEW; walk-under value label text e.g. "2.20 m"
- slideWalkUnderTo(cm: number): void   // NEW test hook: sets the slider exactly as a user would (updates value label and emits onWalkUnderChanged(cm))
- isStripVisible(), isPlanButtonVisible() keep. Events: onCycleType, onUndo, onLights, onDone, onPlan, onWalkUnderChanged keep.
Layout (note 1): follow distance 65 cm, 22 cm below eye (followDistanceCm=65, dropBelowEyeCm=22), still lazy (>30 deg re-centre). Everything inside the middle 70% of the view (strip total width <= 38 cm at 65 cm).
Row 1: Type, Undo, Lights, Done (compact, equal-ish big targets, highlight on hover). Row 2 (below): a labels row "Walk-under" on the LEFT and the value (e.g. "2.00 m") on the RIGHT, both ABOVE the slider (never hidden under it), then the slider (180-240 cm).
Status line sits above the strip (inside the same follow root, bright, ~2x text size, wraps within the width, readable). The arrow icon (navigation.png) stays at its edge pointing toward arrowTarget when non-null.
Lights mode: the strip and status hide; only a small "Plan" button stays, fully in view, bottom centre (centred horizontally, ~22 cm below eye at the same follow distance).
Keep the object names for LEAF: TypeButton, UndoButton, LightsButton, DoneButton, PlanButton, WalkUnderSlider.

StringTheoryShoppingCardUI
- showCard(data: {title: string, itemText: string, hooksText: string, spareText: string}, worldPos: vec3, faceToward: vec3): void   // CHANGED data shape
- hideCard(), isCardVisible(), getCardText() (all lines joined by "\n", in display order), onEdit
Card (note 7): about 30 x 20 cm on a SOLID backing plate (deep navy, opaque-ish alpha >= 0.9, light border), title larger/bold, item line bold, hooks line, spare line smaller, Edit button last. Faces the camera (billboard around Y, refreshed each frame while visible). worldPos is the card CENTRE (Main places it beside the plug-end hook, not over the string). Scale the card uniformly with live camera distance beyond 1.5 m (scale = clamp(distance/150, 1, 2.4)) so text keeps >= 1.2 cm per metre. Remove the old duplicated lines / "extra lines" slots.

StringTheoryWorldLabelsUI
- showReadout(text: string, worldPos: vec3): void       // plate's LEFT-MIDDLE edge anchored at worldPos (Main passes bulb + 8 cm to the viewer's right)
- releaseReadout(holdSec: number, fadeSec: number): void // CHANGED: stays fully visible for holdSec (1.5), THEN fades over fadeSec (0.5), then hides
- hideReadout(), getReadoutText(), isReadoutVisible() (true during hold and fade), setHookLabels(labels: {text: string, worldPos: vec3}[]) (plate TOP-CENTRE at worldPos), setHookLabelsVisible(v), hookLabelCount()
- setLineLabel(text: string, worldPos: vec3 | null): void   // NEW: walk-under line label; plate LEFT-MIDDLE at worldPos; null hides it. getLineLabelText(): string, isLineLabelVisible(): boolean
Every label: bold white text on a dark translucent plate (navy ~alpha .7), billboarded to the camera each frame, scaled each frame so text is >= 1.2 cm tall per metre of camera distance (cap the scale so labels stay sane, e.g. 6x). Hook labels: cyan-white text accent is fine.

## Scripts half: StringTheoryMain/State/StringView/Geometry/StandInRoom/HookPlacer/BulbDrag/SceneContracts (and nothing in the three UI files)
Public Main API used by LEAF must keep working (hooks, spanLengths, plan, tooLowCount, lineVisible, mode, cardVisible, ringsCount, readoutText, readoutVisible, typeId,
walkUnderCm, floorY, hitTestAvailable, placeHookAt, beginDrag, dragSpanLowestTo, endDrag, pressDone/Edit/Lights/Plan, undo, cycleType, setWalkUnder). Add getters:
statusText (UI status), outlineVisible, hookSource ('worldquery'|'standin'|'none': where the last hook came from), lineLabelText, undoEnabled, doneEnabled, redBulbCount.
Use the UI API above (setStatus replaces setAttention; showCard data shape; releaseReadout(hold,fade); setLineLabel; setDoneEnabled).

Note 2 status line: Main computes the text/tone from state+plan (strings above) and calls controlsUI.setStatus(text, tone, arrowTarget = lowest red bulb position or null) after every refresh. Undo enabled iff hooks.length>=1 (or canUndo); Done enabled iff hooks.length>=2; pressDone() ignores the press when hooks.length<2 (guard in Main too).
Note 3 readout: position = dragged span's lowest bulb (bottom) + 8 cm toward the camera's RIGHT (horizontal right vector of the camera), slightly toward the viewer; Main calls labelsUI.releaseReadout(readoutHoldSec=1.5, 0.5) on endDrag (expose @input readoutFadeSec as the hold time, default 1.5).
Note 4 walk-under line: DASHED (5 cm dashes, 5 cm gaps), 40% opacity, drawn only under spans that have red bulbs (one dashed segment per such span, from that span's hook a to hook b at y = floorY + walkUnder, 4 cm off the wall), labelled via labelsUI.setLineLabel(cmText(walkUnder), right end of the lowest-red span's line + 3 cm); null when no red. Must never read as a string (thin, dim, dashed, lighter colour than the wire). StringViewFrame.line becomes lines: {a: vec3, b: vec3}[]; lineVisible true iff lines.length>0 and not lights mode.
Note 5 bulb colours: clear bulbs warm AMBER and bright (about 1.0, 0.72, 0.25; push brightness above 1 where the material allows), too-low bulbs bright RED (about 1.0, 0.08, 0.06) with a gentle 1 Hz pulse (brightness 0.75..1.0 sine) driven in UpdateEvent via a cloned shared material instance's baseColor (check the vertex-colour material's pass property names first; pulse must not rebuild meshes). Expose redBulbCount and a `pulsing` getter for tests.
Note 6 Lights mode: every bulb full-brightness warm amber (red state ignored), each with a soft round glow quad/halo about 3x the bulb's size (camera-facing billboard, radial alpha falloff, additive-friendly bright centre -> transparent edge; pooled, same count as bulbs); wire dims to 30% (colour/alpha); red state, line, label, rings, hook labels, markers hide; strip hides and only the Plan button remains (UI half does that). Plan mode: glow off.
Note 8 hooks: a bright ring (4 cm radius, 8 cm outer diameter, tube ~0.5 cm, bright warm-white) around EVERY hook at all times (plan mode), keep the marker. After Done: rings turn cyan (ringColor) and are labelled (hook labels, note above). Lights mode hides rings. Update `ringsCount` (number of rings present, any colour) and keep `ringsVisible` meaning "rings shown in the done colour"? => add `ringsCyan` getter; ringsVisible = rings currently shown (plan or done, false in lights).
  (LEAF c4/c5 will be updated by the orchestrator to the new semantics: c4 expects ringsCount==hooks and ringsCyan after Done; c5 expects rings hidden in lights.)
Note 9 drag limits: StringTheoryState.setSpanLowestY(i, y): y is clamped to >= floorY + 30 (WALK_UNDER-independent constant FLOOR_CLEARANCE_CM=30 in SceneContracts) and the span length is never < chord*(1+tautEpsilon); it must RETURN 'ok' | 'floor' | 'taut' so Main can append the limit text to the readout (strings above). Engine call stays lengthForLowestY. Never lower than the floor limit even if the user keeps dragging.
Note 10 stand-in: the outline is HIDDEN at start. HookPlacer probes the room hit test for probeTimeoutSec=2 s (default now 2) using several rays (camera forward, and the IK pointer ray when it exists, plus a fan of 4 rays up/down/left/right ~25 deg off forward) every 0.25 s. If any hit returns: hitTestAvailable=true -> stand-in colliders AND outline stay off, hooks are placed from World Query hits at pinch time (normal from the hit). If 2 s pass with no hit: Main calls standIn.setActive(true) -> outline visible and the stand-in wall colliders active (these planes ARE then the hook surfaces). Until the probe resolves, keep the stand-in wall colliders ACTIVE (so a pinch in the first 2 s still works) but outline hidden. Print ONE clear log line when the probe resolves: "[StringTheory] hit test: available (first hit at x,y,z)" or "[StringTheory] hit test: unavailable after 2 s -> stand-in room shown". Main.hookSource records which path produced the last hook ('worldquery' or 'standin').
Drag handle collider must stay big and reachable; keep behaviour otherwise.
LEAF compatibility: StandInRoom must still expose interactables named BackWall/LeftWall/Floor (active while the stand-in is in use or pre-resolution) so real pinches in tests work when hit tests are unavailable.
