import { useEffect, useState, useCallback } from "react";
import axios from "axios";
import DashboardShell from "../../components/DashboardShell";
import toast, { Toaster } from "react-hot-toast";
import AluminiNavbar from "../../components/AluminiNavbar"

const API = import.meta.env.VITE_API_BASE_URL || "http://localhost:8080";
const getToken = () => localStorage.getItem("token") || localStorage.getItem("userJwtToken") || "";
const getLocalDate = () => {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
};

const AlumniMentorshipPage = () => {
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState({});
  const [filter, setFilter] = useState("pending");
  const [schedulingRequest, setSchedulingRequest] = useState(null);
  const [meetingDate, setMeetingDate] = useState("");
  const [meetingTime, setMeetingTime] = useState("");
  const [meetingDuration, setMeetingDuration] = useState("");

  const fetchRequests = useCallback(async () => {
    setLoading(true);
    try {
      const res = await axios.get(`${API}/api/mentorship-requests`, {
        headers: { Authorization: `Bearer ${getToken()}` },
      });
      setRequests(res.data.data || []);
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to load mentorship requests");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchRequests(); }, [fetchRequests]);

  const handleAction = async (id, status) => {
    setActionLoading((prev) => ({ ...prev, [id]: true }));
    try {
      await axios.patch(
        `${API}/api/mentorship-requests/${id}/status`,
        { status },
        { headers: { Authorization: `Bearer ${getToken()}` } }
      );
      toast.success(`Request ${status}`);
      fetchRequests();
    } catch (err) {
      toast.error(err.response?.data?.message || "Action failed");
    } finally {
      setActionLoading((prev) => ({ ...prev, [id]: false }));
    }
  };

  const openScheduling = (request) => {
    setSchedulingRequest(request);
    setMeetingDate("");
    setMeetingTime("");
    setMeetingDuration("");
  };

  const confirmAccept = async (event) => {
    event.preventDefault();
    if (!schedulingRequest) return;
    const scheduledAt = new Date(`${meetingDate}T${meetingTime}`);
    if (!meetingDate || !meetingTime || Number.isNaN(scheduledAt.getTime())) {
      toast.error("Select a meeting date and time");
      return;
    }
    if (
      scheduledAt.getFullYear() !== Number(meetingDate.slice(0, 4)) ||
      scheduledAt.getMonth() + 1 !== Number(meetingDate.slice(5, 7)) ||
      scheduledAt.getDate() !== Number(meetingDate.slice(8, 10)) ||
      scheduledAt.getHours() !== Number(meetingTime.slice(0, 2)) ||
      scheduledAt.getMinutes() !== Number(meetingTime.slice(3, 5))
    ) {
      toast.error("That meeting time is not valid in your timezone");
      return;
    }
    if (scheduledAt.getTime() <= Date.now()) {
      toast.error("Meeting cannot be scheduled in the past");
      return;
    }

    const id = schedulingRequest._id;
    setActionLoading((prev) => ({ ...prev, [id]: true }));
    try {
      await axios.patch(
        `${API}/api/mentorship-requests/${id}/status`,
        {
          status: "accepted",
          meetingDate,
          meetingTime,
          meetingDuration: meetingDuration || null,
          timeZoneOffset: scheduledAt.getTimezoneOffset(),
        },
        { headers: { Authorization: `Bearer ${getToken()}` } }
      );
      toast.success("Request accepted and meeting scheduled");
      setSchedulingRequest(null);
      await fetchRequests();
    } catch (err) {
      toast.error(err.response?.data?.message || "Unable to accept request");
    } finally {
      setActionLoading((prev) => ({ ...prev, [id]: false }));
    }
  };

  const filtered = filter === "all" ? requests : requests.filter((r) => r.status === filter);

  return (
    <>
    <AluminiNavbar/>
    <DashboardShell role="alumni" pageTitle="Mentorship requests">
      <Toaster position="top-right" />
      <div className="space-y-5">
        {/* Filter tabs */}
        <div className="flex gap-2">
          {["all", "pending", "accepted", "declined"].map((s) => (
            <button
              key={s}
              onClick={() => setFilter(s)}
              className={`rounded-xl px-4 py-2 text-sm font-medium transition ${
                filter === s
                  ? "bg-emerald-600 text-white"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200"
              }`}
            >
              {s.charAt(0).toUpperCase() + s.slice(1)}
              <span className="ml-1.5 text-xs opacity-70">
                {s === "all" ? requests.length : requests.filter((r) => r.status === s).length}
              </span>
            </button>
          ))}
        </div>

        {loading ? (
          <div className="space-y-4">
            {[...Array(4)].map((_, i) => <div key={i} className="h-32 animate-pulse rounded-2xl bg-slate-100" />)}
          </div>
        ) : filtered.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-slate-50 py-16 text-center text-slate-400">
            No {filter === "all" ? "" : filter} requests
          </div>
        ) : (
          <div className="space-y-4">
            {filtered.map((r) => (
              <div key={r._id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="flex-1">
                    <div className="flex items-center gap-2">
                      <p className="font-semibold text-slate-800">{r.student?.name || "Student"}</p>
                      <span
                        className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                          r.status === "accepted"
                            ? "bg-emerald-100 text-emerald-700"
                            : r.status === "declined"
                              ? "bg-rose-100 text-rose-700"
                              : "bg-amber-100 text-amber-700"
                        }`}
                      >
                        {r.status}
                      </span>
                    </div>
                    <p className="mt-1 text-sm font-medium text-slate-700">Topic: {r.topic}</p>
                    {r.message && (
                      <p className="mt-2 text-sm text-slate-600 bg-slate-50 rounded-xl px-3 py-2">{r.message}</p>
                    )}
                    {r.availableTime && (
                      <p className="mt-2 text-xs text-slate-400">Available: {r.availableTime}</p>
                    )}
                    <p className="mt-2 text-xs text-slate-400">
                      {new Date(r.createdAt).toLocaleString()}
                    </p>
                    {r.status === "accepted" && r.meetingDate && r.meetingTime && (
                      <div className="mt-4 rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
                        <p className="font-semibold">Meeting scheduled</p>
                        <p className="mt-1">
                          {new Date(`${r.meetingDate}T00:00:00`).toLocaleDateString()} at {r.meetingTime}
                          {r.meetingDuration ? ` · ${r.meetingDuration} minutes` : ""}
                        </p>
                      </div>
                    )}
                  </div>

                  {r.status === "pending" && (
                    <div className="flex gap-2 shrink-0">
                      <button
                        onClick={() => openScheduling(r)}
                        disabled={!!actionLoading[r._id]}
                        className="rounded-xl bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-700 disabled:opacity-50"
                      >
                        Accept
                      </button>
                      <button
                        onClick={() => handleAction(r._id, "declined")}
                        disabled={!!actionLoading[r._id]}
                        className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                      >
                        Decline
                      </button>
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </DashboardShell>
    {schedulingRequest && (
      <div
        className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"
        onMouseDown={(event) => {
          if (event.target === event.currentTarget) setSchedulingRequest(null);
        }}
      >
        <section role="dialog" aria-modal="true" aria-labelledby="schedule-meeting-title" className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl">
          <h2 id="schedule-meeting-title" className="text-xl font-semibold text-slate-900">Schedule a mentorship meeting</h2>
          <p className="mt-1 text-sm text-slate-500">
            Choose a date and time before accepting {schedulingRequest.student?.name || "this student's"} request.
          </p>
          <form className="mt-5 space-y-4" onSubmit={confirmAccept}>
            <label className="block text-sm font-medium text-slate-700">
              Meeting date
              <input
                className="mt-1.5 w-full rounded-xl border border-slate-200 px-3 py-2.5"
                type="date"
                min={getLocalDate()}
                value={meetingDate}
                onChange={(event) => setMeetingDate(event.target.value)}
                required
              />
            </label>
            <label className="block text-sm font-medium text-slate-700">
              Meeting time
              <input
                className="mt-1.5 w-full rounded-xl border border-slate-200 px-3 py-2.5"
                type="time"
                min={meetingDate === getLocalDate()
                  ? `${String(new Date().getHours()).padStart(2, "0")}:${String(new Date().getMinutes()).padStart(2, "0")}`
                  : undefined}
                value={meetingTime}
                onChange={(event) => setMeetingTime(event.target.value)}
                required
              />
            </label>
            <label className="block text-sm font-medium text-slate-700">
              Meeting duration <span className="font-normal text-slate-400">(optional)</span>
              <select
                className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5"
                value={meetingDuration}
                onChange={(event) => setMeetingDuration(event.target.value)}
              >
                <option value="">No duration selected</option>
                <option value="30">30 minutes</option>
                <option value="45">45 minutes</option>
                <option value="60">1 hour</option>
              </select>
            </label>
            <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={() => setSchedulingRequest(null)}
                className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={!!actionLoading[schedulingRequest._id]}
                className="rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
              >
                {actionLoading[schedulingRequest._id] ? "Accepting…" : "Confirm & Accept"}
              </button>
            </div>
          </form>
        </section>
      </div>
    )}
    </>
  );
};

export default AlumniMentorshipPage;
