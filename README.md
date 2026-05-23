# QuantumShield Identity

Post-quantum workforce authentication and identity verification (MVP). Users enroll with **device-bound PQC keys** and **live face verification**, then sign in via **challenge–response** using NIST-aligned algorithms through [liboqs](https://github.com/open-quantum-safe/liboqs).

## What it does

| Capability | Description |
|------------|-------------|
| **Enrollment** | Work email, device binding, Kyber + Dilithium key generation, live camera biometrics |
| **Login** | Server nonce → device signs with Dilithium → verify → short-lived JWT session |
| **Risk** | Optional fraud/risk scoring on login attempts |
| **Quantum Lab** | Qiskit demos for RSA threat modeling and PQC migration guidance (research/education) |

You do **not** need a quantum computer to run this app. It uses **post-quantum cryptography** (math resistant to future quantum attacks on RSA/ECDSA), not quantum hardware at runtime.

## Authentication flow

```text
ENROLL (once)                    LOGIN (each session)
─────────────                    ────────────────────
Identity (email)                 User ID + trusted device_id
    ↓                                ↓
Device bind → PQC keypairs       POST /authenticate/challenge (nonce)
    ↓                                ↓
Live face verify                 POST /authenticate/sign (Dilithium)
    ↓                                ↓
Stored in SQLite                 POST /authenticate → JWT
```

**Fail closed:** wrong device, invalid signature, or expired challenge → access denied.

## Post-quantum cryptography

Implemented in `backend/app/services/pqc_service.py` via **liboqs-python** and native **liboqs** (`oqs.dll` / `liboqs.so`).

| Algorithm (config) | NIST family | Role in MVP |
|--------------------|-------------|-------------|
| **Kyber768** (`DEFAULT_KEM`) | ML-KEM | KEM keypair generated at registration; public key stored server-side; encapsulate/decapsulate ready for future session key exchange |
| **Dilithium3** (`DEFAULT_SIG`) | ML-DSA | **Active login path:** sign challenge nonce, server verifies with stored public key |

`app/liboqs_paths.py` falls back to **ML-KEM-768** / **ML-DSA-65** if the primary algorithm names are unavailable in your liboqs build.

| Component | Technology | Notes |
|-----------|------------|--------|
| Session token | JWT (HS256) | Issued **after** PQC signature verification; classical MVP token |
| Challenge nonce | `secrets.token_urlsafe` | Random; not PQC itself |
| Native lib missing | Dev stubs | API stays runnable; signatures use stub format until liboqs is built |

Verify backend at startup:

```bash
cd backend
# Windows
set PYTHONPATH=.
python -c "from app.services.pqc_service import pqc_service; print(pqc_service.algorithm_info())"
```

Expect `"backend": "liboqs"` when native lib is loaded.

## Stack

| Layer | Technology |
|-------|------------|
| Frontend | React 18 + Vite + TypeScript + React Router |
| Backend | Python 3.12 + FastAPI + SQLAlchemy (async) |
| Database | SQLite (`quantumshield.db`) — PostgreSQL-ready via `DATABASE_URL` |
| PQC | liboqs-python + native liboqs (optional; dev stubs if missing) |
| Biometrics | MVP heuristic liveness/match (`app/services/ai_service.py`) |
| Quantum research | Qiskit + Qiskit Aer (`backend/quantum/`) |

## Project structure

```text
quantum/
├── backend/
│   ├── app/
│   │   ├── api/routes/      # register, auth, verify, risk, quantum
│   │   ├── services/        # auth_service, pqc_service, ai_service
│   │   ├── db/              # models, async session
│   │   ├── liboqs_paths.py  # native lib discovery & runtime
│   │   ├── config.py
│   │   └── main.py
│   ├── quantum/             # Qiskit threat / simulation helpers
│   ├── requirements.txt
│   ├── .env.example
│   └── run.py
├── frontend/
│   └── src/
│       ├── pages/           # Dashboard, Register, Login, QuantumLab
│       ├── components/      # UI + LiveCameraCapture
│       ├── api/client.ts
│       └── context/AuthContext.tsx
├── liboqs/                  # preferred: clone & build native lib here
├── backend/liboqs/          # alternate clone location (auto-detected)
├── docker-compose.yml
└── README.md
```

## Frontend routes

| Path | Page |
|------|------|
| `/` | Dashboard (session status, PQC backend info) |
| `/register` | 3-step enrollment: identity → device keys → biometrics |
| `/login` | PQC challenge–response sign-in |
| `/quantum` | Quantum Lab (threat analysis, simulation, migration guide) |

App: http://localhost:5173 — API proxied to http://localhost:8000 via Vite (`/api`, `/health`).

## Quick start (local)

### Prerequisites

- Python 3.11+
- Node.js 18+
- (Optional PQC) CMake, C++ build tools — see [liboqs setup](#liboqs-native-build)

### Backend

```bash
cd backend
python -m venv .venv
```

**Windows**

```bat
.venv\Scripts\activate
pip install -r requirements.txt
copy .env.example .env
set PYTHONPATH=.
python run.py
```

**Linux / macOS**

```bash
source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
export PYTHONPATH=.
python run.py
```

- API: http://localhost:8000  
- OpenAPI: http://localhost:8000/docs  
- Health: http://localhost:8000/health  

### Frontend

```bash
cd frontend
npm install
npm run dev
```

Open http://localhost:5173 → **Register** a user → **Login** with the returned user ID.

## Configuration

Copy `backend/.env.example` to `backend/.env`:

| Variable | Default | Description |
|----------|---------|-------------|
| `SECRET_KEY` | (change me) | JWT signing secret |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | `2` | Session TTL |
| `DATABASE_URL` | `sqlite+aiosqlite:///./quantumshield.db` | Async DB URL |
| `CORS_ORIGINS` | `["http://localhost:5173"]` | Allowed frontend origins |
| `DEFAULT_KEM` | `Kyber768` | liboqs KEM algorithm |
| `DEFAULT_SIG` | `Dilithium3` | liboqs signature algorithm |
| `OQS_INSTALL_PATH` | `<repo>/liboqs/install` | Native liboqs install prefix |

Path resolution is handled by `app/liboqs_paths.py`: prefers `<repo>/liboqs`, then `backend/liboqs`, and searches `install/bin`, `install/lib`, and local `build/` trees for the shared library.

## API endpoints

Base path: `/api/v1`

| Method | Path | Description |
|--------|------|-------------|
| POST | `/register` | Enroll user; generate/store PQC public keys; return device secrets once |
| GET | `/generate-keys` | Generate Kyber + Dilithium keypairs (inspect algorithms/backend) |
| POST | `/verify-face` | Live face verification (liveness + match scores) |
| POST | `/authenticate/challenge` | Issue one-time auth nonce (5 min TTL) |
| POST | `/authenticate/sign` | Sign message with device Dilithium secret |
| POST | `/authenticate` | Verify signature; issue JWT on success |
| POST | `/issue-token` | Issue JWT for user/device |
| GET | `/me` | Validate Bearer session (401 if expired) |
| POST | `/risk-analysis` | Fraud risk scoring |
| GET | `/quantum/threat-analysis` | Qiskit RSA threat model |
| GET | `/quantum/simulate` | Small circuit simulation |
| GET | `/quantum/pqc-migration` | PQC migration guidance |

## Docker

```bash
docker compose up --build
```

Runs backend on port **8000** and frontend on **5173**. The default image installs Python deps only; **native liboqs is not built inside the container** — the backend uses dev stubs unless you extend the Dockerfile to compile liboqs.

## liboqs (native build)

`liboqs-python` wraps the C library. You need the **native shared library** (`oqs.dll` on Windows, `liboqs.so` on Linux, `liboqs.dylib` on macOS). Without it, the API runs with **dev stubs** (login still works in demo mode).

### 1. Python package

```bash
cd backend
source .venv/bin/activate   # or .venv\Scripts\activate on Windows
pip install -r requirements.txt
```

### 2. Clone source (if missing)

Use **one** location (repo root is recommended):

```bash
cd /path/to/quantum
git clone --depth 1 --branch 0.15.0 https://github.com/open-quantum-safe/liboqs.git liboqs
```

### 3. Build and install

**Windows** (Visual Studio Build Tools + CMake on PATH):

```bat
cd liboqs
cmake -S . -B build -DBUILD_SHARED_LIBS=ON -DOQS_BUILD_ONLY_LIB=ON
cmake --build build --config Release
cmake --install build --prefix install
```

**Linux / macOS**:

```bash
cd liboqs
cmake -S . -B build -DBUILD_SHARED_LIBS=ON -DOQS_BUILD_ONLY_LIB=ON
cmake --build build --config Release
cmake --install build --prefix install
```

Set in `backend/.env` (use your absolute repo path):

```env
OQS_INSTALL_PATH=/path/to/quantum/liboqs/install
```

### 4. Verify and run

```bash
cd backend
export PYTHONPATH=.    # Windows: set PYTHONPATH=.
python -c "from app.services.pqc_service import pqc_service; print(pqc_service.algorithm_info())"
python run.py
```

## MVP limitations

- Device **secret keys** stored in browser local storage (production: secure enclave / HSM).
- Challenges stored **in memory** (production: Redis).
- JWT is **classical HS256**, not PQC-signed.
- KEM keys issued at enroll; **login uses signatures only** today.
- Face verification uses **placeholder** scoring — replace with production ML models.
- Biometric images are processed for demo scoring; review privacy/compliance before production.

## Roadmap

- PostgreSQL + Redis, HSM key storage, KEM-wrapped session keys, hybrid/PQC JWT
- Production face/liveness models, adaptive MFA, SSO (OIDC/SAML)
- Admin console and audit exports

## License

Proprietary — QuantumShield Identity MVP.
