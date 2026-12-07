import React, { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";

import {
  LayoutDashboard,
  Truck,
  Users,
  Activity,
  AlertTriangle,
  RefreshCw,
  ArrowUpRight,
  ShieldCheck,
  Building2,
  Clock,
  UserRound,
  Eye,
  Car,
  AlertCircle,
  BarChart3,
  ChevronRight,
  MapPin,
  Globe,
  FileText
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

import "./Dashboard.css";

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

function getVehicleName(driver) {
  const vehicle = driver?.vehicle || {};

  return (
    [vehicle.brand, vehicle.model]
      .filter(Boolean)
      .join(" ") ||
    vehicle.registrationNumber ||
    (typeof driver?.profile?.vehicle === "string"
      ? driver.profile.vehicle
      : "") ||
    "Not assigned"
  );
}

function formatDateTime(date) {
  if (!date) return "Unavailable";

  return date.toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit"
  });
}

// =====================================================
// COMPANY ADMIN DASHBOARD
// =====================================================

function Dashboard() {
  const navigate = useNavigate();

  const [companyName, setCompanyName] = useState("");
  const [companyId, setCompanyId] = useState("");

  const [drivers, setDrivers] = useState({});
  const [fleetRecords, setFleetRecords] = useState({});
  const [roadIncidents, setRoadIncidents] = useState({});
  const [drowsyEvents, setDrowsyEvents] = useState({});

  const [assignedDriverIds, setAssignedDriverIds] = useState([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [lastUpdated, setLastUpdated] = useState(null);
  const [refreshKey, setRefreshKey] = useState(0);

  // ===================================================
  // COMPANY-SPECIFIC FIREBASE LISTENERS
  // ===================================================

  useEffect(() => {
    let disposed = false;
    let generation = 0;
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
      setDrivers({});
      setFleetRecords({});
      setRoadIncidents({});
      setDrowsyEvents({});
      setAssignedDriverIds([]);
      setLastUpdated(null);
    };

    const unsubscribeAuth = onAuthStateChanged(
      auth,
      async (currentUser) => {
        const currentGeneration = ++generation;

        clearListeners();
        resetData();

        setCompanyName("");
        setCompanyId("");
        setError("");
        setLoading(true);

        const isCurrent = () =>
          !disposed && generation === currentGeneration;

        if (!currentUser) {
          setError("Please sign in to access your dashboard.");
          setLoading(false);
          return;
        }

        try {
          // Verify authenticated administrator.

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
            typeof adminData.companyId !== "string" ||
            !adminData.companyId.trim() ||
            adminData.companyId.includes("/")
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
            throw new Error(
              "Assigned company record not found."
            );
          }

          const companyData = companySnapshot.data();

          if (companyData.active !== true) {
            throw new Error(
              "Your company account is inactive."
            );
          }

          setCompanyId(currentCompanyId);
          setCompanyName(companyData.name || "Company");

          // Retrieve only this company's driver assignments.

          const assignmentsQuery = query(
            collection(db, "driverAssignments"),
            where("companyId", "==", currentCompanyId)
          );

          unsubscribeAssignments = onSnapshot(
            assignmentsQuery,

            (snapshot) => {
              if (!isCurrent()) return;

              const currentAssignment =
                ++assignmentGeneration;

              clearDriverListeners();
              resetData();

              setLoading(true);
              setError("");

              const activeAssignments = snapshot.docs
                .map((assignment) => assignment.data())
                .filter(
                  (assignment) => assignment.active === true
                );

              const ids = [
                ...new Set(
                  activeAssignments
                    .map((assignment) => assignment.uid)
                    .filter(
                      (uid) =>
                        typeof uid === "string" &&
                        uid.trim() !== "" &&
                        !uid.includes("/")
                    )
                )
              ];

              setAssignedDriverIds(ids);

              const invalidAssignment =
                activeAssignments.some(
                  (assignment) =>
                    typeof assignment.uid !== "string" ||
                    !assignment.uid.trim() ||
                    assignment.uid.includes("/")
                );

              if (invalidAssignment) {
                setError(
                  "An active driver assignment contains an invalid UID."
                );

                setLoading(false);
                return;
              }

              if (ids.length === 0) {
                setLoading(false);
                setLastUpdated(new Date());
                return;
              }

              const isAssignmentCurrent = () =>
                isCurrent() &&
                currentAssignment === assignmentGeneration;

              const pending = new Set();

              ids.forEach((uid) => {
                pending.add(`${uid}:profile`);
                pending.add(`${uid}:fleet`);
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
                  "Dashboard listener error:",
                  err
                );

                setError(
                  "Some company data could not be loaded. Check Firebase permissions."
                );

                markReady(key);
              };

              ids.forEach((uid) => {
                // Driver profile listener.

                const unsubscribeProfile = onSnapshot(
                  doc(db, "users", uid),

                  (profileSnapshot) => {
                    if (!isAssignmentCurrent()) return;

                    setDrivers((previous) => {
                      const updated = { ...previous };

                      if (profileSnapshot.exists()) {
                        updated[uid] = {
                          ...profileSnapshot.data(),
                          uid
                        };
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

                // Fleet record listener.

                const unsubscribeFleet = onSnapshot(
                  doc(db, "fleetDrivers", uid),

                  (fleetSnapshot) => {
                    if (!isAssignmentCurrent()) return;

                    setFleetRecords((previous) => {
                      const updated = { ...previous };

                      if (fleetSnapshot.exists()) {
                        updated[uid] = {
                          ...fleetSnapshot.data(),
                          id: uid
                        };
                      } else {
                        delete updated[uid];
                      }

                      return updated;
                    });

                    markReady(`${uid}:fleet`);
                  },

                  (err) =>
                    handleListenerError(`${uid}:fleet`, err)
                );

                driverUnsubscribers.push(
                  unsubscribeFleet
                );

                // Road incidents listener.

                const unsubscribeRoad = onSnapshot(
                  collection(
                    db,
                    "users",
                    uid,
                    "roadIncidents"
                  ),

                  (roadSnapshot) => {
                    if (!isAssignmentCurrent()) return;

                    const events = roadSnapshot.docs.map(
                      (eventDocument) => ({
                        ...eventDocument.data(),
                        id: eventDocument.id,
                        driverUid: uid,
                        eventCategory: "road"
                      })
                    );

                    setRoadIncidents((previous) => ({
                      ...previous,
                      [uid]: events
                    }));

                    markReady(`${uid}:road`);
                  },

                  (err) =>
                    handleListenerError(`${uid}:road`, err)
                );

                driverUnsubscribers.push(
                  unsubscribeRoad
                );

                // Drowsiness events listener.

                const unsubscribeDrowsy = onSnapshot(
                  collection(
                    db,
                    "users",
                    uid,
                    "drowsyEvents"
                  ),

                  (drowsySnapshot) => {
                    if (!isAssignmentCurrent()) return;

                    const events =
                      drowsySnapshot.docs.map(
                        (eventDocument) => ({
                          ...eventDocument.data(),
                          id: eventDocument.id,
                          driverUid: uid,
                          eventCategory: "drowsy"
                        })
                      );

                    setDrowsyEvents((previous) => ({
                      ...previous,
                      [uid]: events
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
                "Unable to load company driver assignments."
              );

              setLoading(false);
            }
          );
        } catch (err) {
          if (!isCurrent()) return;

          console.error(
            "Dashboard initialization error:",
            err
          );

          setError(
            err.message || "Unable to load dashboard."
          );

          setLoading(false);
        }
      }
    );

    return () => {
      disposed = true;
      generation += 1;

      unsubscribeAuth();
      clearListeners();
    };
  }, [refreshKey]);

  // ===================================================
  // COMBINE SAFETY INCIDENTS
  // ===================================================

  const incidents = useMemo(() => {
    const allEvents = [
      ...Object.values(roadIncidents).flat(),
      ...Object.values(drowsyEvents).flat()
    ];

    return allEvents
      .map((event) => {
        const driver = drivers[event.driverUid] || {};

        const date =
          parseDate(event.createdAt) ||
          parseDate(event.occurredAtIso) ||
          parseDate(event.occurredAtLocal);

        const rawType = String(
          event.type ||
            (event.eventCategory === "drowsy"
              ? "DROWSY"
              : "ROAD_INCIDENT")
        ).toUpperCase();

        const isDrowsy =
          event.eventCategory === "drowsy" ||
          rawType.includes("DROWS");

        let type = rawType
          .replace(/_/g, " ")
          .toLowerCase()
          .replace(/\b\w/g, (letter) =>
            letter.toUpperCase()
          );

        if (isDrowsy) {
          type = "Drowsiness Detected";
        } else if (rawType.includes("CROSSING")) {
          type = "Road Incident";
        } else if (rawType === "FCW") {
          type = "Forward Collision Warning";
        }

        // Preserve existing dashboard severity convention.

        const severity = isDrowsy
          ? "Critical"
          : rawType.includes("CROSSING")
            ? "High"
            : "Medium";

        return {
          id: event.id,

          uniqueId: `${event.driverUid}-${event.eventCategory}-${event.id}`,

          driverUid: event.driverUid,

          category: isDrowsy ? "drowsy" : "road",

          driver:
            driver.fullName ||
            driver.name ||
            driver.email ||
            "Unknown Driver",

          vehicle: getVehicleName(driver),

          type,
          severity,
          date
        };
      })
      .sort(
        (a, b) =>
          (b.date?.getTime() || 0) -
          (a.date?.getTime() || 0)
      );
  }, [drivers, roadIncidents, drowsyEvents]);

  // ===================================================
  // DASHBOARD STATISTICS
  // ===================================================

  const totalDrivers = assignedDriverIds.length;

  const assignedVehicles = Object.values(drivers).filter(
    (driver) => getVehicleName(driver) !== "Not assigned"
  ).length;

  const liveRecords = Object.keys(fleetRecords).length;

  const totalIncidents = incidents.length;

  const criticalIncidents = incidents.filter(
    (incident) => incident.severity === "Critical"
  ).length;

  const highIncidents = incidents.filter(
    (incident) => incident.severity === "High"
  ).length;

  const drowsyEventCount = incidents.filter(
    (incident) => incident.category === "drowsy"
  ).length;

  const roadIncidentCount =
    totalIncidents - drowsyEventCount;

  const drowsyPercentage = totalIncidents
    ? (drowsyEventCount / totalIncidents) * 100
    : 0;

  const roadPercentage = totalIncidents
    ? (roadIncidentCount / totalIncidents) * 100
    : 0;

  const statCards = [
    {
      title: "Assigned Vehicles",
      value: assignedVehicles,
      icon: Truck,
      color: "teal",
      description: "Drivers with vehicle profiles",
      path: "/company/vehicles"
    },
    {
      title: "Total Drivers",
      value: totalDrivers,
      icon: Users,
      color: "green",
      description: "Active company assignments",
      path: "/company/drivers"
    },
    {
      title: "Fleet Records",
      value: liveRecords,
      icon: Activity,
      color: "blue",
      description: "Drivers with fleet records",
      path: "/company/analytics"
    },
    {
      title: "Safety Incidents",
      value: totalIncidents,
      icon: AlertTriangle,
      color: "red",
      description: `${criticalIncidents} critical events`,
      path: "/company/incidents"
    }
  ];

  // ===================================================
  // NAVIGATION TABS
  // ===================================================

  const navigationTabs = [
    {
      label: "Overview",
      path: "/company",
      active: true
    },
    {
      label: "Drivers",
      path: "/company/drivers"
    },
    {
      label: "Vehicles",
      path: "/company/vehicles"
    },
    {
      label: "Live Map",
      path: "/company/live-map"
    },
    {
      label: "Incidents",
      path: "/company/incidents"
    },
    {
      label: "Analytics",
      path: "/company/analytics"
    },
    {
      label: "Reports",
      path: "/company/reports"
    }
  ];

  const quickLinks = [
    {
      title: "Drivers",
      description: "Manage fleet drivers",
      icon: Users,
      path: "/company/drivers"
    },
    {
      title: "Vehicles",
      description: "View fleet vehicles",
      icon: Truck,
      path: "/company/vehicles"
    },
    {
      title: "Live Map",
      description: "View recorded locations",
      icon: MapPin,
      path: "/company/live-map"
    },
    {
      title: "Reports",
      description: "Generate safety reports",
      icon: FileText,
      path: "/company/reports"
    }
  ];

  // ===================================================
  // WEEKLY FLEET ACTIVITY
  // ===================================================

  const weeklyActivity = useMemo(() => {
    const today = new Date();
    const result = [];

    for (let i = 6; i >= 0; i--) {
      const day = new Date(today);

      day.setDate(today.getDate() - i);
      day.setHours(0, 0, 0, 0);

      const nextDay = new Date(day);
      nextDay.setDate(day.getDate() + 1);

      const dayEvents = incidents.filter(
        (incident) =>
          incident.date &&
          incident.date >= day &&
          incident.date < nextDay
      );

      result.push({
        key: day.toISOString(),

        label: day.toLocaleDateString("en-US", {
          weekday: "short"
        }),

        count: dayEvents.length,

        drowsy: dayEvents.filter(
          (event) => event.category === "drowsy"
        ).length,

        road: dayEvents.filter(
          (event) => event.category === "road"
        ).length
      });
    }

    return result;
  }, [incidents, lastUpdated]);

  const maxActivity = Math.max(
    4,
    Math.ceil(
      Math.max(
        ...weeklyActivity.map((day) => day.count),
        1
      ) / 4
    ) * 4
  );

  const weeklyTotal = weeklyActivity.reduce(
    (total, day) => total + day.count,
    0
  );

  const recentIncidents = incidents.slice(0, 5);

  const formatValue = (value) =>
    loading ? "..." : error ? "—" : value;

  const donutBackground = totalIncidents
    ? `conic-gradient(
        #0e9384 0% ${roadPercentage}%,
        #e9a04b ${roadPercentage}% 100%
      )`
    : "#e7efed";

  // ===================================================
  // DASHBOARD INTERFACE
  // ===================================================

  return (
    <div className="fd-page">

      {/* PAGE HEADER */}

      <div className="fd-page-header">
        <div className="fd-heading-wrapper">

          <div className="fd-heading-icon">
            <LayoutDashboard size={25} strokeWidth={1.8} />
          </div>

          <div className="fd-heading">
            <span className="fd-eyebrow">
              COMPANY ADMINISTRATION
            </span>

            <h1>Fleet Overview</h1>

            <p>
              Monitor and manage your company fleet and
              driver safety.
            </p>
          </div>

        </div>

        <button
          type="button"
          className="fd-refresh-button"
          onClick={() =>
            setRefreshKey((previous) => previous + 1)
          }
          disabled={loading}
        >
          <RefreshCw
            size={16}
            className={loading ? "fd-spinning" : ""}
          />

          {loading ? "Loading..." : "Refresh Data"}
        </button>
      </div>

      {/* LANDSCAPE HERO BANNER */}

      <section className="fd-hero">

        <div className="fd-hero-landscape">

          <div className="fd-landscape-glow" />

          <div className="fd-hill fd-hill-back" />
          <div className="fd-hill fd-hill-middle" />
          <div className="fd-hill fd-hill-front" />

          <div className="fd-hero-top">

            <div className="fd-breadcrumb">
              <span>Workspace</span>

              <ChevronRight size={14} />

              <strong>Company Fleet Operations</strong>
            </div>

            <div className="fd-monitoring-label">
              <Globe size={14} />

              Company fleet monitoring
            </div>

          </div>
        </div>

        {/* FLOATING COMPANY INFORMATION CARD */}

        <div className="fd-company-card">

          <div className="fd-company-card-header">

            <div className="fd-company-card-content">

              <h2>
                {companyName ||
                  (loading
                    ? "Loading company..."
                    : "Company Workspace")}
              </h2>

              <div className="fd-company-tags">

                <span
                  className={`fd-company-tag ${
                    loading || error
                      ? "neutral"
                      : "active"
                  }`}
                >
                  <i />

                  {loading
                    ? "Loading"
                    : error
                      ? "Data unavailable"
                      : "Company active"}
                </span>

                <span className="fd-company-tag neutral">
                  Fleet management
                </span>

                {companyId && (
                  <span className="fd-company-tag outline">
                    ID: {companyId}
                  </span>
                )}

              </div>

            </div>

            <div className="fd-company-card-icon">
              <Activity size={27} strokeWidth={1.8} />
            </div>

          </div>

          <div className="fd-company-metrics">

            <div className="fd-company-metric">
              <strong>
                {formatValue(totalDrivers)}
              </strong>

              <span>Assigned drivers</span>
            </div>

            <div className="fd-company-metric">
              <strong>
                {formatValue(assignedVehicles)}
              </strong>

              <span>Vehicle profiles</span>
            </div>

            <div className="fd-company-metric">
              <strong>
                {formatValue(totalIncidents)}
              </strong>

              <span>Safety incidents</span>
            </div>

          </div>

        </div>
      </section>

      {/* HORIZONTAL NAVIGATION */}

      <nav
        className="fd-navigation-tabs"
        aria-label="Company workspace navigation"
      >
        {navigationTabs.map((tab) => (
          <button
            type="button"
            key={tab.path}
            className={`fd-navigation-tab ${
              tab.active ? "active" : ""
            }`}
            aria-current={
              tab.active ? "page" : undefined
            }
            onClick={() => navigate(tab.path)}
          >
            {tab.label}
          </button>
        ))}
      </nav>

      {/* ERROR MESSAGE */}

      {error && (
        <div className="fd-error" role="alert">

          <AlertCircle size={21} />

          <div>
            <strong>
              Dashboard data unavailable or incomplete
            </strong>

            <p>{error}</p>
          </div>

        </div>
      )}

      {/* EMPTY ASSIGNMENTS */}

      {!loading && !error && totalDrivers === 0 && (
        <div className="fd-information">

          <Users size={21} />

          <div>
            <strong>No active driver assignments</strong>

            <p>
              Add or activate company drivers to begin
              monitoring your fleet.
            </p>
          </div>

          <button
            type="button"
            className="fd-information-button"
            onClick={() => navigate("/company/drivers")}
          >
            Manage Drivers
            <ChevronRight size={15} />
          </button>

        </div>
      )}

      {/* FLEET STATISTICS HEADING */}

      <div className="fd-section-heading">

        <div>
          <h2>Fleet Statistics</h2>

          <p>
            Overview of your registered company fleet records
          </p>
        </div>

        <div className="fd-live-label">
          <Activity size={16} />

          {loading
            ? "Loading records"
            : error
              ? "Data unavailable"
              : "Database records"}
        </div>

      </div>

      {/* STATISTICS CARDS */}

      <div className="fd-stats-grid">

        {statCards.map((stat) => {
          const Icon = stat.icon;

          return (
            <button
              type="button"
              className="fd-stat-card"
              key={stat.title}
              onClick={() => navigate(stat.path)}
            >

              <div className="fd-stat-top">

                <div
                  className={`fd-stat-icon ${stat.color}`}
                >
                  <Icon size={22} strokeWidth={1.8} />
                </div>

                <ArrowUpRight
                  size={18}
                  className="fd-stat-arrow"
                />

              </div>

              <h3>{stat.title}</h3>

              <div className="fd-stat-value">
                {formatValue(stat.value)}
              </div>

              <div className="fd-stat-description">
                {error
                  ? "Data unavailable"
                  : loading
                    ? "Loading records..."
                    : stat.description}
              </div>

            </button>
          );
        })}

      </div>

      {/* FLEET ANALYTICS HEADING */}

      <div className="fd-section-heading">

        <div>
          <h2>Fleet Performance</h2>

          <p>
            Monitor recorded driver safety and fleet activity
          </p>
        </div>

        <button
          type="button"
          className="fd-text-button"
          onClick={() => navigate("/company/analytics")}
        >
          View Analytics
          <ArrowUpRight size={15} />
        </button>

      </div>

      {/* CHARTS GRID */}

      <div className="fd-charts-grid">

        {/* FLEET ACTIVITY CHART */}

        <section className="fd-card fd-activity-card">

          <div className="fd-card-header">

            <div>
              <h2>Fleet Activity</h2>

              <p>
                Recorded safety events during the last 7 days
              </p>
            </div>

            <div className="fd-card-icon">
              <BarChart3 size={21} />
            </div>

          </div>

          <div className="fd-activity-summary">

            <strong>
              {formatValue(weeklyTotal)}
            </strong>

            <span>Events in the last 7 days</span>

          </div>

          <div className="fd-chart-legend">

            <span>
              <i className="fd-dot road" />
              Road incidents
            </span>

            <span>
              <i className="fd-dot drowsy" />
              Drowsiness
            </span>

          </div>

          {loading || error ? (

            <div className="fd-empty-state">

              <Activity size={30} />

              <p>
                {loading
                  ? "Loading fleet activity..."
                  : "Fleet activity unavailable"}
              </p>

            </div>

          ) : (

            <div className="fd-chart">

              <div className="fd-chart-axis">

                {[1, 0.75, 0.5, 0.25, 0].map(
                  (fraction) => (
                    <span key={fraction}>
                      {maxActivity * fraction}
                    </span>
                  )
                )}

              </div>

              <div className="fd-chart-main">

                <div className="fd-chart-gridlines">

                  {[0, 1, 2, 3, 4].map((line) => (
                    <div key={line} />
                  ))}

                </div>

                <div className="fd-chart-bars">

                  {weeklyActivity.map((day) => (
                    <div
                      className="fd-bar-column"
                      key={day.key}
                    >

                      <div className="fd-bar-area">

                        <div
                          className="fd-bar-stack"
                          style={{
                            height: `${
                              (day.count / maxActivity) * 100
                            }%`
                          }}
                          title={`${day.label}: ${day.count} events, ${day.road} road incidents, ${day.drowsy} drowsiness events`}
                        >

                          {day.drowsy > 0 && (
                            <div
                              className="fd-bar-drowsy"
                              style={{
                                flex: day.drowsy
                              }}
                            />
                          )}

                          {day.road > 0 && (
                            <div
                              className="fd-bar-road"
                              style={{
                                flex: day.road
                              }}
                            />
                          )}

                        </div>

                        {day.count > 0 && (
                          <span
                            className="fd-bar-value"
                            style={{
                              bottom: `calc(${
                                (day.count / maxActivity) *
                                100
                              }% + 5px)`
                            }}
                          >
                            {day.count}
                          </span>
                        )}

                      </div>

                      <span className="fd-bar-label">
                        {day.label}
                      </span>

                    </div>
                  ))}

                </div>

              </div>

            </div>

          )}

        </section>

        {/* SAFETY OVERVIEW */}

        <section className="fd-card fd-safety-card">

          <div className="fd-card-header">

            <div>
              <h2>Safety Overview</h2>

              <p>Recorded safety event breakdown</p>
            </div>

            <div className="fd-card-icon">
              <ShieldCheck size={21} />
            </div>

          </div>

          <div className="fd-donut-container">

            <div
              className="fd-donut"
              style={{
                background:
                  loading || error
                    ? "#e7efed"
                    : donutBackground
              }}
              role="img"
              aria-label={
                loading || error
                  ? "Safety event data unavailable"
                  : `${roadIncidentCount} road incidents and ${drowsyEventCount} drowsiness events`
              }
            >

              <div className="fd-donut-center">

                <strong>
                  {formatValue(totalIncidents)}
                </strong>

                <span>Total Events</span>

              </div>

            </div>

          </div>

          <div className="fd-safety-details">

            <div className="fd-safety-row">

              <span>
                <i className="fd-dot road" />
                Road Incidents
              </span>

              <strong>
                {formatValue(roadIncidentCount)}
              </strong>

              <small>
                {loading || error
                  ? "—"
                  : `${roadPercentage.toFixed(0)}%`}
              </small>

            </div>

            <div className="fd-safety-row">

              <span>
                <i className="fd-dot drowsy" />
                Drowsiness
              </span>

              <strong>
                {formatValue(drowsyEventCount)}
              </strong>

              <small>
                {loading || error
                  ? "—"
                  : `${drowsyPercentage.toFixed(0)}%`}
              </small>

            </div>

          </div>

          <div className="fd-severity-summary">

            <div className="fd-critical-box">

              <span>Critical Events</span>

              <strong className="fd-critical-text">
                {formatValue(criticalIncidents)}
              </strong>

            </div>

            <div className="fd-high-box">

              <span>High Priority</span>

              <strong className="fd-high-text">
                {formatValue(highIncidents)}
              </strong>

            </div>

          </div>

        </section>

      </div>

      {/* QUICK ACCESS */}

      <section className="fd-card fd-quick-card">

        <div className="fd-card-header">

          <div>
            <h2>Quick Access</h2>

            <p>Manage your company fleet operations</p>
          </div>

        </div>

        <div className="fd-quick-grid">

          {quickLinks.map((item) => {
            const Icon = item.icon;

            return (
              <button
                type="button"
                className="fd-quick-item"
                key={item.path}
                onClick={() => navigate(item.path)}
              >

                <div className="fd-quick-icon">
                  <Icon size={21} />
                </div>

                <div className="fd-quick-content">

                  <strong>{item.title}</strong>

                  <span>{item.description}</span>

                </div>

                <ChevronRight size={17} />

              </button>
            );
          })}

        </div>

      </section>

      {/* RECENT INCIDENTS */}

      <section className="fd-card fd-incidents-card">

        <div className="fd-card-header">

          <div>
            <h2>Recent Incidents</h2>

            <p>
              Latest safety events recorded by company drivers
            </p>
          </div>

          <button
            type="button"
            className="fd-view-button"
            onClick={() => navigate("/company/incidents")}
          >
            View All Incidents
            <ArrowUpRight size={15} />
          </button>

        </div>

        <div className="fd-table-wrapper">

          <table className="fd-table">

            <thead>
              <tr>
                <th>Driver</th>
                <th>Vehicle</th>
                <th>Incident Type</th>
                <th>Recorded Time</th>
                <th>Severity</th>
              </tr>
            </thead>

            <tbody>

              {!loading &&
                !error &&
                recentIncidents.map((incident) => (
                  <tr key={incident.uniqueId}>

                    <td>

                      <div className="fd-driver-cell">

                        <div className="fd-driver-avatar">
                          <UserRound size={17} />
                        </div>

                        <strong>
                          {incident.driver}
                        </strong>

                      </div>

                    </td>

                    <td>{incident.vehicle}</td>

                    <td>

                      <div className="fd-incident-type">

                        {incident.category === "drowsy" ? (
                          <Eye size={17} />
                        ) : (
                          <Car size={17} />
                        )}

                        <span>{incident.type}</span>

                      </div>

                    </td>

                    <td>

                      <div className="fd-time-cell">

                        <Clock size={15} />

                        {formatDateTime(incident.date)}

                      </div>

                    </td>

                    <td>

                      <span
                        className={`fd-severity ${incident.severity.toLowerCase()}`}
                      >
                        <i />

                        {incident.severity}
                      </span>

                    </td>

                  </tr>
                ))}

              {(loading ||
                error ||
                recentIncidents.length === 0) && (
                <tr>

                  <td colSpan={5}>

                    <div className="fd-empty-state">

                      <ShieldCheck size={34} />

                      <strong>
                        {loading
                          ? "Loading incidents..."
                          : error
                            ? "Incident data unavailable"
                            : "No incidents recorded"}
                      </strong>

                      <p>
                        {loading
                          ? "Retrieving company safety events."
                          : error
                            ? "Check your database configuration."
                            : "Recorded company safety events will appear here."}
                      </p>

                    </div>

                  </td>

                </tr>
              )}

            </tbody>

          </table>

        </div>

        <div className="fd-table-footer">

          <span>
            {loading || error
              ? "Incident records unavailable"
              : `Showing ${recentIncidents.length} of ${totalIncidents} incidents`}
          </span>

          <span>Company fleet records</span>

        </div>

      </section>

      {/* DASHBOARD FOOTER */}

      <footer className="fd-footer">

        <div className="fd-sync-status">

          <span
            className={`fd-sync-dot ${
              error
                ? "error"
                : loading
                  ? "pending"
                  : ""
            }`}
          />

          {error
            ? "Data unavailable or incomplete"
            : loading
              ? "Loading Firebase records"
              : "Real-time listeners enabled"}

        </div>

        <span>
          {lastUpdated
            ? `Last received: ${lastUpdated.toLocaleTimeString()}`
            : "Waiting for data"}
        </span>

      </footer>

    </div>
  );
}

export default Dashboard;