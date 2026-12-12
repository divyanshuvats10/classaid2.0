import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import Navbar from "../components/Navbar";
import { EditIcon, LoadingState, PageHeader, PlusIcon, RoleBadge, SearchIcon, formatSubrole } from "../components/ui";
import api from "../api/axios";
import { User } from "../types";

const AdminDashboard = () => {
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [editingWorker, setEditingWorker] = useState<User | null>(null);
  const [editingSubrole, setEditingSubrole] = useState("");
  const navigate = useNavigate();

  const workerSubroles = ["carpenter", "electrician", "ac_technician"];
  const [roleFilter, setRoleFilter] = useState<"all" | User["role"]>("all");
  const [query, setQuery] = useState("");

  useEffect(() => {
    const fetchData = async () => {
      try {
        setLoading(true);
        const userResponse = await api.get("/dashboard");
        
        // Check if user is admin
        if (userResponse.data.user.role !== "admin") {
          navigate("/dashboard");
          return;
        }

        const usersResponse = await api.get("/users");
        setUsers(usersResponse.data);
      } catch (error) {
        console.error("Error fetching data:", error);
        navigate("/dashboard");
      } finally {
        setLoading(false);
      }
    };
    fetchData();
  }, [navigate]);

  const handleEditWorker = (worker: User) => {
    setEditingWorker(worker);
    setEditingSubrole(worker.subrole || "");
  };

  const handleSaveSubrole = async () => {
    if (!editingWorker) return;
    try {
      await api.patch(`/users/${editingWorker.registration_number}/subrole`, {
        subrole: editingSubrole || null
      });
      const updatedUsers = users.map((u) =>
        u.registration_number === editingWorker.registration_number ? { ...u, subrole: editingSubrole || undefined } : u
      );
      setUsers(updatedUsers);
      setEditingWorker(null);
      setEditingSubrole("");
    } catch (error) {
      console.error("Error updating subrole:", error);
      alert("Failed to update subrole");
    }
  };

  const groupedUsers = {
    admin: users.filter((u) => u.role === "admin"),
    worker: users.filter((u) => u.role === "worker"),
    teacher: users.filter((u) => u.role === "teacher"),
    student: users.filter((u) => u.role === "student")
  };

  if (loading) {
    return (
      <div className="min-h-screen">
        <Navbar />
        <LoadingState label="Loading users…" />
      </div>
    );
  }

  const roleTabs = [
    ["all", "All", users.length],
    ["admin", "Admins", groupedUsers.admin.length],
    ["worker", "Workers", groupedUsers.worker.length],
    ["teacher", "Teachers", groupedUsers.teacher.length],
    ["student", "Students", groupedUsers.student.length],
  ] as const;
  const q = query.trim().toLowerCase();
  const visibleUsers = users.filter(
    (u) =>
      (roleFilter === "all" || u.role === roleFilter) &&
      (!q || u.name.toLowerCase().includes(q) || u.registration_number.toLowerCase().includes(q))
  );

  return (
    <div className="min-h-screen">
      <Navbar />
      <main className="page">
        <PageHeader
          title="Users"
          subtitle={`${users.length} account${users.length === 1 ? "" : "s"}. Open a profile to see what someone has reported or fixed.`}
          actions={
            // Worker and admin accounts can only be created here, by an admin
            <Link to="/register" className="btn-primary">
              <PlusIcon /> Add user
            </Link>
          }
        />

        <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="segmented" role="group" aria-label="Filter by role">
            {roleTabs.map(([value, label, count]) => (
              <button key={value} aria-pressed={roleFilter === value} onClick={() => setRoleFilter(value)}>
                {label} <span className="text-stone-400 tabular-nums">{count}</span>
              </button>
            ))}
          </div>
          <div className="relative w-full lg:w-72">
            <SearchIcon className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-stone-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search name or registration"
              className="pl-9"
              aria-label="Search users"
            />
          </div>
        </div>

        <div className="overflow-hidden rounded-md border border-stone-200 bg-white shadow-xs">
          {visibleUsers.length === 0 ? (
            <div className="px-6 py-12 text-center text-sm text-stone-500">No users match.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="table">
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>Registration</th>
                    <th>Role</th>
                    <th>Specialization</th>
                    <th className="text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {visibleUsers.map((u) => (
                    <tr key={u.registration_number}>
                      <td>
                        <div className="flex items-center gap-3">
                          <span className="flex h-8 w-8 flex-none items-center justify-center rounded-full bg-stone-100 text-xs font-semibold text-stone-600">
                            {u.name
                              .split(/\s+/)
                              .filter(Boolean)
                              .slice(0, 2)
                              .map((w) => w[0]!.toUpperCase())
                              .join("")}
                          </span>
                          <span className="font-medium text-stone-900">{u.name}</span>
                        </div>
                      </td>
                      <td className="tabular-nums">{u.registration_number}</td>
                      <td><RoleBadge role={u.role} /></td>
                      <td>{u.role === "worker" ? formatSubrole(u.subrole) || <span className="text-stone-400">None</span> : <span className="text-stone-300">—</span>}</td>
                      <td>
                        <div className="flex justify-end gap-2">
                          {u.role === "worker" && (
                            <button onClick={() => handleEditWorker(u)} className="btn-ghost btn-sm">
                              <EditIcon className="h-3.5 w-3.5" /> Specialization
                            </button>
                          )}
                          <button onClick={() => navigate(`/profile/${u.registration_number}`)} className="btn-secondary btn-sm">
                            View profile
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {editingWorker && (
          <div
            className="modal-backdrop"
            onClick={() => {
              setEditingWorker(null);
              setEditingSubrole("");
            }}
          >
            <div className="modal animate-fade-in-up" role="dialog" aria-modal="true" aria-labelledby="subrole-title" onClick={(e) => e.stopPropagation()}>
              <h3 id="subrole-title" className="text-lg font-semibold">Specialization</h3>
              <p className="mt-1 text-sm text-stone-500">
                {editingWorker.name} will see pending issues matching this trade under “Suggested for you”.
              </p>
              <div className="field mt-5">
                <label htmlFor="subrole">Trade</label>
                <select id="subrole" value={editingSubrole} onChange={(e) => setEditingSubrole(e.target.value)}>
                  <option value="">None</option>
                  {workerSubroles.map((subrole) => (
                    <option key={subrole} value={subrole}>
                      {formatSubrole(subrole)}
                    </option>
                  ))}
                </select>
              </div>
              <div className="mt-6 flex justify-end gap-2">
                <button
                  onClick={() => {
                    setEditingWorker(null);
                    setEditingSubrole("");
                  }}
                  className="btn-secondary"
                >
                  Cancel
                </button>
                <button onClick={handleSaveSubrole} className="btn-primary">
                  Save
                </button>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
};

export default AdminDashboard;
