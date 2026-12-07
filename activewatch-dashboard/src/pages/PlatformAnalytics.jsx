
import React, {
  useState,
  useEffect,
  useMemo
} from "react";

import {
  BarChart3,
  Building2,
  Users,
  ShieldCheck,
  AlertTriangle,
  RefreshCw,
  Download,
  CalendarDays,
  Activity,
  Eye,
  Car,
  Gauge,
  Clock,
  UserRound,
  AlertCircle,
  TrendingUp,
  PieChart,
  CheckCircle2
} from "lucide-react";

import {
  collection,
  getDocs,
  query,
  where
} from "firebase/firestore";

import { db } from "../firebase";

import "./PlatformAnalytics.css";


// =====================================================
// HELPER FUNCTIONS
// =====================================================

const COLORS = {
  drowsiness: "#e8a13b",
  collision: "#e45b5b",
  tailgating: "#5489d8",
  other: "#008c85"
};


const getEventDate = (event) => {

  const value =
    event.occurredAtIso ??
    event.occurredAt ??
    event.createdAt ??
    event.timestamp;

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


const getCategory = (event) => {

  const type = String(event.type || "")
    .trim()
    .toUpperCase()
    .replace(/[\s-]+/g, "_");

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


const getDateKey = (date) => {

  const year = date.getFullYear();

  const month = String(
    date.getMonth() + 1
  ).padStart(2, "0");

  const day = String(
    date.getDate()
  ).padStart(2, "0");

  return `${year}-${month}-${day}`;

};


const getAverage = (events, field) => {

  const values = events

    .map((event) => event[field])

    .filter(
      (value) =>
        typeof value === "number" &&
        Number.isFinite(value) &&
        value >= 0
    );

  if (!values.length) return null;

  return (

    values.reduce(
      (total, value) => total + value,
      0
    ) / values.length

  );

};


const formatMetric = (value, unit) => {

  return value === null

    ? "N/A"

    : `${value.toFixed(2)} ${unit}`;

};


const getPercentage = (value, total) => {

  return total > 0

    ? ((value / total) * 100).toFixed(1)

    : "0.0";

};


// =====================================================
// MAIN COMPONENT
// =====================================================

export default function PlatformAnalytics() {

  // ===================================================
  // STATES
  // ===================================================

  const [companies, setCompanies] = useState([]);

  const [admins, setAdmins] = useState([]);

  const [drivers, setDrivers] = useState([]);

  const [events, setEvents] = useState([]);

  const [users, setUsers] = useState([]);

  const [loading, setLoading] = useState(true);

  const [errors, setErrors] = useState([]);

  const [unavailable, setUnavailable] = useState([]);

  const [period, setPeriod] = useState("7");

  const [lastRefresh, setLastRefresh] =
    useState(null);


  // ===================================================
  // FETCH FIREBASE DATA
  // ===================================================

  const fetchAnalytics = async () => {

    setLoading(true);

    setErrors([]);

    setUnavailable([]);

    try {

      const sources = [

        {
          name: "companies",
          request: getDocs(
            collection(db, "companies")
          ),
          setter: setCompanies
        },

        {
          name: "admins",
          request: getDocs(
            query(
              collection(db, "admins"),
              where(
                "accountType",
                "==",
                "company_admin"
              )
            )
          ),
          setter: setAdmins
        },

        {
          name: "fleetDrivers",
          request: getDocs(
            collection(db, "fleetDrivers")
          ),
          setter: setDrivers
        },

        {
          name: "fleetEvents",
          request: getDocs(
            collection(db, "fleetEvents")
          ),
          setter: setEvents
        },

        {
          name: "users",
          request: getDocs(
            collection(db, "users")
          ),
          setter: setUsers
        }

      ];


      const results = await Promise.allSettled(

        sources.map(
          (source) => source.request
        )

      );


      const failedCollections = [];

      const errorMessages = [];


      results.forEach((result, index) => {

        const source = sources[index];

        if (result.status === "fulfilled") {

          const records =
            result.value.docs.map((item) => ({

              ...item.data(),

              documentId: item.id

            }));

          source.setter(records);

        } else {

          source.setter([]);

          failedCollections.push(source.name);

          errorMessages.push(

            result.reason?.code === "permission-denied"

              ? `Permission denied: ${source.name}`

              : `Unable to load ${source.name}`

          );

          console.error(
            `Analytics error: ${source.name}`,
            result.reason
          );

        }

      });


      setUnavailable(failedCollections);

      setErrors(errorMessages);

      if (failedCollections.length < sources.length) {

        setLastRefresh(new Date());

      }

    } catch (error) {

      console.error(
        "Platform analytics error:",
        error
      );

      setErrors([
        "Unable to load platform analytics."
      ]);

      setUnavailable([
        "companies",
        "admins",
        "fleetDrivers",
        "fleetEvents",
        "users"
      ]);

    } finally {

      setLoading(false);

    }

  };


  // ===================================================
  // INITIAL LOAD
  // ===================================================

  useEffect(() => {

    fetchAnalytics();

  }, []);


  // ===================================================
  // SELECTED DATE RANGE
  // ===================================================

  const dateRange = useMemo(() => {

    const end = lastRefresh || new Date();

    const start = new Date(end);

    const days = Number(period);

    start.setDate(
      start.getDate() - (days - 1)
    );

    start.setHours(0, 0, 0, 0);

    return {
      start,
      end,
      days
    };

  }, [period, lastRefresh]);


  // ===================================================
  // FILTER EVENTS BY DATE
  // ===================================================

  const filteredEvents = useMemo(() => {

    return events.filter((event) => {

      const date = getEventDate(event);

      return (

        date &&

        date >= dateRange.start &&

        date <= dateRange.end

      );

    });

  }, [events, dateRange]);


  const undatedEvents = events.filter(
    (event) => !getEventDate(event)
  ).length;


  const eventDataAvailable =

    !loading &&

    !unavailable.includes("fleetEvents");


  const showCount = (collectionName, value) => {

    return (

      loading ||

      unavailable.includes(collectionName)

    ) ? "—" : value;

  };


  // ===================================================
  // OVERVIEW STATISTICS
  // ===================================================

  const overviewStats = [

    {
      title: "Total Companies",
      value: showCount(
        "companies",
        companies.length
      ),
      description: "Registered companies",
      icon: Building2,
      color: "teal"
    },

    {
      title: "Total Drivers",
      value: showCount(
        "fleetDrivers",
        drivers.length
      ),
      description: "Registered fleet driver records",
      icon: Users,
      color: "blue"
    },

    {
      title: "Company Administrators",
      value: showCount(
        "admins",
        admins.length
      ),
      description: "Company admin accounts",
      icon: ShieldCheck,
      color: "purple"
    },

    {
      title: "Safety Incidents",
      value: showCount(
        "fleetEvents",
        filteredEvents.length
      ),
      description: "Within selected date range",
      icon: AlertTriangle,
      color: "orange"
    }

  ];


  // ===================================================
  // INCIDENT DISTRIBUTION
  // ===================================================

  const incidentDistribution = useMemo(() => {

    const counts = {

      drowsiness: 0,

      collision: 0,

      tailgating: 0,

      other: 0

    };


    filteredEvents.forEach((event) => {

      counts[getCategory(event)] += 1;

    });


    return [

      {
        key: "drowsiness",
        label: "Drowsiness",
        value: counts.drowsiness,
        color: COLORS.drowsiness,
        icon: Eye
      },

      {
        key: "collision",
        label: "Collision Warning",
        value: counts.collision,
        color: COLORS.collision,
        icon: Car
      },

      {
        key: "tailgating",
        label: "Tailgating",
        value: counts.tailgating,
        color: COLORS.tailgating,
        icon: Activity
      },

      {
        key: "other",
        label: "Other Incidents",
        value: counts.other,
        color: COLORS.other,
        icon: AlertTriangle
      }

    ];

  }, [filteredEvents]);


  // ===================================================
  // DONUT CHART
  // ===================================================

  const donutBackground = useMemo(() => {

    if (!filteredEvents.length) {

      return "#e8efed";

    }

    let currentAngle = 0;

    const segments = incidentDistribution

      .filter((item) => item.value > 0)

      .map((item) => {

        const start = currentAngle;

        const angle =

          (item.value / filteredEvents.length) * 360;

        currentAngle += angle;

        return `${item.color} ${start}deg ${currentAngle}deg`;

      });

    return `conic-gradient(${segments.join(", ")})`;

  }, [
    incidentDistribution,
    filteredEvents.length
  ]);


  // ===================================================
  // INCIDENT TREND DATA
  // ===================================================

  const trendData = useMemo(() => {

    const buckets = new Map();

    const numberOfDays = dateRange.days;

    const hourly = numberOfDays === 1;

    const groupSize = numberOfDays === 90 ? 7 : 1;


    if (hourly) {

      for (let hour = 0; hour < 24; hour++) {

        const label =

          `${String(hour).padStart(2, "0")}:00`;

        buckets.set(hour, {

          label,

          count: 0

        });

      }

    } else {

      for (
        let index = 0;
        index < numberOfDays;
        index += groupSize
      ) {

        const date = new Date(dateRange.start);

        date.setDate(
          date.getDate() + index
        );

        const label = date.toLocaleDateString(

          "en-GB",

          {
            day: "numeric",
            month: "short"
          }

        );

        buckets.set(getDateKey(date), {

          label,

          count: 0

        });

      }

    }


    filteredEvents.forEach((event) => {

      const date = getEventDate(event);

      if (!date) return;


      if (hourly) {

        const bucket = buckets.get(
          date.getHours()
        );

        if (bucket) bucket.count += 1;

      } else {

        const calendarDay = Date.UTC(
          date.getFullYear(),
          date.getMonth(),
          date.getDate()
        );

        const startDay = Date.UTC(
          dateRange.start.getFullYear(),
          dateRange.start.getMonth(),
          dateRange.start.getDate()
        );

        const difference = Math.floor(

          (calendarDay - startDay) /
          86400000

        );

        const groupIndex =

          Math.floor(difference / groupSize) *
          groupSize;

        const bucketDate = new Date(
          dateRange.start
        );

        bucketDate.setDate(

          bucketDate.getDate() + groupIndex

        );

        const bucket = buckets.get(
          getDateKey(bucketDate)
        );

        if (bucket) bucket.count += 1;

      }

    });


    return Array.from(buckets.values());

  }, [filteredEvents, dateRange]);


  const chartMaximum = Math.max(

    4,

    Math.ceil(
      Math.max(
        0,
        ...trendData.map((item) => item.count)
      ) / 4
    ) * 4

  );


  // ===================================================
  // COMPANY STATUS
  // ===================================================

  const activeCompanies = companies.filter(

    (company) => company.active === true

  ).length;


  const inactiveCompanies = companies.filter(

    (company) => company.active === false

  ).length;


  const unknownCompanies =

    companies.length -

    activeCompanies -

    inactiveCompanies;


  const activeAdmins = admins.filter(

    (admin) => admin.active === true

  ).length;


  const inactiveAdmins = admins.filter(

    (admin) => admin.active === false

  ).length;


  const unknownAdmins =

    admins.length -

    activeAdmins -

    inactiveAdmins;


  const companyStatus = [

    {
      label: "Active Companies",
      value: activeCompanies,
      color: "#008c85"
    },

    {
      label: "Inactive Companies",
      value: inactiveCompanies,
      color: "#e45b5b"
    },

    {
      label: "Unknown Status",
      value: unknownCompanies,
      color: "#a0b2ae"
    }

  ];


  const adminStatus = [

    {
      label: "Active Administrators",
      value: activeAdmins,
      color: "#008c85"
    },

    {
      label: "Inactive Administrators",
      value: inactiveAdmins,
      color: "#e45b5b"
    },

    {
      label: "Unknown Status",
      value: unknownAdmins,
      color: "#a0b2ae"
    }

  ];


  // ===================================================
  // TELEMETRY ANALYSIS
  // ===================================================

  const telemetryStats = [

    {
      label: "Average Recorded Speed",
      value: formatMetric(
        getAverage(
          filteredEvents,
          "ownSpeedKmh"
        ),
        "km/h"
      ),
      icon: Gauge,
      description: "Mean speed at recorded events"
    },

    {
      label: "Average Following Distance",
      value: formatMetric(
        getAverage(
          filteredEvents,
          "distanceMeters"
        ),
        "m"
      ),
      icon: Car,
      description: "Mean recorded vehicle distance"
    },

    {
      label: "Average Time to Collision",
      value: formatMetric(
        getAverage(
          filteredEvents,
          "ttcSeconds"
        ),
        "s"
      ),
      icon: Clock,
      description: "Mean available TTC measurements"
    }

  ];


  // ===================================================
  // DRIVER INCIDENT ANALYSIS
  // ===================================================

  const topDrivers = useMemo(() => {

    const driverCounts = new Map();

    const userMap = new Map(

      users.map((user) => [

        user.documentId,

        user

      ])

    );


    filteredEvents.forEach((event) => {

      const uid = event.uid || event.driverId;

      if (
        typeof uid !== "string" ||
        !uid.trim()
      ) {
        return;
      }


      if (!driverCounts.has(uid)) {

        const user = userMap.get(uid);

        driverCounts.set(uid, {

          uid,

          name:
            user?.name ||
            user?.fullName ||
            user?.displayName ||
            "Unknown Driver",

          total: 0,

          drowsiness: 0,

          collision: 0,

          tailgating: 0,

          other: 0

        });

      }


      const driver = driverCounts.get(uid);

      driver.total += 1;

      driver[getCategory(event)] += 1;

    });


    return Array.from(driverCounts.values())

      .sort(
        (a, b) => b.total - a.total
      )

      .slice(0, 5);

  }, [filteredEvents, users]);


  // ===================================================
  // CSV REPORT EXPORT
  // ===================================================

  const exportReport = () => {

    const escapeCSV = (value) => {

      let text = String(value ?? "");

      if (/^[\s]*[=+\-@]/.test(text)) {

        text = "'" + text;

      }

      return `"${text.replace(/"/g, '""')}"`;

    };


    const rows = [

      ["ActiveWatch Platform Analytics"],

      ["Generated At", new Date().toISOString()],

      ["Period Start", dateRange.start.toISOString()],

      ["Period End", dateRange.end.toISOString()],

      [],

      ["Metric", "Value"],

      ...overviewStats.map((item) => [

        item.title,

        item.value

      ]),

      [],

      ["Incident Type", "Count"],

      ...incidentDistribution.map((item) => [

        item.label,

        eventDataAvailable
          ? item.value
          : "Unavailable"

      ]),

      [],

      ["Company Status", "Count"],

      ...companyStatus.map((item) => [

        item.label,

        showCount("companies", item.value)

      ]),

      [],

      ["Telemetry Metric", "Average"],

      ...telemetryStats.map((item) => [

        item.label,

        eventDataAvailable
          ? item.value
          : "Unavailable"

      ]),

      [],

      ["Date / Time", "Incident Count"],

      ...(
        eventDataAvailable

          ? trendData.map((item) => [
              item.label,
              item.count
            ])

          : [["Unavailable", "Unavailable"]]
      ),

      [],

      ["Undated Events", showCount(
        "fleetEvents",
        undatedEvents
      )],

      [],

      ["Unavailable Collections", unavailable.join(", ")]

    ];


    const csv = rows

      .map(
        (row) => row.map(escapeCSV).join(",")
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
      `activewatch-platform-analytics-${getDateKey(new Date())}.csv`;

    document.body.appendChild(link);

    link.click();

    document.body.removeChild(link);

    setTimeout(() => {

      URL.revokeObjectURL(url);

    }, 1000);

  };


  // ===================================================
  // STATUS CARD COMPONENT
  // ===================================================

  const renderStatusCard = (

    title,

    description,

    Icon,

    data,

    total,

    collectionName

  ) => {

    const available =

      !loading &&

      !unavailable.includes(collectionName);


    return (

      <div className="pa-card">

        <div className="pa-card-header">

          <div className="pa-card-heading">

            <div className="pa-card-icon">

              <Icon size={20} />

            </div>

            <div>

              <h2>{title}</h2>

              <p>{description}</p>

            </div>

          </div>

        </div>


        <div className="pa-status-body">

          <div className="pa-status-total">

            <span>Total Records</span>

            <strong>

              {available ? total : "—"}

            </strong>

          </div>


          <div className="pa-stacked-bar">

            {available && total > 0 &&

              data.map((item) => (

                <div
                  key={item.label}
                  title={`${item.label}: ${item.value}`}
                  style={{
                    width: `${(item.value / total) * 100}%`,
                    background: item.color
                  }}
                />

              ))

            }

          </div>


          <div className="pa-status-list">

            {data.map((item) => (

              <div
                className="pa-status-row"
                key={item.label}
              >

                <div className="pa-status-label">

                  <span
                    className="pa-color-dot"
                    style={{
                      background: item.color
                    }}
                  />

                  {item.label}

                </div>


                <div className="pa-status-value">

                  <strong>

                    {available
                      ? item.value
                      : "—"}

                  </strong>

                  <span>

                    {available

                      ? `${getPercentage(
                          item.value,
                          total
                        )}%`

                      : "—"}

                  </span>

                </div>

              </div>

            ))}

          </div>

        </div>

      </div>

    );

  };


  // ===================================================
  // PAGE INTERFACE
  // ===================================================

  return (

    <div className="pa-page">


      {/* =============================================
          PAGE HEADER
      ============================================= */}

      <div className="pa-page-header">

        <div className="pa-heading">

          <div className="pa-heading-icon">

            <BarChart3 size={28} />

          </div>

          <div>

            <span className="pa-eyebrow">

              SUPER ADMINISTRATION

            </span>

            <h1>Platform Analytics</h1>

            <p>

              Analyze platform activity,
              fleet safety and operational insights.

            </p>

          </div>

        </div>


        <div className="pa-header-actions">

          <button
            type="button"
            className="pa-secondary-btn"
            onClick={fetchAnalytics}
            disabled={loading}
          >

            <RefreshCw
              size={17}
              className={
                loading ? "pa-spinning" : ""
              }
            />

            Refresh

          </button>


          <button
            type="button"
            className="pa-primary-btn"
            onClick={exportReport}
            disabled={
              loading ||
              unavailable.length === 5
            }
          >

            <Download size={17} />

            Export Report

          </button>

        </div>

      </div>


      {/* =============================================
          ERROR MESSAGE
      ============================================= */}

      {errors.length > 0 && (

        <div
          className="pa-error-message"
          role="alert"
        >

          <AlertCircle size={21} />

          <div>

            <strong>

              Some analytics data is unavailable.

            </strong>

            {errors.map((error) => (

              <p key={error}>{error}</p>

            ))}

          </div>

        </div>

      )}


      {/* =============================================
          DATE RANGE FILTER
      ============================================= */}

      <div className="pa-filter-bar">

        <div className="pa-filter-info">

          <CalendarDays size={20} />

          <div>

            <strong>Reporting Period</strong>

            <span>

              {dateRange.start.toLocaleDateString("en-GB")}

              {" — "}

              {dateRange.end.toLocaleDateString("en-GB")}

            </span>

          </div>

        </div>


        <div className="pa-period-options">

          {[

            { value: "1", label: "Today" },

            { value: "7", label: "Last 7 Days" },

            { value: "30", label: "Last 30 Days" },

            { value: "90", label: "Last 90 Days" }

          ].map((option) => (

            <button
              type="button"
              key={option.value}
              className={
                period === option.value
                  ? "pa-period-btn active"
                  : "pa-period-btn"
              }
              aria-pressed={
                period === option.value
              }
              onClick={() =>
                setPeriod(option.value)
              }
            >

              {option.label}

            </button>

          ))}

        </div>

      </div>


      {/* =============================================
          OVERVIEW STATISTICS
      ============================================= */}

      <div className="pa-stats-grid">

        {overviewStats.map((stat) => {

          const Icon = stat.icon;

          return (

            <div
              className="pa-stat-card"
              key={stat.title}
            >

              <div
                className={`pa-stat-icon ${stat.color}`}
              >

                <Icon size={24} />

              </div>

              <div className="pa-stat-content">

                <span>{stat.title}</span>

                <h2>{stat.value}</h2>

                <p>{stat.description}</p>

              </div>

            </div>

          );

        })}

      </div>


      {/* =============================================
          INCIDENT CHARTS
      ============================================= */}

      <div className="pa-charts-grid">


        {/* INCIDENT TREND CHART */}

        <div className="pa-card">

          <div className="pa-card-header">

            <div className="pa-card-heading">

              <div className="pa-card-icon">

                <TrendingUp size={20} />

              </div>

              <div>

                <h2>Incident Trends</h2>

                <p>

                  Recorded safety events over time

                </p>

              </div>

            </div>

            <span className="pa-chart-tag">

              {period === "1"

                ? "Hourly"

                : period === "90"

                  ? "7-Day Groups"

                  : "Daily"}

            </span>

          </div>


          <div className="pa-trend-body">

            {!eventDataAvailable ? (

              <div className="pa-empty-state">

                <BarChart3 size={38} />

                <h3>

                  {loading

                    ? "Loading analytics..."

                    : "Incident data unavailable"}

                </h3>

              </div>

            ) : filteredEvents.length === 0 ? (

              <div className="pa-empty-state">

                <BarChart3 size={38} />

                <h3>No incidents in this period</h3>

                <p>

                  Select another reporting period.

                </p>

              </div>

            ) : (

              <>

                <div className="pa-chart-summary">

                  <span>Total Recorded Incidents</span>

                  <strong>

                    {filteredEvents.length}

                  </strong>

                </div>


                <div
                  className="pa-chart-area"
                  role="img"
                  aria-label="Bar chart of recorded incidents over time"
                >

                  <div className="pa-y-axis">

                    {[4, 3, 2, 1, 0].map((item) => (

                      <span key={item}>

                        {(chartMaximum / 4) * item}

                      </span>

                    ))}

                  </div>


                  <div className="pa-chart-main">

                    <div className="pa-chart-lines">

                      {[0, 1, 2, 3, 4].map((line) => (

                        <div key={line} />

                      ))}

                    </div>


                    <div className="pa-chart-bars">

                      {trendData.map((item, index) => (

                        <div
                          className="pa-bar-column"
                          key={index}
                          title={`${item.label}: ${item.count} incidents`}
                        >

                          <div className="pa-bar-track">

                            <div
                              className="pa-bar"
                              style={{
                                height: `${(item.count / chartMaximum) * 100}%`
                              }}
                            >

                              {item.count > 0 && (

                                <span className="pa-bar-tooltip">

                                  {item.count}

                                </span>

                              )}

                            </div>

                          </div>


                          <span className="pa-bar-label">

                            {

                              trendData.length <= 14 ||

                              index % 5 === 0

                                ? item.label

                                : ""

                            }

                          </span>

                        </div>

                      ))}

                    </div>

                  </div>

                </div>


                <div className="pa-chart-legend">

                  <span className="pa-legend-dot" />

                  Recorded Incidents

                </div>

              </>

            )}

          </div>

        </div>


        {/* INCIDENT DISTRIBUTION CHART */}

        <div className="pa-card">

          <div className="pa-card-header">

            <div className="pa-card-heading">

              <div className="pa-card-icon">

                <PieChart size={20} />

              </div>

              <div>

                <h2>Incident Distribution</h2>

                <p>Breakdown by incident type</p>

              </div>

            </div>

          </div>


          <div className="pa-distribution-body">

            <div
              className="pa-donut"
              style={{
                background: eventDataAvailable
                  ? donutBackground
                  : "#e8efed"
              }}
            >

              <div className="pa-donut-center">

                <strong>

                  {eventDataAvailable

                    ? filteredEvents.length

                    : "—"}

                </strong>

                <span>Total Incidents</span>

              </div>

            </div>


            <div className="pa-distribution-list">

              {incidentDistribution.map((item) => (

                <div
                  className="pa-distribution-row"
                  key={item.key}
                >

                  <div className="pa-distribution-label">

                    <span
                      className="pa-color-dot"
                      style={{
                        background: item.color
                      }}
                    />

                    <span>{item.label}</span>

                  </div>


                  <div className="pa-distribution-value">

                    <strong>

                      {eventDataAvailable
                        ? item.value
                        : "—"}

                    </strong>

                    <span>

                      {eventDataAvailable

                        ? `${getPercentage(
                            item.value,
                            filteredEvents.length
                          )}%`

                        : "—"}

                    </span>

                  </div>

                </div>

              ))}

            </div>

          </div>

        </div>

      </div>


      {/* =============================================
          COMPANY AND ADMIN STATUS
      ============================================= */}

      <div className="pa-status-grid">

        {renderStatusCard(

          "Company Status",

          "Registered company account status",

          Building2,

          companyStatus,

          companies.length,

          "companies"

        )}


        {renderStatusCard(

          "Administrator Status",

          "Company administrator account status",

          ShieldCheck,

          adminStatus,

          admins.length,

          "admins"

        )}

      </div>


      {/* =============================================
          TELEMETRY ANALYTICS
      ============================================= */}

      <div className="pa-section-title">

        <div>

          <h2>Vehicle Telemetry Analytics</h2>

          <p>

            Average measurements from recorded
            safety events.

          </p>

        </div>

        <Activity size={22} />

      </div>


      <div className="pa-telemetry-grid">

        {telemetryStats.map((item) => {

          const Icon = item.icon;

          return (

            <div
              className="pa-telemetry-card"
              key={item.label}
            >

              <div className="pa-telemetry-icon">

                <Icon size={24} />

              </div>

              <span>{item.label}</span>

              <strong>

                {eventDataAvailable

                  ? item.value

                  : "—"}

              </strong>

              <p>{item.description}</p>

            </div>

          );

        })}

      </div>


      {/* =============================================
          INCIDENT TYPE ANALYSIS
      ============================================= */}

      <div className="pa-card pa-incident-card">

        <div className="pa-card-header">

          <div className="pa-card-heading">

            <div className="pa-card-icon">

              <AlertTriangle size={20} />

            </div>

            <div>

              <h2>Safety Incident Analysis</h2>

              <p>

                Frequency of each recorded
                incident category

              </p>

            </div>

          </div>

        </div>


        <div className="pa-incident-analysis">

          {[...incidentDistribution]

            .sort((a, b) => b.value - a.value)

            .map((item) => {

              const Icon = item.icon;

              return (

                <div
                  className="pa-incident-row"
                  key={item.key}
                >

                  <div
                    className="pa-incident-icon"
                    style={{
                      color: item.color,
                      background: `${item.color}18`
                    }}
                  >

                    <Icon size={21} />

                  </div>


                  <div className="pa-incident-progress">

                    <div className="pa-incident-label">

                      <strong>{item.label}</strong>

                      <span>

                        {eventDataAvailable

                          ? `${item.value} incidents`

                          : "Unavailable"}

                      </span>

                    </div>


                    <div className="pa-progress-track">

                      <div
                        className="pa-progress-fill"
                        style={{
                          width: eventDataAvailable

                            ? `${getPercentage(
                                item.value,
                                filteredEvents.length
                              )}%`

                            : "0%",

                          background: item.color
                        }}
                      />

                    </div>

                  </div>


                  <strong className="pa-incident-percentage">

                    {eventDataAvailable

                      ? `${getPercentage(
                          item.value,
                          filteredEvents.length
                        )}%`

                      : "—"}

                  </strong>

                </div>

              );

            })}

        </div>

      </div>


      {/* =============================================
          DRIVER INCIDENT TABLE
      ============================================= */}

      <div className="pa-card pa-driver-card">

        <div className="pa-card-header">

          <div className="pa-card-heading">

            <div className="pa-card-icon">

              <Users size={20} />

            </div>

            <div>

              <h2>Driver Incident Overview</h2>

              <p>

                Drivers with the most recorded
                alerts in the selected period

              </p>

            </div>

          </div>

          <span className="pa-chart-tag">

            Top 5

          </span>

        </div>


        <div className="pa-table-responsive">

          <table className="pa-table">

            <thead>

              <tr>

                <th>Rank</th>

                <th>Driver</th>

                <th>Drowsiness</th>

                <th>Collision</th>

                <th>Tailgating</th>

                <th>Other</th>

                <th>Total Incidents</th>

              </tr>

            </thead>


            <tbody>

              {!eventDataAvailable ||

                topDrivers.length === 0 ? (

                <tr>

                  <td colSpan={7}>

                    <div className="pa-empty-state">

                      <Users size={36} />

                      <h3>

                        {loading

                          ? "Loading driver analytics..."

                          : !eventDataAvailable

                            ? "Driver incident data unavailable"

                            : "No driver incidents available"}

                      </h3>

                      <p>

                        Driver statistics require
                        incident records with driver IDs.

                      </p>

                    </div>

                  </td>

                </tr>

              ) : (

                topDrivers.map((driver, index) => (

                  <tr key={driver.uid}>

                    <td>

                      <span className="pa-rank">

                        {String(index + 1).padStart(2, "0")}

                      </span>

                    </td>


                    <td>

                      <div className="pa-driver-cell">

                        <div className="pa-driver-avatar">

                          <UserRound size={19} />

                        </div>

                        <div>

                          <strong>{driver.name}</strong>

                          <span title={driver.uid}>

                            {driver.uid.slice(0, 15)}

                            {driver.uid.length > 15
                              ? "..."
                              : ""}

                          </span>

                        </div>

                      </div>

                    </td>


                    <td>

                      <span className="pa-count orange">

                        {driver.drowsiness}

                      </span>

                    </td>


                    <td>

                      <span className="pa-count red">

                        {driver.collision}

                      </span>

                    </td>


                    <td>

                      <span className="pa-count blue">

                        {driver.tailgating}

                      </span>

                    </td>


                    <td>

                      <span className="pa-count teal">

                        {driver.other}

                      </span>

                    </td>


                    <td>

                      <strong className="pa-total-count">

                        {driver.total}

                      </strong>

                    </td>

                  </tr>

                ))

              )}

            </tbody>

          </table>

        </div>

      </div>


      {/* =============================================
          INFORMATION NOTICE
      ============================================= */}

      <div className="pa-information-box">

        <AlertCircle size={20} />

        <div>

          <strong>About Platform Analytics</strong>

          <p>

            Analytics are calculated from available
            Firebase records. Company, driver and
            administrator totals represent current
            records, while incident statistics follow
            the selected reporting period.

          </p>

          <p>

            Telemetry averages represent recorded
            incident measurements, not continuous
            driving performance. Incident counts alone
            do not determine driver safety or risk.

          </p>

          {eventDataAvailable && undatedEvents > 0 && (

            <p>

              {undatedEvents} incident records without
              valid dates were excluded from
              date-based analytics.

            </p>

          )}

        </div>

      </div>


      {/* =============================================
          PAGE FOOTER
      ============================================= */}

      <div className="pa-page-footer">

        <span>

          ActiveWatch Platform Analytics

        </span>

        <div>

          {loading ? (

            <RefreshCw
              size={15}
              className="pa-spinning"
            />

          ) : errors.length > 0 ? (

            <AlertCircle size={15} />

          ) : (

            <CheckCircle2 size={15} />

          )}

          {loading

            ? "Loading Firebase data..."

            : errors.length > 0

              ? "Some data is unavailable"

              : lastRefresh

                ? `Last refreshed: ${lastRefresh.toLocaleTimeString()}`

                : "Not refreshed"}

        </div>

      </div>

    </div>

  );

}
