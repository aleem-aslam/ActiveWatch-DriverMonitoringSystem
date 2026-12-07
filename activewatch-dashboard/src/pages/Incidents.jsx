import React, {
  useEffect,
  useMemo,
  useState
} from "react";

import {
  Activity,
  AlertTriangle,
  AlertCircle,
  Eye,
  Car,
  Users,
  Search,
  RefreshCw,
  Download,
  CalendarDays,
  Building2,
  ShieldCheck,
  UserRound,
  Gauge,
  MapPin,
  Clock,
  Smartphone,
  ExternalLink,
  ChevronLeft,
  ChevronRight,
  X,
  Hash,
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

import { onAuthStateChanged } from "firebase/auth";
import { auth, db } from "../firebase";

import "./Incidents.css";

// =====================================================
// CONFIGURATION
// =====================================================

const PAGE_SIZE = 10;

// =====================================================
// HELPER FUNCTIONS
// =====================================================

function parseDate(value) {
  if (!value) return null;

  const date = value?.toDate
    ? value.toDate()
    : new Date(value);

  return Number.isNaN(date.getTime()) ? null : date;
}

function getIncidentDate(event) {
  return (
    parseDate(event.occurredAtIso) ||
    parseDate(event.createdAt) ||
    parseDate(event.occurredAtLocal) ||
    parseDate(event.timestamp)
  );
}

function formatDate(date) {
  if (!date) return "Not available";

  return date.toLocaleDateString("en-US", {
    day: "2-digit",
    month: "short",
    year: "numeric"
  });
}

function formatTime(date) {
  if (!date) return "—";

  return date.toLocaleTimeString("en-US", {
    hour: "2-digit",
    minute: "2-digit"
  });
}

function formatNumber(value, unit = "", decimals = 1) {
  if (
    typeof value !== "number" ||
    !Number.isFinite(value) ||
    value < 0
  ) {
    return "Not available";
  }

  return `${value.toFixed(decimals)}${unit ? ` ${unit}` : ""}`;
}

function validCoordinates(latitude, longitude) {
  return (
    typeof latitude === "number" &&
    typeof longitude === "number" &&
    Number.isFinite(latitude) &&
    Number.isFinite(longitude) &&
    latitude >= -90 &&
    latitude <= 90 &&
    longitude >= -180 &&
    longitude <= 180
  );
}

function getVehicleName(profile) {
  const vehicle = profile?.vehicle || {};

  return (
    [vehicle.brand, vehicle.model]
      .filter(Boolean)
      .join(" ") ||
    (
      typeof profile?.profile?.vehicle === "string"
        ? profile.profile.vehicle
        : ""
    ) ||
    "Not assigned"
  );
}

function getIncidentCategory(event) {
  const type = String(event.type || "")
    .trim()
    .toUpperCase();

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

function getIncidentLabel(event, category) {
  switch (category) {
    case "drowsiness":
      return "Drowsiness Detected";

    case "collision":
      return "Collision Warning";

    case "tailgating":
      return "Tailgating";

    default:
      return String(event.type || "Road Incident")
        .replace(/_/g, " ")
        .toLowerCase()
        .replace(/\b\w/g, (letter) =>
          letter.toUpperCase()
        );
  }
}

// Display classification only.
// This does not represent a verified accident outcome.
function getSeverity(event, category) {
  const recordedSeverity = String(
    event.severity || ""
  ).toLowerCase();

  const validSeverities = [
    "critical",
    "high",
    "medium",
    "low"
  ];

  if (validSeverities.includes(recordedSeverity)) {
    return (
      recordedSeverity.charAt(0).toUpperCase() +
      recordedSeverity.slice(1)
    );
  }

  if (category === "drowsiness") return "Critical";
  if (category === "collision") return "High";
  if (category === "tailgating") return "Medium";

  return "Unclassified";
}

function getCategoryIcon(category) {
  switch (category) {
    case "drowsiness":
      return Eye;

    case "collision":
      return Car;

    case "tailgating":
      return AlertTriangle;

    default:
      return Activity;
  }
}

function matchesDateRange(date, range) {
  if (range === "all") return true;
  if (!date) return false;

  const start = new Date();
  start.setHours(0, 0, 0, 0);

  const end = new Date(start);
  end.setDate(end.getDate() + 1);

  if (range === "7days") {
    start.setDate(start.getDate() - 6);
  }

  if (range === "30days") {
    start.setDate(start.getDate() - 29);
  }

  return date >= start && date < end;
}

function escapeCSV(value) {
  let text = String(value ?? "");

  // Prevent spreadsheet formula injection.
  if (/^\s*[=+\-@]/.test(text)) {
    text = "'" + text;
  }

  return `"${text.replace(/"/g, '""')}"`;
}

// =====================================================
// MAIN COMPONENT
// =====================================================

function Incidents() {
  const [companyId, setCompanyId] = useState("");
  const [companyName, setCompanyName] = useState("");

  const [assignments, setAssignments] = useState([]);
  const [profiles, setProfiles] = useState({});
  const [roadIncidents, setRoadIncidents] = useState({});
  const [drowsyEvents, setDrowsyEvents] = useState({});

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);
  const [lastUpdated, setLastUpdated] = useState(null);

  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState("all");
  const [severityFilter, setSeverityFilter] =
    useState("all");

  const [dateFilter, setDateFilter] = useState("all");
  const [currentPage, setCurrentPage] = useState(1);

  const [selectedIncidentId, setSelectedIncidentId] =
    useState(null);

  // ===================================================
  // FIREBASE REAL-TIME LISTENERS
  // ===================================================

  useEffect(() => {
    let disposed = false;
    let authGeneration = 0;
    let assignmentGeneration = 0;

    let unsubscribeAssignments = null;
    let driverUnsubscribers = [];

    const clearDriverListeners = () => {
      driverUnsubscribers.forEach((unsubscribe) =>
        unsubscribe()
      );

      driverUnsubscribers = [];
    };

    const clearListeners = () => {
      assignmentGeneration += 1;

      if (unsubscribeAssignments) {
        unsubscribeAssignments();
        unsubscribeAssignments = null;
      }

      clearDriverListeners();
    };

    const resetData = () => {
      setAssignments([]);
      setProfiles({});
      setRoadIncidents({});
      setDrowsyEvents({});
      setSelectedIncidentId(null);
      setLastUpdated(null);
      setCurrentPage(1);
    };

    const unsubscribeAuth = onAuthStateChanged(
      auth,
      async (currentUser) => {
        const generation = ++authGeneration;

        clearListeners();
        resetData();

        setCompanyId("");
        setCompanyName("");
        setLoading(true);
        setError("");

        const isCurrent = () =>
          !disposed &&
          generation === authGeneration;

        if (!currentUser) {
          setError("Please sign in to access incidents.");
          setLoading(false);
          return;
        }

        try {
          // Verify administrator account.
          const adminSnapshot = await getDoc(
            doc(db, "admins", currentUser.uid)
          );

          if (!isCurrent()) return;

          if (!adminSnapshot.exists()) {
            throw new Error(
              "Administrator account not found."
            );
          }

          const adminData = adminSnapshot.data();

          if (
            adminData.role !== "admin" ||
            adminData.accountType !== "company_admin" ||
            adminData.active !== true ||
            !adminData.companyId
          ) {
            throw new Error(
              "Company administrator access denied."
            );
          }

          const currentCompanyId = adminData.companyId;

          // Retrieve company information.
          const companySnapshot = await getDoc(
            doc(db, "companies", currentCompanyId)
          );

          if (!isCurrent()) return;

          if (!companySnapshot.exists()) {
            throw new Error("Company record not found.");
          }

          const companyData = companySnapshot.data();

          if (companyData.active !== true) {
            throw new Error(
              "Your company account is inactive."
            );
          }

          setCompanyId(currentCompanyId);
          setCompanyName(companyData.name || "Company");

          // Retrieve company-specific assignments.
          const assignmentsQuery = query(
            collection(db, "driverAssignments"),
            where("companyId", "==", currentCompanyId)
          );

          unsubscribeAssignments = onSnapshot(
            assignmentsQuery,

            (snapshot) => {
              if (!isCurrent()) return;

              const version = ++assignmentGeneration;

              clearDriverListeners();
              resetData();

              setLoading(true);
              setError("");

              const isAssignmentCurrent = () =>
                isCurrent() &&
                version === assignmentGeneration;

              const activeAssignments = snapshot.docs
                .map((document) => ({
                  ...document.data(),
                  documentId: document.id
                }))
                .filter(
                  (assignment) =>
                    assignment.active === true
                );

              const validAssignments =
                activeAssignments.filter(
                  (assignment) =>
                    typeof assignment.uid === "string" &&
                    assignment.uid.trim() !== "" &&
                    !assignment.uid.includes("/")
                );

              const uniqueIds = new Set(
                validAssignments.map(
                  (assignment) => assignment.uid
                )
              );

              if (
                validAssignments.length !==
                  activeAssignments.length ||
                uniqueIds.size !== validAssignments.length
              ) {
                setError(
                  "Invalid or duplicate driver assignments found."
                );

                setLoading(false);
                return;
              }

              setAssignments(validAssignments);

              if (validAssignments.length === 0) {
                setLoading(false);
                setLastUpdated(new Date());
                return;
              }

              const pending = new Set();

              validAssignments.forEach(({ uid }) => {
                pending.add(`${uid}:profile`);
                pending.add(`${uid}:road`);
                pending.add(`${uid}:drowsy`);
              });

              const markReady = (key) => {
                if (!isAssignmentCurrent()) return;

                pending.delete(key);
                setLastUpdated(new Date());

                if (pending.size === 0) {
                  setLoading(false);
                }
              };

              const handleListenerError = (key, err) => {
                if (!isAssignmentCurrent()) return;

                console.error(
                  "Incident listener error:",
                  err
                );

                setError(
                  "Some incident records could not be loaded. Check Firebase permissions."
                );

                markReady(key);
              };

              validAssignments.forEach(({ uid }) => {
                // Driver profile listener.
                const unsubscribeProfile = onSnapshot(
                  doc(db, "users", uid),

                  (profileSnapshot) => {
                    if (!isAssignmentCurrent()) return;

                    setProfiles((previous) => {
                      const updated = { ...previous };

                      if (profileSnapshot.exists()) {
                        updated[uid] =
                          profileSnapshot.data();
                      } else {
                        delete updated[uid];
                      }

                      return updated;
                    });

                    markReady(`${uid}:profile`);
                  },

                  (err) =>
                    handleListenerError(
                      `${uid}:profile`,
                      err
                    )
                );

                driverUnsubscribers.push(
                  unsubscribeProfile
                );

                // Road incident listener.
                const unsubscribeRoad = onSnapshot(
                  collection(
                    db,
                    "users",
                    uid,
                    "roadIncidents"
                  ),

                  (roadSnapshot) => {
                    if (!isAssignmentCurrent()) return;

                    const records = roadSnapshot.docs.map(
                      (document) => ({
                        ...document.data(),
                        id: document.id,
                        driverUid: uid,
                        eventCategory: "road"
                      })
                    );

                    setRoadIncidents((previous) => ({
                      ...previous,
                      [uid]: records
                    }));

                    markReady(`${uid}:road`);
                  },

                  (err) =>
                    handleListenerError(
                      `${uid}:road`,
                      err
                    )
                );

                driverUnsubscribers.push(
                  unsubscribeRoad
                );

                // Drowsiness event listener.
                const unsubscribeDrowsy = onSnapshot(
                  collection(
                    db,
                    "users",
                    uid,
                    "drowsyEvents"
                  ),

                  (drowsySnapshot) => {
                    if (!isAssignmentCurrent()) return;

                    const records = drowsySnapshot.docs.map(
                      (document) => ({
                        ...document.data(),
                        id: document.id,
                        driverUid: uid,
                        eventCategory: "drowsy"
                      })
                    );

                    setDrowsyEvents((previous) => ({
                      ...previous,
                      [uid]: records
                    }));

                    markReady(`${uid}:drowsy`);
                  },

                  (err) =>
                    handleListenerError(
                      `${uid}:drowsy`,
                      err
                    )
                );

                driverUnsubscribers.push(
                  unsubscribeDrowsy
                );
              });
            },

            (err) => {
              if (!isCurrent()) return;

              assignmentGeneration += 1;

              clearDriverListeners();
              resetData();

              console.error(
                "Assignment listener error:",
                err
              );

              setError(
                "Unable to retrieve company driver assignments."
              );

              setLoading(false);
            }
          );
        } catch (err) {
          if (!isCurrent()) return;

          console.error("Incidents page error:", err);

          setError(
            err.message || "Unable to load incidents."
          );

          setLoading(false);
        }
      }
    );

    return () => {
      disposed = true;
      authGeneration += 1;

      unsubscribeAuth();
      clearListeners();
    };
  }, [refreshKey]);

  // ===================================================
  // COMBINE INCIDENT RECORDS
  // ===================================================

  const incidents = useMemo(() => {
    const assignedUids = new Set(
      assignments.map((assignment) => assignment.uid)
    );

    const events = [
      ...Object.values(roadIncidents).flat(),
      ...Object.values(drowsyEvents).flat()
    ];

    return events
      .filter((event) =>
        assignedUids.has(event.driverUid)
      )
      .map((event) => {
        const profile = profiles[event.driverUid] || {};
        const category = getIncidentCategory(event);

        return {
          ...event,

          uniqueId:
            `${event.driverUid}-${event.eventCategory}-${event.id}`,

          driverName:
            profile.fullName ||
            profile.name ||
            profile.email ||
            "Unknown Driver",

          driverEmail:
            profile.email || "Not available",

          vehicle: getVehicleName(profile),

          registration:
            profile.vehicle?.registrationNumber ||
            "Not available",

          category,

          label: getIncidentLabel(event, category),

          severity: getSeverity(event, category),

          date: getIncidentDate(event),

          hasLocation: validCoordinates(
            event.latitude,
            event.longitude
          )
        };
      })
      .sort(
        (a, b) =>
          (b.date?.getTime() || 0) -
          (a.date?.getTime() || 0)
      );
  }, [
    assignments,
    profiles,
    roadIncidents,
    drowsyEvents
  ]);

  // ===================================================
  // STATISTICS
  // ===================================================

  const totalIncidents = incidents.length;

  const drowsinessCount = incidents.filter(
    (incident) =>
      incident.category === "drowsiness"
  ).length;

  const collisionCount = incidents.filter(
    (incident) =>
      incident.category === "collision"
  ).length;

  const tailgatingCount = incidents.filter(
    (incident) =>
      incident.category === "tailgating"
  ).length;

  const criticalCount = incidents.filter(
    (incident) =>
      incident.severity === "Critical"
  ).length;

  const stats = [
    {
      label: "Total Incidents",
      value: totalIncidents,
      icon: Activity,
      color: "teal",
      description: "All recorded safety events"
    },
    {
      label: "Drowsiness Events",
      value: drowsinessCount,
      icon: Eye,
      color: "red",
      description: "Driver drowsiness alerts"
    },
    {
      label: "Collision Warnings",
      value: collisionCount,
      icon: Car,
      color: "orange",
      description: "Potential collision alerts"
    },
    {
      label: "Tailgating Events",
      value: tailgatingCount,
      icon: AlertTriangle,
      color: "blue",
      description: "Unsafe following distance alerts"
    }
  ];

  // ===================================================
  // SEARCH AND FILTERS
  // ===================================================

  const filteredIncidents = useMemo(() => {
    const keyword = search.trim().toLowerCase();

    return incidents.filter((incident) => {
      const matchesSearch = [
        incident.driverName,
        incident.driverEmail,
        incident.driverUid,
        incident.vehicle,
        incident.registration,
        incident.label,
        incident.id
      ].some((value) =>
        String(value || "")
          .toLowerCase()
          .includes(keyword)
      );

      const matchesType =
        typeFilter === "all" ||
        incident.category === typeFilter;

      const matchesSeverity =
        severityFilter === "all" ||
        incident.severity.toLowerCase() ===
          severityFilter;

      const matchesDate = matchesDateRange(
        incident.date,
        dateFilter
      );

      return (
        matchesSearch &&
        matchesType &&
        matchesSeverity &&
        matchesDate
      );
    });
  }, [
    incidents,
    search,
    typeFilter,
    severityFilter,
    dateFilter
  ]);

  // ===================================================
  // PAGINATION
  // ===================================================

  const totalPages = Math.max(
    1,
    Math.ceil(filteredIncidents.length / PAGE_SIZE)
  );

  const safePage = Math.min(currentPage, totalPages);

  const paginatedIncidents = filteredIncidents.slice(
    (safePage - 1) * PAGE_SIZE,
    safePage * PAGE_SIZE
  );

  useEffect(() => {
    setCurrentPage(1);
  }, [
    search,
    typeFilter,
    severityFilter,
    dateFilter
  ]);

  const selectedIncident = incidents.find(
    (incident) =>
      incident.uniqueId === selectedIncidentId
  );

  // ===================================================
  // MODAL KEYBOARD SUPPORT
  // ===================================================

  useEffect(() => {
    if (!selectedIncidentId) return;

    const handleKeyDown = (event) => {
      if (event.key === "Escape") {
        setSelectedIncidentId(null);
      }
    };

    window.addEventListener(
      "keydown",
      handleKeyDown
    );

    return () => {
      window.removeEventListener(
        "keydown",
        handleKeyDown
      );
    };
  }, [selectedIncidentId]);

  // ===================================================
  // ACTIONS
  // ===================================================

  const refreshIncidents = () => {
    setRefreshKey((previous) => previous + 1);
  };

  const resetFilters = () => {
    setSearch("");
    setTypeFilter("all");
    setSeverityFilter("all");
    setDateFilter("all");
    setCurrentPage(1);
  };

  const exportCSV = () => {
    if (
      loading ||
      error ||
      filteredIncidents.length === 0
    ) {
      return;
    }

    const headers = [
      "Incident ID",
      "Driver UID",
      "Driver Name",
      "Vehicle",
      "Incident Type",
      "Severity",
      "Date",
      "Own Speed (km/h)",
      "Lead Speed (km/h)",
      "Distance (m)",
      "TTC (seconds)",
      "Latitude",
      "Longitude",
      "Platform"
    ];

    const rows = filteredIncidents.map((incident) => [
      incident.id,
      incident.driverUid,
      incident.driverName,
      incident.vehicle,
      incident.label,
      incident.severity,
      incident.date?.toISOString() || "",
      incident.ownSpeedKmh ?? "",
      incident.leadSpeedKmh ?? "",
      incident.distanceMeters ?? "",
      incident.ttcSeconds ?? "",
      incident.latitude ?? "",
      incident.longitude ?? "",
      incident.platform || ""
    ]);

    const csv = [headers, ...rows]
      .map((row) => row.map(escapeCSV).join(","))
      .join("\n");

    const blob = new Blob(
      ["\uFEFF", csv],
      { type: "text/csv;charset=utf-8;" }
    );

    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");

    link.href = url;

    link.download =
      `activewatch-incidents-${new Date()
        .toISOString()
        .slice(0, 10)}.csv`;

    document.body.appendChild(link);
    link.click();
    link.remove();

    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const displayValue = (value) =>
    loading ? "..." : error ? "—" : value;

  // ===================================================
  // RENDER
  // ===================================================

  return (
    <div className="ci-page">

      {/* PAGE HEADER */}
      <div className="ci-page-header">
        <div className="ci-heading">
          <span className="ci-eyebrow">
            FLEET MANAGEMENT
          </span>

          <h1>Safety Incidents</h1>

          <p>
            Monitor and review recorded driver safety
            events across your company fleet.
          </p>
        </div>

        <div className="ci-header-actions">
          <button
            type="button"
            className="ci-secondary-button"
            onClick={refreshIncidents}
            disabled={loading}
          >
            <RefreshCw
              size={17}
              className={loading ? "ci-spinning" : ""}
            />

            {loading ? "Loading..." : "Refresh"}
          </button>

          <button
            type="button"
            className="ci-primary-button"
            onClick={exportCSV}
            disabled={
              loading ||
              Boolean(error) ||
              filteredIncidents.length === 0
            }
          >
            <Download size={17} />
            Export CSV
          </button>
        </div>
      </div>

      {/* COMPANY INFORMATION */}
      <div className="ci-company-banner">
        <div className="ci-company-info">
          <div className="ci-company-icon">
            <Building2 size={23} />
          </div>

          <div>
            <h3>
              {companyName || "Company Workspace"}
            </h3>

            <p>
              {companyId
                ? `Company ID: ${companyId}`
                : "Retrieving company information"}
            </p>
          </div>
        </div>

        <div className="ci-company-label">
          <ShieldCheck size={18} />
          Company Safety Monitoring
        </div>
      </div>

      {/* ERROR MESSAGE */}
      {error && (
        <div className="ci-error" role="alert">
          <AlertCircle size={21} />

          <div>
            <strong>Incident data unavailable</strong>
            <p>{error}</p>
          </div>
        </div>
      )}

      {/* STATISTICS CARDS */}
      <div className="ci-stats-grid">
        {stats.map((stat) => {
          const Icon = stat.icon;

          return (
            <div
              className="ci-stat-card"
              key={stat.label}
            >
              <div className={`ci-stat-icon ${stat.color}`}>
                <Icon size={23} strokeWidth={1.9} />
              </div>

              <div className="ci-stat-value">
                {displayValue(stat.value)}
              </div>

              <h3>{stat.label}</h3>

              <p>
                {error
                  ? "Data unavailable"
                  : stat.description}
              </p>
            </div>
          );
        })}
      </div>

      {/* CRITICAL INCIDENT SUMMARY */}
      {!loading && !error && criticalCount > 0 && (
        <div className="ci-critical-banner">
          <div className="ci-critical-icon">
            <AlertTriangle size={22} />
          </div>

          <div className="ci-critical-content">
            <strong>
              {criticalCount} critical-classified
              safety {criticalCount === 1 ? "event" : "events"}
            </strong>

            <p>
              Review recorded critical alerts to
              identify driver safety concerns.
            </p>
          </div>

          <button
            type="button"
            onClick={() => {
              setSearch("");
              setTypeFilter("all");
              setDateFilter("all");
              setSeverityFilter("critical");
            }}
          >
            View Critical
          </button>
        </div>
      )}

      {/* INCIDENT RECORDS */}
      <section className="ci-table-card">

        <div className="ci-table-header">
          <div>
            <h2>Incident Records</h2>

            <p>
              Safety events from actively assigned
              company drivers.
            </p>
          </div>

          <span className="ci-record-count">
            {displayValue(filteredIncidents.length)}
            {" "}Records
          </span>
        </div>

        {/* FILTER TOOLBAR */}
        <div className="ci-toolbar">
          <div className="ci-search">
            <Search size={18} />

            <input
              type="search"
              placeholder="Search driver, vehicle or incident..."
              value={search}
              onChange={(event) =>
                setSearch(event.target.value)
              }
              aria-label="Search incidents"
            />

            {search && (
              <button
                type="button"
                onClick={() => setSearch("")}
                aria-label="Clear search"
              >
                <X size={15} />
              </button>
            )}
          </div>

          <select
            className="ci-filter"
            value={typeFilter}
            onChange={(event) =>
              setTypeFilter(event.target.value)
            }
            aria-label="Incident type"
          >
            <option value="all">All Types</option>
            <option value="drowsiness">Drowsiness</option>
            <option value="collision">Collision Warning</option>
            <option value="tailgating">Tailgating</option>
            <option value="other">Other Events</option>
          </select>

          <select
            className="ci-filter"
            value={severityFilter}
            onChange={(event) =>
              setSeverityFilter(event.target.value)
            }
            aria-label="Incident severity"
          >
            <option value="all">All Severities</option>
            <option value="critical">Critical</option>
            <option value="high">High</option>
            <option value="medium">Medium</option>
            <option value="low">Low</option>
            <option value="unclassified">
              Unclassified
            </option>
          </select>

          <div className="ci-date-filter">
            <CalendarDays size={16} />

            <select
              value={dateFilter}
              onChange={(event) =>
                setDateFilter(event.target.value)
              }
              aria-label="Incident date range"
            >
              <option value="all">All Dates</option>
              <option value="today">Today</option>
              <option value="7days">Last 7 Days</option>
              <option value="30days">Last 30 Days</option>
            </select>
          </div>

          <button
            type="button"
            className="ci-reset-button"
            onClick={resetFilters}
          >
            Reset
          </button>
        </div>

        {/* TABLE */}
        <div className="ci-table-responsive">
          <table className="ci-table">
            <thead>
              <tr>
                <th>Driver</th>
                <th>Vehicle</th>
                <th>Incident Type</th>
                <th>Recorded Speed</th>
                <th>Severity</th>
                <th>Date & Time</th>
                <th>Location</th>
                <th>Actions</th>
              </tr>
            </thead>

            <tbody>
              {!loading &&
                !error &&
                paginatedIncidents.map((incident) => {
                  const IncidentIcon =
                    getCategoryIcon(incident.category);

                  return (
                    <tr key={incident.uniqueId}>

                      {/* DRIVER */}
                      <td>
                        <div className="ci-driver-cell">
                          <div className="ci-driver-avatar">
                            <UserRound size={19} />
                          </div>

                          <div className="ci-driver-info">
                            <strong>
                              {incident.driverName}
                            </strong>

                            <span>
                              {incident.driverEmail}
                            </span>
                          </div>
                        </div>
                      </td>

                      {/* VEHICLE */}
                      <td>
                        <div className="ci-vehicle-cell">
                          <Car size={16} />
                          <span>{incident.vehicle}</span>
                        </div>
                      </td>

                      {/* INCIDENT TYPE */}
                      <td>
                        <span
                          className={`ci-type-badge ${incident.category}`}
                        >
                          <IncidentIcon size={14} />
                          {incident.label}
                        </span>
                      </td>

                      {/* SPEED */}
                      <td>
                        <span className="ci-speed-cell">
                          {formatNumber(
                            incident.ownSpeedKmh,
                            "km/h"
                          )}
                        </span>
                      </td>

                      {/* SEVERITY */}
                      <td>
                        <span
                          className={`ci-severity ${incident.severity.toLowerCase()}`}
                        >
                          <i />
                          {incident.severity}
                        </span>
                      </td>

                      {/* DATE */}
                      <td>
                        <div className="ci-date-cell">
                          <strong>
                            {formatDate(incident.date)}
                          </strong>

                          <span>
                            {formatTime(incident.date)}
                          </span>
                        </div>
                      </td>

                      {/* LOCATION */}
                      <td>
                        {incident.hasLocation ? (
                          <a
                            className="ci-location-link"
                            href={`https://www.google.com/maps?q=${incident.latitude},${incident.longitude}`}
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            <MapPin size={15} />
                            View
                          </a>
                        ) : (
                          <span className="ci-unavailable">
                            Unavailable
                          </span>
                        )}
                      </td>

                      {/* ACTIONS */}
                      <td>
                        <button
                          type="button"
                          className="ci-action-button"
                          title="View incident details"
                          aria-label="View incident details"
                          onClick={() =>
                            setSelectedIncidentId(
                              incident.uniqueId
                            )
                          }
                        >
                          <Eye size={18} />
                        </button>
                      </td>
                    </tr>
                  );
                })}

              {/* LOADING / EMPTY / ERROR */}
              {(loading ||
                error ||
                paginatedIncidents.length === 0) && (
                <tr>
                  <td colSpan={8}>
                    <div className="ci-empty-state">
                      {loading ? (
                        <RefreshCw
                          size={36}
                          className="ci-spinning"
                        />
                      ) : error ? (
                        <AlertCircle size={36} />
                      ) : (
                        <ShieldCheck size={38} />
                      )}

                      <h3>
                        {loading
                          ? "Loading incidents..."
                          : error
                            ? "Data unavailable"
                            : "No incidents found"}
                      </h3>

                      <p>
                        {loading
                          ? "Retrieving company safety records."
                          : error
                            ? "Check your Firebase permissions."
                            : "No safety events match your current filters."}
                      </p>

                      {!loading && !error && (
                        <button
                          type="button"
                          className="ci-secondary-button"
                          onClick={resetFilters}
                        >
                          Clear Filters
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* PAGINATION */}
        <div className="ci-table-footer">
          <span>
            {loading || error
              ? "Records unavailable"
              : filteredIncidents.length === 0
                ? "Showing 0 records"
                : `Showing ${
                    (safePage - 1) * PAGE_SIZE + 1
                  }–${Math.min(
                    safePage * PAGE_SIZE,
                    filteredIncidents.length
                  )} of ${filteredIncidents.length} records`}
          </span>

          <div className="ci-pagination">
            <button
              type="button"
              aria-label="Previous page"
              disabled={
                safePage === 1 ||
                loading ||
                Boolean(error)
              }
              onClick={() =>
                setCurrentPage(
                  Math.max(1, safePage - 1)
                )
              }
            >
              <ChevronLeft size={17} />
            </button>

            <span className="ci-page-number">
              {safePage} / {totalPages}
            </span>

            <button
              type="button"
              aria-label="Next page"
              disabled={
                safePage === totalPages ||
                loading ||
                Boolean(error)
              }
              onClick={() =>
                setCurrentPage(
                  Math.min(totalPages, safePage + 1)
                )
              }
            >
              <ChevronRight size={17} />
            </button>
          </div>
        </div>
      </section>

      {/* INFORMATION */}
      <div className="ci-information">
        <AlertCircle size={19} />

        <p>
          Safety events represent alerts generated by
          ActiveWatch DMS, not confirmed accidents.
          Severity is taken from the recorded event
          when available; otherwise, a dashboard
          classification is used.
        </p>
      </div>

      {/* PAGE FOOTER */}
      <div className="ci-footer">
        <span className="ci-sync-status">
          <i
            className={
              error
                ? "error"
                : loading
                  ? "pending"
                  : ""
            }
          />

          {error
            ? "Data unavailable"
            : loading
              ? "Loading Firebase records"
              : "Real-time listeners enabled"}
        </span>

        <span>
          {lastUpdated
            ? `Last received: ${lastUpdated.toLocaleTimeString()}`
            : "Waiting for data"}
        </span>
      </div>

      {/* =================================================
          INCIDENT DETAILS MODAL
          ================================================= */}

      {selectedIncident && !loading && !error && (
        <div
          className="ci-modal-backdrop"
          onClick={() =>
            setSelectedIncidentId(null)
          }
        >
          <section
            className="ci-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="ci-modal-title"
            onClick={(event) =>
              event.stopPropagation()
            }
          >
            <div className="ci-modal-header">
              <div>
                <h2 id="ci-modal-title">
                  Incident Details
                </h2>

                <p>
                  Recorded driver safety event
                </p>
              </div>

              <button
                type="button"
                className="ci-close-button"
                aria-label="Close incident details"
                onClick={() =>
                  setSelectedIncidentId(null)
                }
                autoFocus
              >
                <X size={21} />
              </button>
            </div>

            <div className="ci-modal-body">

              {/* INCIDENT SUMMARY */}
              <div
                className={`ci-incident-summary ${selectedIncident.category}`}
              >
                <div className="ci-summary-icon">
                  <AlertTriangle size={27} />
                </div>

                <div className="ci-summary-content">
                  <h3>{selectedIncident.label}</h3>

                  <p>
                    {formatDate(selectedIncident.date)}
                    {" · "}
                    {formatTime(selectedIncident.date)}
                  </p>
                </div>

                <span
                  className={`ci-severity ${selectedIncident.severity.toLowerCase()}`}
                >
                  <i />
                  {selectedIncident.severity}
                </span>
              </div>

              {/* DRIVER INFORMATION */}
              <div className="ci-detail-section">
                <h3>
                  <UserRound size={17} />
                  Driver Information
                </h3>

                <div className="ci-detail-grid">
                  <div className="ci-detail-item">
                    <span>Driver Name</span>
                    <strong>
                      {selectedIncident.driverName}
                    </strong>
                  </div>

                  <div className="ci-detail-item">
                    <span>Email Address</span>
                    <strong>
                      {selectedIncident.driverEmail}
                    </strong>
                  </div>

                  <div className="ci-detail-item">
                    <span>Assigned Vehicle</span>
                    <strong>
                      {selectedIncident.vehicle}
                    </strong>
                  </div>

                  <div className="ci-detail-item">
                    <span>Registration Number</span>
                    <strong>
                      {selectedIncident.registration}
                    </strong>
                  </div>

                  <div className="ci-detail-item ci-full-width">
                    <span>Driver UID</span>
                    <strong className="ci-id-text">
                      {selectedIncident.driverUid}
                    </strong>
                  </div>
                </div>
              </div>

              {/* TELEMETRY */}
              <div className="ci-detail-section">
                <h3>
                  <Gauge size={17} />
                  Recorded Telemetry
                </h3>

                <div className="ci-detail-grid">
                  <div className="ci-detail-item">
                    <span>Vehicle Speed</span>

                    <strong>
                      {formatNumber(
                        selectedIncident.ownSpeedKmh,
                        "km/h"
                      )}
                    </strong>
                  </div>

                  <div className="ci-detail-item">
                    <span>Lead Vehicle Speed</span>

                    <strong>
                      {formatNumber(
                        selectedIncident.leadSpeedKmh,
                        "km/h"
                      )}
                    </strong>
                  </div>

                  <div className="ci-detail-item">
                    <span>Following Distance</span>

                    <strong>
                      {formatNumber(
                        selectedIncident.distanceMeters,
                        "m",
                        2
                      )}
                    </strong>
                  </div>

                  <div className="ci-detail-item">
                    <span>Time to Collision</span>

                    <strong>
                      {formatNumber(
                        selectedIncident.ttcSeconds,
                        "seconds",
                        2
                      )}
                    </strong>
                  </div>
                </div>
              </div>

              {/* GPS LOCATION */}
              <div className="ci-detail-section">
                <h3>
                  <MapPin size={17} />
                  Incident Location
                </h3>

                <div className="ci-detail-grid">
                  <div className="ci-detail-item">
                    <span>Latitude</span>

                    <strong>
                      {selectedIncident.hasLocation
                        ? selectedIncident.latitude.toFixed(6)
                        : "Not available"}
                    </strong>
                  </div>

                  <div className="ci-detail-item">
                    <span>Longitude</span>

                    <strong>
                      {selectedIncident.hasLocation
                        ? selectedIncident.longitude.toFixed(6)
                        : "Not available"}
                    </strong>
                  </div>
                </div>

                {selectedIncident.hasLocation ? (
                  <a
                    className="ci-map-button"
                    href={`https://www.google.com/maps?q=${selectedIncident.latitude},${selectedIncident.longitude}`}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <MapPin size={16} />
                    Open in Google Maps
                    <ExternalLink size={14} />
                  </a>
                ) : (
                  <div className="ci-location-notice">
                    <AlertCircle size={16} />

                    GPS coordinates were not available
                    for this event.
                  </div>
                )}
              </div>

              {/* SYSTEM INFORMATION */}
              <div className="ci-detail-section">
                <h3>
                  <Smartphone size={17} />
                  Event Information
                </h3>

                <div className="ci-detail-grid">
                  <div className="ci-detail-item">
                    <span>Platform</span>

                    <strong>
                      {selectedIncident.platform ||
                        "Not available"}
                    </strong>
                  </div>

                  <div className="ci-detail-item">
                    <span>Event Source</span>

                    <strong>
                      {selectedIncident.eventCategory ===
                      "drowsy"
                        ? "Drowsiness Monitoring"
                        : "Road Monitoring"}
                    </strong>
                  </div>

                  <div className="ci-detail-item">
                    <span>Recorded Date</span>

                    <strong>
                      {formatDate(selectedIncident.date)}
                    </strong>
                  </div>

                  <div className="ci-detail-item">
                    <span>Recorded Time</span>

                    <strong>
                      {formatTime(selectedIncident.date)}
                    </strong>
                  </div>

                  <div className="ci-detail-item ci-full-width">
                    <span>Incident ID</span>

                    <strong className="ci-id-text">
                      {selectedIncident.id}
                    </strong>
                  </div>
                </div>
              </div>

              {/* ADDITIONAL DETAILS */}
              {selectedIncident.detail != null && (
                <div className="ci-detail-section">
                  <h3>
                    <Activity size={17} />
                    Additional Details
                  </h3>

                  <div className="ci-event-description">
                    {typeof selectedIncident.detail ===
                    "object"
                      ? JSON.stringify(
                          selectedIncident.detail,
                          null,
                          2
                        )
                      : String(selectedIncident.detail)}
                  </div>
                </div>
              )}

              <div className="ci-modal-notice">
                <ShieldCheck size={18} />

                <p>
                  This record is displayed for safety
                  monitoring and review. No original
                  incident data has been modified.
                </p>
              </div>
            </div>

            {/* MODAL FOOTER */}
            <div className="ci-modal-footer">
              <button
                type="button"
                className="ci-secondary-button"
                onClick={() =>
                  setSelectedIncidentId(null)
                }
              >
                Close
              </button>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}

export default Incidents;