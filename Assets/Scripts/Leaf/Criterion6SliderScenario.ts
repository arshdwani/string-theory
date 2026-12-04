import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {sleep} from "Leaf.lspkg/Utils/common/Utils"
import {STRING_TYPES, cmText, planRun} from "../Core/StringTheoryCore"
import {floorSuffix, getMain, resetLens, ui, view} from "./StringTheoryLeafHelpers"

/** Walk-under slider: moving it to 2.20 m turns more bulbs red (engine count); back to 2.00 m restores them. */
@component
export class Criterion6SliderScenario extends Scenario {
  async run(): Promise<void> {
    await sleep(1500)
    const main = getMain()
    await resetLens(main)
    const fy = main.floorY
    main.placeHookAt(new vec3(-100, fy + 250, -300))
    main.placeHookAt(new vec3(100, fy + 250, -300))
    await sleep(300)
    // Hang the lowest wire point 214 cm up: every bulb bottom is >= 205 cm, so nothing is under 2.00 m.
    main.beginDrag(0)
    main.dragSpanLowestTo(0, fy + 214)
    main.endDrag()
    await sleep(300)
    expect(main.walkUnderCm).toBe(200)
    expect(ui(main).getWalkUnderLabel().includes(cmText(200))).toBe(true)
    expect(main.tooLowCount).toBe(0)
    expect(main.redBulbCount).toBe(0)
    expect(main.lineVisible).toBe(false)

    const engineAt = (cm: number) =>
      planRun({hooks: main.hooks, spanLengths: main.spanLengths, type: STRING_TYPES[0], floorY: fy, clearanceCm: cm})

    // Slider to 2.20 m: more bulbs go red, matching the engine's count, line + status appear.
    ui(main).slideWalkUnderTo(220)
    await sleep(300)
    const want = engineAt(220).tooLowCount
    print(`[C6] 2.20 m -> red=${main.redBulbCount} (engine ${want}) status="${ui(main).getStatusText()}"`)
    expect(want).toBeGreaterThan(0)
    expect(main.walkUnderCm).toBe(220)
    expect(ui(main).getWalkUnderLabel().includes(cmText(220))).toBe(true)
    expect(main.tooLowCount).toBe(want)
    expect(main.redBulbCount).toBe(want)
    expect(main.lineVisible).toBe(true)
    expect(ui(main).getStatusText().startsWith(`${want} bulb`)).toBe(true)
    expect(ui(main).getStatusText().includes("under " + cmText(220))).toBe(true)

    // Back to 2.00 m: everything clears again.
    ui(main).slideWalkUnderTo(200)
    await sleep(300)
    expect(main.walkUnderCm).toBe(200)
    expect(ui(main).getWalkUnderLabel().includes(cmText(200))).toBe(true)
    expect(main.tooLowCount).toBe(0)
    expect(main.redBulbCount).toBe(0)
    expect(main.lineVisible).toBe(false)
    expect(ui(main).getStatusText()).toBe("All bulbs clear " + cmText(200) + floorSuffix(main))
    await resetLens(main)
  }
}
