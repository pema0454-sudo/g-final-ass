# GPS Fohor 🌿

**Report roadside waste in Nepal with a photo + GPS pin, notify the waste cleaning team, and earn points for keeping your community clean.**

A full-stack citizen waste-reporting platform: a static **HTML/CSS/JavaScript** frontend, a **Python (Flask)** REST API, a small **PHP** dispatch/notification gateway, and **MongoDB** for storage.

---

## Architecture

```
.
├── backend/            Flask REST API (auth, reports, stats, wards)
│   ├── app.py           entry point
│   ├── config.py         env-driven configuration
│   ├── extensions.py     MongoDB connection + indexes
│   ├── auth_utils.py      bcrypt hashing, JWT issue/verify, decorators
│   ├── validators.py      input validation helpers
│   ├── routes/             auth.py, reports.py, stats.py, wards.py
│   ├── data/wards.json     curated Nepal municipality/ward reference data
│   └── uploads/             saved report photos (gitignored)
├── php/
│   └── notify.php        simulated truck-dispatch / SMS notification gateway
└── frontend/
    ├── index.html         animated landing page
    ├── login.html / signup.html
    ├── dashboard.html     citizen dashboard: stats, points, map, history
    ├── report.html        photo + GPS report form
    ├── team.html          waste cleaning team control center
    ├── leaderboard.html   public credit/recognition board
    ├── css/style.css
    └── js/                 api.js, auth.js, ui.js, dashboard.js, report.js, team.js, leaderboard.js, landing.js
```

**Data flow:** citizen submits a report (photo + GPS) → Flask saves the photo, writes to MongoDB, awards points, and calls the PHP gateway → PHP logs a simulated truck dispatch and returns an ETA → the team dashboard polls the same MongoDB-backed API to triage, assign trucks, and mark reports cleaned, which awards the reporter bonus points.

## Prerequisites

- Python 3.10+
- PHP 8+ (for the notification gateway; optional — the app still works without it, reports just won't get a simulated dispatch ack)
- MongoDB running locally (`mongod`) or a MongoDB Atlas connection string
- Any static file server for the frontend (Python's built-in server is enough for local dev)

## 1. Configure environment variables

```bash
cp .env.example backend/.env
```

Edit `backend/.env` and set at minimum `JWT_SECRET` (generate one with
`python -c "import secrets; print(secrets.token_hex(32))"`) and `MONGO_URI`.

## 2. Run the backend (Flask API — port 5000)

```bash
cd backend
python -m venv venv && source venv/bin/activate   # Windows: venv\Scripts\activate
pip install -r requirements.txt
export $(grep -v '^#' ../.env.example | xargs)   # or use python-dotenv / your OS's env vars
python app.py
```

The API is now live at `http://localhost:5000/api`. Check `http://localhost:5000/api/health`.

## 3. Run the PHP dispatch gateway (port 8001, optional)

```bash
cd php
php -S localhost:8001
```

## 4. Run the frontend (port 5500)

```bash
cd frontend
python -m http.server 5500
```

Open `http://localhost:5500/index.html`.

## Roles & access

- **Citizen** (default signup): report waste, view personal dashboard/points, see the leaderboard.
- **Waste Cleaning Team**: choose "Cleaning Team" on signup and enter the `TEAM_SIGNUP_CODE` from your `.env`. Team accounts get the team control center (`team.html`) instead of the citizen dashboard, and can assign trucks / mark reports cleaned.

## Points & credit system

| Action | Points |
|---|---|
| Submit a waste report | +10 |
| Report confirmed cleaned by the team | +15 bonus |

Badges: 🥉 Bronze (0+) · 🥈 Silver (100+) · 🥇 Gold (300+) · 🏆 Platinum (600+), shown on the dashboard and public leaderboard.

## Security measures implemented

- Passwords hashed with **bcrypt** (never stored/logged in plaintext).
- **JWT** bearer-token auth with expiry; role-based route guards (`login_required` / `role_required`) on every sensitive endpoint.
- Waste-cleaning-team signup requires a private **access code**, so the public can't self-grant elevated privileges.
- Server-side validation on every input: email format, password length, GPS coordinates constrained to Nepal's bounding box, file extension + 6MB size cap on photo uploads, uploaded filenames are server-generated UUIDs (no path traversal / no trusting client filenames).
- **Rate limiting** (Flask-Limiter) on auth endpoints to blunt brute-force/credential-stuffing attempts.
- **CORS** locked to an explicit allow-list of frontend origins (`FRONTEND_ORIGINS`), not `*`.
- Security response headers (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`) set on every response.
- Login responses don't reveal whether an email exists ("Invalid email or password" for both cases).
- MongoDB queried exclusively through parameterized `pymongo` calls (no string-built queries), and `ObjectId` parsing is wrapped to reject malformed ids instead of throwing.
- PHP gateway re-validates/sanitizes every field independently of the Flask backend (defense in depth) and is not reachable from the public internet by CORS policy.
- Secrets (`JWT_SECRET`, `TEAM_SIGNUP_CODE`, `MONGO_URI`) are read from environment variables only, never hard-coded; `.env` files are gitignored.

**For production**, additionally put the app behind HTTPS/TLS, move uploaded photos to object storage (S3/GCS) instead of local disk, add CSRF protection if you switch the token store to cookies, and swap the in-memory rate-limit store for Redis.

## Extending the Nepal map data

`backend/data/wards.json` ships with a representative set of 12 major municipalities (enough to demo every province). Swap in the full 753-local-level dataset from Nepal's Election Commission / local government GIS portal for production coverage — the frontend already reads municipality/ward lists dynamically from `/api/wards`, so no code changes are needed, just richer data.
