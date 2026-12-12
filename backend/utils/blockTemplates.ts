// Copying between blocks and block types. Every copy is a deep, independent
// snapshot: object statuses reset to "working" and complaint links are dropped,
// since complaints belong to a real block, not to a type.

const ASSET_TYPES = ["board", "projector", "ac", "fan", "table", "chair", "tablechair", "door"] as const;

export function copyLayout(layout: any) {
  if (!layout) return undefined;
  const assets: Record<string, any[]> = {};
  for (const type of ASSET_TYPES) {
    assets[type] = (layout.assets?.[type] || []).map((a: any) => ({
      number: a.number,
      row: a.row,
      col: a.col,
      status: "working"
    }));
  }
  return {
    layoutType: layout.layoutType || "custom",
    gridRows: layout.gridRows || 14,
    gridCols: layout.gridCols || 22,
    assets
  };
}

// Floors (with rooms and room layouts) copied from a block or a block type
export function copyFloors(floors: any[] | undefined) {
  return (floors || []).map((f: any) => ({
    floorNumber: String(f.floorNumber),
    rooms: (f.rooms || []).map((r: any) => ({
      roomNumber: String(r.roomNumber),
      layout: copyLayout(r.layout)
    }))
  }));
}

// Short description of a type's shape, for lists: floors and rooms per floor
export function summarizeFloors(floors: any[] | undefined) {
  return (floors || []).map((f: any) => ({ floorNumber: f.floorNumber, roomCount: (f.rooms || []).length }));
}
