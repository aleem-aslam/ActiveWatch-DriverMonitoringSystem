
import React, { useEffect, useState } from "react";

import {
  Settings,
  Globe,
  ShieldCheck,
  Bell,
  Monitor,
  Database,
  Server,
  UserRound,
  Mail,
  LockKeyhole,
  RefreshCw,
  Save,
  RotateCcw,
  CheckCircle2,
  AlertCircle,
  Info,
  Building2,
  Users,
  Truck,
  Activity,
  Smartphone,
  ChevronRight,
  Clock,
  Code2,
  Cloud,
  KeyRound
} from "lucide-react";

import {
  onAuthStateChanged,
  sendPasswordResetEmail
} from "firebase/auth";

import {
  collection,
  getDocsFromServer,
  query,
  limit
} from "firebase/firestore";

import { auth, db } from "../firebase";

import "./PlatformSettings.css";


// =====================================================
// DEFAULT SETTINGS
// =====================================================

const STORAGE_KEY = "activewatch_platform_preferences";

const DEFAULT_SETTINGS = {

  platformName: "ActiveWatch DMS",

  organizationName: "ActiveWatch",

  timezone: "Asia/Karachi",

  dateFormat: "DD/MM/YYYY",

  language: "en",

  rowsPerPage: "10",

  refreshInterval: "30",

  incidentNotifications: true,

  drowsinessNotifications: true,

  collisionNotifications: true,

  tailgatingNotifications: true,

  systemNotifications: true,

  emailNotifications: false

};


// =====================================================
// DATABASE COLLECTIONS
// =====================================================

const DATABASE_COLLECTIONS = [

  {
    name: "companies",
    label: "Companies",
    icon: Building2,
    description: "Registered company records"
  },

  {
    name: "admins",
    label: "Administrators",
    icon: ShieldCheck,
    description: "Administrative accounts"
  },

  {
    name: "users",
    label: "Users",
    icon: UserRound,
    description: "Application user records"
  },

  {
    name: "fleetDrivers",
    label: "Fleet Drivers",
    icon: Users,
    description: "Registered driver records"
  },

  {
    name: "fleetVehicles",
    label: "Fleet Vehicles",
    icon: Truck,
    description: "Fleet vehicle records"
  },

  {
    name: "fleetEvents",
    label: "Fleet Events",
    icon: Activity,
    description: "Recorded safety incidents"
  },

  {
    name: "driverAssignments",
    label: "Driver Assignments",
    icon: Smartphone,
    description: "Driver assignment records"
  }

];


// =====================================================
// LOAD LOCAL PREFERENCES
// =====================================================

function loadSettings() {

  try {

    const saved = localStorage.getItem(STORAGE_KEY);

    if (saved) {

      return {
        ...DEFAULT_SETTINGS,
        ...JSON.parse(saved)
      };

    }

  } catch (error) {

    console.error(
      "Unable to load preferences:",
      error
    );

  }

  return { ...DEFAULT_SETTINGS };

}


// =====================================================
// REUSABLE TOGGLE COMPONENT
// =====================================================

function Toggle({
  checked,
  onChange,
  label
}) {

  return (

    <button
      type="button"
      role="switch"
      aria-label={label}
      aria-checked={checked}
      className={
        checked
          ? "ps-toggle active"
          : "ps-toggle"
      }
      onClick={() => onChange(!checked)}
    >

      <span className="ps-toggle-thumb" />

    </button>

  );

}


// =====================================================
// REUSABLE SETTINGS CARD
// =====================================================

function SettingsCard({
  icon: Icon,
  title,
  description,
  children
}) {

  return (

    <section className="ps-card">

      <div className="ps-card-header">

        <div className="ps-card-icon">

          <Icon size={21} />

        </div>

        <div>

          <h2>{title}</h2>

          <p>{description}</p>

        </div>

      </div>

      <div className="ps-card-body">

        {children}

      </div>

    </section>

  );

}


// =====================================================
// MAIN COMPONENT
// =====================================================

export default function PlatformSettings() {

  const [settings, setSettings] =
    useState(loadSettings);

  const [savedSettings, setSavedSettings] =
    useState(() => JSON.stringify(settings));

  const [activeTab, setActiveTab] =
    useState("general");

  const [currentUser, setCurrentUser] =
    useState(auth.currentUser);

  const [databaseStatus, setDatabaseStatus] =
    useState({});

  const [checkingDatabase, setCheckingDatabase] =
    useState(false);

  const [lastChecked, setLastChecked] =
    useState(null);

  const [sendingReset, setSendingReset] =
    useState(false);

  const [showResetModal, setShowResetModal] =
    useState(false);

  const [message, setMessage] =
    useState(null);


  const hasChanges =

    JSON.stringify(settings) !== savedSettings;


  // ===================================================
  // AUTHENTICATION LISTENER
  // ===================================================

  useEffect(() => {

    const unsubscribe = onAuthStateChanged(
      auth,
      (user) => setCurrentUser(user)
    );

    return unsubscribe;

  }, []);


  // ===================================================
  // MESSAGE AUTO DISMISS
  // ===================================================

  useEffect(() => {

    if (!message) return;

    const timer = setTimeout(() => {

      setMessage(null);

    }, 6000);

    return () => clearTimeout(timer);

  }, [message]);


  // ===================================================
  // CLOSE MODAL WITH ESCAPE
  // ===================================================

  useEffect(() => {

    if (!showResetModal) return;

    const handleKeyDown = (event) => {

      if (event.key === "Escape") {

        setShowResetModal(false);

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

  }, [showResetModal]);


  // ===================================================
  // UPDATE SETTINGS
  // ===================================================

  const updateSetting = (key, value) => {

    setSettings((previous) => ({

      ...previous,

      [key]: value

    }));

  };


  // ===================================================
  // SAVE LOCAL PREFERENCES
  // ===================================================

  const saveSettings = () => {

    if (!settings.platformName.trim()) {

      setMessage({

        type: "error",

        text: "Platform name cannot be empty."

      });

      setActiveTab("general");

      return;

    }

    if (!settings.organizationName.trim()) {

      setMessage({

        type: "error",

        text: "Organization name cannot be empty."

      });

      setActiveTab("general");

      return;

    }

    try {

      const updatedSettings = {

        ...settings,

        platformName:
          settings.platformName.trim(),

        organizationName:
          settings.organizationName.trim()

      };

      localStorage.setItem(

        STORAGE_KEY,

        JSON.stringify(updatedSettings)

      );

      setSettings(updatedSettings);

      setSavedSettings(
        JSON.stringify(updatedSettings)
      );

      setMessage({

        type: "success",

        text: "Dashboard preferences saved on this browser."

      });

    } catch (error) {

      console.error(error);

      setMessage({

        type: "error",

        text: "Unable to save dashboard preferences."

      });

    }

  };


  // ===================================================
  // RESET SETTINGS
  // ===================================================

  const resetSettings = () => {

    try {

      localStorage.removeItem(STORAGE_KEY);

      setSettings({ ...DEFAULT_SETTINGS });

      setSavedSettings(
        JSON.stringify(DEFAULT_SETTINGS)
      );

      setShowResetModal(false);

      setMessage({

        type: "success",

        text: "Default preferences restored successfully."

      });

    } catch (error) {

      console.error(error);

      setMessage({

        type: "error",

        text: "Unable to reset preferences."

      });

    }

  };


  // ===================================================
  // CHECK FIREBASE DATABASE
  // ===================================================

  const checkDatabase = async () => {

    setCheckingDatabase(true);

    setDatabaseStatus({});

    try {

      const results = await Promise.allSettled(

        DATABASE_COLLECTIONS.map((item) =>

          getDocsFromServer(

            query(

              collection(db, item.name),

              limit(1)

            )

          )

        )

      );

      const statuses = {};

      results.forEach((result, index) => {

        const collectionName =
          DATABASE_COLLECTIONS[index].name;

        if (result.status === "fulfilled") {

          statuses[collectionName] = {

            status: result.value.empty
              ? "empty"
              : "available",

            message: result.value.empty

              ? "No readable records returned"

              : "Read successful"

          };

        } else {

          statuses[collectionName] = {

            status: "error",

            message:

              result.reason?.code ===
              "permission-denied"

                ? "Permission denied"

                : result.reason?.code ===
                  "unavailable"

                  ? "Server unavailable"

                  : "Read failed"

          };

        }

      });

      setDatabaseStatus(statuses);

      setLastChecked(new Date());

    } catch (error) {

      console.error(
        "Database check failed:",
        error
      );

      setMessage({

        type: "error",

        text: "Unable to complete database check."

      });

    } finally {

      setCheckingDatabase(false);

    }

  };


  // ===================================================
  // SEND PASSWORD RESET EMAIL
  // ===================================================

  const handlePasswordReset = async () => {

    if (!auth.currentUser?.email) {

      setMessage({

        type: "error",

        text: "No authenticated email account found."

      });

      return;

    }

    setSendingReset(true);

    try {

      await sendPasswordResetEmail(

        auth,

        auth.currentUser.email

      );

      setMessage({

        type: "success",

        text: "Password reset request sent. Please check your email."

      });

    } catch (error) {

      console.error(
        "Password reset error:",
        error
      );

      setMessage({

        type: "error",

        text:

          error.code === "auth/too-many-requests"

            ? "Too many requests. Please try again later."

            : "Unable to send password reset email."

      });

    } finally {

      setSendingReset(false);

    }

  };


  // ===================================================
  // SETTINGS NAVIGATION
  // ===================================================

  const tabs = [

    {
      id: "general",
      label: "General Settings",
      icon: Globe,
      description: "Platform information"
    },

    {
      id: "preferences",
      label: "Dashboard Preferences",
      icon: Monitor,
      description: "Display preferences"
    },

    {
      id: "notifications",
      label: "Notifications",
      icon: Bell,
      description: "Alert preferences"
    },

    {
      id: "security",
      label: "Account & Security",
      icon: ShieldCheck,
      description: "Administrator security"
    },

    {
      id: "database",
      label: "Database Status",
      icon: Database,
      description: "Firebase diagnostics"
    },

    {
      id: "system",
      label: "System Information",
      icon: Server,
      description: "Application details"
    }

  ];


  // ===================================================
  // NOTIFICATION OPTIONS
  // ===================================================

  const notificationOptions = [

    {
      key: "incidentNotifications",
      title: "Safety Incident Notifications",
      description: "Preference for general safety event alerts."
    },

    {
      key: "drowsinessNotifications",
      title: "Driver Drowsiness Alerts",
      description: "Preference for driver fatigue and drowsiness alerts."
    },

    {
      key: "collisionNotifications",
      title: "Forward Collision Warnings",
      description: "Preference for potential collision alerts."
    },

    {
      key: "tailgatingNotifications",
      title: "Tailgating Alerts",
      description: "Preference for unsafe following distance alerts."
    },

    {
      key: "systemNotifications",
      title: "System Notifications",
      description: "Preference for platform and service updates."
    },

    {
      key: "emailNotifications",
      title: "Email Notifications",
      description: "Preference for receiving notifications by email."
    }

  ];


  const successfulChecks = Object.values(
    databaseStatus
  ).filter(

    (item) =>

      item.status === "available" ||

      item.status === "empty"

  ).length;


  // ===================================================
  // PAGE INTERFACE
  // ===================================================

  return (

    <div className="ps-page">


      {/* =============================================
          PAGE HEADER
      ============================================= */}

      <div className="ps-page-header">

        <div className="ps-heading">

          <div className="ps-heading-icon">

            <Settings size={28} />

          </div>

          <div>

            <span className="ps-eyebrow">

              SUPER ADMINISTRATION

            </span>

            <h1>Platform Settings</h1>

            <p>

              Manage platform preferences,
              account security and system information.

            </p>

          </div>

        </div>


        <div className="ps-header-actions">

          <button
            type="button"
            className="ps-secondary-btn"
            onClick={() => setShowResetModal(true)}
          >

            <RotateCcw size={17} />

            Reset Defaults

          </button>


          <button
            type="button"
            className="ps-primary-btn"
            onClick={saveSettings}
            disabled={!hasChanges}
          >

            <Save size={17} />

            Save Changes

          </button>

        </div>

      </div>


      {/* =============================================
          SUCCESS / ERROR MESSAGE
      ============================================= */}

      {message && (

        <div
          className={`ps-message ${message.type}`}
          role={
            message.type === "error"
              ? "alert"
              : "status"
          }
        >

          {message.type === "success" ? (

            <CheckCircle2 size={21} />

          ) : (

            <AlertCircle size={21} />

          )}

          <span>{message.text}</span>

          <button
            type="button"
            aria-label="Dismiss message"
            onClick={() => setMessage(null)}
          >

            ×

          </button>

        </div>

      )}


      {/* =============================================
          UNSAVED CHANGES
      ============================================= */}

      {hasChanges && (

        <div className="ps-unsaved-notice">

          <AlertCircle size={17} />

          You have unsaved preference changes.

        </div>

      )}


      {/* =============================================
          SETTINGS LAYOUT
      ============================================= */}

      <div className="ps-layout">


        {/* SETTINGS NAVIGATION */}

        <aside className="ps-navigation">

          <div className="ps-navigation-header">

            <h3>Settings</h3>

            <p>Manage your platform</p>

          </div>


          <div className="ps-navigation-items">

            {tabs.map((tab) => {

              const Icon = tab.icon;

              return (

                <button
                  type="button"
                  key={tab.id}
                  className={
                    activeTab === tab.id

                      ? "ps-nav-item active"

                      : "ps-nav-item"
                  }
                  aria-current={
                    activeTab === tab.id
                      ? "page"
                      : undefined
                  }
                  onClick={() =>
                    setActiveTab(tab.id)
                  }
                >

                  <div className="ps-nav-icon">

                    <Icon size={20} />

                  </div>

                  <div className="ps-nav-text">

                    <strong>{tab.label}</strong>

                    <span>{tab.description}</span>

                  </div>

                  <ChevronRight
                    size={16}
                    className="ps-nav-arrow"
                  />

                </button>

              );

            })}

          </div>


          <div className="ps-navigation-footer">

            <ShieldCheck size={20} />

            <div>

              <strong>Super Admin</strong>

              <span>Platform administration</span>

            </div>

          </div>

        </aside>


        {/* SETTINGS CONTENT */}

        <main className="ps-content">


          {/* =========================================
              GENERAL SETTINGS
          ========================================= */}

          {activeTab === "general" && (

            <>

              <SettingsCard
                icon={Globe}
                title="General Settings"
                description="Manage platform information and regional preferences."
              >

                <div className="ps-form-grid">

                  <div className="ps-form-group">

                    <label htmlFor="ps-platform-name">

                      Platform Name

                    </label>

                    <input
                      id="ps-platform-name"
                      type="text"
                      maxLength={80}
                      value={settings.platformName}
                      onChange={(event) =>

                        updateSetting(
                          "platformName",
                          event.target.value
                        )

                      }
                    />

                    <small>

                      Preferred platform display name.

                    </small>

                  </div>


                  <div className="ps-form-group">

                    <label htmlFor="ps-organization">

                      Organization Name

                    </label>

                    <input
                      id="ps-organization"
                      type="text"
                      maxLength={100}
                      value={settings.organizationName}
                      onChange={(event) =>

                        updateSetting(
                          "organizationName",
                          event.target.value
                        )

                      }
                    />

                    <small>

                      Organization display preference.

                    </small>

                  </div>


                  <div className="ps-form-group">

                    <label htmlFor="ps-timezone">

                      Time Zone

                    </label>

                    <select
                      id="ps-timezone"
                      value={settings.timezone}
                      onChange={(event) =>

                        updateSetting(
                          "timezone",
                          event.target.value
                        )

                      }
                    >

                      <option value="Asia/Karachi">

                        Pakistan (UTC+05:00)

                      </option>

                      <option value="UTC">

                        Coordinated Universal Time

                      </option>

                      <option value="Asia/Dubai">

                        Dubai (UTC+04:00)

                      </option>

                      <option value="Europe/London">

                        London

                      </option>

                      <option value="America/New_York">

                        New York

                      </option>

                    </select>

                  </div>


                  <div className="ps-form-group">

                    <label htmlFor="ps-date-format">

                      Date Format

                    </label>

                    <select
                      id="ps-date-format"
                      value={settings.dateFormat}
                      onChange={(event) =>

                        updateSetting(
                          "dateFormat",
                          event.target.value
                        )

                      }
                    >

                      <option value="DD/MM/YYYY">

                        DD/MM/YYYY

                      </option>

                      <option value="MM/DD/YYYY">

                        MM/DD/YYYY

                      </option>

                      <option value="YYYY-MM-DD">

                        YYYY-MM-DD

                      </option>

                    </select>

                  </div>


                  <div className="ps-form-group">

                    <label htmlFor="ps-language">

                      Language

                    </label>

                    <select
                      id="ps-language"
                      value={settings.language}
                      disabled
                    >

                      <option value="en">

                        English

                      </option>

                    </select>

                    <small>

                      English is currently supported.

                    </small>

                  </div>

                </div>

              </SettingsCard>


              <div className="ps-information-box">

                <Info size={20} />

                <div>

                  <strong>Local Preferences</strong>

                  <p>

                    These preferences are saved in this
                    browser. Applying them across other
                    dashboard pages requires additional
                    integration.

                  </p>

                </div>

              </div>

            </>

          )}


          {/* =========================================
              DASHBOARD PREFERENCES
          ========================================= */}

          {activeTab === "preferences" && (

            <>

              <SettingsCard
                icon={Monitor}
                title="Dashboard Preferences"
                description="Configure preferred dashboard display options."
              >

                <div className="ps-form-grid">

                  <div className="ps-form-group">

                    <label htmlFor="ps-rows">

                      Default Rows Per Page

                    </label>

                    <select
                      id="ps-rows"
                      value={settings.rowsPerPage}
                      onChange={(event) =>

                        updateSetting(
                          "rowsPerPage",
                          event.target.value
                        )

                      }
                    >

                      <option value="10">10 Records</option>

                      <option value="25">25 Records</option>

                      <option value="50">50 Records</option>

                      <option value="100">100 Records</option>

                    </select>

                    <small>

                      Preferred table pagination size.

                    </small>

                  </div>


                  <div className="ps-form-group">

                    <label htmlFor="ps-refresh">

                      Preferred Refresh Interval

                    </label>

                    <select
                      id="ps-refresh"
                      value={settings.refreshInterval}
                      onChange={(event) =>

                        updateSetting(
                          "refreshInterval",
                          event.target.value
                        )

                      }
                    >

                      <option value="15">15 Seconds</option>

                      <option value="30">30 Seconds</option>

                      <option value="60">1 Minute</option>

                      <option value="120">2 Minutes</option>

                      <option value="0">Manual Refresh</option>

                    </select>

                    <small>

                      Stored preference for future
                      automatic refresh integration.

                    </small>

                  </div>

                </div>

              </SettingsCard>


              <SettingsCard
                icon={Monitor}
                title="Appearance"
                description="Current platform appearance."
              >

                <div className="ps-theme-card">

                  <div className="ps-theme-preview">

                    <div className="ps-preview-header" />

                    <div className="ps-preview-sidebar" />

                    <div className="ps-preview-content">

                      <div />

                      <div />

                      <div />

                      <div />

                    </div>

                  </div>

                  <div className="ps-theme-description">

                    <div>

                      <strong>ActiveWatch Light</strong>

                      <p>Professional teal and white theme</p>

                    </div>

                    <CheckCircle2 size={22} />

                  </div>

                </div>

              </SettingsCard>


              <div className="ps-information-box">

                <Info size={20} />

                <div>

                  <strong>Display Integration</strong>

                  <p>

                    Pagination and refresh preferences
                    are stored locally. Existing dashboard
                    pages are not automatically modified.

                  </p>

                </div>

              </div>

            </>

          )}


          {/* =========================================
              NOTIFICATION SETTINGS
          ========================================= */}

          {activeTab === "notifications" && (

            <>

              <SettingsCard
                icon={Bell}
                title="Notification Preferences"
                description="Choose your preferred safety and system alerts."
              >

                <div className="ps-setting-list">

                  {notificationOptions.map((item) => (

                    <div
                      className="ps-setting-row"
                      key={item.key}
                    >

                      <div className="ps-setting-text">

                        <h3>{item.title}</h3>

                        <p>{item.description}</p>

                      </div>


                      <Toggle
                        label={item.title}
                        checked={settings[item.key]}
                        onChange={(value) =>

                          updateSetting(
                            item.key,
                            value
                          )

                        }
                      />

                    </div>

                  ))}

                </div>

              </SettingsCard>


              <div className="ps-information-box">

                <Info size={20} />

                <div>

                  <strong>Notification Integration</strong>

                  <p>

                    These switches save notification
                    preferences only. Email delivery,
                    push notifications and alert filtering
                    require separate implementation.

                  </p>

                  <p>

                    These settings do not disable
                    driver safety alerts or ESP32
                    haptic feedback in the mobile application.

                  </p>

                </div>

              </div>

            </>

          )}


          {/* =========================================
              ACCOUNT AND SECURITY
          ========================================= */}

          {activeTab === "security" && (

            <>

              <SettingsCard
                icon={UserRound}
                title="Administrator Account"
                description="Information about the authenticated account."
              >

                <div className="ps-account-profile">

                  <div className="ps-account-avatar">

                    {currentUser?.photoURL ? (

                      <img
                        src={currentUser.photoURL}
                        alt="Administrator profile"
                        referrerPolicy="no-referrer"
                      />

                    ) : (

                      <UserRound size={35} />

                    )}

                  </div>


                  <div className="ps-account-details">

                    <h3>

                      {currentUser?.displayName ||
                        "Super Administrator"}

                    </h3>

                    <p>

                      {currentUser?.email ||
                        "Not authenticated"}

                    </p>

                    <span className="ps-role-badge">

                      <ShieldCheck size={14} />

                      Super Admin Area

                    </span>

                  </div>

                </div>


                <div className="ps-account-grid">

                  <div className="ps-account-item">

                    <span>

                      <Mail size={15} />

                      Email Address

                    </span>

                    <strong>

                      {currentUser?.email || "N/A"}

                    </strong>

                  </div>


                  <div className="ps-account-item">

                    <span>

                      <KeyRound size={15} />

                      User UID

                    </span>

                    <strong className="ps-uid">

                      {currentUser?.uid || "N/A"}

                    </strong>

                  </div>


                  <div className="ps-account-item">

                    <span>

                      <ShieldCheck size={15} />

                      Email Verification

                    </span>

                    <strong>

                      {!currentUser

                        ? "Unavailable"

                        : currentUser.emailVerified

                          ? "Verified"

                          : "Not Verified"}

                    </strong>

                  </div>


                  <div className="ps-account-item">

                    <span>

                      <Clock size={15} />

                      Last Sign In

                    </span>

                    <strong>

                      {currentUser?.metadata?.lastSignInTime

                        ? new Date(

                            currentUser.metadata.lastSignInTime

                          ).toLocaleString()

                        : "N/A"}

                    </strong>

                  </div>

                </div>

              </SettingsCard>


              <SettingsCard
                icon={LockKeyhole}
                title="Account Security"
                description="Manage authentication and password recovery."
              >

                <div className="ps-security-row">

                  <div className="ps-security-icon">

                    <LockKeyhole size={23} />

                  </div>

                  <div className="ps-security-text">

                    <h3>Reset Password</h3>

                    <p>

                      Send a password reset email
                      to your authenticated account.

                    </p>

                  </div>

                  <button
                    type="button"
                    className="ps-secondary-btn"
                    onClick={handlePasswordReset}
                    disabled={
                      sendingReset ||
                      !currentUser?.email
                    }
                  >

                    {sendingReset

                      ? "Sending..."

                      : "Send Reset Email"}

                  </button>

                </div>


                <div className="ps-security-row">

                  <div className="ps-security-icon">

                    <ShieldCheck size={23} />

                  </div>

                  <div className="ps-security-text">

                    <h3>Authentication Provider</h3>

                    <p>

                      Firebase Authentication

                    </p>

                  </div>

                  <span className="ps-status-badge available">

                    <CheckCircle2 size={14} />

                    {currentUser
                      ? "Signed In"
                      : "Not Signed In"}

                  </span>

                </div>

              </SettingsCard>

            </>

          )}


          {/* =========================================
              DATABASE STATUS
          ========================================= */}

          {activeTab === "database" && (

            <>

              <SettingsCard
                icon={Database}
                title="Firebase Database Status"
                description="Check read access to existing Firestore collections."
              >

                <div className="ps-database-summary">

                  <div className="ps-database-icon">

                    <Cloud size={29} />

                  </div>

                  <div className="ps-database-details">

                    <h3>Cloud Firestore</h3>

                    <p>

                      Project: {db.app.options.projectId ||
                        "Unavailable"}

                    </p>

                    <span>

                      {lastChecked

                        ? `${successfulChecks} of ${DATABASE_COLLECTIONS.length} read checks successful`

                        : "Connection not checked yet"}

                    </span>

                  </div>

                  <button
                    type="button"
                    className="ps-primary-btn"
                    onClick={checkDatabase}
                    disabled={checkingDatabase}
                  >

                    <RefreshCw
                      size={17}
                      className={
                        checkingDatabase
                          ? "ps-spinning"
                          : ""
                      }
                    />

                    {checkingDatabase

                      ? "Checking..."

                      : "Check Connection"}

                  </button>

                </div>


                <div className="ps-collection-list">

                  {DATABASE_COLLECTIONS.map((item) => {

                    const Icon = item.icon;

                    const status =
                      databaseStatus[item.name];

                    return (

                      <div
                        className="ps-collection-row"
                        key={item.name}
                      >

                        <div className="ps-collection-icon">

                          <Icon size={21} />

                        </div>


                        <div className="ps-collection-info">

                          <h3>{item.label}</h3>

                          <code>{item.name}</code>

                          <p>{item.description}</p>

                        </div>


                        <div className="ps-collection-status">

                          {checkingDatabase ? (

                            <span className="ps-status-badge pending">

                              Checking...

                            </span>

                          ) : !status ? (

                            <span className="ps-status-badge pending">

                              Not Checked

                            </span>

                          ) : (

                            <>

                              <span
                                className={
                                  `ps-status-badge ${status.status}`
                                }
                              >

                                {status.status === "available"

                                  ? "Readable"

                                  : status.status === "empty"

                                    ? "No Records"

                                    : "Read Failed"}

                              </span>

                              <small>

                                {status.message}

                              </small>

                            </>

                          )}

                        </div>

                      </div>

                    );

                  })}

                </div>


                {lastChecked && (

                  <div className="ps-last-checked">

                    <Clock size={15} />

                    Last checked: {lastChecked.toLocaleString()}

                  </div>

                )}

              </SettingsCard>


              <div className="ps-information-box">

                <Info size={20} />

                <div>

                  <strong>Read-Only Diagnostics</strong>

                  <p>

                    This check requests at most one
                    document from each collection.
                    It does not create, modify or delete
                    database records.

                  </p>

                  <p>

                    An empty result does not confirm
                    whether a collection exists.
                    A successful read also does not
                    verify all security rules or write permissions.

                  </p>

                </div>

              </div>

            </>

          )}


          {/* =========================================
              SYSTEM INFORMATION
          ========================================= */}

          {activeTab === "system" && (

            <>

              <SettingsCard
                icon={Server}
                title="System Information"
                description="ActiveWatch platform technology and application details."
              >

                <div className="ps-system-brand">

                  <div className="ps-system-logo">

                    <ShieldCheck size={40} />

                  </div>

                  <div>

                    <h2>ActiveWatch DMS</h2>

                    <p>

                      Driver Monitoring and Fleet Management

                    </p>

                    <span className="ps-role-badge">

                      Super Admin Dashboard

                    </span>

                  </div>

                </div>


                <div className="ps-system-list">

                  {[

                    ["Application", "ActiveWatch DMS"],

                    ["Dashboard Type", "Web Application"],

                    ["Frontend Framework", "React.js"],

                    ["Build Tool", "Vite"],

                    ["Database", "Cloud Firestore"],

                    ["Authentication", "Firebase Authentication"],

                    ["Firebase Project", db.app.options.projectId || "Unavailable"],

                    ["Mobile Application", "React Native"],

                    ["Driver Monitoring", "Edge AI / Computer Vision"],

                    ["Hardware Communication", "Bluetooth Low Energy (BLE)"],

                    ["Haptic Alert Controller", "ESP32"],

                    ["Preference Storage", "Browser Local Storage"]

                  ].map(([label, value]) => (

                    <div
                      className="ps-system-row"
                      key={label}
                    >

                      <span>{label}</span>

                      <strong>{value}</strong>

                    </div>

                  ))}

                </div>

              </SettingsCard>


              <SettingsCard
                icon={Code2}
                title="Platform Architecture"
                description="Core components of the ActiveWatch system."
              >

                <div className="ps-architecture-grid">

                  <div className="ps-architecture-card">

                    <Smartphone size={27} />

                    <h3>Mobile Application</h3>

                    <p>

                      Driver monitoring, road detection
                      and local safety alerts.

                    </p>

                  </div>


                  <div className="ps-architecture-card">

                    <Cloud size={27} />

                    <h3>Cloud Services</h3>

                    <p>

                      Firebase authentication and
                      fleet data storage.

                    </p>

                  </div>


                  <div className="ps-architecture-card">

                    <Monitor size={27} />

                    <h3>Web Dashboard</h3>

                    <p>

                      Company administration,
                      fleet monitoring and analytics.

                    </p>

                  </div>


                  <div className="ps-architecture-card">

                    <Activity size={27} />

                    <h3>Hardware Alerts</h3>

                    <p>

                      ESP32-based haptic seat cushion
                      with BLE communication.

                    </p>

                  </div>

                </div>

              </SettingsCard>

            </>

          )}


          {/* CONTENT FOOTER */}

          <div className="ps-content-footer">

            <span>

              <ShieldCheck size={16} />

              ActiveWatch Platform Administration

            </span>

            <span>

              {hasChanges

                ? "Unsaved changes"

                : "No unsaved preference changes"}

            </span>

          </div>

        </main>

      </div>


      {/* =============================================
          RESET CONFIRMATION MODAL
      ============================================= */}

      {showResetModal && (

        <div
          className="ps-modal-backdrop"
          onClick={() => setShowResetModal(false)}
        >

          <div
            className="ps-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="ps-reset-title"
            onClick={(event) => event.stopPropagation()}
          >

            <div className="ps-modal-icon">

              <RotateCcw size={28} />

            </div>

            <h2 id="ps-reset-title">

              Reset Preferences?

            </h2>

            <p>

              This will restore all locally saved
              dashboard preferences to their default
              values.

            </p>

            <p>

              Your Firebase records, administrator
              account and fleet data will not be affected.

            </p>

            <div className="ps-modal-actions">

              <button
                type="button"
                className="ps-secondary-btn"
                autoFocus
                onClick={() => setShowResetModal(false)}
              >

                Cancel

              </button>

              <button
                type="button"
                className="ps-primary-btn"
                onClick={resetSettings}
              >

                Reset Defaults

              </button>

            </div>

          </div>

        </div>

      )}

    </div>

  );

}
