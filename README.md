# CareSlot – Healthcare Appointment System

Full-stack project: **React (Vite)** frontend + **Node.js/Express** backend + **MySQL** database.

```
careslot/
├── backend/    Express REST API, JWT auth, MySQL (mysql2)
│   ├── schema.sql
│   ├── db.js  server.js  .env.example
└── frontend/   React single-page app
    └── src/App.jsx  api.js  styles.css
```

## Setup

### 1. Database
Install MySQL 8+, then create the tables:
```
mysql -u root -p < backend/schema.sql
```

### 2. Backend (port 5000)
```
cd backend
cp .env.example .env     # on Windows: copy .env.example .env  -> then put your MySQL password in .env
npm install
npm start
```
On first start it seeds three demo doctors (password `password123`):
asha@clinic.test, ravi@clinic.test, meera@clinic.test

### 3. Frontend (port 5173)
```
cd frontend
npm install
npm run dev
```
Open http://localhost:5173. Vite proxies `/api` calls to the backend.

## Features
- Patient registration and login (bcrypt + JWT), roles: patient / doctor
- Patients: choose a doctor and date, see free 30-minute slots, book, cancel
- Doctors: see their schedule, mark visits done or cancel
- Double booking blocked by a MySQL unique key on a generated column; cancelled slots can be re-booked

## API
| Method | Route | Role |
|---|---|---|
| POST | /api/register, /api/login | public |
| GET | /api/doctors | any |
| GET | /api/doctors/:id/slots?date=YYYY-MM-DD | any |
| POST | /api/appointments | patient |
| GET | /api/appointments | any (own only) |
| PATCH | /api/appointments/:id | patient: cancel; doctor: complete/cancel |

## Production notes
Set a strong `JWT_SECRET`, run `npm run build` in `frontend` and serve `dist/` behind a reverse proxy, restrict CORS to your domain.
