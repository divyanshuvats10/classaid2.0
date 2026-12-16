import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import Navbar from "../components/Navbar";
import { CheckIcon, EmptyState, LikeButton, Location, PageHeader, PlusIcon, StatusBadge, formatDate, ticketNo, LoadingState } from "../components/ui";
import { objectLabel } from "../utils/typeColors";
import api from "../api/axios";
import { Complaint, User } from "../types";

const ComplaintHistory = () => {
  const { buildingNumber, floorNumber, roomNumber, objectNumber } = useParams<{
    buildingNumber: string;
    floorNumber: string;
    roomNumber: string;
    objectNumber: string;
  }>();
  const [loading, setLoading] = useState(true);
  const [complaints, setComplaints] = useState<Complaint[]>([]);
  const [user, setUser] = useState<User | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [complaintText, setComplaintText] = useState("");

  useEffect(() => {
    const fetchData = async () => {
      try {
        const userResponse = await api.get("/dashboard");
        setUser(userResponse.data.user);
        const complaintsResponse = await api.get(
          `/buildings/${buildingNumber}/floors/${floorNumber}/rooms/${roomNumber}/objects/${objectNumber}/complaints`
        );
        setComplaints(complaintsResponse.data);
      } catch (error) {
        console.error("Error fetching data:", error);
      } finally {
        setLoading(false);
      }
    };
    if (buildingNumber && floorNumber && roomNumber && objectNumber) {
      fetchData();
    }
  }, [buildingNumber, floorNumber, roomNumber, objectNumber]);

  const handleSubmitComplaint = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.post("/complaints", {
        objectNumber,
        buildingNumber,
        floorNumber,
        roomNumber,
        text: complaintText,
      });
      setComplaintText("");
      setShowForm(false);
      const response = await api.get(
        `/buildings/${buildingNumber}/floors/${floorNumber}/rooms/${roomNumber}/objects/${objectNumber}/complaints`
      );
      setComplaints(response.data);
    } catch (error: any) {
      alert(error.response?.data?.message || "Error submitting complaint");
    }
  };

  const handleResolve = async (complaintId: string) => {
    try {
      const remark = window.prompt("Enter remark for resolution (optional)");
      if (remark === null) return; // user cancelled
      await api.patch(`/complaints/${complaintId}/resolve`, { remark });
      const response = await api.get(
        `/buildings/${buildingNumber}/floors/${floorNumber}/rooms/${roomNumber}/objects/${objectNumber}/complaints`
      );
      setComplaints(response.data);
    } catch (error: any) {
      alert(error.response?.data?.message || "Error resolving complaint");
      const response = await api.get(
        `/buildings/${buildingNumber}/floors/${floorNumber}/rooms/${roomNumber}/objects/${objectNumber}/complaints`
      ).catch(() => null);
      if (response) setComplaints(response.data);
    }
  };

  const handleLike = async (complaintId: string) => {
    try {
      await api.post(`/complaints/${complaintId}/like`);
      const response = await api.get(
        `/buildings/${buildingNumber}/floors/${floorNumber}/rooms/${roomNumber}/objects/${objectNumber}/complaints`
      );
      setComplaints(response.data);
    } catch (error: any) {
      alert(error.response?.data?.message || "Error updating like status");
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


  const roomPath = `/buildings/${buildingNumber}/floors/${floorNumber}/rooms/${roomNumber}`;
  const itemName = objectLabel(objectNumber || "");
  const openCount = complaints.filter((c) => c.status !== "resolved").length;

  // Reported -> In progress -> Resolved, with who and when
  const steps = (c: Complaint) => [
    { label: "Reported", who: c.loggedBy.name, when: c.dateLogged, done: true },
    {
      label: "In progress",
      who: c.lookingInto?.name,
      when: c.lookingInto?.dateMarked,
      done: c.status === "looking" || c.status === "resolved",
    },
    { label: "Fixed", who: c.resolvedBy?.name, when: c.dateResolved, done: c.status === "resolved" },
  ];

  return (
    <div className="min-h-screen">
      <Navbar />
      <main className="page max-w-4xl">
        <PageHeader
          breadcrumbs={[
            { label: "Blocks", to: "/buildings" },
            { label: `Block ${buildingNumber}`, to: `/buildings/${buildingNumber}/floors` },
            { label: `Floor ${floorNumber}`, to: `/buildings/${buildingNumber}/floors/${floorNumber}/rooms` },
            { label: `Room ${roomNumber}`, to: `${roomPath}/objects` },
            { label: itemName },
          ]}
          title={itemName}
          subtitle={
            <>
              <Location b={buildingNumber!} f={floorNumber} r={roomNumber} />
              {openCount > 0 && <span className="badge badge-danger ml-2">{openCount} open</span>}
            </>
          }
          actions={
            user && !showForm && (
              <button onClick={() => setShowForm(true)} className="btn-primary">
                <PlusIcon /> Report a problem
              </button>
            )
          }
        />

        {showForm && user && (
          <form onSubmit={handleSubmitComplaint} className="card mb-8 animate-fade-in-up">
            <h2 className="section-title">Report a problem with {itemName}</h2>
            <p className="mt-1 text-sm text-stone-500">
              Say what's wrong and when it happens. If the same problem is already listed below, press “Me too” on it instead.
            </p>
            <div className="field mt-4">
              <label htmlFor="complaint-text" className="sr-only">Description</label>
              <textarea
                id="complaint-text"
                value={complaintText}
                onChange={(e) => setComplaintText(e.target.value)}
                rows={4}
                placeholder="e.g. The fan makes a loud rattling noise at high speed."
                autoFocus
                required
              />
            </div>
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                className="btn-secondary"
                onClick={() => {
                  setShowForm(false);
                  setComplaintText("");
                }}
              >
                Cancel
              </button>
              <button type="submit" className="btn-primary">Submit report</button>
            </div>
          </form>
        )}

        <h2 className="section-title mb-4">History</h2>
        {loading ? (
          <LoadingState label="Loading history…" />
        ) : complaints.length === 0 ? (
          <EmptyState title="Clean record">Nobody has reported a problem with this one. Yet.</EmptyState>
        ) : (
          <ol className="space-y-4">
            {complaints.map((complaint) => (
              <li key={complaint._id} className="card relative overflow-hidden p-5">
                {complaint.status === "resolved" && (
                  <span className="stamp absolute top-14 right-6 sm:top-5 sm:right-1/3" aria-hidden>
                    Fixed
                  </span>
                )}
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <span className="plaque">{ticketNo(complaint._id)}</span>
                    <StatusBadge status={complaint.status} />
                  </div>
                  <div className="flex items-center gap-2">
                    <LikeButton complaint={complaint} user={user} onLike={handleLike} />
                    {canResolveComplaint(complaint, user) && (
                      <button onClick={() => handleResolve(complaint._id)} className="btn-success btn-sm">
                        <CheckIcon className="h-3.5 w-3.5" /> Mark fixed
                      </button>
                    )}
                  </div>
                </div>

                <p className="mt-3 text-sm leading-relaxed text-stone-800">{complaint.text}</p>

                {complaint.status === "resolved" && complaint.resolvedRemark && (
                  <p className="mt-3 rounded-md border border-emerald-100 bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
                    <span className="font-medium">Fix note:</span> {complaint.resolvedRemark}
                  </p>
                )}

                <ol className="mt-4 grid gap-3 border-t border-dashed border-stone-300 pt-4 sm:grid-cols-3">
                  {steps(complaint).map((s) => (
                    <li key={s.label} className="flex items-start gap-2.5">
                      <span
                        className={`mt-0.5 flex h-4 w-4 flex-none items-center justify-center rounded-full ${
                          s.done ? "bg-ink text-white" : "border border-dashed border-stone-400 bg-white"
                        }`}
                      >
                        {s.done && <CheckIcon className="h-2.5 w-2.5" />}
                      </span>
                      <div className="min-w-0 text-xs">
                        <p className={`font-medium ${s.done ? "text-stone-800" : "text-stone-400"}`}>{s.label}</p>
                        {s.done && s.who && <p className="truncate text-stone-500">{s.who}</p>}
                        {s.done && s.when && <p className="text-stone-400">{formatDate(s.when)}</p>}
                      </div>
                    </li>
                  ))}
                </ol>
              </li>
            ))}
          </ol>
        )}
      </main>
    </div>
  );
};

export default ComplaintHistory;
