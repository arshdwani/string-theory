import WorldCameraFinderProvider from "InteractionKit.lspkg/Providers/CameraProvider/WorldCameraFinderProvider"
import {CanvasController} from "UIKit.lspkg/Scripts/Utility/CanvasController"
import {RoundedRectangle, applyTextRole, dynamicText, makeNavyPlate, obj} from "./UIKitHelpers"

type HookLabelData = {text: string; worldPos: vec3}
type Anchor = "left" | "right" | "top" | "bottom"
type LabelItem = {
  holder: SceneObject
  body: SceneObject
  plate: RoundedRectangle
  text: Text
  anchor: Anchor
  pos: vec3
  color: vec4
  shownText: string
  w: number
  h: number
}

const READOUT_COLOR = new vec4(1.0, 1.0, 1.0, 1)
const LINE_COLOR = new vec4(1.0, 1.0, 1.0, 1)
const HEAD_CLEAR_COLOR = new vec4(1.0, 0.78, 0.3, 1) // amber
const HEAD_HIT_COLOR = new vec4(1.0, 0.3, 0.25, 1) // red
const HOOK_COLOR = new vec4(0.82, 1.0, 1.0, 1) // cyan-white accent
const PLATE_ALPHA = 0.78
const LABEL_H = 2.2 // plate height at authored (scale 1) size
const AUTHORED_EM_CM = 39 / 43.886 // Callout size 39 -> em-square cm at scale 1
const CM_PER_M_TEXT = 1.2 // minimum text height per metre of camera distance
const VIEW_FRACTION = 0.92 // labels stay inside the central 92% of the view width
const MAX_SCALE = 6
const MIN_SCALE = 0.7
const DEFAULT_HOLD_SEC = 1.5
const DEFAULT_FADE_SEC = 0.5

/**
 * World-space text labels (drag readout, hook labels, walk-under line label). Passive view: no Frame,
 * no buttons, no events. Script sits on WorldLabelsRoot; every label is bold white text on a navy
 * translucent plate (feel on a real additive display is unproven), billboarded to the camera and scaled
 * each frame so text is >= 1.2 cm tall per metre of camera distance.
 */
@component
export class StringTheoryWorldLabelsUI extends BaseScriptComponent {
  private built = false
  private root: SceneObject | null = null

  // stored state (valid before build)
  private readoutText = ""
  private readoutPos: vec3 = vec3.zero()
  private readoutVisible = false
  private released = false
  private holdLeft = 0
  private fadeDur = DEFAULT_FADE_SEC
  private fadeElapsed = 0
  private readoutAlpha = 1
  private hookData: HookLabelData[] = []
  private hooksVisible = true
  private lineText = ""
  private linePos: vec3 = vec3.zero()
  private lineVisible = false
  private headText = ""
  private headPos: vec3 = vec3.zero()
  private headVisible = false
  private headRed = false

  private headItem: LabelItem | null = null
  private readout: LabelItem | null = null
  private lineItem: LabelItem | null = null
  private hooks: LabelItem[] = []

  onAwake() {
    this.root = this.getSceneObject()
    this.createEvent("OnStartEvent").bind(() => this.build())
    this.createEvent("UpdateEvent").bind(() => this.update())
  }

  private build() {
    if (!this.root) {
      print("[StringTheoryWorldLabelsUI] WorldLabelsRoot missing")
      return
    }
    this.readout = this.makeItem("ReadoutLabel", "left", READOUT_COLOR)
    this.lineItem = this.makeItem("LineLabel", "right", LINE_COLOR)
    this.headItem = this.makeItem("HeadLabel", "top", HEAD_CLEAR_COLOR)
    this.built = true
    this.applyHead()
    this.applyReadout()
    this.applyLine()
    this.applyHooks()
    print("[StringTheoryWorldLabelsUI] built")
  }

  private makeItem(name: string, anchor: Anchor, color: vec4): LabelItem {
    const holder = obj(this.root as SceneObject, name)
    const body = obj(holder, "Body")
    new CanvasController(body).ensure(new vec2(40, 6))
    const plateObj = obj(body, "Plate", new vec3(0, 0, -0.2))
    const plate = makeNavyPlate(plateObj, 8, LABEL_H, {alpha: PLATE_ALPHA, cornerRadius: 0.7})
    const text = dynamicText(body, "", "Callout", 36, LABEL_H, color)
    applyTextRole(text, "Callout", 110)
    holder.enabled = false
    return {holder, body, plate, text, anchor, pos: vec3.zero(), color, shownText: "", w: 8, h: LABEL_H}
  }

  // ── public API ──────────────────────────────────────────────────────────
  /** Plate's LEFT-MIDDLE edge sits at worldPos. */
  showReadout(text: string, worldPos: vec3): void {
    this.readoutText = text
    this.readoutPos = worldPos
    this.readoutVisible = true
    this.released = false
    this.readoutAlpha = 1
    this.applyReadout()
  }

  /** Stays fully visible for holdSec, then fades over fadeSec, then hides. */
  releaseReadout(holdSec: number, fadeSec: number): void {
    if (!this.readoutVisible) return
    this.holdLeft = holdSec >= 0 ? holdSec : DEFAULT_HOLD_SEC
    this.fadeDur = fadeSec > 0 ? fadeSec : DEFAULT_FADE_SEC
    this.fadeElapsed = 0
    this.released = true
  }

  hideReadout(): void {
    this.readoutVisible = false
    this.released = false
    this.readoutAlpha = 1
    this.applyReadout()
  }

  getReadoutText(): string {
    return this.readoutText
  }

  /** True during the hold and the fade. */
  isReadoutVisible(): boolean {
    return this.readoutVisible
  }

  /** Plate BOTTOM-CENTRE sits at each worldPos (above the ring). */
  setHookLabels(labels: {text: string; worldPos: vec3}[]): void {
    this.hookData = (labels || []).map((l) => ({text: l.text, worldPos: l.worldPos}))
    this.applyHooks()
  }

  setHookLabelsVisible(visible: boolean): void {
    this.hooksVisible = visible
    this.applyHooks()
  }

  hookLabelCount(): number {
    return this.hookData.length
  }

  /** Walk-under line label: plate RIGHT-MIDDLE at worldPos (sits just inside the line's right end); null hides it. */
  setLineLabel(text: string, worldPos: vec3 | null): void {
    if (worldPos === null || worldPos === undefined) {
      this.lineVisible = false
    } else {
      this.lineText = text
      this.linePos = worldPos
      this.lineVisible = true
    }
    this.applyLine()
  }

  getLineLabelText(): string {
    return this.lineVisible ? this.lineText : ""
  }

  isLineLabelVisible(): boolean {
    return this.lineVisible
  }

  /**
   * Live head-clearance label: plate TOP-CENTRE at worldPos (just under the bulb). red = the bulb hits the head.
   * Empty text or a null position hides it.
   */
  setHeadLabel(text: string, worldPos: vec3 | null, red: boolean): void {
    if (worldPos === null || worldPos === undefined || !text) {
      this.headVisible = false
    } else {
      this.headText = text
      this.headPos = worldPos
      this.headRed = red
      this.headVisible = true
    }
    this.applyHead()
  }

  getHeadLabelText(): string {
    return this.headVisible ? this.headText : ""
  }

  isHeadLabelVisible(): boolean {
    return this.headVisible
  }

  isHeadLabelRed(): boolean {
    return this.headVisible && this.headRed
  }

  // ── internals ───────────────────────────────────────────────────────────
  private applyReadout() {
    if (!this.built || !this.readout) return
    const r = this.readout
    this.setItemText(r, this.readoutText)
    r.pos = this.readoutPos
    this.setAlpha(r, this.readoutAlpha)
    r.holder.enabled = this.readoutVisible
  }

  private applyHead() {
    if (!this.built || !this.headItem) return
    const r = this.headItem
    r.color = this.headRed ? HEAD_HIT_COLOR : HEAD_CLEAR_COLOR
    this.setItemText(r, this.headText)
    r.pos = this.headPos
    this.setAlpha(r, 1)
    r.holder.enabled = this.headVisible
  }

  private applyLine() {
    if (!this.built || !this.lineItem) return
    const r = this.lineItem
    this.setItemText(r, this.lineText)
    r.pos = this.linePos
    r.holder.enabled = this.lineVisible
  }

  private applyHooks() {
    if (!this.built) return
    while (this.hooks.length < this.hookData.length) {
      this.hooks.push(this.makeItem("HookLabel" + this.hooks.length, "bottom", HOOK_COLOR))
    }
    for (let i = 0; i < this.hooks.length; i++) {
      const h = this.hooks[i]
      if (i < this.hookData.length) {
        this.setItemText(h, this.hookData[i].text)
        h.pos = this.hookData[i].worldPos
        h.holder.enabled = this.hooksVisible
      } else {
        h.holder.enabled = false
      }
    }
  }

  /** Set the text, resize the plate to fit, and place the anchor edge at the holder origin. */
  private setItemText(item: LabelItem, value: string) {
    if (item.shownText !== value) {
      item.shownText = value
      item.text.text = value
      item.w = Math.max(5, value.length * 0.62 * AUTHORED_EM_CM + 1.8)
      item.h = LABEL_H
      item.plate.size = new vec2(item.w, item.h)
      item.text.layoutRect = Rect.create(-item.w / 2, item.w / 2, -item.h / 2, item.h / 2)
    }
    const bt = item.body.getTransform()
    if (item.anchor === "left") bt.setLocalPosition(new vec3(item.w / 2, 0, 0))
    else if (item.anchor === "right") bt.setLocalPosition(new vec3(-item.w / 2, 0, 0))
    else if (item.anchor === "bottom") bt.setLocalPosition(new vec3(0, item.h / 2, 0))
    else bt.setLocalPosition(new vec3(0, -item.h / 2, 0))
  }

  private setAlpha(item: LabelItem, a: number) {
    const c = item.color
    item.text.textFill.color = new vec4(c.r, c.g, c.b, a)
    item.plate.backgroundColor = new vec4(0.04, 0.06, 0.12, PLATE_ALPHA * a)
  }

  private update() {
    if (!this.built) return
    if (this.released && this.readoutVisible && this.readout) {
      const dt = getDeltaTime()
      if (this.holdLeft > 0) {
        this.holdLeft -= dt
      } else {
        this.fadeElapsed += dt
        const k = Math.min(1, this.fadeElapsed / this.fadeDur)
        this.readoutAlpha = 1 - k
        this.setAlpha(this.readout, this.readoutAlpha)
        if (k >= 1) {
          this.released = false
          this.readoutVisible = false
          this.readoutAlpha = 1
          this.readout.holder.enabled = false
          this.setAlpha(this.readout, 1)
        }
      }
    }
    const cam = WorldCameraFinderProvider.getInstance()
    if (!cam) return
    const camPos = cam.getWorldPosition()
    if (!camPos) return
    if (this.readout && this.readoutVisible) this.orient(this.readout, camPos)
    if (this.lineItem && this.lineVisible) this.orient(this.lineItem, camPos)
    if (this.headItem && this.headVisible) this.orient(this.headItem, camPos, true, 1.5)
    if (this.hooksVisible) {
      for (let i = 0; i < this.hookData.length && i < this.hooks.length; i++) this.orient(this.hooks[i], camPos, true)
    }
  }

  /**
   * Sideways clamp: if the plate's left/right edge falls outside the central VIEW_FRACTION of the view
   * width (real camera fov + aspect), slide it toward the view centre along the camera's right vector,
   * by at most half the plate width, so it still reads as belonging to its ring.
   */
  private clampedPos(item: LabelItem, scale: number): vec3 {
    const cam = WorldCameraFinderProvider.getInstance()
    if (!cam) return item.pos
    let fov = 0
    let aspect = 0
    try {
      const comp = cam.getComponent()
      fov = comp.fov
      aspect = comp.aspect
    } catch (e) {
      return item.pos
    }
    if (!(fov > 0.01) || !(aspect > 0.1)) return item.pos
    const tr = cam.getTransform()
    const rot = tr.getWorldRotation()
    const right = rot.multiplyVec3(new vec3(1, 0, 0))
    const fwd = rot.multiplyVec3(new vec3(0, 0, -1))
    const rel = item.pos.sub(cam.getWorldPosition())
    const depth = rel.dot(fwd)
    if (depth < 5) return item.pos
    const halfView = depth * Math.tan(fov / 2) * aspect * VIEW_FRACTION
    const hw = (item.w * scale) / 2
    const cx = rel.dot(right) + (item.anchor === "left" ? hw : 0)
    let shift = 0
    if (cx + hw > halfView) shift = halfView - (cx + hw) // negative: move left
    else if (cx - hw < -halfView) shift = -halfView - (cx - hw) // positive: move right
    shift = Math.max(-hw, Math.min(hw, shift))
    return shift === 0 ? item.pos : item.pos.add(right.uniformScale(shift))
  }

  private orient(item: LabelItem, camPos: vec3, clamp: boolean = false, boost: number = 1) {
    const tr = item.holder.getTransform()
    tr.setWorldPosition(item.pos)
    const toCam = camPos.sub(item.pos)
    const dist = toCam.length
    if (dist < 0.001) return
    tr.setWorldRotation(quat.lookAt(toCam.uniformScale(1 / dist), vec3.up()))
    const s = boost * Math.max(MIN_SCALE, Math.min(MAX_SCALE, (CM_PER_M_TEXT * dist) / 100 / AUTHORED_EM_CM))
    tr.setWorldScale(new vec3(s, s, s))
    if (clamp) tr.setWorldPosition(this.clampedPos(item, s))
  }
}
