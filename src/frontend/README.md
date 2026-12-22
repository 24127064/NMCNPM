# ReFind frontend

React + Vite + Tailwind CSS single-page app. It talks to the FastAPI backend only through the REST API
(`docs/design/refind_rest_api_contract.md`), signs users in with Firebase Authentication and uploads photos to
Cloudinary.

## Run

Requires Node.js 22.22 or later (CI uses Node 24).

```
cd src/frontend
cp .env.example .env.local     # then fill in the Firebase web config
npm install
npm run dev                    # http://localhost:5173
npm run test:run               # Vitest (npm test = watch mode)
npm run build                  # production build in dist/
```

The backend must be running (`uv run uvicorn app.main:app --reload` in `src/backend`) with the **same Firebase
project**, and its `CORS_ORIGINS` must include the frontend URL (default `http://localhost:5173`).

## Config (env)

| Var | Meaning |
|---|---|
| `VITE_API_BASE_URL` | Backend base URL, default `http://localhost:8000/api/v1`. In production: `https://<render-app>.onrender.com/api/v1`. |
| `VITE_API_TIMEOUT_MS` | Request timeout (default 60000 ms, because the Render free tier can take ~50 s to wake up). |
| `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_APP_ID` | Firebase console → Project settings → Your apps → Web app. Email/password sign-in must be enabled. |
| `VITE_CLOUDINARY_CLOUD_NAME`, `VITE_CLOUDINARY_UPLOAD_PRESET` | Photo storage (unsigned upload preset). Already set in `.env`. |

On Vercel, set the same variables in the project settings. `vercel.json` rewrites every path to `index.html` so
deep links such as `/reports/abc` work.

Admins: set `role` to `"Admin"` on the user's document in the Firestore `users` collection; they are sent to
`/admin/reports` after login.

## Screens (PA3 §6.1)

| Screen | Route | Who |
|---|---|---|
| S01 Register | `/register` | visitors |
| S02 Log in | `/login` | visitors |
| S03 Home (suggested matches, feed, search, filters, pagination) | `/` (`?q=&type=&category=&location=&color=&page=`) | Student |
| S04 Create report | `/reports/new` | Student |
| S05 Report details | `/reports/:reportId` | Student, Admin |
| S06 Claim form | `/reports/:reportId/claim` | Student |
| S07 My reports (+ my claims) | `/my-reports` | Student |
| S08 Edit report | `/reports/:reportId/edit` | Student (owner) |
| S09 Admin: manage reports | `/admin/reports` | Admin |
| S10 Admin: review claims | `/admin/claims` | Admin |
| S11 Admin: return record | `/admin/returns` (`?claim=`) | Admin |

## Layout

```
src/
  main.jsx, App.jsx        entry point and routes
  context/AuthContext.jsx  session: Firebase user + profile/role from GET /auth/me; register / login / logout
  lib/apiClient.js         APIClient: base URL, Firebase ID token, timeout, contract error format → ApiError
  services/api.js          one function per REST endpoint
  lib/photo.js             PhotoUploader logic: JPG/PNG ≤ 5 MB check and upload
  lib/validation.js        client-side form rules (S01, S04, S06)
  components/              ProtectedRoute (route guard), PhotoUploader, ReportForm, Navbar, cards, pagination…
  pages/                   one file per screen (admin screens in pages/admin/)
```

Tests sit next to the code (`*.test.js(x)`); they mock the API and Firebase, so they need no network.
