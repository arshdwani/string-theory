import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {sleep} from "Leaf.lspkg/Utils/common/Utils"
import {DefaultLeafInteractor} from "Leaf.lspkg/Interactors/interactor/DefaultLeafInteractor"
import {STRING_TYPES, planRun} from "../Core/StringTheoryCore"
import {findInter, floorSuffix, getMain, press, resetLens, ui, useStandIn, view} from "./StringTheoryLeafHelpers"

/** Undo: each press removes the last hook and its span; Undo/Done enabled states follow the hook count. */
@component
export class Criterion7UndoScenario extends Scenario {
  async run(): Promise<void> {
    await sleep(1500)
    const main = getMain()
    await resetLens(main)
    const it = new DefaultLeafInteractor()
    await useStandIn(main)
    expect(main.undoEnabled).toBe(false)
    expect(main.doneEnabled).toBe(false)
    // Disabled buttons sit at 40% opacity, enabled ones at full.
    expect(ui(main).getUndoAlpha()).toBeCloseTo(0.4, 3)
    expect(ui(main).getDoneAlpha()).toBeCloseTo(0.4, 3)

    await it.trigger(findInter("BackWall"))
    await sleep(200)
    expect(main.undoEnabled).toBe(true)
    expect(main.doneEnabled).toBe(false)
    expect(ui(main).isUndoEnabled()).toBe(true)
    expect(ui(main).getUndoAlpha()).toBeCloseTo(1, 3)
    expect(ui(main).getDoneAlpha()).toBeCloseTo(0.4, 3)
    await it.trigger(findInter("LeftWall"))
    await sleep(200)
    await it.trigger(findInter("BackWall"))
    await sleep(300)
    expect(main.hooks.length).toBe(3)
    expect(main.spanLengths.length).toBe(2)
    expect(main.plan!.spans.length).toBe(2)
    expect(main.doneEnabled).toBe(true)
    expect(ui(main).isDoneEnabled()).toBe(true)
    expect(ui(main).getDoneAlpha()).toBeCloseTo(1, 3)
    const hooksBefore = JSON.stringify(main.hooks)
    const firstTwo = JSON.stringify(main.hooks.slice(0, 2))
    const firstSpan = main.spanLengths[0]

    // Real press of the Undo button: last hook and its span go; the rest is untouched.
    await press(it, "UndoButton")
    expect(main.hooks.length).toBe(2)
    expect(main.spanLengths.length).toBe(1)
    expect(main.plan!.spans.length).toBe(1)
    expect(JSON.stringify(main.hooks)).toBe(firstTwo)
    expect(main.spanLengths[0]).toBeCloseTo(firstSpan, 6)
    expect(main.ringsCount).toBe(2)
    const engine = planRun({hooks: main.hooks, spanLengths: main.spanLengths, type: STRING_TYPES[0], floorY: main.floorY, clearanceCm: main.walkUnderCm})
    expect(view(main).bulbCount).toBe(engine.bulbs.length)
    expect(main.doneEnabled).toBe(true)
    expect(hooksBefore === JSON.stringify(main.hooks)).toBe(false)

    await press(it, "UndoButton")
    expect(main.hooks.length).toBe(1)
    expect(main.spanLengths.length).toBe(0)
    expect(main.plan!.spans.length).toBe(0)
    expect(view(main).bulbCount).toBe(0)
    expect(main.doneEnabled).toBe(false)
    expect(main.statusText).toBe("Now pinch where the string ends" + floorSuffix(main))

    await press(it, "UndoButton")
    expect(main.hooks.length).toBe(0)
    expect(main.undoEnabled).toBe(false)
    expect(ui(main).getUndoAlpha()).toBeCloseTo(0.4, 3)
    expect(main.statusText).toBe("Pinch high on a wall to place the first hook" + floorSuffix(main))
    await resetLens(main)
  }
}
