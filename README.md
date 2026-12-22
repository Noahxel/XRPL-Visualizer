# XRPL Visualizer 

> A real-time 3D visualization of the XRP Ledger — watch transactions fly across the globe, explore ledger blocks as futuristic cities, and learn XRPL through interactive quests.

Built at **Hack the Block 2026** (Paris Blockchain Week), where it won the **Pixel Meets Chain** bounty from XRPL Commons.

**Live demo:** https://xrplvisualizer.vercel.app

---

## What it does

XRPL Visualizer turns raw blockchain data into an immersive 3D experience. It connects directly to the XRP Ledger via WebSocket and renders every transaction and ledger close in real time.

### Globe View
- Live transaction arcs fire across a dark-earth globe as each TX is validated
- A blockchain ring at the equator records every ledger close as a glowing block
- Color-coded lasers by transaction type (Payment, OfferCreate, TrustSet, NFT, Escrow…)
- Drag to orbit, scroll to zoom, Space to pause
- Click any block on the ring to inspect it, or dive inside

### City View
- Each ledger block is rendered as a neon futuristic city
- Buildings represent individual transactions — height scales with XRP value
- Hover to preview, click for full transaction details
- Sidebar with scatter graph, type breakdown, and live filters
- Navigate between blocks with ◀ ▶ arrows
- Search any ledger by index or date (binary search over 90M+ ledgers)

### Quest System
- 30 interactive quests across 6 phases: Getting Started → Mastery
- Mix of action quests (drag the globe, open City View, pause…) and knowledge quizzes
- Progress persisted locally and synced to the backend when logged in
- Level-up animations and reward descriptions for each quest

### Classrooms & Leaderboards (`/classroom`)
- Teachers create a classroom and get a 6-letter invite code
- Students join by code and automatically appear on the scoreboard
- Live scoreboard ranks members by quest completion with progress bars
- Any number of classrooms can coexist; scoreboards are public

---

## Tech Stack

### Frontend (`/frontend`)

| Layer | Technology |
|---|---|
| 3D Engine | [Three.js](https://threejs.org) v0.170 |
| XRPL Connection | [xrpl.js](https://js.xrpl.org) v4.1 (WebSocket) |
| Build tool | [Vite](https://vitejs.dev) v6 |
| Language | Vanilla JS (ES Modules) |
| Rendering | WebGL via Three.js — custom GLSL shaders for Earth, atmosphere, lasers |
| Deployment | Vercel (static) |

**Key frontend modules:**

| File | Role |
|---|---|
| `scene.js` | Three.js scene, camera, OrbitControls, animation loop |
| `xrpl-client.js` | WebSocket client — subscribes to `ledger` + `transactions` streams |
| `tx-lasers.js` | Arc laser pool — fires, animates, and raycasts transaction arcs |
| `blockchain-ring.js` | Equatorial ring that accumulates ledger blocks |
| `ledger-blocks.js` | 3D block mesh management on the ring |
| `city-view.js` | Full city renderer — buildings, scatter graph, sidebar, filters |
| `quest-system.js` | 30-quest engine with action detection and quiz flow |
| `demo-tutorial.js` | Step-by-step guided demo overlay |
| `api.js` | Backend API client with JWT auth and localStorage session |

### Backend (`/backend`)

| Layer | Technology |
|---|---|
| Runtime | [Bun](https://bun.sh) ≥ 1.0 |
| Framework | [Hono](https://hono.dev) v4 |
| Database | SQLite via `bun:sqlite` (built-in, zero config) |
| Auth | JWT (HS256) via `jose` + bcrypt password hashing |
| Deployment | Render (with persistent disk for SQLite) |

**API endpoints:**

| Method | Route | Auth | Description |
|---|---|---|---|
| `POST` | `/api/auth/register` | — | Create account → returns JWT |
| `POST` | `/api/auth/login` | — | Login → returns JWT |
| `GET` | `/api/me` | ✓ | Profile + quest progress summary |
| `GET` | `/api/classrooms` | — | List all classrooms with member count |
| `POST` | `/api/classrooms` | ✓ | Create classroom (auto-generates invite code) |
| `POST` | `/api/classrooms/join` | ✓ | Join classroom by 6-letter code |
| `GET` | `/api/classrooms/:id` | — | Classroom detail + full scoreboard |
| `GET` | `/api/progress` | ✓ | Get all quest progress for current user |
| `PUT` | `/api/progress/:questIndex` | ✓ | Mark a quest complete |
| `POST` | `/api/progress/sync` | ✓ | Bulk sync progress array |

---

## Project Structure

```
XRPL-Visualizer/
├── frontend/                   # Vite app (deployed to Vercel)
│   ├── index.html              # Globe view + landing page
│   ├── classroom.html          # Classroom & leaderboard page
│   ├── src/
│   │   ├── main.js             # App entry — wires everything together
│   │   ├── scene.js            # Three.js scene setup
│   │   ├── xrpl-client.js      # XRPL WebSocket client
│   │   ├── tx-lasers.js        # Transaction arc rendering
│   │   ├── blockchain-ring.js  # Equatorial ledger ring
│   │   ├── ledger-blocks.js    # Block mesh management
│   │   ├── city-view.js        # City block explorer
│   │   ├── quest-system.js     # Interactive quest engine
│   │   ├── demo-tutorial.js    # Guided demo overlay
│   │   ├── shooting-star.js    # Background shooting stars
│   │   └── api.js              # Backend API client
│   ├── public/
│   │   ├── favicon.png
│   │   └── textures/
│   │       └── earth_nightmap.jpg
│   ├── package.json
│   └── vite.config.js
│
├── backend/                    # Hono API (deployed to Render)
│   ├── src/
│   │   ├── index.js            # App entry — Hono + CORS + routes
│   │   ├── db.js               # SQLite schema + prepared queries
│   │   ├── middleware.js       # JWT sign/verify + auth middleware
│   │   └── routes/
│   │       ├── auth.js         # Register + login
│   │       ├── classrooms.js   # Classroom CRUD + join
│   │       └── progress.js     # Quest progress sync
│   ├── package.json
│   └── .env.example
│
├── render.yaml                 # Render deployment config
├── .gitignore
└── README.md
```

---

## Running Locally

**Requirements:** Node.js ≥ 18, Bun ≥ 1.0

### 1. Backend

```bash
cd backend

# Copy and fill env
cp .env.example .env
# Set JWT_SECRET to any long random string

bun install
bun start
# → http://localhost:3001
```

### 2. Frontend

```bash
cd frontend

# Set the backend URL
echo "VITE_API_URL=http://localhost:3001" > .env

npm install
npm run dev
# → http://localhost:3000
```

---

## Deployment

### Frontend → Vercel

1. Import the GitHub repo into Vercel
2. Set **Root Directory** to `/frontend`
3. Framework preset auto-detects as **Vite**
4. Add environment variable: `VITE_API_URL=https://your-backend.onrender.com`
5. Deploy

### Backend → Render

The `render.yaml` at the repo root pre-configures everything:

```yaml
rootDir: backend
buildCommand: bun install
startCommand: bun src/index.js
```

Required environment variables on Render:

| Variable | Value |
|---|---|
| `JWT_SECRET` | Long random secret (Render can auto-generate) |
| `PORT` | `3001` |
| `DB_PATH` | `/data/xrpl.db` (requires a persistent disk mount at `/data`) |

> **Important:** Mount a Render Disk at `/data` (1 GB) so the SQLite database survives redeploys.

Generate a secure JWT secret:
```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

---

## XRPL Integration

The app connects to the XRP Ledger mainnet via WebSocket at `wss://xrplcluster.com` (community cluster, no API key needed).

**Supported networks** (switchable in-app):
- Mainnet — `wss://xrplcluster.com`
- Testnet — `wss://s.altnet.rippletest.net:51233`
- Devnet — `wss://s.devnet.rippletest.net:51233`

**Live data consumed:**
- `ledger` stream — every ledger close (~3-5 seconds)
- `transactions` stream — every validated transaction in real time

**Historical data** — the history browser performs a binary search over XRPL's 90M+ ledgers using the `ledger` command with `close_time` to find any date within seconds.

---

## Authors

- **Noah Le Veve** — noah.le-veve@epitech.eu
- **Nicolas Poupon** — nicolas.poupon@epitech.eu

Built at [Hack the Block 2026](https://www.parisblockchainweek.com/hackathon) — Paris Blockchain Week  
Powered by XRPL Commons & Kryptosphere
