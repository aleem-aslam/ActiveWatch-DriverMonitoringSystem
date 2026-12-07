import React, {
  useEffect,
  useMemo,
  useState
} from "react";

import {
  MapPin,
  MapPinOff,
  Users,
  Search,
  RefreshCw,
  Building2,
  ShieldCheck,
  UserRound,
  Car,
  Navigation,
  Gauge,
  Clock,
  AlertTriangle,
  AlertCircle,
  LocateFixed,
  ExternalLink,
  X
} from "lucide-react";

import {
  MapContainer,
  TileLayer,
  Marker,
  Popup,
  useMap
} from "react-leaflet";

import L from "leaflet";
import "leaflet/dist/leaflet.css";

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

import "./LiveMap.css";

// =====================================================
// MAP CONFIGURATION
// =====================================================

const DEFAULT_CENTER = [30.3753, 69.3451];
const DEFAULT_ZOOM = 5;

const driverMarker = L.divIcon({
  className: "lm-custom-marker",
  html: `
    <div class="lm-marker-pin">
      <svg
        xmlns="http://www.w3.org/2000/svg"
        width="20"
        height="20"
        viewBox="0 0 24 24"
        fill="none"
        stroke="white"
        stroke-width="2"
        stroke-linecap="round"
        stroke-linejoin="round"
      >
        <path d="M5 17H3v-5l2-5h14l2 5v5h-2"/>
        <path d="M5 17v2h2v-2"/>
        <path d="M17 17v2h2v-2"/>
        <path d="M5 17h14"/>
        <path d="M3 12h18"/>
        <path d="M7 14h.01"/>
        <path d="M17 14h.01"/>
      </svg>
    </div>
  `,
  iconSize: [40, 46],
  iconAnchor: [20, 46],
  popupAnchor: [0, -44]
});

const selectedMarker = L.divIcon({
  className: "lm-custom-marker",
  html: `
    <div class="lm-marker-pin lm-marker-selected">
      <svg
        xmlns="http://www.w3.org/2000/svg"
        width="20"
        height="20"
        viewBox="0 0 24 24"
        fill="none"
        stroke="white"
        stroke-width="2"
        stroke-linecap="round"
        stroke-linejoin="round"
      >
        <path d="M5 17H3v-5l2-5h14l2 5v5h-2"/>
        <path d="M5 17v2h2v-2"/>
        <path d="M17 17v2h2v-2"/>
        <path d="M5 17h14"/>
        <path d="M3 12h18"/>
      </svg>
    </div>
  `,
  iconSize: [44, 50],
  iconAnchor: [22, 50],
  popupAnchor: [0, -48]
});

// =====================================================
// HELPER FUNCTIONS
// =====================================================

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

function getDriverLocation(fleetRecord) {
  if (!fleetRecord) return null;

  // Confirmed GPS fields inside fleetDrivers.lastEvent.
  const event = fleetRecord.lastEvent;

  if (
    event &&
    validCoordinates(event.latitude, event.longitude)
  ) {
    return {
      latitude: event.latitude,
      longitude: event.longitude,
      speed: event.ownSpeedKmh,
      recordedAt: event.occurredAtIso,
      source: "Latest safety event"
    };
  }

  return null;
}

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

function formatSpeed(speed) {
  if (
    typeof speed !== "number" ||
    !Number.isFinite(speed) ||
    speed < 0
  ) {
    return "Not available";
  }

  return `${speed.toFixed(1)} km/h`;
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
    "Vehicle not assigned"
  );
}

function getEventName(type) {
  if (!type) return "No recorded event";

  const value = String(type).toUpperCase();

  if (value.includes("DROWS")) {
    return "Drowsiness Detected";
  }

  if (value === "FCW") {
    return "Forward Collision Warning";
  }

  return value
    .replace(/_/g, " ")
    .toLowerCase()
    .replace(/\b\w/g, (letter) =>
      letter.toUpperCase()
    );
}

// =====================================================
// MAP CONTROLLER
// =====================================================

function MapController({ focusRequest }) {
  const map = useMap();

  useEffect(() => {
    if (!focusRequest) return;

    const positions = focusRequest.positions;

    if (positions.length === 0) {
      map.setView(DEFAULT_CENTER, DEFAULT_ZOOM);
    } else if (positions.length === 1) {
      map.flyTo(positions[0], 15, {
        duration: 0.8
      });
    } else {
      map.fitBounds(L.latLngBounds(positions), {
        padding: [45, 45],
        maxZoom: 15
      });
    }
  }, [map, focusRequest]);

  useEffect(() => {
    const observer = new ResizeObserver(() => {
      map.invalidateSize();
    });

    observer.observe(map.getContainer());

    return () => observer.disconnect();
  }, [map]);

  return null;
}

// =====================================================
// LIVE MAP COMPONENT
// =====================================================

function LiveMap() {
  const [companyId, setCompanyId] = useState("");
  const [companyName, setCompanyName] = useState("");

  const [assignments, setAssignments] = useState([]);
  const [profiles, setProfiles] = useState({});
  const [fleetRecords, setFleetRecords] = useState({});

  const [search, setSearch] = useState("");
  const [locationFilter, setLocationFilter] =
    useState("all");

  const [selectedUid, setSelectedUid] = useState(null);
  const [focusRequest, setFocusRequest] = useState(null);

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
      setFocusRequest(null);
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
          !disposed &&
          generation === authGeneration;

        if (!currentUser) {
          setError("Please sign in to access the fleet map.");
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

          // Only retrieve drivers assigned to this company.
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

              const handleError = (key, err) => {
                if (!isAssignmentCurrent()) return;

                console.error("Fleet map listener:", err);

                setError(
                  "Some fleet information could not be loaded. Check Firebase permissions."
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
                        updated[uid] = profileSnapshot.data();
                      } else {
                        delete updated[uid];
                      }

                      return updated;
                    });

                    markReady(`${uid}:profile`);
                  },

                  (err) =>
                    handleError(`${uid}:profile`, err)
                );

                driverUnsubscribers.push(
                  unsubscribeProfile
                );

                // Fleet GPS and event listener.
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
                    handleError(`${uid}:fleet`, err)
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

              console.error("Assignments error:", err);

              setError(
                "Unable to retrieve company driver assignments."
              );

              setLoading(false);
            }
          );
        } catch (err) {
          if (!isCurrent()) return;

          console.error("Live map error:", err);

          setError(
            err.message || "Unable to load fleet locations."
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
  // COMBINE DRIVER AND GPS INFORMATION
  // ===================================================

  const drivers = useMemo(() => {
    return assignments
      .map((assignment) => {
        const uid = assignment.uid;

        const profile = profiles[uid] || {};
        const fleet = fleetRecords[uid] || null;

        return {
          uid,

          name:
            profile.fullName ||
            profile.name ||
            profile.email ||
            "Unknown Driver",

          email: profile.email || "Not available",

          vehicle: getVehicleName(profile),

          registration:
            profile.vehicle?.registrationNumber ||
            "Not available",

          location: getDriverLocation(fleet),

          lastEvent: fleet?.lastEvent || null,

          fleetExists: Boolean(fleet)
        };
      })
      .sort((a, b) => {
        if (Boolean(a.location) !== Boolean(b.location)) {
          return a.location ? -1 : 1;
        }

        return a.name.localeCompare(b.name);
      });
  }, [assignments, profiles, fleetRecords]);

  const locatedDrivers = useMemo(
    () => drivers.filter((driver) => driver.location),
    [drivers]
  );

  const totalDrivers = drivers.length;
  const availableLocations = locatedDrivers.length;

  const unavailableLocations =
    totalDrivers - availableLocations;

  const filteredDrivers = useMemo(() => {
    const keyword = search.trim().toLowerCase();

    return drivers.filter((driver) => {
      const matchesSearch = [
        driver.name,
        driver.email,
        driver.vehicle,
        driver.registration,
        driver.uid
      ].some((value) =>
        String(value).toLowerCase().includes(keyword)
      );

      const matchesLocation =
        locationFilter === "all" ||
        (
          locationFilter === "available" &&
          driver.location
        ) ||
        (
          locationFilter === "unavailable" &&
          !driver.location
        );

      return matchesSearch && matchesLocation;
    });
  }, [drivers, search, locationFilter]);

  const visibleMarkers = filteredDrivers.filter(
    (driver) => driver.location
  );

  const selectedDriver = drivers.find(
    (driver) => driver.uid === selectedUid
  );

  // ===================================================
  // MAP ACTIONS
  // ===================================================

  const selectDriver = (driver) => {
    setSelectedUid(driver.uid);

    if (driver.location) {
      setFocusRequest({
        positions: [
          [
            driver.location.latitude,
            driver.location.longitude
          ]
        ]
      });
    }
  };

  const fitAllDrivers = () => {
    setFocusRequest({
      positions: visibleMarkers.map((driver) => [
        driver.location.latitude,
        driver.location.longitude
      ])
    });
  };

  const refreshMap = () => {
    setRefreshKey((previous) => previous + 1);
  };

  const displayValue = (value) =>
    loading ? "..." : error ? "—" : value;

  // ===================================================
  // STATISTICS
  // ===================================================

  const stats = [
    {
      label: "Assigned Drivers",
      value: totalDrivers,
      icon: Users,
      color: "blue",
      description: "Active company driver assignments"
    },
    {
      label: "GPS Available",
      value: availableLocations,
      icon: MapPin,
      color: "teal",
      description: "Drivers with valid recorded coordinates"
    },
    {
      label: "Location Unavailable",
      value: unavailableLocations,
      icon: MapPinOff,
      color: "orange",
      description: "Drivers without recorded coordinates"
    }
  ];

  // ===================================================
  // RENDER
  // ===================================================

  return (
    <div className="lm-page">

      {/* PAGE HEADER */}
      <div className="lm-page-header">
        <div className="lm-heading">
          <span className="lm-eyebrow">
            FLEET MANAGEMENT
          </span>

          <h1>Live Fleet Map</h1>

          <p>
            Monitor your company drivers and their
            latest recorded GPS locations.
          </p>
        </div>

        <div className="lm-header-actions">
          <button
            type="button"
            className="lm-secondary-button"
            onClick={fitAllDrivers}
            disabled={loading || Boolean(error)}
          >
            <LocateFixed size={18} />
            Fit Map
          </button>

          <button
            type="button"
            className="lm-primary-button"
            onClick={refreshMap}
            disabled={loading}
          >
            <RefreshCw
              size={17}
              className={loading ? "lm-spinning" : ""}
            />

            {loading ? "Loading..." : "Refresh"}
          </button>
        </div>
      </div>

      {/* COMPANY BANNER */}
      <div className="lm-company-banner">
        <div className="lm-company-info">
          <div className="lm-company-icon">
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

        <div className="lm-company-label">
          <ShieldCheck size={18} />
          Company Fleet Tracking
        </div>
      </div>

      {/* ERROR MESSAGE */}
      {error && (
        <div className="lm-error" role="alert">
          <AlertCircle size={21} />

          <div>
            <strong>Fleet data unavailable</strong>
            <p>{error}</p>
          </div>
        </div>
      )}

      {/* STATISTICS */}
      <div className="lm-stats-grid">
        {stats.map((stat) => {
          const Icon = stat.icon;

          return (
            <div className="lm-stat-card" key={stat.label}>
              <div className={`lm-stat-icon ${stat.color}`}>
                <Icon size={23} strokeWidth={1.9} />
              </div>

              <div className="lm-stat-value">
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

      {/* LOCATION NOTICE */}
      {!loading && !error && availableLocations === 0 && (
        <div className="lm-notice">
          <MapPinOff size={21} />

          <div>
            <strong>No GPS coordinates available</strong>

            <p>
              No valid latitude and longitude values
              were found in the latest safety events
              of your assigned drivers. Map markers
              will appear when valid coordinates are
              received from Firebase.
            </p>
          </div>
        </div>
      )}

      {/* MAIN MAP WORKSPACE */}
      <div className="lm-workspace">

        {/* DRIVER PANEL */}
        <section className="lm-driver-panel">
          <div className="lm-panel-header">
            <div>
              <h2>Fleet Drivers</h2>
              <p>Company driver locations</p>
            </div>

            <span className="lm-count">
              {displayValue(totalDrivers)}
            </span>
          </div>

          <div className="lm-panel-filters">
            <div className="lm-search">
              <Search size={17} />

              <input
                type="search"
                placeholder="Search drivers..."
                value={search}
                onChange={(event) =>
                  setSearch(event.target.value)
                }
                aria-label="Search fleet drivers"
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
              className="lm-filter"
              value={locationFilter}
              onChange={(event) =>
                setLocationFilter(event.target.value)
              }
              aria-label="Filter GPS availability"
            >
              <option value="all">All Drivers</option>

              <option value="available">
                GPS Available
              </option>

              <option value="unavailable">
                Location Unavailable
              </option>
            </select>
          </div>

          {/* DRIVER LIST */}
          <div className="lm-driver-list">
            {!loading &&
              !error &&
              filteredDrivers.map((driver) => (
                <button
                  type="button"
                  key={driver.uid}
                  className={`lm-driver-card ${
                    selectedUid === driver.uid
                      ? "selected"
                      : ""
                  }`}
                  onClick={() => selectDriver(driver)}
                >
                  <div className="lm-driver-top">
                    <div className="lm-driver-avatar">
                      <UserRound size={20} />
                    </div>

                    <div className="lm-driver-info">
                      <strong>{driver.name}</strong>
                      <span>{driver.vehicle}</span>
                    </div>

                    {driver.location ? (
                      <MapPin
                        size={17}
                        className="lm-location-icon"
                      />
                    ) : (
                      <MapPinOff
                        size={17}
                        className="lm-no-location-icon"
                      />
                    )}
                  </div>

                  <div className="lm-driver-bottom">
                    <span
                      className={`lm-location-status ${
                        driver.location
                          ? "available"
                          : "unavailable"
                      }`}
                    >
                      <i />

                      {driver.location
                        ? "GPS Available"
                        : "No Location"}
                    </span>

                    {driver.location && (
                      <span className="lm-driver-speed">
                        {formatSpeed(driver.location.speed)}
                      </span>
                    )}
                  </div>
                </button>
              ))}

            {(loading ||
              error ||
              filteredDrivers.length === 0) && (
              <div className="lm-empty-state">
                {loading ? (
                  <RefreshCw
                    size={32}
                    className="lm-spinning"
                  />
                ) : (
                  <Users size={34} />
                )}

                <h3>
                  {loading
                    ? "Loading drivers..."
                    : error
                      ? "Data unavailable"
                      : "No drivers found"}
                </h3>

                <p>
                  {loading
                    ? "Retrieving Firebase records."
                    : error
                      ? "Check Firebase permissions."
                      : "No matching assigned drivers."}
                </p>
              </div>
            )}
          </div>

          <div className="lm-panel-footer">
            <span>
              {!loading && !error
                ? `${filteredDrivers.length} drivers shown`
                : "Records unavailable"}
            </span>
          </div>
        </section>

        {/* MAP PANEL */}
        <section className="lm-map-panel">
          <div className="lm-map-header">
            <div>
              <h2>Fleet Location Map</h2>

              <p>
                Last recorded driver GPS positions
              </p>
            </div>

            <button
              type="button"
              className="lm-map-action"
              onClick={fitAllDrivers}
              disabled={loading || Boolean(error)}
              title="Fit all visible locations"
              aria-label="Fit all visible locations"
            >
              <LocateFixed size={19} />
            </button>
          </div>

          <div className="lm-map-wrapper">
            <MapContainer
              center={DEFAULT_CENTER}
              zoom={DEFAULT_ZOOM}
              minZoom={3}
              maxZoom={19}
              scrollWheelZoom={true}
              className="lm-leaflet-map"
            >
              <TileLayer
                attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
                url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
                maxZoom={19}
              />

              <MapController
                focusRequest={focusRequest}
              />

              {!loading &&
                !error &&
                visibleMarkers.map((driver) => (
                  <Marker
                    key={driver.uid}
                    position={[
                      driver.location.latitude,
                      driver.location.longitude
                    ]}
                    icon={
                      selectedUid === driver.uid
                        ? selectedMarker
                        : driverMarker
                    }
                    eventHandlers={{
                      click: () =>
                        setSelectedUid(driver.uid)
                    }}
                  >
                    <Popup>
                      <div className="lm-popup">
                        <div className="lm-popup-title">
                          {driver.name}
                        </div>

                        <p>{driver.vehicle}</p>

                        <div className="lm-popup-row">
                          <span>Recorded speed</span>

                          <strong>
                            {formatSpeed(
                              driver.location.speed
                            )}
                          </strong>
                        </div>

                        <div className="lm-popup-row">
                          <span>Recorded at</span>

                          <strong>
                            {formatDate(
                              driver.location.recordedAt
                            )}
                          </strong>
                        </div>

                        <div className="lm-popup-source">
                          Latest safety event location
                        </div>

                        <a
                          href={`https://www.google.com/maps?q=${driver.location.latitude},${driver.location.longitude}`}
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          Open in Google Maps
                          <ExternalLink size={12} />
                        </a>
                      </div>
                    </Popup>
                  </Marker>
                ))}
            </MapContainer>

            {/* MAP STATUS */}
            <div className="lm-map-overlay">
              <span className="lm-map-status-dot" />

              {loading
                ? "Loading locations"
                : error
                  ? "Data unavailable"
                  : `${visibleMarkers.length} GPS locations`}
            </div>
          </div>

          {/* MAP LEGEND */}
          <div className="lm-map-legend">
            <div>
              <span className="lm-legend-dot teal" />
              Recorded GPS location
            </div>

            <div>
              <span className="lm-legend-dot blue" />
              Selected driver
            </div>

            <span className="lm-map-source">
              OpenStreetMap
            </span>
          </div>
        </section>
      </div>

      {/* SELECTED DRIVER DETAILS */}
      {selectedDriver && !loading && !error && (
        <section className="lm-details-card">
          <div className="lm-details-header">
            <div className="lm-selected-profile">
              <div className="lm-selected-avatar">
                <UserRound size={26} />
              </div>

              <div>
                <h2>{selectedDriver.name}</h2>
                <p>{selectedDriver.email}</p>
              </div>
            </div>

            <button
              type="button"
              className="lm-close-button"
              onClick={() => setSelectedUid(null)}
              aria-label="Close driver details"
            >
              <X size={20} />
            </button>
          </div>

          <div className="lm-details-grid">
            <div className="lm-detail-item">
              <Car size={19} />

              <div>
                <span>Assigned Vehicle</span>
                <strong>{selectedDriver.vehicle}</strong>
              </div>
            </div>

            <div className="lm-detail-item">
              <Gauge size={19} />

              <div>
                <span>Recorded Speed</span>

                <strong>
                  {formatSpeed(
                    selectedDriver.location?.speed
                  )}
                </strong>
              </div>
            </div>

            <div className="lm-detail-item">
              <Navigation size={19} />

              <div>
                <span>Latitude</span>

                <strong>
                  {selectedDriver.location
                    ? selectedDriver.location.latitude.toFixed(6)
                    : "Not available"}
                </strong>
              </div>
            </div>

            <div className="lm-detail-item">
              <MapPin size={19} />

              <div>
                <span>Longitude</span>

                <strong>
                  {selectedDriver.location
                    ? selectedDriver.location.longitude.toFixed(6)
                    : "Not available"}
                </strong>
              </div>
            </div>

            <div className="lm-detail-item">
              <Clock size={19} />

              <div>
                <span>Location Recorded At</span>

                <strong>
                  {formatDate(
                    selectedDriver.location?.recordedAt
                  )}
                </strong>
              </div>
            </div>

            <div className="lm-detail-item">
              <AlertTriangle size={19} />

              <div>
                <span>Latest Safety Event</span>

                <strong>
                  {getEventName(
                    selectedDriver.lastEvent?.type
                  )}
                </strong>
              </div>
            </div>
          </div>

          {selectedDriver.location && (
            <div className="lm-details-actions">
              <button
                type="button"
                className="lm-primary-button"
                onClick={() => selectDriver(selectedDriver)}
              >
                <LocateFixed size={17} />
                Locate Driver
              </button>

              <a
                className="lm-secondary-button"
                href={`https://www.google.com/maps?q=${selectedDriver.location.latitude},${selectedDriver.location.longitude}`}
                target="_blank"
                rel="noopener noreferrer"
              >
                <ExternalLink size={16} />
                Open in Google Maps
              </a>
            </div>
          )}
        </section>
      )}

      {/* INFORMATION NOTICE */}
      <div className="lm-information">
        <AlertCircle size={19} />

        <p>
          The map displays recorded GPS coordinates
          from driver safety events. A visible marker
          does not necessarily mean that the driver
          is currently online, moving or located at
          that position.
        </p>
      </div>

      {/* FOOTER */}
      <div className="lm-footer">
        <span className="lm-sync-status">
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
    </div>
  );
}

export default LiveMap;