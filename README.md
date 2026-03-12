# NEU Laboratory Usage Log System

> A web-based laboratory usage tracking system for New Era University — College of Computer Studies. Replaces manual log sheets with a real-time QR-based time-in and time-out system.

**Developer:** Marlan R. Alfonso — 3rd Year BSCS  
**Version:** 1.1 — Final Release  
**Live App:** https://neu-lab-usage-log.web.app  
**Stack:** React.js + Firebase (Firestore, Authentication, Hosting)

---

## 📋 Table of Contents

- [System Overview](#system-overview)
- [Features](#features)
- [Tech Stack](#tech-stack)
- [For Professors — How to Access](#for-professors--how-to-access)
- [For the Evaluator / Professor](#for-the-evaluator--professor)
- [Running Locally (Developer Setup)](#running-locally-developer-setup)
- [Project Structure](#project-structure)
- [Design Patterns](#design-patterns)
- [Firestore Collections](#firestore-collections)
- [Known Constraints](#known-constraints)

---

## System Overview

The NEU Laboratory Usage Log System is divided into two sides:

| Side | URL | Who Uses It |
|---|---|---|
| **Admin Panel** | `/admin` | System Administrator (CSD) |
| **Professor Portal** | `/professor` | Faculty Members |

Professors scan a QR code posted in the laboratory room. The system records their time-in, tracks elapsed duration in real time, and logs the time-out when they end the session. The Admin can monitor all rooms, manage professors, and force-end sessions remotely.

---

## Features

### Admin Panel
- 📊 Real-time dashboard with session charts (bar + pie)
- 👥 Professor management — add, block, archive faculty
- 🏫 Room management — add rooms, view QR codes, force time out
- 📋 Lab usage logs with filters and CSV export
- 🔴 Live occupancy status with elapsed duration counter

### Professor Portal
- 🔐 Google Sign-In with NEU email validation
- 📷 QR code scanner (in-app camera)
- 🏠 Manual room selection as fallback
- ⏱️ Live session timer
- 📜 Personal session history

---

## Tech Stack

| Layer | Technology |
|---|---|
| Frontend | React.js (functional components + hooks) |
| Database | Firebase Firestore (NoSQL, real-time) |
| Authentication | Firebase Authentication (Google Sign-In) |
| QR Generation | qrcode.react — QRCodeCanvas |
| QR Scanning | html5-qrcode |
| Charts | Recharts — Bar Chart and Pie Chart |
| Styling | Inline styles — no CSS frameworks |
| Hosting | Firebase Hosting (free Spark plan) |

---

## For Professors — How to Access

1. Go to **https://neu-lab-usage-log.web.app**
2. Sign in using your **NEU Google account** (`@neu.edu.ph`)
3. Your account must be registered by the Admin first
4. To time in:
   - **Scan** the QR code posted in the laboratory room using your phone camera, OR
   - Click **"Time In"** on your dashboard and select the room manually
5. To time out:
   - Click **"End Session"** on your active session card

> ⚠️ You must use your `@neu.edu.ph` Google account. Personal Gmail accounts will be denied.

---

## For the Evaluator / Professor

### Viewing the Live System
The system is fully deployed and accessible at:

| Page | URL |
|---|---|
| Main / Login | https://neu-lab-usage-log.web.app |
| Admin Panel | https://neu-lab-usage-log.web.app/admin |
| Professor Portal | https://neu-lab-usage-log.web.app/professor |

### Test Accounts
To evaluate the system, please use the following test credentials or request access from the developer:

- **Admin account** — must be added manually to the `admins` Firestore collection
- **Professor account** — must be added through the Admin Panel

> Contact the developer at **marlan.alfonso@neu.edu.ph** to have your Google account registered as a test evaluator.

### What to Evaluate

| Feature | Where to Test |
|---|---|
| Admin login and dashboard stats | Sign in as Admin → Dashboard tab |
| Add / block / archive a professor | Admin → Professor Management |
| View QR code for a room | Admin → Room Management → View QR |
| Force time out an active session | Admin → Room Management → Force Time Out |
| Real-time room occupancy update | Open Admin + Professor portals side by side |
| Professor QR scan time-in | Scan any room QR with phone camera |
| Lab usage logs + CSV export | Admin → Lab Usage Logs → Export CSV |
| Blocked professor denied login | Block a professor → try signing in as them |

### Viewing the Source Code
The full source code is available in this GitHub repository. Key files to review:

| File | Description |
|---|---|
| `src/pages/AdminDashboard.jsx` | Full Admin Panel UI |
| `src/pages/ProfessorDashboard.jsx` | Professor Portal UI |
| `src/pages/TimeIn.jsx` | QR scan + time-in page |
| `src/pages/ActiveSession.jsx` | Live session screen |
| `src/auth/authStrategies.js` | Role-based auth (Strategy Pattern) |
| `src/repositories/` | All Firestore operations (Repository Pattern) |

---

## Running Locally (Developer Setup)

### Prerequisites
- Node.js v18 or higher
- npm
- A Firebase project with Firestore and Authentication enabled

### Step 1 — Clone the Repository
```bash
git clone https://github.com/YOUR-USERNAME/neu-lab-usage-log.git
cd neu-lab-usage-log
```

### Step 2 — Install Dependencies
```bash
npm install
```

### Step 3 — Set Up Environment Variables
Create a `.env` file in the project root:

```
REACT_APP_FIREBASE_API_KEY=your_api_key_here
REACT_APP_FIREBASE_AUTH_DOMAIN=your_project_id.firebaseapp.com
REACT_APP_FIREBASE_PROJECT_ID=your_project_id
REACT_APP_FIREBASE_STORAGE_BUCKET=your_project_id.appspot.com
REACT_APP_FIREBASE_MESSAGING_SENDER_ID=your_sender_id
REACT_APP_FIREBASE_APP_ID=your_app_id
```

> Get these values from your Firebase Console → Project Settings → Your Apps.

> ⚠️ Never commit `.env` to Git. It is already in `.gitignore`.

### Step 4 — Add an Admin Account
In Firebase Console → Firestore Database → `admins` collection, create a document:
- **Document ID:** your Google email (e.g. `admin@neu.edu.ph`)
- **Fields:** `email` (string), `name` (string), `addedAt` (timestamp)

### Step 5 — Run the App
```bash
npm start
```

Open **http://localhost:3000** in your browser.

### Step 6 — Build for Production
```bash
npm run build
firebase deploy --only hosting
```

---

## Project Structure

```
src/
├── assets/
│   └── neulogo.png
├── auth/
│   └── authStrategies.js       # Strategy Pattern — role-based auth
├── components/
│   └── ProtectedRoute.jsx      # Auth guard component
├── pages/
│   ├── ActiveSession.jsx       # Live session screen
│   ├── AdminDashboard.jsx      # Full admin panel UI
│   ├── Blocked.jsx             # Blocked user page
│   ├── Login.jsx               # Google Sign-In page
│   ├── ProfessorDashboard.jsx  # Professor portal UI
│   ├── TimeIn.jsx              # QR scan + time-in page
│   └── Unauthorized.jsx        # Unauthorized access page
├── repositories/
│   ├── professorRepository.js  # Professor CRUD + subscriptions
│   ├── roomRepository.js       # Room CRUD + subscriptions
│   └── sessionRepository.js    # Session create/end + subscriptions
└── firebase.js                 # Firebase app + Firestore init
```

---

## Design Patterns

### Repository Pattern
All Firestore operations are abstracted into `src/repositories/`. Components never call Firestore directly — they only call repository functions. This keeps the UI layer clean and makes the codebase easier to maintain and test.

### Observer Pattern
All real-time data uses Firestore's `onSnapshot()` listener, wrapped inside `subscribe` methods in each repository. Components call these inside `useEffect` hooks and return the unsubscribe function on cleanup — keeping the UI always in sync with the database.

### Strategy Pattern
Authentication routing is handled by `authStrategies.js`, which defines a verification strategy per user role. Each strategy independently checks Firestore and returns `'ok'`, `'denied'`, or `'blocked'`. Adding a new role only requires adding a new strategy entry.

---

## Firestore Collections

| Collection | Purpose |
|---|---|
| `admins` | Admin accounts — document ID is the admin's email |
| `professors` | Faculty members — managed by Admin Panel |
| `rooms` | Laboratory rooms — used for QR generation and session tracking |
| `sessions` | All time-in/time-out records — never deleted |

---

## Known Constraints

- Email domain is strictly validated to `@neu.edu.ph` for professor accounts
- Admin accounts must be added manually via Firebase Console — no registration UI
- Room names are stored and displayed in uppercase
- Session records are never deleted — archive and force time out preserve all history
- QR codes use URL hash format (`/time-in#M101`) for Samsung camera compatibility
- The system runs on Firebase Spark (free) plan — sufficient for lab-scale usage
- Occupancy status in Room Management is derived from active sessions in real time

---

## Developer

**Marlan R. Alfonso**  
3rd Year — Bachelor of Science in Computer Science  
New Era University — College of Computer Studies  
📧 marlan.alfonso@neu.edu.ph