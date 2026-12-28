# ✅ TaskFlow

Kanban task manager with user accounts: create, edit, move and track tasks across To Do, In Progress and Done.

**Live demo:** https://syedmuxamilshah2021-byte.github.io/taskflow/

## Tech stack

- **Backend:** Node.js, Express (REST API)
- **Database:** JSON file store (`data/db.json`, created automatically from `data/seed.json`)
- **Frontend:** HTML5, CSS3 (responsive, no framework), vanilla JavaScript (Fetch API)
- **Auth:** email + password, scrypt password hashing, bearer-token sessions

## Features

- Sign up / log in (scrypt password hashing, token sessions); every user only sees their own tasks
- Kanban board with To Do, In Progress and Done columns, drag and drop or arrow buttons to move tasks
- Create / edit / delete tasks in a modal: title, description, priority, due date, tag
- Search and filter by priority, overdue highlighting
- Profile page with task statistics (completion rate, overdue, by priority) and account settings
- Contact form, responsive layout, floating WhatsApp button

## Pages

- `/` - Home
- `/features` - Features
- `/pricing` - Pricing
- `/login` - Login
- `/register` - Sign Up
- `/dashboard` - My Board
- `/profile` - Profile
- `/contact` - Contact

## API endpoints

| Method | Route | Description |
|---|---|---|
| POST | `/api/auth/register` | Create an account |
| POST | `/api/auth/login` | Log in |
| POST | `/api/auth/logout` | Log out |
| GET / PATCH | `/api/auth/me` | Current user / update profile |
| GET | `/api/tasks?q=&priority=` | My tasks |
| POST | `/api/tasks` | Create a task |
| PATCH | `/api/tasks/:id` | Update / move a task |
| DELETE | `/api/tasks/:id` | Delete a task |
| GET | `/api/stats` | My task statistics |
| POST | `/api/contact` | Send a message |

## Run locally

```bash
npm install
npm start
```

Then open http://localhost:3000

## GitHub Pages demo

GitHub Pages only serves static files, so `docs/` holds a static build where the same API code runs in the browser and data is saved in `localStorage`. After changing the app, rebuild it with `npm run build:pages` and commit `docs/`.

Pages settings: Deploy from a branch, branch `main`, folder `/docs`.

## Deploy (free) on Render

1. Push this folder to a GitHub repo.
2. On render.com: New > Web Service > pick the repo.
3. Build command: `npm install` | Start command: `npm start`.
4. (Optional) add env var `ADMIN_KEY`.

Note: on free hosts the JSON data resets when the server restarts. That is fine for a portfolio demo.

## Contact

WhatsApp: [0331-0331124](https://wa.me/923310331124)
