"""Level eligibility changes; posterior inference keeps using all valid evidence."""
from types import SimpleNamespace

import pytest
from models.learning_irt import IRTItem, IRTNode, IRTPolicy
from models.tutor.learning_profile import CompetencyProgress, CompetencyTopicProgress, DomainCompetencyProgress
from services.learning.irt_inference import Node, infer


def config():
    return IRTNode(loading=0.8, sd=0.6, cutpoints=[-4, -3, -2, -1, 0])


def leaf(count, skill=False):
    output = CompetencyProgress(competency_code="PC") if skill else CompetencyTopicProgress(topic_code="T")
    evidence = [SimpleNamespace(irt=IRTItem(a=1), result={"correct": True}) for _ in range(count)]
    return Node(config(), output, evidence)


@pytest.mark.parametrize("count", [0, 1, 4, 5])
def test_skill_requires_minimum_evidence(count):
    skill = leaf(count, skill=True)
    infer(skill, IRTPolicy(min_evidence=5, max_sd=3))
    assert (skill.output.level is not None) == (count >= 5)
    assert skill.output.estimate.status == ("estimated" if count >= 5 else "insufficient_evidence")
    assert skill.output.estimate.theta is not None


@pytest.mark.parametrize("counts,required,assigned", [
    ([4, 4], 2, False), ([5, 4], 2, False), ([5, 5], 2, True),
    ([5, 5, 4], 3, False), ([5, 5, 5], 3, True), ([5], 2, True),
])
def test_parent_requires_children_with_levels(counts, required, assigned):
    competency = Node(config(), CompetencyProgress(competency_code="MK"), children=[leaf(n) for n in counts])
    domain = Node(config(), DomainCompetencyProgress(domain_code="D"), children=[competency])
    infer(domain, IRTPolicy(min_evidence=5, min_children=required, max_sd=3))
    for node in (competency, domain):
        assert (node.output.level is not None) == assigned
        assert node.output.estimate.evidence_count == sum(counts)
        assert node.output.estimate.theta > 0
        assert node.output.estimate.status == ("estimated" if assigned else "insufficient_evidence")


def test_gating_does_not_discard_posterior_information():
    topics = [leaf(3), leaf(3)]
    competency = Node(config(), CompetencyProgress(competency_code="MK"), children=topics)
    domain = Node(config(), DomainCompetencyProgress(domain_code="D"), children=[competency])
    nodes = topics + [competency, domain]
    infer(domain, IRTPolicy(min_evidence=1, max_sd=3))
    before = [node.output.estimate.model_copy(deep=True) for node in nodes]
    assert all(node.output.level is not None for node in nodes)
    infer(domain, IRTPolicy(min_evidence=5, max_sd=3))
    for node, original in zip(nodes, before):
        assert node.output.level is None
        assert node.output.estimate.theta == original.theta
        assert node.output.estimate.sd == original.sd
        assert node.output.estimate.milestone_probabilities == original.milestone_probabilities


def test_unconfigured_child_does_not_relax_coverage_requirement():
    missing = leaf(5)
    missing.config = None
    parent = Node(config(), CompetencyProgress(competency_code="MK"), children=[leaf(5), missing])
    infer(parent, IRTPolicy(min_evidence=5, min_children=2, max_sd=3))
    assert parent.output.level is None
    assert parent.output.estimate.status == "insufficient_evidence"


def test_enough_evidence_without_a_child_level_does_not_count_as_coverage():
    uncertain = leaf(5)
    uncertain.config.cutpoints = [0, 1, 2, 3, 4]
    for item in uncertain.evidence:
        item.irt = IRTItem(a=0.001)
    parent = Node(config(), CompetencyProgress(competency_code="MK"), children=[leaf(5), uncertain])
    infer(parent, IRTPolicy(min_evidence=5, min_children=2, max_sd=3))
    assert uncertain.output.estimate.evidence_count == 5
    assert uncertain.output.level is None
    assert parent.output.level is None
