// Block types and which blocks are built from each, used by `npm run seed:blocks`.
//
// !! PLACEHOLDER DATA !! Apart from blocks 36-38 sharing type-10, the floor
// and room counts below are made up. Replace them with the real campus layout.
//
// The seed only ADDS what is missing: a type or block that already exists in
// the database is left alone, so after editing this file, delete the affected
// types/blocks first (from the app, or by hand) if you want them re-created.

export interface BlockTypeSpec {
  name: string;
  description?: string;
  floors: number;
  // Rooms on every floor, or one number per floor (floor 1 first)
  roomsPerFloor: number | number[];
}

// Room layout copied into every room of every type (a LayoutTemplate name;
// created from the default classroom layout if it does not exist)
export const ROOM_LAYOUT_TEMPLATE = "layout1";

export const blockTypes: BlockTypeSpec[] = [
  { name: "type-1", description: "3 floors, 6 rooms each", floors: 3, roomsPerFloor: 6 },
  { name: "type-2", description: "4 floors, 8 rooms each", floors: 4, roomsPerFloor: 8 },
  { name: "type-3", description: "2 floors, 4 rooms each", floors: 2, roomsPerFloor: 4 },
  { name: "type-4", description: "5 floors, 10 rooms each", floors: 5, roomsPerFloor: 10 },
  { name: "type-5", description: "3 floors, smaller top floor", floors: 3, roomsPerFloor: [8, 8, 6] },
  { name: "type-6", description: "4 floors, 6 rooms each", floors: 4, roomsPerFloor: 6 },
  { name: "type-7", description: "6 floors, 8 rooms each", floors: 6, roomsPerFloor: 8 },
  { name: "type-8", description: "3 floors, 10 rooms each", floors: 3, roomsPerFloor: 10 },
  { name: "type-9", description: "4 floors, 12 rooms each", floors: 4, roomsPerFloor: 12 },
  { name: "type-10", description: "5 floors, 8 rooms each (blocks 36-38)", floors: 5, roomsPerFloor: 8 }
];

const range = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => from + i);

// Which type each of blocks 1-60 is created from. Every block must appear exactly once.
export const blockAssignments: Record<string, number[]> = {
  "type-1": range(1, 5),
  "type-2": range(6, 10),
  "type-3": [...range(11, 15), ...range(53, 56)],
  "type-4": range(16, 20),
  "type-5": range(21, 25),
  "type-6": [...range(26, 30), ...range(57, 60)],
  "type-7": range(31, 35),
  "type-10": [36, 37, 38],
  "type-8": range(39, 45),
  "type-9": range(46, 52)
};

export const BLOCK_NUMBERS = range(1, 60);

// Room numbers: floor 1 room 1 -> "101", floor 2 room 12 -> "212"
export const roomNumber = (floor: number, room: number) => `${floor}${String(room).padStart(2, "0")}`;
