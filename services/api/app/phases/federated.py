"""P9: federated learning, simulated. Three "sites" train one small model together without
any site sharing its rows: each trains locally, only the model weights are averaged (FedAvg).

Pure Python on synthetic data, so it runs anywhere in milliseconds. It demonstrates the
mechanism; it is not a trained NeuroLife model. Also runnable: python ml/federated/sim_round.py
"""
from __future__ import annotations

import math
import random

FEATURES = ["sleep_hours", "steps_k", "ldl_high", "pause_s"]
TRUE_W = [-0.9, -0.5, 0.8, 1.1]     # the hidden rule that generated the synthetic labels
# name, rows, and the one feature each site barely varies in (so it cannot learn that weight alone)
SITES = [("Kuala Lumpur clinic", 220, 3), ("Karachi clinic", 160, 0), ("Home users", 90, 2)]


def _site(rng: random.Random, n: int, flat: int):
    xs, ys = [], []
    for _ in range(n):
        x = [rng.gauss(0, 0.05 if j == flat else 1) for j in range(len(FEATURES))]
        p = 1 / (1 + math.exp(-2 * sum(w * v for w, v in zip(TRUE_W, x))))
        xs.append(x)
        ys.append(1 if rng.random() < p else 0)
    return xs, ys


def _train(w, b, xs, ys, epochs=5, lr=0.5):
    w = list(w)
    for _ in range(epochs):
        gw, gb = [0.0] * len(w), 0.0
        for x, y in zip(xs, ys):
            p = 1 / (1 + math.exp(-(sum(a * v for a, v in zip(w, x)) + b)))
            for j, v in enumerate(x):
                gw[j] += (p - y) * v
            gb += p - y
        n = len(xs)
        w = [a - lr * g / n for a, g in zip(w, gw)]
        b -= lr * gb / n
    return w, b


def _acc(w, b, xs, ys):
    return sum((sum(a * v for a, v in zip(w, x)) + b > 0) == (y == 1) for x, y in zip(xs, ys)) / len(xs)


def run(rounds: int = 8, seed: int = 11) -> dict:
    rng = random.Random(seed)
    sites = [(name, *_site(rng, n, flat)) for name, n, flat in SITES]
    test_x, test_y = [], []
    for _ in SITES:
        x, y = _site(rng, 150, -1)      # the test set varies in every feature
        test_x += x
        test_y += y
    w, b, history = [0.0] * len(FEATURES), 0.0, []
    for r in range(1, rounds + 1):
        updates = [(_train(w, b, xs, ys), len(xs)) for _, xs, ys in sites]
        total = sum(n for _, n in updates)
        w = [sum(u[0][j] * n for u, n in updates) / total for j in range(len(w))]     # FedAvg: weighted mean of weights
        b = sum(u[1] * n for u, n in updates) / total
        history.append({"round": r, "accuracy": round(_acc(w, b, test_x, test_y), 3)})
    local = []
    for name, xs, ys in sites:
        lw, lb = _train([0.0] * len(FEATURES), 0.0, xs, ys, epochs=5 * rounds)
        local.append({"site": name, "rows": len(xs), "accuracy_alone": round(_acc(lw, lb, test_x, test_y), 3)})
    allx = [x for _, xs, _ in sites for x in xs]
    ally = [y for _, _, ys in sites for y in ys]
    cw, cb = _train([0.0] * len(FEATURES), 0.0, allx, ally, epochs=5 * rounds)
    return {"rounds": history, "sites": local, "federated_accuracy": history[-1]["accuracy"],
            "centralised_accuracy": round(_acc(cw, cb, test_x, test_y), 3),
            "weights": [{"feature": f, "weight": round(v, 2)} for f, v in zip(FEATURES, w)],
            "rows_shared": 0, "note": "Synthetic data. Shows the mechanism only: rows stay at each site, only model weights travel."}


if __name__ == "__main__":
    import json
    print(json.dumps(run(), indent=2))
