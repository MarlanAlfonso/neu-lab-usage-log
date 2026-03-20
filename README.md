# NEU Laboratory Usage Log System

> A web-based laboratory usage tracking system for New Era University — College of Computer Studies. Replaces manual log sheets with a real-time QR-based time-in and time-out system.

**Developer:** Marlan R. Alfonso — 3rd Year BSCS  
**Version:** 1.1 — Final Release  
**Live App:** https://neu-lab-usage-log.web.app  

---

## 1. Technology Stack

| Layer | Technology |
|---|---|
| Frontend | React.js (functional components, hooks) |
| Database | Firebase Firestore (NoSQL, real-time) |
| Authentication | Firebase Authentication (Google Sign-In) |
| QR Codes | qrcode.react — QRCodeCanvas component |
| Charts | Recharts — Bar Chart and Pie Chart |
| Styling | Inline styles only — no CSS modules or Tailwind |
| Hosting | Firebase Hosting |

---

## 2. Users View

The system supports two distinct user roles, each with their own portal, access level, and set of features. This section covers how each user interacts with the system — their login flow, navigation, available features, and step-by-step instructions.

---

### 👤 2.1 Admin Panel
> Accessible at `/admin` — Protected by admin authentication strategy

The Admin Panel is the administrative control center of the system. Only users whose email exists in the `admins` Firestore collection are granted access.

#### Instructions

**Logging In:**
- Open the system URL and click **Sign in with Google**
- Use your registered NEU administrator Google account (`@neu.edu.ph`)
- The system verifies your email against the `admins` collection
- On success, you are routed to the Admin Dashboard at `/admin`

**Navigating the Dashboard:**
- Use the sidebar on the left to switch between the four main sections
- **Dashboard** — overview stats, charts, and recent sessions
- **Professor Management** — add, block, archive faculty members
- **Room Management** — add rooms, view occupancy, QR codes, force time out
- **Lab Usage Logs** — filter and export all session records

**Adding a Professor:**
- Go to Professor Management and click **+ Add Professor**
- Fill in: Full Name, NEU Email (`@neu.edu.ph`), and Department
- The system checks for duplicate emails before saving
- New professors are set to active by default (not blocked, not archived)

**Managing Professors:**
- **Block** — prevents the professor from logging in; status shows as Blocked
- **Unblock** — restores login access; status returns to Active
- **Archive** — hides professor from active list, denies login, preserves all session history
- **Unarchive** — restores professor to active list and re-enables login access
- Use the **Active / Archived** tab toggle to switch between both lists

**Managing Rooms:**
- Click **+ Add Room** to create a room with a name, description, and floor location
- **View QR** — opens a modal with the room's QR code and a Download PNG button
- **Force Time Out** — appears only on occupied rooms; ends the active session immediately
- **Deactivate / Activate** — hides or shows the room in the professor portal

**Using Lab Usage Logs:**
- Use quick filter buttons (**Today**, **This Week**, **This Month**) for fast date filtering
- Use the Professor and Room fields to narrow results further
- Click **Clear** to reset all active filters
- Click **Export CSV** to download the currently filtered session data

**Previewing as Professor:**
- Click **Preview as Professor** in the sidebar footer
- The system temporarily registers your account as a professor and navigates to `/professor`
- An orange banner at the top confirms you are in preview mode
- Sessions created in preview mode are real — they will appear in the logs
- Click **Exit Preview** in the orange banner to return to the Admin Panel

### Features

**Overview Dashboard**
- Real-time stat cards: Active Professors, Active Sessions Now, Sessions Today, Archived Professors
- Bar chart: daily session count for the last 7 days
- Pie chart: total session distribution per room
- Recent Sessions table showing the last 10 sessions

**Professor Management**
- Add professors with name, NEU email, and department
- Email domain strictly validated to `@neu.edu.ph`
- Duplicate email check before saving
- Block / Unblock access without deleting the account
- Archive / Unarchive — preserves full session history
- Active and Archived lists shown in separate tab toggles
- Search by name, email, or department

**Room Management**
- Add rooms with name, description, and floor/location
- Occupancy status derived live from active sessions (not a stored flag)
- Occupied rooms display a live elapsed time counter updated every second
- Force Time Out: immediately ends any active session in that room
- View QR: shows room QR code with downloadable PNG (includes room name label)
- Activate / Deactivate rooms to control visibility in the professor portal

**Lab Usage Logs**
- Full table of all sessions across all professors and rooms
- Quick filter buttons: All, Today, This Week, This Month
- Manual date range filters (From / To)
- Filter by professor name or email, and by room
- Export filtered results to CSV (Professor, Email, Room, Time In, Time Out, Duration, Status)

**Admin Preview Mode**
- Temporarily simulates the professor view from within the admin account
- No permanent role change — temporary doc is cleaned up on exit
- Fully functional — time in/out works during preview
- Orange banner always visible to indicate preview state

---

### 🎓 2.2 Professor Portal
> Accessible at `/professor` — Protected by professor authentication strategy

The Professor Portal is the faculty-facing side of the system. It allows professors to time in to a laboratory room by scanning a QR code and to time out when done.

#### Instructions

**Logging In:**
- Open the system URL and click **Sign in with Google**
- Use your NEU faculty Google account (`@neu.edu.ph`)
- The system checks the `professors` collection for your email
- If the account is archived or blocked, access is denied
- On successful login, you are routed to the Professor Dashboard at `/professor`

**Timing In:**
- From the Professor Dashboard, tap the large **Scan QR / Time In** button
- Alternatively, physically scan the QR code posted in the laboratory room
- The QR code navigates directly to the Time In page with the room pre-selected
- Confirm the room name and tap **Time In** to start the session
- Only one active session is allowed at a time

**Timing Out:**
- From the Professor Dashboard, your active session card is shown at the top
- The card displays the room name, time in, and a live elapsed duration
- Tap **End Session** to time out — duration is calculated and saved automatically
- The session status changes to **Completed** in the system

**Viewing Session History:**
- Scroll down on the Professor Dashboard to see your recent sessions
- Each card shows: room name, date, time in, time out, and duration
- Sessions are listed from most recent first

### Features

**Professor Dashboard**
- Welcome card with your name and university branding
- Active session alert — shows room name and live elapsed time if a session is in progress
- Scan QR / Time In button — disabled when a session is already active

**QR Code Time-In System**
- Each room has a unique QR code generated from its room name
- Scanning the QR code navigates directly to the time-in page with the room pre-filled
- Works on any device with a camera — no app installation required
- Only one active session allowed per professor at any time

**Active Session Card**
- Displayed prominently when a session is in progress
- Shows: room name, date, time in, and live elapsed duration (updates every second)
- End Session button routes to the active session page to confirm time out

**Session History**
- Lists the 5 most recent completed sessions
- Each entry shows: room, date, time in, time out, and total duration
- Active sessions show live duration instead of a fixed time out

---

*New Era University — College of Informatics and Computer Studies | NEU Lab Log System v1.1*
