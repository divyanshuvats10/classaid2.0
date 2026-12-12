// Which worker trade fixes which kind of room object. The frontend dashboard
// uses the same mapping for "In your trade".
export const TRADE_ASSETS: Record<string, string[]> = {
  electrician: ["projector", "fan"],
  carpenter: ["board", "table", "chair", "tablechair", "door"],
  ac_technician: ["ac"]
};

export const TRADES = Object.keys(TRADE_ASSETS);

// "fan-2" -> "fan"
export const assetTypeOf = (objectNumber: string) => objectNumber.split("-")[0];

// The trade responsible for an object, or null if no trade covers it
export const tradeFor = (objectNumber: string): string | null => {
  const type = assetTypeOf(objectNumber);
  return TRADES.find((t) => TRADE_ASSETS[t].includes(type)) ?? null;
};
