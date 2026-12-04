import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {sleep} from "Leaf.lspkg/Utils/common/Utils"
import {DefaultLeafInteractor} from "Leaf.lspkg/Interactors/interactor/DefaultLeafInteractor"
import {STRING_TYPES, cmText, planRun, shoppingList} from "../Core/StringTheoryCore"
import {card, cardAndCameraPos, findInter, getMain, labels, press, resetLens, useStandIn, view} from "./StringTheoryLeafHelpers"

/** Criterion 4: Done shows a card whose numbers equal planRun for the hooks placed; ring (cyan, labelled) at each hook. */
@component
export class Criterion4DoneScenario extends Scenario {
  async run(): Promise<void> {
    await sleep(1500)
    const main = getMain()
    await resetLens(main)
    const it = new DefaultLeafInteractor()
    await useStandIn(main)
    // Real pinches for three hooks: back wall, left wall, back wall again.
    await it.trigger(findInter("BackWall"))
    await sleep(200)
    await it.trigger(findInter("LeftWall"))
    await sleep(200)
    await it.trigger(findInter("BackWall"))
    await sleep(300)
    expect(main.hooks.length).toBe(3)
    // Plan mode: a bright ring around every hook already, not cyan yet, no hook labels shown.
    expect(main.ringsCount).toBe(3)
    expect(main.ringsCyan).toBe(false)

    await press(it, "DoneButton")
    expect(main.mode).toBe("done")
    expect(main.cardVisible).toBe(true)

    const expected = planRun({
      hooks: main.hooks,
      spanLengths: main.spanLengths,
      type: STRING_TYPES[0],
      floorY: main.floorY,
      clearanceCm: main.walkUnderCm,
    })
    // Card: each item once, in order. The item line is the engine's shoppingList line with the first comma
    // of the type name moved into parentheses.
    const engineItem = shoppingList(expected, STRING_TYPES[0])[0]
    const item = engineItem.replace(", ", " (") + ")"
    const lines = card(main).getCardText().split("\n").map((l) => l.trim()).filter((l) => l.length > 0)
    print(`[C4] card lines: ${JSON.stringify(lines)}`)
    print(`[C4] planRun strings=${expected.stringsNeeded} spare=${cmText(expected.spareCm)} hooks=${expected.hooksNeeded}`)
    const wanted = ["What to buy", item, `${expected.hooksNeeded} hooks`, `Spare ${cmText(expected.spareCm)}: wrap it at the last hook`, "Edit"]
    expect(lines.length).toBe(wanted.length)
    for (let i = 0; i < wanted.length; i++) expect(lines[i]).toBe(wanted[i])
    expect(main.plan!.stringsNeeded).toBe(expected.stringsNeeded)
    expect(main.plan!.hooksNeeded).toBe(3)
    // The card comes to me: about 1 m in front of the camera at eye level, and it stays put in the room.
    const pos0 = cardAndCameraPos(main)
    const dx = pos0.card.x - pos0.cam.x
    const dz = pos0.card.z - pos0.cam.z
    const horiz = Math.sqrt(dx * dx + dz * dz)
    print(`[C4] card at ${horiz.toFixed(1)} cm ahead, dy=${(pos0.card.y - pos0.cam.y).toFixed(1)} cm`)
    expect(horiz).toBeGreaterThan(90)
    expect(horiz).toBeLessThan(110)
    expect(Math.abs(pos0.card.y - pos0.cam.y)).toBeLessThan(10)
    await sleep(600)
    const pos1 = cardAndCameraPos(main)
    expect(pos1.card.distance(pos0.card)).toBeLessThan(0.5)
    // Ring at each hook, now cyan, and a label on each ("hook 2 · 2.41 m up").
    expect(main.ringsCount).toBe(3)
    expect(main.ringsCyan).toBe(true)
    expect(view(main).ringsVisible).toBe(true)
    expect(labels(main).hookLabelCount()).toBe(3)
    await press(it, "EditButton")
    expect(main.mode).toBe("plan")
    expect(main.cardVisible).toBe(false)
    await resetLens(main)
  }
}
