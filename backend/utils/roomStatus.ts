// Keeps each room object's status in step with its complaints. Shared by the
// server and the seed scripts.
import mongoose from "mongoose";
import Building from "../models/Building";
import Complaint from "../models/Complaint";

export const OPEN_STATUSES = ["pending", "looking"];
export const ASSET_TYPES = ["board", "projector", "ac", "fan", "table", "chair", "tablechair", "door"] as const;
export type AssetType = (typeof ASSET_TYPES)[number];

// Matches complaints that have not been archived (older documents have no `archived` field).
export const notArchived = { archived: { $ne: true } };

// Make each object's status agree with its open complaints: an object with an
// open complaint is "broken" and linked to the oldest one; an object whose
// linked complaints are all closed goes back to "working". Objects with no
// complaint link keep whatever status the admin gave them.
export async function reconcileRoomAssets(buildingNumber: string, floorNumber: string, roomNumber: string, assets: any) {
  if (!assets) return;
  const open = await Complaint.find({
    buildingNumber,
    floorNumber,
    roomNumber,
    status: { $in: OPEN_STATUSES },
    ...notArchived
  })
    .sort({ dateLogged: 1 })
    .select("_id objectNumber");
  const openByObject = new Map<string, mongoose.Types.ObjectId>();
  for (const c of open) {
    if (!openByObject.has(c.objectNumber)) openByObject.set(c.objectNumber, c._id as mongoose.Types.ObjectId);
  }
  for (const type of ASSET_TYPES) {
    for (const asset of assets[type] || []) {
      const complaintId = openByObject.get(`${type}-${asset.number}`);
      if (complaintId) {
        asset.status = "broken";
        asset.complaintId = complaintId;
      } else if (asset.complaintId) {
        asset.status = "working";
        asset.complaintId = undefined;
      }
    }
  }
}

// Load a room, reconcile its object statuses with open complaints, and save.
export async function syncRoomStatuses(buildingNumber: string, floorNumber: string, roomNumber: string) {
  const building = await Building.findOne({ buildingNumber });
  const room = building?.floors.find((f) => f.floorNumber === floorNumber)?.rooms.find((r) => r.roomNumber === roomNumber);
  if (!building || !room?.layout?.assets) return;
  await reconcileRoomAssets(buildingNumber, floorNumber, roomNumber, room.layout.assets);
  building.markModified("floors");
  await building.save();
}
