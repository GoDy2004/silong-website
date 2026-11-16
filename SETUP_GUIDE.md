# SILONG – Step-by-Step Setup Guide

---

## PART 1: WHAT YOU NEED TO INSTALL FIRST

Before anything else, install these on your computer:

### 1. Node.js
- Go to https://nodejs.org
- Download the **LTS** version (the one that says "Recommended for most users")
- Install it. To verify it worked, open a terminal and type:
  ```
  node --version
  npm --version
  ```
  Both should show a version number.

### 2. MySQL
- Go to https://dev.mysql.com/downloads/mysql/
- Download **MySQL Community Server** for your OS
- During installation, set a **root password** — remember this, you'll need it
- Also install **MySQL Workbench** (optional but helpful for viewing your database visually)
  - Available at https://dev.mysql.com/downloads/workbench/

### 3. Git (optional but recommended)
- Go to https://git-scm.com/downloads
- Install it

---

## PART 2: EXTRACT THE PROJECT

1. Download `silong-fullstack.zip`
2. Extract it somewhere easy to find, like your Desktop or Documents folder
3. You should now have a folder called `silong/` containing:
   ```
   silong/
   ├── backend/
   ├── frontend/
   └── README.md
   ```

---

## PART 3: SET UP THE DATABASE

### Step 1 — Open MySQL
Open your terminal (Command Prompt on Windows, Terminal on Mac/Linux) and log in to MySQL:
```bash
mysql -u root -p
```
It will ask for your password. Type it (you won't see characters — that's normal) and press Enter.

### Step 2 — Run the Schema
Once you're inside MySQL (you'll see `mysql>`), run these commands **in this exact order**. Replace the path with wherever you extracted the project. Each `source` command loads one file — run them one at a time, waiting for each to finish before running the next.

**On Windows:**
```sql
source C:\Users\YourName\Desktop\silong\backend\config\schema.sql
source C:\Users\YourName\Desktop\silong\backend\config\schema_update.sql
source C:\Users\YourName\Desktop\silong\backend\config\schema_update2.sql
source C:\Users\YourName\Desktop\silong\backend\config\schema_update3_compatible.sql
source C:\Users\YourName\Desktop\silong\backend\config\schema_update4_seed_inventory.sql
```

**On Mac/Linux:**
```sql
source /Users/YourName/Desktop/silong/backend/config/schema.sql
source /Users/YourName/Desktop/silong/backend/config/schema_update.sql
source /Users/YourName/Desktop/silong/backend/config/schema_update2.sql
source /Users/YourName/Desktop/silong/backend/config/schema_update3_compatible.sql
source /Users/YourName/Desktop/silong/backend/config/schema_update4_seed_inventory.sql
```

You should see a bunch of lines saying `Query OK` after each file. That means all tables and columns were created. All 5 files must run — skipping any of them (especially `schema_update3_compatible.sql` or `schema_update4_seed_inventory.sql`) will cause errors later when you try to log in or save progress in the game.

### Step 3 — Verify it worked
Still in the MySQL terminal:
```sql
USE silong_db;
SHOW TABLES;
```
You should see a list of 13 tables like `users`, `ngos`, `coin_packages`, etc.

Type `exit` to leave MySQL.

---

## PART 4: SET UP THE BACKEND

### Step 1 — Open a terminal in the backend folder

**Windows:** Open File Explorer, go into the `silong/backend` folder, click the address bar, type `cmd`, press Enter.

**Mac:** Open Terminal, type `cd ` (with a space), then drag the `backend` folder into the terminal window, press Enter.

### Step 2 — Create your environment file
Copy the example file:

**Windows (Command Prompt):**
```
copy .env.example .env
```

**Mac/Linux:**
```
cp .env.example .env
```

### Step 3 — Edit the .env file
Open `silong/backend/.env` in any text editor (Notepad, VS Code, etc.) and fill in your values:

```
PORT=5000
NODE_ENV=development

DB_HOST=localhost
DB_PORT=3306
DB_USER=root
DB_PASSWORD=your_mysql_password_here   ← put your MySQL root password
DB_NAME=silong_db

JWT_SECRET=make_up_a_long_random_string_here_like_this_abc123xyz789   ← make this up

GCASH_NUMBER=09XX-XXX-XXXX            ← your GCash number
GCASH_NAME=SILONG FOUNDATION           ← your GCash account name
GCASH_QR_URL=/uploads/gcash-qr.png    ← leave as-is for now

FRONTEND_URL=http://localhost:5173
```

Save the file.

### Step 4 — Install backend packages
In the terminal (still in the `backend` folder):
```
npm install
```
Wait for it to finish. This downloads all the required libraries.

### Step 5 — Start the backend
```
npm run dev
```
You should see:
```
✅ MySQL connected successfully
🌱 SILONG Backend running on port 5000
```

If you see a MySQL error, double-check your `DB_PASSWORD` in the `.env` file.

**Leave this terminal open.** The backend needs to keep running.

---

## PART 5: SET UP THE FRONTEND

### Step 1 — Open a NEW terminal in the frontend folder
Open a **second** terminal window (keep the backend one open) and navigate to `silong/frontend`.

### Step 2 — Install frontend packages
```
npm install
```

### Step 3 — Start the frontend
```
npm run dev
```
You should see:
```
  VITE v5.x.x  ready in xxx ms

  ➜  Local:   http://localhost:5173/
```

### Step 4 — Open the app
Open your browser and go to: **http://localhost:5173**

You should see the SILONG homepage! 🌱

---

## PART 6: LOG IN FOR THE FIRST TIME

### Admin Login
Go to: **http://localhost:5173/login**

- **Email:** `admin@silong.ph`
- **Password:** `admin123`

⚠️ **Change this password immediately** after logging in (or directly in MySQL):
```sql
-- Don't worry about doing this right now during testing
-- Just remember to change it before going live
```

### Create Your First NGO Account
1. Log in as Admin
2. Go to **NGO Partners** in the sidebar
3. Click **Add NGO**
4. Fill in the details and set a password
5. Log out, then log back in with the NGO email/password to test it

---

## PART 7: ADD YOUR GCASH QR CODE

1. Get your GCash QR code image (download it from the GCash app)
2. Rename it to `gcash-qr.png`
3. Place it in: `silong/backend/uploads/gcash-qr.png`

If the `uploads` folder doesn't exist yet, create it manually inside `silong/backend/`.

---

## PART 8: COMMON ERRORS AND FIXES

### ❌ "Cannot connect to MySQL"
- Make sure MySQL is running. On Windows, check Services. On Mac, check System Preferences → MySQL.
- Double-check your `DB_PASSWORD` in the `.env` file.

### ❌ "Port 5000 is already in use"
- Change `PORT=5000` to `PORT=5001` in `.env`
- Restart the backend

### ❌ "Module not found" errors
- Make sure you ran `npm install` inside both the `backend` AND `frontend` folders separately.

### ❌ Frontend shows blank page or can't load data
- Make sure the **backend is running** (check the first terminal)
- Make sure you're on `http://localhost:5173` (not 5000)

### ❌ Image uploads not working
- Make sure the `backend/uploads/` folder exists
- The backend creates it automatically when you upload your first file, but you can create it manually too

---

## PART 9: DEPLOY TO RAILWAY (Go Live)

### What is Railway?
Railway is a free-to-start cloud platform that hosts your backend and database online so anyone can access the app.

### Step 1 — Create accounts
- Sign up at https://railway.app (free tier available)
- Sign up at https://github.com (if you don't have one)

### Step 2 — Push your code to GitHub
In the `silong` folder (the root, not backend or frontend):
```bash
git init
git add .
git commit -m "Initial commit"
```
Then create a new repository on GitHub and push:
```bash
git remote add origin https://github.com/YOUR_USERNAME/silong.git
git push -u origin main
```

### Step 3 — Deploy the Backend on Railway

1. Go to https://railway.app and click **New Project**
2. Choose **Deploy from GitHub repo**
3. Select your `silong` repository
4. Railway will detect it — set the **Root Directory** to `backend`
5. Click **Add Plugin** → choose **MySQL** — Railway will create a database for you
6. Go to **Variables** tab and add:
   ```
   NODE_ENV=production
   JWT_SECRET=your_long_random_secret_here
   DB_HOST=${{MySQL.MYSQLHOST}}
   DB_PORT=${{MySQL.MYSQLPORT}}
   DB_USER=${{MySQL.MYSQLUSER}}
   DB_PASSWORD=${{MySQL.MYSQLPASSWORD}}
   DB_NAME=${{MySQL.MYSQLDATABASE}}
   GCASH_NUMBER=09XX-XXX-XXXX
   GCASH_NAME=SILONG FOUNDATION
   GCASH_QR_URL=/uploads/gcash-qr.png
   FRONTEND_URL=https://your-frontend-url.com  ← fill this in after deploying frontend
   ```
7. Railway will deploy automatically. You'll get a URL like `https://silong-backend.up.railway.app`

### Step 4 — Run the Database Schema on Railway

In Railway, go to your MySQL plugin → **Connect** → open the MySQL shell and paste the entire contents of `backend/config/schema.sql`.

Or use Railway CLI:
```bash
npm install -g @railway/cli
railway login
railway link
railway run mysql -h $MYSQLHOST -u $MYSQLUSER -p$MYSQLPASSWORD $MYSQLDATABASE < backend/config/schema.sql
```

### Step 5 — Deploy the Frontend

**Option A: Deploy on Railway too**
1. Add a new service in your Railway project
2. Set root directory to `frontend`
3. Add environment variable:
   ```
   VITE_API_URL=https://your-backend.up.railway.app/api
   ```
4. Update `frontend/src/utils/api.js` to use this variable:
   ```js
   const api = axios.create({
     baseURL: import.meta.env.VITE_API_URL || '/api',
   })
   ```

**Option B: Deploy on Vercel (easier for frontend)**
1. Go to https://vercel.com and sign in with GitHub
2. Click **New Project** → import your repo
3. Set **Root Directory** to `frontend`
4. Add environment variable: `VITE_API_URL=https://your-backend.up.railway.app/api`
5. Deploy — Vercel gives you a URL like `https://silong.vercel.app`

### Step 6 — Update CORS
Go back to Railway → your backend service → Variables:
```
FRONTEND_URL=https://silong.vercel.app   ← your actual Vercel URL
```
Redeploy the backend.

---

## PART 10: TESTING CHECKLIST

Before submitting your capstone, test each of these:

**Public Portal**
- [ ] Homepage loads with stats
- [ ] Transparency page shows revenue data
- [ ] Reports page shows approved reports
- [ ] NGO Directory shows partner NGOs
- [ ] Gallery shows uploaded images

**Admin Portal**
- [ ] Login works
- [ ] Dashboard stats load
- [ ] Can create an NGO account
- [ ] Can approve/reject a payment
- [ ] Can approve/reject a planting report
- [ ] Revenue records show correctly
- [ ] Audit logs record actions

**NGO Portal**
- [ ] Login works
- [ ] Can submit a report with images
- [ ] Report appears with "Pending" status
- [ ] After admin approves, status changes to "Approved"
- [ ] Approved report appears on public portal

**Godot Integration**
- [ ] `POST /api/game/login` returns a token
- [ ] `GET /api/game/coin-balance` returns balance
- [ ] `POST /api/game/purchase` creates a pending transaction
- [ ] After admin approves, balance updates

---

## QUICK REFERENCE

| What | URL |
|------|-----|
| Public site | http://localhost:5173 |
| Admin portal | http://localhost:5173/admin |
| NGO portal | http://localhost:5173/ngo |
| Login page | http://localhost:5173/login |
| Backend API | http://localhost:5000/api |
| Health check | http://localhost:5000/health |

| Default Admin | |
|---------------|---|
| Email | admin@silong.ph |
| Password | admin123 |

| Terminal 1 | `cd backend && npm run dev` |
|------------|----------------------------|
| Terminal 2 | `cd frontend && npm run dev` |
