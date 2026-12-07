import React, { useEffect, useMemo, useState } from "react";

import {
  Truck,
  Car,
  Users,
  UserRound,
  Activity,
  AlertTriangle,
  AlertCircle,
  ShieldCheck,
  Building2,
  Search,
  RefreshCw,
  Download,
  Eye,
  X,
  Hash,
  CalendarDays,
  Gauge,
  Clock,
  ChevronLeft,
  ChevronRight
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

import "./Vehicles.css";

const PAGE_SIZE = 10;

// =====================================================
// HELPER FUNCTIONS
// =====================================================

function formatDate(value) {
  if (!value) return "Not available";

  const date = value?.toDate
    ? value.toDate()
    : new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "Not available";
  }

  return date.toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit"
  });
}

function formatNumber(value, unit = "") {
  if (
    typeof value !== "number" ||
    !Number.isFinite(value)
  ) {
    return "Not available";
  }

  return `${value.toFixed(1)} ${unit}`.trim();
}

function getDriverName(profile) {
  return (
    profile.fullName ||
    profile.name ||
    profile.email ||
    "Unknown Driver"
  );
}

function getVehicleInformation(profile) {
  const vehicle = profile.vehicle || {};

  const brand = vehicle.brand || "";
  const model = vehicle.model || "";
  const registration = vehicle.registrationNumber || "";

  const legacyVehicle =
    typeof profile.profile?.vehicle === "string"
      ? profile.profile.vehicle.trim()
      : "";

  const hasVehicle = Boolean(
    brand ||
    model ||
    registration ||
    legacyVehicle
  );

  return {
    hasVehicle,

    name:
      [brand, model].filter(Boolean).join(" ") ||
      legacyVehicle ||
      registration ||
      "Not assigned",

    brand: brand || "Not available",
    model: model || "Not available",

    registrationNumber:
      registration || "Not available",

    year: vehicle.year || "Not available",
    color: vehicle.color || "Not available",

    type:
      vehicle.type ||
      vehicle.vehicleType ||
      "Not available"
  };
}

function formatEventType(type) {
  if (!type) return "No recorded event";

  const rawType = String(type).toUpperCase();

  if (rawType.includes("DROWS")) {
    return "Drowsiness Detected";
  }

  if (rawType === "FCW") {
    return "Forward Collision Warning";
  }

  return rawType
    .replace(/_/g, " ")
    .toLowerCase()
    .replace(/\b\w/g, (letter) =>
      letter.toUpperCase()
    );
}

function csvCell(value) {
  let text = String(value ?? "");

  if (/^[\s]*[=+\-@]/.test(text)) {
    text = "'" + text;
  }

  return `"${text.replace(/"/g, '""')}"`;
}

// =====================================================
// VEHICLE MANAGEMENT COMPONENT
// =====================================================

function Vehicles() {
  const [companyId, setCompanyId] = useState("");
  const [companyName, setCompanyName] = useState("");

  const [assignments, setAssignments] = useState([]);
  const [profiles, setProfiles] = useState({});
  const [fleetRecords, setFleetRecords] = useState({});

  const [search, setSearch] = useState("");
  const [brandFilter, setBrandFilter] = useState("all");
  const [fleetFilter, setFleetFilter] = useState("all");

  const [selectedUid, setSelectedUid] = useState(null);
  const [currentPage, setCurrentPage] = useState(1);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);
  const [lastUpdated, setLastUpdated] = useState(null);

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
      setFleetRecords({});
      setSelectedUid(null);
      setLastUpdated(null);
    };

    const unsubscribeAuth = onAuthStateChanged(
      auth,
      async (currentUser) => {
        const generation = ++authGeneration;

        clearListeners();
        resetData();

        setLoading(true);
        setError("");
        setCompanyId("");
        setCompanyName("");

        const isCurrent = () =>
          !disposed && generation === authGeneration;

        if (!currentUser) {
          setError("Please sign in to access vehicle management.");
          setLoading(false);
          return;
        }

        try {
          // Verify company administrator.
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

          // Retrieve company details.
          const companySnapshot = await getDoc(
            doc(db, "companies", currentCompanyId)
          );

          if (!isCurrent()) return;

          if (!companySnapshot.exists()) {
            throw new Error("Company record not found.");
          }

          const companyData = companySnapshot.data();

          if (companyData.active !== true) {
            throw new Error("Your company account is inactive.");
          }

          setCompanyId(currentCompanyId);
          setCompanyName(companyData.name || "Company");

          // Retrieve this company's driver assignments.
          const assignmentsQuery = query(
            collection(db, "driverAssignments"),
            where("companyId", "==", currentCompanyId)
          );

          unsubscribeAssignments = onSnapshot(
            assignmentsQuery,
            (snapshot) => {
              if (!isCurrent()) return;

              const assignmentVersion =
                ++assignmentGeneration;

              clearDriverListeners();
              resetData();

              setLoading(true);
              setError("");

              const isAssignmentCurrent = () =>
                isCurrent() &&
                assignmentVersion === assignmentGeneration;

              const activeAssignments = snapshot.docs
                .map((assignmentDocument) => ({
                  ...assignmentDocument.data(),
                  documentId: assignmentDocument.id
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
                  "Invalid or duplicate active driver assignments found."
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
                pending.add(`${uid}:fleet`);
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

                console.error("Vehicle data listener:", err);

                setError(
                  "Some vehicle information could not be loaded. Check Firebase permissions."
                );

                markReady(key);
              };

              validAssignments.forEach(({ uid }) => {
                // Read vehicle information from driver profile.
                const unsubscribeProfile = onSnapshot(
                  doc(db, "users", uid),

                  (profileSnapshot) => {
                    if (!isAssignmentCurrent()) return;

                    setProfiles((previous) => {
                      const updated = { ...previous };

                      if (profileSnapshot.exists()) {
                        updated[uid] = profileSnapshot.data();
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

                // Retrieve recorded fleet telemetry.
                const unsubscribeFleet = onSnapshot(
                  doc(db, "fleetDrivers", uid),

                  (fleetSnapshot) => {
                    if (!isAssignmentCurrent()) return;

                    setFleetRecords((previous) => {
                      const updated = { ...previous };

                      if (fleetSnapshot.exists()) {
                        updated[uid] = fleetSnapshot.data();
                      } else {
                        delete updated[uid];
                      }

                      return updated;
                    });

                    markReady(`${uid}:fleet`);
                  },

                  (err) =>
                    handleListenerError(
                      `${uid}:fleet`,
                      err
                    )
                );

                driverUnsubscribers.push(
                  unsubscribeFleet
                );
              });
            },

            (err) => {
              if (!isCurrent()) return;

              assignmentGeneration += 1;

              clearDriverListeners();
              resetData();

              console.error("Assignments listener:", err);

              setError(
                "Unable to retrieve company driver assignments."
              );

              setLoading(false);
            }
          );
        } catch (err) {
          if (!isCurrent()) return;

          console.error("Vehicle management error:", err);

          setError(
            err.message || "Unable to load company vehicles."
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
  // COMBINE VEHICLE AND DRIVER INFORMATION
  // ===================================================

  const driverRecords = useMemo(() => {
    return assignments.map((assignment) => {
      const uid = assignment.uid;
      const profile = profiles[uid] || {};
      const fleet = fleetRecords[uid] || null;

      const vehicle = getVehicleInformation(profile);

      return {
        uid,
        companyId: assignment.companyId,
        assignedAt: assignment.assignedAt,

        driverName: getDriverName(profile),

        driverEmail:
          profile.email || "Not available",

        driverPhone:
          profile.phone ||
          profile.phoneNumber ||
          "Not available",

        profileExists: Boolean(profiles[uid]),

        ...vehicle,

        fleetExists: Boolean(fleet),

        lastEvent: fleet?.lastEvent || null
      };
    });
  }, [assignments, profiles, fleetRecords]);

  const vehicles = useMemo(() => {
    return driverRecords
      .filter((record) => record.hasVehicle)
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [driverRecords]);

  // ===================================================
  // STATISTICS
  // ===================================================

  const totalVehicles = vehicles.length;

  const totalDrivers = assignments.length;

  const vehiclesWithFleetRecords = vehicles.filter(
    (vehicle) => vehicle.fleetExists
  ).length;

  const driversWithoutVehicles = driverRecords.filter(
    (driver) =>
      driver.profileExists &&
      !driver.hasVehicle
  ).length;

  const missingProfiles = driverRecords.filter(
    (driver) => !driver.profileExists
  ).length;

  const stats = [
    {
      label: "Vehicle Profiles",
      value: totalVehicles,
      icon: Truck,
      color: "teal",
      description: "Registered driver vehicle profiles"
    },
    {
      label: "Assigned Drivers",
      value: totalDrivers,
      icon: Users,
      color: "blue",
      description: "Active company driver assignments"
    },
    {
      label: "Fleet Records",
      value: vehiclesWithFleetRecords,
      icon: Activity,
      color: "purple",
      description: "Vehicle profiles with driver telemetry"
    },
    {
      label: "Without Vehicle",
      value: driversWithoutVehicles,
      icon: AlertTriangle,
      color: "orange",
      description: "Driver profiles without vehicle information"
    }
  ];

  // ===================================================
  // SEARCH AND FILTERS
  // ===================================================

  const brands = useMemo(() => {
    return [
      ...new Set(
        vehicles
          .map((vehicle) => vehicle.brand)
          .filter(
            (brand) => brand !== "Not available"
          )
      )
    ].sort();
  }, [vehicles]);

  const filteredVehicles = useMemo(() => {
    const keyword = search.trim().toLowerCase();

    return vehicles.filter((vehicle) => {
      const matchesSearch = [
        vehicle.name,
        vehicle.brand,
        vehicle.model,
        vehicle.registrationNumber,
        vehicle.driverName,
        vehicle.driverEmail,
        vehicle.uid
      ].some((value) =>
        String(value || "")
          .toLowerCase()
          .includes(keyword)
      );

      const matchesBrand =
        brandFilter === "all" ||
        vehicle.brand === brandFilter;

      const matchesFleet =
        fleetFilter === "all" ||
        (
          fleetFilter === "recorded" &&
          vehicle.fleetExists
        ) ||
        (
          fleetFilter === "no-record" &&
          !vehicle.fleetExists
        );

      return (
        matchesSearch &&
        matchesBrand &&
        matchesFleet
      );
    });
  }, [vehicles, search, brandFilter, fleetFilter]);

  // ===================================================
  // PAGINATION
  // ===================================================

  useEffect(() => {
    setCurrentPage(1);
  }, [search, brandFilter, fleetFilter]);

  const totalPages = Math.max(
    1,
    Math.ceil(filteredVehicles.length / PAGE_SIZE)
  );

  const safePage = Math.min(currentPage, totalPages);

  const startIndex = (safePage - 1) * PAGE_SIZE;

  const paginatedVehicles = filteredVehicles.slice(
    startIndex,
    startIndex + PAGE_SIZE
  );

  const selectedVehicle = vehicles.find(
    (vehicle) => vehicle.uid === selectedUid
  );

  // ===================================================
  // CLOSE MODAL WITH ESCAPE
  // ===================================================

  useEffect(() => {
    if (!selectedUid) return;

    const handleKeyDown = (event) => {
      if (event.key === "Escape") {
        setSelectedUid(null);
      }
    };

    window.addEventListener("keydown", handleKeyDown);

    return () => {
      window.removeEventListener(
        "keydown",
        handleKeyDown
      );
    };
  }, [selectedUid]);

  // ===================================================
  // EXPORT CSV
  // ===================================================

  const exportVehicles = () => {
    if (loading || error) return;

    const rows = [
      [
        "Vehicle",
        "Brand",
        "Model",
        "Registration Number",
        "Year",
        "Color",
        "Driver Name",
        "Driver UID",
        "Driver Email",
        "Company ID",
        "Fleet Record",
        "Driver Assignment Date",
        "Latest Event"
      ],

      ...filteredVehicles.map((vehicle) => [
        vehicle.name,
        vehicle.brand,
        vehicle.model,
        vehicle.registrationNumber,
        vehicle.year,
        vehicle.color,
        vehicle.driverName,
        vehicle.uid,
        vehicle.driverEmail,
        vehicle.companyId,
        vehicle.fleetExists ? "Recorded" : "No Record",
        formatDate(vehicle.assignedAt),
        formatEventType(vehicle.lastEvent?.type)
      ])
    ];

    const csv = rows
      .map((row) => row.map(csvCell).join(","))
      .join("\r\n");

    const blob = new Blob(
      ["\uFEFF", csv],
      { type: "text/csv;charset=utf-8;" }
    );

    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");

    link.href = url;
    link.download = "activewatch-company-vehicles.csv";

    document.body.appendChild(link);
    link.click();
    link.remove();

    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const resetFilters = () => {
    setSearch("");
    setBrandFilter("all");
    setFleetFilter("all");
    setCurrentPage(1);
  };

  const displayValue = (value) =>
    loading ? "..." : error ? "—" : value;

  // ===================================================
  // RENDER
  // ===================================================

  return (
    <div className="cv-page">

      {/* PAGE HEADER */}
      <div className="cv-page-header">
        <div className="cv-heading">
          <span className="cv-eyebrow">
            FLEET MANAGEMENT
          </span>

          <h1>Vehicle Management</h1>

          <p>
            Monitor your company vehicles, assigned drivers
            and recorded fleet information.
          </p>
        </div>

        <div className="cv-header-actions">
          <button
            type="button"
            className="cv-secondary-button"
            onClick={exportVehicles}
            disabled={
              loading ||
              Boolean(error) ||
              filteredVehicles.length === 0
            }
          >
            <Download size={17} />
            Export CSV
          </button>

          <button
            type="button"
            className="cv-primary-button"
            onClick={() =>
              setRefreshKey((previous) => previous + 1)
            }
            disabled={loading}
          >
            <RefreshCw
              size={17}
              className={loading ? "cv-spinning" : ""}
            />

            {loading ? "Loading..." : "Refresh"}
          </button>
        </div>
      </div>

      {/* COMPANY BANNER */}
      <div className="cv-company-banner">
        <div className="cv-company-info">
          <div className="cv-company-icon">
            <Building2 size={23} />
          </div>

          <div>
            <h3>{companyName || "Company Workspace"}</h3>

            <p>
              {companyId
                ? `Company ID: ${companyId}`
                : "Retrieving company information"}
            </p>
          </div>
        </div>

        <div className="cv-company-label">
          <ShieldCheck size={17} />
          Company Vehicles
        </div>
      </div>

      {/* ERROR MESSAGE */}
      {error && (
        <div className="cv-error" role="alert">
          <AlertCircle size={21} />

          <div>
            <strong>Unable to load complete vehicle data</strong>
            <p>{error}</p>
          </div>
        </div>
      )}

      {/* MISSING PROFILE NOTICE */}
      {!loading && !error && missingProfiles > 0 && (
        <div className="cv-notice">
          <AlertCircle size={20} />

          <div>
            <strong>Some driver profiles are missing</strong>

            <p>
              {missingProfiles} active driver assignments
              do not have corresponding user profiles.
            </p>
          </div>
        </div>
      )}

      {/* STATISTICS */}
      <div className="cv-stats-grid">
        {stats.map((stat) => {
          const Icon = stat.icon;

          return (
            <div
              className="cv-stat-card"
              key={stat.label}
            >
              <div className={`cv-stat-icon ${stat.color}`}>
                <Icon size={23} strokeWidth={1.9} />
              </div>

              <div className="cv-stat-value">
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

      {/* VEHICLE TABLE */}
      <section className="cv-table-card">

        <div className="cv-card-header">
          <div>
            <h2>Company Vehicles</h2>

            <p>
              Vehicle profiles belonging to actively
              assigned company drivers.
            </p>
          </div>

          <span className="cv-record-count">
            {displayValue(totalVehicles)} Profiles
          </span>
        </div>

        {/* SEARCH AND FILTERS */}
        <div className="cv-toolbar">

          <div className="cv-search">
            <Search size={18} />

            <input
              type="search"
              placeholder="Search vehicle, registration or driver..."
              value={search}
              onChange={(event) =>
                setSearch(event.target.value)
              }
              aria-label="Search company vehicles"
            />

            {search && (
              <button
                type="button"
                onClick={() => setSearch("")}
                aria-label="Clear search"
              >
                <X size={16} />
              </button>
            )}
          </div>

          <select
            className="cv-filter"
            value={brandFilter}
            onChange={(event) =>
              setBrandFilter(event.target.value)
            }
            aria-label="Filter vehicle brand"
          >
            <option value="all">All Brands</option>

            {brands.map((brand) => (
              <option key={brand} value={brand}>
                {brand}
              </option>
            ))}
          </select>

          <select
            className="cv-filter"
            value={fleetFilter}
            onChange={(event) =>
              setFleetFilter(event.target.value)
            }
            aria-label="Filter fleet records"
          >
            <option value="all">All Fleet Records</option>
            <option value="recorded">Recorded</option>
            <option value="no-record">No Record</option>
          </select>

          <button
            type="button"
            className="cv-reset-button"
            onClick={resetFilters}
          >
            Reset
          </button>
        </div>

        {/* TABLE */}
        <div className="cv-table-wrapper">
          <table className="cv-table">
            <thead>
              <tr>
                <th>Vehicle</th>
                <th>Registration</th>
                <th>Assigned Driver</th>
                <th>Assignment</th>
                <th>Fleet Record</th>
                <th>Latest Event</th>
                <th>Actions</th>
              </tr>
            </thead>

            <tbody>
              {!loading &&
                !error &&
                paginatedVehicles.map((vehicle) => (
                  <tr key={vehicle.uid}>

                    <td>
                      <div className="cv-vehicle-cell">
                        <div className="cv-vehicle-avatar">
                          <Car size={21} />
                        </div>

                        <div className="cv-cell-info">
                          <strong>{vehicle.name}</strong>
                          <span>{vehicle.type}</span>
                        </div>
                      </div>
                    </td>

                    <td>
                      <span className="cv-registration">
                        {vehicle.registrationNumber}
                      </span>
                    </td>

                    <td>
                      <div className="cv-driver-cell">
                        <div className="cv-driver-avatar">
                          <UserRound size={17} />
                        </div>

                        <div className="cv-cell-info">
                          <strong>{vehicle.driverName}</strong>
                          <span>{vehicle.driverEmail}</span>
                        </div>
                      </div>
                    </td>

                    <td>
                      <span className="cv-status active">
                        <i />
                        Assigned
                      </span>
                    </td>

                    <td>
                      <span
                        className={`cv-fleet-status ${
                          vehicle.fleetExists
                            ? "available"
                            : ""
                        }`}
                      >
                        <Activity size={15} />

                        {vehicle.fleetExists
                          ? "Recorded"
                          : "No Record"}
                      </span>
                    </td>

                    <td>
                      <div className="cv-event-cell">
                        {vehicle.lastEvent && (
                          <AlertTriangle size={15} />
                        )}

                        {formatEventType(
                          vehicle.lastEvent?.type
                        )}
                      </div>
                    </td>

                    <td>
                      <button
                        type="button"
                        className="cv-action-button"
                        title="View vehicle details"
                        aria-label={`View ${vehicle.name}`}
                        onClick={() =>
                          setSelectedUid(vehicle.uid)
                        }
                      >
                        <Eye size={18} />
                      </button>
                    </td>

                  </tr>
                ))}

              {(loading ||
                error ||
                filteredVehicles.length === 0) && (
                <tr>
                  <td colSpan={7}>
                    <div className="cv-empty-state">
                      {loading ? (
                        <RefreshCw
                          size={36}
                          className="cv-spinning"
                        />
                      ) : (
                        <Truck size={40} />
                      )}

                      <h3>
                        {loading
                          ? "Loading vehicles..."
                          : error
                            ? "Vehicle data unavailable"
                            : totalVehicles === 0
                              ? "No vehicle profiles found"
                              : "No matching vehicles"}
                      </h3>

                      <p>
                        {loading
                          ? "Retrieving company vehicle records from Firebase."
                          : error
                            ? "Check your Firebase permissions and configuration."
                            : totalVehicles === 0
                              ? "Vehicle information registered by your assigned drivers will appear here."
                              : "Try changing your search or filters."}
                      </p>

                      {!loading &&
                        !error &&
                        totalVehicles > 0 && (
                          <button
                            type="button"
                            className="cv-secondary-button"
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
        <div className="cv-table-footer">
          <span>
            {loading || error
              ? "Records unavailable"
              : filteredVehicles.length === 0
                ? "Showing 0 vehicle profiles"
                : `Showing ${startIndex + 1}–${Math.min(
                    startIndex + PAGE_SIZE,
                    filteredVehicles.length
                  )} of ${filteredVehicles.length} vehicle profiles`}
          </span>

          <div className="cv-pagination">
            <button
              type="button"
              disabled={
                safePage <= 1 ||
                loading ||
                Boolean(error)
              }
              onClick={() =>
                setCurrentPage(safePage - 1)
              }
              aria-label="Previous page"
            >
              <ChevronLeft size={18} />
            </button>

            <span>
              {safePage} / {totalPages}
            </span>

            <button
              type="button"
              disabled={
                safePage >= totalPages ||
                loading ||
                Boolean(error)
              }
              onClick={() =>
                setCurrentPage(safePage + 1)
              }
              aria-label="Next page"
            >
              <ChevronRight size={18} />
            </button>
          </div>
        </div>
      </section>

      {/* PAGE FOOTER */}
      <div className="cv-footer">
        <span className="cv-sync-status">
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
            ? "Data unavailable or incomplete"
            : loading
              ? "Loading vehicle records"
              : "Real-time listeners enabled"}
        </span>

        <span>
          {lastUpdated
            ? `Last received: ${lastUpdated.toLocaleTimeString()}`
            : "Waiting for data"}
        </span>
      </div>

      {/* VEHICLE DETAILS MODAL */}
      {selectedVehicle && !error && (
        <div
          className="cv-modal-backdrop"
          onClick={() => setSelectedUid(null)}
        >
          <div
            className="cv-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="cv-modal-title"
            onClick={(event) => event.stopPropagation()}
          >

            <div className="cv-modal-header">
              <div>
                <h2 id="cv-modal-title">
                  Vehicle Details
                </h2>

                <p>
                  Vehicle profile, assigned driver and
                  recorded safety information
                </p>
              </div>

              <button
                type="button"
                className="cv-close-button"
                onClick={() => setSelectedUid(null)}
                aria-label="Close vehicle details"
                autoFocus
              >
                <X size={21} />
              </button>
            </div>

            <div className="cv-modal-body">

              {/* VEHICLE PROFILE */}
              <div className="cv-profile-banner">
                <div className="cv-large-avatar">
                  <Car size={37} strokeWidth={1.7} />
                </div>

                <div className="cv-profile-heading">
                  <h3>{selectedVehicle.name}</h3>

                  <p>
                    {selectedVehicle.registrationNumber}
                  </p>

                  <span className="cv-status active">
                    <i />
                    Assigned Driver
                  </span>
                </div>
              </div>

              {/* VEHICLE INFORMATION */}
              <section className="cv-detail-section">
                <h3>
                  <Truck size={18} />
                  Vehicle Information
                </h3>

                <div className="cv-detail-grid">

                  <div className="cv-detail-item">
                    <label>Vehicle Brand</label>
                    <strong>{selectedVehicle.brand}</strong>
                  </div>

                  <div className="cv-detail-item">
                    <label>Vehicle Model</label>
                    <strong>{selectedVehicle.model}</strong>
                  </div>

                  <div className="cv-detail-item">
                    <label>Registration Number</label>

                    <strong>
                      {selectedVehicle.registrationNumber}
                    </strong>
                  </div>

                  <div className="cv-detail-item">
                    <label>Vehicle Type</label>
                    <strong>{selectedVehicle.type}</strong>
                  </div>

                  <div className="cv-detail-item">
                    <label>Manufacturing Year</label>
                    <strong>{selectedVehicle.year}</strong>
                  </div>

                  <div className="cv-detail-item">
                    <label>Vehicle Color</label>
                    <strong>{selectedVehicle.color}</strong>
                  </div>

                </div>
              </section>

              {/* DRIVER INFORMATION */}
              <section className="cv-detail-section">
                <h3>
                  <UserRound size={18} />
                  Assigned Driver
                </h3>

                <div className="cv-detail-grid">

                  <div className="cv-detail-item">
                    <label>Driver Name</label>

                    <strong>
                      {selectedVehicle.driverName}
                    </strong>
                  </div>

                  <div className="cv-detail-item">
                    <label>Email Address</label>

                    <strong>
                      {selectedVehicle.driverEmail}
                    </strong>
                  </div>

                  <div className="cv-detail-item">
                    <label>Phone Number</label>

                    <strong>
                      {selectedVehicle.driverPhone}
                    </strong>
                  </div>

                  <div className="cv-detail-item">
                    <label>Company</label>
                    <strong>{companyName}</strong>
                  </div>

                  <div className="cv-detail-item cv-full-width">
                    <label>
                      <Hash size={15} />
                      Driver Firebase UID
                    </label>

                    <strong>{selectedVehicle.uid}</strong>
                  </div>

                  <div className="cv-detail-item cv-full-width">
                    <label>
                      <CalendarDays size={15} />
                      Driver Assignment Date
                    </label>

                    <strong>
                      {formatDate(selectedVehicle.assignedAt)}
                    </strong>
                  </div>

                </div>
              </section>

              {/* FLEET INFORMATION */}
              <section className="cv-detail-section">
                <h3>
                  <Activity size={18} />
                  Recorded Fleet Information
                </h3>

                <div className="cv-detail-grid">

                  <div className="cv-detail-item">
                    <label>Fleet Record</label>

                    <strong>
                      {selectedVehicle.fleetExists
                        ? "Available"
                        : "Not available"}
                    </strong>
                  </div>

                  <div className="cv-detail-item">
                    <label>Latest Recorded Event</label>

                    <strong>
                      {formatEventType(
                        selectedVehicle.lastEvent?.type
                      )}
                    </strong>
                  </div>

                </div>
              </section>

              {/* LATEST SAFETY EVENT */}
              <section className="cv-detail-section">
                <h3>
                  <AlertTriangle size={18} />
                  Latest Safety Event
                </h3>

                {selectedVehicle.lastEvent ? (
                  <>
                    <div className="cv-event-banner">
                      <AlertTriangle size={24} />

                      <div>
                        <strong>
                          {formatEventType(
                            selectedVehicle.lastEvent.type
                          )}
                        </strong>

                        <p>
                          {formatDate(
                            selectedVehicle.lastEvent.occurredAtIso
                          )}
                        </p>
                      </div>
                    </div>

                    <div className="cv-detail-grid">

                      <div className="cv-detail-item">
                        <label>
                          <Gauge size={15} />
                          Recorded Speed
                        </label>

                        <strong>
                          {formatNumber(
                            selectedVehicle.lastEvent.ownSpeedKmh,
                            "km/h"
                          )}
                        </strong>
                      </div>

                      <div className="cv-detail-item">
                        <label>Lead Vehicle Speed</label>

                        <strong>
                          {formatNumber(
                            selectedVehicle.lastEvent.leadSpeedKmh,
                            "km/h"
                          )}
                        </strong>
                      </div>

                      <div className="cv-detail-item">
                        <label>Recorded Distance</label>

                        <strong>
                          {formatNumber(
                            selectedVehicle.lastEvent.distanceMeters,
                            "m"
                          )}
                        </strong>
                      </div>

                      <div className="cv-detail-item">
                        <label>
                          <Clock size={15} />
                          Time to Collision
                        </label>

                        <strong>
                          {formatNumber(
                            selectedVehicle.lastEvent.ttcSeconds,
                            "s"
                          )}
                        </strong>
                      </div>

                    </div>
                  </>
                ) : (
                  <div className="cv-no-event">
                    <ShieldCheck size={29} />

                    <p>
                      No latest safety event is available
                      for this driver.
                    </p>
                  </div>
                )}
              </section>

              <div className="cv-information">
                <AlertCircle size={18} />

                <p>
                  Vehicle information comes from the
                  driver's registered profile. Recorded
                  telemetry belongs to the driver and
                  does not establish the vehicle's current
                  location, speed or operating status.
                </p>
              </div>

            </div>

            <div className="cv-modal-footer">
              <button
                type="button"
                className="cv-primary-button"
                onClick={() => setSelectedUid(null)}
              >
                Close Details
              </button>
            </div>

          </div>
        </div>
      )}

    </div>
  );
}

export default Vehicles;