import unittest

from pipelines.clinical.evaluation.contracts import CompetencyDecision
from pipelines.clinical.mini_cex.evaluation import validate_minicex_decision


class MiniCEXDecisionTests(unittest.TestCase):
    def test_unexplained_not_observed_is_rejected(self):
        for comment in (None, "", "   "):
            with self.subTest(comment=comment), self.assertRaises(ValueError):
                validate_minicex_decision(CompetencyDecision(
                    status="NOT_OBSERVED", comment=comment), ["learner"], [1, 2])

    def test_explained_not_observed_stays_unassessed(self):
        decision = CompetencyDecision(status="NOT_OBSERVED", comment="Không có dữ liệu liên quan.")
        self.assertIs(validate_minicex_decision(decision, ["learner"], [1, 2]), decision)
        self.assertIsNone(decision.level)
        self.assertEqual(decision.evidence_ids, [])

    def test_low_level_with_valid_source_is_accepted(self):
        decision = CompetencyDecision(status="ASSESSED", level=1,
            comment="Có thể hiện nhưng chưa đầy đủ.", evidence_ids=["learner"])
        self.assertIs(validate_minicex_decision(decision, ["learner"], [1, 2]), decision)
        with self.assertRaises(ValueError):
            validate_minicex_decision(decision, ["other"], [1, 2])
        with self.assertRaises(ValueError):
            validate_minicex_decision(decision, ["learner"], [2, 3])
