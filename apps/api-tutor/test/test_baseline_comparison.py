"""Regression for Linux/Windows floating-point differences in the CI log."""
import pytest

from test_helpers import assert_baseline


BASELINE = {
    "MK1.theta": 0.8992856558817418,
    "MK2.sd": 0.5447984688871854,
    "PC2.theta": 1.5296441781450584e-17,
    "MK1.level": 3,
    "MK1.COPD.count": 0,
    "MK1.COPD.status": "insufficient_evidence",
    "PC2.level": None,
}


def test_accepts_values_from_linux_ci_log():
    actual = {**BASELINE, "MK1.theta": 0.8992856558817416,
              "MK2.sd": 0.544798468887185,
              "PC2.theta": -2.5577980121252862e-17}
    assert_baseline(actual, BASELINE)


@pytest.mark.parametrize("change", [
    {"MK1.theta": BASELINE["MK1.theta"] + 1e-6},
    {"MK2.sd": BASELINE["MK2.sd"] + 1e-6},
    {"PC2.theta": float("nan")},
    {"MK1.level": 4},
    {"MK1.COPD.count": 1},
    {"MK1.COPD.status": "estimated"},
    {"PC2.level": 1},
    {"unexpected.count": 0},
])
def test_rejects_changed_baseline(change):
    with pytest.raises(AssertionError):
        assert_baseline({**BASELINE, **change}, BASELINE)


def test_rejects_missing_baseline_field():
    actual = dict(BASELINE)
    del actual["MK1.level"]
    with pytest.raises(AssertionError):
        assert_baseline(actual, BASELINE)
