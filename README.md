# SevaConnect — NGO Volunteer Management System

A complete digital mechanism for an NGO to **recruit, schedule and manage volunteers** —
covering registration, task allocation, scheduling, participation tracking and impact reporting.

Built with **HTML, CSS, vanilla JavaScript, Node.js and Express.js**. No build step, no framework.
Data is persisted to a JSON file (`data/db.json`) so the app is fully self-contained.

---

## Folder structure (everything in this one folder)

```
volunteer-app/
├── package.json              # Node project + scripts
├── server.js                 # Express server entry point
├── README.md                # This file
├── data/
│   └── db.json              # JSON-file database (auto-seeded on first run)
├── src/
│   ├── db.js                # JSON storage layer (CRUD helpers + seeding)
│   └── routes/
│       ├── volunteers.js     # /api/volunteers
│       ├── tasks.js          # /api/tasks
│       ├── assignments.js    # /api/assignments
│       ├── participation.js  # /api/participation
│       └── stats.js          # /api/stats (dashboard analytics)
└── public/                   # Static frontend (served by Express)
    ├── index.html            # App shell (header, nav, footer)
    ├── css/
    │   └── styles.css        # Complete design system (orange theme, responsive)
    └── js/
        ├── utils.js          # DOM helpers, toasts, modal, badges, date utils
        ├── api.js            # fetch wrapper (gateway-aware)
        ├── store.js          # tiny client state + router
        ├── app.js            # bootstrap: nav, theme, view rendering
        └── views/
            ├── overview.js
            ├── volunteers.js
            ├── tasks.js
            ├── schedule.js
            ├── allocation.js
            ├── participation.js
            └── reports.js
```

## How to run

```bash
cd volunteer-app
npm install          # or: bun install
```

Then open **http://localhost:3001** in your browser. The public homepage and
opportunity browser are available without signing in. Visitors can create a
volunteer account from **Sign in / Join**; volunteer passwords are stored as
password hashes, not plain text.

Visitors can filter opportunities by type and read community-wide impact reports.
Volunteers can join an available opportunity from its details; joining while
registering creates the account and assignment together. Signed-in volunteers
also have a private **My profile** page with their profile details, joined
opportunities, participation history, and hours. The profile endpoint uses the
volunteer session and never accepts a volunteer ID from the browser.
Available places are shown on public opportunities; full events cannot be
overbooked. An administrator can raise capacity and reopen the event when
additional volunteers are needed.

Configure admin credentials in the same PowerShell window before starting the
server. Admin accounts cannot be created from the public website:

```powershell
$env:ADMIN_USERNAME = "your-admin-username"
$env:ADMIN_PASSWORD = "use-a-long-unique-password"
npm start
```

In the public sign-in dialog, choose **Admin** and enter those credentials to
open the private management dashboard. Admins can manage volunteer profiles,
opportunities, schedules, assignments, participation, and reports. The full
volunteer APIs and personal contact details require an admin session; public
pages expose only opportunity information and aggregate statistics.

The database is automatically seeded with sample data on first run
(12 volunteers, 10 opportunities, assignments and participation logs).

## Features

| Module | What it does |
| --- | --- |
| **Overview** | Mission hero, live KPIs, upcoming opportunities, recent activity feed |
| **Volunteers** | Register / edit / delete volunteers with skills, interests, availability, emergency contact |
| **Opportunities** | Create / edit / delete tasks and events with category, schedule, required skills |
| **Schedule** | Month calendar of all activities with a day detail panel |
| **Allocation** | Match volunteers to opportunities, with skill-matching highlighted |
| **Participation** | Mark attendance, log hours, rate (1–5) and leave feedback per opportunity |
| **Reports** | Donut / bar / area charts + top-volunteers leaderboard |
| **Public opportunities** | Browse opportunities by category and search by title, cause, or location |
| **Public impact reports** | Explore aggregate community totals, opportunity types, and monthly volunteer hours |
| **Volunteer profile** | Signed-in volunteers can view their own profile and activity history |

## API

Public endpoints are `GET /api/public/stats`, `GET /api/public/reports`,
`GET /api/public/categories`, and `GET /api/public/opportunities` (optional `q`
and `category` filters). Account routes include `GET /api/auth/session`,
`POST /api/auth/login`, `POST /api/auth/register` (optional `taskId` to join an
opportunity during signup), `POST /api/auth/logout`, and
`POST /api/auth/me/assignments` (`taskId`; volunteer session required).
`GET /api/auth/me` requires a volunteer session and returns only that
volunteer's profile and activity. Admin endpoints require an admin session:

- `GET /api/volunteers?status=active&q=…` · `POST /api/volunteers` · `GET/PATCH/DELETE /api/volunteers/:id`
- `GET /api/tasks?category=…&status=…&q=…` · `POST /api/tasks` · `GET/PATCH/DELETE /api/tasks/:id`
- `GET /api/assignments?taskId=…` · `POST /api/assignments` · `PATCH/DELETE /api/assignments/:id`
- `GET /api/participation?taskId=…` · `POST /api/participation`
- `GET /api/stats`

## Tech

Node.js · Express.js · Vanilla HTML/CSS/JS · JSON file storage · CSS custom properties (light/dark) · Responsive (mobile drawer nav) · No external runtime dependencies except Express.
