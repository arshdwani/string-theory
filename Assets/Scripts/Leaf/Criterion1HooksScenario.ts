import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {sleep} from "Leaf.lspkg/Utils/common/Utils"
import {DefaultLeafInteractor} from "Leaf.lspkg/Interactors/interactor/DefaultLeafInteractor"
import {STRING_TYPES, defaultLength, lowestPoint, solveSpan} from "../Core/StringTheoryCore"
import {findInter, getMain, resetLens, useStandIn, view} from "./StringTheoryLeafHelpers"

/** Criterion 1: pinching two wall points places two hooks and draws a sagging string; default dip 8% of span; bulbs every 30.5 cm. */
@component
export class Criterion1HooksScenario extends Scenario {
  async run(): Promise<void> {
    await sleep(1500)
    const main = getMain()
    await resetLens(main)
    const it = new DefaultLeafInteractor()
    await useStandIn(main)

    // Real pinches on the stand-in wall Interactables (BackWall then LeftWall).
    await it.trigger(findInter("BackWall"))
    await sleep(300)
    expect(main.hooks.length).toBe(1)
    await it.trigger(findInter("LeftWall"))
    await sleep(300)
    expect(main.hooks.length).toBe(2)
    expect(main.hookSource).toBe("standin")

    const a = main.hooks[0]
    const b = main.hooks[1]
    const expectedLen = defaultLength(a, b)
    expect(main.spanLengths.length).toBe(1)
    expect(main.spanLengths[0]).toBeCloseTo(expectedLen, 2)

    const span = solveSpan(a, b, main.spanLengths[0])
    const low = lowestPoint(span)
    const dx = b.x - a.x
    const dz = b.z - a.z
    const h = Math.sqrt(dx * dx + dz * dz)
    const dip = Math.min(60, Math.max(5, 0.08 * h))
    expect(low.y).toBeCloseTo(Math.min(a.y, b.y) - dip, 1)
    print(`[C1] h=${h.toFixed(1)} dip=${dip.toFixed(2)} lowestY=${low.y.toFixed(2)} lowerHook=${Math.min(a.y, b.y).toFixed(2)}`)

    // Bistro bulbs every 30.5 cm along the wire.
    expect(main.typeId).toBe("bistro")
    const t = STRING_TYPES[0]
    expect(t.bulbSpacingCm).toBe(30.5)
    const plan = main.plan!
    expect(plan.spans.length).toBe(1)
    const bulbs = plan.bulbs
    const expectedCount = Math.floor((main.spanLengths[0] - t.firstBulbCm) / t.bulbSpacingCm + 1e-9) + 1
    expect(bulbs.length).toBe(expectedCount)
    for (let i = 1; i < bulbs.length; i++) {
      expect(bulbs[i].sAlongRun - bulbs[i - 1].sAlongRun).toBeCloseTo(30.5, 3)
    }
    // Rendered: the view drew the same number of bulbs and the sag exists (wire below the hooks).
    expect(view(main).bulbCount).toBe(bulbs.length)
    expect(low.y < Math.min(a.y, b.y)).toBe(true)
    await resetLens(main)
  }
}
