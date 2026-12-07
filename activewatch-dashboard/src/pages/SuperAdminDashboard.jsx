
import React, { useCallback, useEffect, useState } from "react";
import { collection, getDocs } from "firebase/firestore";
import { useNavigate } from "react-router-dom";
import { db } from "../firebase";

import {
  Building2,
  Users,
  Truck,
  AlertTriangle,
  ShieldCheck,
  Activity,
  RefreshCw,
  ArrowUpRight,
  Database,
  Clock,
  CheckCircle2,
  XCircle,
  LayoutDashboard,
  Search,
  SlidersHorizontal,
  CalendarDays,
  Paperclip,
  ChevronRight,
  Globe2,
  X,
  Server,
  Zap
} from "lucide-react";

import "./SuperAdminDashboard.css";

function SuperAdminDashboard() {
  const navigate = useNavigate();

  const [stats, setStats] = useState({
    companies: 0,
    administrators: 0,
    drivers: 0,
    vehicles: 0,
    events: 0
  });

  const [recentEvents, setRecentEvents] = useState([]);
  const [selectedEvent, setSelectedEvent] = useState(null);
  const [searchTerm, setSearchTerm] = useState("");

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [databaseStatus, setDatabaseStatus] = useState("checking");
  const [error, setError] = useState("");

  // Convert Firestore Timestamp, ISO date or number into Date
  const getEventDate = (event) => {
    const value =
      event.createdAt ||
      event.occurredAtIso ||
      event.timestamp ||
      event.date;

    if (!value) return null;

    let date;

    if (typeof value.toDate === "function") {
      date = value.toDate();
    } else if (
      typeof value === "object" &&
      typeof value.seconds === "number"
    ) {
      date = new Date(value.seconds * 1000);
    } else {
      date = new Date(value);
    }

    return isNaN(date.getTime()) ? null : date;
  };

  const formatDate = (event) => {
    const date = getEventDate(event);

    if (!date) return "Date unavailable";

    return date.toLocaleString(undefined, {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit"
    });
  };

  const formatShortDate = (event) => {
    const date = getEventDate(event);

    if (!date) return "Unknown date";

    return date.toLocaleDateString(undefined, {
      day: "2-digit",
      month: "short",
      year: "numeric"
    });
  };

  // Load dashboard information from Firestore
  const loadDashboard = useCallback(async (manual = false) => {
    if (manual) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }

    setError("");

    const queries = [
      ["companies", "companies"],
      ["admins", "admins"],
      ["drivers", "fleetDrivers"],
      ["vehicles", "fleetVehicles"],
      ["events", "fleetEvents"]
    ];

    try {
      const results = await Promise.allSettled(
        queries.map(([, collectionName]) =>
          getDocs(collection(db, collectionName))
        )
      );

      const values = {};

      results.forEach((result, index) => {
        const key = queries[index][0];

        if (result.status === "fulfilled") {
          values[key] = result.value;
        } else {
          values[key] = null;

          console.error(
            `Unable to read ${queries[index][1]}:`,
            result.reason
          );
        }
      });

      const successfulReads = results.filter(
        result => result.status === "fulfilled"
      ).length;

      setDatabaseStatus(
        successfulReads === queries.length
          ? "connected"
          : successfulReads > 0
            ? "partial"
            : "error"
      );

      // Count active company administrators
      const admins = values.admins?.docs || [];

      const activeCompanyAdmins = admins.filter(item => {
        const data = item.data();

        return (
          data.accountType === "company_admin" &&
          data.active === true
        );
      });

      // Update platform statistics
      setStats({
        companies: values.companies?.size ?? null,
        administrators: values.admins
          ? activeCompanyAdmins.length
          : null,
        drivers: values.drivers?.size ?? null,
        vehicles: values.vehicles?.size ?? null,
        events: values.events?.size ?? null
      });

      // Load and sort recent fleet events
      const eventDocs = values.events?.docs || [];

      const sortedEvents = eventDocs
        .map(item => ({
          id: item.id,
          ...item.data()
        }))
        .sort((a, b) => {
          const dateA = getEventDate(a)?.getTime() || 0;
          const dateB = getEventDate(b)?.getTime() || 0;

          return dateB - dateA;
        })
        .slice(0, 10);

      setRecentEvents(sortedEvents);

      setSelectedEvent(previous => {
        if (!sortedEvents.length) return null;

        return (
          sortedEvents.find(event => event.id === previous?.id) ||
          sortedEvents[0]
        );
      });

      if (successfulReads === 0) {
        setError(
          "Unable to read platform data. Please check your Firestore rules."
        );
      } else if (successfulReads < queries.length) {
        setError(
          "Some platform collections could not be read. Check the browser console."
        );
      }

    } catch (err) {
      console.error("Dashboard error:", err);

      setDatabaseStatus("error");
      setError("Unable to load platform statistics.");

    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  // Dashboard statistics cards
  const cards = [
    {
      title: "Total Companies",
      value: stats.companies,
      icon: Building2,
      color: "teal",
      path: "/super-admin/companies",
      description: "Registered organizations"
    },
    {
      title: "Company Admins",
      value: stats.administrators,
      icon: ShieldCheck,
      color: "blue",
      path: "/super-admin/administrators",
      description: "Active administrators"
    },
    {
      title: "Total Drivers",
      value: stats.drivers,
      icon: Users,
      color: "green",
      path: "/super-admin/drivers",
      description: "Registered fleet drivers"
    },
    {
      title: "Total Vehicles",
      value: stats.vehicles,
      icon: Truck,
      color: "amber",
      path: "/super-admin/vehicles",
      description: "Registered fleet vehicles"
    },
    {
      title: "Fleet Events",
      value: stats.events,
      icon: AlertTriangle,
      color: "red",
      path: "/super-admin/incidents",
      description: "Recorded fleet events"
    }
  ];

  const getEventName = (event) => {
    return (
      event.type ||
      event.eventType ||
      "FLEET EVENT"
    ).toString().toUpperCase();
  };

  const getEventDetail = (event) => {
    if (
      typeof event.detail === "string" &&
      event.detail.trim()
    ) {
      return event.detail;
    }

    if (
      typeof event.description === "string" &&
      event.description.trim()
    ) {
      return event.description;
    }

    switch (getEventName(event)) {
      case "TAILGATING":
        return "Unsafe following distance detected";
      case "APPROACHING":
        return "Vehicle approaching detected";
      case "DROWSY":
        return "Driver drowsiness detected";
      case "DISTRACTION":
        return "Driver distraction detected";
      case "SPEEDING":
        return "Speeding event detected";
      case "COLLISION":
        return "Potential collision detected";
      case "LANE_DEPARTURE":
        return "Lane departure detected";
      default:
        return "Fleet safety event detected";
    }
  };

  const getPlatform = (event) => {
    return event.platform
      ? event.platform.toString().toUpperCase()
      : "UNKNOWN";
  };

  const getDatabaseLabel = () => {
    if (databaseStatus === "connected") {
      return "All Reads Successful";
    }

    if (databaseStatus === "partial") {
      return "Partial Connection";
    }

    if (databaseStatus === "error") {
      return "Connection Error";
    }

    return "Checking...";
  };

  const filteredEvents = recentEvents.filter(event => {
    const searchableText = [
      getEventName(event),
      getEventDetail(event),
      event.platform || "",
      event.uid || ""
    ].join(" ").toLowerCase();

    return searchableText.includes(searchTerm.toLowerCase());
  });

  return (
    <div className="super-dashboard">

      {/* PAGE HEADING */}
      <div className="super-dashboard-heading">
        <div className="super-heading-title">
          <div className="super-heading-icon">
            <LayoutDashboard size={20} />
          </div>

          <div>
            <span className="super-eyebrow">SUPER ADMINISTRATION</span>
            <h1>Platform Overview</h1>
            <p>
              Monitor and manage your entire ActiveWatch platform.
            </p>
          </div>
        </div>

        <button
          className="super-refresh-button"
          onClick={() => loadDashboard(true)}
          disabled={loading || refreshing}
          type="button"
        >
          <RefreshCw
            size={15}
            className={refreshing ? "refresh-spinning" : ""}
          />
          {refreshing ? "Refreshing..." : "Refresh Data"}
        </button>
      </div>

      {/* ERROR */}
      {error && (
        <div className="super-dashboard-error">
          <AlertTriangle size={17} />
          <span>{error}</span>
        </div>
      )}

      {/* HERO BANNER */}
      <section className="super-hero">
        <div className="super-hero-sky"></div>
        <div className="super-hero-hill super-hero-hill-back"></div>
        <div className="super-hero-hill super-hero-hill-front"></div>

        <div className="super-hero-breadcrumb">
          <span>Workspace</span>
          <ChevronRight size={13} />
          <strong>ActiveWatch Fleet Operations</strong>
        </div>

        <div className="super-hero-cover-label">
          <Globe2 size={13} />
          Global fleet monitoring
        </div>

        <div className="super-project-card">
          <div className="super-project-top">
            <div>
              <h2>ActiveWatch Fleet Operations</h2>

              <div className="super-project-chips">
                <span className="super-project-chip chip-live">
                  <i></i>
                  Platform active
                </span>

                <span className="super-project-chip">
                  Fleet management
                </span>

                <span className="super-project-chip chip-outline">
                  ID: AW-001
                </span>
              </div>
            </div>

            <div className="super-project-mark">
              <Activity size={25} />
            </div>
          </div>

          <div className="super-project-meta">
            <div>
              <strong>
                {loading ? "..." : stats.companies ?? "—"}
              </strong>
              <span>Companies</span>
            </div>

            <div>
              <strong>
                {loading ? "..." : stats.drivers ?? "—"}
              </strong>
              <span>Registered drivers</span>
            </div>

            <div>
              <strong>
                {loading ? "..." : stats.vehicles ?? "—"}
              </strong>
              <span>Fleet vehicles</span>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION TABS */}
      <nav className="super-dashboard-tabs">
        <button className="active" type="button">
          Overview
        </button>

        <button
          type="button"
          onClick={() => navigate("/super-admin/companies")}
        >
          Companies
        </button>

        <button
          type="button"
          onClick={() => navigate("/super-admin/administrators")}
        >
          Administrators
        </button>

        <button
          type="button"
          onClick={() => navigate("/super-admin/drivers")}
        >
          Drivers
        </button>

        <button
          type="button"
          onClick={() => navigate("/super-admin/vehicles")}
        >
          Vehicles
        </button>

        <button
          type="button"
          onClick={() => navigate("/super-admin/incidents")}
        >
          Incidents
        </button>
      </nav>

      {/* STATISTICS */}
      <section className="super-statistics-section">
        <div className="super-section-heading">
          <div>
            <h2>Platform Statistics</h2>
            <p>Overview of registered platform records</p>
          </div>

          <span className="super-section-caption">
            <Activity size={14} />
            Live database counts
          </span>
        </div>

        <div className="super-dashboard-cards">
          {cards.map(card => {
            const Icon = card.icon;

            return (
              <button
                className={`super-dashboard-card ${card.color}`}
                key={card.title}
                onClick={() => navigate(card.path)}
                type="button"
              >
                <div className="super-card-top">
                  <div className="super-card-icon">
                    <Icon size={19} />
                  </div>

                  <ArrowUpRight
                    size={17}
                    className="super-card-arrow"
                  />
                </div>

                <span className="super-card-title">
                  {card.title}
                </span>

                <h3>
                  {loading
                    ? "..."
                    : card.value === null
                      ? "—"
                      : card.value}
                </h3>

                <span className="super-card-description">
                  {card.description}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* LOWER CONTENT */}
      <section className="super-bottom-grid">

        {/* RECENT EVENTS */}
        <div className="super-dashboard-panel super-events-panel">
          <div className="super-panel-heading">
            <div>
              <span className="super-panel-eyebrow">
                FLEET MONITORING
              </span>
              <h2>Recent Fleet Events</h2>
              <p>Latest safety records from your database</p>
            </div>

            <button
              className="super-panel-link"
              onClick={() => navigate("/super-admin/incidents")}
              type="button"
            >
              View All
              <ArrowUpRight size={15} />
            </button>
          </div>

          <div className="super-event-toolbar">
            <label className="super-event-search">
              <Search size={15} />
              <input
                type="search"
                placeholder="Search fleet events..."
                value={searchTerm}
                onChange={event => setSearchTerm(event.target.value)}
              />
            </label>

            <button
              className="super-filter-button"
              type="button"
              aria-label="Event filters"
              title="Event filters"
            >
              <SlidersHorizontal size={16} />
            </button>
          </div>

          <div className="super-event-filter-row">
            <span className="super-event-filter active">
              All events <b>{recentEvents.length}</b>
            </span>

            <span className="super-event-filter">
              Latest records
            </span>
          </div>

          {loading ? (
            <div className="super-empty-state">
              <Activity size={22} />
              <span>Loading fleet events...</span>
            </div>
          ) : filteredEvents.length === 0 ? (
            <div className="super-empty-state">
              <Clock size={23} />
              <span>
                {recentEvents.length === 0
                  ? "No fleet events found."
                  : "No matching events found."}
              </span>
            </div>
          ) : (
            <div className="super-recent-list">
              {filteredEvents.map((event, index) => {
                const isSelected = selectedEvent?.id === event.id;

                return (
                  <button
                    className={`super-recent-item ${isSelected ? "selected" : ""}`}
                    key={event.id}
                    onClick={() => setSelectedEvent(event)}
                    type="button"
                  >
                    <span className="super-event-accent"></span>

                    <div className="super-recent-icon">
                      <AlertTriangle size={17} />
                    </div>

                    <div className="super-recent-details">
                      <div className="super-event-title-row">
                        <strong>{getEventName(event)}</strong>
                        <span>{formatShortDate(event)}</span>
                      </div>

                      <span className="super-event-detail">
                        {getEventDetail(event)}
                      </span>

                      <div className="super-event-meta">
                        <span className="super-event-badge">
                          {index === 0 ? "Latest" : "Recorded"}
                        </span>

                        <span>{getPlatform(event)}</span>
                      </div>
                    </div>

                    <ChevronRight
                      size={16}
                      className="super-event-chevron"
                    />
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* SELECTED EVENT DETAILS */}
        <div className="super-dashboard-panel super-detail-panel">
          <div className="super-panel-heading">
            <div>
              <span className="super-panel-eyebrow">
                EVENT INFORMATION
              </span>
              <h2>Selected Event</h2>
              <p>Details of the selected fleet record</p>
            </div>

            <div className="super-detail-icon">
              <AlertTriangle size={19} />
            </div>
          </div>

          {!selectedEvent ? (
            <div className="super-empty-state super-detail-empty">
              <Activity size={24} />
              <span>Select an event to view its details.</span>
            </div>
          ) : (
            <>
              <div className="super-selected-event-heading">
                <span className="super-new-badge">
                  <Zap size={12} />
                  Fleet event
                </span>

                <h3>{getEventName(selectedEvent)}</h3>

                <p>{getEventDetail(selectedEvent)}</p>
              </div>

              <div className="super-detail-tiles">
                <div className="super-detail-tile">
                  <span className="super-detail-tile-icon">
                    <CalendarDays size={16} />
                  </span>

                  <div>
                    <strong>{formatShortDate(selectedEvent)}</strong>
                    <small>Event date</small>
                  </div>
                </div>

                <div className="super-detail-tile">
                  <span className="super-detail-tile-icon">
                    <Activity size={16} />
                  </span>

                  <div>
                    <strong>{getPlatform(selectedEvent)}</strong>
                    <small>Source platform</small>
                  </div>
                </div>
              </div>

              <div className="super-detail-information">
                <div className="super-detail-section-title">
                  <h3>Event information</h3>
                  <span>Database record</span>
                </div>

                <div className="super-information-row">
                  <span>Event type</span>
                  <strong>{getEventName(selectedEvent)}</strong>
                </div>

                <div className="super-information-row">
                  <span>Recorded at</span>
                  <strong>{formatDate(selectedEvent)}</strong>
                </div>

                <div className="super-information-row">
                  <span>Platform</span>
                  <strong>{getPlatform(selectedEvent)}</strong>
                </div>

                <div className="super-information-row">
                  <span>Driver user ID</span>
                  <strong title={selectedEvent.uid || ""}>
                    {selectedEvent.uid || "Not available"}
                  </strong>
                </div>

                <div className="super-information-row">
                  <span>Event document ID</span>
                  <strong title={selectedEvent.id}>
                    {selectedEvent.id}
                  </strong>
                </div>
              </div>

              <div className="super-detail-footer">
                <Paperclip size={14} />
                <span>
                  Event details are displayed from the available Firestore fields.
                </span>
              </div>
            </>
          )}
        </div>

      </section>

      {/* SYSTEM HEALTH */}
      <section className="super-dashboard-panel super-health-panel">
        <div className="super-panel-heading">
          <div>
            <span className="super-panel-eyebrow">
              PLATFORM INFRASTRUCTURE
            </span>
            <h2>System Health</h2>
            <p>Firestore database read status</p>
          </div>

          <div className="super-detail-icon">
            <Server size={19} />
          </div>
        </div>

        <div className="super-system-status">
          <div className="super-status-icon">
            <Database size={19} />
          </div>

          <div className="super-status-info">
            <strong>Firestore Database</strong>
            <span>Platform data connection</span>
          </div>

          <div className={`super-status-badge ${databaseStatus}`}>
            {databaseStatus === "connected" ? (
              <CheckCircle2 size={14} />
            ) : databaseStatus === "error" ? (
              <XCircle size={14} />
            ) : databaseStatus === "partial" ? (
              <AlertTriangle size={14} />
            ) : (
              <Activity size={14} />
            )}

            {getDatabaseLabel()}
          </div>
        </div>

        <div className="super-system-note">
          <span className={`super-live-dot ${databaseStatus}`}></span>

          {databaseStatus === "connected"
            ? "All five collection read requests succeeded."
            : databaseStatus === "partial"
              ? "Some collection read requests failed."
              : databaseStatus === "error"
                ? "Firestore read requests failed."
                : "Checking Firestore read access..."}
        </div>
      </section>

      {/* FOOTER */}
      <footer className="super-dashboard-footer">
        <span>ActiveWatch DMS</span>
        <span>
          Super Admin Control Center <b>•</b> Platform overview
        </span>
      </footer>

    </div>
  );
}

export default SuperAdminDashboard;
