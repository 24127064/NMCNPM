"""Settings. Everything tunable lives here, including the matching rules."""
import os

# Real Firestore is used only when Google credentials are configured;
# otherwise the app falls back to an in-memory store (handy for local dev).
USE_FIRESTORE = bool(os.getenv("GOOGLE_APPLICATION_CREDENTIALS"))

CORS_ORIGINS = os.getenv("CORS_ORIGINS", "http://localhost:5173").split(",")

# --- Matching rules (total = 100) ---
MATCH_WEIGHTS = {"category": 30, "location": 25, "color": 15, "keyword": 30}
MATCH_MIN_SCORE = 50
MATCH_MAX_RESULTS = 5
