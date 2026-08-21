"""Generate the reference dataset for GNSS-PREDICT.

This script builds the time-series dataset that feeds the PS-117 error
forecasting pipeline. It is a clearly-labelled PROTOTYPE / REFERENCE dataset
(spec section 12): no real ISRO operational uploaded-vs-modelled data is
available, so the physical behaviour is simulated and the architecture is
kept ready for real data via the source adapter layer.

The first five epochs of SAT-01 are EXACTLY the mock sample provided by the
project owner (data/raw/mock_seed.csv). All other epochs are synthetic
extensions that follow the same physical model visible in that sample:

  * Error build-up is measured since the most recent parameter UPLOAD.
  * Right after an upload the error is near zero, then grows with time
    (clock error ~ linear with a small quadratic term; ephemeris error
    grows with a decreasing rate), with small random perturbations.
  * Parameter re-uploads (daily per satellite) reset the error, producing
    the repeating build-up pattern that ML models must learn.

Columns exactly match the owner-provided mock table so the ingestion layer
can load either file with the same parser.

Usage:
    python scripts/generate_reference_dataset.py
"""
from __future__ import annotations

import csv
from pathlib import Path

import numpy as np

DAYS = 7
EPOCH_MIN = 15
EPOCHS_PER_DAY = int(24 * 60 / EPOCH_MIN)  # 96
N_EPOCHS = DAYS * EPOCHS_PER_DAY  # 672
SATELLITES = [f"SAT-{i:02d}" for i in range(1, 7)]
RNG_SEED = 42

# Per-satellite build-up parameters (error growth since last upload)
# clock_rate_ns_per_min : linear clock error growth
# clock_quad_ns_per_min2 : quadratic clock error growth
# clock_noise_ns         : random clock error perturbation
# ephem_rate_m_per_min   : ephemeris error growth
# ephem_noise_m          : random ephemeris error perturbation
PROFILES = {
    "SAT-01": dict(clock_rate=0.0040, clock_quad=1.5e-6, clock_noise=0.008, ephem_rate=0.0027, ephem_noise=0.004),
    "SAT-02": dict(clock_rate=0.0026, clock_quad=0.9e-6, clock_noise=0.010, ephem_rate=0.0018, ephem_noise=0.005),
    "SAT-03": dict(clock_rate=0.0052, clock_quad=2.2e-6, clock_noise=0.009, ephem_rate=0.0031, ephem_noise=0.006),
    "SAT-04": dict(clock_rate=0.0031, clock_quad=1.1e-6, clock_noise=0.007, ephem_rate=0.0022, ephem_noise=0.004),
    "SAT-05": dict(clock_rate=0.0046, clock_quad=1.8e-6, clock_noise=0.011, ephem_rate=0.0029, ephem_noise=0.007),
    "SAT-06": dict(clock_rate=0.0021, clock_quad=0.7e-6, clock_noise=0.006, ephem_rate=0.0015, ephem_noise=0.003),
}

SEED_CLOCK = [100.42, 100.51, 100.63, 100.78, 100.95]
SEED_CLOCK_MOD = [100.30, 100.36, 100.44, 100.54, 100.67]
SEED_EPHEM = [26560.42, 26560.51, 26560.63, 26560.78, 26560.95]
SEED_EPHEM_MOD = [26560.38, 26560.44, 26560.53, 26560.64, 26560.80]


def main() -> None:
    rng = np.random.default_rng(RNG_SEED)
    out = Path(__file__).resolve().parent.parent / "data" / "raw" / "reference_dataset.csv"
    out.parent.mkdir(parents=True, exist_ok=True)

    rows: list[list[str]] = []
    for sat in SATELLITES:
        p = PROFILES[sat]
        # Daily parameter uploads: error resets at the start of each day
        for day in range(1, DAYS + 1):
            base_clock = 100.0 + rng.normal(0.0, 0.3)
            base_ephem = 26560.0 + rng.normal(0.0, 0.4)
            for ep in range(EPOCHS_PER_DAY):
                t_min = ep * EPOCH_MIN  # minutes since upload
                is_seed_epoch = sat == "SAT-01" and day == 1 and ep < 5
                if is_seed_epoch:
                    clock_up = SEED_CLOCK[ep]
                    clock_mod = SEED_CLOCK_MOD[ep]
                    ephem_up = SEED_EPHEM[ep]
                    ephem_mod = SEED_EPHEM_MOD[ep]
                else:
                    # Error build-up since upload (physically motivated model)
                    clock_err = p["clock_rate"] * t_min + p["clock_quad"] * t_min ** 2
                    clock_err += rng.normal(0.0, p["clock_noise"])
                    clock_err = max(0.0, clock_err)
                    ephem_err = p["ephem_rate"] * t_min
                    ephem_err += rng.normal(0.0, p["ephem_noise"])
                    ephem_err = max(0.0, ephem_err)
                    # Uploaded values drift + noise; modelled tracks uploaded minus error
                    clock_up = base_clock + 0.0012 * t_min + rng.normal(0.0, 0.02)
                    clock_mod = clock_up - clock_err
                    ephem_up = base_ephem + 0.004 * t_min + rng.normal(0.0, 0.03)
                    ephem_mod = ephem_up - ephem_err
                hour = (ep * EPOCH_MIN) // 60
                minute = (ep * EPOCH_MIN) % 60
                rows.append([
                    f"Day {day} {hour:02d}:{minute:02d}",
                    sat,
                    f"{clock_up:.2f}", f"{clock_mod:.2f}",
                    f"{clock_up - clock_mod:.2f}",
                    f"{ephem_up:.2f}", f"{ephem_mod:.2f}",
                    f"{ephem_up - ephem_mod:.2f}",
                ])

    with out.open("w", newline="", encoding="utf-8") as f:
        w = csv.writer(f)
        w.writerow([
            "Time", "Satellite",
            "Clock Uploaded (ns)", "Clock Modelled (ns)", "Clock Error (ns)",
            "Ephemeris Uploaded (m)", "Ephemeris Modelled (m)", "Ephemeris Error (m)",
        ])
        w.writerows(rows)

    print(f"Wrote {len(rows)} rows to {out}")


if __name__ == "__main__":
    main()