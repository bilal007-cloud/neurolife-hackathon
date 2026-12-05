# HomeAware hub bridge (Phase 6)

In the prototype the home is **simulated** inside the app (HomeAware → Simulator). This folder is the
first step towards a real one: `bridge.py` reads motion, door and fall sensors from
[Home Assistant](https://www.home-assistant.io/) and posts them to `POST /v1/home/events`.

1. Install Home Assistant on a Raspberry Pi and pair your sensors (Zigbee or Matter).
2. Create a long-lived access token in Home Assistant (Profile → Security).
3. Edit `SENSORS` in `bridge.py` so each entity maps to a room.
4. Set the four environment variables at the top of `bridge.py` and run it.

Once real events arrive, the app switches off the simulator clock and shows the live home.

**Status:** not yet tested against real hardware. Scenes (lights, thermostat, lock) are shown in the app
but are not sent to devices yet; that is the next step (Home Assistant `scene.turn_on`).
