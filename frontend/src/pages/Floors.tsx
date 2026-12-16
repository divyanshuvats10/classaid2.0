import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import Navbar from "../components/Navbar";
import { ChevronRight, EmptyState, PageHeader, PlusIcon, SearchIcon, TrashIcon, XIcon, LoadingState } from "../components/ui";
import api from "../api/axios";
import { Floor, User } from "../types";

const Floors = () => {
  const { buildingNumber } = useParams<{ buildingNumber: string }>();
  const [loading, setLoading] = useState(true);
  const [floors, setFloors] = useState<Floor[]>([]);
  const [user, setUser] = useState<User | null>(null);
  const [showAddForm, setShowAddForm] = useState(false);
  const [newFloorNumber, setNewFloorNumber] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const sortedAndFilteredFloors = useMemo(() => {
    const arr = [...floors].sort((a, b) => {
      const na = Number(a.floorNumber);
      const nb = Number(b.floorNumber);
      if (!isNaN(na) && !isNaN(nb)) return na - nb;
      return String(a.floorNumber).localeCompare(String(b.floorNumber));
    });
    if (!searchQuery) return arr;
    const q = searchQuery.toLowerCase();
    return arr.filter((f) => String(f.floorNumber).toLowerCase().includes(q));
  }, [floors, searchQuery]);

  useEffect(() => {
    const fetchData = async () => {
      try {
        const userResponse = await api.get("/dashboard");
        setUser(userResponse.data.user);
        const floorsResponse = await api.get(`/buildings/${buildingNumber}/floors`);
        setFloors(floorsResponse.data);
      } catch (error) {
        console.error("Error fetching data:", error);
      } finally {
        setLoading(false);
      }
    };
    if (buildingNumber) {
      fetchData();
    }
  }, [buildingNumber]);

  const handleAddFloor = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.post(`/buildings/${buildingNumber}/floors`, { floorNumber: newFloorNumber });
      setNewFloorNumber("");
      setShowAddForm(false);
      const response = await api.get(`/buildings/${buildingNumber}/floors`);
      setFloors(response.data);
    } catch (error: any) {
      alert(error.response?.data?.message || "Error adding floor");
    }
  };

  // Save this block's floors, rooms and layouts as a block type, so blocks
  // with the same architecture can be created from it on the Blocks page
  const handleSaveAsType = async () => {
    const templateName = window.prompt("Name for the new block type (e.g. type-11)");
    if (!templateName?.trim()) return;
    try {
      await api.post(`/buildings/${buildingNumber}/save-as-type`, { templateName: templateName.trim() });
      alert(`Saved block ${buildingNumber} as type "${templateName.trim()}"`);
    } catch (error: any) {
      alert(error.response?.data?.message || "Error saving block type");
    }
  };

  const handleDelete = async (floorNumber: string) => {
    if (!window.confirm(`Delete floor ${floorNumber} and all its rooms? Its complaints are archived.`)) return;
    try {
      await api.delete(`/buildings/${buildingNumber}/floors/${floorNumber}`);
      const response = await api.get(`/buildings/${buildingNumber}/floors`);
      setFloors(response.data);
    } catch (error: any) {
      alert(error.response?.data?.message || "Error deleting floor");
    }
  };

  const isAdmin = user?.role === "admin";

  return (
    <div className="min-h-screen">
      <Navbar />
      <main className="page">
        <PageHeader
          breadcrumbs={[{ label: "Blocks", to: "/buildings" }, { label: `Block ${buildingNumber}` }]}
          title={`Block ${buildingNumber}`}
          subtitle={`${floors.length} floor${floors.length === 1 ? "" : "s"}. Which floor?`}
          actions={
            isAdmin && (
              <>
                <button onClick={handleSaveAsType} className="btn-secondary" title="Save this block's floors, rooms and layouts as a reusable block type">
                  Save as type
                </button>
                <button onClick={() => setShowAddForm(!showAddForm)} className={showAddForm ? "btn-secondary" : "btn-primary"}>
                  {showAddForm ? <><XIcon /> Cancel</> : <><PlusIcon /> Add floor</>}
                </button>
              </>
            )
          }
        />

        {showAddForm && isAdmin && (
          <form onSubmit={handleAddFloor} className="card mb-6 flex flex-wrap items-end gap-4 animate-fade-in-up">
            <div className="field w-48">
              <label htmlFor="f-number">Floor number</label>
              <input id="f-number" type="text" value={newFloorNumber} onChange={(e) => setNewFloorNumber(e.target.value)} required />
            </div>
            <button type="submit" className="btn-primary">Add floor</button>
          </form>
        )}

        {floors.length > 8 && (
          <div className="relative mb-6 max-w-sm">
            <SearchIcon className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-stone-400" />
            <input
              ref={searchInputRef}
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search floors"
              className="pl-9"
              aria-label="Search floors"
            />
          </div>
        )}

        {loading ? (
          <LoadingState label="Loading floors…" />
        ) : sortedAndFilteredFloors.length === 0 ? (
          <EmptyState title={searchQuery ? "No floors match your search" : "No floors yet"}>
            {isAdmin && !searchQuery && "Use “Add floor” to create the first one."}
          </EmptyState>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {sortedAndFilteredFloors.map((floor) => (
              <div key={floor.floorNumber} className="group relative">
                <Link
                  to={`/buildings/${buildingNumber}/floors/${floor.floorNumber}/rooms`}
                  className="card card-interactive flex items-center gap-4 p-5"
                >
                  {/* Lift button: lights up when you hover the floor */}
                  <span className="flex h-12 w-12 flex-none items-center justify-center rounded-full border-2 border-stone-300 bg-stone-50 font-mono text-base font-semibold text-stone-700 shadow-[inset_0_-2px_0_rgb(28_25_23/0.06)] transition group-hover:border-brand-400 group-hover:text-brand-700 group-hover:shadow-[0_0_0_4px_var(--color-brand-100)]">
                    {floor.floorNumber}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="font-display text-base font-semibold text-stone-900">Floor {floor.floorNumber}</p>
                    <p className="text-sm text-stone-500">
                      {floor.rooms.length} room{floor.rooms.length === 1 ? "" : "s"}
                    </p>
                  </div>
                  <ChevronRight className="h-4 w-4 text-stone-400 transition group-hover:translate-x-0.5" />
                </Link>
                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => handleDelete(floor.floorNumber)}
                    className="absolute top-2 right-10 rounded-md p-1.5 text-stone-400 opacity-0 transition group-hover:opacity-100 hover:bg-rose-50 hover:text-rose-600 focus:opacity-100"
                    aria-label={`Delete floor ${floor.floorNumber}`}
                    title="Delete floor"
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

export default Floors;
