
import React, {
  useEffect,
  useState
} from "react";

import {
  Users,
  UserRound,
  ShieldCheck,
  AlertTriangle,
  Activity,
  Search,
  RefreshCw,
  Download,
  Eye,
  X,
  CalendarDays,
  Gauge,
  MapPin,
  Smartphone,
  Clock,
  AlertCircle,
  Car,
  Navigation
} from "lucide-react";

import {
  collection,
  getDocs
} from "firebase/firestore";

import { db } from "../firebase";

import "./AllDrivers.css";


// =====================================================
// HELPER FUNCTIONS
// =====================================================

const formatDate = (value) => {

  if (!value) return "Not available";

  try {

    const date =
      typeof value.toDate === "function"
        ? value.toDate()
        : new Date(value);

    if (Number.isNaN(date.getTime())) {
      return "Not available";
    }

    return date.toLocaleString("en-GB", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit"
    });

  } catch {

    return "Not available";

  }

};


const formatNumber = (value, decimals = 1) => {

  if (
    typeof value !== "number" ||
    !Number.isFinite(value)
  ) {
    return "N/A";
  }

  return value.toFixed(decimals);

};


const formatEventType = (type) => {

  if (!type) return "No recorded event";

  return String(type)
    .replace(/_/g, " ")
    .toLowerCase()
    .replace(/\b\w/g, (letter) =>
      letter.toUpperCase()
    );

};


// =====================================================
// MAIN COMPONENT
// =====================================================

export default function AllDrivers() {

  // ===================================================
  // STATES
  // ===================================================

  const [drivers, setDrivers] = useState([]);

  const [loading, setLoading] = useState(true);

  const [error, setError] = useState("");

  const [search, setSearch] = useState("");

  const [eventFilter, setEventFilter] =
    useState("all");

  const [selectedDriver, setSelectedDriver] =
    useState(null);

  const [lastRefresh, setLastRefresh] =
    useState(null);


  // ===================================================
  // FETCH DRIVERS FROM FIRESTORE
  // ===================================================

  const fetchDrivers = async () => {

    setLoading(true);
    setError("");

    try {

      const snapshot = await getDocs(
        collection(db, "fleetDrivers")
      );

      const driversData = snapshot.docs.map(
        (document) => {

          const data = document.data();

          return {

            documentId: document.id,

            uid:
              data.lastEvent?.uid ||
              document.id,

            lastEvent:
              data.lastEvent || null

          };

        }
      );


      // Sort drivers by their latest recorded event.

      driversData.sort((a, b) => {

        const dateA = Date.parse(
          a.lastEvent?.occurredAtIso || ""
        ) || 0;

        const dateB = Date.parse(
          b.lastEvent?.occurredAtIso || ""
        ) || 0;

        return dateB - dateA;

      });


      setDrivers(driversData);

      setLastRefresh(new Date());

    } catch (err) {

      console.error(
        "Error loading fleet drivers:",
        err
      );

      setError(

        err.code === "permission-denied"

          ? "You do not have permission to access fleet driver records."

          : "Unable to load driver records. Please try again."

      );

    } finally {

      setLoading(false);

    }

  };


  // ===================================================
  // INITIAL DATA LOADING
  // ===================================================

  useEffect(() => {

    fetchDrivers();

  }, []);


  // ===================================================
  // CLOSE MODAL USING ESCAPE KEY
  // ===================================================

  useEffect(() => {

    const handleEscape = (event) => {

      if (event.key === "Escape") {

        setSelectedDriver(null);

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
  // DRIVER STATISTICS
  // ===================================================

  const totalDrivers = drivers.length;


  const driversWithEvents = drivers.filter(
    (driver) => Boolean(driver.lastEvent?.type)
  ).length;


  const driversWithoutEvents = drivers.filter(
    (driver) => !driver.lastEvent?.type
  ).length;


  const androidDrivers = drivers.filter(
    (driver) =>
      driver.lastEvent?.platform
        ?.toLowerCase() === "android"
  ).length;


  // ===================================================
  // AVAILABLE INCIDENT TYPES
  // ===================================================

  const eventTypes = [

    ...new Set(

      drivers

        .map((driver) => driver.lastEvent?.type)

        .filter(Boolean)

    )

  ].sort();


  // ===================================================
  // SEARCH AND FILTER DRIVERS
  // ===================================================

  const filteredDrivers = drivers.filter(
    (driver) => {

      const searchValue =
        search.trim().toLowerCase();

      const matchesSearch =

        driver.uid
          .toLowerCase()
          .includes(searchValue) ||

        driver.documentId
          .toLowerCase()
          .includes(searchValue) ||

        formatEventType(driver.lastEvent?.type)
          .toLowerCase()
          .includes(searchValue) ||

        (driver.lastEvent?.platform || "")
          .toLowerCase()
          .includes(searchValue);


      const matchesEvent =

        eventFilter === "all" ||

        (
          eventFilter === "none" &&
          !driver.lastEvent?.type
        ) ||

        driver.lastEvent?.type === eventFilter;


      return matchesSearch && matchesEvent;

    }
  );


  // ===================================================
  // EXPORT DRIVER RECORDS TO CSV
  // ===================================================

  const exportDrivers = () => {

    if (filteredDrivers.length === 0) return;


    // Escape CSV values and protect against
    // spreadsheet formula injection.

    const escapeCSV = (value) => {

      let text = String(value ?? "");

      if (/^[\s]*[=+\-@]/.test(text)) {

        text = "'" + text;

      }

      return `"${text.replace(/"/g, '""')}"`;

    };


    const headers = [

      "Driver UID",

      "Latest Incident",

      "Own Speed (km/h)",

      "Lead Vehicle Speed (km/h)",

      "Distance (meters)",

      "TTC (seconds)",

      "Platform",

      "Last Event Time"

    ];


    const rows = filteredDrivers.map(
      (driver) => [

        driver.uid,

        formatEventType(driver.lastEvent?.type),

        driver.lastEvent?.ownSpeedKmh ?? "",

        driver.lastEvent?.leadSpeedKmh ?? "",

        driver.lastEvent?.distanceMeters ?? "",

        driver.lastEvent?.ttcSeconds ?? "",

        driver.lastEvent?.platform ?? "",

        driver.lastEvent?.occurredAtIso ?? ""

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
      "activewatch-all-drivers.csv";

    document.body.appendChild(link);

    link.click();

    document.body.removeChild(link);

    setTimeout(() => {
      URL.revokeObjectURL(url);
    }, 1000);

  };


  // ===================================================
  // STATISTICS CARDS CONFIGURATION
  // ===================================================

  const statistics = [

    {
      title: "Total Drivers",
      value: totalDrivers,
      description: "Registered fleet driver records",
      icon: Users,
      color: "teal"
    },

    {
      title: "Drivers With Events",
      value: driversWithEvents,
      description: "Drivers with recorded safety events",
      icon: AlertTriangle,
      color: "orange"
    },

    {
      title: "No Recorded Events",
      value: driversWithoutEvents,
      description: "Drivers without a recorded event",
      icon: ShieldCheck,
      color: "green"
    },

    {
      title: "Android Drivers",
      value: androidDrivers,
      description: "Latest event reported from Android",
      icon: Smartphone,
      color: "blue"
    }

  ];


  // ===================================================
  // PAGE INTERFACE
  // ===================================================

  return (

    <div className="ad-page">


      {/* =============================================
          PAGE HEADER
      ============================================= */}

      <div className="ad-page-header">

        <div className="ad-heading">

          <div className="ad-heading-icon">

            <Users size={28} />

          </div>

          <div>

            <span className="ad-eyebrow">

              SUPER ADMINISTRATION

            </span>

            <h1>All Drivers</h1>

            <p>

              Monitor fleet drivers and their latest
              safety activities.

            </p>

          </div>

        </div>


        <div className="ad-header-actions">

          <button
            type="button"
            className="ad-secondary-btn"
            onClick={fetchDrivers}
            disabled={loading}
          >

            <RefreshCw
              size={17}
              className={
                loading ? "ad-spinning" : ""
              }
            />

            Refresh

          </button>


          <button
            type="button"
            className="ad-primary-btn"
            onClick={exportDrivers}
            disabled={
              loading ||
              Boolean(error) ||
              filteredDrivers.length === 0
            }
          >

            <Download size={17} />

            Export Drivers

          </button>

        </div>

      </div>


      {/* =============================================
          ERROR MESSAGE
      ============================================= */}

      {error && (

        <div
          className="ad-error-message"
          role="alert"
        >

          <AlertCircle size={20} />

          <span>{error}</span>

          <button
            type="button"
            onClick={fetchDrivers}
            disabled={loading}
          >

            Try Again

          </button>

        </div>

      )}


      {/* =============================================
          STATISTICS CARDS
      ============================================= */}

      <div className="ad-stats-grid">

        {statistics.map((stat) => {

          const Icon = stat.icon;

          return (

            <div
              className="ad-stat-card"
              key={stat.title}
            >

              <div
                className={`ad-stat-icon ${stat.color}`}
              >

                <Icon size={24} />

              </div>

              <div className="ad-stat-content">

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
          DRIVER MANAGEMENT TABLE
      ============================================= */}

      <div className="ad-table-card">


        {/* TABLE HEADER */}

        <div className="ad-table-header">

          <div>

            <h2>Registered Drivers</h2>

            <p>

              View driver records and latest
              safety event information.

            </p>

          </div>

          <span className="ad-record-count">

            {loading || error
              ? "—"
              : `${totalDrivers} Drivers`}

          </span>

        </div>


        {/* ===========================================
            SEARCH AND FILTER TOOLBAR
        =========================================== */}

        <div className="ad-toolbar">


          {/* SEARCH INPUT */}

          <div className="ad-search">

            <Search size={19} />

            <input
              type="text"
              placeholder="Search driver UID or incident..."
              value={search}
              onChange={(event) =>
                setSearch(event.target.value)
              }
              aria-label="Search drivers"
            />

            {search && (

              <button
                type="button"
                className="ad-clear-search"
                onClick={() => setSearch("")}
                aria-label="Clear search"
              >

                <X size={16} />

              </button>

            )}

          </div>


          {/* INCIDENT TYPE FILTER */}

          <div className="ad-filter">

            <select
              value={eventFilter}
              onChange={(event) =>
                setEventFilter(event.target.value)
              }
              aria-label="Filter by latest incident"
            >

              <option value="all">

                All Incident Types

              </option>

              {eventTypes.map((type) => (

                <option
                  key={type}
                  value={type}
                >

                  {formatEventType(type)}

                </option>

              ))}

              <option value="none">

                No Recorded Events

              </option>

            </select>

          </div>


          {/* CLEAR FILTERS */}

          <button
            type="button"
            className="ad-secondary-btn"
            onClick={() => {

              setSearch("");

              setEventFilter("all");

            }}
          >

            <X size={15} />

            Clear Filters

          </button>

        </div>


        {/* ===========================================
            DRIVERS TABLE
        =========================================== */}

        <div className="ad-table-responsive">

          <table className="ad-table">

            <thead>

              <tr>

                <th>Driver</th>

                <th>Latest Incident</th>

                <th>Recorded Speed</th>

                <th>Distance</th>

                <th>Platform</th>

                <th>Last Event</th>

                <th>Actions</th>

              </tr>

            </thead>


            <tbody>


              {/* LOADING STATE */}

              {loading ? (

                <tr>

                  <td
                    colSpan={7}
                    className="ad-empty-state"
                  >

                    <RefreshCw
                      size={32}
                      className="ad-spinning"
                    />

                    <h3>Loading drivers...</h3>

                    <p>

                      Retrieving driver records
                      from Firebase.

                    </p>

                  </td>

                </tr>

              ) : error ? (


                /* ERROR STATE */

                <tr>

                  <td
                    colSpan={7}
                    className="ad-empty-state"
                  >

                    <AlertCircle size={36} />

                    <h3>Unable to load drivers</h3>

                    <p>{error}</p>

                  </td>

                </tr>

              ) : filteredDrivers.length === 0 ? (


                /* EMPTY STATE */

                <tr>

                  <td
                    colSpan={7}
                    className="ad-empty-state"
                  >

                    <Users size={40} />

                    <h3>No drivers found</h3>

                    <p>

                      No driver records match
                      your current filters.

                    </p>

                  </td>

                </tr>

              ) : (


                /* DRIVER RECORDS */

                filteredDrivers.map((driver) => (

                  <tr key={driver.documentId}>


                    {/* DRIVER INFORMATION */}

                    <td>

                      <div className="ad-driver-cell">

                        <div className="ad-driver-avatar">

                          <UserRound size={21} />

                        </div>

                        <div>

                          <strong>

                            Fleet Driver

                          </strong>

                          <span title={driver.uid}>

                            UID: {driver.uid.slice(0, 12)}

                            {driver.uid.length > 12
                              ? "..."
                              : ""}

                          </span>

                        </div>

                      </div>

                    </td>


                    {/* LATEST INCIDENT */}

                    <td>

                      <span
                        className={`ad-event-badge ${
                          driver.lastEvent?.type
                            ? "recorded"
                            : "none"
                        }`}
                      >

                        {driver.lastEvent?.type ? (

                          <AlertTriangle size={14} />

                        ) : (

                          <ShieldCheck size={14} />

                        )}

                        {formatEventType(
                          driver.lastEvent?.type
                        )}

                      </span>

                    </td>


                    {/* RECORDED SPEED */}

                    <td>

                      <div className="ad-speed-cell">

                        <Gauge size={17} />

                        <strong>

                          {formatNumber(
                            driver.lastEvent?.ownSpeedKmh
                          )}

                        </strong>

                        {typeof driver.lastEvent?.ownSpeedKmh
                          === "number" && (

                          <span>km/h</span>

                        )}

                      </div>

                    </td>


                    {/* DISTANCE */}

                    <td>

                      <div className="ad-distance-cell">

                        <Car size={16} />

                        <span>

                          {formatNumber(
                            driver.lastEvent?.distanceMeters
                          )}

                          {typeof driver.lastEvent?.distanceMeters
                            === "number"
                            ? " m"
                            : ""}

                        </span>

                      </div>

                    </td>


                    {/* PLATFORM */}

                    <td>

                      <div className="ad-platform-cell">

                        <Smartphone size={16} />

                        <span>

                          {driver.lastEvent?.platform
                            ? driver.lastEvent.platform
                                .charAt(0)
                                .toUpperCase() +
                              driver.lastEvent.platform.slice(1)
                            : "Unknown"}

                        </span>

                      </div>

                    </td>


                    {/* LAST EVENT TIME */}

                    <td>

                      <div className="ad-date-cell">

                        <CalendarDays size={15} />

                        <span>

                          {formatDate(
                            driver.lastEvent?.occurredAtIso
                          )}

                        </span>

                      </div>

                    </td>


                    {/* VIEW DETAILS BUTTON */}

                    <td>

                      <div className="ad-row-actions">

                        <button
                          type="button"
                          className="ad-action-btn"
                          title="View Driver Details"
                          aria-label="View Driver Details"
                          onClick={() =>
                            setSelectedDriver(driver)
                          }
                        >

                          <Eye size={17} />

                        </button>

                      </div>

                    </td>

                  </tr>

                ))

              )}

            </tbody>

          </table>

        </div>


        {/* ===========================================
            TABLE FOOTER
        =========================================== */}

        <div className="ad-table-footer">

          <span>

            {loading || error

              ? "Driver records unavailable"

              : `Showing ${filteredDrivers.length} of ${totalDrivers} drivers`}

          </span>


          {lastRefresh && (

            <div className="ad-last-refresh">

              <Clock size={14} />

              Last refreshed:{" "}

              {lastRefresh.toLocaleTimeString()}

            </div>

          )}

        </div>

      </div>


      {/* =============================================
          DRIVER DETAILS MODAL
      ============================================= */}

      {selectedDriver && (

        <div
          className="ad-modal-backdrop"
          onClick={() => setSelectedDriver(null)}
        >

          <div
            className="ad-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="ad-modal-title"
            onClick={(event) =>
              event.stopPropagation()
            }
          >


            {/* MODAL HEADER */}

            <div className="ad-modal-header">

              <h2 id="ad-modal-title">

                Driver Details

              </h2>

              <button
                type="button"
                className="ad-close-btn"
                onClick={() =>
                  setSelectedDriver(null)
                }
                aria-label="Close driver details"
              >

                <X size={22} />

              </button>

            </div>


            {/* MODAL CONTENT */}

            <div className="ad-modal-body">


              {/* DRIVER PROFILE */}

              <div className="ad-detail-profile">

                <div className="ad-detail-avatar">

                  <UserRound size={38} />

                </div>

                <h3>Fleet Driver</h3>

                <p>

                  {selectedDriver.uid}

                </p>

                <span className="ad-profile-badge">

                  <ShieldCheck size={15} />

                  Fleet Driver Record

                </span>

              </div>


              {/* DRIVER INFORMATION SECTION */}

              <div className="ad-detail-section">

                <div className="ad-section-heading">

                  <UserRound size={19} />

                  <h3>Driver Information</h3>

                </div>

                <div className="ad-detail-grid">

                  <div className="ad-detail-item">

                    <label>Driver UID</label>

                    <strong className="ad-uid-text">

                      {selectedDriver.uid}

                    </strong>

                  </div>


                  <div className="ad-detail-item">

                    <label>Document ID</label>

                    <strong className="ad-uid-text">

                      {selectedDriver.documentId}

                    </strong>

                  </div>


                  <div className="ad-detail-item">

                    <label>Platform</label>

                    <strong>

                      {selectedDriver.lastEvent?.platform
                        || "Not available"}

                    </strong>

                  </div>


                  <div className="ad-detail-item">

                    <label>Latest Event Time</label>

                    <strong>

                      {formatDate(
                        selectedDriver.lastEvent?.occurredAtIso
                      )}

                    </strong>

                  </div>

                </div>

              </div>


              {/* =====================================
                  LATEST SAFETY EVENT
              ===================================== */}

              <div className="ad-detail-section">

                <div className="ad-section-heading">

                  <AlertTriangle size={19} />

                  <h3>Latest Safety Event</h3>

                </div>


                {selectedDriver.lastEvent ? (

                  <>

                    <div className="ad-incident-banner">

                      <AlertTriangle size={25} />

                      <div>

                        <span>Latest Incident Type</span>

                        <h4>

                          {formatEventType(
                            selectedDriver.lastEvent.type
                          )}

                        </h4>

                      </div>

                    </div>


                    <div className="ad-detail-grid">


                      {/* OWN VEHICLE SPEED */}

                      <div className="ad-detail-item">

                        <label>

                          <Gauge size={15} />

                          Own Vehicle Speed

                        </label>

                        <strong>

                          {formatNumber(
                            selectedDriver.lastEvent.ownSpeedKmh
                          )}

                          {typeof selectedDriver.lastEvent
                            .ownSpeedKmh === "number"
                            ? " km/h"
                            : ""}

                        </strong>

                      </div>


                      {/* LEAD VEHICLE SPEED */}

                      <div className="ad-detail-item">

                        <label>

                          <Car size={15} />

                          Lead Vehicle Speed

                        </label>

                        <strong>

                          {formatNumber(
                            selectedDriver.lastEvent.leadSpeedKmh
                          )}

                          {typeof selectedDriver.lastEvent
                            .leadSpeedKmh === "number"
                            ? " km/h"
                            : ""}

                        </strong>

                      </div>


                      {/* DISTANCE */}

                      <div className="ad-detail-item">

                        <label>

                          <Navigation size={15} />

                          Vehicle Distance

                        </label>

                        <strong>

                          {formatNumber(
                            selectedDriver.lastEvent.distanceMeters,
                            2
                          )}

                          {typeof selectedDriver.lastEvent
                            .distanceMeters === "number"
                            ? " meters"
                            : ""}

                        </strong>

                      </div>


                      {/* TIME TO COLLISION */}

                      <div className="ad-detail-item">

                        <label>

                          <Clock size={15} />

                          Time to Collision

                        </label>

                        <strong>

                          {formatNumber(
                            selectedDriver.lastEvent.ttcSeconds,
                            2
                          )}

                          {typeof selectedDriver.lastEvent
                            .ttcSeconds === "number"
                            ? " seconds"
                            : ""}

                        </strong>

                      </div>


                      {/* LATITUDE */}

                      <div className="ad-detail-item">

                        <label>

                          <MapPin size={15} />

                          Latitude

                        </label>

                        <strong>

                          {formatNumber(
                            selectedDriver.lastEvent.latitude,
                            6
                          )}

                        </strong>

                      </div>


                      {/* LONGITUDE */}

                      <div className="ad-detail-item">

                        <label>

                          <MapPin size={15} />

                          Longitude

                        </label>

                        <strong>

                          {formatNumber(
                            selectedDriver.lastEvent.longitude,
                            6
                          )}

                        </strong>

                      </div>

                    </div>


                    {/* ADDITIONAL EVENT DETAILS */}

                    <div className="ad-event-detail">

                      <label>Additional Event Details</label>

                      <p>

                        {selectedDriver.lastEvent.detail == null

                          ? "No additional details recorded."

                          : typeof selectedDriver.lastEvent.detail
                            === "object"

                          ? JSON.stringify(
                              selectedDriver.lastEvent.detail,
                              null,
                              2
                            )

                          : String(
                              selectedDriver.lastEvent.detail
                            )}

                      </p>

                    </div>

                  </>

                ) : (

                  <div className="ad-no-event">

                    <Activity size={32} />

                    <h4>No recorded safety event</h4>

                    <p>

                      This driver record does not contain
                      a latest safety event.

                    </p>

                  </div>

                )}

              </div>


              {/* INFORMATION NOTICE */}

              <div className="ad-information-box">

                <AlertCircle size={19} />

                <span>

                  The displayed telemetry belongs to the
                  latest recorded safety event and does not
                  represent the driver's current live speed
                  or location.

                </span>

              </div>

            </div>


            {/* MODAL FOOTER */}

            <div className="ad-modal-footer">

              <button
                type="button"
                className="ad-secondary-btn"
                onClick={() =>
                  setSelectedDriver(null)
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
