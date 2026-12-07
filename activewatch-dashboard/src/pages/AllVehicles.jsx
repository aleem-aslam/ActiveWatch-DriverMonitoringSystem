import React, { useEffect, useState } from "react";

import {
  Truck,
  Car,
  Building2,
  CheckCircle2,
  XCircle,
  HelpCircle,
  Search,
  RefreshCw,
  Download,
  Eye,
  X,
  CalendarDays,
  UserRound,
  AlertCircle,
  Clock,
  Hash
} from "lucide-react";

import {
  collection,
  getDocs
} from "firebase/firestore";

import { db } from "../firebase";

import "./AllVehicles.css";

// =====================================================
// HELPER FUNCTIONS
// =====================================================

const formatDate = (value) => {
  if (!value) return "N/A";

  try {
    const date =
      typeof value.toDate === "function"
        ? value.toDate()
        : new Date(value);

    if (Number.isNaN(date.getTime())) {
      return "N/A";
    }

    return date.toLocaleString("en-GB", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit"
    });
  } catch {
    return "N/A";
  }
};

const displayValue = (value) => {
  if (
    typeof value === "string" &&
    value.trim()
  ) {
    return value.trim();
  }

  if (
    typeof value === "number" &&
    Number.isFinite(value)
  ) {
    return String(value);
  }

  return "N/A";
};

const hasValue = (value) =>
  displayValue(value) !== "N/A";

const getVehicleStatus = (vehicle) => {
  if (vehicle.active === true) {
    return "Active";
  }

  if (vehicle.active === false) {
    return "Inactive";
  }

  return "Unknown";
};

const getVehicleName = (vehicle) => {
  return (
    [vehicle.make, vehicle.model]
      .filter(hasValue)
      .join(" ") ||
    vehicle.legacyVehicleName ||
    "Fleet Vehicle"
  );
};

// =====================================================
// MAIN COMPONENT
// =====================================================

export default function AllVehicles() {

  const [vehicles, setVehicles] = useState([]);
  const [companies, setCompanies] = useState([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [warning, setWarning] = useState("");

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] =
    useState("all");

  const [companyFilter, setCompanyFilter] =
    useState("all");

  const [selectedVehicle, setSelectedVehicle] =
    useState(null);

  const [lastRefresh, setLastRefresh] =
    useState(null);

  // ===================================================
  // FETCH FIREBASE DATA
  // ===================================================

  const fetchVehicles = async () => {

    setLoading(true);
    setError("");
    setWarning("");
    setSelectedVehicle(null);

    try {

      // Retrieve existing collections.
      // No fleetVehicles collection is required.

      const [
        usersSnapshot,
        assignmentsSnapshot,
        companiesSnapshot
      ] = await Promise.all([

        getDocs(
          collection(db, "users")
        ),

        getDocs(
          collection(db, "driverAssignments")
        ),

        getDocs(
          collection(db, "companies")
        )

      ]);

      // ===============================================
      // COMPANY RECORDS
      // ===============================================

      const companiesData =
        companiesSnapshot.docs.map((item) => ({
          ...item.data(),
          documentId: item.id
        }));

      companiesData.sort((a, b) =>
        displayValue(a.name).localeCompare(
          displayValue(b.name)
        )
      );

      // ===============================================
      // DRIVER ASSIGNMENTS
      // ===============================================

      const assignmentsMap = new Map();

      assignmentsSnapshot.docs.forEach((item) => {

        const assignment = item.data();

        const uid = assignment.uid;

        if (
          typeof uid !== "string" ||
          !uid.trim()
        ) {
          return;
        }

        const records =
          assignmentsMap.get(uid) || [];

        records.push({
          ...assignment,
          documentId: item.id
        });

        assignmentsMap.set(uid, records);

      });

      // ===============================================
      // EXTRACT VEHICLES FROM USER DOCUMENTS
      // ===============================================

      const vehiclesData = [];

      let conflictingAssignments = 0;

      usersSnapshot.docs.forEach((item) => {

        const driver = item.data();

        const driverUid = item.id;

        const vehicle =
          driver.vehicle &&
          typeof driver.vehicle === "object" &&
          !Array.isArray(driver.vehicle)
            ? driver.vehicle
            : {};

        // Support older vehicle profile format.

        const legacyVehicleName =
          typeof driver.profile?.vehicle === "string"
            ? driver.profile.vehicle.trim()
            : "";

        // Ignore empty default vehicle profiles.

        const hasVehicle =
          hasValue(vehicle.brand) ||
          hasValue(vehicle.model) ||
          hasValue(vehicle.registrationNumber) ||
          Boolean(legacyVehicleName);

        if (!hasVehicle) return;

        // =============================================
        // FIND DRIVER'S COMPANY ASSIGNMENT
        // =============================================

        const assignments =
          assignmentsMap.get(driverUid) || [];

        const activeAssignments =
          assignments.filter(
            (assignment) =>
              assignment.active === true
          );

        let assignment = null;

        let assignmentConflict = false;

        if (activeAssignments.length === 1) {

          assignment = activeAssignments[0];

        } else if (activeAssignments.length > 1) {

          assignmentConflict = true;

        } else if (assignments.length === 1) {

          assignment = assignments[0];

        } else if (assignments.length > 1) {

          assignmentConflict = true;

        }

        if (assignmentConflict) {
          conflictingAssignments += 1;
        }

        const companyId =
          typeof assignment?.companyId === "string"
            ? assignment.companyId
            : "";

        // Status represents driver assignment status.
        // It does not represent vehicle movement.

        const assignmentStatus =
          !assignmentConflict &&
          typeof assignment?.active === "boolean"
            ? assignment.active
            : null;

        // =============================================
        // BUILD VEHICLE PROFILE
        // =============================================

        vehiclesData.push({

          documentId: driverUid,

          driverId: driverUid,

          driverName:
            driver.fullName ||
            driver.name ||
            driver.email ||
            "Unknown Driver",

          driverEmail:
            driver.email || "",

          make: vehicle.brand || "",

          model: vehicle.model || "",

          year: vehicle.year || "",

          registrationNumber:
            vehicle.registrationNumber || "",

          vehicleType:
            vehicle.vehicleType ||
            vehicle.type ||
            "",

          color:
            vehicle.color || "",

          legacyVehicleName,

          companyId,

          active: assignmentStatus,

          assignedAt:
            assignment?.assignedAt || null,

          assignmentConflict,

          driverCreatedAt:
            driver.createdAt || null

        });

      });

      // ===============================================
      // SORT VEHICLES
      // ===============================================

      vehiclesData.sort((a, b) =>

        displayValue(
          a.registrationNumber ||
          getVehicleName(a)
        ).localeCompare(

          displayValue(
            b.registrationNumber ||
            getVehicleName(b)
          )

        )

      );

      setVehicles(vehiclesData);
      setCompanies(companiesData);

      if (conflictingAssignments > 0) {

        setWarning(
          `${conflictingAssignments} vehicle profile(s) have conflicting driver assignments. Their company and assignment status require review.`
        );

      }

      setLastRefresh(new Date());

    } catch (err) {

      console.error(
        "Error loading fleet vehicles:",
        err
      );

      setVehicles([]);
      setCompanies([]);
      setLastRefresh(null);

      setError(

        err.code === "permission-denied"

          ? "You do not have permission to access fleet vehicle records."

          : "Unable to load vehicle records. Please try again."

      );

    } finally {

      setLoading(false);

    }

  };

  // ===================================================
  // INITIAL LOADING
  // ===================================================

  useEffect(() => {

    fetchVehicles();

  }, []);

  // ===================================================
  // CLOSE MODAL WITH ESCAPE KEY
  // ===================================================

  useEffect(() => {

    const handleEscape = (event) => {

      if (event.key === "Escape") {

        setSelectedVehicle(null);

      }

    };

    document.addEventListener(
      "keydown",
      handleEscape
    );

    return () => {

      document.removeEventListener(
        "keydown",
        handleEscape
      );

    };

  }, []);

  // ===================================================
  // COMPANY NAME
  // ===================================================

  const getCompanyName = (companyId) => {

    if (!companyId) {

      return "Not assigned";

    }

    const company = companies.find(
      (item) => item.documentId === companyId
    );

    return company?.name ||
      companyId;

  };

  const getVehicleCompany = (vehicle) => {

    if (vehicle.assignmentConflict) {

      return "Assignment conflict";

    }

    return getCompanyName(vehicle.companyId);

  };

  // ===================================================
  // VEHICLE STATISTICS
  // ===================================================

  const totalVehicles = vehicles.length;

  const activeVehicles = vehicles.filter(
    (vehicle) => vehicle.active === true
  ).length;

  const inactiveVehicles = vehicles.filter(
    (vehicle) => vehicle.active === false
  ).length;

  const unknownVehicles = vehicles.filter(
    (vehicle) =>
      typeof vehicle.active !== "boolean"
  ).length;

  const statistics = [

    {
      title: "Total Vehicles",
      value: totalVehicles,
      description: "Driver vehicle profiles",
      icon: Truck,
      color: "teal"
    },

    {
      title: "Active Assignments",
      value: activeVehicles,
      description: "Vehicles of actively assigned drivers",
      icon: CheckCircle2,
      color: "green"
    },

    {
      title: "Inactive Assignments",
      value: inactiveVehicles,
      description: "Vehicles of inactive assignments",
      icon: XCircle,
      color: "red"
    },

    {
      title: "Unknown Status",
      value: unknownVehicles,
      description: "Unassigned or unverified assignments",
      icon: HelpCircle,
      color: "orange"
    }

  ];

  // ===================================================
  // SEARCH AND FILTER
  // ===================================================

  const filteredVehicles = vehicles.filter(
    (vehicle) => {

      const searchValue =
        search.trim().toLowerCase();

      const searchableFields = [

        vehicle.documentId,

        vehicle.registrationNumber,

        vehicle.make,

        vehicle.model,

        vehicle.legacyVehicleName,

        vehicle.year,

        vehicle.companyId,

        vehicle.driverId,

        vehicle.driverName,

        vehicle.driverEmail,

        getVehicleCompany(vehicle)

      ];

      const matchesSearch =
        searchableFields.some((value) =>

          displayValue(value)
            .toLowerCase()
            .includes(searchValue)

        );

      const matchesStatus =

        statusFilter === "all" ||

        getVehicleStatus(vehicle)
          .toLowerCase() === statusFilter;

      const matchesCompany =

        companyFilter === "all" ||

        (
          companyFilter === "unassigned" &&
          !vehicle.companyId &&
          !vehicle.assignmentConflict
        ) ||

        (
          companyFilter === "conflict" &&
          vehicle.assignmentConflict
        ) ||

        vehicle.companyId === companyFilter;

      return (

        matchesSearch &&

        matchesStatus &&

        matchesCompany

      );

    }
  );

  // ===================================================
  // EXPORT VEHICLES TO CSV
  // ===================================================

  const exportVehicles = () => {

    if (
      loading ||
      error ||
      filteredVehicles.length === 0
    ) {
      return;
    }

    const escapeCSV = (value) => {

      let text = String(value ?? "");

      // Prevent spreadsheet formula injection.

      if (/^[\s]*[=+\-@]/.test(text)) {

        text = "'" + text;

      }

      return `"${text.replace(/"/g, '""')}"`;

    };

    const headers = [

      "Driver Profile ID",

      "Registration Number",

      "Manufacturer",

      "Model",

      "Year",

      "Company",

      "Company ID",

      "Driver Name",

      "Driver Email",

      "Driver ID",

      "Assignment Status",

      "Assigned Date"

    ];

    const rows = filteredVehicles.map(
      (vehicle) => [

        vehicle.documentId,

        displayValue(vehicle.registrationNumber),

        displayValue(vehicle.make),

        displayValue(vehicle.model),

        displayValue(vehicle.year),

        getVehicleCompany(vehicle),

        displayValue(vehicle.companyId),

        displayValue(vehicle.driverName),

        displayValue(vehicle.driverEmail),

        displayValue(vehicle.driverId),

        getVehicleStatus(vehicle),

        formatDate(vehicle.assignedAt)

      ]
    );

    const csvContent = [

      headers,

      ...rows

    ]

      .map((row) =>
        row.map(escapeCSV).join(",")
      )

      .join("\r\n");

    const blob = new Blob(

      ["\uFEFF", csvContent],

      {
        type: "text/csv;charset=utf-8;"
      }

    );

    const url = URL.createObjectURL(blob);

    const link = document.createElement("a");

    link.href = url;

    link.download =
      "activewatch-all-vehicles.csv";

    document.body.appendChild(link);

    link.click();

    document.body.removeChild(link);

    setTimeout(() => {

      URL.revokeObjectURL(url);

    }, 1000);

  };

  // ===================================================
  // CLEAR FILTERS
  // ===================================================

  const clearFilters = () => {

    setSearch("");

    setStatusFilter("all");

    setCompanyFilter("all");

  };

  // ===================================================
  // PAGE INTERFACE
  // ===================================================

  return (

    <div className="av-page">

      {/* PAGE HEADER */}

      <div className="av-page-header">

        <div className="av-heading">

          <div className="av-heading-icon">

            <Truck size={28} />

          </div>

          <div>

            <span className="av-eyebrow">

              SUPER ADMINISTRATION

            </span>

            <h1>All Vehicles</h1>

            <p>
              Monitor fleet vehicles across the
              ActiveWatch platform.
            </p>

          </div>

        </div>

        {/* HEADER ACTIONS */}

        <div className="av-header-actions">

          <button
            type="button"
            className="av-secondary-btn"
            onClick={fetchVehicles}
            disabled={loading}
          >

            <RefreshCw
              size={17}
              className={
                loading ? "av-spinning" : ""
              }
            />

            Refresh

          </button>

          <button
            type="button"
            className="av-primary-btn"
            onClick={exportVehicles}
            disabled={
              loading ||
              Boolean(error) ||
              filteredVehicles.length === 0
            }
          >

            <Download size={17} />

            Export Vehicles

          </button>

        </div>

      </div>

      {/* ERROR MESSAGE */}

      {error && (

        <div
          className="av-error-message"
          role="alert"
        >

          <AlertCircle size={20} />

          <span>{error}</span>

          <button
            type="button"
            onClick={fetchVehicles}
            disabled={loading}
          >

            Try Again

          </button>

        </div>

      )}

      {/* WARNING MESSAGE */}

      {warning && (

        <div
          className="av-warning-message"
          role="status"
        >

          <AlertCircle size={19} />

          <span>{warning}</span>

        </div>

      )}

      {/* STATISTICS CARDS */}

      <div className="av-stats-grid">

        {statistics.map((stat) => {

          const Icon = stat.icon;

          return (

            <div
              className="av-stat-card"
              key={stat.title}
            >

              <div
                className={`av-stat-icon ${stat.color}`}
              >

                <Icon size={24} />

              </div>

              <div className="av-stat-content">

                <span>{stat.title}</span>

                <h2>

                  {loading || error
                    ? "—"
                    : stat.value}

                </h2>

                <p>{stat.description}</p>

              </div>

            </div>

          );

        })}

      </div>

      {/* VEHICLE TABLE CARD */}

      <div className="av-table-card">

        {/* TABLE HEADER */}

        <div className="av-table-header">

          <div>

            <h2>Registered Vehicles</h2>

            <p>
              View driver vehicle profiles,
              company assignments and assignment status.
            </p>

          </div>

          <span className="av-record-count">

            {loading || error

              ? "—"

              : `${totalVehicles} Vehicles`}

          </span>

        </div>

        {/* SEARCH AND FILTER TOOLBAR */}

        <div className="av-toolbar">

          {/* SEARCH INPUT */}

          <div className="av-search">

            <Search size={19} />

            <input
              type="text"
              placeholder="Search vehicle, driver or company..."
              value={search}
              onChange={(event) =>
                setSearch(event.target.value)
              }
              aria-label="Search vehicles"
            />

            {search && (

              <button
                type="button"
                className="av-clear-search"
                onClick={() => setSearch("")}
                aria-label="Clear search"
              >

                <X size={16} />

              </button>

            )}

          </div>

          {/* COMPANY FILTER */}

          <div className="av-filter">

            <select
              value={companyFilter}
              onChange={(event) =>
                setCompanyFilter(event.target.value)
              }
              aria-label="Filter vehicles by company"
            >

              <option value="all">

                All Companies

              </option>

              {companies.map((company) => (

                <option
                  key={company.documentId}
                  value={company.documentId}
                >

                  {company.name ||
                    company.documentId}

                </option>

              ))}

              <option value="unassigned">

                Not Assigned

              </option>

              <option value="conflict">

                Assignment Conflict

              </option>

            </select>

          </div>

          {/* STATUS FILTER */}

          <div className="av-filter">

            <select
              value={statusFilter}
              onChange={(event) =>
                setStatusFilter(event.target.value)
              }
              aria-label="Filter assignment status"
            >

              <option value="all">

                All Status

              </option>

              <option value="active">

                Active

              </option>

              <option value="inactive">

                Inactive

              </option>

              <option value="unknown">

                Unknown

              </option>

            </select>

          </div>

          {/* CLEAR FILTERS */}

          <button
            type="button"
            className="av-secondary-btn"
            onClick={clearFilters}
          >

            <X size={15} />

            Clear Filters

          </button>

        </div>

        {/* VEHICLES TABLE */}

        <div className="av-table-responsive">

          <table className="av-table">

            <thead>

              <tr>

                <th>Vehicle</th>

                <th>Registration</th>

                <th>Company</th>

                <th>Assigned Driver</th>

                <th>Assignment Status</th>

                <th>Assigned Date</th>

                <th>Actions</th>

              </tr>

            </thead>

            <tbody>

              {/* LOADING STATE */}

              {loading ? (

                <tr>

                  <td
                    colSpan={7}
                    className="av-empty-state"
                  >

                    <RefreshCw
                      size={34}
                      className="av-spinning"
                    />

                    <h3>Loading vehicles...</h3>

                    <p>
                      Retrieving vehicle profiles
                      from Firebase.
                    </p>

                  </td>

                </tr>

              ) : error ? (

                /* ERROR STATE */

                <tr>

                  <td
                    colSpan={7}
                    className="av-empty-state"
                  >

                    <AlertCircle size={38} />

                    <h3>Unable to load vehicles</h3>

                    <p>{error}</p>

                  </td>

                </tr>

              ) : filteredVehicles.length === 0 ? (

                /* EMPTY STATE */

                <tr>

                  <td
                    colSpan={7}
                    className="av-empty-state"
                  >

                    <div className="av-empty-icon">

                      <Truck size={40} />

                    </div>

                    <h3>

                      {totalVehicles === 0

                        ? "No vehicles registered"

                        : "No matching vehicles"}

                    </h3>

                    <p>

                      {totalVehicles === 0

                        ? "No completed vehicle profiles were found in driver accounts."

                        : "Try changing your search or selected filters."}

                    </p>

                    {totalVehicles > 0 && (

                      <button
                        type="button"
                        className="av-secondary-btn"
                        onClick={clearFilters}
                      >

                        Clear Filters

                      </button>

                    )}

                  </td>

                </tr>

              ) : (

                /* VEHICLE RECORDS */

                filteredVehicles.map((vehicle) => {

                  const status =
                    getVehicleStatus(vehicle);

                  return (

                    <tr key={vehicle.documentId}>

                      {/* VEHICLE INFORMATION */}

                      <td>

                        <div className="av-vehicle-cell">

                          <div className="av-vehicle-avatar">

                            <Car size={22} />

                          </div>

                          <div>

                            <strong>

                              {getVehicleName(vehicle)}

                            </strong>

                            <span>

                              Year:{" "}

                              {displayValue(vehicle.year)}

                            </span>

                          </div>

                        </div>

                      </td>

                      {/* REGISTRATION NUMBER */}

                      <td>

                        <span className="av-registration">

                          {displayValue(
                            vehicle.registrationNumber
                          )}

                        </span>

                      </td>

                      {/* COMPANY INFORMATION */}

                      <td>

                        <div className="av-company-cell">

                          <Building2 size={16} />

                          <span>

                            {getVehicleCompany(vehicle)}

                          </span>

                        </div>

                      </td>

                      {/* ASSIGNED DRIVER */}

                      <td>

                        <div className="av-driver-cell">

                          <UserRound size={16} />

                          <span
                            title={vehicle.driverId}
                          >

                            {vehicle.driverName}

                          </span>

                        </div>

                      </td>

                      {/* ASSIGNMENT STATUS */}

                      <td>

                        <span
                          className={`av-status-badge ${status.toLowerCase()}`}
                        >

                          <span className="av-status-dot" />

                          {status}

                        </span>

                      </td>

                      {/* ASSIGNED DATE */}

                      <td>

                        <div className="av-date-cell">

                          <CalendarDays size={15} />

                          <span>

                            {formatDate(
                              vehicle.assignedAt
                            )}

                          </span>

                        </div>

                      </td>

                      {/* ACTIONS */}

                      <td>

                        <div className="av-row-actions">

                          <button
                            type="button"
                            className="av-action-btn"
                            title="View Vehicle Details"
                            aria-label="View Vehicle Details"
                            onClick={() =>
                              setSelectedVehicle(vehicle)
                            }
                          >

                            <Eye size={17} />

                          </button>

                        </div>

                      </td>

                    </tr>

                  );

                })

              )}

            </tbody>

          </table>

        </div>

        {/* TABLE FOOTER */}

        <div className="av-table-footer">

          <span>

            {loading || error

              ? "Vehicle records unavailable"

              : `Showing ${filteredVehicles.length} of ${totalVehicles} vehicle profiles`}

          </span>

          {lastRefresh && (

            <div className="av-last-refresh">

              <Clock size={14} />

              Last refreshed:{" "}

              {lastRefresh.toLocaleTimeString()}

            </div>

          )}

        </div>

      </div>

      {/* VEHICLE DETAILS MODAL */}

      {selectedVehicle && (

        <div
          className="av-modal-backdrop"
          onClick={() =>
            setSelectedVehicle(null)
          }
        >

          <div
            className="av-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="av-modal-title"
            onClick={(event) =>
              event.stopPropagation()
            }
          >

            {/* MODAL HEADER */}

            <div className="av-modal-header">

              <h2 id="av-modal-title">

                Vehicle Details

              </h2>

              <button
                type="button"
                className="av-close-btn"
                onClick={() =>
                  setSelectedVehicle(null)
                }
                aria-label="Close vehicle details"
              >

                <X size={22} />

              </button>

            </div>

            {/* MODAL BODY */}

            <div className="av-modal-body">

              {/* VEHICLE PROFILE */}

              <div className="av-detail-profile">

                <div className="av-detail-avatar">

                  <Car size={42} />

                </div>

                <h3>

                  {getVehicleName(selectedVehicle)}

                </h3>

                <p>

                  {displayValue(
                    selectedVehicle.registrationNumber
                  )}

                </p>

                <span
                  className={`av-status-badge ${getVehicleStatus(
                    selectedVehicle
                  ).toLowerCase()}`}
                >

                  <span className="av-status-dot" />

                  {getVehicleStatus(selectedVehicle)}

                </span>

              </div>

              {/* GENERAL VEHICLE INFORMATION */}

              <div className="av-detail-section">

                <div className="av-section-heading">

                  <Car size={19} />

                  <h3>Vehicle Information</h3>

                </div>

                <div className="av-detail-grid">

                  <div className="av-detail-item">

                    <label>

                      <Hash size={15} />

                      Driver Profile ID

                    </label>

                    <strong className="av-id-text">

                      {selectedVehicle.documentId}

                    </strong>

                  </div>

                  <div className="av-detail-item">

                    <label>Registration Number</label>

                    <strong>

                      {displayValue(
                        selectedVehicle.registrationNumber
                      )}

                    </strong>

                  </div>

                  <div className="av-detail-item">

                    <label>Manufacturer</label>

                    <strong>

                      {displayValue(
                        selectedVehicle.make
                      )}

                    </strong>

                  </div>

                  <div className="av-detail-item">

                    <label>Vehicle Model</label>

                    <strong>

                      {displayValue(
                        selectedVehicle.model
                      )}

                    </strong>

                  </div>

                  <div className="av-detail-item">

                    <label>Manufacturing Year</label>

                    <strong>

                      {displayValue(
                        selectedVehicle.year
                      )}

                    </strong>

                  </div>

                  <div className="av-detail-item">

                    <label>Vehicle Type</label>

                    <strong>

                      {displayValue(
                        selectedVehicle.vehicleType
                      )}

                    </strong>

                  </div>

                  <div className="av-detail-item">

                    <label>Vehicle Color</label>

                    <strong>

                      {displayValue(
                        selectedVehicle.color
                      )}

                    </strong>

                  </div>

                  <div className="av-detail-item">

                    <label>Assignment Status</label>

                    <strong>

                      {getVehicleStatus(
                        selectedVehicle
                      )}

                    </strong>

                  </div>

                </div>

              </div>

              {/* COMPANY AND DRIVER ASSIGNMENT */}

              <div className="av-detail-section">

                <div className="av-section-heading">

                  <Building2 size={19} />

                  <h3>Assignment Information</h3>

                </div>

                <div className="av-detail-grid">

                  <div className="av-detail-item">

                    <label>Company Name</label>

                    <strong>

                      {getVehicleCompany(
                        selectedVehicle
                      )}

                    </strong>

                  </div>

                  <div className="av-detail-item">

                    <label>Company ID</label>

                    <strong className="av-id-text">

                      {displayValue(
                        selectedVehicle.companyId
                      )}

                    </strong>

                  </div>

                  <div className="av-detail-item">

                    <label>

                      <UserRound size={15} />

                      Driver Name

                    </label>

                    <strong>

                      {displayValue(
                        selectedVehicle.driverName
                      )}

                    </strong>

                  </div>

                  <div className="av-detail-item">

                    <label>Driver Email</label>

                    <strong className="av-id-text">

                      {displayValue(
                        selectedVehicle.driverEmail
                      )}

                    </strong>

                  </div>

                  <div className="av-detail-item">

                    <label>Driver UID</label>

                    <strong className="av-id-text">

                      {displayValue(
                        selectedVehicle.driverId
                      )}

                    </strong>

                  </div>

                  <div className="av-detail-item">

                    <label>

                      <CalendarDays size={15} />

                      Assigned Date

                    </label>

                    <strong>

                      {formatDate(
                        selectedVehicle.assignedAt
                      )}

                    </strong>

                  </div>

                </div>

              </div>

              {/* INFORMATION NOTICE */}

              <div className="av-information-box">

                <AlertCircle size={19} />

                <span>

                  Vehicle information is retrieved from
                  driver profiles in Firebase. Assignment
                  status represents the driver's company
                  assignment, not real-time vehicle movement.
                  Missing information is displayed as N/A.

                </span>

              </div>

            </div>

            {/* MODAL FOOTER */}

            <div className="av-modal-footer">

              <button
                type="button"
                className="av-secondary-btn"
                onClick={() =>
                  setSelectedVehicle(null)
                }
              >

                Close

              </button>

            </div>

          </div>

        </div>

      )}

    </div>

  );

}