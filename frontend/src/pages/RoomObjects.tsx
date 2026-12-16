import { useEffect, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import Navbar from "../components/Navbar";
import RoomLayoutView from "../components/RoomLayoutView";
import { TYPE_COLORS, TYPE_DISPLAY_NAME, needsRepair, objectLabel } from "../utils/typeColors";
import { EditIcon, EmptyState, PageHeader, PlusIcon, XIcon, LoadingState } from "../components/ui";
import api from "../api/axios";
import { ObjectType, User, Layout } from "../types";

const RoomObjects = () => {
  const { buildingNumber, floorNumber, roomNumber } = useParams<{
    buildingNumber: string;
    floorNumber: string;
    roomNumber: string;
  }>();
  const [loading, setLoading] = useState(true);
  const [objects, setObjects] = useState<ObjectType[]>([]);
  const [user, setUser] = useState<User | null>(null);
  const [layout, setLayout] = useState<Layout | null>(null);
  const navigate = useNavigate();

  useEffect(() => {
    const fetchData = async () => {
      try {
        const userResponse = await api.get("/dashboard");
        setUser(userResponse.data.user);
        const [objectsResponse, layoutResponse] = await Promise.all([
          api.get(`/buildings/${buildingNumber}/floors/${floorNumber}/rooms/${roomNumber}/objects`),
          api.get(`/buildings/${buildingNumber}/floors/${floorNumber}/rooms/${roomNumber}/layout`).catch(() => null)
        ]);
        setObjects(objectsResponse.data);
        if (layoutResponse?.data) {
          setLayout(layoutResponse.data);
        }
      } catch (error) {
        console.error("Error fetching data:", error);
      } finally {
        setLoading(false);
      }
    };
    if (buildingNumber && floorNumber && roomNumber) {
      fetchData();
    }
  }, [buildingNumber, floorNumber, roomNumber]);

  const handleDelete = async (objectNumber: string) => {
    if (!window.confirm(`Delete ${objectLabel(objectNumber)}? Its complaints are archived.`)) return;
    try {
      // Parse objectNumber to get type and number
      const parts = objectNumber.split("-");
      const type = parts[0];
      const number = parts[1];
      
      await api.delete(
        `/buildings/${buildingNumber}/floors/${floorNumber}/rooms/${roomNumber}/objects/${type}/${number}`
      );
      const response = await api.get(
        `/buildings/${buildingNumber}/floors/${floorNumber}/rooms/${roomNumber}/objects`
      );
      setObjects(response.data);
    } catch (error: any) {
      alert(error.response?.data?.message || "Error deleting asset");
    }
  };


  // Group objects by type
  const grouped: Record<string, ObjectType[]> = {
    board: [],
    projector: [],
    ac: [],
    fan: [],
    table: [],
    chair: [],
    tablechair: [],
    door: []
  };
  objects.forEach((obj) => {
    if (grouped[obj.type]) {
      grouped[obj.type].push(obj);
    }
  });

  const isAdmin = user?.role === "admin";
  const roomPath = `/buildings/${buildingNumber}/floors/${floorNumber}/rooms/${roomNumber}`;
  const openObject = (objectNumber: string) => navigate(`${roomPath}/objects/${objectNumber}/complaints`);
  const repairCount = objects.filter((o) => needsRepair(o.status)).length;
  const presentTypes = Object.keys(TYPE_DISPLAY_NAME).filter((t) => grouped[t]?.length);

  return (
    <div className="min-h-screen">
      <Navbar />
      <main className="page">
        <PageHeader
          breadcrumbs={[
            { label: "Blocks", to: "/buildings" },
            { label: `Block ${buildingNumber}`, to: `/buildings/${buildingNumber}/floors` },
            { label: `Floor ${floorNumber}`, to: `/buildings/${buildingNumber}/floors/${floorNumber}/rooms` },
            { label: `Room ${roomNumber}` },
          ]}
          title={`Room ${roomNumber}`}
          subtitle="Click any item on the map or in the list to see its history or report a problem."
          actions={
            isAdmin && (
              <button onClick={() => navigate(`${roomPath}/layout-editor`)} className="btn-secondary">
                <EditIcon /> Edit layout
              </button>
            )
          }
        />

        <div className="mb-6 flex flex-wrap gap-3">
          <span className="badge badge-neutral">{objects.length} items</span>
          {repairCount > 0 ? (
            <span className="badge badge-danger">{repairCount} need{repairCount === 1 ? "s" : ""} repair</span>
          ) : (
            objects.length > 0 && <span className="badge badge-resolved">Everything working</span>
          )}
        </div>

        {layout && layout.layoutType !== "none" && objects.length > 0 && (
          <section className="card mb-8">
            <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <h2 className="section-title">Room map</h2>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-stone-600">
                {presentTypes.map((type) => (
                  <span key={type} className="flex items-center gap-1.5">
                    <span className={`h-3 w-3 rounded border ${TYPE_COLORS[type]}`} />
                    {TYPE_DISPLAY_NAME[type]}
                  </span>
                ))}
                <span className="flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-rose-500" />
                  Needs repair
                </span>
              </div>
            </div>
            <RoomLayoutView layout={layout} objects={objects} onAssetClick={openObject} />
          </section>
        )}

        {loading ? (
          <LoadingState label="Loading this room…" />
        ) : objects.length === 0 ? (
          <EmptyState title="No items in this room yet">
            {isAdmin && (
              <button onClick={() => navigate(`${roomPath}/layout-editor`)} className="btn-primary mt-3">
                <PlusIcon /> Add items
              </button>
            )}
          </EmptyState>
        ) : (
          <section>
            <h2 className="section-title mb-4">All items</h2>
            <div className="space-y-6">
              {presentTypes.map((type) => (
                <div key={type}>
                  <p className="eyebrow mb-2">
                    {TYPE_DISPLAY_NAME[type]} · {grouped[type].length}
                  </p>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-6">
                    {grouped[type].map((obj) => {
                      const broken = needsRepair(obj.status);
                      return (
                        <div key={obj.objectNumber} className="group relative">
                          <button
                            onClick={() => openObject(obj.objectNumber)}
                            className={`flex w-full items-center justify-between gap-2 rounded-md border bg-white px-3 py-2.5 text-left text-sm transition hover:border-stone-300 hover:shadow-sm ${
                              broken ? "border-rose-200" : "border-stone-200"
                            }`}
                          >
                            <span className="font-medium text-stone-800">{objectLabel(obj.objectNumber)}</span>
                            <span
                              className={`h-2 w-2 flex-none rounded-full ${broken ? "bg-rose-500" : "bg-emerald-500"}`}
                              title={broken ? "Needs repair" : "Working"}
                            />
                          </button>
                          {isAdmin && (
                            <button
                              onClick={() => handleDelete(obj.objectNumber)}
                              className="absolute -top-2 -right-2 rounded-full border border-stone-200 bg-white p-1 text-stone-400 opacity-0 shadow-sm transition group-hover:opacity-100 hover:text-rose-600 focus:opacity-100"
                              aria-label={`Delete ${objectLabel(obj.objectNumber)}`}
                              title="Delete item"
                            >
                              <XIcon className="h-3 w-3" />
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}
      </main>
    </div>
  );
};

export default RoomObjects;
