"""P8 NeuroClinic: export a patient's data as a FHIR R4 Bundle (type "collection").

PROTOTYPE. The LOINC codes below were assigned from memory of the LOINC table and must be
checked against loinc.org by a clinical informatician before any real exchange.
Cognitive tasks and the Brain Health Score have no standard code, so they use a local system.
"""
from __future__ import annotations

from datetime import date

from . import signals

LOINC = {
    "hba1c": "4548-4", "glucose_fasting": "1558-6", "total_cholesterol": "2093-3", "ldl": "13457-7", "hdl": "2085-9",
    "triglycerides": "2571-8", "vitamin_b12": "2132-9", "folate": "2284-8", "vitamin_d": "62292-8", "tsh": "3016-3",
    "free_t4": "3024-7", "hemoglobin": "718-7", "creatinine": "2160-0", "egfr": "62238-1", "alt": "1742-6",
    "potassium": "2823-3", "sodium": "2951-2", "crp": "1988-5",
}
LOCAL = "https://neurolife.example/fhir/CodeSystem/observations"
INTERP = {"high": "H", "low": "L", "normal": "N", "critical_high": "HH", "critical_low": "LL"}


def _obs(i: int, pid: str, category: str, coding: dict, value: float, unit: str, when: str, extra: dict = None) -> dict:
    res = {"resourceType": "Observation", "id": f"obs-{i}", "status": "final",
           "category": [{"coding": [{"system": "http://terminology.hl7.org/CodeSystem/observation-category", "code": category}]}],
           "code": {"coding": [coding], "text": coding["display"]}, "subject": {"reference": f"Patient/{pid}"},
           "effectiveDateTime": when, "valueQuantity": {"value": value, "unit": unit}}
    res.update(extra or {})
    return {"fullUrl": f"urn:uuid:obs-{i}", "resource": res}


def bundle(d: signals.Data, as_of: date, scopes: list) -> dict:
    u = d.user
    pid = u.id
    patient = {"resourceType": "Patient", "id": pid, "name": [{"text": u.display_name or "NeuroLife user"}]}
    if d.profile.birth_year:
        patient["birthDate"] = str(d.profile.birth_year)
    entries, i = [{"fullUrl": f"urn:uuid:{pid}", "resource": patient}], 0
    if "reports" in scopes:
        for day, v in d.labs:
            if v.status == "unverified":
                continue
            i += 1
            extra = {}
            if v.ref_low is not None or v.ref_high is not None:
                rng = {}
                if v.ref_low is not None:
                    rng["low"] = {"value": v.ref_low, "unit": v.unit}
                if v.ref_high is not None:
                    rng["high"] = {"value": v.ref_high, "unit": v.unit}
                extra["referenceRange"] = [rng]
            if v.status in INTERP:
                extra["interpretation"] = [{"coding": [{"system": "http://terminology.hl7.org/CodeSystem/v3-ObservationInterpretation",
                                                         "code": INTERP[v.status]}]}]
            code = ({"system": "http://loinc.org", "code": LOINC[v.analyte_key], "display": v.name} if v.analyte_key in LOINC
                    else {"system": LOCAL, "code": v.analyte_key, "display": v.name})
            entries.append(_obs(i, pid, "laboratory", code, v.value, v.unit, day.isoformat(), extra))
    if "cognition" in scopes:
        for s in d.cog[-120:]:
            i += 1
            entries.append(_obs(i, pid, "survey", {"system": LOCAL, "code": f"mindcheck-{s.task}", "display": f"MindCheck {s.task} score (0-100)"},
                                s.score, "{score}", s.day.isoformat(),
                                {"note": [{"text": f"Self-administered on {s.platform}; score version {s.score_version}; not a validated instrument."}]}))
    if "score" in scopes:
        sc = signals.score(d, as_of)
        if sc["total"] is not None:
            i += 1
            entries.append(_obs(i, pid, "survey", {"system": LOCAL, "code": "brain-health-score", "display": "NeuroLife Brain Health Score (0-1000)"},
                                sc["total"], "{score}", as_of.isoformat(), {"note": [{"text": "Wellness composite. Not a diagnostic measure."}]}))
    return {"resourceType": "Bundle", "type": "collection", "timestamp": as_of.isoformat() + "T00:00:00Z",
            "meta": {"tag": [{"system": LOCAL, "code": "prototype", "display": "Prototype export. Verify codes before clinical use."}]},
            "entry": entries}
