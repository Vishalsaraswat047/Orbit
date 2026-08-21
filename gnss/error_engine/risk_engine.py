"""Risk engine (spec section 18).

A simple, transparent risk score based on:

    current error + predicted error + error growth rate + uncertainty

Output levels: LOW / MEDIUM / HIGH / CRITICAL.

Thresholds are CONFIGURABLE and documented in README.md. They are internal
reference thresholds only - they are NOT claimed to be official ISRO
thresholds.
"""
from __future__ import annotations

from dataclasses import dataclass, field
from enum import Enum


class RiskLevel(str, Enum):
    LOW = "LOW"
    MEDIUM = "MEDIUM"
    HIGH = "HIGH"
    CRITICAL = "CRITICAL"


@dataclass
class RiskThresholds:
    """Documented, configurable risk thresholds.

    * current/predicted thresholds: clock error in ns, ephemeris error in m
    * growth threshold: slope of error per epoch
    * uncertainty threshold: half-width of the 90% prediction interval
    Values are reference values calibrated on the prototype dataset.
    """
    clock_ns: tuple[float, float, float] = (0.5, 1.5, 3.0)
    ephem_m: tuple[float, float, float] = (0.4, 1.2, 2.4)
    growth_per_epoch: tuple[float, float, float] = (0.01, 0.03, 0.08)
    uncertainty: tuple[float, float, float] = (0.5, 1.5, 3.0)
    weights: dict[str, float] = field(default_factory=lambda: {
        "current": 0.30, "predicted": 0.35, "growth": 0.20, "uncertainty": 0.15,
    })


def _level(value: float, thresholds: tuple[float, float, float]) -> int:
    if value >= thresholds[2]:
        return 3
    if value >= thresholds[1]:
        return 2
    if value >= thresholds[0]:
        return 1
    return 0


def evaluate_risk(
    parameter_type: str,
    current_error: float,
    predicted_error: float,
    growth_per_epoch: float,
    uncertainty_half_width: float,
    thresholds: RiskThresholds | None = None,
) -> dict:
    """Evaluate risk for a satellite parameter error forecast."""
    t = thresholds or RiskThresholds()
    if parameter_type == "ephemeris":
        cur_th, pred_th, growth_th = t.ephem_m, t.ephem_m, t.growth_per_epoch
    else:
        cur_th, pred_th, growth_th = t.clock_ns, t.clock_ns, t.growth_per_epoch

    l_current = _level(abs(current_error), cur_th)
    l_predicted = _level(abs(predicted_error), pred_th)
    l_growth = _level(abs(growth_per_epoch), growth_th)
    l_unc = _level(abs(uncertainty_half_width), t.uncertainty)

    score = (
        t.weights["current"] * l_current
        + t.weights["predicted"] * l_predicted
        + t.weights["growth"] * l_growth
        + t.weights["uncertainty"] * l_unc
    )  # 0..3 scale

    if score >= 2.5:
        level = RiskLevel.CRITICAL
    elif score >= 1.75:
        level = RiskLevel.HIGH
    elif score >= 1.0:
        level = RiskLevel.MEDIUM
    else:
        level = RiskLevel.LOW

    reasons: list[str] = []
    if l_current >= 2:
        reasons.append(f"Elevated current error ({current_error:+.3f})")
    if l_predicted >= 2:
        reasons.append(f"Predicted error build-up ({predicted_error:+.3f})")
    if l_growth >= 2:
        reasons.append(f"Rapid error growth ({growth_per_epoch:+.4f}/epoch)")
    if l_unc >= 2:
        reasons.append(f"High forecast uncertainty (+/-{uncertainty_half_width:.3f})")
    if not reasons:
        reasons.append("Nominal error behaviour")

    return {
        "level": level.value,
        "score": round(float(score), 3),
        "reasons": reasons,
        "components": {
            "current": l_current,
            "predicted": l_predicted,
            "growth": l_growth,
            "uncertainty": l_unc,
        },
    }


def default_risk_thresholds() -> dict:
    t = RiskThresholds()
    return {
        "clock_ns": list(t.clock_ns),
        "ephem_m": list(t.ephem_m),
        "growth_per_epoch": list(t.growth_per_epoch),
        "uncertainty": list(t.uncertainty),
        "weights": t.weights,
        "note": "Reference thresholds calibrated on the prototype dataset. "
                "Not official ISRO thresholds.",
    }