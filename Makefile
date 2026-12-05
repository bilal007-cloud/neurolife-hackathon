.PHONY: setup api app web test eval eval-ocr synthetic

setup:            ## install backend + app dependencies
	cd services/api && python -m pip install -r requirements.txt
	cd apps/mobile && npm install

synthetic:        ## regenerate synthetic reports + eval labels
	python scripts/make_synthetic_reports.py

api:              ## run the API on :8000 (reachable from phones on your Wi-Fi)
	cd services/api && uvicorn app.main:app --reload --host 0.0.0.0 --port 8000

app:              ## run the Expo app (press w for web, scan QR with Expo Go)
	cd apps/mobile && npx expo start

test:             ## backend unit + API tests
	cd services/api && python -m pytest -q tests

eval:             ## extraction + grounding evaluation (CI gate)
	python ml/evaluation/eval_extraction.py

eval-ocr:         ## same, through the OCR path
	python ml/evaluation/eval_extraction.py --ocr

web:              ## rebuild the web app that the API serves at http://localhost:8000
	cd apps/mobile && npx expo export --platform web
