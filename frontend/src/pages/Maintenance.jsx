import { useEffect, useState } from "react";
import { API } from "../services/api";

function getLocalDate() {
  const today = new Date();

  const year = today.getFullYear();
  const month = String(today.getMonth() + 1).padStart(2, "0");
  const day = String(today.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

function Maintenance() {
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selectedAsset, setSelectedAsset] = useState("all");
  const [activities, setActivities] = useState([]);
  const [activityLoading, setActivityLoading] = useState(true);
  const [activityError, setActivityError] = useState("");
  const [verificationUpdating, setVerificationUpdating] = useState(null);
  const [verificationError, setVerificationError] = useState("");
  // States for post-cleaning recurrence
  const [recurrences, setRecurrences] = useState([]);
  const [recurrenceLoading, setRecurrenceLoading] = useState(true);
  const [recurrenceError, setRecurrenceError] = useState("");
  const [historicalRecurrences, setHistoricalRecurrences] = useState([]);
  const [historicalLoading, setHistoricalLoading] = useState(true);
  const [historicalError, setHistoricalError] = useState("");

  // States for registered assets
  const [assets, setAssets] = useState([]);
  const [assetsLoading, setAssetsLoading] = useState(true);
  const [assetsError, setAssetsError] = useState("");
  //Create form states
  const [formData, setFormData] = useState({
    assetId: "",
    activityType: "",
    description: "",
    activityDate: getLocalDate(),
  });

  const [formError, setFormError] = useState("");
  const [formSuccess, setFormSuccess] = useState("");
  const [submitting, setSubmitting] = useState(false);
  // Fetch maintenance history from backend
  useEffect(() => {
    const loadHistory = async () => {
      try {
        const response = await fetch(`${API}/assets/history`, {
          cache: "no-store",
        });

        if (!response.ok) {
          throw new Error("Failed to fetch maintenance history");
        }

        const result = await response.json();
        setHistory(result.data);
      } catch (err) {
        console.error("Error fetching history:", err);
        setError("Could not load maintenance history.");
      } finally {
        setLoading(false);
      }
    };

    loadHistory();
  }, []);

  // Fetch maintenance activities
  useEffect(() => {
    const loadActivities = async () => {
      try {
        const response = await fetch(`${API}/maintenance`, {
          cache: "no-store",
        });

        if (!response.ok) {
          throw new Error("Failed to fetch maintenance activities");
        }

        const result = await response.json();
        setActivities(result.data);
      } catch (err) {
        console.error("Error fetching activities:", err);
        setActivityError("Could not load maintenance activities.");
      } finally {
        setActivityLoading(false);
      }
    };

    loadActivities();
  }, []);

  // Fetch post-cleaning recurrence data
  useEffect(() => {
    const loadRecurrences = async () => {
      try {
        const response = await fetch(`${API}/maintenance/recurrence`, {
          cache: "no-store",
        });

        if (!response.ok) {
          throw new Error("Failed to fetch recurrence data");
        }

        const result = await response.json();
        setRecurrences(result.data);
      } catch (err) {
        console.error("Error fetching recurrence:", err);
        setRecurrenceError("Could not load post-cleaning recurrence.");
      } finally {
        setRecurrenceLoading(false);
      }
    };

    loadRecurrences();
  }, []);

  useEffect(() => {
    const loadHistoricalRecurrences = async () => {
      try {
        setHistoricalLoading(true);
        setHistoricalError("");

        const response = await fetch(`${API}/maintenance/recurrence/history`, {
          cache: "no-store",
        });

        if (!response.ok) {
          throw new Error("Failed to load historical recurrence data");
        }

        const result = await response.json();

        setHistoricalRecurrences(result.data || []);
      } catch (err) {
        setHistoricalError(err.message);
      } finally {
        setHistoricalLoading(false);
      }
    };

    loadHistoricalRecurrences();
  }, []);

  // Fetch registered assets
  useEffect(() => {
    const loadAssets = async () => {
      try {
        const response = await fetch(`${API}/assets`, {
          cache: "no-store",
        });

        if (!response.ok) {
          throw new Error("Failed to fetch assets");
        }

        const result = await response.json();
        setAssets(result.data);
      } catch (err) {
        console.error("Error fetching assets:", err);
        setAssetsError("Could not load registered assets.");
      } finally {
        setAssetsLoading(false);
      }
    };

    loadAssets();
  }, []);
  //Step 2 — Filter logic
  const filteredHistory =
    selectedAsset === "all"
      ? history
      : history.filter((record) => record.assetId === selectedAsset);

  const filteredActivities =
    selectedAsset === "all"
      ? activities
      : activities.filter((activity) => activity.assetId === selectedAsset);

  const assetIds = [...new Set(history.map((record) => record.assetId))];

  // Calculate asset-wise maintenance effectiveness
  const assetAnalytics = Object.values(
    historicalRecurrences.reduce((acc, record) => {
      const days = Number(record.days_to_recurrence);

      // Ignore records without valid recurrence days
      if (
        record.days_to_recurrence == null ||
        Number(record.reports_after_cleaning) <= 0 ||
        !Number.isFinite(days) ||
        days < 0
      ) {
        return acc;
      }

      const assetId = record.asset_id;

      if (!acc[assetId]) {
        acc[assetId] = {
          assetId,
          location: record.location,
          recurrenceGroups: 0,
          totalDays: 0,
        };
      }

      acc[assetId].recurrenceGroups += 1;
      acc[assetId].totalDays += days;

      return acc;
    }, {}),
  )
    .map((asset) => ({
      ...asset,
      averageDaysToRecurrence: Number(
        (asset.totalDays / asset.recurrenceGroups).toFixed(1),
      ),
    }))
    .sort((a, b) => a.averageDaysToRecurrence - b.averageDaysToRecurrence);

  // Calculate maintenance summary metrics
  const totalAssetsWithRecurrence = assetAnalytics.length;

  const fastestRecurrenceAsset = assetAnalytics[0] || null;

  const maxRecurrenceDays = Math.max(
    ...assetAnalytics.map((asset) => asset.averageDaysToRecurrence),
    1,
  );

  const handleVerificationChange = async (activityId, verificationStatus) => {
    setVerificationError("");
    setVerificationUpdating(activityId);

    try {
      const response = await fetch(
        `${API}/maintenance/${activityId}/verification`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ verificationStatus }),
        },
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.message || "Verification update failed");
      }

      // Refresh maintenance activities
      const activitiesResponse = await fetch(`${API}/maintenance`, {
        cache: "no-store",
      });

      if (!activitiesResponse.ok) {
        throw new Error("Could not refresh maintenance activities");
      }

      const activitiesResult = await activitiesResponse.json();
      setActivities(activitiesResult.data);

      // Refresh recurrence data
      const recurrenceResponse = await fetch(`${API}/maintenance/recurrence`, {
        cache: "no-store",
      });

      if (!recurrenceResponse.ok) {
        throw new Error("Could not refresh recurrence data");
      }

      const recurrenceResult = await recurrenceResponse.json();
      setRecurrences(recurrenceResult.data);

      // Refresh historical recurrence
      const historyResponse = await fetch(
        `${API}/maintenance/recurrence/history`,
        { cache: "no-store" },
      );

      if (!historyResponse.ok) {
        throw new Error("Could not refresh historical recurrence");
      }

      const historyResult = await historyResponse.json();
      setHistoricalRecurrences(historyResult.data || []);
    } catch (err) {
      console.error("Verification error:", err);
      setVerificationError(err.message);
    } finally {
      setVerificationUpdating(null);
    }
  };
  //Create handleSubmit function
  const handleSubmit = async (e) => {
    e.preventDefault();

    setFormError("");
    setFormSuccess("");
    setSubmitting(true);

    try {
      const response = await fetch(`${API}/maintenance`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(formData),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.message || "Failed to create activity");
      }

      // Refresh maintenance records
      const refreshResponse = await fetch(`${API}/maintenance`, {
        cache: "no-store",
      });

      if (!refreshResponse.ok) {
        throw new Error("Activity saved, but refreshing records failed.");
      }

      const refreshedData = await refreshResponse.json();
      setActivities(refreshedData.data);

      // Refresh recurrence data after new maintenance activity
      try {
        const recurrenceResponse = await fetch(
          `${API}/maintenance/recurrence`,
          {
            cache: "no-store",
          },
        );

        if (!recurrenceResponse.ok) {
          throw new Error("Failed to refresh recurrence data");
        }

        const recurrenceResult = await recurrenceResponse.json();

        setRecurrences(recurrenceResult.data);
        setRecurrenceError("");
      } catch (err) {
        console.error("Error refreshing recurrence:", err);
        setRecurrenceError("Could not refresh recurrence data.");
      }

      setFormSuccess("Maintenance activity created successfully!");

      setFormData({
        assetId: "",
        activityType: "",
        description: "",
        activityDate: getLocalDate(),
      });
    } catch (err) {
      console.error("Error creating activity:", err);
      setFormError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div>
      <div className="mb-8">
        <p className="text-sm font-semibold text-emerald-700">
          DRAINSAFE / MAINTENANCE
        </p>

        <h1 className="mt-2 text-3xl font-bold">Maintenance History</h1>

        <p className="mt-2 text-slate-500">
          Track condition changes across drainage assets.
        </p>
      </div>
      {/* Create Maintenance Activity */}
      <section className="mb-8 rounded-xl border border-slate-200 bg-white p-5">
        <h2 className="mb-5 text-lg font-semibold">Add Maintenance Activity</h2>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="mb-2 block text-sm font-medium">Asset ID</label>

            <select
              value={formData.assetId}
              onChange={(e) =>
                setFormData({ ...formData, assetId: e.target.value })
              }
              required
              disabled={assetsLoading || assets.length === 0}
              className="w-full rounded-lg border border-slate-300 px-3 py-2"
            >
              <option value="" disabled>
                {assetsLoading ? "Loading assets..." : "Select an asset"}
              </option>

              {assets.map((asset) => (
                <option key={asset.assetId} value={asset.assetId}>
                  {asset.assetId} — {asset.location}
                </option>
              ))}
            </select>

            {assetsError && (
              <p className="mt-2 text-sm text-rose-700">{assetsError}</p>
            )}
          </div>

          <div>
            <label className="mb-2 block text-sm font-medium">
              Activity Type
            </label>

            <select
              value={formData.activityType}
              onChange={(e) =>
                setFormData({ ...formData, activityType: e.target.value })
              }
              required
              className="w-full rounded-lg border border-slate-300 px-3 py-2"
            >
              <option value="" disabled>
                Select activity type
              </option>
              <option value="Cleaning">Cleaning</option>
              <option value="Repair">Repair</option>
              <option value="Inspection">Inspection</option>
            </select>
          </div>

          <div>
            <label className="mb-2 block text-sm font-medium">
              Description
            </label>

            <textarea
              value={formData.description}
              onChange={(e) =>
                setFormData({ ...formData, description: e.target.value })
              }
              placeholder="Describe the maintenance work..."
              required
              rows={3}
              className="w-full rounded-lg border border-slate-300 px-3 py-2"
            />
          </div>

          <div>
            <label className="mb-2 block text-sm font-medium">
              Activity Date
            </label>

            <input
              type="date"
              value={formData.activityDate}
              onChange={(e) =>
                setFormData({ ...formData, activityDate: e.target.value })
              }
              required
              className="w-full rounded-lg border border-slate-300 px-3 py-2"
            />
          </div>

          {formError && <p className="text-sm text-rose-700">{formError}</p>}

          {formSuccess && (
            <p className="text-sm text-emerald-700">{formSuccess}</p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="rounded-lg bg-emerald-700 px-5 py-2.5 font-medium text-white hover:bg-emerald-800 disabled:opacity-50"
          >
            {submitting ? "Saving..." : "Save Activity"}
          </button>
        </form>
      </section>

      {/* Existing Condition History */}
      {loading ? (
        <p className="text-sm text-slate-500">Loading maintenance history...</p>
      ) : error ? (
        <p role="alert" className="text-sm text-rose-700">
          {error}
        </p>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white p-5">
          {/* //Step 3 — Dropdown */}
          <div className="mb-5">
            <label className="mb-2 block text-sm font-medium">
              Filter by Asset
            </label>

            <select
              value={selectedAsset}
              onChange={(e) => setSelectedAsset(e.target.value)}
              className="w-full max-w-xs rounded-lg border border-slate-300 px-3 py-2"
            >
              <option value="all">All Assets</option>

              {assetIds.map((assetId) => (
                <option key={assetId} value={assetId}>
                  {assetId}
                </option>
              ))}
            </select>
          </div>
          <h2 className="mb-5 text-lg font-semibold">
            Asset Condition History
          </h2>

          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b bg-slate-50 text-slate-500">
                <th className="p-3">Asset ID</th>
                <th className="p-3">Location</th>
                <th className="p-3">Previous Condition</th>
                <th className="p-3">New Condition</th>
                <th className="p-3">Changed At</th>
              </tr>
            </thead>

            <tbody>
              {filteredHistory.length === 0 ? (
                <tr>
                  <td colSpan="5" className="p-4 text-center text-slate-500">
                    No maintenance history found.
                  </td>
                </tr>
              ) : (
                filteredHistory.map((record) => (
                  <tr key={record.historyId} className="border-b last:border-0">
                    <td className="p-3 font-medium">{record.assetId}</td>

                    <td className="p-3">{record.location}</td>

                    <td className="p-3">{record.previousCondition}</td>

                    <td className="p-3 font-medium text-emerald-700">
                      {record.newCondition}
                    </td>

                    <td className="p-3 text-slate-500">
                      {new Date(record.changedAt).toLocaleString()}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}
      {/* Actual Maintenance Activities */}
      <section className="mt-8 rounded-xl border border-slate-200 bg-white p-5">
        <h2 className="mb-5 text-lg font-semibold">Maintenance Activities</h2>
        {verificationError && (
          <p className="mb-3 text-sm text-rose-700">{verificationError}</p>
        )}

        {activityLoading ? (
          <p>Loading activities...</p>
        ) : activityError ? (
          <p className="text-rose-700">{activityError}</p>
        ) : filteredActivities.length === 0 ? (
          <p className="text-slate-500">No maintenance activities found.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b bg-slate-50 text-slate-500">
                  <th className="p-3">Asset ID</th>
                  <th className="p-3">Location</th>
                  <th className="p-3">Activity</th>
                  <th className="p-3">Description</th>
                  <th className="p-3">Activity Date</th>
                  <th className="p-3">Verification Status</th>
                </tr>
              </thead>

              <tbody>
                {filteredActivities.map((activity) => (
                  <tr
                    key={activity.activityId}
                    className="border-b last:border-0"
                  >
                    <td className="p-3 font-medium">{activity.assetId}</td>
                    <td className="p-3">{activity.location}</td>
                    <td className="p-3">{activity.activityType}</td>
                    <td className="p-3">{activity.description}</td>
                    <td className="p-3">
                      {new Date(activity.activityDate).toLocaleDateString(
                        "en-IN",
                      )}
                    </td>
                    <td className="p-3">
                      <select
                        value={activity.verificationStatus || "Pending"}
                        disabled={verificationUpdating === activity.activityId}
                        onChange={(e) =>
                          handleVerificationChange(
                            activity.activityId,
                            e.target.value,
                          )
                        }
                        className="rounded-lg border border-slate-300 px-2 py-1"
                      >
                        <option value="Pending">Pending</option>
                        <option value="Verified">Verified</option>
                        <option value="Rejected">Rejected</option>
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      {/* Post-Cleaning Recurrence */}
      <section className="mt-8 rounded-xl border border-slate-200 bg-white p-5">
        <h2 className="mb-2 text-lg font-semibold">Post-Cleaning Recurrence</h2>

        <p className="mb-5 text-sm text-slate-500">
          Identify drainage issues reported again after cleaning.
        </p>

        {recurrenceLoading ? (
          <p className="text-sm text-slate-500">Loading recurrence data...</p>
        ) : recurrenceError ? (
          <p className="text-sm text-rose-700">{recurrenceError}</p>
        ) : recurrences.length === 0 ? (
          <p className="text-sm text-slate-500">
            No post-cleaning recurrence detected.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b bg-slate-50 text-slate-500">
                  <th className="p-3">Asset ID</th>
                  <th className="p-3">Location</th>
                  <th className="p-3">Issue</th>
                  <th className="p-3">Last Cleaning</th>
                  <th className="p-3">Before Cleaning</th>
                  <th className="p-3">After Cleaning</th>
                  <th className="p-3">Last Reported</th>
                  <th className="p-3">Days to Recurrence</th>
                  <th className="p-3">Status</th>
                </tr>
              </thead>

              <tbody>
                {recurrences.map((record) => (
                  <tr
                    key={`${record.assetId}-${record.issue}-${record.lastCleaningDate}`}
                    className="border-b last:border-0"
                  >
                    <td className="p-3 font-medium">{record.assetId}</td>

                    <td className="p-3">{record.location}</td>

                    <td className="p-3">{record.issue}</td>

                    <td className="p-3">
                      {new Date(record.lastCleaningDate).toLocaleDateString(
                        "en-IN",
                      )}
                    </td>

                    <td className="p-3 text-center">
                      {record.reportsBeforeCleaning}
                    </td>

                    <td className="p-3 text-center font-semibold text-rose-700">
                      {record.reportsAfterCleaning}
                    </td>

                    <td className="p-3">
                      {new Date(
                        record.lastReportedAfterCleaning,
                      ).toLocaleDateString("en-IN")}
                    </td>

                    <td className="p-3 text-center font-semibold text-rose-700">
                      {record.daysToRecurrence} days
                    </td>

                    <td className="p-3">
                      <span className="rounded-full bg-rose-100 px-3 py-1 text-xs font-semibold text-rose-700">
                        {record.recurrenceStatus}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Asset-wise Maintenance Effectiveness */}

      {/* Historical Recurrence Analysis */}
      <section className="mt-8 rounded-xl border border-slate-200 bg-white p-5">
        <h2 className="mb-2 text-lg font-semibold">
          Historical Recurrence Analysis
        </h2>

        <p className="mb-5 text-sm text-slate-500">
          Track drainage issues reported between verified cleaning cycles.
        </p>

        {historicalLoading ? (
          <p className="text-sm text-slate-500">
            Loading historical recurrence data...
          </p>
        ) : historicalError ? (
          <p className="text-sm text-rose-700">{historicalError}</p>
        ) : historicalRecurrences.length === 0 ? (
          <p className="text-sm text-slate-500">
            No historical recurrence records available.
          </p>
        ) : (
          <div className="w-full overflow-x-auto">
            <table className="w-full  min-w-[1100px]  text-sm">
              <thead>
                <tr className="border-b bg-slate-50 text-slate-500">
                  <th className="p-3">Asset ID</th>
                  <th className="p-3">Location</th>
                  <th className="p-3">Cleaning Date</th>
                  <th className="p-3">Next Cleaning</th>
                  <th className="p-3">Issue</th>
                  <th className="p-3">Reports</th>
                  <th className="p-3">First Recurrence</th>
                  <th className="p-3">Last Reported</th>
                  <th className="p-3">Days to Recurrence</th>
                </tr>
              </thead>

              <tbody>
                {historicalRecurrences.map((record) => (
                  <tr
                    key={`${record.activity_id}-${record.issue || "no-issue"}`}
                    className="border-b last:border-0"
                  >
                    <td className="p-3 font-medium">{record.asset_id}</td>

                    <td className="p-3">{record.location}</td>

                    <td className="p-3">
                      {new Date(record.activity_date).toLocaleDateString(
                        "en-IN",
                      )}
                    </td>

                    <td className="p-3">
                      {record.next_cleaning_date
                        ? new Date(
                            record.next_cleaning_date,
                          ).toLocaleDateString("en-IN")
                        : "Not scheduled"}
                    </td>

                    <td className="p-3">
                      {record.issue || "No issue reported"}
                    </td>

                    <td className="p-3 text-center">
                      {record.reports_after_cleaning}
                    </td>

                    <td className="p-3">
                      {record.first_recurrence_date
                        ? new Date(
                            record.first_recurrence_date,
                          ).toLocaleDateString("en-IN")
                        : "—"}
                    </td>

                    <td className="p-3">
                      {record.last_reported_at
                        ? new Date(record.last_reported_at).toLocaleDateString(
                            "en-IN",
                          )
                        : "—"}
                    </td>

                    <td className="p-3 font-semibold text-rose-700">
                      {record.days_to_recurrence !== null
                        ? `${record.days_to_recurrence} days`
                        : "No recurrence yet"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="mt-8 rounded-xl border border-slate-200 bg-white p-5">
        <h2 className="mb-2 text-lg font-semibold">
          Asset-wise Maintenance Effectiveness
        </h2>

        <p className="mb-5 text-sm text-slate-500">
          Compare how quickly recurring issues return across drainage assets.
        </p>

        {/* Maintenance Intelligence KPI Cards */}
        {!historicalLoading &&
          !historicalError &&
          assetAnalytics.length > 0 && (
            <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
              {/* Total assets */}
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-5">
                <p className="text-sm font-medium text-slate-500">
                  Assets with Recurrence
                </p>

                <p className="mt-2 text-3xl font-bold text-slate-900">
                  {totalAssetsWithRecurrence}
                </p>
              </div>

              {/* Fastest recurrence */}
              <div className="rounded-xl border border-rose-200 bg-rose-50 p-5">
                <p className="text-sm font-medium text-rose-700">
                  Fastest Average Recurrence
                </p>

                <p className="mt-2 text-3xl font-bold text-rose-800">
                  {fastestRecurrenceAsset?.averageDaysToRecurrence}{" "}
                  {fastestRecurrenceAsset?.averageDaysToRecurrence === 1
                    ? "day"
                    : "days"}
                </p>
              </div>

              {/* Fastest asset */}
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-5">
                <p className="text-sm font-medium text-amber-700">
                  Fastest Recurring Asset
                </p>

                <p className="mt-2 text-3xl font-bold text-amber-800">
                  {fastestRecurrenceAsset?.assetId}
                </p>

                <p className="mt-1 text-sm text-amber-700">
                  {fastestRecurrenceAsset?.location}
                </p>
              </div>
            </div>
          )}

        {/* Visual Recurrence Analytics */}
        {!historicalLoading &&
          !historicalError &&
          assetAnalytics.length > 0 && (
            <div className="mb-8 rounded-xl border border-slate-200 p-5">
              <h3 className="mb-5 text-base font-semibold">
                Average Days to Recurrence by Asset
              </h3>

              {assetAnalytics.map((asset) => {
                const barWidth =
                  (asset.averageDaysToRecurrence / maxRecurrenceDays) * 100;

                return (
                  <div key={asset.assetId} className="mb-5 last:mb-0">
                    <div className="mb-2 flex justify-between">
                      <div>
                        <p className="text-sm font-semibold">{asset.assetId}</p>
                        <p className="text-xs text-slate-500">
                          {asset.location}
                        </p>
                      </div>

                      <p className="text-sm font-semibold">
                        {asset.averageDaysToRecurrence}{" "}
                        {asset.averageDaysToRecurrence === 1 ? "day" : "days"}
                      </p>
                    </div>

                    <div className="h-3 w-full rounded-full bg-slate-100">
                      <div
                        className="h-3 rounded-full bg-rose-500 transition-all"
                        style={{ width: `${barWidth}%` }}
                      />
                    </div>
                  </div>
                );
              })}

              <p className="mt-4 text-xs text-slate-500">
                Shorter recurrence time indicates that an issue returned sooner.
              </p>
            </div>
          )}

        {historicalLoading ? (
          <p className="text-sm text-slate-500">
            Calculating asset analytics...
          </p>
        ) : historicalError ? (
          <p className="text-sm text-rose-700">{historicalError}</p>
        ) : assetAnalytics.length === 0 ? (
          <p className="text-sm text-slate-500">
            No asset analytics available yet.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b bg-slate-50 text-slate-500">
                  <th className="p-3">Asset ID</th>
                  <th className="p-3">Location</th>
                  <th className="p-3">Recurring Issue Groups</th>
                  <th className="p-3">Average Days to Recurrence</th>
                </tr>
              </thead>

              <tbody>
                {assetAnalytics.map((asset) => (
                  <tr key={asset.assetId} className="border-b last:border-0">
                    <td className="p-3 font-medium">{asset.assetId}</td>

                    <td className="p-3">{asset.location}</td>

                    <td className="p-3 text-center">
                      {asset.recurrenceGroups}
                    </td>

                    <td className="p-3 font-semibold text-rose-700">
                      {asset.averageDaysToRecurrence}{" "}
                      {asset.averageDaysToRecurrence === 1 ? "day" : "days"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

export default Maintenance;
