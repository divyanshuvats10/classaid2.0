import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import Navbar from "../components/Navbar";
import {
  CheckIcon,
  ComplaintCard,
  EmptyState,
  LoadingState,
  PageHeader,
  PlusIcon,
  RoleBadge,
  XIcon,
  complaintPath,
  formatSubrole,
} from "../components/ui";
import api from "../api/axios";
import { User, Complaint } from "../types";

const PAGE_SIZE = 24;

// "Showing 24 of 241 · Show more"
const ShowMore = ({ shown, total, onMore }: { shown: number; total: number; onMore: () => void }) =>
  total > shown ? (
    <div className="mt-6 flex flex-col items-center gap-2">
      <p className="font-mono text-xs text-stone-500">
        Showing {shown} of {total}
      </p>
      <button className="btn-secondary" onClick={onMore}>
        Show {Math.min(PAGE_SIZE, total - shown)} more
      </button>
    </div>
  ) : null;

// "Good morning" etc. by the local clock
const greeting = () => {
  const h = new Date().getHours();
  return h < 5 ? "Working late" : h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
};

const Dashboard = () => {
  const [loading, setLoading] = useState(true);
  const [user, setUser] = useState<User | null>(null);
  const [complaints, setComplaints] = useState<Complaint[]>([]);
  const [filter, setFilter] = useState<"all" | "pending" | "looking" | "resolved">("all");
  const [blockFilter, setBlockFilter] = useState("");
  const [floorFilter, setFloorFilter] = useState("");
  const [roomFilter, setRoomFilter] = useState("");
  const [activeTab, setActiveTab] = useState<"current" | "history">("current");
  const [resolvedComplaints, setResolvedComplaints] = useState<Complaint[]>([]);
  const [historyFilter, setHistoryFilter] = useState<"today" | "week" | "month" | "all" | "custom">("all");
  const [customStartDate, setCustomStartDate] = useState("");
  const [customEndDate, setCustomEndDate] = useState("");
  // Long lists render a page at a time; any filter change starts again at the top
  const [shown, setShown] = useState(PAGE_SIZE);
  useEffect(() => {
    setShown(PAGE_SIZE);
  }, [filter, blockFilter, floorFilter, roomFilter, activeTab, historyFilter, customStartDate, customEndDate]);

  const navigate = useNavigate();

  useEffect(() => {
    const fetchData = async () => {
      try {
        const response = await api.get("/dashboard");
        setUser(response.data.user);
        setComplaints(response.data.complaints);
      } catch (error) {
        console.error("Error fetching dashboard data:", error);
      } finally {
        setLoading(false);
      }
    };
    fetchData();
  }, []);

  const getRoleOrder = (role: string): number => {
    switch (role) {
      case "admin": return 1;
      case "worker": return 2;
      case "teacher": return 3;
      case "student": return 4;
      default: return 5;
    }
  };

  // Subrole asset type mappings
  const getSubroleAssets = (subrole: string): string[] => {
    switch (subrole) {
      case "carpenter":
        return ["board", "table", "chair", "tablechair", "door"];
      case "electrician":
        return ["projector", "fan"];
      case "ac_technician":
        return ["ac"];
      default:
        return [];
    }
  };

  // Get "For You" complaints for workers
  const getForYouComplaints = () => {
    if (user?.role !== "worker" || !user?.subrole) return [];
    const assetTypes = getSubroleAssets(user.subrole);
    return complaints.filter((c) => {
      if (c.status !== "pending") return false;
      return assetTypes.some((asset) => c.objectNumber.toLowerCase().startsWith(asset.toLowerCase()));
    });
  };

  const getFilteredByLocation = (complaints: Complaint[]): Complaint[] => {
    return complaints.filter((c) => {
      if (blockFilter && c.buildingNumber !== blockFilter) return false;
      if (floorFilter && c.floorNumber !== floorFilter) return false;
      if (roomFilter && c.roomNumber !== roomFilter) return false;
      return true;
    });
  };

  const getSortedComplaints = () => {
    let result: Complaint[] = [];
    const pending = complaints.filter((c) => c.status === "pending");
    const looking = complaints.filter((c) => c.status === "looking");
    const resolved = complaints.filter((c) => c.status === "resolved");

    // Sort pending by role order (admin first, worker second, teacher third, student fourth)
    // Within each role, sort by date logged (older first = most at top)
    pending.sort((a, b) => {
      const roleA = a.loggedBy?.role || "student";
      const roleB = b.loggedBy?.role || "student";
      const roleCompare = getRoleOrder(roleA) - getRoleOrder(roleB);
      if (roleCompare !== 0) return roleCompare;
      // If same role, older complaints first
      return new Date(a.dateLogged).getTime() - new Date(b.dateLogged).getTime();
    });

    // Sort looking by date marked (newer first)
    looking.sort((a, b) => {
      const dateA = a.lookingInto?.dateMarked ? new Date(a.lookingInto.dateMarked).getTime() : 0;
      const dateB = b.lookingInto?.dateMarked ? new Date(b.lookingInto.dateMarked).getTime() : 0;
      return dateB - dateA; // Newer first
    });

    // Sort resolved by resolution date (older first)
    resolved.sort((a, b) => {
      const dateA = a.dateResolved ? new Date(a.dateResolved).getTime() : 0;
      const dateB = b.dateResolved ? new Date(b.dateResolved).getTime() : 0;
      return dateA - dateB;
    });

    if (filter === "all") {
      result = [...pending, ...looking, ...resolved];
    } else if (filter === "pending") {
      result = pending;
    } else if (filter === "looking") {
      result = looking;
    } else if (filter === "resolved") {
      result = resolved;
    }
    
    // Apply location filters for admins and workers
    if (user?.role === "admin" || user?.role === "worker") {
      result = getFilteredByLocation(result);
    }
    
    return result;
  };

  const filteredComplaints = getSortedComplaints();



  // Reload complaints, e.g. after a refused action, since someone else may have changed them
  const refreshComplaints = async () => {
    try {
      const response = await api.get("/dashboard");
      setComplaints(response.data.complaints);
    } catch (error) {
      console.error("Error refreshing complaints:", error);
    }
  };

  const handleMarkAsLooking = async (complaintId: string) => {
    try {
      await api.patch(`/complaints/${complaintId}/looking`);
      // Refresh complaints
      const response = await api.get("/dashboard");
      setComplaints(response.data.complaints);
    } catch (error: any) {
      console.error("Error marking complaint as looking into it:", error);
      alert(error.response?.data?.message || "Failed to mark complaint");
      await refreshComplaints();
    }
  };

  const handleResolve = async (complaintId: string) => {
    try {
      const remark = window.prompt("Enter remark for resolution (optional)");
      if (remark === null) return; // user cancelled
      await api.patch(`/complaints/${complaintId}/resolve`, { remark });
      // Refresh complaints
      const response = await api.get("/dashboard");
      setComplaints(response.data.complaints);
    } catch (error: any) {
      console.error("Error resolving complaint:", error);
      alert(error.response?.data?.message || "Failed to resolve complaint");
      await refreshComplaints();
    }
  };

  const handleRevertToPending = async (complaintId: string) => {
    try {
      await api.patch(`/complaints/${complaintId}/revert-pending`);
      // Refresh complaints
      const response = await api.get("/dashboard");
      setComplaints(response.data.complaints);
    } catch (error: any) {
      console.error("Error reverting complaint to pending:", error);
      alert(error.response?.data?.message || "Failed to revert complaint");
      await refreshComplaints();
    }
  };

  const handleLike = async (complaintId: string) => {
    try {
      await api.post(`/complaints/${complaintId}/like`);
      // Refresh complaints
      const response = await api.get("/dashboard");
      setComplaints(response.data.complaints);
    } catch (error: any) {
      console.error("Error updating like status:", error);
      alert(error.response?.data?.message || "Failed to update like status");
      await refreshComplaints();
    }
  };



  const canResolveComplaint = (complaint: Complaint, user: User | null) => {
    if (!user) return false;

    // Admins can resolve any complaint
    if (user.role === "admin") {
      return complaint.status === "pending" || complaint.status === "looking";
    }

    // Workers can only resolve complaints they're currently looking into
    if (user.role === "worker") {
      return complaint.status === "looking" &&
             complaint.lookingInto?.registrationNumber === user.registration_number;
    }

    return false;
  };

  // Fetch resolved complaints for history
  const fetchResolvedComplaints = async () => {
    try {
      const response = await api.get("/complaints/resolved");
      setResolvedComplaints(response.data);
    } catch (error) {
      console.error("Error fetching resolved complaints:", error);
    }
  };

  // Get filtered history complaints based on current filter
  const getFilteredHistoryComplaints = () => {
    if (!user) return [];

    // Filter complaints resolved by current user
    let userResolvedComplaints = resolvedComplaints.filter(
      (complaint) => complaint.resolvedBy?.registrationNumber === user.registration_number
    );

    const now = new Date();
    let startDate: Date;

    switch (historyFilter) {
      case "today":
        startDate = new Date(now.getFullYear(), now.getMonth(), now.getDate());
        break;
      case "week":
        startDate = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
        break;
      case "month":
        startDate = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
        break;
      case "custom":
        if (customStartDate && customEndDate) {
          const start = new Date(customStartDate);
          const end = new Date(customEndDate);
          end.setHours(23, 59, 59, 999); // End of day
          return userResolvedComplaints.filter(complaint => {
            const resolvedDate = new Date(complaint.dateResolved!);
            return resolvedDate >= start && resolvedDate <= end;
          });
        }
        return userResolvedComplaints;
      case "all":
      default:
        return userResolvedComplaints;
    }

    return userResolvedComplaints.filter(complaint => {
      const resolvedDate = new Date(complaint.dateResolved!);
      return resolvedDate >= startDate;
    });
  };

  useEffect(() => {
    if (user && (user.role === "admin" || user.role === "worker") && activeTab === "history") {
      fetchResolvedComplaints();
    }
  }, [user, activeTab]);

  const isStaff = user?.role === "admin" || user?.role === "worker";
  const openDetails = (c: Complaint) => navigate(complaintPath(c));
  const myTasks = complaints.filter(
    (c) => c.status === "looking" && c.lookingInto?.registrationNumber === user?.registration_number
  );
  const forYou = getForYouComplaints();
  const historyComplaints = getFilteredHistoryComplaints();
  const counts = {
    pending: complaints.filter((c) => c.status === "pending").length,
    looking: complaints.filter((c) => c.status === "looking").length,
    resolved: complaints.filter((c) => c.status === "resolved").length,
  };

  // Buttons on a complaint card, depending on the user's role and the complaint's state
  const staffActions = (complaint: Complaint) => (
    <>
      {isStaff && complaint.status === "pending" && (
        <button className="btn-primary btn-sm" onClick={() => handleMarkAsLooking(complaint._id)}>
          Start work
        </button>
      )}
      {canResolveComplaint(complaint, user) && (
        <button className="btn-success btn-sm" onClick={() => handleResolve(complaint._id)}>
          <CheckIcon className="h-3.5 w-3.5" /> Mark fixed
        </button>
      )}
    </>
  );

  // Complaints for the main list; for workers with a specialization, "Your tasks"
  // and "Suggested for you" are shown above, so they are left out here
  let displayComplaints = filteredComplaints;
  if (user?.role === "worker" && user?.subrole) {
    const shownAbove = new Set([...forYou, ...myTasks].map((c) => c._id));
    displayComplaints = filteredComplaints.filter((c) => !shownAbove.has(c._id));
  }
  const hasLocationFilters = blockFilter || floorFilter || roomFilter;

  return (
    <div className="min-h-screen">
      <Navbar />
      <main className="page">
        <PageHeader
          title={user ? `${greeting()}, ${user.name.split(" ")[0]}` : "Dashboard"}
          subtitle={
            user && (
              <span className="inline-flex flex-wrap items-center gap-2">
                <RoleBadge role={user.role} />
                {user.subrole && <span className="badge badge-neutral">{formatSubrole(user.subrole)}</span>}
                <span>
                  {isStaff
                    ? counts.pending > 0
                      ? `${counts.pending} ${counts.pending === 1 ? "ticket is" : "tickets are"} waiting for someone to pick ${counts.pending === 1 ? "it" : "them"} up.`
                      : "Nothing is waiting to be picked up. Nice."
                    : "Here's where your reports stand. Spotted something new? Find the room under Blocks."}
                </span>
              </span>
            )
          }
          actions={
            !isStaff && (
              <Link to="/buildings" className="btn-primary">
                <PlusIcon /> Report an issue
              </Link>
            )
          }
        />

        {/* Summary */}
        <div className="mb-8 grid grid-cols-2 gap-4 lg:grid-cols-4">
          <div className="stat">
            <p className="stat-label flex items-center gap-2"><span className="h-2 w-2 rounded-[2px] bg-amber-400" />Pending</p>
            <p className="stat-value">{counts.pending}</p>
          </div>
          <div className="stat">
            <p className="stat-label flex items-center gap-2"><span className="h-2 w-2 rounded-[2px] bg-sky-400" />In progress</p>
            <p className="stat-value">{counts.looking}</p>
          </div>
          <div className="stat">
            <p className="stat-label flex items-center gap-2"><span className="h-2 w-2 rounded-[2px] bg-emerald-400" />Resolved</p>
            <p className="stat-value">{counts.resolved}</p>
          </div>
          <div className="stat border-ink bg-ink">
            <p className="stat-label flex items-center gap-2 text-stone-400"><span className="h-2 w-2 rounded-[2px] bg-brand-500" />{isStaff ? "On your plate" : "Reported in total"}</p>
            <p className="stat-value text-stone-50">{isStaff ? myTasks.length : complaints.length}</p>
          </div>
        </div>

        {isStaff && (
          <div className="tabs mb-6" role="tablist">
            <button role="tab" className="tab" aria-selected={activeTab === "current"} onClick={() => setActiveTab("current")}>
              Current tasks
            </button>
            <button role="tab" className="tab" aria-selected={activeTab === "history"} onClick={() => setActiveTab("history")}>
              My history
            </button>
          </div>
        )}

        {activeTab === "current" && (
          <div className="space-y-10">
            {isStaff && myTasks.length > 0 && (
              <section>
                <div className="mb-4">
                  <h2 className="section-title">On your plate <span className="font-normal text-stone-400">({myTasks.length})</span></h2>
                  <p className="text-sm text-stone-500">Tickets you've started. Release one if you can't finish it.</p>
                </div>
                <div className="grid-construct">
                  {myTasks.map((complaint) => (
                    <ComplaintCard
                      key={complaint._id}
                      complaint={complaint}
                      user={user}
                      onOpen={() => openDetails(complaint)}
                      onLike={handleLike}
                      actions={
                        <>
                          <button className="btn-secondary btn-sm" onClick={() => handleRevertToPending(complaint._id)}>
                            Release
                          </button>
                          <button className="btn-success btn-sm" onClick={() => handleResolve(complaint._id)}>
                            <CheckIcon className="h-3.5 w-3.5" /> Mark fixed
                          </button>
                        </>
                      }
                    />
                  ))}
                </div>
              </section>
            )}

            {user?.role === "worker" && user?.subrole && forYou.length > 0 && (
              <section>
                <div className="mb-4">
                  <h2 className="section-title">In your trade <span className="font-normal text-stone-400">({forYou.length})</span></h2>
                  <p className="text-sm text-stone-500">Waiting tickets that match what you do.</p>
                </div>
                <div className="grid-construct">
                  {forYou.map((complaint) => (
                    <ComplaintCard
                      key={complaint._id}
                      complaint={complaint}
                      user={user}
                      onOpen={() => openDetails(complaint)}
                      onLike={handleLike}
                      actions={staffActions(complaint)}
                    />
                  ))}
                </div>
              </section>
            )}

            <section>
              <div className="mb-4 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
                <div>
                  <h2 className="section-title">
                    {isStaff ? (user?.role === "worker" && user?.subrole ? "All other complaints" : "All complaints") : "Your complaints"}
                  </h2>
                  <p className="text-sm text-stone-500">
                    {isStaff ? "Waiting tickets first: staff reports, then teachers, then students; oldest first within each." : "Everything you've reported."}
                  </p>
                </div>
                <div className="segmented" role="group" aria-label="Filter by status">
                  {([
                    ["all", "All"],
                    ["pending", "Pending"],
                    ["looking", "In progress"],
                    ["resolved", "Resolved"],
                  ] as const).map(([value, label]) => (
                    <button key={value} aria-pressed={filter === value} onClick={() => setFilter(value)}>
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              {isStaff && (
                <div className="mb-5 flex flex-wrap items-end gap-3 rounded-md border border-stone-200 bg-white p-4">
                  <div className="field w-28">
                    <label htmlFor="f-block">Block</label>
                    <input id="f-block" placeholder="Any" value={blockFilter} onChange={(e) => setBlockFilter(e.target.value)} />
                  </div>
                  <div className="field w-28">
                    <label htmlFor="f-floor">Floor</label>
                    <input id="f-floor" placeholder="Any" value={floorFilter} onChange={(e) => setFloorFilter(e.target.value)} />
                  </div>
                  <div className="field w-28">
                    <label htmlFor="f-room">Room</label>
                    <input id="f-room" placeholder="Any" value={roomFilter} onChange={(e) => setRoomFilter(e.target.value)} />
                  </div>
                  {hasLocationFilters && (
                    <button
                      className="btn-ghost"
                      onClick={() => {
                        setBlockFilter("");
                        setFloorFilter("");
                        setRoomFilter("");
                      }}
                    >
                      <XIcon className="h-3.5 w-3.5" /> Clear filters
                    </button>
                  )}
                </div>
              )}

              {loading ? (
                <LoadingState label="Loading tickets…" />
              ) : displayComplaints.length === 0 ? (
                <EmptyState
                  title={
                    hasLocationFilters
                      ? "Nothing matches that block, floor or room"
                      : isStaff
                        ? "Nothing broken right now"
                        : filter === "all"
                          ? "You haven't reported anything yet"
                          : "Nothing in this list"
                  }
                >
                  {hasLocationFilters
                    ? "Try clearing a filter."
                    : isStaff
                      ? "Enjoy it while it lasts."
                      : filter === "all" && "Wobbly fan? Dead projector? Open the room from Blocks and tap the thing that's broken."}
                </EmptyState>
              ) : (
                <>
                <div className="grid-construct">
                  {displayComplaints.slice(0, shown).map((complaint) => (
                    <ComplaintCard
                      key={complaint._id}
                      complaint={complaint}
                      user={user}
                      onOpen={() => openDetails(complaint)}
                      onLike={handleLike}
                      actions={staffActions(complaint)}
                    />
                  ))}
                </div>
                <ShowMore shown={shown} total={displayComplaints.length} onMore={() => setShown((n) => n + PAGE_SIZE)} />
                </>
              )}
            </section>
          </div>
        )}

        {activeTab === "history" && isStaff && (
          <section>
            <div className="mb-4 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
              <div>
                <h2 className="section-title">
                  Work you've closed <span className="font-normal text-stone-400">({historyComplaints.length})</span>
                </h2>
                <p className="text-sm text-stone-500">Complaints closed by you in the selected period.</p>
              </div>
              <div className="segmented" role="group" aria-label="Time period">
                {([
                  ["today", "Today"],
                  ["week", "Past week"],
                  ["month", "Past month"],
                  ["all", "All time"],
                  ["custom", "Custom"],
                ] as const).map(([value, label]) => (
                  <button key={value} aria-pressed={historyFilter === value} onClick={() => setHistoryFilter(value)}>
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {historyFilter === "custom" && (
              <div className="mb-5 flex flex-wrap items-end gap-3 rounded-md border border-stone-200 bg-white p-4">
                <div className="field w-44">
                  <label htmlFor="h-start">From</label>
                  <input id="h-start" type="date" value={customStartDate} onChange={(e) => setCustomStartDate(e.target.value)} />
                </div>
                <div className="field w-44">
                  <label htmlFor="h-end">To</label>
                  <input id="h-end" type="date" value={customEndDate} onChange={(e) => setCustomEndDate(e.target.value)} />
                </div>
              </div>
            )}

            {historyComplaints.length === 0 ? (
              <EmptyState title="Nothing closed in this period">Pick a longer stretch of time above.</EmptyState>
            ) : (
              <>
              <div className="grid-construct">
                {historyComplaints.slice(0, shown).map((complaint) => (
                  <ComplaintCard
                    key={complaint._id}
                    complaint={complaint}
                    user={user}
                    onOpen={() => openDetails(complaint)}
                    showHistory={false}
                  />
                ))}
              </div>
              <ShowMore shown={shown} total={historyComplaints.length} onMore={() => setShown((n) => n + PAGE_SIZE)} />
              </>
            )}
          </section>
        )}
      </main>
    </div>
  );
};

export default Dashboard;
