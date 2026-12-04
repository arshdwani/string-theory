# Round 3 revision contract (judge notes "Round 2", five design notes)

Source: devpost/judge-notes.md, section "Round 2" (read "What I learned about the view" and the five notes), plus .clad/round2-contract.md and
.clad/ui-doctrine.md. Engine Assets/Scripts/Core/StringTheoryCore.ts is READ-ONLY; every number still comes from it. Edit in place; keep the Main
API LEAF uses. Do not touch Assets/Scripts/Leaf/*, .agents/, devpost/. Do not run LEAF or move the preview camera. Facts measured in the preview:
horizontal FOV is only ~31 deg (vertical ~50 deg in the portrait panel); the real back wall is at z about -503 cm; World Query works from the camera
(ray length now LAYOUT.maxRayCm = 1000).

## Note 1 Card comes to me  (scripts: Main.showCard; UI: ShoppingCardUI)
On Done the card appears about 100 cm in FRONT OF THE CAMERA (along the camera's horizontal forward), at eye level (card centre y = camera y - 4 cm),
shifted 12 cm to the camera's LEFT (card is ~30 cm wide: at 1 m the view is only ~56 cm wide, so keep it fully in view) and below the string's line of sight,
so it does not cover the bulbs and does not overlap the control strip (strip is 65 cm ahead, 22 cm below eye). It is placed ONCE (world-anchored, "stays put in the room"):
it must not follow the head after it appears; it still turns to face the camera (yaw billboard) every frame. Remove the old "below the plug-end hook" placement and the
distance scaling in ShoppingCardUI (scale stays 1; the card is now always ~1 m from the viewer). Its text must be at least as big as the strip's button text
(measured as world text height: card text font size via roleSize(role, 100 cm) must give a world height >= the strip's button label at 65 cm; use roleSize with the card's
real distance 100 so it is larger), plate stays solid navy 30 x 20 cm. showCard(data, worldPos, faceToward) signature unchanged (worldPos = card centre).

## Note 2 Hook labels under the rings  (UI: WorldLabelsUI; scripts: Main)
Each hook label is centred horizontally on its ring and its top edge is 10 cm below the ring centre (Main passes worldPos = ring centre - 10 cm in y, anchor "top" = top-centre, as now).
New: the label must be IN VIEW whenever its ring is. WorldLabelsUI therefore clamps each hook label sideways each frame: using the camera, if the plate's
left or right edge would fall outside the central ~92% of the view width, shift the plate toward the view centre along the camera's right vector just enough to fit
(never more than half the plate width, so it still reads as belonging to its ring). Use the real camera FOV from the Camera component (camera.fov is vertical; use aspect
to get horizontal) or worldSpaceToScreenSpace; do not hard-code 31 deg. Same clamp is fine for the readout/line label but not required.

## Note 3 Measure the real floor  (scripts: HookPlacer, Main, StandInRoom ok; UI: none except status text from Main)
At start HookPlacer hit-tests STRAIGHT DOWN from the camera position (ray from camera pos to camera pos - (0, 1000, 0)); repeat every 0.25 s for up to 2 s with the same session
as the other probes. First non-null hit whose normal is mostly up (normal.y > 0.7, or if normals are unavailable accept any hit below the camera) = the floor.
Expose: `floorHeightY: number | null`, `onFloorFound: PublicApi<number>`, `floorProbeFinished: boolean`. Log exactly ONE line when it resolves:
"[StringTheory] floor probe: floor at y=<y> (eye height <cam.y - y> cm; the old guess was 160 cm)" or
"[StringTheory] floor probe: no floor hit after 2 s (keeping the 160 cm guess)".
Main: when a floor is found call state.setFloorY(floor) and refresh() (walk-under line, "m up" labels, every height now measured from it); otherwise keep the guess and set
`floorAssumed = true`. Main getter `floorAssumed: boolean` (true only after the probe has finished without a floor, or while the probe is still running? => false while running, true after failure).
Status line: when floorAssumed, append " (floor assumed)" to EVERY status text (e.g. "All bulbs clear 2.00 m (floor assumed)"), tone unchanged.
Stand-in planes keep floor y = -eyeHeight (they are only used when hits fail, i.e. when the floor is assumed anyway). Main.floorY returns the measured floor when known.
Also expose Main getter `measuredFloorY: number | null`.

## Note 4 Lights brighter  (scripts: StringView)
Lights mode: halo about FOUR times the bulb's size (was 3x) and TWICE as bright (alpha/brightness x2, clamp to 1; make the core opaque-bright and the falloff wider);
bulbs fully saturated amber (about 1.0, 0.62, 0.0) boosted brightness (already 1.3) in Lights mode only; Plan mode colours stay (amber 1,0.72,0.25 / red). Wire stays 30%.
Keep glowCount == bulbCount in Lights mode, 0 otherwise.

## Note 5 Clear button states + dashed line  (UI: ControlsUI; scripts: StringView)
Buttons: DISABLED buttons at 40% opacity (whole button incl. label), ENABLED at full white/full opacity: apply an explicit alpha 0.4 to the disabled button's face and label
(do not rely on the theme's inactive look), full 1.0 when enabled. Undo disabled until a hook exists; Done disabled until two hooks (unchanged logic from Main).
Dashed walk-under line: 60% opacity (was 40%) and 2 cm thick (tube radius 1.0 cm; keep 5 cm dashes, 5 cm gaps), still pale, still clearly not a string.
Getters for tests: ControlsUI `isUndoEnabled()`, `isDoneEnabled()`, `getUndoAlpha()`, `getDoneAlpha()` (0.4 or 1); StringView `dashOpacity` (0.6) and `dashRadiusCm` (1).
