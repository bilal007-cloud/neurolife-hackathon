# Hackathon: NeuroLife 3D Brain Map

## The idea in one line
Every check-in you do lights up the part of the brain it exercises, so you can *see* your brain health change week by week, ask "what if", hear a guided tour in your language, and print the result as a 3D keepsake.

## 30-second pitch
"Brain-health apps give you numbers. Numbers don't change behaviour; pictures do.
NeuroLife turns your own data (thinking check-ins, voice, sleep, activity, lab reports) into a living 3D map of the brain.
Here's Aishah. Her attention area is pulsing amber: her colour-focus scores dropped, and so did her sleep. Press play and you watch it happen over two months. Switch to *Future you*: sleep 7.5 hours, walk 8,000 steps, treat her hearing loss, and the map calms down.
A guided voice tour explains it in English, Malay or Urdu, so grandparents can use it too. And she can print her brain map as a 3D keepsake.
It all runs on data she already logs in NeuroLife. No scanner, no new hardware."

## 3-minute live demo
| Time | Do | Say |
|---|---|---|
| 0:00 | Home (demo account) → the **New · 3D Brain Map** card | "Ten modules feed one Brain Health Score. Now watch it come alive." |
| 0:15 | Brain Map opens; drag to spin it | "Built in real time from Aishah's own check-ins. Each colour is one of her signals." |
| 0:35 | Point at the amber pulsing areas; tap **Frontal lobe** | "Amber means lower than her *own* past weeks. Colour focus is below her usual." |
| 0:55 | Tap **Brainstem & sleep centres** | "Her sleep dropped 30 points. The link between the two is in BodySync." |
| 1:10 | **Over time** (plays automatically) | "Two months in ten seconds. Watch sleep and attention slide together." |
| 1:30 | **Future you** | "Same data, four habits changed. Her test results stay as they are: we never predict a brain, we show what she can act on." |
| 1:50 | **Guided tour** | "For people who don't read dashboards: it speaks, in three languages." |
| 2:20 | **Blood vessels**, then **3D print file (STL)** | "Lab results colour the blood vessels. And this exports a print-ready 3D model: a keepsake for a parent's bedside, or a coach's progress trophy." |
| 2:40 | Back to Home → switch to **Sara (caregiver)** | "Her daughter sees trends, never raw values, only what Aishah chose to share." |
| 2:55 | Close | "Prototype today. We're looking for clinical advisors and pilot partners." |

## Questions judges will ask
- **Is this a brain scan?** No. It's an illustration for learning: each task is placed on the brain area it mostly uses. The app says this on screen and on the exported image.
- **Is the "future" a prediction?** No. Only the habit inputs change (sleep, steps, treated risk factors). Thinking-test and voice results are left exactly as they are.
- **Where does the risk logic come from?** The 14 modifiable factors and their weights from the Lancet Commission on dementia (2024). Thresholds still need a medical advisor's review.
- **Privacy?** Voice is analysed in the browser; only numbers are stored. Family and clinicians see only what the user shares, and every view is logged.
- **Tech?** Expo (web, iOS, Android) + FastAPI. The 3D brain is procedural (no model files), drawn with three.js and a custom shader; colours come from `GET /v1/brain`. Exports are written in the browser (binary STL, glTF GLB with vertex colours).
- **What's next?** Clinical validation of the check-ins, real wearable sync, and a pilot with families and clinics in Malaysia and Pakistan.

## Before you go on stage
1. Run the server and open http://localhost:8000 in Chrome. Choose **Explore with demo data** fresh just before the demo (the demo data is dated to today).
2. Turn the laptop volume up for the guided tour. It uses the computer's built-in voices; on macOS, English always works. If Malay or Urdu has no voice installed, the tour shows captions silently.
3. Everything runs offline: three.js is bundled with the app. No Wi-Fi needed.
4. Keep `NeuroLife_3D_Brain_Map_backup_demo.mp4` open in another window in case the projector's graphics struggle.
5. The 3D view needs WebGL (any recent Chrome, Safari or Edge). In the native phone app the same map appears as a list; use the web app for the 3D.

## Honest limits to say out loud if asked
The region mapping is educational, the check-ins are not clinically validated, the watch and smart home in BodySync and HomeAware are simulated, and NeuroLife is wellness support, not a diagnostic device.
