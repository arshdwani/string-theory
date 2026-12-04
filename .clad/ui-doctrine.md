# StringTheory UI doctrine (shared by all 3 UI module agents) — READ FULLY FIRST

Project: .
Lens Studio 5.25.0.26111423 · UIKit 4.0.0 · InteractionKit 4.0.0 · Motion 4.0.0 (IK prefab in scene).
Contract: specs-build-ui `references/uikit-4.0.md` (UIKit 4.0). Package sources (read-only) under
`Cache/TypeScript/Src/Packages/{UIKit.lspkg,InteractionKit.lspkg}` — confirm any symbol not listed here there.

## Ownership
- You write exactly ONE file (your module). Do NOT touch any other file in Assets/Scripts/ (the scripts step
  owns StringTheoryMain/State/Geometry/... concurrently). Do not edit UIKitHelpers.ts — if you need a helper,
  put a private function in your own module.
- Do NOT recompile; the parent recompiles once over all modules. (You may Read installed declarations.)

## Helper (version-gated, copied): `Assets/Scripts/UIKitHelpers.ts`
Import from `"./UIKitHelpers"`. It passed the gate (stamped UIKit 4.0.0 / IK 4.0.0 / LS 5.25). Exports:
`UI_THEME, PANEL_CONTENT_Z_LIFT, LAYOUT_Z_LIFT, CONTENT_Z_OFFSET, DYNAMIC_TEXT_Z_OFFSET, roleSize(role, distanceCm),
applyTextRole(t, role, distanceCm), rgba, obj(parent,name,pos?) (layer-inheriting), liftInZ, contentHost(parent,name?),
flexRow/flexColumn(parent,w,h,{gap,padX,padY,justify,align}), flexChild(parent,{w,h,grow,alignSelf},builder),
contentOn, addRowText, addColumnText, addButtonLabel, dynamicText(parent,value,role,w,h,color?) -> Text,
makeCardRect, tintRoundedRect, makeFixedFrame(host) -> Frame, fitElementCollider,
addButton(parent,label,w,h,onClick,{role,variant:{shape,style},leadingIcon,align,padX}) -> {button, content},
addIconButton(...)`, plus re-exports `FlexAlign, FlexAlignSelf, FlexDirection, FlexJustify, FlexItem, FlexLayout,
Button, Frame, ElementContent, addContentToElement, RoundedRectangle`.
Read the helper's doc comments for the function you use (they encode the traps). Key ones:
- `roleSize(role, distanceCm)` scales the type with authored distance. Pass the panel's real distance
  (strip 55, card 100, world labels: live camera distance). Never raw `t.size = N` / `ec.textSize = N`.
- `addButton` names the object `Btn-<label>` — RENAME it immediately: `res.button.getSceneObject().name = "UndoButton"`.
- Every FlexLayout child must be registered via addItems (the helpers do it). FlexItem lives on the ElementContent host.
- Live-changing text (labels you set from setters) = `dynamicText` raw Text, update with `t.text = ...`.
  Button faces: change label via the returned `content.text = "..."` (ElementContent setter exists).
- Do NOT use `CARD_COLOR` / dark fills (additive display: dark = invisible; brief forbids dark/black fills).
  If you need an inner plate use `makeCardRect(..., {color: new vec4(0.75,0.85,0.9,0.10)})` (pale, low alpha) or none.

## UIKit rules that bind every module (from uikit-4.0.md)
1. Layout = Flex only (helpers). localPosition only for +Z depth offsets.
2. Depth: panel content under `contentHost(frame.content)` (+0.6 cm). Give that content host a Canvas:
   `import {CanvasController} from "UIKit.lspkg/Scripts/Utility/CanvasController"`;
   `new CanvasController(contentRoot).ensure(new vec2(innerW, innerH))`. Helpers add the per-layer +Z lifts.
3. Init: `setVariant({theme:"System3", shape, style})` BEFORE `initialize()` (addButton does it). Wire Element
   events (`onTriggerUp`, `onValueChange`) right after creation; never from a deferred UpdateEvent retry.
4. Frame is async: set `innerSize` (and `margin`) inside `frame.onInitialized.add(...)`. Use `makeFixedFrame(host)`
   (non-grabbable). Keep host scale 1. Content parent = `frame.content` (valid right after createComponent).
5. Text size is a font number (helpers' roleSize), not cm.
6. Flex cross-axis: helpers default `align: Stretch`.
7. Hide a panel by toggling ONE host that carries both Frame and content: create a runtime child
   `<X>Panel` under the scene root and put the Frame on it; toggle `panel.enabled`. NEVER disable the
   scene root that carries your ScriptComponent (your UpdateEvent would stop).
8. Children via helper `obj()` / `createChildSceneObjectWithParentLayer` (layer inheritance).
9. Theme System3 only; Button styles Primary | Secondary | Ghost | Prism | PrismGhost; shapes Rectangle | Capsule | Round.
   Do NOT call ThemeService.setTheme (System3 is the fallback default).
10. Icons: ONLY the paths below, loaded with `requireAsset` INSIDE onAwake (never module top level),
    wrapped in try/catch -> null -> text-only fallback. Relative from Assets/Scripts: `"../Icons/<name>.png"`.

## Lifecycle / API pattern (all modules)
```ts
import Event, {PublicApi} from "InteractionKit.lspkg/Utils/Event"
import WorldCameraFinderProvider from "InteractionKit.lspkg/Providers/CameraProvider/WorldCameraFinderProvider"
@component
export class X extends BaseScriptComponent {
  private cycleTypeEvent = new Event<void>()
  public get onCycleType(): PublicApi<void> { return this.cycleTypeEvent.publicApi() }
  onAwake() { /* load icons; createEvent("OnStartEvent").bind(() => this.build()); UpdateEvent for follow/fades */ }
}
```
- Build the UI in OnStartEvent (IK/UIKit subscriptions bind in OnStart). Public setters may be called by Main
  BEFORE your build ran (Main also starts in OnStart): every setter must STORE state and apply it if built,
  and `build()` must apply stored state at the end. Getters return stored state. Never throw from a setter.
- Camera: `WorldCameraFinderProvider.getInstance()` -> `.getTransform()`, `.getWorldPosition()`, `.forward()`
  (camera looks down -Z; `forward()` already gives the look direction — verify in BaseWorldCameraProvider.ts).
  Resolve lazily (in OnStart/Update), guard null.
- Facing: a panel's front is local +Z. To face the user: `rot = quat.lookAt(camPos.sub(panelPos).normalize(), vec3.up())`.
- Runtime is radians. Scene roots are authored by the bootstrap step at scene root; your ScriptComponent is
  attached on your FIRST listed root. Fail closed (print + return) when a required root is missing.
- `@input` numeric exposure with a guard: a serialized-unset numeric arrives as 0 -> treat `<= 0` as default.
- Log one line on build: `print("[<Class>] built")`.

## Theme / look
style: clean, softly glowing; palette warm amber-white, soft warning red, pale cool-white, light grey-cyan;
mood calm/practical. Text light (raw Text color `new vec4(1.0, 0.95, 0.86, 1)` warm-white; warning text
`new vec4(1.0, 0.55, 0.5, 1)` soft red; secondary `new vec4(0.80, 0.90, 0.95, 1)` grey-cyan). No dark/black fills.
Big targets: buttons >= 3 cm tall at 55 cm; hover highlight comes from the UIKit Button theme (do not disable).

## Icons (from .clad/steps/icon.json, verified on disk)
autorenew `Assets/Icons/autorenew.png` (type cycle) · lightbulb `Assets/Icons/lightbulb.png` (Lights) ·
check_circle `Assets/Icons/check_circle.png` (Done) · edit `Assets/Icons/edit.png` (Edit) ·
tune `Assets/Icons/tune.png` (Plan) · height `Assets/Icons/height.png` (walk-under) ·
navigation `Assets/Icons/navigation.png` (attention arrow; glyph points UP = local +Y) ·
shopping_cart `Assets/Icons/shopping_cart.png` (card title).
**undo FAILED — Undo button is TEXT-ONLY. Never requireAsset Icons/undo.png.**

## Stable scene-object names (LEAF presses these by name — must be exact & unique)
TypeButton, UndoButton, LightsButton, DoneButton, WalkUnderSlider, PlanButton (ControlsUI);
EditButton (ShoppingCardUI). Panels: StripPanel, PlanPanel, CardPanel, AttentionRow, AttentionArrow.

## Verification you do (no compile)
Re-read your file once: every declared public method/event present with the exact signature; no top-level
requireAsset; no `System2`; no dark fills; names above set. Return a fragment:
{path, class_name, public_methods[], events[], icons_used[], text_only_fallbacks[], deviations[], notes}.
