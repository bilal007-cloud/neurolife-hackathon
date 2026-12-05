"""Federated learning, simulated: three sites train one model without sharing a single row.

Run:  python ml/federated/sim_round.py
The same code backs GET /v1/twin/federated in the API (services/api/app/phases/federated.py).
Synthetic data; demonstrates the mechanism (FedAvg), not a trained NeuroLife model.
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "services" / "api"))
from app.phases import federated  # noqa: E402

if __name__ == "__main__":
    r = federated.run()
    for row in r["rounds"]:
        print(f"round {row['round']}: accuracy {row['accuracy']:.3f}")
    for s in r["sites"]:
        print(f"{s['site']:<22} {s['rows']:>4} rows  alone: {s['accuracy_alone']:.3f}")
    print(f"federated: {r['federated_accuracy']:.3f}   centralised (all rows pooled): {r['centralised_accuracy']:.3f}   rows shared: {r['rows_shared']}")
    if "--json" in sys.argv:
        print(json.dumps(r, indent=2))
