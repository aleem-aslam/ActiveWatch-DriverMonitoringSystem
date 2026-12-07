
import React, {
  useEffect,
  useState,
  useMemo
} from "react";

import {
  AlertTriangle,
  Eye,
  Car,
  Activity,
  Search,
  RefreshCw,
  Download,
  X,
  CalendarDays,
  UserRound,
  MapPin,
  Clock,
  Gauge,
  Smartphone,
  AlertCircle,
  ExternalLink,
  Hash
} from "lucide-react";

import {
  collection,
  getDocs
} from "firebase/firestore";

import { db } from "../firebase";

import "./AllIncidents.css";


// =====================================================
// HELPER FUNCTIONS
// =====================================================

const displayValue = (value) => {

  if (
    value === null ||
    value === undefined ||
    value === ""
  ) {
    return "N/A";
  }

  if (
    typeof value === "string" ||
    typeof value === "number"
  ) {
    return String(value);
  }

  return "N/A";

};


const getIncidentDate = (incident) => {

  const value =
    incident.occurredAtIso ??
    incident.occurredAt ??
    incident.createdAt ??
    incident.timestamp;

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

};


const formatDate = (incident) => {

  const date = getIncidentDate(incident);

  if (!date) return "N/A";

  return date.toLocaleString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit"
  });

};


const formatNumber = (value, unit = "") => {

  if (
    value === null ||
    value === undefined ||
    value === ""
  ) {
    return "N/A";
  }

  const number = Number(value);

  if (!Number.isFinite(number)) {
    return "N/A";
  }

  return `${number.toFixed(2)} ${unit}`.trim();

};


// =====================================================
// INCIDENT TYPE CONFIGURATION
// =====================================================

const getIncidentType = (incident) => {

  return String(incident.type || "UNKNOWN")
    .trim()
    .toUpperCase()
    .replace(/[\s-]+/g, "_");

};


const getIncidentCategory = (incident) => {

  const type = getIncidentType(incident);

  if (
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

};


const getIncidentLabel = (incident) => {

  const type = getIncidentType(incident);

  if (type === "FCW") {
    return "Forward Collision Warning";
  }

  if (type === "DROWSINESS") {
    return "Drowsiness Detected";
  }

  if (type === "TAILGATING") {
    return "Tailgating";
  }

  return type
    .toLowerCase()
    .split("_")
    .filter(Boolean)
    .map(
      (word) =>
        word.charAt(0).toUpperCase() +
        word.slice(1)
    )
    .join(" ");

};


const hasLocation = (incident) => {

  const { latitude, longitude } = incident;

  if (
    latitude === null ||
    latitude === undefined ||
    latitude === "" ||
    longitude === null ||
    longitude === undefined ||
    longitude === ""
  ) {
    return false;
  }

  const lat = Number(latitude);
  const lng = Number(longitude);

  return (
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180
  );

};


// =====================================================
// MAIN COMPONENT
// =====================================================

export default function AllIncidents() {

  // ===================================================
  // STATES
  // ===================================================

  const [incidents, setIncidents] = useState([]);

  const [drivers, setDrivers] = useState([]);

  const [loading, setLoading] = useState(true);

  const [error, setError] = useState("");

  const [warning, setWarning] = useState("");

  const [search, setSearch] = useState("");

  const [typeFilter, setTypeFilter] =
    useState("all");

  const [dateFilter, setDateFilter] =
    useState("all");

  const [selectedIncident, setSelectedIncident] =
    useState(null);

  const [lastRefresh, setLastRefresh] =
    useState(null);

  const [currentPage, setCurrentPage] =
    useState(1);

  const recordsPerPage = 10;


  // ===================================================
  // FETCH FIREBASE INCIDENTS
  // ===================================================

  const fetchIncidents = async () => {

    setLoading(true);
    setError("");
    setWarning("");

    try {

      const [
        incidentsResult,
        driversResult
      ] = await Promise.allSettled([

        getDocs(
          collection(db, "fleetEvents")
        ),

        getDocs(
          collection(db, "users")
        )

      ]);


      // INCIDENT RECORDS

      if (incidentsResult.status === "rejected") {

        throw incidentsResult.reason;

      }

      const incidentsData =
        incidentsResult.value.docs.map((item) => ({

          ...item.data(),

          documentId: item.id

        }));


      // DRIVER PROFILES

      let driversData = [];

      if (driversResult.status === "fulfilled") {

        driversData =
          driversResult.value.docs.map((item) => ({

            ...item.data(),

            documentId: item.id

          }));

      } else {

        setWarning(
          "Driver profiles could not be loaded. Incident records are still available."
        );

      }


      // SORT NEWEST INCIDENTS FIRST

      incidentsData.sort((a, b) => {

        const firstDate =
          getIncidentDate(a)?.getTime() || 0;

        const secondDate =
          getIncidentDate(b)?.getTime() || 0;

        return secondDate - firstDate;

      });


      setIncidents(incidentsData);

      setDrivers(driversData);

      setLastRefresh(new Date());

      setCurrentPage(1);

    } catch (err) {

      console.error(
        "Error loading fleet incidents:",
        err
      );

      setError(

        err.code === "permission-denied"

          ? "You do not have permission to access incident records."

          : "Unable to load incidents. Please try again."

      );

    } finally {

      setLoading(false);

    }

  };


  // ===================================================
  // INITIAL LOADING
  // ===================================================

  useEffect(() => {

    fetchIncidents();

  }, []);


  // ===================================================
  // RESET PAGINATION WHEN FILTERS CHANGE
  // ===================================================

  useEffect(() => {

    setCurrentPage(1);

  }, [search, typeFilter, dateFilter]);


  // ===================================================
  // CLOSE MODAL USING ESCAPE
  // ===================================================

  useEffect(() => {

    const handleEscape = (event) => {

      if (event.key === "Escape") {

        setSelectedIncident(null);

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
  // DRIVER LOOKUP
  // ===================================================

  const driverMap = useMemo(() => {

    return new Map(

      drivers.map((driver) => [

        driver.documentId,

        driver

      ])

    );

  }, [drivers]);


  const getDriverId = (incident) => {

    return incident.uid ||
      incident.driverId ||
      "";

  };


  const getDriverName = (incident) => {

    const uid = getDriverId(incident);

    if (!uid) return "Unknown Driver";

    const driver = driverMap.get(uid);

    return (

      driver?.name ||

      driver?.fullName ||

      driver?.displayName ||

      "Unknown Driver"

    );

  };


  // ===================================================
  // INCIDENT STATISTICS
  // ===================================================

  const totalIncidents = incidents.length;

  const drowsinessIncidents = incidents.filter(

    (incident) =>
      getIncidentCategory(incident) === "drowsiness"

  ).length;

  const collisionIncidents = incidents.filter(

    (incident) =>
      getIncidentCategory(incident) === "collision"

  ).length;

  const tailgatingIncidents = incidents.filter(

    (incident) =>
      getIncidentCategory(incident) === "tailgating"

  ).length;


  const statistics = [

    {
      title: "Total Incidents",
      value: totalIncidents,
      description: "All recorded safety events",
      icon: AlertTriangle,
      color: "teal"
    },

    {
      title: "Drowsiness Alerts",
      value: drowsinessIncidents,
      description: "Driver fatigue events",
      icon: Eye,
      color: "orange"
    },

    {
      title: "Collision Warnings",
      value: collisionIncidents,
      description: "Forward collision alerts",
      icon: Car,
      color: "red"
    },

    {
      title: "Tailgating Alerts",
      value: tailgatingIncidents,
      description: "Unsafe following distance",
      icon: Activity,
      color: "blue"
    }

  ];


  // ===================================================
  // SEARCH AND FILTER
  // ===================================================

  const filteredIncidents = incidents.filter(

    (incident) => {

      const searchValue =
        search.trim().toLowerCase();

      const searchableFields = [

        incident.documentId,

        getDriverId(incident),

        getDriverName(incident),

        getIncidentType(incident),

        getIncidentLabel(incident),

        incident.platform

      ];


      const matchesSearch =
        searchableFields.some((value) =>

          displayValue(value)
            .toLowerCase()
            .includes(searchValue)

        );


      const matchesType =

        typeFilter === "all" ||

        getIncidentCategory(incident) === typeFilter;


      let matchesDate = true;

      if (dateFilter !== "all") {

        const incidentDate =
          getIncidentDate(incident);

        const now = new Date();

        if (!incidentDate) {

          matchesDate = false;

        } else if (dateFilter === "today") {

          const start = new Date(now);

          start.setHours(0, 0, 0, 0);

          matchesDate =

            incidentDate >= start &&

            incidentDate <= now;

        } else {

          const days =
            dateFilter === "7days" ? 7 : 30;

          const start = new Date(

            now.getTime() -
            days * 24 * 60 * 60 * 1000

          );

          matchesDate =

            incidentDate >= start &&

            incidentDate <= now;

        }

      }


      return (

        matchesSearch &&

        matchesType &&

        matchesDate

      );

    }

  );


  // ===================================================
  // PAGINATION
  // ===================================================

  const totalPages = Math.max(

    1,

    Math.ceil(
      filteredIncidents.length / recordsPerPage
    )

  );

  const activePage = Math.min(
    currentPage,
    totalPages
  );

  const startIndex =
    (activePage - 1) * recordsPerPage;

  const paginatedIncidents =
    filteredIncidents.slice(

      startIndex,

      startIndex + recordsPerPage

    );


  // ===================================================
  // CLEAR FILTERS
  // ===================================================

  const clearFilters = () => {

    setSearch("");

    setTypeFilter("all");

    setDateFilter("all");

    setCurrentPage(1);

  };


  // ===================================================
  // CSV EXPORT
  // ===================================================

  const exportIncidents = () => {

    if (filteredIncidents.length === 0) return;


    const escapeCSV = (value) => {

      let text = String(value ?? "");

      // Prevent spreadsheet formula injection.

      if (/^[\s]*[=+\-@]/.test(text)) {

        text = "'" + text;

      }

      return `"${text.replace(/"/g, '""')}"`;

    };


    const headers = [

      "Incident ID",

      "Incident Type",

      "Driver ID",

      "Driver Name",

      "Date and Time",

      "Own Speed (km/h)",

      "Lead Speed (km/h)",

      "Distance (m)",

      "TTC (s)",

      "Latitude",

      "Longitude",

      "Platform"

    ];


    const rows = filteredIncidents.map(

      (incident) => [

        incident.documentId,

        getIncidentLabel(incident),

        getDriverId(incident),

        getDriverName(incident),

        formatDate(incident),

        displayValue(incident.ownSpeedKmh),

        displayValue(incident.leadSpeedKmh),

        displayValue(incident.distanceMeters),

        displayValue(incident.ttcSeconds),

        displayValue(incident.latitude),

        displayValue(incident.longitude),

        displayValue(incident.platform)

      ]

    );


    const csvContent = [

      headers,

      ...rows

    ]

      .map(
        (row) => row.map(escapeCSV).join(",")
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
      "activewatch-all-incidents.csv";

    document.body.appendChild(link);

    link.click();

    document.body.removeChild(link);

    setTimeout(() => {

      URL.revokeObjectURL(url);

    }, 1000);

  };


  // ===================================================
  // INCIDENT ICON
  // ===================================================

  const getIncidentIcon = (incident) => {

    const category =
      getIncidentCategory(incident);

    if (category === "drowsiness") {
      return Eye;
    }

    if (category === "collision") {
      return Car;
    }

    if (category === "tailgating") {
      return Activity;
    }

    return AlertTriangle;

  };


  // ===================================================
  // PAGE INTERFACE
  // ===================================================

  return (

    <div className="ai-page">


      {/* =============================================
          PAGE HEADER
      ============================================= */}

      <div className="ai-page-header">

        <div className="ai-heading">

          <div className="ai-heading-icon">

            <AlertTriangle size={28} />

          </div>

          <div>

            <span className="ai-eyebrow">

              SUPER ADMINISTRATION

            </span>

            <h1>All Incidents</h1>

            <p>

              Monitor and analyze safety incidents
              across the ActiveWatch platform.

            </p>

          </div>

        </div>


        <div className="ai-header-actions">

          <button
            type="button"
            className="ai-secondary-btn"
            onClick={fetchIncidents}
            disabled={loading}
          >

            <RefreshCw
              size={17}
              className={
                loading ? "ai-spinning" : ""
              }
            />

            Refresh

          </button>


          <button
            type="button"
            className="ai-primary-btn"
            onClick={exportIncidents}
            disabled={
              loading ||
              Boolean(error) ||
              filteredIncidents.length === 0
            }
          >

            <Download size={17} />

            Export Incidents

          </button>

        </div>

      </div>


      {/* =============================================
          ERROR MESSAGE
      ============================================= */}

      {error && (

        <div
          className="ai-error-message"
          role="alert"
        >

          <AlertCircle size={20} />

          <span>{error}</span>

          <button
            type="button"
            onClick={fetchIncidents}
            disabled={loading}
          >

            Try Again

          </button>

        </div>

      )}


      {warning && (

        <div
          className="ai-warning-message"
          role="status"
        >

          <AlertCircle size={20} />

          <span>{warning}</span>

        </div>

      )}


      {/* =============================================
          STATISTICS CARDS
      ============================================= */}

      <div className="ai-stats-grid">

        {statistics.map((stat) => {

          const Icon = stat.icon;

          return (

            <div
              className="ai-stat-card"
              key={stat.title}
            >

              <div
                className={`ai-stat-icon ${stat.color}`}
              >

                <Icon size={24} />

              </div>

              <div className="ai-stat-content">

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


      {/* =============================================
          INCIDENTS TABLE CARD
      ============================================= */}

      <div className="ai-table-card">


        <div className="ai-table-header">

          <div>

            <h2>Incident History</h2>

            <p>

              Review recorded driver monitoring
              and road safety events.

            </p>

          </div>

          <span className="ai-record-count">

            {loading || error

              ? "—"

              : `${totalIncidents} Incidents`}

          </span>

        </div>


        {/* ===========================================
            SEARCH AND FILTERS
        =========================================== */}

        <div className="ai-toolbar">


          {/* SEARCH */}

          <div className="ai-search">

            <Search size={19} />

            <input
              type="text"
              placeholder="Search incident, driver or event ID..."
              value={search}
              onChange={(event) =>
                setSearch(event.target.value)
              }
              aria-label="Search incidents"
            />

            {search && (

              <button
                type="button"
                className="ai-clear-search"
                onClick={() => setSearch("")}
                aria-label="Clear search"
              >

                <X size={16} />

              </button>

            )}

          </div>


          {/* INCIDENT TYPE FILTER */}

          <div className="ai-filter">

            <select
              value={typeFilter}
              onChange={(event) =>
                setTypeFilter(event.target.value)
              }
              aria-label="Filter by incident type"
            >

              <option value="all">
                All Incident Types
              </option>

              <option value="drowsiness">
                Drowsiness
              </option>

              <option value="collision">
                Collision Warning
              </option>

              <option value="tailgating">
                Tailgating
              </option>

              <option value="other">
                Other Incidents
              </option>

            </select>

          </div>


          {/* DATE FILTER */}

          <div className="ai-filter">

            <select
              value={dateFilter}
              onChange={(event) =>
                setDateFilter(event.target.value)
              }
              aria-label="Filter by date"
            >

              <option value="all">
                All Time
              </option>

              <option value="today">
                Today
              </option>

              <option value="7days">
                Last 7 Days
              </option>

              <option value="30days">
                Last 30 Days
              </option>

            </select>

          </div>


          <button
            type="button"
            className="ai-secondary-btn"
            onClick={clearFilters}
          >

            <X size={16} />

            Clear Filters

          </button>

        </div>


        {/* ===========================================
            INCIDENTS TABLE
        =========================================== */}

        <div className="ai-table-responsive">

          <table className="ai-table">

            <thead>

              <tr>

                <th>Incident Type</th>

                <th>Driver</th>

                <th>Date & Time</th>

                <th>Speed</th>

                <th>Distance</th>

                <th>Location</th>

                <th>Actions</th>

              </tr>

            </thead>


            <tbody>


              {/* LOADING STATE */}

              {loading ? (

                <tr>

                  <td
                    colSpan={7}
                    className="ai-empty-state"
                  >

                    <RefreshCw
                      size={36}
                      className="ai-spinning"
                    />

                    <h3>Loading incidents...</h3>

                    <p>

                      Retrieving incident records
                      from Firebase.

                    </p>

                  </td>

                </tr>

              ) : error ? (


                /* ERROR STATE */

                <tr>

                  <td
                    colSpan={7}
                    className="ai-empty-state"
                  >

                    <AlertCircle size={38} />

                    <h3>Unable to load incidents</h3>

                    <p>{error}</p>

                  </td>

                </tr>

              ) : filteredIncidents.length === 0 ? (


                /* EMPTY STATE */

                <tr>

                  <td
                    colSpan={7}
                    className="ai-empty-state"
                  >

                    <div className="ai-empty-icon">

                      <AlertTriangle size={40} />

                    </div>

                    <h3>

                      {totalIncidents === 0

                        ? "No incidents recorded"

                        : "No matching incidents"}

                    </h3>

                    <p>

                      {totalIncidents === 0

                        ? "No incident records were returned from the fleetEvents collection."

                        : "Try changing your search or selected filters."}

                    </p>

                    {totalIncidents > 0 && (

                      <button
                        type="button"
                        className="ai-secondary-btn"
                        onClick={clearFilters}
                      >

                        Clear Filters

                      </button>

                    )}

                  </td>

                </tr>

              ) : (


                /* INCIDENT RECORDS */

                paginatedIncidents.map((incident) => {

                  const Icon =
                    getIncidentIcon(incident);

                  const category =
                    getIncidentCategory(incident);

                  const driverId =
                    getDriverId(incident);

                  return (

                    <tr key={incident.documentId}>


                      {/* INCIDENT TYPE */}

                      <td>

                        <div className="ai-incident-cell">

                          <div
                            className={`ai-incident-icon ${category}`}
                          >

                            <Icon size={21} />

                          </div>

                          <div>

                            <strong>

                              {getIncidentLabel(incident)}

                            </strong>

                            <span
                              title={incident.documentId}
                            >

                              ID:{" "}

                              {incident.documentId.slice(0, 12)}

                              {incident.documentId.length > 12
                                ? "..."
                                : ""}

                            </span>

                          </div>

                        </div>

                      </td>


                      {/* DRIVER */}

                      <td>

                        <div className="ai-driver-cell">

                          <div className="ai-driver-avatar">

                            <UserRound size={17} />

                          </div>

                          <div>

                            <strong>

                              {getDriverName(incident)}

                            </strong>

                            <span title={driverId}>

                              {driverId

                                ? driverId.slice(0, 12) +
                                  (driverId.length > 12
                                    ? "..."
                                    : "")

                                : "No driver ID"}

                            </span>

                          </div>

                        </div>

                      </td>


                      {/* DATE AND TIME */}

                      <td>

                        <div className="ai-date-cell">

                          <CalendarDays size={15} />

                          {formatDate(incident)}

                        </div>

                      </td>


                      {/* VEHICLE SPEED */}

                      <td>

                        <span className="ai-metric">

                          <Gauge size={16} />

                          {formatNumber(
                            incident.ownSpeedKmh,
                            "km/h"
                          )}

                        </span>

                      </td>


                      {/* DISTANCE */}

                      <td>

                        <span className="ai-metric">

                          {formatNumber(
                            incident.distanceMeters,
                            "m"
                          )}

                        </span>

                      </td>


                      {/* LOCATION */}

                      <td>

                        {hasLocation(incident) ? (

                          <a
                            className="ai-location-link"
                            href={`https://www.google.com/maps?q=${Number(
                              incident.latitude
                            )},${Number(
                              incident.longitude
                            )}`}
                            target="_blank"
                            rel="noopener noreferrer"
                          >

                            <MapPin size={15} />

                            View Map

                            <ExternalLink size={12} />

                          </a>

                        ) : (

                          <span className="ai-location-unavailable">

                            Not available

                          </span>

                        )}

                      </td>


                      {/* ACTIONS */}

                      <td>

                        <button
                          type="button"
                          className="ai-action-btn"
                          title="View Incident Details"
                          aria-label="View incident details"
                          onClick={() =>
                            setSelectedIncident(incident)
                          }
                        >

                          <Eye size={18} />

                        </button>

                      </td>

                    </tr>

                  );

                })

              )}

            </tbody>

          </table>

        </div>


        {/* ===========================================
            TABLE FOOTER AND PAGINATION
        =========================================== */}

        <div className="ai-table-footer">

          <div className="ai-footer-info">

            <span>

              {loading || error

                ? "Incident records unavailable"

                : filteredIncidents.length === 0

                  ? "Showing 0 incidents"

                  : `Showing ${startIndex + 1}–${Math.min(
                      startIndex + recordsPerPage,
                      filteredIncidents.length
                    )} of ${filteredIncidents.length} incidents`}

            </span>


            {lastRefresh && (

              <small>

                <Clock size={13} />

                Last refreshed:{" "}

                {lastRefresh.toLocaleTimeString()}

              </small>

            )}

          </div>


          {!loading &&
            !error &&
            filteredIncidents.length > 0 && (

              <div className="ai-pagination">

                <button
                  type="button"
                  disabled={activePage === 1}
                  onClick={() =>
                    setCurrentPage(activePage - 1)
                  }
                >

                  Previous

                </button>

                <span>

                  {activePage} / {totalPages}

                </span>

                <button
                  type="button"
                  disabled={activePage >= totalPages}
                  onClick={() =>
                    setCurrentPage(activePage + 1)
                  }
                >

                  Next

                </button>

              </div>

            )}

        </div>

      </div>


      {/* =============================================
          INCIDENT DETAILS MODAL
      ============================================= */}

      {selectedIncident && (

        <div
          className="ai-modal-backdrop"
          onClick={() =>
            setSelectedIncident(null)
          }
        >

          <div
            className="ai-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="ai-modal-title"
            onClick={(event) =>
              event.stopPropagation()
            }
          >


            {/* MODAL HEADER */}

            <div className="ai-modal-header">

              <h2 id="ai-modal-title">

                Incident Details

              </h2>

              <button
                type="button"
                className="ai-close-btn"
                onClick={() =>
                  setSelectedIncident(null)
                }
                aria-label="Close incident details"
              >

                <X size={22} />

              </button>

            </div>


            {/* MODAL BODY */}

            <div className="ai-modal-body">


              {/* INCIDENT PROFILE */}

              <div className="ai-detail-profile">

                <div
                  className={`ai-detail-avatar ${getIncidentCategory(
                    selectedIncident
                  )}`}
                >

                  <AlertTriangle size={42} />

                </div>

                <h3>

                  {getIncidentLabel(selectedIncident)}

                </h3>

                <p>

                  {formatDate(selectedIncident)}

                </p>

                <span
                  className={`ai-type-badge ${getIncidentCategory(
                    selectedIncident
                  )}`}
                >

                  Recorded Safety Event

                </span>

              </div>


              {/* =====================================
                  INCIDENT INFORMATION
              ===================================== */}

              <div className="ai-detail-section">

                <div className="ai-section-heading">

                  <AlertTriangle size={19} />

                  <h3>Incident Information</h3>

                </div>

                <div className="ai-detail-grid">

                  <div className="ai-detail-item">

                    <label>

                      <Hash size={14} />

                      Incident ID

                    </label>

                    <strong className="ai-id-text">

                      {selectedIncident.documentId}

                    </strong>

                  </div>


                  <div className="ai-detail-item">

                    <label>Incident Type</label>

                    <strong>

                      {getIncidentLabel(
                        selectedIncident
                      )}

                    </strong>

                  </div>


                  <div className="ai-detail-item">

                    <label>

                      <CalendarDays size={14} />

                      Date and Time

                    </label>

                    <strong>

                      {formatDate(selectedIncident)}

                    </strong>

                  </div>


                  <div className="ai-detail-item">

                    <label>

                      <Smartphone size={14} />

                      Platform

                    </label>

                    <strong>

                      {displayValue(
                        selectedIncident.platform
                      )}

                    </strong>

                  </div>

                </div>

              </div>


              {/* =====================================
                  DRIVER INFORMATION
              ===================================== */}

              <div className="ai-detail-section">

                <div className="ai-section-heading">

                  <UserRound size={19} />

                  <h3>Driver Information</h3>

                </div>

                <div className="ai-detail-grid">

                  <div className="ai-detail-item">

                    <label>Driver Name</label>

                    <strong>

                      {getDriverName(
                        selectedIncident
                      )}

                    </strong>

                  </div>


                  <div className="ai-detail-item">

                    <label>Driver ID</label>

                    <strong className="ai-id-text">

                      {displayValue(
                        getDriverId(selectedIncident)
                      )}

                    </strong>

                  </div>

                </div>

              </div>


              {/* =====================================
                  VEHICLE TELEMETRY
              ===================================== */}

              <div className="ai-detail-section">

                <div className="ai-section-heading">

                  <Gauge size={19} />

                  <h3>Vehicle Telemetry</h3>

                </div>

                <div className="ai-telemetry-grid">

                  <div className="ai-telemetry-card">

                    <Gauge size={23} />

                    <span>Own Vehicle Speed</span>

                    <strong>

                      {formatNumber(
                        selectedIncident.ownSpeedKmh,
                        "km/h"
                      )}

                    </strong>

                  </div>


                  <div className="ai-telemetry-card">

                    <Car size={23} />

                    <span>Lead Vehicle Speed</span>

                    <strong>

                      {formatNumber(
                        selectedIncident.leadSpeedKmh,
                        "km/h"
                      )}

                    </strong>

                  </div>


                  <div className="ai-telemetry-card">

                    <Activity size={23} />

                    <span>Following Distance</span>

                    <strong>

                      {formatNumber(
                        selectedIncident.distanceMeters,
                        "m"
                      )}

                    </strong>

                  </div>


                  <div className="ai-telemetry-card">

                    <Clock size={23} />

                    <span>Time to Collision</span>

                    <strong>

                      {formatNumber(
                        selectedIncident.ttcSeconds,
                        "s"
                      )}

                    </strong>

                  </div>

                </div>

              </div>


              {/* =====================================
                  LOCATION INFORMATION
              ===================================== */}

              <div className="ai-detail-section">

                <div className="ai-section-heading">

                  <MapPin size={19} />

                  <h3>Incident Location</h3>

                </div>

                {hasLocation(selectedIncident) ? (

                  <>

                    <div className="ai-detail-grid">

                      <div className="ai-detail-item">

                        <label>Latitude</label>

                        <strong>

                          {selectedIncident.latitude}

                        </strong>

                      </div>


                      <div className="ai-detail-item">

                        <label>Longitude</label>

                        <strong>

                          {selectedIncident.longitude}

                        </strong>

                      </div>

                    </div>


                    <a
                      className="ai-map-btn"
                      href={`https://www.google.com/maps?q=${Number(
                        selectedIncident.latitude
                      )},${Number(
                        selectedIncident.longitude
                      )}`}
                      target="_blank"
                      rel="noopener noreferrer"
                    >

                      <MapPin size={17} />

                      Open in Google Maps

                      <ExternalLink size={15} />

                    </a>

                  </>

                ) : (

                  <div className="ai-no-location">

                    <MapPin size={30} />

                    <strong>

                      Location unavailable

                    </strong>

                    <p>

                      GPS coordinates were not
                      recorded for this incident.

                    </p>

                  </div>

                )}

              </div>


              {/* ADDITIONAL DETAILS */}

              <div className="ai-detail-section">

                <div className="ai-section-heading">

                  <AlertCircle size={19} />

                  <h3>Additional Information</h3>

                </div>

                <div className="ai-description">

                  {displayValue(
                    selectedIncident.detail
                  )}

                </div>

              </div>


              {/* INFORMATION NOTICE */}

              <div className="ai-information-box">

                <AlertCircle size={19} />

                <span>

                  Incident information is retrieved
                  from Firebase. Missing telemetry is
                  displayed as N/A. Recorded alerts
                  do not necessarily indicate that
                  an actual collision occurred.

                </span>

              </div>

            </div>


            {/* MODAL FOOTER */}

            <div className="ai-modal-footer">

              <button
                type="button"
                className="ai-secondary-btn"
                onClick={() =>
                  setSelectedIncident(null)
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
