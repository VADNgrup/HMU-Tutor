import json
from hashlib import sha256
from dataclasses import dataclass, field
from models.clinical.medical_record import ObjectiveFinding
from collections.abc import Sequence
from core.context import UnifiedContext
from core.stream_bus import StreamBus
from models.clinical.enums import InteractionActor, InteractionType
from models.clinical.guideline import ClinicalGuideline, GuidelineRef, GuidelineAction
from pipelines import BasePipeline, PipelineResult, PipelineState, run_step
from services.llm.client import LLMClient
from .action_parser import PARSER_VERSION, ParsedAction, parse_actions

# =========== Build lookup facts ==============

@dataclass(frozen=True)
class LookupFact:
    fact_id: str
    action_code: str
    type: str
    result: str
    qualifiers: dict[str, str] = field(default_factory=dict)
    critical_finding: bool = False
    image_url: str | None = None

def fact_id(action_code: str, qualifiers: dict[str, str]) -> str:
    key = json.dumps([action_code, qualifiers], sort_keys=True, ensure_ascii=False, separators=(",", ":"))
    return sha256(key.encode("utf-8")).hexdigest()


def build_case_actions(objective: ObjectiveFinding) -> list[GuidelineAction]:
    catalog = {}
    groups = [("PHYSICAL_EXAM", objective.physical_examination),
              ("INVESTIGATION", objective.investigations),
              ("VITAL_SIGN", objective.vital_signs.measurements if objective.vital_signs else [])]
    for action_type, items in groups:
        for item in items:
            if not item.action_code:
                continue
            name = item.examination if action_type == "PHYSICAL_EXAM" else item.name
            definition = catalog.get(item.action_code)
            if definition is None:
                definition = GuidelineAction(action_code=item.action_code, type=action_type,
                                             name=name, description=name,
                                             qualifiers={key: [value] for key, value in item.qualifiers.items()})
                catalog[item.action_code] = definition
            elif definition.type != action_type or set(definition.qualifiers) != set(item.qualifiers):
                raise ValueError("Inconsistent case action definitions")
            else:
                if name != definition.name and name not in definition.aliases:
                    definition.aliases.append(name)
                for key, value in item.qualifiers.items():
                    if value not in definition.qualifiers[key]:
                        definition.qualifiers[key].append(value)
    for definition in catalog.values():
        sides = definition.qualifiers.get("side", [])
        if sides and set(sides) <= {"LEFT", "RIGHT", "BILATERAL"}:
            definition.qualifiers["side"] = ["LEFT", "RIGHT", "BILATERAL"]
    return list(catalog.values())


def merge_catalog(catalog: dict[str, GuidelineAction], case_actions: Sequence[GuidelineAction]):
    merged = {code: action.model_copy(deep=True) for code, action in catalog.items()}
    for action in case_actions:
        existing = merged.get(action.action_code)
        if existing is None:
            merged[action.action_code] = action.model_copy(deep=True)
            continue
        if existing.type != action.type or set(existing.qualifiers) != set(action.qualifiers):
            raise ValueError("Conflicting guideline/case action definitions")
        for key, values in action.qualifiers.items():
            existing.qualifiers[key] = sorted(set(existing.qualifiers[key]) | set(values))
        existing.aliases = sorted(set(existing.aliases + action.aliases + [action.name]) - {existing.name})
    return merged


def build_lookup_facts(objective: ObjectiveFinding) -> list[LookupFact]:
    facts = [
        LookupFact(fact_id=fact_id(item.action_code, item.qualifiers), action_code=item.action_code,
                   type="PHYSICAL_EXAM", qualifiers=dict(item.qualifiers),
                   result=item.finding, critical_finding=item.critical)
        for item in objective.physical_examination
        if item.action_code and item.finding.strip()
    ]
    facts.extend(
        LookupFact(fact_id=fact_id(item.action_code, item.qualifiers), action_code=item.action_code,
                   type="INVESTIGATION", qualifiers=dict(item.qualifiers), result=item.result,
                   image_url=item.image_url)
        for item in objective.investigations
        if item.action_code and item.available_on_request and item.result.strip()
    )
    vitals = objective.vital_signs
    if vitals is not None:
        for item in vitals.measurements:
            if isinstance(item.value, str) and not item.value.strip():
                continue
            result = f"{item.name}: {item.value}"
            if item.unit:
                result += f" {item.unit}"
            if item.context:
                result += f" ({item.context})"
            facts.append(LookupFact(
                fact_id=fact_id(item.action_code, item.qualifiers), action_code=item.action_code, type="VITAL_SIGN",
                result=result, qualifiers=dict(item.qualifiers), critical_finding=item.critical,
            ))
        vital_keys = [
            (fact.action_code, tuple(sorted(fact.qualifiers.items())))
            for fact in facts if fact.type == "VITAL_SIGN"
        ]
        if len(set(vital_keys)) != len(vital_keys):
            raise ValueError("Vital sign action/qualifiers must have a single value within a case")
    if len({fact.fact_id for fact in facts}) != len(facts):
        raise ValueError("Lookup fact_ids must be unique within a case")
    return facts

# ===== Execute clinical lookup =====

def execute_actions(
    actions: list[ParsedAction],
    catalog: dict[str, GuidelineAction],
    facts: Sequence[LookupFact],
    allowed_types: set[str]
) -> list[dict]:
    outcomes = []
    for action in actions:
        definition = catalog.get(action.action_code)
        outcome = {**action.model_dump(), "type": definition.type if definition else None,
                   "status": "SKIPPED", "fact_ids": [], "result": None}
        if action.intent != "REQUEST":
            pass
        elif definition is None or definition.type not in allowed_types:
            outcome["status"] = "UNSUPPORTED"
        elif (set(action.qualifiers) != set(definition.qualifiers) or any(
            value not in definition.qualifiers.get(key, []) for key, value in action.qualifiers.items()
        )):
            outcome["status"] = "NEEDS_CLARIFICATION"
        elif any(a.action_code == action.action_code and a.intent != "REQUEST" for a in actions):
            outcome["status"] = "NEEDS_CLARIFICATION"
        else:
            matches = [f for f in facts if f.action_code == action.action_code
                       and f.type == definition.type and f.qualifiers == action.qualifiers]
            if not matches and action.qualifiers.get("side") == "BILATERAL":
                sides = []
                for side in ("LEFT", "RIGHT"):
                    qualifiers = {**action.qualifiers, "side": side}
                    found = [f for f in facts if f.action_code == action.action_code
                             and f.type == definition.type and f.qualifiers == qualifiers]
                    if len(found) > 1:
                        outcome["status"] = "NEEDS_CLARIFICATION"
                        break
                    sides.extend(found)
                else:
                    if len(sides) == 2:
                        outcome.update(status="EXECUTED", fact_ids=[f.fact_id for f in sides],
                                       result="LEFT: " + sides[0].result + "\nRIGHT: " + sides[1].result)
                    else:
                        outcome["status"] = "UNAVAILABLE"
            elif not matches:
                outcome["status"] = "UNAVAILABLE"
            elif len(matches) != 1:
                outcome["status"] = "NEEDS_CLARIFICATION"
            else:
                outcome.update(status="EXECUTED", fact_ids=[matches[0].fact_id], result=matches[0].result)
        outcomes.append(outcome)
        images = [f.image_url for f in facts if f.fact_id in outcome["fact_ids"] and f.image_url]
        if images:
            outcome["image_url"] = images[0]
            if len(images) > 1:
                outcome["image_urls"] = images
    return outcomes

async def load_guideline_catalog(refs: Sequence[GuidelineRef]) -> dict[str, GuidelineAction]:
    catalog = {}
    for ref in refs:
        guideline = await ClinicalGuideline.get(ref.guideline_id)
        if guideline is None or guideline.revision != ref.revision:
            raise ValueError("Pinned guideline revision is unavailable")
        for action in guideline.actions:
            previous = catalog.get(action.action_code)
            if previous is not None and previous != action:
                raise ValueError("Conflicting guideline action definitions")
            catalog[action.action_code] = action
    return catalog


class ClinicalLookupPipeline(BasePipeline):
    allowed_types: set[str] = set()
    interaction_type = InteractionType.CLINICAL_ACTION
    result_type = "investigation"

    def __init__(self, llm: LLMClient, guideline_refs: Sequence[GuidelineRef],
                 facts: Sequence[LookupFact], case_actions: Sequence[GuidelineAction] = ()) -> None:
        self._llm, self._refs, self._facts = llm, tuple(guideline_refs), tuple(facts)
        self._case_actions = tuple(case_actions)

    async def run(self, context: UnifiedContext, stream: StreamBus) -> PipelineResult:
        state = PipelineState()

        async def lookup():
            catalog = await load_guideline_catalog(self._refs)
            guideline_codes = set(catalog)
            catalog = merge_catalog(catalog, self._case_actions)
            if not catalog:
                return []
            parsed = await parse_actions(self._llm, context.user_message or "", list(catalog.values()))
            outcomes = execute_actions(parsed.actions, catalog, self._facts, self.allowed_types)
            for outcome in outcomes:
                outcome["in_guideline"] = outcome["action_code"] in guideline_codes
            return outcomes

        outcomes = await run_step(name="clinical_lookup", operation=lookup, stream=stream, state=state, source=self.name)
        executed = [a for a in outcomes if a["status"] == "EXECUTED"]
        labels = {"SKIPPED": "Không thực hiện",
                  "UNSUPPORTED": "Chưa hỗ trợ",
                  "UNAVAILABLE": "Ca chưa có dữ liệu",
                  "NEEDS_CLARIFICATION": "Cần làm rõ"}
        content = "\n".join(a["result"] if a["status"] == "EXECUTED" else
                            f"{a['source_text']}: {labels[a['status']]}" for a in outcomes)
        return PipelineResult(pipeline_name=self.name, public_output={
            "actor": InteractionActor.SYSTEM.value, "interaction_type": self.interaction_type.value,
            "content": content or "Chưa có danh mục guideline hoặc yêu cầu hành động phù hợp.",
            "status": "matched" if executed else "not_found", "result_type": self.result_type,
            "requested_term": context.user_message or "", "lookup": {"actions": outcomes},
        }, private_output={
            "lookup": {"actions": outcomes}, "parser_version": PARSER_VERSION,
            "guideline_refs": [r.model_dump(mode="json") for r in self._refs],
            "critical_finding": any(f.critical_finding for f in self._facts
                                    if any(f.fact_id in a["fact_ids"] for a in executed)),
        }, steps=state.steps)

class PhysicalExamPipeline(ClinicalLookupPipeline):
    name = "mini_cex_physical_exam_lookup"
    allowed_types = {"PHYSICAL_EXAM", "VITAL_SIGN"}
    interaction_type = InteractionType.PHYSICAL_EXAM
    result_type = "physical_exam"

class InvestigationPipeline(ClinicalLookupPipeline):
    name = "mini_cex_investigation_lookup"
    allowed_types = {"INVESTIGATION"}
    interaction_type = InteractionType.INVESTIGATION
    result_type = "investigation"
