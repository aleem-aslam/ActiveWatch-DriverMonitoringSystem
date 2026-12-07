import React, {
  useEffect,
  useMemo,
  useState
} from "react";

import {
  FileText,
  Download,
  Printer,
  CalendarDays,
  Users,
  Activity,
  AlertTriangle,
  Eye,
  Car,
  RefreshCw,
  Building2,
  ShieldCheck,
  Search,
  Filter,
  Clock,
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  FileSpreadsheet,
  CheckCircle2,
  RotateCcw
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

import "./Reports.css";

// =====================================================
// CONSTANTS
// =====================================================

const PAGE_SIZE = 10;

const REPORT_TYPES = [
  {
    value: "all",
    label: "Complete Fleet Safety Report"
  },
  {
    value: "drowsiness",
    label: "Drowsiness Detection Report"
  },
  {
    value: "collision",
    label: "Collision Warning Report"
  },
  {
    value: "tailgating",
    label: "Tailgating Report"
  },
  {
    value: "other",
    label: "Other Safety Incidents Report"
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

function formatDate(date) {
  if (!date) return "Not available";

  return date.toLocaleString();
}

function dateInputValue(date) {
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0")
  ].join("-");
}

function getDefaultStartDate() {
  const date = new Date();

  date.setDate(date.getDate() - 6);

  return dateInputValue(date);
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

function getEventLabel(event) {
  const category = getCategory(event);

  switch (category) {
    case "drowsiness":
      return "Drowsiness Detected";

    case "collision":
      return "Collision Warning";

    case "tailgating":
      return "Tailgating";

    default:
      return event.type
        ? String(event.type)
            .replace(/_/g, " ")
            .toLowerCase()
            .replace(/\b\w/g, (char) =>
              char.toUpperCase()
            )
        : "Road Incident";
  }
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

  switch (getCategory(event)) {
    case "drowsiness":
      return "critical";

    case "collision":
      return "high";

    case "tailgating":
      return "medium";

    default:
      return "unclassified";
  }
}

function getDriverName(profile, uid) {
  return String(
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

function getRegistration(profile) {
  return (
    profile?.vehicle?.registrationNumber ||
    ""
  );
}

function formatNumber(value, unit = "") {
  if (
    typeof value !== "number" ||
    !Number.isFinite(value)
  ) {
    return "N/A";
  }

  return `${value.toFixed(1)}${unit ? ` ${unit}` : ""}`;
}

function csvCell(value) {
  let text = String(value ?? "");

  // Prevent spreadsheet formula injection.
  if (/^\s*[=+\-@\t\r]/.test(text)) {
    text = "'" + text;
  }

  return `"${text.replace(/"/g, '""')}"`;
}

function createReportId() {
  const date = new Date();

  return (
    "AW-RPT-" +
    dateInputValue(date).replace(/-/g, "") +
    "-" +
    String(date.getTime()).slice(-6)
  );
}

// =====================================================
// REPORT STAT CARD
// =====================================================

function ReportStat({
  label,
  value,
  icon: Icon,
  color = "teal"
}) {
  return (
    <div className="rp-stat-card">

      <div className={`rp-stat-icon rp-icon-${color}`}>
        <Icon size={21} strokeWidth={1.8} />
      </div>

      <div className="rp-stat-content">
        <span>{label}</span>
        <strong>{value}</strong>
      </div>

    </div>
  );
}

// =====================================================
// MAIN REPORTS COMPONENT
// =====================================================

export default function Reports() {

  // COMPANY DATA

  const [companyId, setCompanyId] = useState("");
  const [companyName, setCompanyName] = useState("");

  const [assignments, setAssignments] = useState([]);
  const [profiles, setProfiles] = useState({});
  const [eventGroups, setEventGroups] = useState({});

  // LOADING AND ERROR STATES

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [filterError, setFilterError] = useState("");

  const [refreshKey, setRefreshKey] = useState(0);
  const [lastUpdated, setLastUpdated] = useState(null);

  // REPORT FILTERS

  const [reportType, setReportType] = useState("all");
  const [selectedDriver, setSelectedDriver] = useState("all");
  const [selectedVehicle, setSelectedVehicle] = useState("all");
  const [severity, setSeverity] = useState("all");

  const [startDate, setStartDate] = useState(
    getDefaultStartDate
  );

  const [endDate, setEndDate] = useState(
    () => dateInputValue(new Date())
  );

  const [search, setSearch] = useState("");

  // GENERATED REPORT

  const [generatedReport, setGeneratedReport] =
    useState(null);

  const [page, setPage] = useState(1);

  // =====================================================
  // FIREBASE COMPANY DATA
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
      setGeneratedReport(null);
      setLastUpdated(null);
      setPage(1);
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

        setSelectedDriver("all");
        setSelectedVehicle("all");

        const isCurrentAuth = () =>
          !disposed &&
          currentGeneration === authGeneration;

        if (!currentUser) {
          setError("Please sign in to continue.");
          setLoading(false);
          return;
        }

        try {

          // VERIFY ADMINISTRATOR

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

          // COMPANY DRIVER ASSIGNMENTS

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

              // INITIAL SUBSCRIPTION TRACKING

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
                  "Reports subscription error:",
                  err
                );

                setGeneratedReport(null);

                setError(
                  "Unable to retrieve report data. " +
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

          console.error("Reports error:", err);

          setError(
            err.message ||
            "Unable to retrieve report data."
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
  // DRIVER OPTIONS
  // =====================================================

  const drivers = useMemo(() => {

    return assignments
      .map(({ uid }) => ({
        uid,

        name: getDriverName(
          profiles[uid],
          uid
        ),

        vehicle: getVehicleName(
          profiles[uid]
        ),

        registration: getRegistration(
          profiles[uid]
        )
      }))
      .sort(
        (a, b) => a.name.localeCompare(b.name)
      );

  }, [assignments, profiles]);

  // =====================================================
  // VEHICLE OPTIONS
  // =====================================================

  const vehicles = useMemo(() => {

    return drivers
      .filter(
        (driver) =>
          driver.vehicle !== "Not assigned"
      )
      .map((driver) => ({
        value: driver.uid,

        label:
          `${driver.vehicle}` +
          (
            driver.registration
              ? ` - ${driver.registration}`
              : ""
          ) +
          ` (${driver.name})`
      }));

  }, [drivers]);

  // Reset filters if an assignment is removed.

  useEffect(() => {

    if (
      selectedDriver !== "all" &&
      !drivers.some(
        (driver) => driver.uid === selectedDriver
      )
    ) {
      setSelectedDriver("all");
    }

    if (
      selectedVehicle !== "all" &&
      !vehicles.some(
        (vehicle) => vehicle.value === selectedVehicle
      )
    ) {
      setSelectedVehicle("all");
    }

  }, [
    drivers,
    vehicles,
    selectedDriver,
    selectedVehicle
  ]);

  // =====================================================
  // COMBINE FIREBASE EVENTS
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
      .map((event) => {

        const profile = profiles[event.driverUid];

        return {
          ...event,

          uniqueId:
            `${event.driverUid}-` +
            `${event.eventCategory}-` +
            `${event.id}`,

          driverName: getDriverName(
            profile,
            event.driverUid
          ),

          vehicleName: getVehicleName(profile),

          registration: getRegistration(profile),

          category: getCategory(event),

          eventLabel: getEventLabel(event),

          severity: getSeverity(event),

          eventDate: getEventDate(event)
        };
      })
      .sort(
        (a, b) =>
          (b.eventDate?.getTime() || 0) -
          (a.eventDate?.getTime() || 0)
      );

  }, [
    eventGroups,
    profiles,
    assignments
  ]);

  // =====================================================
  // GENERATE REPORT
  // =====================================================

  const generateReport = (e) => {

    e?.preventDefault();

    setFilterError("");

    if (!startDate || !endDate) {
      setFilterError(
        "Please select both start and end dates."
      );

      return;
    }

    if (startDate > endDate) {
      setFilterError(
        "Start date cannot be after the end date."
      );

      return;
    }

    if (
      selectedDriver !== "all" &&
      selectedVehicle !== "all" &&
      selectedDriver !== selectedVehicle
    ) {
      setFilterError(
        "The selected vehicle does not belong to the selected driver profile."
      );

      return;
    }

    const start = new Date(
      `${startDate}T00:00:00`
    );

    const end = new Date(
      `${endDate}T00:00:00`
    );

    end.setDate(end.getDate() + 1);

    if (
      Number.isNaN(start.getTime()) ||
      Number.isNaN(end.getTime())
    ) {
      setFilterError(
        "Please enter a valid reporting period."
      );

      return;
    }

    const reportEvents = allEvents.filter((event) => {

      const matchesType =
        reportType === "all" ||
        event.category === reportType;

      const matchesDriver =
        selectedDriver === "all" ||
        event.driverUid === selectedDriver;

      const matchesVehicle =
        selectedVehicle === "all" ||
        event.driverUid === selectedVehicle;

      const matchesSeverity =
        severity === "all" ||
        event.severity === severity;

      const matchesDate =
        event.eventDate &&
        event.eventDate >= start &&
        event.eventDate < end;

      return (
        matchesType &&
        matchesDriver &&
        matchesVehicle &&
        matchesSeverity &&
        matchesDate
      );
    });

    const reportTitle = REPORT_TYPES.find(
      (type) => type.value === reportType
    )?.label || "Fleet Safety Report";

    const driverName =
      selectedDriver === "all"
        ? "All assigned drivers"
        : drivers.find(
            (driver) => driver.uid === selectedDriver
          )?.name || "Unknown driver";

    const vehicleName =
      selectedVehicle === "all"
        ? "All vehicle profiles"
        : vehicles.find(
            (vehicle) => vehicle.value === selectedVehicle
          )?.label || "Unknown vehicle";

    // Capture a fixed report snapshot.
    // New Firebase events require report regeneration.

    setGeneratedReport({
      id: createReportId(),
      title: reportTitle,
      companyId,
      companyName,
      generatedAt: new Date(),
      sourceUpdatedAt: lastUpdated,
      startDate,
      endDate,
      driverName,
      vehicleName,
      severity,
      events: reportEvents
    });

    setSearch("");
    setPage(1);
  };

  // =====================================================
  // REPORT SUMMARY
  // =====================================================

  const reportSummary = useMemo(() => {

    const events = generatedReport?.events || [];

    return {
      total: events.length,

      drivers: new Set(
        events.map((event) => event.driverUid)
      ).size,

      drowsiness: events.filter(
        (event) => event.category === "drowsiness"
      ).length,

      collision: events.filter(
        (event) => event.category === "collision"
      ).length,

      tailgating: events.filter(
        (event) => event.category === "tailgating"
      ).length,

      other: events.filter(
        (event) => event.category === "other"
      ).length,

      critical: events.filter(
        (event) => event.severity === "critical"
      ).length,

      high: events.filter(
        (event) => event.severity === "high"
      ).length
    };

  }, [generatedReport]);

  // =====================================================
  // REPORT TABLE SEARCH
  // =====================================================

  const filteredReportEvents = useMemo(() => {

    const events = generatedReport?.events || [];

    const term = search.trim().toLowerCase();

    if (!term) return events;

    return events.filter((event) =>
      [
        event.driverName,
        event.driverUid,
        event.vehicleName,
        event.registration,
        event.eventLabel,
        event.severity,
        event.id
      ].some((value) =>
        String(value || "")
          .toLowerCase()
          .includes(term)
      )
    );

  }, [generatedReport, search]);

  // =====================================================
  // PAGINATION
  // =====================================================

  const totalPages = Math.max(
    1,
    Math.ceil(
      filteredReportEvents.length / PAGE_SIZE
    )
  );

  const currentPage = Math.min(page, totalPages);

  const visibleEvents = filteredReportEvents.slice(
    (currentPage - 1) * PAGE_SIZE,
    currentPage * PAGE_SIZE
  );

  useEffect(() => {
    setPage(1);
  }, [search]);

  // =====================================================
  // RESET FILTERS
  // =====================================================

  const resetFilters = () => {

    setReportType("all");
    setSelectedDriver("all");
    setSelectedVehicle("all");
    setSeverity("all");

    setStartDate(getDefaultStartDate());

    setEndDate(
      dateInputValue(new Date())
    );

    setSearch("");
    setFilterError("");
    setGeneratedReport(null);
    setPage(1);
  };

  // =====================================================
  // EXPORT CSV REPORT
  // =====================================================

  const exportCSV = () => {

    if (!generatedReport) return;

    const rows = [
      [
        "Report ID",
        "Company",
        "Report Type",
        "Start Date",
        "End Date",
        "Driver UID",
        "Driver Name",
        "Vehicle",
        "Registration",
        "Incident Type",
        "Severity",
        "Incident Date",
        "Own Speed (km/h)",
        "Lead Speed (km/h)",
        "Distance (m)",
        "TTC (seconds)"
      ],

      ...generatedReport.events.map((event) => [
        generatedReport.id,
        generatedReport.companyName,
        generatedReport.title,
        generatedReport.startDate,
        generatedReport.endDate,
        event.driverUid,
        event.driverName,
        event.vehicleName,
        event.registration,
        event.eventLabel,
        event.severity,
        event.eventDate?.toISOString() || "",
        event.ownSpeedKmh ?? "",
        event.leadSpeedKmh ?? "",
        event.distanceMeters ?? "",
        event.ttcSeconds ?? ""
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
      `${generatedReport.id}.csv`;

    document.body.appendChild(link);

    link.click();
    link.remove();

    setTimeout(
      () => URL.revokeObjectURL(url),
      1000
    );
  };

  // =====================================================
  // PRINT / SAVE PDF REPORT
  // =====================================================

  const printReport = () => {

    if (!generatedReport) return;

    window.print();
  };

  const undatedEvents = allEvents.filter(
    (event) => !event.eventDate
  ).length;

  const reportNeedsRefresh =
    generatedReport &&
    lastUpdated &&
    generatedReport.sourceUpdatedAt &&
    lastUpdated > generatedReport.sourceUpdatedAt;

  // =====================================================
  // LOADING STATE
  // =====================================================

  if (loading) {
    return (
      <div className="rp-page">

        <div className="rp-state-card">

          <RefreshCw
            size={35}
            className="rp-spinner"
          />

          <h3>Loading Reports</h3>

          <p>
            Retrieving company drivers and
            safety records from Firebase.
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
      <div className="rp-page">

        <div className="rp-state-card rp-error-state">

          <AlertCircle size={36} />

          <h3>Unable to Load Reports</h3>

          <p>{error}</p>

          <button
            className="rp-primary-button"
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
  // MAIN INTERFACE
  // =====================================================

  return (
    <div className="rp-page">

      {/* PAGE HEADER */}

      <div className="rp-page-header rp-no-print">

        <div className="rp-heading">

          <div className="rp-eyebrow">
            <FileText size={16} />
            FLEET REPORTING
          </div>

          <h1>Reports</h1>

          <p>
            Generate, review and export company
            driver safety reports.
          </p>

        </div>

        <div className="rp-header-actions">

          <button
            className="rp-secondary-button"
            onClick={() =>
              setRefreshKey((value) => value + 1)
            }
          >
            <RefreshCw size={16} />
            Refresh Data
          </button>

        </div>

      </div>

      {/* COMPANY BANNER */}

      <div className="rp-company-banner rp-no-print">

        <div className="rp-company-info">

          <div className="rp-company-icon">
            <Building2 size={24} />
          </div>

          <div>
            <h3>{companyName}</h3>
            <p>Company Reporting Workspace</p>
          </div>

        </div>

        <div className="rp-company-status">
          <ShieldCheck size={17} />
          Company Reports
        </div>

      </div>

      {/* SOURCE DATA OVERVIEW */}

      <div className="rp-source-grid rp-no-print">

        <ReportStat
          label="Available Safety Records"
          value={allEvents.length}
          icon={Activity}
          color="teal"
        />

        <ReportStat
          label="Assigned Drivers"
          value={drivers.length}
          icon={Users}
          color="blue"
        />

        <ReportStat
          label="Vehicle Profiles"
          value={vehicles.length}
          icon={Car}
          color="orange"
        />

        <ReportStat
          label="Available Report Types"
          value={REPORT_TYPES.length}
          icon={ClipboardList}
          color="purple"
        />

      </div>

      {/* REPORT BUILDER */}

      <section className="rp-panel rp-builder rp-no-print">

        <div className="rp-panel-header">

          <div className="rp-panel-heading">

            <div className="rp-panel-icon">
              <Filter size={21} />
            </div>

            <div>
              <h2>Report Builder</h2>

              <p>
                Configure the report type,
                driver and reporting period.
              </p>
            </div>

          </div>

          <button
            className="rp-text-button"
            onClick={resetFilters}
          >
            <RotateCcw size={15} />
            Reset Filters
          </button>

        </div>

        {filterError && (
          <div className="rp-filter-error" role="alert">
            <AlertCircle size={17} />
            {filterError}
          </div>
        )}

        <form onSubmit={generateReport}>

          <div className="rp-form-grid">

            {/* REPORT TYPE */}

            <div className="rp-field">

              <label htmlFor="rp-report-type">
                Report Type
              </label>

              <select
                id="rp-report-type"
                value={reportType}
                onChange={(e) =>
                  setReportType(e.target.value)
                }
              >
                {REPORT_TYPES.map((type) => (
                  <option
                    key={type.value}
                    value={type.value}
                  >
                    {type.label}
                  </option>
                ))}
              </select>

            </div>

            {/* DRIVER */}

            <div className="rp-field">

              <label htmlFor="rp-driver">
                Select Driver
              </label>

              <select
                id="rp-driver"
                value={selectedDriver}
                onChange={(e) =>
                  setSelectedDriver(e.target.value)
                }
              >

                <option value="all">
                  All Assigned Drivers
                </option>

                {drivers.map((driver) => (
                  <option
                    key={driver.uid}
                    value={driver.uid}
                  >
                    {driver.name}
                  </option>
                ))}

              </select>

            </div>

            {/* VEHICLE */}

            <div className="rp-field">

              <label htmlFor="rp-vehicle">
                Select Vehicle Profile
              </label>

              <select
                id="rp-vehicle"
                value={selectedVehicle}
                onChange={(e) =>
                  setSelectedVehicle(e.target.value)
                }
              >

                <option value="all">
                  All Vehicle Profiles
                </option>

                {vehicles.map((vehicle) => (
                  <option
                    key={vehicle.value}
                    value={vehicle.value}
                  >
                    {vehicle.label}
                  </option>
                ))}

              </select>

            </div>

            {/* SEVERITY */}

            <div className="rp-field">

              <label htmlFor="rp-severity">
                Severity Level
              </label>

              <select
                id="rp-severity"
                value={severity}
                onChange={(e) =>
                  setSeverity(e.target.value)
                }
              >
                <option value="all">
                  All Severity Levels
                </option>

                <option value="critical">
                  Critical
                </option>

                <option value="high">
                  High
                </option>

                <option value="medium">
                  Medium
                </option>

                <option value="low">
                  Low
                </option>

                <option value="unclassified">
                  Unclassified
                </option>
              </select>

            </div>

            {/* START DATE */}

            <div className="rp-field">

              <label htmlFor="rp-start-date">
                Start Date
              </label>

              <input
                id="rp-start-date"
                type="date"
                value={startDate}
                max={endDate || undefined}
                onChange={(e) =>
                  setStartDate(e.target.value)
                }
                required
              />

            </div>

            {/* END DATE */}

            <div className="rp-field">

              <label htmlFor="rp-end-date">
                End Date
              </label>

              <input
                id="rp-end-date"
                type="date"
                value={endDate}
                min={startDate || undefined}
                onChange={(e) =>
                  setEndDate(e.target.value)
                }
                required
              />

            </div>

          </div>

          <div className="rp-builder-footer">

            <div className="rp-builder-note">

              <ShieldCheck size={17} />

              Reports use records from your
              company's active assigned drivers.

            </div>

            <button
              type="submit"
              className="rp-primary-button"
            >
              <FileText size={17} />
              Generate Report
            </button>

          </div>

        </form>

      </section>

      {/* AVAILABLE DATA NOTICE */}

      {drivers.length === 0 && (
        <div className="rp-notice rp-no-print">

          <Users size={20} />

          <div>
            <strong>No active driver assignments</strong>

            <p>
              Assign drivers to this company before
              generating reports containing safety records.
            </p>
          </div>

        </div>
      )}

      {undatedEvents > 0 && (
        <div className="rp-notice rp-no-print">

          <Clock size={20} />

          <div>
            <strong>Undated safety records</strong>

            <p>
              {undatedEvents} record(s) have no valid date
              and will be excluded from date-based reports.
            </p>
          </div>

        </div>
      )}

      {/* REPORT NOT GENERATED */}

      {!generatedReport && (
        <section className="rp-panel rp-empty-report">

          <div className="rp-empty-icon">
            <FileText size={36} />
          </div>

          <h2>Generate Your First Report</h2>

          <p>
            Select your preferred report type,
            driver, vehicle and date range.
            Then click Generate Report to view
            the results.
          </p>

          <div className="rp-empty-features">

            <span>
              <FileSpreadsheet size={16} />
              CSV Export
            </span>

            <span>
              <Printer size={16} />
              Print / PDF
            </span>

            <span>
              <Activity size={16} />
              Safety Statistics
            </span>

          </div>

        </section>
      )}

      {/* GENERATED REPORT */}

      {generatedReport && (
        <>

          {/* REPORT ACTIONS */}

          <div className="rp-report-toolbar rp-no-print">

            <div className="rp-generated-status">

              <CheckCircle2 size={20} />

              <div>
                <strong>Report Generated</strong>

                <span>
                  {generatedReport.id}
                </span>
              </div>

            </div>

            <div className="rp-report-actions">

              <button
                className="rp-secondary-button"
                onClick={exportCSV}
              >
                <Download size={17} />
                Export CSV
              </button>

              <button
                className="rp-primary-button"
                onClick={printReport}
              >
                <Printer size={17} />
                Print / Save PDF
              </button>

            </div>

          </div>

          {reportNeedsRefresh && (
            <div className="rp-notice rp-no-print">

              <RefreshCw size={19} />

              <div>
                <strong>New source data received</strong>

                <p>
                  This report is a saved snapshot.
                  Click Generate Report again to include
                  the latest available records.
                </p>
              </div>

            </div>
          )}

          {/* PRINTABLE REPORT DOCUMENT */}

          <section
            id="activewatch-print-report"
            className="rp-report-document"
          >

            {/* REPORT BRAND */}

            <div className="rp-document-header">

              <div className="rp-document-brand">

                <div className="rp-document-logo">
                  <ShieldCheck size={29} />
                </div>

                <div>
                  <h2>ActiveWatch DMS</h2>

                  <p>
                    Driver Monitoring & Fleet Safety
                  </p>
                </div>

              </div>

              <div className="rp-document-reference">

                <span>REPORT REFERENCE</span>

                <strong>
                  {generatedReport.id}
                </strong>

              </div>

            </div>

            {/* REPORT TITLE */}

            <div className="rp-document-title">

              <h1>{generatedReport.title}</h1>

              <p>{generatedReport.companyName}</p>

            </div>

            {/* REPORT METADATA */}

            <div className="rp-document-meta">

              <div>
                <span>Company</span>
                <strong>
                  {generatedReport.companyName}
                </strong>
              </div>

              <div>
                <span>Reporting Period</span>
                <strong>
                  {generatedReport.startDate}
                  {" to "}
                  {generatedReport.endDate}
                </strong>
              </div>

              <div>
                <span>Driver</span>
                <strong>
                  {generatedReport.driverName}
                </strong>
              </div>

              <div>
                <span>Vehicle Profile</span>
                <strong>
                  {generatedReport.vehicleName}
                </strong>
              </div>

              <div>
                <span>Severity Filter</span>
                <strong className="rp-capitalize">
                  {generatedReport.severity === "all"
                    ? "All Severity Levels"
                    : generatedReport.severity}
                </strong>
              </div>

              <div>
                <span>Generated At</span>
                <strong>
                  {formatDate(
                    generatedReport.generatedAt
                  )}
                </strong>
              </div>

            </div>

            {/* EXECUTIVE SUMMARY */}

            <div className="rp-section-heading">
              <h2>Report Summary</h2>

              <p>
                Recorded safety events within
                the selected reporting period.
              </p>
            </div>

            <div className="rp-summary-grid">

              <ReportStat
                label="Total Incidents"
                value={reportSummary.total}
                icon={Activity}
                color="teal"
              />

              <ReportStat
                label="Drivers With Events"
                value={reportSummary.drivers}
                icon={Users}
                color="blue"
              />

              <ReportStat
                label="Drowsiness Events"
                value={reportSummary.drowsiness}
                icon={Eye}
                color="purple"
              />

              <ReportStat
                label="Collision Warnings"
                value={reportSummary.collision}
                icon={AlertTriangle}
                color="red"
              />

              <ReportStat
                label="Tailgating Events"
                value={reportSummary.tailgating}
                icon={Car}
                color="orange"
              />

              <ReportStat
                label="Critical Events"
                value={reportSummary.critical}
                icon={AlertCircle}
                color="red"
              />

            </div>

            {/* INCIDENT BREAKDOWN */}

            <div className="rp-breakdown">

              <div className="rp-section-heading">

                <h2>Incident Breakdown</h2>

                <p>
                  Distribution of recorded
                  safety incident categories.
                </p>

              </div>

              {[
                {
                  label: "Drowsiness",
                  count: reportSummary.drowsiness,
                  color: "#008c85"
                },
                {
                  label: "Collision Warnings",
                  count: reportSummary.collision,
                  color: "#ef6262"
                },
                {
                  label: "Tailgating",
                  count: reportSummary.tailgating,
                  color: "#f2ad45"
                },
                {
                  label: "Other Incidents",
                  count: reportSummary.other,
                  color: "#6495d9"
                }
              ].map((item) => {

                const percentage =
                  reportSummary.total
                    ? item.count /
                      reportSummary.total * 100
                    : 0;

                return (
                  <div
                    className="rp-breakdown-row"
                    key={item.label}
                  >

                    <div className="rp-breakdown-label">

                      <span
                        className="rp-breakdown-dot"
                        style={{
                          background: item.color
                        }}
                      />

                      {item.label}

                    </div>

                    <div className="rp-progress-track">

                      <div
                        className="rp-progress-fill"
                        style={{
                          width: `${percentage}%`,
                          background: item.color
                        }}
                      />

                    </div>

                    <strong>{item.count}</strong>

                    <span className="rp-percentage">
                      {percentage.toFixed(1)}%
                    </span>

                  </div>
                );
              })}

            </div>

            {/* DETAILED REPORT TABLE */}

            <div className="rp-details-header">

              <div className="rp-section-heading">

                <h2>Detailed Incident Records</h2>

                <p>
                  Safety events included
                  in this report.
                </p>

              </div>

              <div className="rp-search rp-no-print">

                <Search size={17} />

                <input
                  type="search"
                  placeholder="Search report records..."
                  value={search}
                  onChange={(e) =>
                    setSearch(e.target.value)
                  }
                  aria-label="Search report records"
                />

              </div>

            </div>

            <div className="rp-table-wrapper">

              <table className="rp-table">

                <thead>
                  <tr>
                    <th>#</th>
                    <th>Driver</th>
                    <th>Vehicle</th>
                    <th>Incident</th>
                    <th>Severity</th>
                    <th>Speed</th>
                    <th>Distance</th>
                    <th>Date & Time</th>
                  </tr>
                </thead>

                {/* SCREEN TABLE */}

                <tbody className="rp-screen-rows">

                  {visibleEvents.length === 0 ? (

                    <tr>
                      <td
                        colSpan={8}
                        className="rp-table-empty"
                      >
                        <ClipboardList size={30} />

                        <p>No matching incident records.</p>
                      </td>
                    </tr>

                  ) : (

                    visibleEvents.map((event, index) => (

                      <tr key={event.uniqueId}>

                        <td>
                          {(currentPage - 1) *
                            PAGE_SIZE + index + 1}
                        </td>

                        <td>
                          <div className="rp-driver-cell">
                            <strong>
                              {event.driverName}
                            </strong>

                            <span title={event.driverUid}>
                              {event.driverUid.slice(0, 10)}...
                            </span>
                          </div>
                        </td>

                        <td>
                          <div className="rp-driver-cell">

                            <strong>
                              {event.vehicleName}
                            </strong>

                            <span>
                              {event.registration || "—"}
                            </span>

                          </div>
                        </td>

                        <td>
                          <span
                            className={
                              `rp-event-label ` +
                              `rp-event-${event.category}`
                            }
                          >
                            {event.eventLabel}
                          </span>
                        </td>

                        <td>
                          <span
                            className={
                              `rp-severity ` +
                              `rp-severity-${event.severity}`
                            }
                          >
                            {event.severity}
                          </span>
                        </td>

                        <td>
                          {formatNumber(
                            event.ownSpeedKmh,
                            "km/h"
                          )}
                        </td>

                        <td>
                          {formatNumber(
                            event.distanceMeters,
                            "m"
                          )}
                        </td>

                        <td className="rp-date-cell">
                          {formatDate(event.eventDate)}
                        </td>

                      </tr>

                    ))

                  )}

                </tbody>

                {/* PRINT ALL REPORT RECORDS */}

                <tbody className="rp-print-rows">

                  {generatedReport.events.length === 0 ? (

                    <tr>
                      <td colSpan={8}>
                        No incidents recorded for
                        the selected report criteria.
                      </td>
                    </tr>

                  ) : (

                    generatedReport.events.map(
                      (event, index) => (

                        <tr key={event.uniqueId}>

                          <td>{index + 1}</td>

                          <td>{event.driverName}</td>

                          <td>
                            {event.vehicleName}

                            {event.registration && (
                              <div>
                                {event.registration}
                              </div>
                            )}
                          </td>

                          <td>{event.eventLabel}</td>

                          <td className="rp-capitalize">
                            {event.severity}
                          </td>

                          <td>
                            {formatNumber(
                              event.ownSpeedKmh,
                              "km/h"
                            )}
                          </td>

                          <td>
                            {formatNumber(
                              event.distanceMeters,
                              "m"
                            )}
                          </td>

                          <td>
                            {formatDate(event.eventDate)}
                          </td>

                        </tr>
                      )
                    )

                  )}

                </tbody>

              </table>

            </div>

            {/* PAGINATION */}

            <div className="rp-pagination rp-no-print">

              <span>
                Showing {visibleEvents.length} of
                {" "}
                {filteredReportEvents.length} records
              </span>

              <div className="rp-pagination-buttons">

                <button
                  type="button"
                  disabled={currentPage === 1}
                  onClick={() =>
                    setPage(currentPage - 1)
                  }
                  aria-label="Previous page"
                >
                  <ChevronLeft size={17} />
                </button>

                <span>
                  Page {currentPage} of {totalPages}
                </span>

                <button
                  type="button"
                  disabled={currentPage === totalPages}
                  onClick={() =>
                    setPage(currentPage + 1)
                  }
                  aria-label="Next page"
                >
                  <ChevronRight size={17} />
                </button>

              </div>

            </div>

            {/* REPORT NOTES */}

            <div className="rp-report-notes">

              <h3>Report Notes</h3>

              <p>
                This report contains safety alerts recorded
                by the ActiveWatch Driver Monitoring System
                for drivers actively assigned to the company
                when the report was generated.
              </p>

              <p>
                Recorded alerts represent detected safety
                events and do not necessarily indicate
                confirmed accidents. Missing telemetry
                values are displayed as N/A.
              </p>

              <p>
                Vehicle information is taken from current
                driver profiles and may differ from the
                vehicle used when an incident occurred.
              </p>

              <p>
                Historical records may include events
                that occurred before a driver's current
                company assignment.
              </p>

            </div>

            {/* DOCUMENT FOOTER */}

            <div className="rp-document-footer">

              <div>
                <ShieldCheck size={17} />

                <span>
                  Generated by ActiveWatch DMS
                </span>
              </div>

              <span>
                {generatedReport.id}
              </span>

            </div>

          </section>

        </>
      )}

      {/* PAGE FOOTER */}

      <div className="rp-page-footer rp-no-print">

        <div>
          <Building2 size={15} />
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