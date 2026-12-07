# FarmMind AI — Shared API Contracts

Core REST endpoints for synchronization between `frontend-web`, `android-app`, and `backend`:

- `POST /api/v1/auth/register` — Register farmer (`username`, `full_name`, `age`, `mobile`, `village`, `password`)
- `POST /api/v1/auth/login` — Authenticate farmer (`username`, `password`)
- `GET/POST /api/v1/farms` — List or create farms (`name`, `area`, `soil_type`, `soil_ph`, `village`)
- `GET/POST /api/v1/farms/{farm_id}/crops` — List or register crop profiles (`crop_name`, `variety`, `sowing_date`, `area`)
- `POST /api/v1/crops/{crop_id}/diagnosis` — Submit leaf image / edge scan result (`disease`, `confidence`, `severity`, `treatment`)
- `GET /api/v1/crops/{crop_id}/growth` — Fetch growth timeline, health scores, irrigation & fertilizer schedule
- `POST /api/v1/chatbot/query` — Crop-scoped RAG advisory query
- `POST /api/v1/sync/push` & `GET /api/v1/sync/pull` — Offline-first delta synchronization
- `GET /api/v1/agro-shops`, `GET/POST /api/v1/community`, `GET /api/v1/mandi` — Separate community & market tabs
