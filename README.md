# SILONG – Full Stack Web Application
## Play. Plant. Protect.

A gamified environmental platform supporting real-world reforestation through in-game revenue, sapling sponsorship, and NGO partnerships.

---

## Project Structure

```
silong/
├── backend/                  # Node.js + Express API
│   ├── config/
│   │   ├── database.js       # MySQL pool
│   │   └── schema.sql        # Full DB schema
│   ├── controllers/
│   │   ├── auth.controller.js
│   │   ├── admin.controller.js
│   │   ├── ngo.controller.js
│   │   ├── public.controller.js
│   │   ├── game.controller.js
│   │   └── packages.controller.js
│   ├── middleware/
│   │   ├── auth.middleware.js  # JWT + RBAC
│   │   └── upload.middleware.js # Multer
│   ├── routes/
│   │   ├── auth.routes.js
│   │   ├── admin.routes.js
│   │   ├── ngo.routes.js
│   │   ├── public.routes.js
│   │   ├── game.routes.js
│   │   └── packages.routes.js
│   ├── services/
│   │   └── audit.service.js
│   ├── uploads/              # Uploaded images
│   ├── server.js             # Express entry point
│   ├── package.json
│   └── .env.example
│
└── frontend/                 # React + Vite
    ├── src/
    │   ├── components/
    │   │   ├── admin/
    │   │   │   └── AdminLayout.jsx
    │   │   ├── ngo/
    │   │   │   └── NGOLayout.jsx
    │   │   ├── public/
    │   │   │   └── PublicLayout.jsx
    │   │   └── shared/
    │   │       ├── StatCard.jsx
    │   │       ├── Badge.jsx
    │   │       ├── Modal.jsx
    │   │       └── Pagination.jsx
    │   ├── context/
    │   │   └── AuthContext.jsx
    │   ├── pages/
    │   │   ├── admin/
    │   │   │   ├── AdminDashboard.jsx
    │   │   │   ├── AdminPayments.jsx
    │   │   │   ├── AdminNGOs.jsx
    │   │   │   ├── AdminReports.jsx
    │   │   │   ├── AdminRevenue.jsx
    │   │   │   └── AdminAuditLogs.jsx
    │   │   ├── ngo/
    │   │   │   ├── NGODashboard.jsx
    │   │   │   ├── NGOSubmitReport.jsx
    │   │   │   ├── NGOReports.jsx
    │   │   │   └── NGOProfile.jsx
    │   │   └── public/
    │   │       ├── HomePage.jsx
    │   │       ├── TransparencyPage.jsx
    │   │       ├── ReportsPage.jsx
    │   │       ├── NGODirectoryPage.jsx
    │   │       └── GalleryPage.jsx
    │   ├── utils/
    │   │   └── api.js
    │   ├── App.jsx
    │   ├── main.jsx
    │   └── index.css
    ├── index.html
    ├── package.json
    ├── vite.config.js
    ├── tailwind.config.js
    └── postcss.config.js
```

---

## Local Development Setup

### Prerequisites
- Node.js v18+
- MySQL 8.0+

### 1. Database Setup
```bash
# Log in to MySQL
mysql -u root -p

# Run the schema
source /path/to/silong/backend/config/schema.sql
```

### 2. Backend Setup
```bash
cd backend
cp .env.example .env
# Edit .env with your MySQL credentials and JWT secret
npm install
npm run dev
# API runs on http://localhost:5000
```

### 3. Frontend Setup
```bash
cd frontend
npm install
npm run dev
# App runs on http://localhost:5173
```

### 4. Default Admin Login
- **Email:** `admin@silong.ph`
- **Password:** `admin123`
> ⚠️ Change this immediately in production!

---

## Railway Deployment

### Backend on Railway

1. Create a new Railway project
2. Add a **MySQL** plugin from Railway's services
3. Note the `DATABASE_URL` environment variable Railway provides
4. Connect your GitHub repo or deploy via Railway CLI

**Environment variables to set in Railway:**
```
NODE_ENV=production
JWT_SECRET=<your-strong-random-secret>
DB_HOST=${{MySQL.MYSQLHOST}}
DB_PORT=${{MySQL.MYSQLPORT}}
DB_USER=${{MySQL.MYSQLUSER}}
DB_PASSWORD=${{MySQL.MYSQLPASSWORD}}
DB_NAME=${{MySQL.MYSQLDATABASE}}
FRONTEND_URL=https://your-frontend-domain.com
GCASH_NUMBER=09XX-XXX-XXXX
GCASH_NAME=SILONG FOUNDATION
```

**railway.json (place in backend folder):**
```json
{
  "$schema": "https://railway.app/railway-schema.json",
  "build": {
    "builder": "NIXPACKS"
  },
  "deploy": {
    "startCommand": "node server.js",
    "healthcheckPath": "/health"
  }
}
```

**Run DB schema on Railway:**
```bash
# Via Railway CLI
railway run mysql -h $MYSQLHOST -u $MYSQLUSER -p$MYSQLPASSWORD $MYSQLDATABASE < config/schema.sql
```

### Frontend on Railway (or Vercel/Netlify)

**For Railway:**
1. Create a second service for the frontend
2. Set build command: `npm run build`
3. Set environment variable: `VITE_API_URL=https://your-backend.railway.app`

**vite.config.js update for production:**
Update the proxy to point to your Railway backend URL, or set `VITE_API_URL` and update `api.js`:
```js
const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || '/api',
})
```

**For Vercel/Netlify (recommended for frontend):**
```bash
# vercel.json
{
  "rewrites": [
    { "source": "/api/:path*", "destination": "https://your-backend.railway.app/api/:path*" }
  ]
}
```

---

## API Reference

### Authentication
| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/auth/login` | Login (Admin / NGO) |
| GET | `/api/auth/me` | Get current user |
| PUT | `/api/auth/change-password` | Change password |

### Admin (requires ADMIN JWT)
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/admin/dashboard` | Dashboard stats |
| GET | `/api/admin/payments` | List payments |
| PATCH | `/api/admin/payments/:id/verify` | Approve/Reject payment |
| GET | `/api/admin/ngos` | List NGOs |
| POST | `/api/admin/ngos` | Create NGO |
| PUT | `/api/admin/ngos/:id` | Update NGO |
| PATCH | `/api/admin/ngos/:id/toggle-status` | Toggle NGO active/inactive |
| GET | `/api/admin/reports` | List planting reports |
| PATCH | `/api/admin/reports/:id/verify` | Approve/Reject report |
| GET | `/api/admin/revenue` | Revenue data |
| POST | `/api/admin/revenue` | Add revenue record |
| POST | `/api/admin/allocations` | Allocate funds to NGO |
| GET | `/api/admin/audit-logs` | Audit trail |

### NGO (requires NGO JWT)
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/ngo/dashboard` | NGO dashboard stats |
| GET | `/api/ngo/profile` | NGO profile |
| GET | `/api/ngo/reports` | NGO's reports |
| GET | `/api/ngo/reports/:id` | Single report |
| POST | `/api/ngo/reports` | Submit report (multipart) |

### Public (no auth)
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/public/hero-stats` | Homepage stats |
| GET | `/api/public/transparency` | Transparency data |
| GET | `/api/public/reports` | Approved reports |
| GET | `/api/public/ngos` | NGO directory |
| GET | `/api/public/gallery` | Evidence gallery |
| GET | `/api/packages` | Coin packages + GCash info |

### Godot Game API
| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/game/login` | Register/login player |
| GET | `/api/game/player-profile` | Player profile |
| GET | `/api/game/wallet` | Wallet + transactions |
| GET | `/api/game/coin-balance` | Just the balance |
| GET | `/api/game/purchase-status` | Purchase history |
| POST | `/api/game/purchase` | Submit GCash purchase |
| POST | `/api/game/sponsor` | Spend coins on sapling |
| GET | `/api/game/sponsorships` | Player's sponsorships |

---

## Godot Integration Guide

```gdscript
# In your Godot project

const BASE_URL = "https://your-backend.railway.app/api/game"
var token = ""
var player_id = 0

func game_login(game_user_id: String, username: String):
    var body = JSON.stringify({"game_user_id": game_user_id, "username": username})
    var headers = ["Content-Type: application/json"]
    $HTTPRequest.request(BASE_URL + "/login", headers, HTTPClient.METHOD_POST, body)

func get_coin_balance():
    var headers = ["Authorization: Bearer " + token]
    $HTTPRequest.request(BASE_URL + "/coin-balance", headers, HTTPClient.METHOD_GET)

func submit_purchase(package_id: int, amount_paid: float, gcash_ref: String):
    var body = JSON.stringify({
        "package_id": package_id,
        "amount_paid": amount_paid,
        "gcash_reference_number": gcash_ref
    })
    var headers = ["Content-Type: application/json", "Authorization: Bearer " + token]
    $HTTPRequest.request(BASE_URL + "/purchase", headers, HTTPClient.METHOD_POST, body)
```

---

## Security Notes

1. **Change the default admin password** before going live
2. **Set a strong JWT_SECRET** (32+ random characters)
3. **Configure CORS** to only allow your frontend domain in production
4. **Use HTTPS** — Railway provides this automatically
5. **Upload validation** — only images are accepted, max 5MB each
6. **Rate limiting** — 200 requests per 15 minutes per IP
7. **SQL injection** — prevented via parameterized queries throughout
8. **bcrypt** — used for all password hashing (10 rounds)

---

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Frontend | React 18, Vite, Tailwind CSS, React Router v6 |
| State | React Context API |
| HTTP Client | Axios |
| Charts | Recharts |
| Icons | Lucide React |
| Backend | Node.js, Express.js |
| Auth | JWT + bcryptjs |
| Database | MySQL 8 (mysql2) |
| File Upload | Multer |
| Security | Helmet, express-rate-limit |
| Deployment | Railway |
