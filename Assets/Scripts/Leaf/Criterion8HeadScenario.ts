import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {sleep} from "Leaf.lspkg/Utils/common/Utils"
import {cmText} from "../Core/StringTheoryCore"
import {getMain, resetLens} from "./StringTheoryLeafHelpers"

/**
 * Round 4: the live head label. Standing under a span (eye within 40 cm sideways of its line) labels the bulb nearest
 * your head with its clearance from the top of the head (eye height + 11 cm): amber "clears your head by N", red
 * "hits your head"; it hides when you step out from under the string, and in Lights mode. LEAF cannot move the preview
 * camera, so the eye position goes through Main.setEyeOverride (the same code path the camera drives).
 */
@component
export class Criterion8HeadScenario extends Scenario {
  async run(): Promise<void> {
    await sleep(1500)
    const main = getMain()
    await resetLens(main)
    const fy = main.floorY
    main.placeHookAt(new vec3(-100, fy + 250, -300))
    main.placeHookAt(new vec3(100, fy + 250, -300))
    await sleep(400)
    expect(main.hooks.length).toBe(2)
    main.setEyeOverride(null)

    // Far from the line: no label.
    main.setEyeOverride(new vec3(0, fy + 160, 200))
    await sleep(100)
    expect(main.headLabelVisible).toBe(false)

    // Under the line, 20 cm sideways: the nearest bulb's clearance from head top (eye + 11 cm).
    const eye = new vec3(0, fy + 160, -280)
    main.setEyeOverride(eye)
    await sleep(100)
    let nearest = main.plan!.bulbs[0]
    let nd = Infinity
    for (const b of main.plan!.bulbs) {
      const d = Math.hypot(b.position.x - eye.x, b.position.z - eye.z)
      if (d < nd) { nd = d; nearest = b }
    }
    const clear = nearest.bulbBottom - (eye.y + 11)
    print(`[C8] clear=${clear.toFixed(1)} text="${main.headLabelText}"`)
    expect(clear).toBeGreaterThan(0)
    expect(main.headLabelVisible).toBe(true)
    expect(main.headLabelText).toBe("clears your head by " + cmText(clear))
    expect(main.headLabelRed).toBe(false)

    // Taller person (Q/E raise the eye): the label goes red.
    const tall = new vec3(0, nearest.bulbBottom - 5, -280)
    main.setEyeOverride(tall)
    await sleep(100)
    expect(main.headLabelText).toBe("hits your head")
    expect(main.headLabelRed).toBe(true)

    // Step 60 cm out from under the string: hidden again.
    main.setEyeOverride(new vec3(0, fy + 160, -230))
    await sleep(100)
    expect(main.headLabelVisible).toBe(false)

    // Walking along the string updates the number (it follows the nearest bulb).
    main.setEyeOverride(new vec3(-80, fy + 160, -300))
    await sleep(100)
    expect(main.headLabelVisible).toBe(true)
    const t1 = main.headLabelText
    main.setEyeOverride(new vec3(0, fy + 160, -300))
    await sleep(100)
    expect(main.headLabelText === t1).toBe(false)

    // Lights mode hides it.
    main.pressLights()
    await sleep(100)
    expect(main.headLabelVisible).toBe(false)
    main.setEyeOverride(null)
    await resetLens(main)
  }
}
