import {DefaultLeafInteractor} from "Leaf.lspkg/Interactors/interactor/DefaultLeafInteractor"
import {findInteractablesByName} from "Leaf.lspkg/Interactors/InteractableUtils"
import {findSceneObjectByName, sleep} from "Leaf.lspkg/Utils/common/Utils"
import {StringTheoryMain} from "../StringTheoryMain"
import {StringTheoryControlsUI} from "../StringTheoryControlsUI"
import {StringTheoryShoppingCardUI} from "../StringTheoryShoppingCardUI"
import {StringTheoryStringView} from "../StringTheoryStringView"
import {StringTheoryWorldLabelsUI} from "../StringTheoryWorldLabelsUI"
import {P3} from "../Core/StringTheoryCore"

export function getMain(): StringTheoryMain {
  const root = findSceneObjectByName("StringTheoryRoot")
  if (!root) throw new Error("StringTheoryRoot not found")
  const m = root.getComponent(StringTheoryMain.getTypeName()) as StringTheoryMain
  if (!m) throw new Error("StringTheoryMain component not found on StringTheoryRoot")
  return m
}

export function ui(m: StringTheoryMain): StringTheoryControlsUI {
  return (m as any).controlsUI as StringTheoryControlsUI
}
export function card(m: StringTheoryMain): StringTheoryShoppingCardUI {
  return (m as any).cardUI as StringTheoryShoppingCardUI
}
export function view(m: StringTheoryMain): StringTheoryStringView {
  return (m as any).stringView as StringTheoryStringView
}

export function labels(m: StringTheoryMain): StringTheoryWorldLabelsUI {
  return (m as any).labelsUI as StringTheoryWorldLabelsUI
}

/**
 * Turn the stand-in room on, exactly as Main does in a room whose hit test finds no surface.
 * In the Sunlit Room hit tests work, so the stand-in planes are off; the real-pinch scenarios use them as the
 * pinchable wall Interactables (a real World Query pinch cannot be targeted by LEAF).
 */
export async function useStandIn(m: StringTheoryMain): Promise<void> {
  ;(m as any).standIn.setActive(true)
  await sleep(300)
}

/** Status lines get " (floor assumed)" appended when the floor probe found no floor. */
export function floorSuffix(m: StringTheoryMain): string {
  return m.floorAssumed ? " (floor assumed)" : ""
}

/** World position of the shopping card panel and of the camera (for the 'card comes to me' check). */
export function cardAndCameraPos(m: StringTheoryMain): {card: vec3; cam: vec3} {
  const panel = (card(m) as any).panel as SceneObject
  const cam = ((m as any).cameraObj as SceneObject).getTransform().getWorldPosition()
  return {card: panel.getTransform().getWorldPosition(), cam}
}

export function findInter(name: string) {
  const i = findInteractablesByName(name, undefined, true)[0]
  if (!i) throw new Error(`Interactable "${name}" not found or not enabled`)
  return i
}

/** Real press of a UIKit button by object name. */
export async function press(it: DefaultLeafInteractor, name: string): Promise<void> {
  await it.trigger(findInter(name))
  await sleep(300)
}

/** Return the Lens to a clean plan-mode state with no hooks and the bistro type. */
export async function resetLens(m: StringTheoryMain): Promise<void> {
  m.pressPlan()
  for (let i = 0; i < 80 && (m.hooks.length > 0 || m.typeId !== "bistro"); i++) {
    if (m.hooks.length > 0) m.undo()
    else m.cycleType()
  }
  m.setWalkUnder(200)
  await sleep(300)
}

export function p3(v: vec3): P3 {
  return {x: v.x, y: v.y, z: v.z}
}
