import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {sleep} from "Leaf.lspkg/Utils/common/Utils"
import {DefaultLeafInteractor} from "Leaf.lspkg/Interactors/interactor/DefaultLeafInteractor"
import {cmText} from "../Core/StringTheoryCore"
import {findInter, floorSuffix, getMain, resetLens, ui, view} from "./StringTheoryLeafHelpers"

/** Criterion 3: low span -> red bulbs, line visible, strip text count + span; dragging up clears. */
@component
export class Criterion3ClearanceScenario extends Scenario {
  async run(): Promise<void> {
    await sleep(1500)
    const main = getMain()
    await resetLens(main)
    const it = new DefaultLeafInteractor()
    const fy = main.floorY
    main.placeHookAt(new vec3(-100, fy + 250, -300))
    main.placeHookAt(new vec3(100, fy + 250, -300))
    await sleep(500)

    // Starts clear.
    expect(main.tooLowCount).toBe(0)
    expect(main.lineVisible).toBe(false)
    expect(view(main).redBulbCount).toBe(0)
    expect(ui(main).isStatusVisible()).toBe(true)
    expect(ui(main).getStatusText()).toBe("All bulbs clear " + cmText(main.walkUnderCm) + floorSuffix(main))

    // Drag down (real) in steps until bulbs go under the line.
    const handle = findInter("DragHandle_0")
    for (let i = 0; i < 12 && main.tooLowCount === 0; i++) {
      await it.drag(findInter("DragHandle_0"), new vec3(0, -20, 0), 600)
      await sleep(200)
    }
    expect(main.tooLowCount).toBeGreaterThan(0)
    const n = main.tooLowCount
    expect(main.lineVisible).toBe(true)
    // Dashed line: 60% opacity, 2 cm thick.
    expect(view(main).dashOpacity).toBeCloseTo(0.6, 3)
    expect(view(main).dashRadiusCm).toBeCloseTo(1.0, 3)
    expect(view(main).redBulbCount).toBe(n)
    expect(ui(main).isStatusVisible()).toBe(true)
    const txt = ui(main).getStatusText()
    const lift = main.plan!.spanLifts[0]
    print(`[C3] red=${n} status="${txt}"`)
    // "<n> bulbs under 2.00 m on span 1: pull it up <engine lift>"
    expect(txt).toBe(`${n} bulb${n === 1 ? "" : "s"} under ${cmText(main.walkUnderCm)} on span 1: pull it up ${cmText(lift)}${floorSuffix(main)}`)

    // Drag back up until every bulb clears.
    for (let i = 0; i < 20 && main.tooLowCount > 0; i++) {
      await it.drag(findInter("DragHandle_0"), new vec3(0, 20, 0), 600)
      await sleep(200)
    }
    expect(main.tooLowCount).toBe(0)
    expect(main.lineVisible).toBe(false)
    expect(view(main).redBulbCount).toBe(0)
    expect(ui(main).getStatusText()).toBe("All bulbs clear " + cmText(main.walkUnderCm) + floorSuffix(main))
    await resetLens(main)
  }
}
