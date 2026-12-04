import {scenariosIndex} from "Leaf.lspkg/Scenarios/decorator/ScenarioIndexDecorator"
import {ScenarioMetadata} from "Leaf.lspkg/Scenarios/scenario/ScenarioMetadata"
import {Criterion1HooksScenario} from "./Criterion1HooksScenario"
import {Criterion2DragScenario} from "./Criterion2DragScenario"
import {Criterion3ClearanceScenario} from "./Criterion3ClearanceScenario"
import {Criterion4DoneScenario} from "./Criterion4DoneScenario"
import {Criterion5LightsScenario} from "./Criterion5LightsScenario"
import {Criterion6SliderScenario} from "./Criterion6SliderScenario"
import {Criterion7UndoScenario} from "./Criterion7UndoScenario"
import {Criterion8HeadScenario} from "./Criterion8HeadScenario"

@component
export class LeafIndex extends BaseScriptComponent {
  @scenariosIndex
  static scenariosIndex: ScenarioMetadata[] = [
    {id: "c1-hooks-and-default-sag", typename: Criterion1HooksScenario.getTypeName()},
    {id: "c2-drag-lowest-bulb", typename: Criterion2DragScenario.getTypeName()},
    {id: "c3-clearance-red-bulbs", typename: Criterion3ClearanceScenario.getTypeName()},
    {id: "c4-done-card-matches-planrun", typename: Criterion4DoneScenario.getTypeName()},
    {id: "c5-lights-and-plan", typename: Criterion5LightsScenario.getTypeName()},
    {id: "c6-walk-under-slider", typename: Criterion6SliderScenario.getTypeName()},
    {id: "c7-undo-last-hook", typename: Criterion7UndoScenario.getTypeName()},
    {id: "c8-head-clearance-label", typename: Criterion8HeadScenario.getTypeName()},
  ]
}
