import { useEffect, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import Navbar from "../components/Navbar";
import api from "../api/axios";
import { Complaint, User } from "../types";

const ComplaintHistory = () => {
  const { buildingNumber, floorNumber, roomNumber, objectNumber } = useParams<{
    buildingNumber: string;
    floorNumber: string;
    roomNumber: string;
    objectNumber: string;
  }>();
  const [complaints, setComplaints] = useState<Complaint[]>([]);
  const [user, setUser] = useState<User | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [complaintText, setComplaintText] = useState("");
  const navigate = useNavigate();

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

  const getActiveLikesCount = (complaint: Complaint) => {
    return complaint.likes.filter(like => like.isActive).length;
  };

  const isLikedByUser = (complaint: Complaint, user: User | null) => {
    if (!user) return false;
    return complaint.likes.some(like => 
      like.user.registrationNumber === user.registration_number && like.isActive
    );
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

  const getStatusColor = (status: string) => {
    if (status === "pending") return "bg-yellow-500";
    if (status === "looking") return "bg-blue-500";
    return "bg-green-500";
  };

  return (
    <div className="min-h-screen bg-[#fef7ed]">
      <Navbar />
      <div className="container mx-auto px-4 py-8">
        <div className="card mb-8 bg-[#fff4e5] border-0 shadow-2xl p-6">
          <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
            <div>
              <button
                onClick={() =>
                  navigate(`/buildings/${buildingNumber}/floors/${floorNumber}/rooms/${roomNumber}/objects`)
                }
                className="btn-outline mb-4"
              >
                ← Back to Assets
              </button>
              <h1 className="text-4xl font-black text-orange-700">Complaints</h1>
              <p className="mt-3 text-gray-600">
                Track and manage complaints for {objectNumber} in Block {buildingNumber}, Floor {floorNumber}, Room {roomNumber}.
              </p>
            </div>
            {user && (
              <button onClick={() => setShowForm(!showForm)} className="btn-primary">
                {showForm ? "Cancel" : "Submit Complaint"}
              </button>
            )}
          </div>
        </div>

        {showForm && (user?.role === "student" || user?.role === "teacher" || user?.role === "admin" || user?.role === "worker") && (
          <div className="card mb-6 border-2 border-orange-200 bg-white/95 p-6">
            <h2 className="text-xl font-bold mb-4">Submit New Complaint</h2>
            <form onSubmit={handleSubmitComplaint} className="space-y-4">
              <div>
                <label className="block text-gray-700 font-semibold mb-2">Complaint Description</label>
                <textarea
                  value={complaintText}
                  onChange={(e) => setComplaintText(e.target.value)}
                  className="w-full rounded-lg border border-gray-300 bg-white px-4 py-3 text-sm text-gray-700 outline-none transition focus:border-orange-400 focus:ring-2 focus:ring-orange-200"
                  rows={4}
                  required
                />
              </div>
              <button type="submit" className="btn-primary w-full">
                Submit Complaint
              </button>
            </form>
          </div>
        )}

        {complaints.length === 0 ? (
          <div className="card p-10 border-2 border-orange-200 bg-white/95 text-center">
            <p className="text-gray-600">No complaints found for this asset</p>
          </div>
        ) : (
          <div className="space-y-4">
            {complaints.map((complaint) => (
              <div key={complaint._id} className="complaint-card border-2 border-orange-200 bg-white/95 p-6">
                <div className="flex justify-between items-start mb-4">
                  <div className="flex-1">
                    <div className="flex items-center space-x-2 mb-2">
                      <span className={`px-2 py-1 rounded text-xs font-semibold text-white ${getStatusColor(complaint.status)}`}>
                        {complaint.status.toUpperCase()}
                      </span>
                    </div>
                    <p className="text-gray-800 mb-3">{complaint.text}</p>
                    <div className="flex items-center space-x-4 mb-3">
                      <div className="flex items-center space-x-2">
                        {complaint.status === "pending" && (
                          <button
                            onClick={() => handleLike(complaint._id)}
                            className={`px-3 py-1 rounded-full text-sm font-semibold transition ${
                              isLikedByUser(complaint, user)
                                ? 'bg-red-500 text-white hover:bg-red-600'
                                : 'bg-gray-200 text-gray-700 hover:bg-gray-300'
                            }`}
                          >
                            {isLikedByUser(complaint, user) ? '❤️' : '🤍'} {getActiveLikesCount(complaint)}
                          </button>
                        )}
                        {complaint.status !== "pending" && getActiveLikesCount(complaint) > 0 && (
                          <span className="px-3 py-1 rounded-full text-sm font-semibold bg-red-100 text-red-700">
                            ❤️ {getActiveLikesCount(complaint)}
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="text-sm text-gray-600 space-y-1">
                      <p>
                        <span className="font-semibold">Logged by:</span> {complaint.loggedBy.name} (
                        {complaint.loggedBy.registrationNumber})
                      </p>
                      <p>
                        <span className="font-semibold">Date logged:</span>{" "}
                        {new Date(complaint.dateLogged).toLocaleString()}
                      </p>
                      {complaint.status === "resolved" && complaint.resolvedBy && (
                        <div className="mt-2 p-2 bg-green-50 rounded">
                          <p className="text-green-700">
                            <span className="font-semibold">Resolved by:</span> {complaint.resolvedBy.name} (
                            {complaint.resolvedBy.registrationNumber})
                          </p>
                          <p className="text-green-700">
                            <span className="font-semibold">Date resolved:</span>{" "}
                            {new Date(complaint.dateResolved!).toLocaleString()}
                          </p>
                          {complaint.resolvedRemark && (
                            <p className="mt-2 text-green-700">
                              <span className="font-semibold">Remark:</span> {complaint.resolvedRemark}
                            </p>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                  {canResolveComplaint(complaint, user) && (
                    <button
                      onClick={() => handleResolve(complaint._id)}
                      className="btn-primary ml-4"
                    >
                      Resolve
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export default ComplaintHistory;

