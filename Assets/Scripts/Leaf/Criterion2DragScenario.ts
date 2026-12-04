import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {sleep} from "Leaf.lspkg/Utils/common/Utils"
import {DefaultLeafInteractor} from "Leaf.lspkg/Interactors/interactor/DefaultLeafInteractor"
import {cmText, lowestPoint} from "../Core/StringTheoryCore"
import {findInter, getMain, resetLens} from "./StringTheoryLeafHelpers"
import {StringTheoryBulbDrag} from "../StringTheoryBulbDrag"

/** Criterion 2: dragging the lowest bulb ~20 cm down lengthens the span; readout shows new length; release keeps it. */
@component
export class Criterion2DragScenario extends Scenario {
  async run(): Promise<void> {
    await sleep(1500)
    const main = getMain()
    await resetLens(main)
    const it = new DefaultLeafInteractor()
    // High hooks (floor + 250) so the span is tall enough; placed via Main API.
    const fy = main.floorY
    main.placeHookAt(new vec3(-100, fy + 250, -300))
    main.placeHookAt(new vec3(100, fy + 250, -300))
    await sleep(500)
    expect(main.hooks.length).toBe(2)

    const len0 = main.spanLengths[0]
    const low0 = lowestPoint(main.plan!.spans[0]).y
    const hooksBefore = JSON.stringify(main.hooks)

    // Real drag of the lowest-bulb Interactable (BulbDragRoot > DragHandle_0).
    // LEAF applies the vector to the ray on EVERY drag-update frame (not once), so 1 cm/frame
    // over ~800 ms is roughly 15-30 cm in total, i.e. "about 20 cm".
    await it.drag(findInter("DragHandle_0"), new vec3(0, -1, 0), 800)
    await sleep(300)

    const len1 = main.spanLengths[0]
    const low1 = lowestPoint(main.plan!.spans[0]).y
    print(`[C2] len ${len0.toFixed(2)} -> ${len1.toFixed(2)}; lowestY ${low0.toFixed(2)} -> ${low1.toFixed(2)} (dy=${(low1 - low0).toFixed(2)})`)
    expect(len1).toBeGreaterThan(len0)
    // About 20 cm down (10-40 cm accepted because LEAF's frame count varies with preview speed).
    expect(low1 < low0 - 10).toBe(true)
    expect(low1 > low0 - 40).toBe(true)
    // Readout shows the new length.
    expect(main.readoutText).toBe("Span 1: " + cmText(len1))
    // The readout holds ~1.5 s after release (still visible at ~1 s), then fades away.
    await sleep(700)
    expect(main.readoutVisible).toBe(true)
    // Release keeps the new shape.
    await sleep(2500)
    expect(main.readoutVisible).toBe(false)
    expect(main.spanLengths[0]).toBeCloseTo(len1, 4)
    expect(JSON.stringify(main.hooks)).toBe(hooksBefore)
    print(`[C2] dy achieved ${(low1 - low0).toFixed(2)} cm (target about -20)`)

    // Mouse path (the screen-ray press the preview mouse uses, not the uniqueId Interactable): press ~1.8 degrees
    // beside the lowest bulb (inside the ~4 degree grab), drag it down ~15 cm, release. No hook may be added.
    const drag = (main as any).bulbDrag as StringTheoryBulbDrag
    const lowBulb = drag.handleCenter(0)!
    const cam = ((main as any).cameraObj as SceneObject).getTransform().getWorldPosition()
    const dist = lowBulb.sub(cam).length
    const off = Math.tan((1.8 * Math.PI) / 180) * dist
    const right = ((main as any).cameraObj as SceneObject).getTransform().right
    const pressAt = drag.screenPosOf(lowBulb.add(right.uniformScale(off)))!
    const lowM0 = lowestPoint(main.plan!.spans[0]).y
    const lenM0 = main.spanLengths[0]
    const hooksM0 = main.hooks.length
    drag.simulateMouse("press", pressAt)
    expect(drag.pressOnHandle).toBe(true)
    const dy = (drag.screenPosOf(lowBulb.add(new vec3(0, -15, 0)))!.y - drag.screenPosOf(lowBulb)!.y)
    for (let k = 1; k <= 5; k++) {
      drag.simulateMouse("move", new vec2(pressAt.x, pressAt.y + (dy * k) / 5))
      await sleep(60)
    }
    expect(main.readoutVisible).toBe(true)
    expect(main.readoutText).toBe("Span 1: " + cmText(main.spanLengths[0]))
    drag.simulateMouse("release", new vec2(pressAt.x, pressAt.y + dy))
    await sleep(200)
    const lowM1 = lowestPoint(main.plan!.spans[0]).y
    print(`[C2] mouse path: lowestY ${lowM0.toFixed(2)} -> ${lowM1.toFixed(2)}; len ${lenM0.toFixed(2)} -> ${main.spanLengths[0].toFixed(2)}`)
    expect(main.spanLengths[0]).toBeGreaterThan(lenM0)
    expect(lowM1 < lowM0 - 5).toBe(true)
    expect(main.hooks.length).toBe(hooksM0)
    // A press 6 degrees away from every bulb is not a grab, so nothing starts.
    drag.simulateMouse("press", drag.screenPosOf(lowBulb.add(right.uniformScale(Math.tan((6 * Math.PI) / 180) * dist)))!)
    expect(drag.pressOnHandle).toBe(false)
    drag.simulateMouse("release", pressAt)
    await sleep(100)

    // Drag limits: never lower than 30 cm above the floor, never tighter than straight; the readout says so.
    main.beginDrag(0)
    main.dragSpanLowestTo(0, fy - 100)
    expect(lowestPoint(main.plan!.spans[0]).y).toBeGreaterThan(fy + 29.5)
    expect(main.readoutText.includes("stopped 30 cm above the floor")).toBe(true)
    main.dragSpanLowestTo(0, fy + 10000)
    expect(main.readoutText.includes("can't pull tighter than straight")).toBe(true)
    main.endDrag()
    await resetLens(main)
  }
}
