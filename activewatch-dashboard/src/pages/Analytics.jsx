import React, {
  useEffect,
  useMemo,
  useState
} from "react";

import {
  BarChart3,
  Activity,
  Users,
  AlertTriangle,
  Eye,
  Car,
  Gauge,
  CalendarDays,
  Download,
  RefreshCw,
  Building2,
  ShieldCheck,
  TrendingUp,
  Clock,
  AlertCircle,
  Search,
  Navigation
} from "lucide-react";

import {
  collection,
  doc,
  getDoc,
  query,
  where,
  onSnapshot
} from "firebase/firestore";

import {
  onAuthStateChanged
} from "firebase/auth";

import { auth, db } from "../firebase";

import "./Analytics.css";

// =====================================================
// CONSTANTS
// =====================================================

const CATEGORIES = [
  {
    key: "drowsiness",
    label: "Drowsiness",
    color: "#008c85"
  },
  {
    key: "collision",
    label: "Collision Warning",
    color: "#ef6262"
  },
  {
    key: "tailgating",
    label: "Tailgating",
    color: "#f2ad45"
  },
  {
    key: "other",
    label: "Other Incidents",
    color: "#6495d9"
  }
];

// =====================================================
// HELPER FUNCTIONS
// =====================================================

function parseDate(value) {
  if (!value) return null;

  try {
    const date =
      typeof value.toDate === "function"
        ? value.toDate()
        : new Date(value);

    return Number.isNaN(date.getTime())
      ? null
      : date;

  } catch {
    return null;
  }
}

function getEventDate(event) {
  return (
    parseDate(event.occurredAtIso) ||
    parseDate(event.createdAt) ||
    parseDate(event.occurredAtLocal) ||
    parseDate(event.timestamp)
  );
}

function getCategory(event) {
  const type = String(
    event.type || ""
  ).toUpperCase();

  if (
    event.eventCategory === "drowsy" ||
    type.includes("DROWS") ||
    type.includes("FATIGUE") ||
    type === "EYES_CLOSED"
  ) {
    return "drowsiness";
  }

  if (
    type.includes("COLLISION") ||
    type === "FCW"
  ) {
    return "collision";
  }

  if (type.includes("TAILGAT")) {
    return "tailgating";
  }

  return "other";
}

function getSeverity(event) {
  const severity = String(
    event.severity || ""
  ).toLowerCase();

  if (
    ["critical", "high", "medium", "low"]
      .includes(severity)
  ) {
    return severity;
  }

  const category = getCategory(event);

  if (category === "drowsiness") {
    return "critical";
  }

  if (category === "collision") {
    return "high";
  }

  if (category === "tailgating") {
    return "medium";
  }

  return "unclassified";
}

function getDriverName(profile, uid) {
  return (
    profile?.fullName ||
    profile?.name ||
    profile?.email ||
    `Driver ${uid.slice(0, 8)}`
  );
}

function getVehicleName(profile) {
  const vehicle = profile?.vehicle;

  const name = [
    vehicle?.brand,
    vehicle?.model
  ].filter(Boolean).join(" ");

  return (
    name ||
    vehicle?.registrationNumber ||
    (
      typeof profile?.profile?.vehicle === "string"
        ? profile.profile.vehicle
        : ""
    ) ||
    "Not assigned"
  );
}

function startOfDay(date) {
  const result = new Date(date);

  result.setHours(0, 0, 0, 0);

  return result;
}

function dateKey(date) {
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0")
  ].join("-");
}

function formatDate(date) {
  if (!date) return "Not available";

  return date.toLocaleString();
}

function getAverage(events, field) {
  const values = events
    .map((event) => event[field])
    .filter(
      (value) =>
        typeof value === "number" &&
        Number.isFinite(value) &&
        value >= 0
    );

  return {
    value: values.length
      ? values.reduce((sum, value) => sum + value, 0) /
        values.length
      : null,

    count: values.length
  };
}

function formatAverage(result, unit) {
  return result.value === null
    ? "N/A"
    : `${result.value.toFixed(1)} ${unit}`;
}

function csvCell(value) {
  let text = String(value ?? "");

  // Prevent spreadsheet formula injection.
  if (/^\s*[=+\-@\t\r]/.test(text)) {
    text = "'" + text;
  }

  return `"${text.replace(/"/g, '""')}"`;
}

// =====================================================
// STAT CARD COMPONENT
// =====================================================

function StatCard({
  title,
  value,
  description,
  icon: Icon,
  color = "teal"
}) {
  return (
    <div className="an-stat-card">

      <div className="an-stat-top">

        <span className="an-stat-label">
          {title}
        </span>

        <div className={`an-stat-icon an-icon-${color}`}>
          <Icon size={21} strokeWidth={1.8} />
        </div>

      </div>

      <h2>{value}</h2>

      <p>{description}</p>

    </div>
  );
}

// =====================================================
// MAIN COMPONENT
// =====================================================

export default function Analytics() {

  const [companyId, setCompanyId] = useState("");
  const [companyName, setCompanyName] = useState("");

  const [assignments, setAssignments] = useState([]);
  const [profiles, setProfiles] = useState({});
  const [eventGroups, setEventGroups] = useState({});

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [dateRange, setDateRange] = useState("7");
  const [search, setSearch] = useState("");

  const [refreshKey, setRefreshKey] = useState(0);
  const [lastUpdated, setLastUpdated] = useState(null);

  // =====================================================
  // FIREBASE REAL-TIME COMPANY DATA
  // =====================================================

  useEffect(() => {

    let disposed = false;
    let authGeneration = 0;
    let assignmentGeneration = 0;

    let unsubscribeAssignments = null;
    let driverSubscriptions = [];

    const clearDriverSubscriptions = () => {
      driverSubscriptions.forEach(
        (unsubscribe) => unsubscribe()
      );

      driverSubscriptions = [];
    };

    const clearSubscriptions = () => {
      assignmentGeneration++;

      if (unsubscribeAssignments) {
        unsubscribeAssignments();
        unsubscribeAssignments = null;
      }

      clearDriverSubscriptions();
    };

    const resetData = () => {
      setAssignments([]);
      setProfiles({});
      setEventGroups({});
      setLastUpdated(null);
    };

    const unsubscribeAuth = onAuthStateChanged(
      auth,
      async (currentUser) => {

        const currentGeneration = ++authGeneration;

        clearSubscriptions();
        resetData();

        setCompanyId("");
        setCompanyName("");
        setLoading(true);
        setError("");

        const isCurrentAuth = () =>
          !disposed &&
          currentGeneration === authGeneration;

        if (!currentUser) {
          setError("Please sign in to continue.");
          setLoading(false);
          return;
        }

        try {

          // VERIFY COMPANY ADMIN

          const adminSnap = await getDoc(
            doc(db, "admins", currentUser.uid)
          );

          if (!isCurrentAuth()) return;

          if (!adminSnap.exists()) {
            throw new Error(
              "Administrator account not found."
            );
          }

          const adminData = adminSnap.data();

          if (
            adminData.role !== "admin" ||
            adminData.accountType !== "company_admin" ||
            adminData.active !== true ||
            typeof adminData.companyId !== "string" ||
            !adminData.companyId ||
            adminData.companyId.includes("/")
          ) {
            throw new Error(
              "You are not an authorized Company Admin."
            );
          }

          const currentCompanyId = adminData.companyId;

          // VERIFY COMPANY

          const companySnap = await getDoc(
            doc(db, "companies", currentCompanyId)
          );

          if (!isCurrentAuth()) return;

          if (!companySnap.exists()) {
            throw new Error("Company not found.");
          }

          const companyData = companySnap.data();

          if (companyData.active !== true) {
            throw new Error(
              "Your company account is inactive."
            );
          }

          setCompanyId(currentCompanyId);

          setCompanyName(
            companyData.name || "Company"
          );

          // FETCH COMPANY DRIVER ASSIGNMENTS

          const assignmentsQuery = query(
            collection(db, "driverAssignments"),
            where("companyId", "==", currentCompanyId)
          );

          unsubscribeAssignments = onSnapshot(
            assignmentsQuery,

            (snapshot) => {

              if (!isCurrentAuth()) return;

              const currentAssignmentGeneration =
                ++assignmentGeneration;

              clearDriverSubscriptions();
              resetData();

              setLoading(true);
              setError("");

              const isCurrentAssignment = () =>
                isCurrentAuth() &&
                currentAssignmentGeneration ===
                  assignmentGeneration;

              const activeAssignments = snapshot.docs
                .map((assignmentDoc) => ({
                  ...assignmentDoc.data(),
                  documentId: assignmentDoc.id
                }))
                .filter(
                  (assignment) =>
                    assignment.active === true
                );

              const uniqueAssignments = new Map();

              for (const assignment of activeAssignments) {

                if (
                  typeof assignment.uid !== "string" ||
                  !assignment.uid.trim() ||
                  assignment.uid.includes("/")
                ) {
                  setError(
                    "An invalid driver assignment was found."
                  );

                  setLoading(false);
                  return;
                }

                if (uniqueAssignments.has(assignment.uid)) {
                  setError(
                    "Duplicate active driver assignments were found."
                  );

                  setLoading(false);
                  return;
                }

                uniqueAssignments.set(
                  assignment.uid,
                  assignment
                );
              }

              const drivers = Array.from(
                uniqueAssignments.values()
              );

              setAssignments(drivers);

              if (drivers.length === 0) {
                setLoading(false);
                setLastUpdated(new Date());
                return;
              }

              // TRACK INITIAL FIREBASE RESPONSES

              const pending = new Set();

              drivers.forEach(({ uid }) => {
                pending.add(`${uid}:profile`);
                pending.add(`${uid}:road`);
                pending.add(`${uid}:drowsy`);
              });

              let failed = false;

              const markReady = (key) => {
                if (
                  !isCurrentAssignment() ||
                  failed
                ) return;

                pending.delete(key);

                setLastUpdated(new Date());

                if (pending.size === 0) {
                  setLoading(false);
                }
              };

              const handleSnapshotError = (err) => {
                if (!isCurrentAssignment()) return;

                failed = true;

                console.error(
                  "Analytics subscription error:",
                  err
                );

                setError(
                  "Unable to retrieve company analytics. " +
                  "Please check your connection and permissions."
                );

                setLoading(false);
              };

              drivers.forEach(({ uid }) => {

                // DRIVER PROFILE

                const unsubscribeProfile = onSnapshot(
                  doc(db, "users", uid),

                  (profileSnap) => {

                    if (!isCurrentAssignment()) return;

                    setProfiles((previous) => ({
                      ...previous,

                      [uid]: profileSnap.exists()
                        ? profileSnap.data()
                        : null
                    }));

                    markReady(`${uid}:profile`);
                  },

                  handleSnapshotError
                );

                driverSubscriptions.push(
                  unsubscribeProfile
                );

                // ROAD INCIDENTS

                const unsubscribeRoad = onSnapshot(
                  collection(
                    db,
                    "users",
                    uid,
                    "roadIncidents"
                  ),

                  (roadSnapshot) => {

                    if (!isCurrentAssignment()) return;

                    const events = roadSnapshot.docs.map(
                      (eventDoc) => ({
                        ...eventDoc.data(),
                        id: eventDoc.id,
                        driverUid: uid,
                        eventCategory: "road"
                      })
                    );

                    setEventGroups((previous) => ({
                      ...previous,
                      [`${uid}:road`]: events
                    }));

                    markReady(`${uid}:road`);
                  },

                  handleSnapshotError
                );

                driverSubscriptions.push(
                  unsubscribeRoad
                );

                // DROWSINESS EVENTS

                const unsubscribeDrowsy = onSnapshot(
                  collection(
                    db,
                    "users",
                    uid,
                    "drowsyEvents"
                  ),

                  (drowsySnapshot) => {

                    if (!isCurrentAssignment()) return;

                    const events = drowsySnapshot.docs.map(
                      (eventDoc) => ({
                        ...eventDoc.data(),
                        id: eventDoc.id,
                        driverUid: uid,
                        eventCategory: "drowsy"
                      })
                    );

                    setEventGroups((previous) => ({
                      ...previous,
                      [`${uid}:drowsy`]: events
                    }));

                    markReady(`${uid}:drowsy`);
                  },

                  handleSnapshotError
                );

                driverSubscriptions.push(
                  unsubscribeDrowsy
                );

              });

            },

            (err) => {

              if (!isCurrentAuth()) return;

              assignmentGeneration++;

              clearDriverSubscriptions();
              resetData();

              console.error(
                "Driver assignment error:",
                err
              );

              setError(
                "Unable to load company driver assignments."
              );

              setLoading(false);
            }
          );

        } catch (err) {

          if (!isCurrentAuth()) return;

          clearSubscriptions();
          resetData();

          console.error("Analytics error:", err);

          setError(
            err.message ||
            "Unable to load analytics."
          );

          setLoading(false);
        }
      }
    );

    return () => {
      disposed = true;
      authGeneration++;

      unsubscribeAuth();
      clearSubscriptions();
    };

  }, [refreshKey]);

  // =====================================================
  // COMBINE SAFETY EVENTS
  // =====================================================

  const allEvents = useMemo(() => {

    const activeUids = new Set(
      assignments.map(({ uid }) => uid)
    );

    return Object.values(eventGroups)
      .flat()
      .filter(
        (event) => activeUids.has(event.driverUid)
      )
      .map((event) => ({
        ...event,
        category: getCategory(event),
        severity: getSeverity(event),
        eventDate: getEventDate(event)
      }))
      .sort(
        (a, b) =>
          (b.eventDate?.getTime() || 0) -
          (a.eventDate?.getTime() || 0)
      );

  }, [eventGroups, assignments]);

  // =====================================================
  // DATE FILTER
  // =====================================================

  const filteredEvents = useMemo(() => {

    if (dateRange === "all") {
      return allEvents;
    }

    const days = Number(dateRange);

    const start = startOfDay(new Date());

    start.setDate(
      start.getDate() - (days - 1)
    );

    const end = startOfDay(new Date());

    end.setDate(end.getDate() + 1);

    return allEvents.filter(
      (event) =>
        event.eventDate &&
        event.eventDate >= start &&
        event.eventDate < end
    );

  }, [allEvents, dateRange]);

  // =====================================================
  // ANALYTICS STATISTICS
  // =====================================================

  const statistics = useMemo(() => {

    const counts = {
      drowsiness: 0,
      collision: 0,
      tailgating: 0,
      other: 0
    };

    let critical = 0;
    let high = 0;

    filteredEvents.forEach((event) => {

      counts[event.category]++;

      if (event.severity === "critical") {
        critical++;
      }

      if (event.severity === "high") {
        high++;
      }
    });

    const driversWithEvents = new Set(
      filteredEvents.map(
        (event) => event.driverUid
      )
    ).size;

    return {
      total: filteredEvents.length,
      ...counts,
      critical,
      high,
      driversWithEvents,

      averageSpeed: getAverage(
        filteredEvents,
        "ownSpeedKmh"
      ),

      averageDistance: getAverage(
        filteredEvents,
        "distanceMeters"
      ),

      averageTTC: getAverage(
        filteredEvents,
        "ttcSeconds"
      )
    };

  }, [filteredEvents]);

  // =====================================================
  // INCIDENT DISTRIBUTION
  // =====================================================

  const distribution = useMemo(() => {

    return CATEGORIES.map((category) => {

      const count = statistics[category.key];

      return {
        ...category,
        count,

        percentage: statistics.total
          ? (count / statistics.total) * 100
          : 0
      };
    });

  }, [statistics]);

  const donutBackground = useMemo(() => {

    if (!statistics.total) {
      return "#e9efee";
    }

    let offset = 0;

    const segments = distribution
      .filter((item) => item.count > 0)
      .map((item) => {

        const start = offset;

        offset += item.percentage;

        return (
          `${item.color} ${start}% ${offset}%`
        );
      });

    return `conic-gradient(${segments.join(", ")})`;

  }, [distribution, statistics.total]);

  // =====================================================
  // DAILY INCIDENT TREND
  // =====================================================

  const trendData = useMemo(() => {

    const days =
      dateRange === "all"
        ? 30
        : Number(dateRange);

    const today = startOfDay(new Date());

    const dailyData = new Map();

    for (let i = days - 1; i >= 0; i--) {

      const date = new Date(today);

      date.setDate(date.getDate() - i);

      dailyData.set(dateKey(date), {
        key: dateKey(date),

        label: date.toLocaleDateString(
          "en-US",
          {
            month: "short",
            day: "numeric"
          }
        ),

        drowsiness: 0,
        collision: 0,
        tailgating: 0,
        other: 0,
        total: 0
      });
    }

    filteredEvents.forEach((event) => {

      if (!event.eventDate) return;

      const day = dailyData.get(
        dateKey(event.eventDate)
      );

      if (!day) return;

      day[event.category]++;
      day.total++;
    });

    return Array.from(dailyData.values());

  }, [filteredEvents, dateRange]);

  const maxDailyCount = Math.max(
    4,
    Math.ceil(
      Math.max(
        0,
        ...trendData.map((day) => day.total)
      ) / 4
    ) * 4
  );

  // =====================================================
  // DRIVER-WISE ANALYTICS
  // =====================================================

  const driverAnalytics = useMemo(() => {

    const drivers = new Map();

    assignments.forEach(({ uid }) => {

      drivers.set(uid, {
        uid,

        name: getDriverName(
          profiles[uid],
          uid
        ),

        vehicle: getVehicleName(
          profiles[uid]
        ),

        total: 0,
        drowsiness: 0,
        collision: 0,
        tailgating: 0,
        other: 0,
        critical: 0,
        latestEvent: null
      });
    });

    filteredEvents.forEach((event) => {

      const driver = drivers.get(
        event.driverUid
      );

      if (!driver) return;

      driver.total++;
      driver[event.category]++;

      if (event.severity === "critical") {
        driver.critical++;
      }

      if (
        event.eventDate &&
        (
          !driver.latestEvent ||
          event.eventDate > driver.latestEvent
        )
      ) {
        driver.latestEvent = event.eventDate;
      }

    });

    return Array.from(drivers.values())
      .sort(
        (a, b) =>
          b.total - a.total ||
          a.name.localeCompare(b.name)
      );

  }, [assignments, profiles, filteredEvents]);

  const filteredDrivers = useMemo(() => {

    const term = search.trim().toLowerCase();

    if (!term) return driverAnalytics;

    return driverAnalytics.filter((driver) =>
      [
        driver.name,
        driver.uid,
        driver.vehicle
      ].some((value) =>
        String(value)
          .toLowerCase()
          .includes(term)
      )
    );

  }, [driverAnalytics, search]);

  const missingProfiles = assignments.filter(
    ({ uid }) => profiles[uid] === null
  ).length;

  const undatedEvents = allEvents.filter(
    (event) => !event.eventDate
  ).length;

  // =====================================================
  // EXPORT ANALYTICS CSV
  // =====================================================

  const exportAnalytics = () => {

    const rows = [
      [
        "Company",
        "Date Range",
        "Driver UID",
        "Driver Name",
        "Vehicle",
        "Total Incidents",
        "Drowsiness",
        "Collision Warnings",
        "Tailgating",
        "Other Incidents",
        "Critical Events",
        "Latest Event"
      ],

      ...filteredDrivers.map((driver) => [
        companyName,
        dateRange === "all"
          ? "All Time"
          : `Last ${dateRange} Day(s)`,
        driver.uid,
        driver.name,
        driver.vehicle,
        driver.total,
        driver.drowsiness,
        driver.collision,
        driver.tailgating,
        driver.other,
        driver.critical,
        driver.latestEvent?.toISOString() || ""
      ])
    ];

    const csv = rows
      .map((row) =>
        row.map(csvCell).join(",")
      )
      .join("\r\n");

    const blob = new Blob(
      ["\uFEFF", csv],
      {
        type: "text/csv;charset=utf-8;"
      }
    );

    const url = URL.createObjectURL(blob);

    const link = document.createElement("a");

    link.href = url;

    link.download =
      `activewatch-analytics-${dateKey(new Date())}.csv`;

    document.body.appendChild(link);

    link.click();
    link.remove();

    setTimeout(
      () => URL.revokeObjectURL(url),
      1000
    );
  };

  // =====================================================
  // LOADING STATE
  // =====================================================

  if (loading) {
    return (
      <div className="an-page">

        <div className="an-state-card">

          <RefreshCw
            size={34}
            className="an-spinner"
          />

          <h3>Loading Analytics</h3>

          <p>
            Retrieving your company safety data
            from Firebase.
          </p>

        </div>

      </div>
    );
  }

  // =====================================================
  // ERROR STATE
  // =====================================================

  if (error) {
    return (
      <div className="an-page">

        <div className="an-state-card an-error-state">

          <AlertCircle size={36} />

          <h3>Unable to Load Analytics</h3>

          <p>{error}</p>

          <button
            className="an-primary-button"
            onClick={() =>
              setRefreshKey((value) => value + 1)
            }
          >
            <RefreshCw size={16} />
            Try Again
          </button>

        </div>

      </div>
    );
  }

  // =====================================================
  // ANALYTICS INTERFACE
  // =====================================================

  return (
    <div className="an-page">

      {/* PAGE HEADER */}

      <div className="an-page-header">

        <div className="an-heading">

          <div className="an-eyebrow">
            <BarChart3 size={16} />
            FLEET INTELLIGENCE
          </div>

          <h1>Analytics</h1>

          <p>
            Monitor driver safety trends, fleet incidents
            and driving behavior.
          </p>

        </div>

        <div className="an-header-actions">

          <button
            className="an-secondary-button"
            onClick={() =>
              setRefreshKey((value) => value + 1)
            }
          >
            <RefreshCw size={16} />
            Refresh
          </button>

          <button
            className="an-primary-button"
            onClick={exportAnalytics}
            disabled={!filteredDrivers.length}
          >
            <Download size={17} />
            Export Analytics
          </button>

        </div>

      </div>

      {/* COMPANY INFORMATION */}

      <div className="an-company-banner">

        <div className="an-company-info">

          <div className="an-company-icon">
            <Building2 size={23} />
          </div>

          <div>
            <h3>{companyName}</h3>
            <p>Company Fleet Analytics</p>
          </div>

        </div>

        <div className="an-company-status">
          <ShieldCheck size={17} />
          Company Workspace
        </div>

      </div>

      {/* FILTER TOOLBAR */}

      <div className="an-filter-bar">

        <div className="an-filter-left">

          <CalendarDays size={19} />

          <span>Reporting Period</span>

          <select
            value={dateRange}
            onChange={(e) =>
              setDateRange(e.target.value)
            }
            aria-label="Reporting period"
          >
            <option value="1">Today</option>
            <option value="7">Last 7 Days</option>
            <option value="30">Last 30 Days</option>
            <option value="all">All Time</option>
          </select>

        </div>

        <div className="an-live-status">

          <span className="an-live-dot" />

          Firebase Listener Active

        </div>

      </div>

      {/* EMPTY ASSIGNMENTS */}

      {assignments.length === 0 && (
        <div className="an-notice">
          <Users size={20} />

          <div>
            <strong>No active drivers assigned</strong>

            <p>
              Analytics will become available when
              drivers are assigned to this company
              and safety events are recorded.
            </p>
          </div>
        </div>
      )}

      {/* DATA QUALITY NOTICE */}

      {missingProfiles > 0 && (
        <div className="an-notice">
          <AlertCircle size={20} />

          <div>
            <strong>Missing driver profiles</strong>

            <p>
              {missingProfiles} active assignment(s)
              do not have a corresponding user profile.
            </p>
          </div>
        </div>
      )}

      {undatedEvents > 0 && dateRange !== "all" && (
        <div className="an-notice">
          <Clock size={20} />

          <div>
            <strong>Events without valid dates</strong>

            <p>
              {undatedEvents} event(s) are excluded
              from date-filtered analytics.
            </p>
          </div>
        </div>
      )}

      {/* PRIMARY STATISTICS */}

      <div className="an-stats-grid">

        <StatCard
          title="Total Incidents"
          value={statistics.total}
          description="Recorded safety events"
          icon={Activity}
          color="teal"
        />

        <StatCard
          title="Drowsiness Events"
          value={statistics.drowsiness}
          description="Driver fatigue alerts"
          icon={Eye}
          color="purple"
        />

        <StatCard
          title="Collision Warnings"
          value={statistics.collision}
          description="Potential collision alerts"
          icon={AlertTriangle}
          color="red"
        />

        <StatCard
          title="Tailgating Events"
          value={statistics.tailgating}
          description="Unsafe following alerts"
          icon={Car}
          color="orange"
        />

      </div>

      {/* SECONDARY STATISTICS */}

      <div className="an-stats-grid">

        <StatCard
          title="Assigned Drivers"
          value={assignments.length}
          description="Active company assignments"
          icon={Users}
          color="blue"
        />

        <StatCard
          title="Drivers With Events"
          value={statistics.driversWithEvents}
          description="During selected period"
          icon={TrendingUp}
          color="teal"
        />

        <StatCard
          title="Critical Events"
          value={statistics.critical}
          description="Critical severity classification"
          icon={AlertTriangle}
          color="red"
        />

        <StatCard
          title="Other Incidents"
          value={statistics.other}
          description="Other recorded safety alerts"
          icon={Activity}
          color="blue"
        />

      </div>

      {/* CHART SECTION */}

      <div className="an-charts-grid">

        {/* INCIDENT TREND CHART */}

        <section className="an-panel">

          <div className="an-panel-header">

            <div>
              <h2>Incident Trends</h2>

              <p>
                {dateRange === "all"
                  ? "Daily events over the last 30 days"
                  : "Daily safety event distribution"}
              </p>
            </div>

            <div className="an-panel-icon">
              <BarChart3 size={20} />
            </div>

          </div>

          <div className="an-chart-legend">

            {CATEGORIES.map((category) => (
              <div
                className="an-legend-item"
                key={category.key}
              >
                <span
                  style={{
                    backgroundColor: category.color
                  }}
                />

                {category.label}
              </div>
            ))}

          </div>

          <div className="an-chart-scroll">

            <div
              className="an-chart"
              style={{
                minWidth: Math.max(
                  340,
                  trendData.length * 37
                )
              }}
            >

              <div className="an-chart-axis">

                {[4, 3, 2, 1, 0].map((step) => (
                  <span key={step}>
                    {(maxDailyCount / 4) * step}
                  </span>
                ))}

              </div>

              <div className="an-chart-content">

                <div className="an-chart-gridlines">

                  {[0, 1, 2, 3, 4].map((line) => (
                    <div key={line} />
                  ))}

                </div>

                <div className="an-chart-bars">

                  {trendData.map((day) => (

                    <div
                      className="an-bar-column"
                      key={day.key}
                    >

                      <div
                        className="an-bar-track"
                        title={
                          `${day.label}: ` +
                          `${day.total} total events, ` +
                          `${day.drowsiness} drowsiness, ` +
                          `${day.collision} collision, ` +
                          `${day.tailgating} tailgating, ` +
                          `${day.other} other`
                        }
                      >

                        {day.total > 0 && (
                          <div
                            className="an-stacked-bar"
                            style={{
                              height:
                                `${day.total /
                                  maxDailyCount * 100}%`
                            }}
                          >

                            {CATEGORIES.map((category) =>

                              day[category.key] > 0 && (
                                <div
                                  key={category.key}
                                  style={{
                                    backgroundColor:
                                      category.color,

                                    flex:
                                      day[category.key]
                                  }}
                                />
                              )

                            )}

                          </div>
                        )}

                      </div>

                      <span className="an-bar-label">
                        {day.label}
                      </span>

                    </div>

                  ))}

                </div>

              </div>

            </div>

          </div>

          {trendData.every(
            (day) => day.total === 0
          ) && (
            <div className="an-chart-empty">
              No dated incidents in this chart period.
            </div>
          )}

        </section>

        {/* INCIDENT DISTRIBUTION */}

        <section className="an-panel">

          <div className="an-panel-header">

            <div>
              <h2>Incident Distribution</h2>
              <p>Breakdown by incident category</p>
            </div>

            <div className="an-panel-icon">
              <Activity size={20} />
            </div>

          </div>

          <div className="an-donut-container">

            <div
              className="an-donut"
              style={{
                background: donutBackground
              }}
              role="img"
              aria-label={
                distribution.map(
                  (item) =>
                    `${item.label}: ${item.count}`
                ).join(", ")
              }
            >

              <div className="an-donut-center">

                <strong>{statistics.total}</strong>

                <span>Total Incidents</span>

              </div>

            </div>

          </div>

          <div className="an-distribution-list">

            {distribution.map((item) => (

              <div
                className="an-distribution-row"
                key={item.key}
              >

                <div className="an-distribution-name">

                  <span
                    className="an-color-dot"
                    style={{
                      backgroundColor: item.color
                    }}
                  />

                  {item.label}

                </div>

                <div className="an-distribution-value">

                  <strong>{item.count}</strong>

                  <span>
                    {item.percentage.toFixed(1)}%
                  </span>

                </div>

              </div>

            ))}

          </div>

        </section>

      </div>

      {/* TELEMETRY ANALYTICS */}

      <section className="an-panel an-telemetry-panel">

        <div className="an-panel-header">

          <div>
            <h2>Driving Telemetry</h2>

            <p>
              Average measurements from recorded
              safety events.
            </p>
          </div>

          <div className="an-panel-icon">
            <Gauge size={20} />
          </div>

        </div>

        <div className="an-telemetry-grid">

          <div className="an-telemetry-card">

            <div className="an-telemetry-icon">
              <Gauge size={24} />
            </div>

            <span>Average Recorded Speed</span>

            <strong>
              {formatAverage(
                statistics.averageSpeed,
                "km/h"
              )}
            </strong>

            <p>
              {statistics.averageSpeed.count}
              {" valid measurements"}
            </p>

          </div>

          <div className="an-telemetry-card">

            <div className="an-telemetry-icon">
              <Navigation size={24} />
            </div>

            <span>Average Following Distance</span>

            <strong>
              {formatAverage(
                statistics.averageDistance,
                "m"
              )}
            </strong>

            <p>
              {statistics.averageDistance.count}
              {" valid measurements"}
            </p>

          </div>

          <div className="an-telemetry-card">

            <div className="an-telemetry-icon">
              <Clock size={24} />
            </div>

            <span>Average Time to Collision</span>

            <strong>
              {formatAverage(
                statistics.averageTTC,
                "s"
              )}
            </strong>

            <p>
              {statistics.averageTTC.count}
              {" valid measurements"}
            </p>

          </div>

        </div>

        <div className="an-information-note">

          <AlertCircle size={16} />

          These averages represent available
          incident measurements, not continuous
          driving or complete trip statistics.

        </div>

      </section>

      {/* DRIVER ANALYTICS TABLE */}

      <section className="an-panel an-driver-panel">

        <div className="an-panel-header">

          <div>
            <h2>Driver Safety Analytics</h2>

            <p>
              Compare recorded safety events
              across assigned drivers.
            </p>
          </div>

          <div className="an-search">

            <Search size={17} />

            <input
              type="search"
              placeholder="Search drivers..."
              value={search}
              onChange={(e) =>
                setSearch(e.target.value)
              }
              aria-label="Search drivers"
            />

          </div>

        </div>

        <div className="an-table-wrapper">

          <table className="an-table">

            <thead>
              <tr>
                <th>Driver</th>
                <th>Vehicle</th>
                <th>Drowsiness</th>
                <th>Collision</th>
                <th>Tailgating</th>
                <th>Other</th>
                <th>Total</th>
                <th>Critical</th>
                <th>Latest Event</th>
              </tr>
            </thead>

            <tbody>

              {filteredDrivers.length === 0 ? (

                <tr>
                  <td
                    colSpan={9}
                    className="an-table-empty"
                  >

                    <Users size={28} />

                    <p>No matching drivers found.</p>

                  </td>
                </tr>

              ) : (

                filteredDrivers.map((driver) => (

                  <tr key={driver.uid}>

                    <td>

                      <div className="an-driver-cell">

                        <div className="an-driver-avatar">
                          {driver.name
                            .split(/\s+/)
                            .slice(0, 2)
                            .map((word) => word[0])
                            .join("")
                            .toUpperCase()}
                        </div>

                        <div>
                          <strong>
                            {driver.name}
                          </strong>

                          <span title={driver.uid}>
                            {driver.uid.slice(0, 12)}...
                          </span>
                        </div>

                      </div>

                    </td>

                    <td>{driver.vehicle}</td>

                    <td>
                      <span className="an-count an-count-teal">
                        {driver.drowsiness}
                      </span>
                    </td>

                    <td>
                      <span className="an-count an-count-red">
                        {driver.collision}
                      </span>
                    </td>

                    <td>
                      <span className="an-count an-count-orange">
                        {driver.tailgating}
                      </span>
                    </td>

                    <td>{driver.other}</td>

                    <td>
                      <strong>{driver.total}</strong>
                    </td>

                    <td>
                      <span className="an-count an-count-red">
                        {driver.critical}
                      </span>
                    </td>

                    <td className="an-date-cell">
                      {formatDate(driver.latestEvent)}
                    </td>

                  </tr>

                ))

              )}

            </tbody>

          </table>

        </div>

        <div className="an-table-footer">

          <span>
            Showing {filteredDrivers.length} of
            {" "}{driverAnalytics.length} drivers
          </span>

          <span>
            Sorted by total recorded incidents
          </span>

        </div>

      </section>

      {/* ANALYTICS FOOTER */}

      <div className="an-page-footer">

        <div>
          <ShieldCheck size={16} />

          Company ID: {companyId}
        </div>

        <div>
          <Clock size={15} />

          Last data received:
          {" "}
          {formatDate(lastUpdated)}
        </div>

      </div>

    </div>
  );
}