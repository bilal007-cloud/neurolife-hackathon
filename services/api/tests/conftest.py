import os
import tempfile

os.environ["DATA_DIR"] = tempfile.mkdtemp(prefix="nl-test-")
os.environ.pop("LLM_BASE_URL", None)
os.environ.pop("FREE_REPORTS_PER_MONTH", None)
