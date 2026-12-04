// Copyright 2026 Specs Inc.
// SPDX-License-Identifier: Apache-2.0

// StringTheoryControlsUI — slim lazy-follow control strip + floating "Plan" button.
// Passive view: renders what is pushed (setters) and reports intent (events).
// Script is attached on ControlsStripRoot; PlanButtonRoot is a sibling scene root found by name.

import Event, {PublicApi} from "InteractionKit.lspkg/Utils/Event"
import WorldCameraFinderProvider from "InteractionKit.lspkg/Providers/CameraProvider/WorldCameraFinderProvider"
import {Slider} from "UIKit.lspkg/Scripts/Components/Slider/Slider"
import {CanvasController} from "UIKit.lspkg/Scripts/Utility/CanvasController"
import {
  FlexAlign,
  FlexItem,
  FlexJustify,
  FlexLayout,
  ElementContent,
  Button,
  addButton,
  applyTextRole,
  contentHost,
  contentOn,
  dynamicText,
  flexChild,
  flexColumn,
  flexRow,
  makeCardRect,
  makeNavyPlate,
  PLATE_SOLID,
  RoundedRectangle,
  tintRoundedRect,
  obj,
  roleSize
} from "./UIKitHelpers"

export type ControlsMode = "plan" | "done" | "lights"

const STRIP_DISTANCE_CM = 65 // followDistanceCm
const STRIP_DROP_CM = 22 // dropBelowEyeCm
const RECENTRE_DEG = 30
const SETTLE_DEG = 2
const FOLLOW_RATE = 4
const WALK_MIN_CM = 180
const WALK_MAX_CM = 240
const WALK_DEFAULT_CM = 200

const COL_WARM = new vec4(1.0, 1.0, 1.0, 1)
const COL_WARN = new vec4(1.0, 0.58, 0.45, 1)
const COL_OK = new vec4(0.82, 1.0, 0.88, 1)
const COL_SECONDARY = new vec4(0.85, 0.94, 1.0, 1)

const INNER_W = 27 // strip plate width: preview HFOV ~35 deg -> middle 70% at 65 cm is ~28 cm
const INNER_H = 14.4
const BTN_H = 3.4
const STATUS_H = 3.6
const SLIDER_W = 20
const BTN_TEXT_SCALE = 1.4
const DISABLED_ALPHA = 0.4

export type StatusTone = "info" | "warn" | "ok"

@component
export class StringTheoryControlsUI extends BaseScriptComponent {
  private cycleTypeEvent = new Event<void>()
  private undoEvent = new Event<void>()
  private lightsEvent = new Event<void>()
  private doneEvent = new Event<void>()
  private planEvent = new Event<void>()
  private walkEvent = new Event<number>()

  public get onCycleType(): PublicApi<void> {
    return this.cycleTypeEvent.publicApi()
  }
  public get onUndo(): PublicApi<void> {
    return this.undoEvent.publicApi()
  }
  public get onLights(): PublicApi<void> {
    return this.lightsEvent.publicApi()
  }
  public get onDone(): PublicApi<void> {
    return this.doneEvent.publicApi()
  }
  public get onPlan(): PublicApi<void> {
    return this.planEvent.publicApi()
  }
  public get onWalkUnderChanged(): PublicApi<number> {
    return this.walkEvent.publicApi()
  }

  // stored state
  private typeLabel: string = "Bistro 7.6 m"
  private walkCm: number = WALK_DEFAULT_CM
  private statusText: string = ""
  private statusTone: StatusTone = "info"
  private statusTarget: vec3 | null = null
  private mode: ControlsMode = "plan"
  private undoEnabled: boolean = false
  private doneEnabled: boolean = false
  private snapPending: boolean = true

  // icons (loaded in onAwake)
  private icoAutorenew: Texture | null = null
  private icoLightbulb: Texture | null = null
  private icoCheck: Texture | null = null
  private icoTune: Texture | null = null
  private icoNav: Texture | null = null

  // built UI
  private built: boolean = false
  private stripPanel: SceneObject | null = null
  private planRoot: SceneObject | null = null
  private planPanel: SceneObject | null = null
  private typeContent: ElementContent | null = null
  private undoBtn: Button | null = null
  private doneBtn: Button | null = null
  private undoContent: ElementContent | null = null
  private doneContent: ElementContent | null = null
  private slider: Slider | null = null
  private walkValueText: Text | null = null
  private statusArrow: SceneObject | null = null
  private statusTextComp: Text | null = null
  private suppressSlider: boolean = false

  // follow state
  private anchorDir: vec3 = new vec3(0, 0, -1)
  private recentring: boolean = false
  private lastPanelPos: vec3 = new vec3(0, 0, 0)
  private lastPanelRot: quat = quat.quatIdentity()
  private havePose: boolean = false

  onAwake(): void {
    this.icoAutorenew = this.loadIcon("autorenew")
    this.icoLightbulb = this.loadIcon("lightbulb")
    this.icoCheck = this.loadIcon("check_circle")
    this.icoTune = this.loadIcon("tune")
    this.icoNav = this.loadIcon("navigation")
    this.createEvent("OnStartEvent").bind(() => this.build())
    this.createEvent("UpdateEvent").bind(() => this.onUpdate())
  }

  private loadIcon(name: string): Texture | null {
    try {
      if (name === "autorenew") return requireAsset("../Icons/autorenew.png") as Texture
      if (name === "lightbulb") return requireAsset("../Icons/lightbulb.png") as Texture
      if (name === "check_circle") return requireAsset("../Icons/check_circle.png") as Texture
      if (name === "tune") return requireAsset("../Icons/tune.png") as Texture
      if (name === "navigation") return requireAsset("../Icons/navigation.png") as Texture
    } catch (e) {
      print("[StringTheoryControlsUI] icon missing: " + name)
    }
    return null
  }

  // ---------------------------------------------------------------- public API

  public setTypeLabel(text: string): void {
    this.typeLabel = text
    if (this.built && this.typeContent) this.typeContent.text = text
  }

  public setWalkUnderCm(cm: number): void {
    if (typeof cm !== "number" || isNaN(cm)) return
    this.walkCm = Math.max(WALK_MIN_CM, Math.min(WALK_MAX_CM, cm))
    if (this.built) this.applyWalk()
  }

  public setStatus(text: string, tone: "info" | "warn" | "ok", arrowTarget: vec3 | null): void {
    this.statusText = text || ""
    this.statusTone = tone || "info"
    this.statusTarget = arrowTarget
    if (this.built) this.applyStatus()
  }

  public setMode(mode: "plan" | "done" | "lights"): void {
    this.mode = mode
    if (this.built) this.applyMode()
  }

  public setUndoEnabled(enabled: boolean): void {
    this.undoEnabled = enabled
    if (this.built) this.applyUndo()
  }

  public isStripVisible(): boolean {
    return this.mode !== "lights"
  }

  public isPlanButtonVisible(): boolean {
    return this.mode === "lights"
  }

  public setDoneEnabled(enabled: boolean): void {
    this.doneEnabled = enabled
    if (this.built) this.applyDone()
  }

  public isUndoEnabled(): boolean {
    return this.undoEnabled
  }

  public isDoneEnabled(): boolean {
    return this.doneEnabled
  }

  public getUndoAlpha(): number {
    return this.undoEnabled ? 1 : DISABLED_ALPHA
  }

  public getDoneAlpha(): number {
    return this.doneEnabled ? 1 : DISABLED_ALPHA
  }

  public getStatusText(): string {
    return this.statusText
  }

  public isStatusVisible(): boolean {
    return this.mode !== "lights" && this.statusText.length > 0
  }

  public getWalkUnderLabel(): string {
    return this.formatWalk(this.walkCm)
  }

  /** Test hook: sets the slider exactly as a user would (value label + onWalkUnderChanged). */
  public slideWalkUnderTo(cm: number): void {
    if (typeof cm !== "number" || isNaN(cm)) return
    this.walkCm = Math.round(Math.max(WALK_MIN_CM, Math.min(WALK_MAX_CM, cm)))
    if (this.built) this.applyWalk()
    this.walkEvent.invoke(this.walkCm)
  }

  public snapToUser(): void {
    this.snapPending = true
    this.updateFollow(0)
  }

  // ---------------------------------------------------------------- build

  private findByName(root: SceneObject, name: string): SceneObject | null {
    if (root.name === name) return root
    const n = root.getChildrenCount()
    for (let i = 0; i < n; i++) {
      const r = this.findByName(root.getChild(i), name)
      if (r) return r
    }
    return null
  }

  private findRootByName(name: string): SceneObject | null {
    const count = global.scene.getRootObjectsCount()
    for (let i = 0; i < count; i++) {
      const r = this.findByName(global.scene.getRootObject(i), name)
      if (r) return r
    }
    return null
  }

  private build(): void {
    if (this.built) return
    const stripRoot = this.getSceneObject()
    this.planRoot = this.findRootByName("PlanButtonRoot")
    if (!this.planRoot) {
      print("[StringTheoryControlsUI] PlanButtonRoot not found; cannot build")
      return
    }

    this.buildStrip(stripRoot)
    this.buildPlanButton(this.planRoot)

    this.built = true
    this.applyAll()
    print("[StringTheoryControlsUI] built")
  }

  private buildStrip(stripRoot: SceneObject): void {
    const panel = obj(stripRoot, "StripPanel")
    this.stripPanel = panel
    const content = contentHost(panel)
    new CanvasController(content).ensure(new vec2(INNER_W, INNER_H))

    // Dark translucent backing plate (navy, not black: black is invisible on an additive display).
    const plate = obj(content, "StripPlate", new vec3(0, 0, -0.3))
    makeNavyPlate(plate, INNER_W, INNER_H, {alpha: 0.85, cornerRadius: 1.2})

    const rowW = INNER_W - 0.8
    const col = flexColumn(content, INNER_W, INNER_H, {
      gap: 0.5,
      padX: 0.5,
      padY: 0.5,
      justify: FlexJustify.Center,
      align: FlexAlign.Center
    })

    // Status line (above the strip), arrow at the left edge.
    const statusRow = flexRow(col, rowW, STATUS_H, {gap: 0.4, justify: FlexJustify.Center, align: FlexAlign.Center})
    statusRow.name = "StatusRow"
    // Solid plate behind the status line so it reads over posters and wood (round 4 note 5).
    const statusPlate = obj(statusRow, "StatusPlate", new vec3(0, 0, -0.25))
    makeNavyPlate(statusPlate, rowW, STATUS_H + 0.4, {alpha: 1, cornerRadius: 1, color: PLATE_SOLID})
    flexChild(statusRow, {w: 2.2, h: STATUS_H}, (cell) => {
      const arrow = obj(cell, "StatusArrow")
      const ec = contentOn(arrow, "", "Body", 2.2, 2.2, "center", this.icoNav ?? undefined)
      ec.leadingIconSize = 2.0
      this.statusArrow = arrow
    })
    this.statusTextComp = dynamicText(statusRow, this.statusText, "Callout", rowW - 2.8, STATUS_H, COL_WARM)
    applyTextRole(this.statusTextComp, "Callout", STRIP_DISTANCE_CM)
    this.statusTextComp.size = roleSize("Body", STRIP_DISTANCE_CM) * 2 // 2x the round-1 attention text
    this.statusTextComp.horizontalOverflow = HorizontalOverflow.Wrap

    // Row 1: buttons
    const btnRow = flexRow(col, rowW, BTN_H + 0.2, {gap: 0.5, justify: FlexJustify.Center, align: FlexAlign.Center})
    btnRow.name = "ButtonRow"

    const typeRes = addButton(btnRow, this.typeLabel, 7.8, BTN_H, () => this.cycleTypeEvent.invoke(), {
      variant: {shape: "Capsule", style: "Secondary"}
    })
    typeRes.button.getSceneObject().name = "TypeButton"
    this.styleBtnText(typeRes.content)
    this.typeContent = typeRes.content

    const undoRes = addButton(btnRow, "Undo", 4.8, BTN_H, () => this.undoEvent.invoke(), {
      variant: {shape: "Capsule", style: "Primary"}
    })
    undoRes.button.getSceneObject().name = "UndoButton"
    this.styleBtnText(undoRes.content)
    this.undoBtn = undoRes.button
    this.undoContent = undoRes.content

    const lightsRes = addButton(btnRow, "Lights", 6.4, BTN_H, () => this.lightsEvent.invoke(), {
      variant: {shape: "Capsule", style: "Primary"}
    })
    lightsRes.button.getSceneObject().name = "LightsButton"
    this.styleBtnText(lightsRes.content)

    const doneRes = addButton(btnRow, "Done", 5.8, BTN_H, () => this.doneEvent.invoke(), {
      variant: {shape: "Capsule", style: "Primary"}
    })
    doneRes.button.getSceneObject().name = "DoneButton"
    this.styleBtnText(doneRes.content)
    this.doneBtn = doneRes.button
    this.doneContent = doneRes.content

    // Row 2: labels ("Walk-under" left, value right), both ABOVE the slider.
    const labelRow = flexRow(col, rowW, 2.0, {gap: 0, justify: FlexJustify.Center, align: FlexAlign.Center})
    labelRow.name = "WalkUnderLabels"
    const lbl = dynamicText(labelRow, "Walk-under", "Callout", rowW / 2 - 0.3, 2.0, COL_WARM)
    applyTextRole(lbl, "Callout", STRIP_DISTANCE_CM)
    lbl.size = roleSize("Callout", STRIP_DISTANCE_CM) * 1.35
    lbl.horizontalAlignment = HorizontalAlignment.Left
    this.walkValueText = dynamicText(labelRow, this.formatWalk(this.walkCm), "Callout", rowW / 2 - 0.3, 2.0, COL_WARM)
    applyTextRole(this.walkValueText, "Callout", STRIP_DISTANCE_CM)
    this.walkValueText.size = roleSize("Callout", STRIP_DISTANCE_CM) * 1.35
    this.walkValueText.horizontalAlignment = HorizontalAlignment.Right

    // Row 3: slider
    const sliderRow = flexRow(col, rowW, 2.4, {gap: 0, justify: FlexJustify.Center, align: FlexAlign.Center})
    sliderRow.name = "WalkUnderRow"
    this.slider = this.createSlider(sliderRow)
  }

  private styleBtnText(ec: ElementContent): void {
    ec.textSize = roleSize("Button", STRIP_DISTANCE_CM) * BTN_TEXT_SCALE
    ec.useTextColorOverride = true
    ec.textColorOverride = new vec4(1, 1, 1, 1)
  }

  private createSlider(parent: SceneObject): Slider {
    const so = obj(parent, "WalkUnderSlider")
    const sl = so.createComponent(Slider.getTypeName()) as Slider
    const size = new vec3(SLIDER_W, 2.2, 1)
    sl.size = size
    // Pre-init store (no event fires before initialization).
    sl.updateCurrentValue(this.walkToNorm(this.walkCm))
    // Bright, thicker track behind the slider and a light, large knob.
    // z +0.005: in front of the slider's own (dark, depth-writing) track at 0 and behind the fill (+0.01) and knob (+0.015).
    const track = obj(so, "TrackBar", new vec3(0, 0, 0.005))
    makeCardRect(track, SLIDER_W, 1.1, {cornerRadius: 0.55, color: new vec4(0.42, 0.52, 0.68, 1)})
    sl.onInitialized.add(() => {
      sl.size = size
      try {
        sl.knobSize = new vec2(2.2, 2.2)
        tintRoundedRect(sl.knobVisual as unknown as RoundedRectangle, new vec4(1, 1, 1, 1))
        tintRoundedRect(sl.trackFillVisual as unknown as RoundedRectangle, new vec4(0.55, 0.85, 1.0, 1))
      } catch (e) {
        print("[StringTheoryControlsUI] slider tint skipped")
      }
    })
    sl.onValueChange.add((v: number) => {
      const cm = Math.round(WALK_MIN_CM + v * (WALK_MAX_CM - WALK_MIN_CM))
      if (this.suppressSlider) return
      if (cm === this.walkCm) return
      this.walkCm = cm
      this.updateWalkLabel()
      this.walkEvent.invoke(cm)
    })
    const item = so.createComponent(FlexItem.getTypeName()) as FlexItem
    item.overrideWidth = SLIDER_W
    item.overrideHeight = 2.2
    const parentFlex = parent.getComponent(FlexLayout.getTypeName()) as FlexLayout | null
    if (parentFlex) parentFlex.addItems([item])
    return sl
  }

  private buildPlanButton(root: SceneObject): void {
    const panel = obj(root, "PlanPanel")
    this.planPanel = panel
    const content = contentHost(panel)
    new CanvasController(content).ensure(new vec2(9, 3.6))
    const pplate = obj(content, "PlanPlate", new vec3(0, 0, -0.3))
    makeNavyPlate(pplate, 10.4, 4.4, {alpha: 0.85, cornerRadius: 2.2})
    const res = addButton(content, "Plan", 8.6, BTN_H, () => this.planEvent.invoke(), {
      variant: {shape: "Capsule", style: "Primary"}
    })
    res.button.getSceneObject().name = "PlanButton"
    this.styleBtnText(res.content)
  }

  // ---------------------------------------------------------------- apply state

  private applyAll(): void {
    this.applyMode()
    this.applyUndo()
    this.applyDone()
    if (this.typeContent) this.typeContent.text = this.typeLabel
    this.applyWalk()
    this.applyStatus()
  }

  private applyMode(): void {
    if (this.stripPanel) this.stripPanel.enabled = this.mode !== "lights"
    if (this.planPanel) this.planPanel.enabled = this.mode === "lights"
  }

  private applyUndo(): void {
    this.applyBtnState(this.undoBtn, this.undoContent, this.undoEnabled)
  }

  private applyDone(): void {
    this.applyBtnState(this.doneBtn, this.doneContent, this.doneEnabled)
  }

  /** Explicit alpha: 0.4 for the whole disabled button (face + label), 1.0 enabled. */
  private applyBtnState(btn: Button | null, content: ElementContent | null, enabled: boolean): void {
    const a = enabled ? 1 : DISABLED_ALPHA
    if (btn) {
      btn.inactive = !enabled
      btn.opacity = a
    }
    if (content) content.opacity = a
  }

  private applyWalk(): void {
    this.updateWalkLabel()
    if (this.slider) {
      this.suppressSlider = true
      try {
        this.slider.updateCurrentValue(this.walkToNorm(this.walkCm))
      } finally {
        this.suppressSlider = false
      }
    }
  }

  private applyStatus(): void {
    if (this.statusTextComp) {
      this.statusTextComp.text = this.statusText
      const c = this.statusTone === "warn" ? COL_WARN : this.statusTone === "ok" ? COL_OK : COL_WARM
      this.statusTextComp.textFill.color = c
    }
    if (this.statusArrow) this.statusArrow.enabled = this.statusTarget !== null
  }

  private updateWalkLabel(): void {
    if (this.walkValueText) this.walkValueText.text = this.formatWalk(this.walkCm)
  }

  private formatWalk(cm: number): string {
    return (cm / 100).toFixed(2) + " m"
  }

  private walkToNorm(cm: number): number {
    return (cm - WALK_MIN_CM) / (WALK_MAX_CM - WALK_MIN_CM)
  }

  // ---------------------------------------------------------------- follow

  private onUpdate(): void {
    this.updateFollow(getDeltaTime())
    this.updateArrow()
  }

  private flatLook(): vec3 | null {
    const cam = WorldCameraFinderProvider.getInstance()
    if (!cam) return null
    const t = cam.getTransform()
    if (!t) return null
    const look = t.getWorldRotation().multiplyVec3(new vec3(0, 0, -1))
    const flat = new vec3(look.x, 0, look.z)
    if (flat.length < 0.001) return null
    return flat.normalize()
  }

  private updateFollow(dt: number): void {
    if (!this.built) return
    const cam = WorldCameraFinderProvider.getInstance()
    if (!cam) return
    const camPos = cam.getWorldPosition()
    const look = this.flatLook()
    if (!camPos || !look) return

    if (this.snapPending) {
      this.anchorDir = look
      this.recentring = false
      this.snapPending = false
    } else {
      const dot = Math.max(-1, Math.min(1, this.anchorDir.dot(look)))
      const deg = (Math.acos(dot) * 180) / Math.PI
      if (deg > RECENTRE_DEG) this.recentring = true
      if (this.recentring) {
        const k = 1 - Math.exp(-FOLLOW_RATE * dt)
        const blended = vec3.lerp(this.anchorDir, look, k)
        if (blended.length > 0.001) this.anchorDir = blended.normalize()
        if (deg < SETTLE_DEG) this.recentring = false
      }
    }

    const pos = new vec3(
      camPos.x + this.anchorDir.x * STRIP_DISTANCE_CM,
      camPos.y - STRIP_DROP_CM,
      camPos.z + this.anchorDir.z * STRIP_DISTANCE_CM
    )
    const toCam = camPos.sub(pos)
    if (toCam.length < 0.001) return
    const rot = quat.lookAt(toCam.normalize(), vec3.up())
    this.lastPanelPos = pos
    this.lastPanelRot = rot
    this.havePose = true

    if (this.stripPanel) {
      const tr = this.stripPanel.getTransform()
      tr.setWorldPosition(pos)
      tr.setWorldRotation(rot)
    }
    if (this.planRoot) {
      const tr = this.planRoot.getTransform()
      tr.setWorldPosition(pos)
      tr.setWorldRotation(rot)
    }
  }

  private updateArrow(): void {
    if (!this.built || !this.statusArrow || !this.statusTarget || this.mode === "lights" || !this.havePose) return
    const d = this.statusTarget.sub(this.lastPanelPos)
    const right = this.lastPanelRot.multiplyVec3(new vec3(1, 0, 0))
    const up = this.lastPanelRot.multiplyVec3(new vec3(0, 1, 0))
    const x = d.dot(right)
    const y = d.dot(up)
    if (Math.abs(x) < 0.0001 && Math.abs(y) < 0.0001) return
    // Glyph points local +Y; rotate about Z so +Y maps to (x, y).
    const theta = Math.atan2(-x, y)
    this.statusArrow.getTransform().setLocalRotation(quat.angleAxis(theta, new vec3(0, 0, 1)))
  }
}
