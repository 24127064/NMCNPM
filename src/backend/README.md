# ReFind backend

FastAPI + Firebase (Firestore, Auth). API contract: `docs/design/refind_rest_api_contract.md`.

## Run
```
cd src/backend
uv sync
uv run uvicorn app.main:app --reload     # http://localhost:8000/docs
uv run pytest -q
```

## Config (env)
| Var | Meaning |
|---|---|
| `GOOGLE_APPLICATION_CREDENTIALS` | Path to the Firebase service-account JSON. If unset, an in-memory store is used (data lost on restart; token verification will fail without Firebase credentials). |
| `CORS_ORIGINS` | Comma-separated allowed origins (default `http://localhost:5173`). |

Matching weights / threshold: `app/config.py`.
Admins: set `role` to `"Admin"` on the user's document in the `users` collection by hand.

## Layout
```
app/
  main.py        app, routers, /health
  config.py      env + matching rules
  schemas.py     all Pydantic models, enums, time helpers
  errors.py      AppError + contract-format error handlers
  auth.py        Firebase token check, current user, admin guard
  repository.py  Firestore + in-memory store (same interface)
  routes/        thin HTTP layer: auth, reports, claims, admin
  services/      business logic: reports, claims, matching
tests/           pytest; in-memory repo + fake auth (X-Test-Uid header)
```
Rules of thumb: routes only parse/return, services hold the logic, only `repository.py` knows about Firestore.
