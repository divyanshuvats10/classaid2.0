import express, { Request, Response } from "express";
import mongoose from "mongoose";
import session from "express-session";
import MongoStore from "connect-mongo";
import cors from "cors";
import bcrypt from "bcryptjs";
import crypto from "crypto";
import dotenv from "dotenv";
import User from "./models/User";
import Building from "./models/Building";
import Complaint from "./models/Complaint";
import LayoutTemplate from "./models/LayoutTemplate";
import BlockTemplate from "./models/BlockTemplate";
import { copyFloors, summarizeFloors } from "./utils/blockTemplates";
import { getDefaultLayout1 } from "./utils/layouts";
import { TRADES, assetTypeOf, tradeFor } from "./utils/trades";
import { ASSET_TYPES, AssetType, OPEN_STATUSES, notArchived, reconcileRoomAssets, syncRoomStatuses } from "./utils/roomStatus";

dotenv.config();

const app = express();
const port = process.env.PORT || 5000;
const isProduction = process.env.NODE_ENV === "production";

if (isProduction && !process.env.SESSION_SECRET) {
  throw new Error("Set SESSION_SECRET before starting in production.");
}
// Render (and the Vercel rewrite in front of it) terminate HTTPS at a proxy.
// Trusting it lets Express see the request as secure and set secure cookies.
app.set("trust proxy", 1);

// MongoDB connection
const MONGODB_URI = process.env.MONGODB_URI || "mongodb://localhost:27017/college-room";
mongoose
  .connect(MONGODB_URI)
  .then(() => console.log("Connected to MongoDB"))
  .catch((err) => console.error("MongoDB connection error:", err));

// Middleware
app.use(
  cors({
    // Comma-separated list, e.g. CLIENT_ORIGIN=https://classaid.vercel.app
    origin: (process.env.CLIENT_ORIGIN || "http://localhost:5173").split(",").map((o) => o.trim()),
    credentials: true
  })
);
app.use(express.json());
app.use(
  session({
    secret: process.env.SESSION_SECRET || "your-secret-key-change-this",
    resave: false,
    saveUninitialized: false,
    // Sessions live in MongoDB, so logins survive restarts (free hosts restart often)
    store: MongoStore.create({ mongoUrl: MONGODB_URI, ttl: 24 * 60 * 60 }),
    cookie: {
      httpOnly: true,
      secure: isProduction, // HTTPS only in production
      sameSite: "lax",
      maxAge: 24 * 60 * 60 * 1000 // 24 hours
    }
  })
);

// Extend session type
declare module "express-session" {
  interface SessionData {
    user?: {
      registration_number: string;
      name: string;
      role: string;
      guest?: boolean;
    };
  }
}

const PUBLIC_ROLES = ["student", "teacher"];
const emptyAssets = () => ({
  board: [], projector: [], ac: [], fan: [], table: [], chair: [], tablechair: [], door: []
});

// Keep complaints when their location is deleted, so resolved work stays in
// worker history; archived complaints are hidden from the active lists.
async function archiveComplaints(filter: Record<string, unknown>) {
  await Complaint.updateMany(
    { ...filter, ...notArchived },
    { $set: { archived: true, archivedAt: new Date() } }
  );
}


// For the host's health check
app.get("/health", (_req: Request, res: Response) => {
  res.json({ status: mongoose.connection.readyState === 1 ? "ok" : "starting" });
});

// Guest sign-in: one click logs a visitor in as a demo account for a role.
// Student, teacher and worker accounts come from `npm run seed:demo`; the guest
// admin is created on first use with a random password nobody knows.
// Set GUEST_LOGIN=off to turn it off.
const GUEST_ACCOUNTS: Record<string, string> = {
  student: "1RN21CS101",
  teacher: "FAC101",
  worker: "W101",
  admin: "GUEST-ADMIN",
};
const guestLoginEnabled = () => process.env.GUEST_LOGIN !== "off";

app.post("/guest-login", async (req: Request, res: Response) => {
  if (!guestLoginEnabled()) return res.status(404).json({ message: "Guest sign-in is turned off" });
  const role = req.body?.role;
  if (typeof role !== "string" || !GUEST_ACCOUNTS[role]) {
    return res.status(400).json({ message: "Pick student, teacher, worker or admin" });
  }
  try {
    const registration_number = GUEST_ACCOUNTS[role];
    let user = await User.findOne({ registration_number });
    if (!user && role === "admin") {
      user = await new User({
        registration_number,
        name: "Guest Admin",
        role: "admin",
        password: crypto.randomBytes(24).toString("hex"),
      }).save();
    }
    if (!user || user.role !== role) {
      return res.status(503).json({ message: "Guest accounts aren't set up yet. Run npm run seed:demo on the server." });
    }
    req.session.user = { registration_number: user.registration_number, name: user.name, role: user.role, guest: true };
    res.json({ message: "Login successful", user: req.session.user });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Server error" });
  }
});

// Guests can try everything except changes that are hard to undo for the next
// visitor: deleting anything, or creating accounts.
app.use((req: Request, res: Response, next) => {
  if (req.session.user?.guest && (req.method === "DELETE" || req.path === "/register")) {
    return res.status(403).json({ message: "That's turned off in the guest demo. Everything else works." });
  }
  next();
});

// Register Route
app.post("/register", async (req: Request, res: Response) => {
  try {
    const { registration_number, name, password, role } = req.body;
    if (!registration_number || !name || !password || !role) {
      return res.status(400).json({ message: "All fields are required" });
    }
    if (
      typeof registration_number !== "string" ||
      typeof name !== "string" ||
      typeof password !== "string" ||
      typeof role !== "string"
    ) {
      return res.status(400).json({ message: "Invalid input" });
    }
    if (!["student", "worker", "admin", "teacher"].includes(role)) {
      return res.status(400).json({ message: "Invalid role" });
    }
    // Anyone can sign up as a student or teacher. Worker and admin accounts
    // can only be created by an admin who is logged in.
    if (!PUBLIC_ROLES.includes(role) && req.session.user?.role !== "admin") {
      return res.status(403).json({ message: "Only an admin can create worker or admin accounts" });
    }
    const existingUser = await User.findOne({ registration_number });
    if (existingUser) {
      return res.status(400).json({ message: "User already exists" });
    }
    const user = new User({ registration_number, name, password, role });
    await user.save();
    res.status(201).json({ message: "User registered successfully" });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Server error" });
  }
});

// Login Route
app.post("/login", async (req: Request, res: Response) => {
  try {
    const { registration_number, password } = req.body;
    // Check if user exists
    const user = await User.findOne({ registration_number });
    if (!user) return res.status(400).json({ message: "Invalid credentials" });
    // Verify password
    const validPassword = await bcrypt.compare(password, user.password);
    if (!validPassword) return res.status(400).json({ message: "Invalid credentials" });
    // Create session
    req.session.user = { registration_number: user.registration_number, name: user.name, role: user.role };
    res.json({ message: "Login successful", user: req.session.user });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Server error" });
  }
});

// Logout Route
app.post("/logout", (req: Request, res: Response) => {
  req.session.destroy((err) => {
    if (err) {
      return res.status(500).json({ message: "Error logging out" });
    }
    res.json({ message: "Logout successful" });
  });
});

// Dashboard Route
app.get("/dashboard", async (req: Request, res: Response) => {
  if (!req.session.user) {
    return res.status(401).json({ message: "Not logged in" });
  }
  try {
    // Fetch the full user from database to get all fields including subrole
    const user = await User.findOne({ registration_number: req.session.user.registration_number }).select("registration_number name role subrole");
    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }
    
    // Archived complaints whose location was deleted are hidden, except resolved
    // ones, which stay visible as history.
    const visibleComplaints = { $or: [notArchived, { status: "resolved" }] };
    let complaints: any[] = [];
    if (user.role === "admin" || user.role === "worker") {
      complaints = await Complaint.find(visibleComplaints).sort({ dateLogged: -1 });
    } else if (user.role === "student" || user.role === "teacher") {
      complaints = await Complaint.find({ ...visibleComplaints, "loggedBy.registrationNumber": user.registration_number }).sort({ dateLogged: -1 });
    }
    res.json({ user: { ...user.toObject(), guest: !!req.session.user.guest }, complaints });
  } catch (err) {
    console.error("Error fetching complaints:", err);
    res.status(500).json({ message: "Failed to fetch complaints" });
  }
});

// 🏗️ Add a new building (Admins only)
app.post("/buildings", async (req: Request, res: Response) => {
  if (!req.session.user || req.session.user.role !== "admin") {
    return res.status(403).json({ message: "Unauthorized: Admins only" });
  }
  const { buildingNumber, buildingName, blockTemplateName } = req.body;
  if (!buildingNumber) {
    return res.status(400).json({ message: "Block number is required" });
  }
  if (blockTemplateName !== undefined && blockTemplateName !== "" && typeof blockTemplateName !== "string") {
    return res.status(400).json({ message: "Invalid block type" });
  }
  try {
    // Optionally start from a block type: its floors, rooms and layouts are copied,
    // so this block can then be changed without affecting the type or other blocks
    let floors: any[] = [];
    if (blockTemplateName) {
      const tpl = await BlockTemplate.findOne({ templateName: blockTemplateName }).lean();
      if (!tpl) {
        return res.status(400).json({ message: "Block type not found" });
      }
      floors = copyFloors(tpl.floors);
    }
    const newBuilding = new Building({
      buildingNumber: String(buildingNumber),
      buildingName: buildingName || undefined,
      blockType: blockTemplateName || undefined,
      floors
    });
    await newBuilding.save();
    res.status(201).json({ message: "Block added successfully", building: newBuilding });
  } catch (error: any) {
    console.error("Error adding building:", error);
    if (error.code === 11000) {
      return res.status(400).json({ message: "Block number already exists" });
    }
    res.status(500).json({ message: "Error adding block" });
  }
});

// Get all buildings
app.get("/buildings", async (req: Request, res: Response) => {
  try {
    // Only floor numbers: the frontend shows floor counts, and full room layouts
    // for every block would make this response several MB
    const buildings = await Building.find().select("buildingNumber buildingName blockType floors.floorNumber");
    res.json(buildings);
  } catch (error) {
    console.error("Error fetching buildings:", error);
    res.status(500).json({ message: "Error fetching buildings" });
  }
});

// Delete building (Admins only)
app.delete("/buildings/:buildingNumber", async (req: Request, res: Response) => {
  if (!req.session.user || req.session.user.role !== "admin") {
    return res.status(403).json({ message: "Unauthorized: Admins only" });
  }
  try {
    const building = await Building.findOne({ buildingNumber: req.params.buildingNumber });
    if (!building) {
      return res.status(404).json({ message: "Block not found" });
    }
    // Archive (not delete) this block's complaints so worker history is kept
    await archiveComplaints({ buildingNumber: req.params.buildingNumber });
    await Building.deleteOne({ buildingNumber: req.params.buildingNumber });
    res.json({ message: "Block deleted successfully" });
  } catch (error) {
    console.error("Error deleting building:", error);
    res.status(500).json({ message: "Error deleting block" });
  }
});

// Get floors in a building
app.get("/buildings/:buildingNumber/floors", async (req: Request, res: Response) => {
  try {
    const building = await Building.findOne({ buildingNumber: req.params.buildingNumber });
    if (!building) {
      return res.status(404).json({ message: "Block not found" });
    }
    res.json(building.floors);
  } catch (error) {
    console.error("Error fetching floors:", error);
    res.status(500).json({ message: "Error fetching floors" });
  }
});

// Add floor (Admins only)
app.post("/buildings/:buildingNumber/floors", async (req: Request, res: Response) => {
  if (!req.session.user || req.session.user.role !== "admin") {
    return res.status(403).json({ message: "Unauthorized: Admins only" });
  }
  const { floorNumber } = req.body;
  if (!floorNumber) {
    return res.status(400).json({ message: "Floor number is required" });
  }
  try {
    const building = await Building.findOne({ buildingNumber: req.params.buildingNumber });
    if (!building) {
      return res.status(404).json({ message: "Block not found" });
    }
    // Check if floor already exists
    if (building.floors.some((f) => f.floorNumber === floorNumber)) {
      return res.status(400).json({ message: "Floor number already exists" });
    }
    building.floors.push({ floorNumber, rooms: [] });
    await building.save();
    res.status(201).json({ message: "Floor added successfully", floor: building.floors[building.floors.length - 1] });
  } catch (error) {
    console.error("Error adding floor:", error);
    res.status(500).json({ message: "Error adding floor" });
  }
});

// Delete floor (Admins only)
app.delete("/buildings/:buildingNumber/floors/:floorNumber", async (req: Request, res: Response) => {
  if (!req.session.user || req.session.user.role !== "admin") {
    return res.status(403).json({ message: "Unauthorized: Admins only" });
  }
  try {
    const building = await Building.findOne({ buildingNumber: req.params.buildingNumber });
    if (!building) {
      return res.status(404).json({ message: "Block not found" });
    }
    const floor = building.floors.find((f) => f.floorNumber === req.params.floorNumber);
    if (!floor) {
      return res.status(404).json({ message: "Floor not found" });
    }
    // Archive (not delete) this floor's complaints so worker history is kept
    await archiveComplaints({ buildingNumber: req.params.buildingNumber, floorNumber: req.params.floorNumber });
    building.floors = building.floors.filter((f) => f.floorNumber !== req.params.floorNumber);
    await building.save();
    res.json({ message: "Floor deleted successfully" });
  } catch (error) {
    console.error("Error deleting floor:", error);
    res.status(500).json({ message: "Error deleting floor" });
  }
});

// Get rooms in a floor
app.get("/buildings/:buildingNumber/floors/:floorNumber/rooms", async (req: Request, res: Response) => {
  try {
    const building = await Building.findOne({ buildingNumber: req.params.buildingNumber });
    if (!building) {
      return res.status(404).json({ message: "Block not found" });
    }
    const floor = building.floors.find((f) => f.floorNumber === req.params.floorNumber);
    if (!floor) {
      return res.status(404).json({ message: "Floor not found" });
    }
    res.json(floor.rooms);
  } catch (error) {
    console.error("Error fetching rooms:", error);
    res.status(500).json({ message: "Error fetching rooms" });
  }
});

// Get layout templates (list available templates for the UI)
app.get("/layout-templates", async (req: Request, res: Response) => {
  try {
    const templates = await LayoutTemplate.find().select("templateName layout").lean();
    res.json(templates);
  } catch (error) {
    console.error("Error fetching layout templates:", error);
    res.status(500).json({ message: "Error fetching layout templates" });
  }
});

// Create a new layout template (Admins only)
app.post("/layout-templates", async (req: Request, res: Response) => {
  if (!req.session.user || req.session.user.role !== "admin") {
    return res.status(403).json({ message: "Unauthorized: Admins only" });
  }
  const { templateName, layout } = req.body;
  if (!templateName || !layout) {
    return res.status(400).json({ message: "templateName and layout are required" });
  }
  try {
    // Prevent overwriting existing template names
    const existing = await LayoutTemplate.findOne({ templateName });
    if (existing) {
      return res.status(400).json({ message: "Template with this name already exists" });
    }
    const newTemplate = new LayoutTemplate({ templateName, layout });
    await newTemplate.save();
    res.status(201).json({ message: "Template created successfully", template: newTemplate });
  } catch (error) {
    console.error("Error creating layout template:", error);
    res.status(500).json({ message: "Error creating layout template" });
  }
});

// List block types with their shape (floors and rooms per floor) (Admins only)
app.get("/block-templates", async (req: Request, res: Response) => {
  if (!req.session.user || req.session.user.role !== "admin") {
    return res.status(403).json({ message: "Unauthorized: Admins only" });
  }
  try {
    const templates = await BlockTemplate.find().sort({ templateName: 1 }).lean();
    res.json(
      templates.map((t: any) => ({
        templateName: t.templateName,
        description: t.description,
        floors: summarizeFloors(t.floors)
      }))
    );
  } catch (error) {
    console.error("Error fetching block types:", error);
    res.status(500).json({ message: "Error fetching block types" });
  }
});

// Save an existing block as a new block type (Admins only), so other blocks
// with the same architecture can be created from it
app.post("/buildings/:buildingNumber/save-as-type", async (req: Request, res: Response) => {
  if (!req.session.user || req.session.user.role !== "admin") {
    return res.status(403).json({ message: "Unauthorized: Admins only" });
  }
  const { templateName, description } = req.body;
  if (!templateName || typeof templateName !== "string" || !templateName.trim()) {
    return res.status(400).json({ message: "Type name is required" });
  }
  if (description !== undefined && typeof description !== "string") {
    return res.status(400).json({ message: "Invalid description" });
  }
  try {
    const building = await Building.findOne({ buildingNumber: req.params.buildingNumber }).lean();
    if (!building) {
      return res.status(404).json({ message: "Block not found" });
    }
    if (await BlockTemplate.exists({ templateName: templateName.trim() })) {
      return res.status(400).json({ message: "A block type with this name already exists" });
    }
    const template = await new BlockTemplate({
      templateName: templateName.trim(),
      description: description || `Saved from block ${building.buildingNumber}`,
      floors: copyFloors(building.floors)
    }).save();
    res.status(201).json({
      message: "Block type saved",
      template: { templateName: template.templateName, description: template.description, floors: summarizeFloors(template.floors) }
    });
  } catch (error) {
    console.error("Error saving block type:", error);
    res.status(500).json({ message: "Error saving block type" });
  }
});

// Delete a block type (Admins only). Blocks created from it are copies, so they are unaffected.
app.delete("/block-templates/:templateName", async (req: Request, res: Response) => {
  if (!req.session.user || req.session.user.role !== "admin") {
    return res.status(403).json({ message: "Unauthorized: Admins only" });
  }
  try {
    const result = await BlockTemplate.deleteOne({ templateName: req.params.templateName });
    if (result.deletedCount === 0) {
      return res.status(404).json({ message: "Block type not found" });
    }
    res.json({ message: "Block type deleted" });
  } catch (error) {
    console.error("Error deleting block type:", error);
    res.status(500).json({ message: "Error deleting block type" });
  }
});

// Add room (Admins only)
app.post("/buildings/:buildingNumber/floors/:floorNumber/rooms", async (req: Request, res: Response) => {
  if (!req.session.user || req.session.user.role !== "admin") {
    return res.status(403).json({ message: "Unauthorized: Admins only" });
  }
  const { roomNumber } = req.body;
  if (!roomNumber) {
    return res.status(400).json({ message: "Room number is required" });
  }
  try {
    const building = await Building.findOne({ buildingNumber: req.params.buildingNumber });
    if (!building) {
      return res.status(404).json({ message: "Block not found" });
    }
    const floor = building.floors.find((f) => f.floorNumber === req.params.floorNumber);
    if (!floor) {
      return res.status(404).json({ message: "Floor not found" });
    }
    // Check if room already exists
    if (floor.rooms.some((r) => r.roomNumber === roomNumber)) {
      return res.status(400).json({ message: "Room number already exists" });
    }

    const { layoutType, layoutTemplateName } = req.body;
    let layout: any = null;

    // If a specific template name is provided, use it
    if (layoutTemplateName) {
      const tpl = await LayoutTemplate.findOne({ templateName: layoutTemplateName }).lean();
      if (!tpl) {
        return res.status(400).json({ message: "Layout template not found" });
      }
      layout = tpl.layout;
    } else if (layoutType && layoutType !== "none") {
      // backward-compat: try find a template with the given layoutType name
      const tpl = await LayoutTemplate.findOne({ templateName: layoutType }).lean();
      if (tpl) {
        layout = tpl.layout;
      } else if (layoutType === "layout1") {
        // fallback to default function
        layout = getDefaultLayout1();
      }
    } else if (layoutType === "none") {
      layout = {
        layoutType: "custom",
        gridRows: 14,
        gridCols: 22,
        assets: {
          board: [],
          projector: [],
          ac: [],
          fan: [],
          table: [],
          chair: [],
          tablechair: [],
          door: []
        }
      };
    }

    floor.rooms.push({ roomNumber, layout });
    await building.save();
    res.status(201).json({ message: "Room added successfully", room: floor.rooms[floor.rooms.length - 1] });
  } catch (error) {
    console.error("Error adding room:", error);
    res.status(500).json({ message: "Error adding room" });
  }
});

// Delete room (Admins only)
app.delete("/buildings/:buildingNumber/floors/:floorNumber/rooms/:roomNumber", async (req: Request, res: Response) => {
  if (!req.session.user || req.session.user.role !== "admin") {
    return res.status(403).json({ message: "Unauthorized: Admins only" });
  }
  try {
    const building = await Building.findOne({ buildingNumber: req.params.buildingNumber });
    if (!building) {
      return res.status(404).json({ message: "Block not found" });
    }
    const floor = building.floors.find((f) => f.floorNumber === req.params.floorNumber);
    if (!floor) {
      return res.status(404).json({ message: "Floor not found" });
    }
    const room = floor.rooms.find((r) => r.roomNumber === req.params.roomNumber);
    if (!room) {
      return res.status(404).json({ message: "Room not found" });
    }
    // Archive (not delete) this room's complaints so worker history is kept
    await archiveComplaints({
      buildingNumber: req.params.buildingNumber,
      floorNumber: req.params.floorNumber,
      roomNumber: req.params.roomNumber
    });
    floor.rooms = floor.rooms.filter((r) => r.roomNumber !== req.params.roomNumber);
    await building.save();
    res.json({ message: "Room deleted successfully" });
  } catch (error) {
    console.error("Error deleting room:", error);
    res.status(500).json({ message: "Error deleting room" });
  }
});

// Get room layout
app.get("/buildings/:buildingNumber/floors/:floorNumber/rooms/:roomNumber/layout", async (req: Request, res: Response) => {
  try {
    const building = await Building.findOne({ buildingNumber: req.params.buildingNumber });
    if (!building) {
      return res.status(404).json({ message: "Block not found" });
    }
    const floor = building.floors.find((f) => f.floorNumber === req.params.floorNumber);
    if (!floor) {
      return res.status(404).json({ message: "Floor not found" });
    }
    const room = floor.rooms.find((r) => r.roomNumber === req.params.roomNumber);
    if (!room) {
      return res.status(404).json({ message: "Room not found" });
    }
    res.json(room.layout || getDefaultLayout1());
  } catch (error) {
    console.error("Error fetching layout:", error);
    res.status(500).json({ message: "Error fetching layout" });
  }
});

// Update room layout
app.patch("/buildings/:buildingNumber/floors/:floorNumber/rooms/:roomNumber/layout", async (req: Request, res: Response) => {
  if (!req.session.user || req.session.user.role !== "admin") {
    return res.status(403).json({ message: "Unauthorized: Admins only" });
  }
  try {
    const building = await Building.findOne({ buildingNumber: req.params.buildingNumber });
    if (!building) {
      return res.status(404).json({ message: "Block not found" });
    }
    const floor = building.floors.find((f) => f.floorNumber === req.params.floorNumber);
    if (!floor) {
      return res.status(404).json({ message: "Floor not found" });
    }
    const room = floor.rooms.find((r) => r.roomNumber === req.params.roomNumber);
    if (!room) {
      return res.status(404).json({ message: "Room not found" });
    }
    
    const { layout } = req.body;
    if (!layout) {
      return res.status(400).json({ message: "Layout data is required" });
    }
    
    // Keep only valid objects of known types, one per number
    const assets: Record<AssetType, any[]> = emptyAssets();
    for (const type of ASSET_TYPES) {
      const incoming = Array.isArray(layout.assets?.[type]) ? layout.assets[type] : [];
      const seen = new Set<number>();
      for (const a of incoming) {
        const number = Number(a?.number);
        const row = Number(a?.row);
        const col = Number(a?.col);
        if (![number, row, col].every(Number.isInteger) || seen.has(number)) continue;
        seen.add(number);
        const status = ["working", "faulty", "pending", "broken"].includes(a.status) ? a.status : "working";
        // complaintId from the client may be stale; reconcileRoomAssets recomputes it
        const asset: any = { number, row, col, status };
        if (a.complaintId && mongoose.isValidObjectId(a.complaintId)) asset.complaintId = a.complaintId;
        assets[type].push(asset);
      }
    }

    // Objects removed in the editor: archive their complaints, the same as the delete-object route
    const oldKeys = new Set<string>();
    for (const type of ASSET_TYPES) {
      for (const a of (room.layout?.assets as any)?.[type] || []) oldKeys.add(`${type}-${a.number}`);
    }
    for (const type of ASSET_TYPES) {
      for (const a of assets[type]) oldKeys.delete(`${type}-${a.number}`);
    }
    if (oldKeys.size > 0) {
      await archiveComplaints({
        buildingNumber: req.params.buildingNumber,
        floorNumber: req.params.floorNumber,
        roomNumber: req.params.roomNumber,
        objectNumber: { $in: [...oldKeys] }
      });
    }

    // Open complaints override what the editor sent, so saving a layout that was
    // loaded before a complaint came in (or after one was resolved) cannot undo it
    await reconcileRoomAssets(String(req.params.buildingNumber), String(req.params.floorNumber), String(req.params.roomNumber), assets);

    room.layout = {
      layoutType: ["layout1", "custom", "none"].includes(layout.layoutType) ? layout.layoutType : "custom",
      gridRows: Number.isInteger(layout.gridRows) && layout.gridRows > 0 ? layout.gridRows : 14,
      gridCols: Number.isInteger(layout.gridCols) && layout.gridCols > 0 ? layout.gridCols : 22,
      assets
    };

    await building.save();
    res.json({ message: "Layout updated successfully", layout: room.layout });
  } catch (error) {
    console.error("Error updating layout:", error);
    res.status(500).json({ message: "Error updating layout" });
  }
});

// Get objects in a room
app.get("/buildings/:buildingNumber/floors/:floorNumber/rooms/:roomNumber/objects", async (req: Request, res: Response) => {
  try {
    const building = await Building.findOne({ buildingNumber: req.params.buildingNumber });
    if (!building) {
      return res.status(404).json({ message: "Block not found" });
    }
    const floor = building.floors.find((f) => f.floorNumber === req.params.floorNumber);
    if (!floor) {
      return res.status(404).json({ message: "Floor not found" });
    }
    const room = floor.rooms.find((r) => r.roomNumber === req.params.roomNumber);
    if (!room) {
      return res.status(404).json({ message: "Room not found" });
    }
    // Flatten all assets from layout.assets
    const allObjects: any[] = [];
    if (room.layout && room.layout.assets) {
      Object.entries(room.layout.assets).forEach(([type, objects]: [string, any]) => {
        if (Array.isArray(objects)) {
          objects.forEach((obj: any) => {
            // Subdocuments must become plain objects first: spreading one copies
            // Mongoose internals instead of fields, which dropped `status`
            const plain = typeof obj.toObject === "function" ? obj.toObject() : obj;
            allObjects.push({ ...plain, type, objectNumber: `${type}-${obj.number}` });
          });
        }
      });
    }
    res.json(allObjects);
  } catch (error) {
    console.error("Error fetching objects:", error);
    res.status(500).json({ message: "Error fetching objects" });
  }
});

// Add object (Admins only)
app.post("/buildings/:buildingNumber/floors/:floorNumber/rooms/:roomNumber/objects", async (req: Request, res: Response) => {
  if (!req.session.user || req.session.user.role !== "admin") {
    return res.status(403).json({ message: "Unauthorized: Admins only" });
  }
  const { number, type, row, col, status } = req.body;
  if (number === undefined || !type || row === undefined || col === undefined) {
    return res.status(400).json({ message: "number, type, row, and col are required" });
  }
  if (!["board", "projector", "ac", "fan", "table", "chair", "tablechair", "door"].includes(type)) {
    return res.status(400).json({ message: "Invalid object type" });
  }
  try {
    const building = await Building.findOne({ buildingNumber: req.params.buildingNumber });
    if (!building) {
      return res.status(404).json({ message: "Block not found" });
    }
    const floor = building.floors.find((f) => f.floorNumber === req.params.floorNumber);
    if (!floor) {
      return res.status(404).json({ message: "Floor not found" });
    }
    const room = floor.rooms.find((r) => r.roomNumber === req.params.roomNumber);
    if (!room) {
      return res.status(404).json({ message: "Room not found" });
    }
    // Ensure layout.assets structure exists
    if (!room.layout) {
      room.layout = {
        layoutType: "custom",
        gridRows: 14,
        gridCols: 22,
        assets: {
          board: [],
          projector: [],
          ac: [],
          fan: [],
          table: [],
          chair: [],
          tablechair: [],
          door: []
        }
      };
    }
    if (!room.layout.assets) {
      room.layout.assets = {
        board: [],
        projector: [],
        ac: [],
        fan: [],
        table: [],
        chair: [],
        tablechair: [],
        door: []
      };
    }
    // Check if object number already exists in this type
    if ((room.layout.assets[type as keyof typeof room.layout.assets] || []).some((o: any) => o.number === number)) {
      return res.status(400).json({ message: `${type} with number ${number} already exists` });
    }
    // Add object to the appropriate type array
    const newObject = { number, row, col, status: status || "working" };
    room.layout.assets[type as keyof typeof room.layout.assets].push(newObject);
    await building.save();
    res.status(201).json({ message: "Object added successfully", object: newObject });
  } catch (error) {
    console.error("Error adding object:", error);
    res.status(500).json({ message: "Error adding object" });
  }
});

// Delete object (Admins only)
app.delete("/buildings/:buildingNumber/floors/:floorNumber/rooms/:roomNumber/objects/:type/:number", async (req: Request, res: Response) => {
  if (!req.session.user || req.session.user.role !== "admin") {
    return res.status(403).json({ message: "Unauthorized: Admins only" });
  }
  const { type, number } = req.params;
  const typeNum = parseInt(String(number));
  try {
    const building = await Building.findOne({ buildingNumber: req.params.buildingNumber });
    if (!building) {
      return res.status(404).json({ message: "Block not found" });
    }
    const floor = building.floors.find((f) => f.floorNumber === req.params.floorNumber);
    if (!floor) {
      return res.status(404).json({ message: "Floor not found" });
    }
    const room = floor.rooms.find((r) => r.roomNumber === req.params.roomNumber);
    if (!room) {
      return res.status(404).json({ message: "Room not found" });
    }
    // Archive (not delete) this object's complaints so worker history is kept
    await archiveComplaints({
      buildingNumber: req.params.buildingNumber,
      floorNumber: req.params.floorNumber,
      roomNumber: req.params.roomNumber,
      objectNumber: `${type}-${number}`
    });
    // Remove from layout.assets[type]
    if (room.layout?.assets && room.layout.assets[type as keyof typeof room.layout.assets]) {
      room.layout.assets[type as keyof typeof room.layout.assets] = room.layout.assets[type as keyof typeof room.layout.assets].filter(
        (o: any) => o.number !== typeNum
      );
    }
    await building.save();
    res.json({ message: "Object deleted successfully" });
  } catch (error) {
    console.error("Error deleting object:", error);
    res.status(500).json({ message: "Error deleting object" });
  }
});

// Update object (PATCH) - edit status
app.patch("/buildings/:buildingNumber/floors/:floorNumber/rooms/:roomNumber/objects/:type/:number", async (req: Request, res: Response) => {
  if (!req.session.user || req.session.user.role !== "admin") {
    return res.status(403).json({ message: "Unauthorized: Admins only" });
  }
  try {
    const { status, row, col } = req.body;
    const { type, number } = req.params;
    const typeNum = parseInt(String(number));
    
    const building = await Building.findOne({ buildingNumber: req.params.buildingNumber });
    if (!building) {
      return res.status(404).json({ message: "Block not found" });
    }
    const floor = building.floors.find((f) => f.floorNumber === req.params.floorNumber);
    if (!floor) {
      return res.status(404).json({ message: "Floor not found" });
    }
    const room = floor.rooms.find((r) => r.roomNumber === req.params.roomNumber);
    if (!room) {
      return res.status(404).json({ message: "Room not found" });
    }
    
    // Find object in layout.assets[type]
    if (!room.layout?.assets || !room.layout.assets[type as keyof typeof room.layout.assets]) {
      return res.status(404).json({ message: "Object not found" });
    }
    
    const typeAssets = room.layout.assets[type as keyof typeof room.layout.assets] as any[];
    const objectIndex = typeAssets.findIndex((o: any) => o.number === typeNum);
    
    if (objectIndex === -1) {
      return res.status(404).json({ message: "Object not found" });
    }
    
    // Update object properties
    if (status !== undefined) typeAssets[objectIndex].status = status;
    if (row !== undefined) typeAssets[objectIndex].row = row;
    if (col !== undefined) typeAssets[objectIndex].col = col;

    // An object with an open complaint stays broken until the complaint is resolved
    await reconcileRoomAssets(String(req.params.buildingNumber), String(req.params.floorNumber), String(req.params.roomNumber), room.layout.assets);

    await building.save();
    res.json({ message: "Object updated successfully", object: typeAssets[objectIndex] });
  } catch (error) {
    console.error("Error updating object:", error);
    res.status(500).json({ message: "Error updating object" });
  }
});

// Get complaints for an object
app.get("/buildings/:buildingNumber/floors/:floorNumber/rooms/:roomNumber/objects/:objectNumber/complaints", async (req: Request, res: Response) => {
  try {
    const complaints = await Complaint.find({
      buildingNumber: req.params.buildingNumber,
      floorNumber: req.params.floorNumber,
      roomNumber: req.params.roomNumber,
      objectNumber: req.params.objectNumber,
      ...notArchived
    }).sort({ dateLogged: -1 });
    res.json(complaints);
  } catch (error) {
    console.error("Error fetching complaints:", error);
    res.status(500).json({ message: "Error fetching complaints" });
  }
});

// Submit complaint
app.post("/complaints", async (req: Request, res: Response) => {
  if (!req.session.user) {
    return res.status(401).json({ message: "Not logged in" });
  }
  const { objectNumber, buildingNumber, floorNumber, roomNumber, text } = req.body;
  if (!objectNumber || !buildingNumber || !floorNumber || !roomNumber || !text) {
    return res.status(400).json({ message: "All fields are required" });
  }
  if ([objectNumber, buildingNumber, floorNumber, roomNumber, text].some((v) => typeof v !== "string")) {
    return res.status(400).json({ message: "Invalid input" });
  }
  try {
    const complaint = new Complaint({
      objectNumber,
      buildingNumber,
      floorNumber,
      roomNumber,
      text,
      loggedBy: {
        registrationNumber: req.session.user.registration_number,
        name: req.session.user.name,
        role: req.session.user.role
      }
    });
    await complaint.save();

    // Mark the object as broken and link it to its oldest open complaint
    try {
      await syncRoomStatuses(buildingNumber, floorNumber, roomNumber);
    } catch (err) {
      console.error("Error linking complaint to object:", err);
    }

    res.status(201).json({ message: "Complaint submitted successfully", complaint });
  } catch (error) {
    console.error("Error submitting complaint:", error);
    res.status(500).json({ message: "Error submitting complaint" });
  }
});

// Explain why a status change was refused: 404 if the complaint is missing,
// otherwise 409 with its current state.
async function rejectTransition(res: Response, id: string, action: string) {
  const current = await Complaint.findById(id).select("status archived lookingInto");
  if (!current) {
    return res.status(404).json({ message: "Complaint not found" });
  }
  if (current.archived) {
    return res.status(409).json({ message: "This complaint was archived because its location was deleted" });
  }
  if (current.status === "resolved") {
    return res.status(409).json({ message: `Cannot ${action}: complaint is already resolved` });
  }
  if (current.status === "looking" && current.lookingInto?.name) {
    return res.status(409).json({ message: `Cannot ${action}: ${current.lookingInto.name} is looking into this complaint` });
  }
  return res.status(409).json({ message: `Cannot ${action}: complaint is ${current.status}` });
}

// Mark complaint as "looking into it" (Admin/Worker). Only a pending complaint can be claimed.
app.patch("/complaints/:id/looking", async (req: Request, res: Response) => {
  if (!req.session.user) {
    return res.status(401).json({ message: "Not logged in" });
  }
  if (req.session.user.role !== "admin" && req.session.user.role !== "worker") {
    return res.status(403).json({ message: "Unauthorized: Admins and Workers only" });
  }
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(404).json({ message: "Complaint not found" });
  }
  try {
    // Atomic: two workers clicking at once cannot both claim it
    const complaint = await Complaint.findOneAndUpdate(
      { _id: req.params.id, status: "pending", ...notArchived },
      {
        $set: {
          status: "looking",
          lookingInto: {
            registrationNumber: req.session.user.registration_number,
            name: req.session.user.name,
            role: req.session.user.role,
            dateMarked: new Date()
          }
        }
      },
      { new: true }
    );
    if (!complaint) {
      return rejectTransition(res, String(req.params.id), "mark as looking into it");
    }
    res.json({ message: "Complaint marked as looking into it", complaint });
  } catch (error) {
    console.error("Error marking complaint as looking into it:", error);
    res.status(500).json({ message: "Error marking complaint as looking into it" });
  }
});

// Revert complaint from "looking into it" back to "pending".
// Workers can only drop complaints they claimed; admins can drop anyone's.
app.patch("/complaints/:id/revert-pending", async (req: Request, res: Response) => {
  if (!req.session.user) {
    return res.status(401).json({ message: "Not logged in" });
  }
  const isAdmin = req.session.user.role === "admin";
  if (!isAdmin && req.session.user.role !== "worker") {
    return res.status(403).json({ message: "Unauthorized: Admins and Workers only" });
  }
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(404).json({ message: "Complaint not found" });
  }
  try {
    const filter: Record<string, unknown> = { _id: req.params.id, status: "looking", ...notArchived };
    if (!isAdmin) {
      filter["lookingInto.registrationNumber"] = req.session.user.registration_number;
    }
    const complaint = await Complaint.findOneAndUpdate(
      filter,
      { $set: { status: "pending" }, $unset: { lookingInto: "" } },
      { new: true }
    );
    if (!complaint) {
      const current = await Complaint.findById(req.params.id).select("status archived lookingInto");
      if (current && !current.archived && current.status === "looking") {
        return res.status(403).json({ message: "You can only revert complaints you are looking into" });
      }
      return rejectTransition(res, String(req.params.id), "revert to pending");
    }
    res.json({ message: "Complaint reverted to pending", complaint });
  } catch (error) {
    console.error("Error reverting complaint to pending:", error);
    res.status(500).json({ message: "Error reverting complaint to pending" });
  }
});

// Resolve complaint. Admins can resolve any open complaint;
// workers only the ones they are currently looking into.
app.patch("/complaints/:id/resolve", async (req: Request, res: Response) => {
  if (!req.session.user) {
    return res.status(401).json({ message: "Not logged in" });
  }
  const isAdmin = req.session.user.role === "admin";
  const isWorker = req.session.user.role === "worker";
  if (!isAdmin && !isWorker) {
    return res.status(403).json({ message: "Unauthorized: Admins and assigned Workers only" });
  }
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(404).json({ message: "Complaint not found" });
  }

  try {
    const { remark } = req.body;
    if (remark !== undefined && remark !== null && typeof remark !== "string") {
      return res.status(400).json({ message: "Invalid remark" });
    }

    const filter: Record<string, unknown> = { _id: req.params.id, ...notArchived };
    if (isAdmin) {
      filter.status = { $in: OPEN_STATUSES };
    } else {
      filter.status = "looking";
      filter["lookingInto.registrationNumber"] = req.session.user.registration_number;
    }

    const update: Record<string, unknown> = {
      status: "resolved",
      dateResolved: new Date(),
      resolvedBy: {
        registrationNumber: req.session.user.registration_number,
        name: req.session.user.name
      }
    };
    if (remark) update.resolvedRemark = remark;

    // Atomic: a complaint can only be resolved once, so credit cannot be overwritten
    const complaint = await Complaint.findOneAndUpdate(filter, { $set: update }, { new: true });
    if (!complaint) {
      const current = await Complaint.findById(req.params.id).select("status archived lookingInto");
      if (isWorker && current && !current.archived && current.status === "pending") {
        return res.status(403).json({ message: "Unauthorized: You can only resolve complaints you're currently looking into" });
      }
      return rejectTransition(res, String(req.params.id), "resolve");
    }

    // Set the object back to working, unless it still has other open complaints
    try {
      await syncRoomStatuses(complaint.buildingNumber, complaint.floorNumber, complaint.roomNumber);
    } catch (err) {
      console.error("Error updating object status while resolving complaint:", err);
    }

    res.json({ message: "Complaint resolved successfully", complaint });
  } catch (error) {
    console.error("Error resolving complaint:", error);
    res.status(500).json({ message: "Error resolving complaint" });
  }
});

// Get all resolved complaints (Admin/Worker only)
app.get("/complaints/resolved", async (req: Request, res: Response) => {
  if (!req.session.user) {
    return res.status(401).json({ message: "Not logged in" });
  }
  if (req.session.user.role !== "admin" && req.session.user.role !== "worker") {
    return res.status(403).json({ message: "Unauthorized: Admins and Workers only" });
  }
  try {
    const resolvedComplaints = await Complaint.find({ status: "resolved" }).sort({ dateResolved: -1 });
    res.json(resolvedComplaints);
  } catch (error) {
    console.error("Error fetching resolved complaints:", error);
    res.status(500).json({ message: "Error fetching resolved complaints" });
  }
});

// Like/Unlike complaint
app.post("/complaints/:id/like", async (req: Request, res: Response) => {
  if (!req.session.user) {
    return res.status(401).json({ message: "Not logged in" });
  }
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(404).json({ message: "Complaint not found" });
    }
    const complaint = await Complaint.findById(req.params.id);
    if (!complaint) {
      return res.status(404).json({ message: "Complaint not found" });
    }
    if (complaint.archived) {
      return res.status(409).json({ message: "This complaint was archived because its location was deleted" });
    }

    // Check if user already liked this complaint
    const existingLikeIndex = complaint.likes.findIndex(
      like => like.user.registrationNumber === req.session.user!.registration_number
    );

    if (existingLikeIndex >= 0) {
      // User already liked, toggle the active status
      complaint.likes[existingLikeIndex].isActive = !complaint.likes[existingLikeIndex].isActive;
      complaint.likes[existingLikeIndex].dateLiked = new Date();
    } else {
      // First time liking, add new like entry
      complaint.likes.push({
        user: {
          registrationNumber: req.session.user.registration_number,
          name: req.session.user.name,
          role: req.session.user.role
        },
        dateLiked: new Date(),
        isActive: true
      });
    }

    await complaint.save();
    res.json({ message: "Like status updated successfully", complaint });
  } catch (error) {
    console.error("Error updating like status:", error);
    res.status(500).json({ message: "Error updating like status" });
  }
});

// Worker performance for the admin Performance page.
// ?days=30 (default), 7, 90, or 0 for all time. Times are in hours.
app.get("/admin/performance", async (req: Request, res: Response) => {
  if (!req.session.user || req.session.user.role !== "admin") {
    return res.status(403).json({ message: "Unauthorized: Admins only" });
  }
  const days = req.query.days === undefined ? 30 : Number(req.query.days);
  if (!Number.isFinite(days) || days < 0 || days > 3650) {
    return res.status(400).json({ message: "Invalid days" });
  }
  try {
    const now = Date.now();
    const since = days > 0 ? new Date(now - days * 24 * 3600 * 1000) : new Date(0);
    const hours = (a: Date | number, b: Date | number) => (new Date(b).getTime() - new Date(a).getTime()) / 3600000;
    const median = (xs: number[]) => {
      if (xs.length === 0) return null;
      const s = [...xs].sort((a, b) => a - b);
      const m = Math.floor(s.length / 2);
      return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
    };

    const [staff, allResolved, open, reported] = await Promise.all([
      User.find({ role: { $in: ["worker", "admin"] } }).select("registration_number name role subrole").lean(),
      // Resolved work counts even if its room was deleted later
      Complaint.find({ status: "resolved", dateResolved: { $exists: true } })
        .select("objectNumber dateLogged dateResolved lookingInto resolvedBy")
        .lean(),
      Complaint.find({ status: { $in: OPEN_STATUSES }, ...notArchived }).select("objectNumber status dateLogged lookingInto").lean(),
      Complaint.countDocuments({ dateLogged: { $gte: since } })
    ]);

    // Typical fix time per object type, over all history, so a projector job
    // and a chair job can be compared fairly ("pace")
    const fixHoursByType = new Map<string, number[]>();
    for (const c of allResolved) {
      if (!c.lookingInto?.dateMarked) continue;
      const t = assetTypeOf(c.objectNumber);
      if (!fixHoursByType.has(t)) fixHoursByType.set(t, []);
      fixHoursByType.get(t)!.push(hours(c.lookingInto.dateMarked, c.dateResolved!));
    }
    const typicalFix = new Map([...fixHoursByType].map(([t, xs]) => [t, median(xs)!]));

    const resolved = allResolved.filter((c) => c.dateResolved! >= since);

    const workers = staff
      .map((u) => {
        const mine = resolved.filter((c) => c.resolvedBy?.registrationNumber === u.registration_number);
        const timed = mine.filter((c) => c.lookingInto?.dateMarked);
        const fixHours = timed.map((c) => hours(c.lookingInto!.dateMarked!, c.dateResolved!));
        const paceRatios = timed
          .map((c) => {
            const typical = typicalFix.get(assetTypeOf(c.objectNumber));
            return typical ? hours(c.lookingInto!.dateMarked!, c.dateResolved!) / typical : null;
          })
          .filter((x): x is number => x !== null && Number.isFinite(x));
        const onTrade = u.subrole ? mine.filter((c) => tradeFor(c.objectNumber) === u.subrole).length : null;
        const inProgress = open.filter((c) => c.status === "looking" && c.lookingInto?.registrationNumber === u.registration_number);
        const oldestStart = inProgress.reduce<Date | null>(
          (min, c) => (c.lookingInto?.dateMarked && (!min || c.lookingInto.dateMarked < min) ? c.lookingInto.dateMarked : min),
          null
        );
        return {
          registration_number: u.registration_number,
          name: u.name,
          role: u.role,
          subrole: u.subrole ?? null,
          fixed: mine.length,
          onTradeShare: onTrade !== null && mine.length > 0 ? onTrade / mine.length : null,
          medianPickupHours: median(timed.map((c) => hours(c.dateLogged, c.lookingInto!.dateMarked!))),
          medianFixHours: median(fixHours),
          // Below 1 = faster than typical for the jobs they did; only shown with enough jobs
          pace: paceRatios.length >= 3 ? median(paceRatios) : null,
          inProgress: inProgress.length,
          oldestInProgressHours: oldestStart ? hours(oldestStart, now) : null,
          lastFixedAt: mine.reduce<Date | null>((max, c) => (!max || c.dateResolved! > max ? c.dateResolved! : max), null)
        };
      })
      // Admins only appear if they did repair work
      .filter((w) => w.role === "worker" || w.fixed > 0 || w.inProgress > 0)
      .sort((a, b) => b.fixed - a.fixed || a.name.localeCompare(b.name));

    const tradeRows = [...TRADES, null].map((trade) => {
      const mineOpen = open.filter((c) => tradeFor(c.objectNumber) === trade);
      const pending = mineOpen.filter((c) => c.status === "pending");
      const oldest = pending.reduce<Date | null>((min, c) => (!min || c.dateLogged < min ? c.dateLogged : min), null);
      return {
        trade,
        workers: trade ? staff.filter((u) => u.role === "worker" && u.subrole === trade).length : 0,
        pending: pending.length,
        inProgress: mineOpen.length - pending.length,
        oldestPendingHours: oldest ? hours(oldest, now) : null,
        fixed: resolved.filter((c) => tradeFor(c.objectNumber) === trade).length
      };
    }).filter((t) => t.trade !== null || t.pending + t.inProgress + t.fixed > 0);

    const pending = open.filter((c) => c.status === "pending");
    const oldestPending = pending.reduce<Date | null>((min, c) => (!min || c.dateLogged < min ? c.dateLogged : min), null);
    res.json({
      days: days || null,
      summary: {
        reported,
        fixed: resolved.length,
        pending: pending.length,
        inProgress: open.length - pending.length,
        medianHoursToFix: median(resolved.map((c) => hours(c.dateLogged, c.dateResolved!))),
        medianHoursToPickup: median(resolved.filter((c) => c.lookingInto?.dateMarked).map((c) => hours(c.dateLogged, c.lookingInto!.dateMarked!))),
        oldestPendingHours: oldestPending ? hours(oldestPending, now) : null
      },
      trades: tradeRows,
      workers
    });
  } catch (error) {
    console.error("Error computing performance:", error);
    res.status(500).json({ message: "Error computing performance" });
  }
});

// Get all users (Admins only)
app.get("/users", async (req: Request, res: Response) => {
  if (!req.session.user || req.session.user.role !== "admin") {
    return res.status(403).json({ message: "Unauthorized: Admins only" });
  }
  try {
    const users = await User.find().select("registration_number name role subrole").sort({ role: 1, name: 1 });
    res.json(users);
  } catch (error) {
    console.error("Error fetching users:", error);
    res.status(500).json({ message: "Error fetching users" });
  }
});

// Get specific user profile (Admins only, or own profile)
app.get("/users/:registrationNumber", async (req: Request, res: Response) => {
  if (!req.session.user) {
    return res.status(401).json({ message: "Not logged in" });
  }

  // Allow admins to view any profile, or users to view their own profile
  if (req.session.user.role !== "admin" && req.session.user.registration_number !== req.params.registrationNumber) {
    return res.status(403).json({ message: "Unauthorized: You can only view your own profile" });
  }

  try {
    const user = await User.findOne({ registration_number: req.params.registrationNumber }).select("registration_number name role subrole");
    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }
    res.json({ user });
  } catch (error) {
    console.error("Error fetching user:", error);
    res.status(500).json({ message: "Error fetching user" });
  }
});

// Update user subrole (Admins only)
app.patch("/users/:registration_number/subrole", async (req: Request, res: Response) => {
  if (!req.session.user || req.session.user.role !== "admin") {
    return res.status(403).json({ message: "Unauthorized: Admins only" });
  }
  try {
    const { subrole } = req.body;
    const user = await User.findOne({ registration_number: req.params.registration_number });
    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }
    user.subrole = subrole || null;
    await user.save();
    res.json({ message: "Subrole updated successfully", user });
  } catch (error) {
    console.error("Error updating subrole:", error);
    res.status(500).json({ message: "Error updating subrole" });
  }
});

app.listen(port, () => {
  console.log(`Server running on http://localhost:${port}`);
});

