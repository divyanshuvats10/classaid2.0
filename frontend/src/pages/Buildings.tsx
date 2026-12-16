import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import Navbar from "../components/Navbar";
import { Elevation, EmptyState, PageHeader, PlusIcon, SearchIcon, TrashIcon, XIcon, LoadingState } from "../components/ui";
import api from "../api/axios";
import { Building, BlockTemplate, User } from "../types";

const Buildings = () => {
  const [loading, setLoading] = useState(true);
  const [buildings, setBuildings] = useState<Building[]>([]);
  const [user, setUser] = useState<User | null>(null);
  const [showAddForm, setShowAddForm] = useState(false);
  const [newBuilding, setNewBuilding] = useState({ buildingNumber: "", buildingName: "", blockTemplateName: "" });
  const [blockTemplates, setBlockTemplates] = useState<BlockTemplate[]>([]);

  const [searchQuery, setSearchQuery] = useState("");
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const sortedAndFiltered = useMemo(() => {
    const arr = [...buildings].sort((a, b) => {
      const na = Number(a.buildingNumber);
      const nb = Number(b.buildingNumber);
      if (!isNaN(na) && !isNaN(nb)) return na - nb;
      return String(a.buildingNumber).localeCompare(String(b.buildingNumber));
    });
    if (!searchQuery) return arr;
    const q = searchQuery.toLowerCase();
    return arr.filter((b) => {
      const numMatch = String(b.buildingNumber).toLowerCase().includes(q);
      const nameMatch = b.buildingName?.toLowerCase().includes(q);
      return numMatch || Boolean(nameMatch);
    });
  }, [buildings, searchQuery]);


  useEffect(() => {
    const fetchData = async () => {
      try {
        const userResponse = await api.get("/dashboard");
        setUser(userResponse.data.user);
        const buildingsResponse = await api.get("/buildings");
        setBuildings(buildingsResponse.data);
        if (userResponse.data.user?.role === "admin") {
          const templatesResponse = await api.get("/block-templates");
          setBlockTemplates(templatesResponse.data);
        }
      } catch (error) {
        console.error("Error fetching data:", error);
      } finally {
        setLoading(false);
      }
    };
    fetchData();
  }, []);

  const handleAddBuilding = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const payload = {
        buildingNumber: newBuilding.buildingNumber,
        ...(newBuilding.buildingName && { buildingName: newBuilding.buildingName }),
        ...(newBuilding.blockTemplateName && { blockTemplateName: newBuilding.blockTemplateName })
      };
      await api.post("/buildings", payload);
      setNewBuilding({ buildingNumber: "", buildingName: "", blockTemplateName: "" });
      setShowAddForm(false);
      const response = await api.get("/buildings");
      setBuildings(response.data);
    } catch (error: any) {
      alert(error.response?.data?.message || "Error adding block");
    }
  };

  const handleDelete = async (buildingNumber: string) => {
    if (!window.confirm(`Delete block ${buildingNumber} with all its floors and rooms? Its complaints are archived.`)) return;
    try {
      await api.delete(`/buildings/${buildingNumber}`);
      const response = await api.get("/buildings");
      setBuildings(response.data);
    } catch (error: any) {
      alert(error.response?.data?.message || "Error deleting block");
    }
  };

  const isAdmin = user?.role === "admin";

  return (
    <div className="min-h-screen">
      <Navbar />
      <main className="page">
        <PageHeader
          title="Blocks"
          subtitle={`${buildings.length} block${buildings.length === 1 ? "" : "s"} on campus. Pick one to walk its floors.`}
          actions={
            isAdmin && (
              <button onClick={() => setShowAddForm(!showAddForm)} className={showAddForm ? "btn-secondary" : "btn-primary"}>
                {showAddForm ? <><XIcon /> Cancel</> : <><PlusIcon /> Add block</>}
              </button>
            )
          }
        />

        {showAddForm && isAdmin && (
          <form onSubmit={handleAddBuilding} className="card mb-6 animate-fade-in-up">
            <h2 className="section-title">New block</h2>
            <div className="mt-4 grid gap-4 md:grid-cols-[10rem_1fr_1fr]">
              <div className="field">
                <label htmlFor="b-number">Block number</label>
                <input
                  id="b-number"
                  type="number"
                  min="1"
                  max="60"
                  value={newBuilding.buildingNumber}
                  onChange={(e) => setNewBuilding({ ...newBuilding, buildingNumber: e.target.value })}
                  required
                />
              </div>
              <div className="field">
                <label htmlFor="b-name">Name <span className="font-normal text-stone-400">(optional)</span></label>
                <input
                  id="b-name"
                  type="text"
                  value={newBuilding.buildingName}
                  onChange={(e) => setNewBuilding({ ...newBuilding, buildingName: e.target.value })}
                  placeholder="e.g. Science Block"
                />
              </div>
              <div className="field">
                <label htmlFor="b-type">Start from type <span className="font-normal text-stone-400">(optional)</span></label>
                <select
                  id="b-type"
                  value={newBuilding.blockTemplateName}
                  onChange={(e) => setNewBuilding({ ...newBuilding, blockTemplateName: e.target.value })}
                >
                  <option value="">Empty block</option>
                  {blockTemplates.map((t) => (
                    <option key={t.templateName} value={t.templateName}>
                      {t.templateName} — {t.floors.length} floors, {t.floors.reduce((n, f) => n + f.roomCount, 0)} rooms
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <p className="help-text">
                A type copies its floors, rooms and layouts. You can change the block afterwards without affecting the type.
              </p>
              <button type="submit" className="btn-primary">Add block</button>
            </div>
          </form>
        )}

        <div className="relative mb-6 max-w-sm">
          <SearchIcon className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-stone-400" />
          <input
            ref={searchInputRef}
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Block number or name, e.g. 36"
            className="pl-9!"
            aria-label="Search blocks"
          />
          {searchQuery && (
            <button
              type="button"
              aria-label="Clear search"
              onClick={() => {
                setSearchQuery("");
                searchInputRef.current?.focus();
              }}
              className="absolute top-1/2 right-2 -translate-y-1/2 rounded p-1 text-stone-400 hover:text-stone-700"
            >
              <XIcon className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        {loading ? (
          <LoadingState label="Loading blocks…" />
        ) : sortedAndFiltered.length === 0 ? (
          <EmptyState title={searchQuery ? "No blocks match your search" : "No blocks yet"}>
            {isAdmin && !searchQuery && "Use “Add block” to create the first one."}
          </EmptyState>
        ) : (
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
            {sortedAndFiltered.map((building) => (
              <div key={building.buildingNumber} className="group relative">
                <Link
                  to={`/buildings/${building.buildingNumber}/floors`}
                  className="card card-interactive flex h-full flex-col gap-3 p-5"
                >
                  <div className="min-w-0">
                    <p className="eyebrow">Block</p>
                    <p className="mt-1 font-mono text-3xl leading-none font-semibold text-stone-900 tabular-nums">
                      {String(building.buildingNumber).padStart(2, "0")}
                    </p>
                    {building.buildingName && <p className="mt-2 truncate text-sm text-stone-700">{building.buildingName}</p>}
                  </div>
                  <div className="mt-auto flex items-end justify-between gap-2 pt-2">
                    <div className="flex flex-col items-start gap-1.5 text-xs text-stone-500">
                      {building.blockType && (
                        <span className="plaque" title="The block type this block was created from">
                          {building.blockType}
                        </span>
                      )}
                      <span>
                        {building.floors?.length ?? 0} floor{(building.floors?.length ?? 0) === 1 ? "" : "s"}
                      </span>
                    </div>
                    <Elevation floors={building.floors?.length ?? 0} />
                  </div>
                </Link>
                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => handleDelete(building.buildingNumber)}
                    className="absolute top-3 right-3 rounded-md p-1.5 text-stone-400 opacity-0 transition group-hover:opacity-100 hover:bg-rose-50 hover:text-rose-600 focus:opacity-100"
                    aria-label={`Delete block ${building.buildingNumber}`}
                    title="Delete block"
                  >
                    <TrashIcon />
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </main>
    </div>
  );
};

export default Buildings;
