import mongoose from "mongoose";

// A block type: a reusable snapshot of a block's floors, rooms and room layouts.
// Blocks with the same architecture (e.g. 36, 37, 38) are created from the same
// type. Creating a block COPIES the type, so the block can then be changed on
// its own, and later changes to the type never affect existing blocks.

const assetObjectSchema = new mongoose.Schema(
  {
    number: { type: Number, required: true },
    row: { type: Number, required: true },
    col: { type: Number, required: true },
    status: { type: String, enum: ["working", "faulty", "pending", "broken"], default: "working" }
  },
  { _id: false }
);

const layoutSchema = new mongoose.Schema(
  {
    layoutType: { type: String, enum: ["layout1", "custom", "none"], default: "custom" },
    gridRows: { type: Number, default: 14 },
    gridCols: { type: Number, default: 22 },
    assets: {
      board: [assetObjectSchema],
      projector: [assetObjectSchema],
      ac: [assetObjectSchema],
      fan: [assetObjectSchema],
      table: [assetObjectSchema],
      chair: [assetObjectSchema],
      tablechair: [assetObjectSchema],
      door: [assetObjectSchema]
    }
  },
  { _id: false }
);

const templateRoomSchema = new mongoose.Schema(
  {
    roomNumber: { type: String, required: true },
    layout: { type: layoutSchema, required: false }
  },
  { _id: false }
);

const templateFloorSchema = new mongoose.Schema(
  {
    floorNumber: { type: String, required: true },
    rooms: [templateRoomSchema]
  },
  { _id: false }
);

const blockTemplateSchema = new mongoose.Schema(
  {
    templateName: { type: String, required: true, unique: true },
    description: { type: String },
    floors: [templateFloorSchema]
  },
  { timestamps: true }
);

export default mongoose.model("BlockTemplate", blockTemplateSchema);
