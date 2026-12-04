import Event, {PublicApi} from "InteractionKit.lspkg/Utils/Event"
import WorldCameraFinderProvider from "InteractionKit.lspkg/Providers/CameraProvider/WorldCameraFinderProvider"
import {CanvasController} from "UIKit.lspkg/Scripts/Utility/CanvasController"
import {
  FlexAlign,
  ElementContent,
  FlexJustify,
  addButton,
  applyTextRole,
  contentHost,
  addColumnText,
  dynamicText,
  flexColumn,
  flexRow,
  makeNavyPlate,
  PLATE_SOLID,
  obj,
  roleSize
} from "./UIKitHelpers"

export interface ShoppingCardData {
  title: string
  itemText: string
  hooksText: string
  spareText: string
}

// Card is ~30 x 20 cm on a solid navy plate. Text is authored for a 1.5 m viewing distance and
// the card sits ~1 m away (Main), so its text (>= 1.2 cm em) is larger than the strip button text.
const CARD_DISTANCE_CM = 150
const CARD_W = 30
const CARD_H = 23
const PAD_X = 1.6
const PAD_Y = 1.2
const GAP = 0.7
const TITLE_H = 2.8
const ITEM_H = 2.2
const LINE_H = 2.0
const SPARE_H = 1.8
const BUTTON_H = 3.4
const BUTTON_W = 10
const TEXT_W = CARD_W - PAD_X * 2

const WHITE = new vec4(1, 1, 1, 1)
const COOL_TEXT = new vec4(0.85, 0.94, 1.0, 1)

@component
export class StringTheoryShoppingCardUI extends BaseScriptComponent {
  private editEvent = new Event<void>()
  public get onEdit(): PublicApi<void> {
    return this.editEvent.publicApi()
  }

  private cartIcon: Texture | null = null
  private editIcon: Texture | null = null

  private built = false
  private panel: SceneObject | null = null
  private titleText: ElementContent | null = null
  private itemT: Text | null = null
  private hooksT: Text | null = null
  private spareT: Text | null = null

  // stored state
  private data: ShoppingCardData = {title: "What to buy", itemText: "", hooksText: "", spareText: ""}
  private visible = false
  private pos = new vec3(0, 0, -100)
  private faceToward = new vec3(0, 0, 0)

  onAwake() {
    try {
      this.cartIcon = requireAsset("../Icons/shopping_cart.png") as Texture
    } catch (e) {
      this.cartIcon = null
    }
    try {
      this.editIcon = requireAsset("../Icons/edit.png") as Texture
    } catch (e) {
      this.editIcon = null
    }
    this.createEvent("OnStartEvent").bind(() => this.build())
    this.createEvent("UpdateEvent").bind(() => this.billboard())
  }

  public showCard(data: ShoppingCardData, worldPos: vec3, faceToward: vec3): void {
    if (data) {
      this.data = {
        title: data.title || "What to buy",
        itemText: data.itemText || "",
        hooksText: data.hooksText || "",
        spareText: data.spareText || ""
      }
    }
    if (worldPos) this.pos = worldPos
    if (faceToward) this.faceToward = faceToward
    this.visible = true
    this.applyState()
  }

  public hideCard(): void {
    this.visible = false
    this.applyState()
  }

  public isCardVisible(): boolean {
    return this.visible
  }

  public getCardText(): string {
    const out: string[] = [this.data.title]
    if (this.data.itemText) out.push(this.data.itemText)
    if (this.data.hooksText) out.push(this.data.hooksText)
    if (this.data.spareText) out.push(this.data.spareText)
    out.push("Edit")
    return out.join("\n")
  }

  private applyState(): void {
    if (!this.built || !this.panel || isNull(this.panel)) return
    if (this.titleText) this.titleText.text = this.data.title
    if (this.itemT) this.itemT.text = this.data.itemText
    if (this.hooksT) this.hooksT.text = this.data.hooksText
    if (this.spareT) this.spareT.text = this.data.spareText
    this.panel.enabled = this.visible
    if (this.visible) this.billboard()
  }

  /** Face the camera around Y and scale uniformly with camera distance (>= 1.5 m). */
  private billboard(): void {
    if (!this.built || !this.visible || !this.panel || isNull(this.panel)) return
    const t = this.panel.getTransform()
    t.setWorldPosition(this.pos)
    let target: vec3 = this.faceToward
    const cam = WorldCameraFinderProvider.getInstance()
    const camPos = cam ? cam.getWorldPosition() : null
    if (camPos) {
      target = camPos
    }
    const dir = new vec3(target.x - this.pos.x, 0, target.z - this.pos.z)
    if (dir.length > 0.001) {
      t.setWorldRotation(quat.lookAt(dir.normalize(), vec3.up()))
    }
    // Round 3: the card is placed ~1 m from the viewer by Main, so no distance scaling (scale stays 1).
    t.setWorldScale(new vec3(1, 1, 1))
  }

  private line(parent: SceneObject, value: string, role: "Subheadline" | "Body", h: number, color: vec4): Text {
    const t = dynamicText(parent, value, role, TEXT_W, h, color)
    applyTextRole(t, role, CARD_DISTANCE_CM)
    if (role === "Subheadline") t.size = t.size * 0.88 // keep the longest item line inside the plate
    ;(t as Text & {weight?: number}).weight = role === "Subheadline" ? 700 : 500
    t.horizontalAlignment = HorizontalAlignment.Left
    return t
  }

  private build(): void {
    if (this.built) return
    const root = this.getSceneObject()
    if (!root) {
      print("[StringTheoryShoppingCardUI] no root; abort")
      return
    }
    // No Frame: the backing is a solid navy RoundedRectangle plate, so everything can be built
    // synchronously (Frame.content only exists after the Frame initialised, which cost a round).
    const panel = obj(root, "CardPanel")
    this.panel = panel
    const content = contentHost(panel)
    new CanvasController(content).ensure(new vec2(CARD_W, CARD_H))

    const plate = obj(content, "CardPlate", new vec3(0, 0, -0.3))
    makeNavyPlate(plate, CARD_W, CARD_H, {alpha: 1, cornerRadius: 1.6, border: true, color: PLATE_SOLID})

    const col = flexColumn(content, CARD_W, CARD_H, {
      gap: GAP,
      padX: PAD_X,
      padY: PAD_Y,
      justify: FlexJustify.Center,
      align: FlexAlign.Stretch
    })

    // 1. Title (larger, bold)
    this.titleText = addColumnText(
      col,
      this.data.title,
      "Headline1",
      TEXT_W,
      TITLE_H,
      "left",
      this.cartIcon ? this.cartIcon : undefined
    )
    this.titleText.textSize = roleSize("Headline1", CARD_DISTANCE_CM)
    // 2. Item line (bold)  3. hooks line  4. spare line (smaller)
    this.itemT = this.line(col, this.data.itemText, "Subheadline", ITEM_H, WHITE)
    this.hooksT = this.line(col, this.data.hooksText, "Subheadline", LINE_H, WHITE)
    this.spareT = this.line(col, this.data.spareText, "Body", SPARE_H, COOL_TEXT)

    // 5. Edit button (last)
    const row = flexRow(col, TEXT_W, BUTTON_H + 0.2, {justify: FlexJustify.Center, align: FlexAlign.Center})
    const res = addButton(
      row,
      "Edit",
      BUTTON_W,
      BUTTON_H,
      () => {
        this.editEvent.invoke()
        this.hideCard()
      },
      {
        role: "Button",
        variant: {shape: "Capsule", style: "Primary"},
        leadingIcon: this.editIcon ? this.editIcon : undefined
      }
    )
    res.button.getSceneObject().name = "EditButton"
    res.content.textSize = roleSize("Button", CARD_DISTANCE_CM)

    this.built = true
    this.applyState()
    print("[StringTheoryShoppingCardUI] built")
  }
}
