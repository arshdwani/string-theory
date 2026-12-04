import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {sleep} from "Leaf.lspkg/Utils/common/Utils"
import {DefaultLeafInteractor} from "Leaf.lspkg/Interactors/interactor/DefaultLeafInteractor"
import {card, getMain, press, resetLens, ui, view} from "./StringTheoryLeafHelpers"

/** Criterion 5: Lights hides strip, card, line and rings leaving bulbs; Plan restores controls. */
@component
export class Criterion5LightsScenario extends Scenario {
  async run(): Promise<void> {
    await sleep(1500)
    const main = getMain()
    await resetLens(main)
    const it = new DefaultLeafInteractor()
    const fy = main.floorY
    // Low hooks so the walk-under line is wanted too.
    main.placeHookAt(new vec3(-100, fy + 200, -300))
    main.placeHookAt(new vec3(100, fy + 200, -300))
    await sleep(300)
    expect(main.tooLowCount).toBeGreaterThan(0)
    await press(it, "DoneButton")
    expect(main.cardVisible).toBe(true)
    expect(main.ringsCount).toBe(2)
    expect(main.lineVisible).toBe(true)
    expect(ui(main).isStripVisible()).toBe(true)

    // Done mode: PlanButton/Lights both reachable? Press Lights.
    await press(it, "LightsButton")
    expect(main.mode).toBe("lights")
    expect(ui(main).isStripVisible()).toBe(false)
    expect(main.cardVisible).toBe(false)
    expect(main.lineVisible).toBe(false)
    expect(view(main).ringsVisible).toBe(false)
    expect(ui(main).isStatusVisible()).toBe(false)
    expect(ui(main).isPlanButtonVisible()).toBe(true)
    // Only the lit bulbs remain: every bulb glows, none is red, and no walk-under label.
    expect(view(main).bulbCount).toBeGreaterThan(0)
    expect(view(main).glowCount).toBe(view(main).bulbCount)
    // The plan still counts the low bulbs, but none is drawn red or pulsing in Lights mode.
    expect(main.pulsing).toBe(false)
    expect(main.lineLabelText).toBe("")

    await press(it, "PlanButton")
    expect(main.mode).toBe("plan")
    expect(ui(main).isStripVisible()).toBe(true)
    expect(ui(main).isPlanButtonVisible()).toBe(false)
    expect(main.lineVisible).toBe(true)
    expect(ui(main).isStatusVisible()).toBe(true)
    expect(view(main).glowCount).toBe(0)
    expect(main.redBulbCount).toBeGreaterThan(0)
    expect(main.pulsing).toBe(true)
    await resetLens(main)
  }
}
