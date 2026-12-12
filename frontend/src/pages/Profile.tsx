import { useEffect, useState } from "react";
import { useParams, Link, useNavigate } from "react-router-dom";
import Navbar from "../components/Navbar";
import { ArrowLeft, ChevronRight, ComplaintCard, EmptyState, LoadingState, RoleBadge, complaintPath, formatSubrole } from "../components/ui";
import api from "../api/axios";
import { User, Complaint } from "../types";

const Profile = () => {
  const { registrationNumber } = useParams<{ registrationNumber: string }>();
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [targetUser, setTargetUser] = useState<User | null>(null);
  const [complaints, setComplaints] = useState<Complaint[]>([]);
  const [resolvedComplaints, setResolvedComplaints] = useState<Complaint[]>([]);
  const [activeTab, setActiveTab] = useState<"lodged" | "fixed">("lodged");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const navigate = useNavigate();

  useEffect(() => {
    const fetchData = async () => {
      try {
        setLoading(true);

        // Fetch current user
        const userResponse = await api.get("/dashboard");
        setCurrentUser(userResponse.data.user);

        // Fetch target user profile
        const targetResponse = await api.get(`/users/${registrationNumber}`);
        setTargetUser(targetResponse.data.user);

        // Fetch complaints based on user roles
        if (targetResponse.data.user.role === "admin" || targetResponse.data.user.role === "worker") {
          // For workers/admins, fetch both lodged and resolved complaints
          const [allComplaintsRes, resolvedRes] = await Promise.all([
            api.get("/dashboard"), // This gets complaints where user is involved
            api.get("/complaints/resolved")
          ]);

          // Filter complaints lodged by this user
          const lodgedComplaints = allComplaintsRes.data.complaints.filter(
            (c: Complaint) => c.loggedBy.registrationNumber === registrationNumber
          );

          // Filter complaints resolved by this user
          const fixedComplaints = resolvedRes.data.filter(
            (c: Complaint) => c.resolvedBy?.registrationNumber === registrationNumber
          );

          setComplaints(lodgedComplaints);
          setResolvedComplaints(fixedComplaints);
        } else {
          // For students/teachers, fetch only their lodged complaints
          const complaintsRes = await api.get("/dashboard");
          const userComplaints = complaintsRes.data.complaints.filter(
            (c: Complaint) => c.loggedBy.registrationNumber === registrationNumber
          );
          setComplaints(userComplaints);
        }

      } catch (err: any) {
        console.error("Error fetching profile data:", err);
        setError(err.response?.data?.message || "Failed to load profile");
      } finally {
        setLoading(false);
      }
    };

    if (registrationNumber) {
      fetchData();
    }
  }, [registrationNumber]);



  if (loading) {
    return (
      <div className="min-h-screen">
        <Navbar />
        <LoadingState label="Loading profile…" />
      </div>
    );
  }

  if (error || !targetUser) {
    return (
      <div className="min-h-screen">
        <Navbar />
        <main className="page max-w-xl">
          <div className="empty-state">
            <p className="font-medium text-stone-700">{error || "User not found"}</p>
            <Link to={currentUser?.role === "admin" ? "/admin/users" : "/dashboard"} className="btn-secondary mt-4">
              <ArrowLeft /> Go back
            </Link>
          </div>
        </main>
      </div>
    );
  }

  const isOwnProfile = currentUser?.registration_number === registrationNumber;
  const canViewFixedComplaints = targetUser.role === "admin" || targetUser.role === "worker";
  const showFixedTab = canViewFixedComplaints && (isOwnProfile || currentUser?.role === "admin");
  const list = activeTab === "fixed" && showFixedTab ? resolvedComplaints : complaints;
  const initials = targetUser.name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("");

  return (
    <div className="min-h-screen">
      <Navbar />
      <main className="page">
        {!isOwnProfile && (
          <nav className="breadcrumbs" aria-label="Breadcrumb">
            <Link to="/admin/users">Users</Link>
            <ChevronRight className="h-3.5 w-3.5 text-stone-400" />
            <span className="text-stone-700">{targetUser.name}</span>
          </nav>
        )}

        <div className="card mb-8 flex flex-col gap-6 sm:flex-row sm:items-center">
          <span className="flex h-16 w-16 flex-none items-center justify-center rounded-md bg-ink font-mono text-xl font-semibold text-stone-50">
            {initials}
          </span>
          <div className="min-w-0 flex-1">
            <h1 className="page-title">{targetUser.name}</h1>
            <div className="mt-2 flex flex-wrap items-center gap-2 text-sm text-stone-500">
              <RoleBadge role={targetUser.role} />
              {targetUser.subrole && <span className="badge badge-neutral">{formatSubrole(targetUser.subrole)}</span>}
              <span className="plaque" title="Registration number">{targetUser.registration_number}</span>
            </div>
          </div>
          <dl className="flex gap-8 sm:text-right">
            <div>
              <dt className="stat-label">Reported</dt>
              <dd className="font-display text-3xl font-semibold tabular-nums">{complaints.length}</dd>
            </div>
            {showFixedTab && (
              <div>
                <dt className="stat-label">Fixed</dt>
                <dd className="font-display text-3xl font-semibold tabular-nums">{resolvedComplaints.length}</dd>
              </div>
            )}
          </dl>
        </div>

        <div className="tabs mb-6" role="tablist">
          <button role="tab" className="tab" aria-selected={activeTab === "lodged"} onClick={() => setActiveTab("lodged")}>
            Reported <span className="text-stone-400">({complaints.length})</span>
          </button>
          {showFixedTab && (
            <button role="tab" className="tab" aria-selected={activeTab === "fixed"} onClick={() => setActiveTab("fixed")}>
              Fixed <span className="text-stone-400">({resolvedComplaints.length})</span>
            </button>
          )}
        </div>

        {list.length === 0 ? (
          <EmptyState title={activeTab === "fixed" ? "Nothing fixed yet" : "Nothing reported yet"}>
            {activeTab === "fixed" ? "Closed tickets will pile up here." : "Reports show up here once they’re filed."}
          </EmptyState>
        ) : (
          <div className="grid-construct">
            {list.map((complaint) => (
              <ComplaintCard
                key={complaint._id}
                complaint={complaint}
                user={currentUser}
                onOpen={() => navigate(complaintPath(complaint))}
                showHistory={activeTab !== "fixed"}
              />
            ))}
          </div>
        )}
      </main>
    </div>
  );
};

export default Profile;
