"""HomeAware bridge: forwards Home Assistant sensor changes to NeuroLife.

Runs on the hub (a Raspberry Pi or mini PC next to Home Assistant). Standard library only.

    export HA_URL=http://homeassistant.local:8123
    export HA_TOKEN=<Home Assistant long-lived access token>
    export NEUROLIFE_URL=https://your-neurolife-server
    export NEUROLIFE_TOKEN=<token of the NeuroLife account being cared for>
    python bridge.py

Edit SENSORS to map your Home Assistant entities to rooms. Only the fact that a sensor fired
is sent (room, kind, time). No audio, video or presence of other people leaves the house.
UNTESTED AGAINST REAL HARDWARE: written to the Home Assistant REST API as documented; try it
on your own hub before relying on it.
"""
import json
import os
import time
import urllib.request

SENSORS = {
    "binary_sensor.bedroom_motion": ("bedroom", "motion"),
    "binary_sensor.bathroom_motion": ("bathroom", "motion"),
    "binary_sensor.kitchen_motion": ("kitchen", "motion"),
    "binary_sensor.living_room_motion": ("living", "motion"),
    "binary_sensor.front_door": ("door", "door"),
    "binary_sensor.bathroom_fall": ("bathroom", "fall"),
}
POLL_SECONDS = 15


def call(url, token, body=None):
    req = urllib.request.Request(url, data=json.dumps(body).encode() if body is not None else None,
                                 headers={"Authorization": f"Bearer {token}", "Content-Type": "application/json"})
    with urllib.request.urlopen(req, timeout=10) as r:
        return json.loads(r.read() or b"{}")


def main():
    ha, ha_token = os.environ["HA_URL"].rstrip("/"), os.environ["HA_TOKEN"]
    nl, nl_token = os.environ["NEUROLIFE_URL"].rstrip("/"), os.environ["NEUROLIFE_TOKEN"]
    last = {}
    while True:
        events = []
        for entity, (room, sensor) in SENSORS.items():
            try:
                state = call(f"{ha}/api/states/{entity}", ha_token)
            except Exception as e:           # sensor missing or hub busy: skip it this round
                print("skip", entity, e)
                continue
            if state.get("state") == "on" and last.get(entity) != state.get("last_changed"):
                events.append({"room": room, "sensor": sensor, "value": "on", "at": state.get("last_changed")})
            last[entity] = state.get("last_changed")
        if events:
            print("sent", call(f"{nl}/v1/home/events", nl_token, {"events": events}))
        time.sleep(POLL_SECONDS)


if __name__ == "__main__":
    main()
