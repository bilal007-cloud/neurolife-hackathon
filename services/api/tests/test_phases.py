"""Phases 1-9: scoring, consent scopes, audit, simulator, export and delete."""
from fastapi.testclient import TestClient

from app.main import app
from app.phases import federated, risk, scoring


def H(token):
    return {"Authorization": f"Bearer {token}"}


def guest(c, name="Test"):
    return c.post("/v1/auth/device", json={"display_name": name, "consent_processing": True}).json()["token"]


def test_score_engine_is_bounded_and_versioned():
    assert scoring.score_task("recall", {"targets": 8, "hits": 8, "false_alarms": 0}) == 100
    assert scoring.score_task("recall", {"targets": 8, "hits": 2, "false_alarms": 6}) == 0
    fast = scoring.score_task("stroop", {"accuracy": 1, "median_rt_ms": 700, "interference_ms": 50})
    slow = scoring.score_task("stroop", {"accuracy": 1, "median_rt_ms": 2000, "interference_ms": 50})
    assert 0 <= slow < fast <= 100
    assert scoring.score_task("trails", {"seconds": 30, "targets": 16, "errors": 0}) > scoring.score_task("trails", {"seconds": 60, "targets": 16, "errors": 4})
    # senior mode paces slower and is not punished for it
    m = {"accuracy": 0.9, "median_rt_ms": 1500, "interference_ms": 200}
    assert scoring.score_task("stroop", m, "senior") > scoring.score_task("stroop", m, "standard")
    s = scoring.brain_score({"cognition": 70, "labs": 80, "sleep": None, "activity": None, "voice": None, "factors": None})
    assert s["version"] == "v1" and 0 <= s["total"] <= 1000 and abs(sum(p["share"] for p in s["pillars"]) - 1) < 0.01
    assert scoring.brain_score({})["total"] is None


def test_risk_weights_are_the_lancet_45():
    assert risk.TOTAL_WEIGHT == 45 and len(risk.FACTORS) == 14
    r = risk.assess({}, None, {"hearing": "yes", "smoking": "no", "hypertension": "managed"})
    assert r["load"] == 7 and r["known_weight"] == 11 and r["unknown_weight"] == 34
    assert r["pillar"] is None            # too little is known to score it


def test_new_user_starts_empty_and_builds_a_baseline():
    with TestClient(app) as c:
        t = guest(c)
        ov = c.get("/v1/overview", headers=H(t)).json()
        assert ov["score"]["total"] is None and ov["plan"][0]["key"] == "mind"
        assert ov["alerts"] == []          # nothing is flagged for an account with no data (a home with no sensors stays quiet)
        r = c.post("/v1/mind/sessions", headers=H(t), json={"task": "recall", "metrics": {"targets": 8, "hits": 6, "false_alarms": 1}})
        assert r.status_code == 200 and r.json()["score"] == 62.5 and r.json()["task"]["flag"] == "building"
        assert c.post("/v1/mind/sessions", headers=H(t), json={"task": "nope", "metrics": {}}).status_code == 422
        ov = c.get("/v1/overview", headers=H(t)).json()
        assert ov["score"]["version"] == "v1" and ov["score"]["total"] == 625
        v = c.post("/v1/voice/checkins", headers=H(t), json={"features": {"duration_s": 40, "mean_pause_s": 0.6, "transcript": 1}, "mood": 4})
        assert v.status_code == 200 and "transcript" not in str(c.get("/v1/me/export", headers=H(t)).json()["voice_checkins"])
        b = c.post("/v1/body/days", headers=H(t), json={"sleep_hours": 7.5, "steps": 8000}).json()
        assert b["week"]["sleep_hours"] == 7.5 and b["logged_today"]
        assert c.post("/v1/body/simulate?days=7", headers=H(t)).json()["added"] == 6


def test_sharing_is_scoped_audited_and_revocable():
    with TestClient(app) as c:
        seed = c.post("/v1/demo/seed", json={}).json()
        tok = {p["key"]: p["token"] for p in seed["personas"]}
        elder, carer, doc = tok["elder"], tok["caregiver"], tok["clinician"]
        gid = c.get("/v1/family", headers=H(carer)).json()["received"][0]["user_id"]
        d = c.get(f"/v1/family/digest/{gid}", headers=H(carer)).json()
        assert "medication" in d and "voice" not in d and "reports" not in d       # only what was shared
        assert all(a["module"] != "voice" for a in d["alerts"])
        assert c.get(f"/v1/clinic/patients/{gid}/summary", headers=H(carer)).status_code == 403
        stranger = guest(c, "Stranger")
        assert c.get(f"/v1/family/digest/{gid}", headers=H(stranger)).status_code == 403
        s = c.get(f"/v1/clinic/patients/{gid}/summary", headers=H(doc)).json()
        assert len(s["labs"]) == 18 and s["points"] and "home" not in s
        fb = c.get(f"/v1/clinic/patients/{gid}/fhir", headers=H(doc)).json()
        assert fb["resourceType"] == "Bundle" and any(e["resource"].get("code", {}).get("coding", [{}])[0].get("code") == "4548-4" for e in fb["entry"])
        log = c.get("/v1/audit", headers=H(elder)).json()
        assert [x["action"] for x in log[:3]] == ["Exported FHIR bundle", "Opened pre-visit summary", "Viewed weekly digest"]
        # invite flow: a clinician code needs a clinician account, and your own code is refused
        inv = c.post("/v1/family/invites", headers=H(elder), json={"role": "clinician", "scopes": ["score"]}).json()
        assert c.post("/v1/family/accept", headers=H(stranger), json={"code": inv["code"]}).status_code == 403
        assert c.post("/v1/family/accept", headers=H(elder), json={"code": inv["code"]}).status_code == 400
        inv2 = c.post("/v1/family/invites", headers=H(elder), json={"role": "caregiver", "scopes": ["sleep", "bogus"]}).json()
        assert inv2["scopes"] == ["sleep"]
        acc = c.post("/v1/family/accept", headers=H(stranger), json={"code": inv2["code"].lower()})
        assert acc.status_code == 200 and list(c.get(f"/v1/family/digest/{gid}", headers=H(stranger)).json()) == ["name", "scopes", "as_of", "sleep", "alerts"]
        assert c.post("/v1/family/accept", headers=H(carer), json={"code": inv2["code"]}).status_code == 404     # one use only
        # revoke: access stops at once
        share_id = next(x["id"] for x in c.get("/v1/family", headers=H(elder)).json()["given"] if x["name"] == "Sara")
        assert c.delete(f"/v1/family/shares/{share_id}", headers=H(elder)).status_code == 200
        assert c.get(f"/v1/family/digest/{gid}", headers=H(carer)).status_code == 403


def test_demo_story_home_simulator_twin_and_delete():
    with TestClient(app) as c:
        seed = c.post("/v1/demo/seed", json={}).json()
        t = seed["token"]
        ov = c.get("/v1/overview", headers=H(t)).json()
        assert ov["score"]["version"] == "v2" and 500 < ov["score"]["total"] < 900 and len(ov["score"]["history"]) == 9
        assert ov["score"]["changes"][0]["key"] == "sleep" and ov["score"]["changes"][0]["delta"] < 0
        body = c.get("/v1/body/summary", headers=H(t)).json()
        assert body["sleep_link"]["r"] > 0.3 and any(n["key"] == "wind_down" for n in body["nudges"])
        rk = c.get("/v1/risk", headers=H(t)).json()
        assert rk["load"] == 20 and {f["key"]: f["source"] for f in rk["factors"]}["ldl"] == "labs"
        rk = c.put("/v1/risk/answers", headers=H(t), json={"answers": {"hearing": "managed"}}).json()
        assert rk["load"] == 13
        states = lambda h: {r["key"]: r["state"] for r in h["rules"]}       # noqa: E731
        assert states(c.post("/v1/home/simulate", headers=H(t), json={"scenario": "quiet"}).json())["kitchen_noon"] == "alert"
        fall = c.post("/v1/home/simulate", headers=H(t), json={"scenario": "fall"}).json()
        assert states(fall)["fall"] == "alert" and fall["alerts"][0]["level"] == "urgent"
        ok = c.post("/v1/home/simulate", headers=H(t), json={"scenario": "normal"}).json()
        assert states(ok)["kitchen_noon"] == "ok" and states(ok)["fall"] == "ok"
        assert c.post("/v1/home/events", headers=H(t), json={"events": [{"room": "kitchen", "sensor": "motion"}]}).json()["stored"] == 1
        assert c.post("/v1/home/scene", headers=H(t), json={"scene": "sleep"}).json()["devices"]["lights"] == 0
        tw = c.post("/v1/twin/simulate", headers=H(t), json={"changes": {"sleep_hours": 7.5, "hearing": True}}).json()
        assert tw["current"] < tw["low"] < tw["projected"] and tw["risk"]["after"] <= tw["risk"]["before"]
        same = c.post("/v1/twin/simulate", headers=H(t), json={"changes": {}}).json()
        assert same["projected"] == same["current"]
        meds = c.get("/v1/meds", headers=H(t)).json()
        m = meds["meds"][0]
        after = c.post(f"/v1/meds/{m['id']}/log", headers=H(t), json={"slot": m["times"][-1], "taken": True}).json()
        assert next(x for x in after["meds"] if x["id"] == m["id"])["today"][-1]["taken"]
        assert len(c.get("/v1/memories", headers=H(t)).json()) == 3
        ex = c.get("/v1/me/export", headers=H(t)).json()
        assert len(ex["mindcheck_sessions"]) > 100 and len(ex["body_days"]) == 60 and ex["access_log"]
        carer = seed["personas"][1]["token"]
        assert c.delete("/v1/me", headers=H(t)).status_code == 200
        assert c.get("/v1/overview", headers=H(t)).status_code == 401
        assert c.get("/v1/family", headers=H(carer)).json()["received"] == []     # shares are gone with the account


def test_federated_simulation_shares_no_rows():
    r = federated.run()
    assert r["rows_shared"] == 0 and r["federated_accuracy"] > max(s["accuracy_alone"] for s in r["sites"])


def test_brain_map_colours_come_from_own_data():
    with TestClient(app) as c:
        t = guest(c)
        empty = c.get("/v1/brain", headers=H(t)).json()
        assert all(r["value"] is None for r in empty["regions"]) and empty["weeks"] == []
        c.post("/v1/mind/sessions", headers=H(t), json={"task": "stroop", "metrics": {"accuracy": 1, "median_rt_ms": 900, "interference_ms": 100}})
        one = {r["key"]: r for r in c.get("/v1/brain", headers=H(t)).json()["regions"]}
        assert one["frontal"]["value"] is not None and one["temporal"]["value"] is None
        seed = c.post("/v1/demo/seed", json={}).json()
        b = c.get("/v1/brain", headers=H(seed["token"])).json()
        regs = {r["key"]: r for r in b["regions"]}
        assert len(regs) == 8 and len(b["weeks"]) == 9 and "not a scan" in b["note"]
        assert "Colour focus" in regs["frontal"]["lower"] and regs["frontal"]["dropping"]   # the seeded attention dip
        assert regs["brainstem"]["dropping"] and regs["brainstem"]["change"] <= -5          # ... and the short-sleep weeks
        assert [f["key"] for f in regs["temporal"]["flags"]] == ["hearing"]      # untreated hearing loss sits on the temporal lobe
        fut = {r["key"]: r for r in b["future"]["regions"]}
        assert fut["brainstem"]["value"] > regs["brainstem"]["value"]            # more sleep
        assert fut["frontal"]["value"] == regs["frontal"]["value"]               # test results are never "predicted"
        assert fut["temporal"]["flags"] == [] and b["future"]["applied"]
