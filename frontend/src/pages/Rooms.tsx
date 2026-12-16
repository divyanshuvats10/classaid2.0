import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import Navbar from "../components/Navbar";
import { EmptyState, PageHeader, PlusIcon, SearchIcon, TrashIcon, XIcon, LoadingState } from "../components/ui";
import api from "../api/axios";
import { Room, User, Complaint } from "../types";

const Rooms = () => {
  const { buildingNumber, floorNumber } = useParams<{ buildingNumber: string; floorNumber: string }>();

  const [loading, setLoading] = useState(true);

  const [rooms, setRooms] = useState<Room[]>([]);
  const [user, setUser] = useState<User | null>(null);
  const [complaints, setComplaints] = useState<Complaint[]>([]);
  const [showAddForm, setShowAddForm] = useState(false);
  const [newRoomNumber, setNewRoomNumber] = useState("");
  const [templates, setTemplates] = useState<Array<{ templateName: string }>>([]);
  const [selectedLayout, setSelectedLayout] = useState<string>("none");
  const [searchQuery, setSearchQuery] = useState("");

  const searchInputRef = useRef<HTMLInputElement | null>(null);

  // Sorting + Filtering
  const sortedAndFilteredRooms = useMemo(() => {
    const arr = [...rooms].sort((a, b) => {
      const na = Number(a.roomNumber);
      const nb = Number(b.roomNumber);
      if (!isNaN(na) && !isNaN(nb)) return na - nb;
      return String(a.roomNumber).localeCompare(String(b.roomNumber));
    });

    if (!searchQuery) return arr;

    const q = searchQuery.toLowerCase();
    return arr.filter((r) => String(r.roomNumber).toLowerCase().includes(q));
  }, [rooms, searchQuery]);

  // Fetch data
  useEffect(() => {
    const fetchData = async () => {
      try {
        const userResponse = await api.get("/dashboard");
        setUser(userResponse.data.user);

        const roomsResponse = await api.get(
          `/buildings/${buildingNumber}/floors/${floorNumber}/rooms`
        );
        setRooms(roomsResponse.data);

        // Fetch layout templates
        try {
          const templatesResp = await api.get(`/layout-templates`).catch(() => null);
          if (templatesResp?.data) {
            setTemplates(templatesResp.data);
            setSelectedLayout(
              templatesResp.data.length > 0
                ? templatesResp.data[0].templateName
                : "none"
            );
          }
        } catch (err) {
          console.error("Error fetching templates:", err);
        }

        // Fetch complaints (admin/worker)
        if (
          userResponse.data.user.role === "admin" ||
          userResponse.data.user.role === "worker"
        ) {
          setComplaints(userResponse.data.complaints || []);
        }
      } catch (error) {
        console.error("Error fetching data:", error);
      } finally {
        setLoading(false);
      }
    };

    if (buildingNumber && floorNumber) {
      fetchData();
    }
  }, [buildingNumber, floorNumber]);

  const getComplaintCountForRoom = (roomNumber: string) => {
    return complaints.filter(
      (c) =>
        c.buildingNumber === buildingNumber &&
        c.floorNumber === floorNumber &&
        c.roomNumber === roomNumber &&
        c.status === "pending"
    ).length;
  };

  const handleAddRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const payload: any = { roomNumber: newRoomNumber };

      if (selectedLayout === "none") {
        payload.layoutType = "none";
      } else {
        payload.layoutTemplateName = selectedLayout;
      }

      await api.post(
        `/buildings/${buildingNumber}/floors/${floorNumber}/rooms`,
        payload
      );

      setNewRoomNumber("");
      setSelectedLayout(
        templates.length > 0 ? templates[0].templateName : "none"
      );
      setShowAddForm(false);

      const response = await api.get(
        `/buildings/${buildingNumber}/floors/${floorNumber}/rooms`
      );
      setRooms(response.data);
    } catch (error: any) {
      alert(error.response?.data?.message || "Error adding room");
    }
  };

  const handleDelete = async (roomNumber: string) => {
    if (!window.confirm(`Delete room ${roomNumber}? Its complaints are archived.`)) return;

    try {
      await api.delete(
        `/buildings/${buildingNumber}/floors/${floorNumber}/rooms/${roomNumber}`
      );

      const response = await api.get(
        `/buildings/${buildingNumber}/floors/${floorNumber}/rooms`
      );
      setRooms(response.data);
    } catch (error: any) {
      alert(error.response?.data?.message || "Error deleting room");
    }
  };

  const isAdmin = user?.role === "admin";
  const isStaff = isAdmin || user?.role === "worker";

  return (
    <div className="min-h-screen">
      <Navbar />
      <main className="page">
        <PageHeader
          breadcrumbs={[
            { label: "Blocks", to: "/buildings" },
            { label: `Block ${buildingNumber}`, to: `/buildings/${buildingNumber}/floors` },
            { label: `Floor ${floorNumber}` },
          ]}
          title={`Floor ${floorNumber}`}
          subtitle={`${rooms.length} room${rooms.length === 1 ? "" : "s"} in Block ${buildingNumber}. Open one to see its map and report what’s broken.`}
          actions={
            isAdmin && (
              <button onClick={() => setShowAddForm(!showAddForm)} className={showAddForm ? "btn-secondary" : "btn-primary"}>
                {showAddForm ? <><XIcon /> Cancel</> : <><PlusIcon /> Add room</>}
              </button>
            )
          }
        />

        {showAddForm && isAdmin && (
          <form onSubmit={handleAddRoom} className="card mb-6 flex flex-wrap items-end gap-4 animate-fade-in-up">
            <div className="field w-40">
              <label htmlFor="r-number">Room number</label>
              <input id="r-number" type="text" value={newRoomNumber} onChange={(e) => setNewRoomNumber(e.target.value)} required />
            </div>
            <div className="field w-60">
              <label htmlFor="r-layout">Layout</label>
              <select id="r-layout" value={selectedLayout} onChange={(e) => setSelectedLayout(e.target.value)}>
                {templates.map((t) => (
                  <option key={t.templateName} value={t.templateName}>
                    {t.templateName}
                  </option>
                ))}
                <option value="none">Empty layout</option>
              </select>
            </div>
            <button type="submit" className="btn-primary">Add room</button>
          </form>
        )}

        {rooms.length > 8 && (
          <div className="relative mb-6 max-w-sm">
            <SearchIcon className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-stone-400" />
            <input
              ref={searchInputRef}
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by room number"
              className="pl-9"
              aria-label="Search rooms"
            />
          </div>
        )}

        {loading ? (
          <LoadingState label="Loading rooms…" />
        ) : sortedAndFilteredRooms.length === 0 ? (
          <EmptyState title={searchQuery ? "No rooms match your search" : "No rooms yet"}>
            {isAdmin && !searchQuery && "Use “Add room” to create the first one."}
          </EmptyState>
        ) : (
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
            {sortedAndFilteredRooms.map((room) => {
              const complaintCount = getComplaintCountForRoom(room.roomNumber);
              let assetCount = 0;
              if (room.layout?.assets) {
                Object.values(room.layout.assets).forEach((assets: any) => {
                  if (Array.isArray(assets)) assetCount += assets.length;
                });
              }

              return (
                <div key={room.roomNumber} className="group relative">
                  <Link
                    to={`/buildings/${buildingNumber}/floors/${floorNumber}/rooms/${room.roomNumber}/objects`}
                    className="card card-interactive flex h-full flex-col gap-3 p-5"
                  >
                    {/* Door nameplate */}
                    <span className="self-start rounded-[3px] bg-ink px-2.5 py-1.5 font-mono text-xl leading-none font-semibold tracking-wide text-stone-50 tabular-nums shadow-[inset_0_0_0_1px_rgb(255_255_255/0.08),0_1px_0_rgb(0_0_0/0.2)]">
                      {room.roomNumber}
                    </span>
                    {isStaff && (
                      <div className="mt-auto flex flex-wrap items-center gap-2 pt-1 text-xs text-stone-500">
                        <span>{assetCount} item{assetCount === 1 ? "" : "s"}</span>
                        {complaintCount > 0 && (
                          <span className="badge badge-pending">
                            {complaintCount} waiting
                          </span>
                        )}
                      </div>
                    )}
                  </Link>
                  {isAdmin && (
                    <button
                      type="button"
                      onClick={() => handleDelete(room.roomNumber)}
                      className="absolute top-3 right-3 rounded-md p-1.5 text-stone-400 opacity-0 transition group-hover:opacity-100 hover:bg-rose-50 hover:text-rose-600 focus:opacity-100"
                      aria-label={`Delete room ${room.roomNumber}`}
                      title="Delete room"
                    >
                      <TrashIcon />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
};

export default Rooms;
