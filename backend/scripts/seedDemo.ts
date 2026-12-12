// Fills the database with demo people and about three months of complaints, so
// every screen has something to show: open tickets, work in progress, fixed
// history, and enough resolved work to compare workers on the Performance page.
//
//   npm run seed:demo            create missing demo users; add complaints if there are none yet
//   npm run seed:demo -- --reset delete the demo complaints and generate them again
//   npm run seed:demo -- --remove delete the demo complaints and demo users
//
// Run `npm run seed:blocks` first: complaints are placed on real objects in real rooms.
// Every demo account uses the password "pass123" (override with DEMO_PASSWORD).
// Only demo data is touched: complaints are recognised by their demo reporter,
// and existing users are never changed.
import dotenv from "dotenv";
import mongoose from "mongoose";
import bcrypt from "bcryptjs";
import User from "../models/User";
import Building from "../models/Building";
import Complaint from "../models/Complaint";
import { ASSET_TYPES, reconcileRoomAssets } from "../utils/roomStatus";
import { TRADE_ASSETS, tradeFor } from "../utils/trades";

dotenv.config();

const MONGODB_URI = process.env.MONGODB_URI || "mongodb://localhost:27017/college-room";
const PASSWORD = process.env.DEMO_PASSWORD || "pass123";
const RESET = process.argv.includes("--reset");
const REMOVE = process.argv.includes("--remove");
const COMPLAINT_COUNT = 280;
const DAYS_OF_HISTORY = 100;

/* ---------- Deterministic randomness, so every run builds the same story ---------- */
let seed = 20261212;
const rand = () => {
  // mulberry32
  seed |= 0;
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const pick = <T>(xs: readonly T[]): T => xs[Math.floor(rand() * xs.length)];
const chance = (p: number) => rand() < p;
const weighted = <T>(items: readonly (readonly [T, number])[]): T => {
  const total = items.reduce((n, [, w]) => n + w, 0);
  let r = rand() * total;
  for (const [item, w] of items) {
    if ((r -= w) < 0) return item;
  }
  return items[items.length - 1][0];
};
// Skewed positive duration: most jobs near the typical time, a few take much longer
const duration = (typicalHours: number) => typicalHours * Math.exp((rand() + rand() + rand() - 1.5) * 0.8);
const HOUR = 3600 * 1000;
const DAY = 24 * HOUR;

/* ---------- People ---------- */
type Person = { registration_number: string; name: string; role: "student" | "teacher" | "worker"; subrole?: string };

const FIRST = [
  "Aarav", "Ananya", "Rohan", "Priya", "Karthik", "Sneha", "Aditya", "Divya", "Vikram", "Meera",
  "Arjun", "Kavya", "Rahul", "Pooja", "Nikhil", "Shreya", "Siddharth", "Ishita", "Varun", "Neha",
  "Akash", "Ritika", "Manish", "Tanvi", "Harsh", "Bhavana", "Pranav", "Deepika", "Yash", "Lakshmi",
  "Tejas", "Nandini", "Gaurav", "Swathi", "Abhishek", "Keerthi", "Suhas", "Madhuri", "Chirag", "Aishwarya"
];
const LAST = [
  "Sharma", "Reddy", "Iyer", "Nair", "Gowda", "Patel", "Rao", "Kulkarni", "Menon", "Hegde",
  "Shetty", "Joshi", "Bhat", "Verma", "Kumar", "Singh", "Desai", "Pillai", "Murthy", "Agarwal"
];
const BRANCHES = ["CS", "IS", "EC", "ME", "AI"];

const students: Person[] = FIRST.map((first, i) => {
  const year = 21 + (i % 4); // 1RN21 .. 1RN24
  const branch = BRANCHES[i % BRANCHES.length];
  return {
    registration_number: `1RN${year}${branch}${String(101 + i).padStart(3, "0")}`,
    name: `${first} ${LAST[(i * 7) % LAST.length]}`,
    role: "student"
  };
});

const teachers: Person[] = [
  "Dr. Suresh Mehta", "Prof. Anita Rao", "Dr. Ramesh Iyer", "Prof. Kavitha Nair", "Dr. Manjunath Gowda",
  "Prof. Shalini Kulkarni", "Dr. Prakash Hegde", "Prof. Rekha Menon", "Dr. Venkatesh Murthy", "Prof. Farah Khan"
].map((name, i) => ({ registration_number: `FAC${101 + i}`, name, role: "teacher" }));

// Each worker has a pace (multiplier on fix time), a pickup habit (multiplier on
// how long tickets wait before they start) and a share of their trade's work.
// The differences are what make the Performance page worth reading.
type Worker = Person & { pace: number; pickup: number; share: number };
const workers: Worker[] = [
  { registration_number: "W101", name: "Ravi Kumar", subrole: "electrician", pace: 0.7, pickup: 0.6, share: 5 },
  { registration_number: "W102", name: "Mahesh Gowda", subrole: "electrician", pace: 1.0, pickup: 1.0, share: 3 },
  { registration_number: "W103", name: "Imran Pasha", subrole: "electrician", pace: 1.6, pickup: 1.8, share: 2 },
  { registration_number: "W104", name: "Sunil Naik", subrole: "electrician", pace: 0.9, pickup: 1.2, share: 1 },
  { registration_number: "W201", name: "Basavaraj Patil", subrole: "carpenter", pace: 0.8, pickup: 0.8, share: 4 },
  { registration_number: "W202", name: "Joseph D'Souza", subrole: "carpenter", pace: 1.2, pickup: 0.7, share: 3 },
  { registration_number: "W203", name: "Ganesh Shetty", subrole: "carpenter", pace: 1.0, pickup: 1.5, share: 2 },
  { registration_number: "W204", name: "Lokesh R", subrole: "carpenter", pace: 1.9, pickup: 2.2, share: 1 },
  { registration_number: "W301", name: "Arun Prakash", subrole: "ac_technician", pace: 0.8, pickup: 0.9, share: 4 },
  { registration_number: "W302", name: "Santosh Kamath", subrole: "ac_technician", pace: 1.3, pickup: 1.1, share: 3 },
  { registration_number: "W303", name: "Vinod Rao", subrole: "ac_technician", pace: 1.0, pickup: 2.0, share: 1 },
  { registration_number: "W401", name: "Nagaraj M", subrole: undefined, pace: 1.1, pickup: 1.3, share: 1 }
].map((w) => ({ ...w, role: "worker" as const }));

const DEMO_PEOPLE: Person[] = [...students, ...teachers, ...workers];
const DEMO_REGS = DEMO_PEOPLE.map((p) => p.registration_number);

/* ---------- What people write ---------- */
const PROBLEMS: Record<string, string[]> = {
  fan: [
    "Fan wobbles a lot at high speed and makes a clicking noise.",
    "Fan doesn't start at all, the regulator does nothing.",
    "Fan is stuck on the lowest speed.",
    "Loud grinding sound from the fan motor.",
    "Fan blades are bent, it shakes the whole time.",
    "Fan switches off by itself after a few minutes."
  ],
  projector: [
    "Projector shows a green tint on everything.",
    "Projector won't detect HDMI from the laptop.",
    "Image is very dim even on full brightness, lamp might be dying.",
    "Projector turns off after about 10 minutes, probably overheating.",
    "Remote is missing and the buttons on the projector don't respond.",
    "Image is blurry and the focus ring is stuck."
  ],
  ac: [
    "AC is running but not cooling, room is very warm by noon.",
    "Water is dripping from the AC onto the desks below.",
    "AC makes a loud rattling noise when it starts.",
    "AC doesn't turn on with the remote or the switch.",
    "AC smells musty, filter probably needs cleaning.",
    "AC is stuck at 16 degrees and the remote doesn't change it."
  ],
  table: [
    "Table leg is broken, it tips over if you lean on it.",
    "Table top is cracked down the middle.",
    "Table wobbles badly, one leg is shorter.",
    "Sharp edge sticking out on the side of the table, tore a bag.",
    "Table drawer is jammed shut."
  ],
  chair: [
    "Chair backrest is loose and comes off.",
    "Chair leg is cracked, not safe to sit on.",
    "Chair seat is broken in the middle.",
    "Screws missing, the chair wobbles a lot.",
    "Chair has a nail sticking out of the seat."
  ],
  tablechair: [
    "Writing pad on the bench is loose.",
    "Bench seat is cracked.",
    "Bench joint is broken, it leans to one side."
  ],
  board: [
    "Whiteboard is stained and markers don't wipe off.",
    "Board is coming off the wall on one side.",
    "Big scratch across the board, hard to read what's written there.",
    "Green board surface is worn out, chalk doesn't show.",
    "Board frame is loose and rattles."
  ],
  door: ["Door doesn't close properly.", "Door handle came off.", "Door lock is jammed."]
};

const FIXES: Record<string, string[]> = {
  fan: [
    "Balanced the blades and tightened the mounting.",
    "Replaced the capacitor.",
    "Replaced the regulator.",
    "Lubricated the bearing, noise is gone.",
    "Replaced the bent blades."
  ],
  projector: [
    "Replaced the VGA/HDMI cable.",
    "Replaced the lamp.",
    "Cleaned the filter and fan, no more overheating.",
    "Reset colour settings and reseated the cable.",
    "Replaced the remote batteries and left a spare remote with the HOD office."
  ],
  ac: [
    "Topped up gas and cleaned the coils.",
    "Cleared the drain pipe, no more dripping.",
    "Cleaned the filters.",
    "Replaced the faulty capacitor.",
    "Replaced the remote and reset the unit."
  ],
  table: ["Fixed the leg with new bolts.", "Replaced the table top.", "Levelled the legs.", "Sanded down the sharp edge.", "Freed the drawer runners."],
  chair: ["Tightened all screws and added washers.", "Replaced the backrest.", "Replaced the chair.", "Removed the nail and sanded the seat."],
  tablechair: ["Reattached the writing pad.", "Replaced the bench seat.", "Reinforced the joint."],
  board: ["Cleaned with board restorer, looks new.", "Re-mounted the board on the wall.", "Resurfaced the board.", "Tightened the frame."],
  door: ["Adjusted the hinges.", "Replaced the handle.", "Replaced the lock."]
};

// Typical hours from "started" to "fixed" for each kind of object
const TYPICAL_FIX_HOURS: Record<string, number> = {
  fan: 5, projector: 18, ac: 28, table: 8, chair: 4, tablechair: 6, board: 12, door: 6
};
// How often each kind of object breaks, relative to the others
const BREAK_WEIGHT: Record<string, number> = {
  fan: 22, projector: 18, ac: 18, chair: 16, table: 12, board: 9, tablechair: 4, door: 2
};

/* ---------- Building the data ---------- */
type RoomRef = { b: string; f: string; r: string; assets: Record<string, { number: number }[]> };

async function loadRooms(): Promise<RoomRef[]> {
  const buildings = await Building.find().select("buildingNumber floors").lean();
  const rooms: RoomRef[] = [];
  for (const b of buildings) {
    for (const f of b.floors || []) {
      for (const r of f.rooms || []) {
        if (r.layout?.assets) rooms.push({ b: b.buildingNumber, f: f.floorNumber, r: r.roomNumber, assets: r.layout.assets as any });
      }
    }
  }
  return rooms;
}

async function ensureUsers() {
  const existing = new Set((await User.find({ registration_number: { $in: DEMO_REGS } }).select("registration_number")).map((u) => u.registration_number));
  const missing = DEMO_PEOPLE.filter((p) => !existing.has(p.registration_number));
  if (missing.length > 0) {
    // insertMany skips the model's save hook, so hash here (one hash is fine: same password)
    const hash = await bcrypt.hash(PASSWORD, 10);
    await User.insertMany(
      missing.map((p) => ({ registration_number: p.registration_number, name: p.name, role: p.role, subrole: p.subrole ?? null, password: hash }))
    );
  }
  console.log(`Users: ${missing.length} created, ${existing.size} already there.`);
}

const atWorkingHour = (t: number) => {
  // Move a timestamp to between 08:30 and 17:30 on the same day
  const d = new Date(t);
  d.setHours(8, 30, 0, 0);
  return d.getTime() + Math.floor(rand() * 9 * HOUR);
};

function buildComplaints(rooms: RoomRef[], admin: { registration_number: string; name: string } | null) {
  const now = Date.now();
  const openObjects = new Set<string>();
  const docs: any[] = [];
  const reporters = [...students.map((p) => [p, 3] as const), ...teachers.map((p) => [p, 4] as const)];
  const likers = [...students, ...teachers];
  const typeWeights = Object.entries(BREAK_WEIGHT);

  let attempts = 0;
  while (docs.length < COMPLAINT_COUNT && attempts++ < COMPLAINT_COUNT * 20) {
    const room = pick(rooms);
    const type = weighted(typeWeights);
    const list = room.assets[type] || [];
    if (list.length === 0) continue;
    const objectNumber = `${type}-${pick(list).number}`;
    const key = `${room.b}|${room.f}|${room.r}|${objectNumber}`;

    // Spread over the history window, a little busier in recent weeks
    const ageDays = DAYS_OF_HISTORY * Math.pow(rand(), 1.3);
    const dateLogged = Math.min(atWorkingHour(now - ageDays * DAY), now - 10 * 60 * 1000);

    // Older tickets are mostly closed; a few have been left hanging
    const age = (now - dateLogged) / DAY;
    let status: "pending" | "looking" | "resolved" =
      age > 14 ? weighted([["resolved", 92], ["looking", 5], ["pending", 3]] as const)
      : age > 3 ? weighted([["resolved", 60], ["looking", 22], ["pending", 18]] as const)
      : weighted([["resolved", 12], ["looking", 28], ["pending", 60]] as const);

    const reporter = weighted(reporters);
    const doc: any = {
      objectNumber,
      buildingNumber: room.b,
      floorNumber: room.f,
      roomNumber: room.r,
      text: pick(PROBLEMS[type]),
      dateLogged: new Date(dateLogged),
      loggedBy: { registrationNumber: reporter.registration_number, name: reporter.name, role: reporter.role },
      status: "pending",
      likes: [],
      archived: false
    };

    if (status !== "pending") {
      // Who picks it up: usually someone from the right trade
      const trade = tradeFor(objectNumber);
      const tradeWorkers = workers.filter((w) => w.subrole === trade);
      const general = workers.filter((w) => !w.subrole);
      const who: { registration_number: string; name: string; role: string; pace: number; pickup: number } =
        chance(0.84) && tradeWorkers.length
          ? weighted(tradeWorkers.map((w) => [w, w.share] as const))
          : chance(0.35)
            ? pick(workers) // someone outside the trade grabbed it
            : chance(0.6) || !admin
              ? pick(general.length ? general : workers)
              : { ...admin, role: "admin", pace: 1.2, pickup: 0.5 };

      // Tickets stuck "in progress" for weeks belong to the slow workers only
      if (status === "looking" && age > 14 && who.pace < 1.5) status = "resolved";

      const marked = dateLogged + duration(9) * who.pickup * HOUR;
      const fixed = marked + duration(TYPICAL_FIX_HOURS[type]) * who.pace * HOUR;
      if (marked >= now) status = "pending";
      else if (status === "resolved" && fixed >= now) status = "looking";

      if (status !== "pending") {
        doc.lookingInto = { registrationNumber: who.registration_number, name: who.name, role: who.role, dateMarked: new Date(marked) };
      }
      if (status === "resolved") {
        doc.dateResolved = new Date(fixed);
        doc.resolvedBy = { registrationNumber: who.registration_number, name: who.name };
        if (chance(0.85)) doc.resolvedRemark = pick(FIXES[type]);
      }
      doc.status = status;
    }

    // One open ticket per object: people press "Me too" on the existing one instead
    if (status !== "resolved" && openObjects.has(key)) continue;

    // "Me too": busy rooms and things that ruin a lecture get more of them
    const likeCount = Math.floor(rand() * (type === "projector" || type === "ac" ? 9 : 5));
    const until = doc.dateResolved ? doc.dateResolved.getTime() : now;
    const seen = new Set([reporter.registration_number]);
    for (let i = 0; i < likeCount; i++) {
      const p = pick(likers);
      if (seen.has(p.registration_number)) continue;
      seen.add(p.registration_number);
      doc.likes.push({
        user: { registrationNumber: p.registration_number, name: p.name, role: p.role },
        dateLiked: new Date(dateLogged + rand() * (until - dateLogged)),
        isActive: chance(0.92)
      });
    }

    if (doc.status !== "resolved") openObjects.add(key);
    docs.push(doc);
  }
  return docs;
}

// Bring object statuses in line with open complaints, one building document at a time
async function syncRooms(roomKeys: Set<string>) {
  const byBuilding = new Map<string, Set<string>>();
  for (const key of roomKeys) {
    const [b, f, r] = key.split("|");
    if (!byBuilding.has(b)) byBuilding.set(b, new Set());
    byBuilding.get(b)!.add(`${f}|${r}`);
  }
  for (const [b, rooms] of byBuilding) {
    const building = await Building.findOne({ buildingNumber: b });
    if (!building) continue;
    for (const fr of rooms) {
      const [f, r] = fr.split("|");
      const room = building.floors.find((x) => x.floorNumber === f)?.rooms.find((x) => x.roomNumber === r);
      if (room?.layout?.assets) await reconcileRoomAssets(b, f, r, room.layout.assets);
    }
    building.markModified("floors");
    await building.save();
  }
  return byBuilding.size;
}

async function main() {
  await mongoose.connect(MONGODB_URI);

  if (REMOVE) {
    const demo = await Complaint.find({ "loggedBy.registrationNumber": { $in: DEMO_REGS } }).select("buildingNumber floorNumber roomNumber").lean();
    await Complaint.deleteMany({ "loggedBy.registrationNumber": { $in: DEMO_REGS } });
    const rooms = new Set(demo.map((c) => `${c.buildingNumber}|${c.floorNumber}|${c.roomNumber}`));
    if (rooms.size > 0) await syncRooms(rooms);
    const users = await User.deleteMany({ registration_number: { $in: DEMO_REGS } });
    console.log(`Removed ${demo.length} demo complaints and ${users.deletedCount} demo users; updated ${rooms.size} rooms.`);
    await mongoose.disconnect();
    return;
  }

  const rooms = await loadRooms();
  if (rooms.length === 0) {
    throw new Error("No rooms found. Run `npm run seed:blocks` first.");
  }
  // Sanity check: every trade's object types exist in the layouts
  for (const t of Object.values(TRADE_ASSETS).flat()) {
    if (!(ASSET_TYPES as readonly string[]).includes(t)) throw new Error(`Unknown asset type in trades: ${t}`);
  }

  await ensureUsers();

  const demoFilter = { "loggedBy.registrationNumber": { $in: DEMO_REGS } };
  const existing = await Complaint.find(demoFilter).select("buildingNumber floorNumber roomNumber").lean();
  const touched = new Set<string>();

  if (existing.length > 0 && !RESET) {
    console.log(`Complaints: ${existing.length} demo complaints already there; nothing added. Use --reset to regenerate them.`);
  } else {
    if (existing.length > 0) {
      for (const c of existing) touched.add(`${c.buildingNumber}|${c.floorNumber}|${c.roomNumber}`);
      await Complaint.deleteMany(demoFilter);
      console.log(`Complaints: removed ${existing.length} old demo complaints.`);
    }
    const admin = await User.findOne({ role: "admin" }).select("registration_number name").lean();
    const docs = buildComplaints(rooms, admin);
    await Complaint.insertMany(docs);
    for (const d of docs) touched.add(`${d.buildingNumber}|${d.floorNumber}|${d.roomNumber}`);

    const count = (s: string) => docs.filter((d) => d.status === s).length;
    console.log(`Complaints: created ${docs.length} (${count("pending")} pending, ${count("looking")} in progress, ${count("resolved")} fixed).`);
  }

  if (touched.size > 0) {
    const n = await syncRooms(touched);
    console.log(`Rooms: updated object statuses in ${touched.size} rooms across ${n} blocks.`);
  }

  console.log(`\nDemo logins (password "${PASSWORD}"):`);
  console.log(`  student  ${students[0].registration_number}  (${students[0].name})`);
  console.log(`  teacher  ${teachers[0].registration_number}  (${teachers[0].name})`);
  for (const w of workers.filter((x) => ["W101", "W201", "W301"].includes(x.registration_number))) {
    console.log(`  worker   ${w.registration_number}  (${w.name}, ${w.subrole})`);
  }

  await mongoose.disconnect();
}

main().catch(async (err) => {
  console.error("Error seeding demo data:", err.message || err);
  await mongoose.disconnect();
  process.exit(1);
});
