# ClassAid — College Room Management System

**🔗 Live demo:** _not deployed yet_ · **Deployment versions:** [Kubernetes (Minikube)](https://github.com/divyanshuvats10/ClassAid_Kubernetes) · [Jenkins CI](https://github.com/divyanshuvats10/ClassAid_jenkins)

![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white) ![React](https://img.shields.io/badge/React_19-20232A?logo=react) ![Express](https://img.shields.io/badge/Express_5-000000?logo=express) ![MongoDB](https://img.shields.io/badge/MongoDB-47A248?logo=mongodb&logoColor=white) ![Tailwind](https://img.shields.io/badge/Tailwind_4-06B6D4?logo=tailwindcss&logoColor=white)

![ClassAid home page](docs/screenshot.png)

### Highlights

- **31 REST endpoints** in a TypeScript Express 5 API, covering a Block → Floor → Room → Object hierarchy and complaints on each object.
- **Role-based access** for Admin, Worker and Student, using server-side sessions and bcrypt-hashed passwords.
- **Drag-and-drop room layout editor** that places each object where it sits in the real room, so a complaint points to the exact desk or fan.
- **Complaint history per object and per worker**, with filters.

## 🏗️ Architecture

```mermaid
flowchart LR
    S[Student] --> F
    W[Worker] --> F
    A[Admin] --> F
    F[React 19 + TypeScript<br/>Vite, Tailwind] -->|REST, session cookie| API[Express 5 API<br/>TypeScript]
    API -->|express-session + bcrypt| AUTH{Role check<br/>Admin / Worker / Student}
    AUTH --> DB[(MongoDB<br/>Buildings, Complaints,<br/>Users, Layout templates)]
```

```
Block ──▶ Floor ──▶ Room ──▶ Object ──▶ Complaints (status + history)
```


A full-stack web application for managing college buildings, rooms, and equipment complaints. The system tracks infrastructure issues and supports students, workers, and admins with role-based access control.

## Technology Stack

### Frontend
- **React 19** with Vite and TypeScript
- **React Router DOM 7.4.1** for routing
- **Tailwind CSS 4.1.4** for styling
- Runs on `http://localhost:5173`

### Backend
- **Node.js** with **Express 5.1.0** and TypeScript
- **MongoDB** with **Mongoose 8.13.1**
- **Express Session** for authentication
- **bcryptjs** for password hashing
- Runs on `http://localhost:5000`

## Features

### User Roles
- **Student**: Can view buildings/rooms and submit complaints
- **Worker**: Can view all complaints and resolve them
- **Admin**: Full access (CRUD for buildings, floors, rooms, objects, and resolve complaints)

### Core Functionality
1. **User Management & Authentication**: Session-based authentication with role-based access
2. **Hierarchical Data Structure**: Blocks → Floors → Rooms → Objects
3. **Complaint Management**: Submit, track, and resolve complaints
4. **Admin Features**: Create/delete blocks, floors, rooms, and objects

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

The frontend will run on `http://localhost:5173`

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

To remove the demo data completely, run the command below. It deletes the demo complaints and demo accounts, and clears the broken marks they left on room maps:

```bash
npm run seed:demo -- --remove
```

### Room layout template (`seed:layout`)

```bash
npm run seed:layout
```

Finds the first room numbered `101` that has a layout and saves its layout as the `layout1` room template, replacing any existing one. If there is no such room, it saves the default classroom layout. `seed:blocks` only uses `layout1` for block types it creates after that point.

## Project Structure

```
ClassAid/
├── backend/
│   ├── models/
│   │   ├── User.ts
│   │   ├── Building.ts
│   │   └── Complaint.ts
│   ├── server.ts
│   ├── package.json
│   └── tsconfig.json
├── frontend/
│   ├── src/
│   │   ├── components/
│   │   │   ├── Navbar.tsx
│   │   │   └── ProtectedRoute.tsx
│   │   ├── pages/
│   │   │   ├── Home.tsx
│   │   │   ├── Login.tsx
│   │   │   ├── Register.tsx
│   │   │   ├── Dashboard.tsx
│   │   │   ├── Buildings.tsx
│   │   │   ├── Floors.tsx
│   │   │   ├── Rooms.tsx
│   │   │   ├── RoomObjects.tsx
│   │   │   └── ComplaintHistory.tsx
│   │   ├── api/
│   │   │   └── axios.ts
│   │   ├── types/
│   │   │   └── index.ts
│   │   ├── App.tsx
│   │   ├── main.tsx
│   │   └── index.css
│   ├── package.json
│   └── vite.config.ts
└── README.md
```

## API Endpoints

### Authentication
- `POST /register` - User registration
- `POST /login` - User login (registration number and password only)
- `POST /logout` - User logout
- `GET /dashboard` - Get user info and complaints

### Blocks (Buildings)
- `GET /buildings` - List all blocks
- `POST /buildings` - Create block (admin only, block number 1-60, name optional)
- `DELETE /buildings/:buildingNumber` - Delete block (admin only)

### Floors
- `GET /buildings/:buildingNumber/floors` - Get floors
- `POST /buildings/:buildingNumber/floors` - Add floor (admin only)
- `DELETE /buildings/:buildingNumber/floors/:floorNumber` - Delete floor (admin only)

### Rooms
- `GET /buildings/:buildingNumber/floors/:floorNumber/rooms` - Get rooms
- `POST /buildings/:buildingNumber/floors/:floorNumber/rooms` - Add room (admin only)
- `DELETE /buildings/:buildingNumber/floors/:floorNumber/rooms/:roomNumber` - Delete room (admin only)

### Objects
- `GET /buildings/:buildingNumber/floors/:floorNumber/rooms/:roomNumber/objects` - Get objects
- `POST /buildings/:buildingNumber/floors/:floorNumber/rooms/:roomNumber/objects` - Add object (admin only)
- `DELETE /buildings/:buildingNumber/floors/:floorNumber/rooms/:roomNumber/objects/:objectNumber` - Delete object (admin only)

### Complaints
- `GET /buildings/:buildingNumber/floors/:floorNumber/rooms/:roomNumber/objects/:objectNumber/complaints` - Get complaints for object
- `POST /complaints` - Submit complaint
- `PATCH /complaints/:id/resolve` - Resolve complaint (admin/worker only)

### Admin
- `GET /users` - List users (admin only)
- `GET /admin/performance?days=30` - Worker performance and backlog by trade; `days` is 7, 30, 90 or 0 for all time (admin only)

## Usage

1. **Register/Login**: Create an account or login with registration number and password
2. **Navigate**: Start from Blocks → Select Block (1-60) → Select Floor → Select Room → View Objects
3. **Submit Complaints**: Students can submit complaints for specific objects
4. **Resolve Complaints**: Admins and Workers can resolve complaints
5. **Manage Infrastructure**: Admins can create/delete blocks, floors, rooms, and objects

## Security Features

- Password hashing with bcryptjs
- Session-based authentication with httpOnly cookies
- Role-based access control
- CORS configuration
- Protected routes on frontend and backend

## License

ISC

