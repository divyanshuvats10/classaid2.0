// Colours for each kind of room item on the room map: a soft fill, a matching
// border and readable text. Kept light so a red "needs repair" marker stands out.
export const TYPE_COLORS: Record<string, string> = {
  board: "bg-stone-200 border-stone-400 text-stone-700",
  projector: "bg-violet-100 border-violet-300 text-violet-800",
  ac: "bg-cyan-100 border-cyan-300 text-cyan-800",
  fan: "bg-sky-100 border-sky-300 text-sky-800",
  table: "bg-amber-100 border-amber-300 text-amber-800",
  chair: "bg-orange-100 border-orange-300 text-orange-800",
  tablechair: "bg-yellow-100 border-yellow-300 text-yellow-800",
  door: "bg-stone-300 border-stone-500 text-stone-800"
};

export const TYPE_DISPLAY_NAME: Record<string, string> = {
  board: "Board",
  projector: "Projector",
  ac: "AC",
  fan: "Fan",
  table: "Table",
  chair: "Chair",
  tablechair: "Table + Chair",
  door: "Door"
};

// Short label shown inside an item on the room map, e.g. "F2" for fan 2
export const TYPE_SHORT: Record<string, string> = {
  board: "B",
  projector: "P",
  ac: "AC",
  fan: "F",
  table: "T",
  chair: "C",
  tablechair: "D",
  door: "Door"
};

// "fan-2" -> "Fan 2"
export const objectLabel = (objectNumber: string) => {
  const [type, num] = objectNumber.split("-");
  return `${TYPE_DISPLAY_NAME[type] || type} ${num ?? ""}`.trim();
};

export const needsRepair = (status?: string) => status === "broken" || status === "faulty";
