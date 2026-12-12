import { useEffect, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import Navbar from "../components/Navbar";
import { CheckIcon, LoadingState, PageHeader, TrashIcon } from "../components/ui";
import { TYPE_COLORS, TYPE_DISPLAY_NAME, TYPE_SHORT, needsRepair, objectLabel } from "../utils/typeColors";
import api from "../api/axios";
import { Layout, AssetObject, User } from "../types";
import { getAssetSize } from "../utils/assetSizes";
import { getRoom101Layout } from "../utils/layouts/room101Layout";

const ASSET_TYPES: Array<"board" | "projector" | "ac" | "fan" | "table" | "chair" | "tablechair" | "door"> = [
  "board",
  "projector",
  "ac",
  "fan",
  "table",
  "chair",
  "tablechair",
  "door"
];

interface DraggedAssetState {
  type: string;
  number: number;
}

const LayoutEditorDnd = () => {
  const { buildingNumber, floorNumber, roomNumber } = useParams<{
    buildingNumber: string;
    floorNumber: string;
    roomNumber: string;
  }>();
  const [layout, setLayout] = useState<Layout | null>(null);
  const [currentLayout, setCurrentLayout] = useState<Layout | null>(null);
  const [viewingLayoutType, setViewingLayoutType] = useState<"current" | "layout1">("current");
  const [_user, _setUser] = useState<User | null>(null);
  const [gridRows, setGridRows] = useState(14);
  const [gridCols, setGridCols] = useState(22);
  const [draggedType, setDraggedType] = useState<string | null>(null);
  const [draggedAsset, setDraggedAsset] = useState<DraggedAssetState | null>(null);
  const [selectedCell, setSelectedCell] = useState<{ row: number; col: number } | null>(null);
  const [showModal, setShowModal] = useState(false);
  const [modalFormData, setModalFormData] = useState({
    number: 0,
    type: "board" as any,
    status: "working" as "working" | "faulty" | "pending" | "broken"
  });
  const [showTemplateModal, setShowTemplateModal] = useState(false);
  const [templateName, setTemplateName] = useState("");
  const [templateSaving, setTemplateSaving] = useState(false);
  const navigate = useNavigate();

  // Helper: Get all assets flattened into a single array with type info
  const getAllAssets = (): Array<AssetObject & { type: string }> => {
    if (!layout?.assets) return [];
    const all: Array<AssetObject & { type: string }> = [];
    Object.entries(layout.assets).forEach(([type, assets]: [string, any]) => {
      (assets as AssetObject[]).forEach((asset: AssetObject) => {
        all.push({ ...asset, type });
      });
    });
    return all;
  };

  // Helper: Get asset at a specific cell
  const getAssetAtCell = (row: number, col: number): (AssetObject & { type: string }) | undefined => {
    const allAssets = getAllAssets();
    return allAssets.find((asset) => {
      const size = getAssetSize(asset.type as any);
      return col >= asset.col && col < asset.col + size.width && row >= asset.row && row < asset.row + size.height;
    });
  };

  // Helper: Check if cell is occupiable (part of an asset)
  const isCellOccupied = (row: number, col: number): boolean => {
    return !!getAssetAtCell(row, col);
  };

  const getNextAssetNumber = (type: string) => {
    const typeAssets = (layout?.assets?.[type as keyof typeof layout.assets] as AssetObject[]) || [];
    const numbers = typeAssets.map((asset) => asset.number).filter((n) => !isNaN(n));
    const maxNumber = numbers.length > 0 ? Math.max(...numbers) : 0;
    return maxNumber + 1;
  };

  useEffect(() => {
    const fetchData = async () => {
      try {
        const userResponse = await api.get("/dashboard");
        _setUser(userResponse.data.user);
        const layoutResponse = await api
          .get(`/buildings/${buildingNumber}/floors/${floorNumber}/rooms/${roomNumber}/layout`)
          .catch(() => null);

        if (layoutResponse?.data) {
          setLayout(layoutResponse.data);
          setCurrentLayout(layoutResponse.data);
          setGridRows(layoutResponse.data.gridRows);
          setGridCols(layoutResponse.data.gridCols);
        } else {
          const emptyLayout = {
            layoutType: "custom" as const,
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
          setLayout(emptyLayout);
          setCurrentLayout(emptyLayout);
        }
      } catch (error) {
        console.error("Error fetching data:", error);
      }
    };
    if (buildingNumber && floorNumber && roomNumber) {
      fetchData();
    }
  }, [buildingNumber, floorNumber, roomNumber]);

  const handleDragStartAssetType = (e: React.DragEvent, type: string) => {
    setDraggedType(type);
    e.dataTransfer.effectAllowed = "copy";
  };

  const handleDragStartAsset = (e: React.DragEvent, type: string, number: number) => {
    setDraggedAsset({ type, number });
    e.dataTransfer.effectAllowed = "move";
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = draggedType ? "copy" : "move";
  };

  const handleDropOnGrid = async (e: React.DragEvent, row: number, col: number) => {
    e.preventDefault();
    if (!layout || (!draggedType && !draggedAsset)) return;

    if (draggedAsset) {
      // Moving existing asset
      const typeAssets = (layout.assets?.[draggedAsset.type as keyof typeof layout.assets] as AssetObject[]) || [];
      const draggedObj = typeAssets.find((a) => a.number === draggedAsset.number);

      if (!draggedObj) {
        alert("Asset not found");
        setDraggedAsset(null);
        return;
      }

      const size = getAssetSize(draggedAsset.type as any);

      // Check bounds
      if (col + size.width > gridCols || row + size.height > gridRows) {
        alert("Asset does not fit");
        setDraggedAsset(null);
        return;
      }

      // Check overlap with other assets
      for (let r = row; r < row + size.height; r++) {
        for (let c = col; c < col + size.width; c++) {
          const occupant = getAssetAtCell(r, c);
          if (occupant && (occupant.type !== draggedAsset.type || occupant.number !== draggedAsset.number)) {
            alert("Cannot place asset here - overlaps with another asset");
            setDraggedAsset(null);
            return;
          }
        }
      }

      // Update position
      if (layout.assets) {
        const newAssets = { ...layout.assets };
        const idx = typeAssets.findIndex((a) => a.number === draggedAsset.number);
        if (idx !== -1) {
          typeAssets[idx] = { ...typeAssets[idx], row, col };
          newAssets[draggedAsset.type as keyof typeof layout.assets] = [...typeAssets];
          setLayout({ ...layout, assets: newAssets });
        }
      }
      setDraggedAsset(null);
    } else if (draggedType) {
      // Adding new asset
      const size = getAssetSize(draggedType as any);

      // Check if new asset fits
      if (col + size.width > gridCols || row + size.height > gridRows) {
        alert("Asset does not fit in the remaining space");
        setDraggedType(null);
        return;
      }

      // Check overlap
      for (let r = row; r < row + size.height; r++) {
        for (let c = col; c < col + size.width; c++) {
          if (isCellOccupied(r, c)) {
            alert("Cannot place asset here - overlaps with another asset");
            setDraggedType(null);
            return;
          }
        }
      }

      // Open modal to configure the new asset
      setSelectedCell({ row, col });
      setModalFormData({
        number: getNextAssetNumber(draggedType),
        type: draggedType,
        status: "working"
      });
      setShowModal(true);
      setDraggedType(null);
    }
  };

  const handleModalSave = () => {
    if (!selectedCell || modalFormData.number === undefined) {
      alert("Please enter a valid asset number");
      return;
    }

    if (!layout?.assets) return;

    const type = modalFormData.type;
    const number = modalFormData.number;
    const typeAssets = (layout.assets[type as keyof typeof layout.assets] as AssetObject[]) || [];
    const existingAssetIndex = typeAssets.findIndex((a) => a.number === number);

    // Update layout state locally
    const newAssets = { ...layout.assets };
    const newTypeAssets = [...typeAssets];

    if (existingAssetIndex >= 0) {
      // Update existing asset
      newTypeAssets[existingAssetIndex] = {
        ...newTypeAssets[existingAssetIndex],
        row: selectedCell.row,
        col: selectedCell.col,
        status: modalFormData.status
      };
    } else {
      // Add new asset
      newTypeAssets.push({
        number: number,
        row: selectedCell.row,
        col: selectedCell.col,
        status: modalFormData.status
      });
    }

    newAssets[type as keyof typeof layout.assets] = newTypeAssets;
    setLayout({ ...layout, assets: newAssets });

    setShowModal(false);
    setSelectedCell(null);
  };

  const handleModalDelete = () => {
    if (!selectedCell) return;

    const asset = getAssetAtCell(selectedCell.row, selectedCell.col);
    if (!asset) return;

    if (!window.confirm(`Delete ${asset.type}-${asset.number}?`)) return;

    if (!layout?.assets) return;

    // Remove asset from layout state locally
    const newAssets = { ...layout.assets };
    const typeAssets = (newAssets[asset.type as keyof typeof layout.assets] as AssetObject[]) || [];
    newAssets[asset.type as keyof typeof layout.assets] = typeAssets.filter(
      (a) => a.number !== asset.number
    );

    setLayout({ ...layout, assets: newAssets });
    setShowModal(false);
    setSelectedCell(null);
  };

  const handleSave = async () => {
    if (!layout) return;
    try {
      await api.patch(`/buildings/${buildingNumber}/floors/${floorNumber}/rooms/${roomNumber}/layout`, {
        layout: {
          layoutType: layout.layoutType,
          gridRows: gridRows,
          gridCols: gridCols,
          assets: layout.assets
        }
      });
      setCurrentLayout(layout);
      alert("Layout saved successfully!");
      navigate(`/buildings/${buildingNumber}/floors/${floorNumber}/rooms/${roomNumber}/objects`);
    } catch (error: any) {
      alert(error.response?.data?.message || "Error saving layout");
    }
  };

  const handleSaveTemplate = async () => {
    if (!templateName || !layout) {
      alert("Please enter a template name and ensure a layout is loaded");
      return;
    }
    try {
      setTemplateSaving(true);
      await api.post(`/layout-templates`, { templateName, layout });
      setTemplateSaving(false);
      setShowTemplateModal(false);
      setTemplateName("");
      alert("Template saved successfully!");
    } catch (error: any) {
      setTemplateSaving(false);
      alert(error.response?.data?.message || "Error saving template");
    }
  };

  const handleLayoutTypeChange = (type: "current" | "layout1") => {
    if (type === "current" && currentLayout) {
      setLayout(currentLayout);
      setGridRows(currentLayout.gridRows);
      setGridCols(currentLayout.gridCols);
    } else if (type === "layout1") {
      const layout1 = getRoom101Layout();
      setLayout(layout1);
      setGridRows(layout1.gridRows);
      setGridCols(layout1.gridCols);
    }
    setViewingLayoutType(type);
  };

  const allAssets = getAllAssets();
  const roomPath = `/buildings/${buildingNumber}/floors/${floorNumber}/rooms/${roomNumber}`;

  const openAsset = (asset: { row: number; col: number; number: number; type: string; status: any }) => {
    setSelectedCell({ row: asset.row, col: asset.col });
    setModalFormData({ number: asset.number, type: asset.type, status: asset.status });
    setShowModal(true);
  };

  if (!layout) {
    return (
      <div className="min-h-screen">
        <Navbar />
        <LoadingState label="Loading layout…" />
      </div>
    );
  }

  const viewingTemplate = viewingLayoutType === "layout1";

  return (
    <div className="min-h-screen">
      <Navbar />
      <main className="page">
        <PageHeader
          breadcrumbs={[
            { label: "Blocks", to: "/buildings" },
            { label: `Block ${buildingNumber}`, to: `/buildings/${buildingNumber}/floors` },
            { label: `Floor ${floorNumber}`, to: `/buildings/${buildingNumber}/floors/${floorNumber}/rooms` },
            { label: `Room ${roomNumber}`, to: `${roomPath}/objects` },
            { label: "Edit layout" },
          ]}
          title={`Edit layout · Room ${roomNumber}`}
          subtitle="Drag items from the left onto the grid. Drag placed items to move them; click one to edit or delete it."
          actions={
            <>
              <button onClick={() => navigate(`${roomPath}/objects`)} className="btn-ghost">
                Cancel
              </button>
              {_user?.role === "admin" && (
                <button onClick={() => setShowTemplateModal(true)} className="btn-secondary">
                  Save as room template
                </button>
              )}
              <button onClick={handleSave} className="btn-primary">
                <CheckIcon /> Save layout
              </button>
            </>
          }
        />

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[16rem_1fr]">
          {/* Palette and settings */}
          <aside className="space-y-4 lg:sticky lg:top-24 lg:self-start">
            <div className="card p-4">
              <h2 className="text-sm font-semibold text-stone-900">Items</h2>
              <p className="mt-0.5 text-xs text-stone-500">Drag onto the grid</p>
              <div className="mt-3 grid grid-cols-2 gap-2 lg:grid-cols-1">
                {ASSET_TYPES.map((type) => {
                  const size = getAssetSize(type);
                  return (
                    <div
                      key={type}
                      draggable
                      onDragStart={(e) => handleDragStartAssetType(e, type)}
                      className="flex cursor-grab items-center gap-2.5 rounded-md border border-stone-200 bg-white px-2.5 py-2 text-sm transition hover:border-stone-300 hover:shadow-sm active:cursor-grabbing"
                    >
                      <span className={`h-5 w-5 flex-none rounded border ${TYPE_COLORS[type]}`} />
                      <span className="flex-1 font-medium text-stone-800">{TYPE_DISPLAY_NAME[type]}</span>
                      <span className="text-xs text-stone-400 tabular-nums">
                        {size.width}×{size.height}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="card space-y-4 p-4">
              <div className="field">
                <label htmlFor="view-layout" className="text-sm font-semibold text-stone-900">Showing</label>
                <select
                  id="view-layout"
                  value={viewingLayoutType}
                  onChange={(e) => handleLayoutTypeChange(e.target.value as "current" | "layout1")}
                >
                  <option value="current">This room's layout</option>
                  <option value="layout1">Standard classroom (template)</option>
                </select>
                {viewingTemplate && (
                  <p className="help-text">Saving now replaces this room's layout with the template.</p>
                )}
              </div>

              <div>
                <p className="text-sm font-semibold text-stone-900">Grid size</p>
                <div className="mt-2 space-y-3">
                  <div className="field">
                    <label htmlFor="grid-rows" className="flex justify-between text-xs font-normal text-stone-500">
                      Rows <span className="text-stone-700 tabular-nums">{gridRows}</span>
                    </label>
                    <input
                      id="grid-rows"
                      type="range"
                      min="5"
                      max="30"
                      value={gridRows}
                      onChange={(e) => {
                        const rows = parseInt(e.target.value) || 14;
                        setGridRows(rows);
                        setLayout({ ...layout, gridRows: rows });
                      }}
                      className="accent-brand-600"
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="grid-cols" className="flex justify-between text-xs font-normal text-stone-500">
                      Columns <span className="text-stone-700 tabular-nums">{gridCols}</span>
                    </label>
                    <input
                      id="grid-cols"
                      type="range"
                      min="5"
                      max="30"
                      value={gridCols}
                      onChange={(e) => {
                        const cols = parseInt(e.target.value) || 22;
                        setGridCols(cols);
                        setLayout({ ...layout, gridCols: cols });
                      }}
                      className="accent-brand-600"
                    />
                  </div>
                </div>
              </div>
            </div>
          </aside>

          <div className="min-w-0 space-y-6">
            {/* Grid */}
            <section className="card p-4">
              <div className="overflow-auto rounded-md border border-stone-200 bg-stone-50 p-4">
                <div className="mb-2 text-center text-[10px] font-medium tracking-widest text-stone-400 uppercase">Front</div>
                <div
                  className="mx-auto grid w-max"
                  style={{
                    gridTemplateColumns: `repeat(${gridCols}, 30px)`,
                    gridTemplateRows: `repeat(${gridRows}, 30px)`,
                    gap: "3px",
                  }}
                >
                  {Array(gridRows)
                    .fill(null)
                    .map((_, rowIndex) =>
                      Array(gridCols)
                        .fill(null)
                        .map((_, colIndex) => {
                          if (isCellOccupied(rowIndex, colIndex)) return null;
                          return (
                            <div
                              key={`empty-${rowIndex}-${colIndex}`}
                              style={{ gridColumn: colIndex + 1, gridRow: rowIndex + 1 }}
                              onDragOver={handleDragOver}
                              onDrop={(e) => handleDropOnGrid(e, rowIndex, colIndex)}
                              className="rounded-sm border border-dashed border-stone-200 bg-white transition hover:border-brand-300 hover:bg-brand-50"
                            />
                          );
                        })
                    )}

                  {allAssets.map((asset) => {
                    const size = getAssetSize(asset.type as any);
                    const isSelected = selectedCell?.row === asset.row && selectedCell?.col === asset.col;
                    const broken = needsRepair(asset.status);
                    return (
                      <div
                        key={`asset-${asset.type}-${asset.number}`}
                        draggable
                        onDragStart={(e) => handleDragStartAsset(e, asset.type, asset.number)}
                        style={{
                          gridColumn: `${asset.col + 1} / span ${size.width}`,
                          gridRow: `${asset.row + 1} / span ${size.height}`,
                        }}
                        className={`relative flex cursor-grab items-center justify-center rounded-md border text-[10px] font-semibold transition hover:shadow-md active:cursor-grabbing
                          ${TYPE_COLORS[asset.type] || "bg-stone-100 border-stone-300"}
                          ${broken ? "ring-2 ring-rose-500 ring-offset-1" : ""}
                          ${isSelected ? "ring-2 ring-brand-600 ring-offset-1" : ""}`}
                        onClick={() => openAsset(asset)}
                        title={`${objectLabel(`${asset.type}-${asset.number}`)}: drag to move, click to edit`}
                      >
                        <span className="pointer-events-none select-none">
                          {TYPE_SHORT[asset.type] ?? asset.type}
                          {asset.type !== "door" && asset.number}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </section>

            {/* Placed items */}
            {allAssets.length > 0 && (
              <section className="card">
                <h2 className="section-title">
                  Placed items <span className="font-normal text-stone-400">({allAssets.length})</span>
                </h2>
                <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-5">
                  {allAssets.map((asset) => {
                    const broken = needsRepair(asset.status);
                    return (
                      <button
                        key={`card-${asset.type}-${asset.number}`}
                        onClick={() => openAsset(asset)}
                        className="flex items-center gap-2.5 rounded-md border border-stone-200 bg-white px-3 py-2 text-left transition hover:border-stone-300 hover:shadow-sm"
                      >
                        <span className={`h-4 w-4 flex-none rounded border ${TYPE_COLORS[asset.type]}`} />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-medium text-stone-800">
                            {objectLabel(`${asset.type}-${asset.number}`)}
                          </span>
                          <span className="block text-xs text-stone-400 tabular-nums">
                            row {asset.row + 1}, col {asset.col + 1}
                          </span>
                        </span>
                        <span
                          className={`h-2 w-2 flex-none rounded-full ${broken ? "bg-rose-500" : asset.status === "pending" ? "bg-amber-400" : "bg-emerald-500"}`}
                          title={asset.status}
                        />
                      </button>
                    );
                  })}
                </div>
              </section>
            )}
          </div>
        </div>

        {/* Edit item */}
        {showModal && selectedCell && (
          <div
            className="modal-backdrop"
            onClick={() => {
              setShowModal(false);
              setSelectedCell(null);
            }}
          >
            <div className="modal animate-fade-in-up" role="dialog" aria-modal="true" aria-labelledby="asset-title" onClick={(e) => e.stopPropagation()}>
              <h2 id="asset-title" className="text-lg font-semibold">
                {getAssetAtCell(selectedCell.row, selectedCell.col) ? "Edit item" : "Add item"}
              </h2>
              <p className="mt-1 text-sm text-stone-500">
                Row {selectedCell.row + 1}, column {selectedCell.col + 1} · {getAssetSize(modalFormData.type as any).width}×
                {getAssetSize(modalFormData.type as any).height} cells
              </p>
              <div className="mt-5 space-y-4">
                <div className="grid grid-cols-2 gap-3">
                  <div className="field">
                    <label htmlFor="asset-type">Type</label>
                    <select
                      id="asset-type"
                      value={modalFormData.type}
                      onChange={(e) => {
                        const newType = e.target.value;
                        setModalFormData({ ...modalFormData, type: newType, number: getNextAssetNumber(newType) });
                      }}
                    >
                      {ASSET_TYPES.map((t) => (
                        <option key={t} value={t}>
                          {TYPE_DISPLAY_NAME[t]}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="field">
                    <label htmlFor="asset-number">Number</label>
                    <input
                      id="asset-number"
                      type="number"
                      min="1"
                      value={modalFormData.number}
                      onChange={(e) => setModalFormData({ ...modalFormData, number: parseInt(e.target.value) || 0 })}
                    />
                  </div>
                </div>
                <div className="field">
                  <label htmlFor="asset-status">Status</label>
                  <select
                    id="asset-status"
                    value={modalFormData.status}
                    onChange={(e) => setModalFormData({ ...modalFormData, status: e.target.value as "working" | "faulty" | "pending" })}
                  >
                    <option value="working">Working</option>
                    <option value="pending">Pending</option>
                    <option value="faulty">Faulty</option>
                  </select>
                  <p className="help-text">Items with an open complaint stay marked as needing repair until it's resolved.</p>
                </div>
              </div>
              <div className="mt-6 flex items-center gap-2">
                {getAssetAtCell(selectedCell.row, selectedCell.col) && (
                  <button onClick={handleModalDelete} className="btn-danger">
                    <TrashIcon /> Delete
                  </button>
                )}
                <div className="ml-auto flex gap-2">
                  <button
                    onClick={() => {
                      setShowModal(false);
                      setSelectedCell(null);
                    }}
                    className="btn-secondary"
                  >
                    Cancel
                  </button>
                  <button onClick={handleModalSave} className="btn-primary">
                    Done
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Save as room template */}
        {showTemplateModal && (
          <div
            className="modal-backdrop"
            onClick={() => {
              setShowTemplateModal(false);
              setTemplateName("");
            }}
          >
            <div className="modal animate-fade-in-up" role="dialog" aria-modal="true" aria-labelledby="tpl-title" onClick={(e) => e.stopPropagation()}>
              <h2 id="tpl-title" className="text-lg font-semibold">Save as room template</h2>
              <p className="mt-1 text-sm text-stone-500">
                Saves this grid and item positions so new rooms can start from it.
              </p>
              <div className="field mt-5">
                <label htmlFor="tpl-name">Template name</label>
                <input
                  id="tpl-name"
                  type="text"
                  value={templateName}
                  onChange={(e) => setTemplateName(e.target.value)}
                  placeholder="e.g. lecture-hall"
                  autoFocus
                />
              </div>
              <div className="mt-6 flex justify-end gap-2">
                <button
                  onClick={() => {
                    setShowTemplateModal(false);
                    setTemplateName("");
                  }}
                  className="btn-secondary"
                >
                  Cancel
                </button>
                <button onClick={handleSaveTemplate} disabled={templateSaving} className="btn-primary">
                  {templateSaving ? "Saving…" : "Save template"}
                </button>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
};

export default LayoutEditorDnd;
