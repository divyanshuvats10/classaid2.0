// Seeds block types and blocks 1-60 from scripts/blockTypes.ts.
//
//   npm run seed:blocks
//
// Only creates what is missing; existing layout templates, block types and
// blocks are never changed. Each block gets its own copy of its type.
import dotenv from "dotenv";
import mongoose from "mongoose";
import Building from "../models/Building";
import LayoutTemplate from "../models/LayoutTemplate";
import BlockTemplate from "../models/BlockTemplate";
import { getDefaultLayout1 } from "../utils/layouts";
import { copyFloors, copyLayout } from "../utils/blockTemplates";
import { blockTypes, blockAssignments, BLOCK_NUMBERS, ROOM_LAYOUT_TEMPLATE, roomNumber } from "./blockTypes";

dotenv.config();

const MONGODB_URI = process.env.MONGODB_URI || "mongodb://localhost:27017/college-room";

// Catch mistakes in the config before touching the database
function validateConfig() {
  const typeNames = new Set(blockTypes.map((t) => t.name));
  const typeOfBlock = new Map<number, string>();
  const errors: string[] = [];
  for (const t of blockTypes) {
    if (Array.isArray(t.roomsPerFloor) && t.roomsPerFloor.length !== t.floors) {
      errors.push(`${t.name}: roomsPerFloor has ${t.roomsPerFloor.length} entries but floors is ${t.floors}`);
    }
  }
  for (const [type, blocks] of Object.entries(blockAssignments)) {
    if (!typeNames.has(type)) errors.push(`blockAssignments uses unknown type "${type}"`);
    for (const b of blocks) {
      if (typeOfBlock.has(b)) errors.push(`block ${b} is assigned to both ${typeOfBlock.get(b)} and ${type}`);
      typeOfBlock.set(b, type);
    }
  }
  for (const b of BLOCK_NUMBERS) {
    if (!typeOfBlock.has(b)) errors.push(`block ${b} has no type`);
  }
  if (errors.length) {
    throw new Error("Invalid scripts/blockTypes.ts:\n  " + errors.join("\n  "));
  }
  return typeOfBlock;
}

async function main() {
  const typeOfBlock = validateConfig();
  await mongoose.connect(MONGODB_URI);
  console.log(`Connected to ${mongoose.connection.db?.databaseName}`);

  // 1. Room layout template
  let roomTemplate = await LayoutTemplate.findOne({ templateName: ROOM_LAYOUT_TEMPLATE }).lean();
  if (!roomTemplate) {
    await new LayoutTemplate({ templateName: ROOM_LAYOUT_TEMPLATE, layout: getDefaultLayout1() }).save();
    roomTemplate = await LayoutTemplate.findOne({ templateName: ROOM_LAYOUT_TEMPLATE }).lean();
    console.log(`Created room layout template "${ROOM_LAYOUT_TEMPLATE}"`);
  }
  const roomLayout = (roomTemplate as any).layout;

  // 2. Block types
  let typesCreated = 0;
  for (const spec of blockTypes) {
    if (await BlockTemplate.exists({ templateName: spec.name })) continue;
    const floors = Array.from({ length: spec.floors }, (_, i) => {
      const floor = i + 1;
      const rooms = Array.isArray(spec.roomsPerFloor) ? spec.roomsPerFloor[i] : spec.roomsPerFloor;
      return {
        floorNumber: String(floor),
        rooms: Array.from({ length: rooms }, (_, j) => ({ roomNumber: roomNumber(floor, j + 1), layout: copyLayout(roomLayout) }))
      };
    });
    await new BlockTemplate({ templateName: spec.name, description: spec.description, floors }).save();
    typesCreated++;
  }
  console.log(`Block types: ${typesCreated} created, ${blockTypes.length - typesCreated} already existed`);

  // 3. Blocks, each copied from its type (the type stored in the database, which may have been edited)
  let blocksCreated = 0;
  let rooms = 0;
  for (const b of BLOCK_NUMBERS) {
    const buildingNumber = String(b);
    if (await Building.exists({ buildingNumber })) continue;
    const typeName = typeOfBlock.get(b)!;
    const tpl = await BlockTemplate.findOne({ templateName: typeName }).lean();
    const floors = copyFloors(tpl!.floors);
    await new Building({ buildingNumber, blockType: typeName, floors }).save();
    blocksCreated++;
    rooms += floors.reduce((n, f) => n + f.rooms.length, 0);
  }
  console.log(`Blocks: ${blocksCreated} created (${rooms} rooms), ${BLOCK_NUMBERS.length - blocksCreated} already existed`);

  await mongoose.disconnect();
}

main().catch(async (err) => {
  console.error(err.message || err);
  await mongoose.disconnect();
  process.exit(1);
});
