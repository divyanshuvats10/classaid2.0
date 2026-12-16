# ClassAid — College Room Management System

**🔗 Live demo:** [classaid2-0.vercel.app](https://classaid2-0.vercel.app) (try any role from the login page; the free server takes ~30 s to wake up) · **Deployment versions:** [Kubernetes (Minikube)](https://github.com/divyanshuvats10/ClassAid_Kubernetes) · [Jenkins CI](https://github.com/divyanshuvats10/ClassAid_jenkins)

![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white) ![React](https://img.shields.io/badge/React_19-20232A?logo=react) ![Express](https://img.shields.io/badge/Express_5-000000?logo=express) ![MongoDB](https://img.shields.io/badge/MongoDB-47A248?logo=mongodb&logoColor=white) ![Tailwind](https://img.shields.io/badge/Tailwind_4-06B6D4?logo=tailwindcss&logoColor=white)

ClassAid is where students and teachers report what's broken in a classroom, and where the maintenance team picks it up and closes it out. Every block, floor and room on campus has a map of its furniture and equipment, so a report points at the exact fan, projector or chair. Each report becomes a ticket that moves from **waiting** to **in progress** to **fixed**, and everyone can see who is on it.

![ClassAid home page](docs/screenshots/home.png)

### Highlights

- **Room maps, not forms.** Each room has a grid layout of its boards, projectors, ACs, fans, tables and chairs. Tap an item to report it; items with open tickets show as needing repair.
- **Tickets with a full trail.** Short ticket numbers, a reported → in progress → fixed timeline, the worker's fix note, and "Me too" votes instead of duplicate reports.
- **Work goes to the right trade.** Workers are electricians, carpenters or AC technicians, and their dashboard shows the waiting tickets that match what they fix.
- **Performance page for admins.** Backlog per trade, and per worker: how many fixed, how quickly they start and finish, and a pace score that compares each job with the usual time for that kind of object.
- **Block types.** 60 blocks are created from reusable block templates, then edited independently with a drag-and-drop layout editor.
- **35 REST endpoints** in a TypeScript Express 5 API, with session auth, bcrypt-hashed passwords and role checks on every write.

## 📸 Screenshots

| Worker dashboard | Room map |
|---|---|
| ![Worker dashboard with tickets](docs/screenshots/dashboard.png) | ![Room map with an AC flagged for repair](docs/screenshots/room-map.png) |
| **Ticket history** | **Admin performance** |
| ![An AC ticket in progress](docs/screenshots/ticket.png) | ![Performance page with backlog by trade and worker table](docs/screenshots/performance.png) |

## 🏗️ Architecture

```mermaid
flowchart LR
    S[Student] --> F
    T[Teacher] --> F
    W[Worker<br/>electrician / carpenter / AC] --> F
    A[Admin] --> F
    F[React 19 + TypeScript<br/>Vite, Tailwind 4] -->|REST, session cookie| API[Express 5 API<br/>TypeScript]
    API -->|express-session + bcrypt| AUTH{Role check}
    AUTH --> DB[(MongoDB<br/>Buildings, Complaints, Users,<br/>Block types, Layout templates)]
```

```
Block ──▶ Floor ──▶ Room ──▶ Object ──▶ Tickets (waiting → in progress → fixed)
```

## Technology Stack

### Frontend
- **React 19** with Vite and TypeScript
- **React Router 7** for routing
- **Tailwind CSS 4** with a small design system (`src/index.css`, `src/components/ui.tsx`)
- Fonts: Bricolage Grotesque, Instrument Sans, JetBrains Mono
- Runs on `http://localhost:5173`

### Backend
- **Node.js** with **Express 5** and TypeScript
- **MongoDB** with **Mongoose 8**
- **express-session** for authentication, **bcryptjs** for password hashing
- Runs on `http://localhost:5000`

## Features

### Roles
| Role | Can do |
|---|---|
| **Student / Teacher** | Browse blocks, floors and rooms; report problems on an item; press "Me too" on existing tickets; follow their own reports. Can sign up themselves. |
| **Worker** | Everything above, plus see all tickets, start work on one, release it, and mark it fixed with a note. Workers with a trade see matching tickets under "In your trade". |
| **Admin** | Everything, plus create and delete blocks, floors, rooms and items, edit room layouts, manage block types, create worker and admin accounts, set worker trades, and see the Performance page. |

### Core functionality
1. **Room hierarchy:** Blocks → Floors → Rooms → Objects, with a grid layout per room.
2. **Tickets:** report, start, release, fix (with a note), and "Me too" votes. Only one worker can claim a ticket, and only once.
3. **Object status:** an item with an open ticket is marked as needing repair on the room map, and goes back to working when its tickets are fixed.
4. **History:** every item keeps its ticket history; workers see what they fixed today, this week, this month or between two dates; profiles show what a person reported or fixed.
5. **Deletes keep history:** deleting a block, floor, room or item archives its tickets instead of deleting them, so fixed work still counts.
6. **Block types:** save a block as a type and create new blocks from it.

## Setup Instructions

### Prerequisites
- Node.js (v18 or higher)
- MongoDB (running locally or connection string)
- npm or yarn

### Backend Setup

1. Navigate to the backend directory:
```bash
cd backend
```

2. Install dependencies:
```bash
npm install
```

3. Create a `.env` file in the backend directory:
```env
PORT=5000
MONGODB_URI=mongodb://localhost:27017/college-room
SESSION_SECRET=your-secret-key-change-this-in-production
CLIENT_ORIGIN=http://localhost:5173   # frontend URL(s) allowed to call the API, comma-separated
GUEST_LOGIN=on                        # set to "off" to hide the one-click guest roles
```

4. Seed the database with the first admin and the blocks (see [Seeding the Database](#seeding-the-database)):
```bash
npm run seed:admin
npm run seed:blocks
npm run seed:demo   # optional: demo people and complaints
```

5. Start the backend server:
```bash
npm run dev
```

The backend will run on `http://localhost:5000`

### Frontend Setup

1. Navigate to the frontend directory:
```bash
cd frontend
```

2. Install dependencies:
```bash
npm install
```

3. Start the development server:
```bash
npm run dev
```

The frontend will run on `http://localhost:5173`. It calls the API at `http://localhost:5000`; to use another address, set `VITE_API_URL` (for example in `frontend/.env.local`).

## Seeding the Database

Seed scripts live in `backend/scripts/` and run from the `backend` directory. They connect to `MONGODB_URI` from `backend/.env` (default `mongodb://localhost:27017/college-room`). To seed a different database, set `MONGODB_URI` before running the script.

| Command | What it does | Safe to re-run? |
|---|---|---|
| `npm run seed:admin` | Creates an admin account | Yes: does nothing if the account exists |
| `npm run seed:blocks` | Creates the block types and blocks 1–60 | Yes: only adds what is missing |
| `npm run seed:demo` | Creates demo students, teachers and workers, and about 100 days of complaints | Yes: adds complaints only if there are none yet; `-- --reset` regenerates them, `-- --remove` deletes all demo data |
| `npm run seed:layout` | Saves Room 101's layout as the `layout1` room template | Overwrites the `layout1` room template |

### First admin (`seed:admin`)

Public sign-up only creates **student** and **teacher** accounts. Worker and admin accounts are created by a logged-in admin (Admin Dashboard → **Add User**), so a new database needs its first admin from this script.

```bash
npm run seed:admin
```

By default this creates registration number `admin` with password `admin123`. These defaults are for local development only. Choose your own details with environment variables:

```bash
# bash / Git Bash
ADMIN_REG=A001 ADMIN_NAME="Head Admin" ADMIN_PASSWORD=choose-a-password npm run seed:admin
```

```powershell
# PowerShell
$env:ADMIN_REG="A001"; $env:ADMIN_NAME="Head Admin"; $env:ADMIN_PASSWORD="choose-a-password"; npm run seed:admin
```

If the registration number already exists, the script leaves that account unchanged, including its password.

### Blocks and block types (`seed:blocks`)

A **block type** is a template for a whole block: its floors, its rooms and every room's layout. Blocks with the same architecture are created from the same type. For example, blocks 36, 37 and 38 all come from `type-10`.

Creating a block from a type **copies** the type. The block is not linked to it, so you can change one block (add a floor, move a fan) without affecting its type or the other blocks of that type.

```bash
npm run seed:blocks
```

The script:
1. Creates the `layout1` room template from the default classroom layout, if it does not exist.
2. Creates each block type listed in `backend/scripts/blockTypes.ts` that does not exist yet.
3. Creates each of blocks 1–60 that does not exist yet, copied from its type. Rooms are numbered by floor: floor 1 has rooms `101`, `102`, …

Existing room templates, block types and blocks are never changed.

**Configuring blocks.** Edit `backend/scripts/blockTypes.ts`:

```ts
// Each type: number of floors, and rooms per floor (one number for every floor,
// or one number per floor, floor 1 first)
export const blockTypes = [
  { name: "type-5", description: "3 floors, smaller top floor", floors: 3, roomsPerFloor: [8, 8, 6] },
  { name: "type-10", description: "5 floors, 8 rooms each", floors: 5, roomsPerFloor: 8 },
  // ...
];

// Which type each block is created from. Every block 1-60 must appear exactly once.
export const blockAssignments = {
  "type-10": [36, 37, 38],
  // ...
};
```

> ⚠️ Except for blocks 36–38 sharing `type-10`, the floor and room counts in `blockTypes.ts` are **placeholders**. Replace them with the real campus layout before using the data.

The script checks the file before touching the database. It stops with an error if a block has no type, a block is listed under two types, or a `roomsPerFloor` list doesn't match the number of floors.

**Changing data that already exists.** Because the script never overwrites anything, editing `blockTypes.ts` does not change types or blocks that are already in the database. To re-create them, first delete the affected blocks (Blocks page → **Delete Block**) and the affected types, then run `npm run seed:blocks` again. The app has no button for deleting a type yet. Delete it in MongoDB (`db.blocktemplates.deleteOne({ templateName: "type-10" })` in `mongosh`), or as an admin call `DELETE /block-templates/:templateName`.

**Block types in the app (admin only).**
- **Blocks page → Add Block → Start From Type** creates a block from any type.
- **Floors page → Save as Type** saves the current block, with all its floors, rooms and layouts, as a new type. To use a real layout: set up one block, save it as a type, then create the matching blocks from it.

Saving a type never copies complaints or broken status: every object in a type is "working".

### Demo people and complaints (`seed:demo`)

Run it after `seed:blocks`: complaints are placed on real objects in real rooms.

```bash
npm run seed:demo
```

It creates 62 accounts, all with the password `pass123` (override with `DEMO_PASSWORD`):

| Who | Registration numbers | Notes |
|---|---|---|
| 40 students | `1RN21CS101`, `1RN22IS102`, … | Year and branch vary |
| 10 teachers | `FAC101` – `FAC110` | |
| 4 electricians | `W101` – `W104` | Fix fans and projectors |
| 4 carpenters | `W201` – `W204` | Fix boards, tables, chairs, benches and doors |
| 3 AC technicians | `W301` – `W303` | Fix ACs |
| 1 general worker | `W401` | No trade |

Then it generates 280 complaints spread over the last 100 days. Older complaints are mostly fixed, and recent ones are mostly still waiting or in progress. Each complaint has a reporter, "Me too" votes, who started it and when, and who fixed it with a note. Workers differ on purpose: some are quick to start and quick to finish, and a couple are slow and leave tickets hanging. That makes the admin **Performance** page worth reading. Objects with open complaints are marked broken on the room maps.

The run is reproducible: it builds the same data each time. Existing users are never changed. Demo complaints are recognised by their demo reporter, so `--reset` deletes and regenerates only those and leaves real complaints alone:

```bash
npm run seed:demo -- --reset
```

#### Try as a guest

The login page has **Try it as a guest** buttons for Student, Teacher, Worker and Admin, so visitors can explore without an account. They sign in as `1RN21CS101`, `FAC101` and `W101` from this seed, and as a `GUEST-ADMIN` account that is created on first use with a random password. Guests can do everything except delete things or create accounts, so the demo stays intact for the next visitor. Set `GUEST_LOGIN=off` to turn it off.

To remove the demo data completely, run the command below. It deletes the demo complaints and demo accounts, and clears the broken marks they left on room maps:

```bash
npm run seed:demo -- --remove
```

### Room layout template (`seed:layout`)

```bash
npm run seed:layout
```

Finds the first room numbered `101` that has a layout and saves its layout as the `layout1` room template, replacing any existing one. If there is no such room, it saves the default classroom layout. `seed:blocks` only uses `layout1` for block types it creates after that point.

## Deploying

The frontend goes on Vercel and the backend on Render, with MongoDB Atlas as the database. The browser only talks to the Vercel domain: `frontend/vercel.json` forwards `/api/*` to the Render backend, so the login cookie stays first-party.

**Backend (Render web service, root directory `backend`)**
- Build command: `npm install --include=dev && npm run build`
- Start command: `npm start`
- Health check path: `/health`
- Environment: `NODE_ENV=production`, `MONGODB_URI` (Atlas), `SESSION_SECRET` (a long random string; the server will not start without it)

**Frontend (Vercel project, root directory `frontend`)**
- Framework preset Vite; no environment variables needed.
- If your Render URL is not `https://classaid2-0.onrender.com`, change it in `frontend/vercel.json`.

**Data:** run `npm run seed:blocks` and `npm run seed:demo` once from `backend` with `MONGODB_URI` set to the Atlas connection string. Add `npm run seed:admin` if you want a real admin account too.

Sessions are stored in MongoDB (`sessions` collection), so logins survive restarts.

## Project Structure

```
ClassAid/
├── backend/
│   ├── models/            # User, Building, Complaint, BlockTemplate, LayoutTemplate
│   ├── scripts/           # seed:admin, seed:blocks, seed:demo, seed:layout
│   ├── utils/             # room status sync, trades, block-type copying, default layout
│   ├── server.ts          # Express API
│   └── package.json
├── frontend/
│   ├── src/
│   │   ├── components/    # Navbar, AuthLayout, RoomLayoutView, shared ui.tsx
│   │   ├── pages/         # Home, Login, Register, Dashboard, Buildings, Floors, Rooms,
│   │   │                  # RoomObjects, ComplaintHistory, LayoutEditorDnd, Profile,
│   │   │                  # AdminDashboard (users), Performance
│   │   ├── utils/         # asset sizes, type colours, room101 layout
│   │   ├── api/axios.ts
│   │   ├── types/index.ts
│   │   └── index.css      # design system
│   └── package.json
├── docs/screenshots/
└── README.md
```

## API Endpoints

All routes use the session cookie set by `/login`. "Admin" and "Staff" (admin or worker) mark restricted routes.

### Authentication
- `POST /register` - Sign up (students and teachers; admins can create any role)
- `POST /login` - Log in with registration number and password
- `POST /guest-login` - Log in as the guest account for a role (`{ "role": "student" | "teacher" | "worker" | "admin" }`)
- `POST /logout` - Log out
- `GET /dashboard` - Current user and the tickets they can see

### Blocks, floors and rooms
- `GET /buildings` - List blocks
- `POST /buildings` - Create a block, optionally from a block type (Admin)
- `DELETE /buildings/:buildingNumber` - Delete a block (Admin)
- `GET /buildings/:buildingNumber/floors` - List floors
- `POST /buildings/:buildingNumber/floors` - Add a floor (Admin)
- `DELETE /buildings/:buildingNumber/floors/:floorNumber` - Delete a floor (Admin)
- `GET /buildings/:b/floors/:f/rooms` - List rooms
- `POST /buildings/:b/floors/:f/rooms` - Add a room (Admin)
- `DELETE /buildings/:b/floors/:f/rooms/:r` - Delete a room (Admin)

### Layouts and block types
- `GET /buildings/:b/floors/:f/rooms/:r/layout` - Room layout
- `PATCH /buildings/:b/floors/:f/rooms/:r/layout` - Save room layout (Admin)
- `GET /layout-templates` - List room layout templates
- `POST /layout-templates` - Save a room layout template (Admin)
- `GET /block-templates` - List block types (Admin)
- `POST /buildings/:buildingNumber/save-as-type` - Save a block as a block type (Admin)
- `DELETE /block-templates/:templateName` - Delete a block type (Admin)

### Objects
- `GET /buildings/:b/floors/:f/rooms/:r/objects` - Items in a room, with status
- `POST /buildings/:b/floors/:f/rooms/:r/objects` - Add an item (Admin)
- `PATCH /buildings/:b/floors/:f/rooms/:r/objects/:type/:number` - Update an item (Admin)
- `DELETE /buildings/:b/floors/:f/rooms/:r/objects/:type/:number` - Delete an item (Admin)

### Tickets (complaints)
- `GET /buildings/:b/floors/:f/rooms/:r/objects/:objectNumber/complaints` - Ticket history for an item
- `POST /complaints` - Report a problem
- `POST /complaints/:id/like` - Toggle "Me too"
- `PATCH /complaints/:id/looking` - Start work on a waiting ticket (Staff)
- `PATCH /complaints/:id/revert-pending` - Release a ticket (Staff; workers only their own)
- `PATCH /complaints/:id/resolve` - Mark fixed, with an optional note (Staff; workers only their own)
- `GET /complaints/resolved` - All fixed tickets (Staff)

### Users and performance
- `GET /users` - List users (Admin)
- `GET /users/:registrationNumber` - A user's profile (Admin, or the user themselves)
- `PATCH /users/:registration_number/subrole` - Set a worker's trade (Admin)
- `GET /admin/performance?days=30` - Backlog by trade and per-worker performance; `days` is 7, 30, 90 or 0 for all time (Admin)

## Usage

1. **Seed and log in.** Run the seed scripts (see [Seeding the Database](#seeding-the-database)), then log in as `admin` / `admin123`, or as a demo user with password `pass123` (for example `W101` for a worker, `1RN21CS101` for a student).
2. **Report something.** Blocks → a block → a floor → a room, then tap the broken item on the room map and describe the problem.
3. **Fix it.** As a worker, open the dashboard, press **Start work** on a ticket, then **Mark fixed** with a note when done.
4. **Run the place.** As an admin, manage blocks, rooms and layouts, add worker accounts and set their trade under **Users**, and check **Performance** for the backlog and who's doing the fixing.

## Security

- Passwords hashed with bcryptjs
- Session-based authentication with httpOnly cookies
- Role checks on every restricted route; worker and admin accounts can only be created by an admin
- Ticket state changes are atomic, so two workers can't claim or close the same ticket
- CORS limited to the frontend origin

## License

ISC
