import { Layout, ObjectType } from "../types";
import { ASSET_SIZES } from "../utils/assetSizes";
import { TYPE_COLORS, TYPE_DISPLAY_NAME, TYPE_SHORT, needsRepair } from "../utils/typeColors";

interface RoomLayoutViewProps {
  layout: Layout;
  objects: ObjectType[];
  onAssetClick?: (objectNumber: string) => void;
}

const CELL = 28; // px
const GAP = 3; // px

// Read-only room map. Items needing repair get a red ring and dot.
const RoomLayoutView = ({ layout, objects: _objects, onAssetClick }: RoomLayoutViewProps) => {
  const width = layout.gridCols * CELL + (layout.gridCols - 1) * GAP;
  const height = layout.gridRows * CELL + (layout.gridRows - 1) * GAP;

  return (
    <div className="overflow-auto rounded-md border border-stone-200 bg-stone-50 p-4">
      <div className="mx-auto" style={{ width }}>
        {/* "Front of room" marker: boards are along the top row */}
        <div className="mb-2 text-center text-[10px] font-medium tracking-widest text-stone-400 uppercase">Front</div>
        <div
          className="relative grid rounded-md"
          style={{
            width,
            height,
            gridTemplateColumns: `repeat(${layout.gridCols}, ${CELL}px)`,
            gridTemplateRows: `repeat(${layout.gridRows}, ${CELL}px)`,
            gap: `${GAP}px`,
            // Faint dot grid for empty floor space
            backgroundImage: "radial-gradient(circle, rgb(203 213 225) 1px, transparent 1.2px)",
            backgroundSize: `${CELL + GAP}px ${CELL + GAP}px`,
            backgroundPosition: `${CELL / 2}px ${CELL / 2}px`,
          }}
        >
          {layout.assets &&
            Object.entries(layout.assets).map(([type, assets]: [string, any]) =>
              (assets as any[]).map((asset: any) => {
                const w = ASSET_SIZES[type as keyof typeof ASSET_SIZES]?.width || 1;
                const h = ASSET_SIZES[type as keyof typeof ASSET_SIZES]?.height || 1;
                const objectNumber = `${type}-${asset.number}`;
                const broken = needsRepair(asset.status);
                const label = `${TYPE_DISPLAY_NAME[type] || type} ${asset.number}${broken ? " (needs repair)" : ""}`;
                const Tag = onAssetClick ? "button" : "div";

                return (
                  <Tag
                    key={`asset-${type}-${asset.number}`}
                    type={onAssetClick ? "button" : undefined}
                    style={{
                      gridColumn: `${asset.col + 1} / span ${w}`,
                      gridRow: `${asset.row + 1} / span ${h}`,
                    }}
                    className={`relative flex items-center justify-center rounded-md border text-[10px] leading-none font-semibold transition
                      ${TYPE_COLORS[type] || "bg-stone-100 border-stone-300 text-stone-700"}
                      ${broken ? "ring-2 ring-rose-500 ring-offset-1" : ""}
                      ${onAssetClick ? "cursor-pointer hover:-translate-y-px hover:shadow-md focus-visible:ring-2 focus-visible:ring-brand-500" : ""}`}
                    onClick={onAssetClick ? () => onAssetClick(objectNumber) : undefined}
                    title={label}
                    aria-label={label}
                  >
                    <span className="pointer-events-none select-none">
                      {TYPE_SHORT[type] ?? type}
                      {type !== "door" && asset.number}
                    </span>
                    {broken && <span className="absolute -top-1 -right-1 h-2.5 w-2.5 rounded-full bg-rose-500 ring-2 ring-white" />}
                  </Tag>
                );
              })
            )}
        </div>
      </div>
    </div>
  );
};

export default RoomLayoutView;
