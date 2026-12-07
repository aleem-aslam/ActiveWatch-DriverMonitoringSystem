import React, { useEffect, useState } from "react";

import {
  Settings as SettingsIcon,
  UserRound,
  Building2,
  ShieldCheck,
  LockKeyhole,
  Bell,
  Mail,
  CalendarDays,
  Clock,
  Save,
  RefreshCw,
  Eye,
  EyeOff,
  LogOut,
  CheckCircle2,
  AlertCircle,
  Monitor,
  Fingerprint,
  KeyRound,
  Info,
  ChevronRight,
  X
} from "lucide-react";

import {
  onAuthStateChanged,
  updateProfile,
  updatePassword,
  EmailAuthProvider,
  reauthenticateWithCredential,
  sendPasswordResetEmail,
  signOut
} from "firebase/auth";

import { doc, getDoc } from "firebase/firestore";

import { useNavigate } from "react-router-dom";

import { auth, db } from "../firebase";

import "./Settings.css";

// =====================================================
// DEFAULT PREFERENCES
// =====================================================

const DEFAULT_PREFERENCES = {
  dateFormat: "DD/MM/YYYY",
  timeFormat: "12",
  reportPeriod: "7",
  emailNotifications: false,
  incidentNotifications: true
};

// =====================================================
// SETTINGS NAVIGATION
// =====================================================

const TABS = [
  {
    id: "profile",
    label: "My Profile",
    description: "Personal information",
    icon: UserRound
  },
  {
    id: "company",
    label: "Company Information",
    description: "Organization details",
    icon: Building2
  },
  {
    id: "security",
    label: "Account Security",
    description: "Password and security",
    icon: ShieldCheck
  },
  {
    id: "preferences",
    label: "Preferences",
    description: "Dashboard preferences",
    icon: Monitor
  },
  {
    id: "notifications",
    label: "Notifications",
    description: "Notification preferences",
    icon: Bell
  },
  {
    id: "session",
    label: "Account & Session",
    description: "Account and login details",
    icon: Fingerprint
  }
];

// =====================================================
// HELPER FUNCTIONS
// =====================================================

function formatDate(value) {
  if (!value) return "Not available";

  try {
    const date =
      typeof value.toDate === "function"
        ? value.toDate()
        : new Date(value);

    if (Number.isNaN(date.getTime())) {
      return "Not available";
    }

    return date.toLocaleString();
  } catch {
    return "Not available";
  }
}

function getInitials(name) {
  return String(name || "Company Admin")
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word.charAt(0).toUpperCase())
    .join("");
}

function getPreferencesKey(uid, companyId) {
  return `activewatch_settings_${uid}_${companyId}`;
}

function readPreferences(uid, companyId) {
  try {
    const stored = localStorage.getItem(
      getPreferencesKey(uid, companyId)
    );

    if (!stored) {
      return { ...DEFAULT_PREFERENCES };
    }

    const data = JSON.parse(stored);

    return {
      dateFormat: [
        "DD/MM/YYYY",
        "MM/DD/YYYY",
        "YYYY-MM-DD"
      ].includes(data.dateFormat)
        ? data.dateFormat
        : DEFAULT_PREFERENCES.dateFormat,

      timeFormat: ["12", "24"].includes(data.timeFormat)
        ? data.timeFormat
        : DEFAULT_PREFERENCES.timeFormat,

      reportPeriod: ["7", "30", "90"].includes(
        data.reportPeriod
      )
        ? data.reportPeriod
        : DEFAULT_PREFERENCES.reportPeriod,

      emailNotifications:
        typeof data.emailNotifications === "boolean"
          ? data.emailNotifications
          : DEFAULT_PREFERENCES.emailNotifications,

      incidentNotifications:
        typeof data.incidentNotifications === "boolean"
          ? data.incidentNotifications
          : DEFAULT_PREFERENCES.incidentNotifications
    };
  } catch {
    return { ...DEFAULT_PREFERENCES };
  }
}

function getErrorMessage(error) {
  switch (error?.code) {
    case "auth/wrong-password":
    case "auth/invalid-credential":
      return "Your current password is incorrect.";

    case "auth/weak-password":
      return "Please choose a stronger password.";

    case "auth/requires-recent-login":
      return "Please sign in again before changing your password.";

    case "auth/too-many-requests":
      return "Too many attempts. Please try again later.";

    case "auth/network-request-failed":
      return "Network error. Check your internet connection.";

    case "permission-denied":
      return "You do not have permission to access this information.";

    default:
      return error?.message || "Something went wrong.";
  }
}

// =====================================================
// REUSABLE COMPONENTS
// =====================================================

function SectionHeader({ icon: Icon, title, description }) {
  return (
    <div className="cst-section-header">
      <div className="cst-section-icon">
        <Icon size={22} strokeWidth={1.8} />
      </div>

      <div>
        <h2>{title}</h2>
        <p>{description}</p>
      </div>
    </div>
  );
}

function InfoItem({ label, value, icon: Icon }) {
  return (
    <div className="cst-info-item">
      <div className="cst-info-icon">
        <Icon size={18} />
      </div>

      <div className="cst-info-content">
        <span>{label}</span>
        <strong>{value || "Not available"}</strong>
      </div>
    </div>
  );
}

function ReadOnlyField({ label, value, icon: Icon }) {
  return (
    <div className="cst-field">
      <label>{label}</label>

      <div className="cst-readonly-input">
        <Icon size={16} />
        <span>{value || "Not available"}</span>
        <LockKeyhole size={14} />
      </div>
    </div>
  );
}

function PasswordField({
  id,
  label,
  value,
  onChange,
  autoComplete,
  disabled
}) {
  const [visible, setVisible] = useState(false);

  return (
    <div className="cst-field">
      <label htmlFor={id}>{label}</label>

      <div className="cst-password-wrapper">
        <input
          id={id}
          type={visible ? "text" : "password"}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={`Enter ${label.toLowerCase()}`}
          autoComplete={autoComplete}
          disabled={disabled}
          required
        />

        <button
          type="button"
          className="cst-password-toggle"
          onClick={() => setVisible(!visible)}
          aria-label={
            visible ? "Hide password" : "Show password"
          }
        >
          {visible
            ? <EyeOff size={18} />
            : <Eye size={18} />
          }
        </button>
      </div>
    </div>
  );
}

function Notice({ children }) {
  return (
    <div className="cst-information">
      <Info size={18} />
      <p>{children}</p>
    </div>
  );
}

function ToggleSetting({
  icon: Icon,
  title,
  description,
  checked,
  onChange
}) {
  return (
    <div className="cst-toggle-row">
      <div className="cst-toggle-icon">
        <Icon size={21} />
      </div>

      <div className="cst-toggle-text">
        <h3>{title}</h3>
        <p>{description}</p>
      </div>

      <button
        type="button"
        role="switch"
        aria-label={title}
        aria-checked={checked}
        className={`cst-switch ${
          checked ? "cst-switch-active" : ""
        }`}
        onClick={() => onChange(!checked)}
      >
        <span />
      </button>
    </div>
  );
}

// =====================================================
// MAIN SETTINGS COMPONENT
// =====================================================

export default function Settings() {
  const navigate = useNavigate();

  // ACCOUNT DATA

  const [user, setUser] = useState(null);
  const [admin, setAdmin] = useState(null);
  const [company, setCompany] = useState(null);

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);

  // SETTINGS TAB

  const [activeTab, setActiveTab] = useState("profile");

  // PROFILE

  const [accountName, setAccountName] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [profileSaving, setProfileSaving] = useState(false);

  // PASSWORD

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passwordSaving, setPasswordSaving] = useState(false);
  const [resetSending, setResetSending] = useState(false);

  // PREFERENCES

  const [preferences, setPreferences] = useState({
    ...DEFAULT_PREFERENCES
  });

  // MESSAGES

  const [message, setMessage] = useState(null);

  // SIGN OUT

  const [showLogoutModal, setShowLogoutModal] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  const busy =
    profileSaving ||
    passwordSaving ||
    resetSending ||
    loggingOut;

  function showMessage(type, text) {
    setMessage({ type, text });
  }

  function clearPasswords() {
    setCurrentPassword("");
    setNewPassword("");
    setConfirmPassword("");
  }

  // =====================================================
  // LOAD ADMINISTRATOR AND COMPANY
  // =====================================================

  useEffect(() => {
    let disposed = false;
    let generation = 0;

    const unsubscribe = onAuthStateChanged(
      auth,
      async (currentUser) => {
        const requestId = ++generation;

        const isCurrent = () =>
          !disposed && requestId === generation;

        setLoading(true);
        setLoadError("");
        setMessage(null);

        setUser(null);
        setAdmin(null);
        setCompany(null);
        setAccountName("");
        setDisplayName("");

        clearPasswords();

        if (!currentUser) {
          setLoading(false);

          navigate("/company/login", {
            replace: true
          });

          return;
        }

        try {
          const adminSnapshot = await getDoc(
            doc(db, "admins", currentUser.uid)
          );

          if (!isCurrent()) return;

          if (!adminSnapshot.exists()) {
            throw new Error(
              "Administrator account was not found."
            );
          }

          const adminData = adminSnapshot.data();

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

          const companySnapshot = await getDoc(
            doc(db, "companies", adminData.companyId)
          );

          if (!isCurrent()) return;

          if (!companySnapshot.exists()) {
            throw new Error("Company account was not found.");
          }

          const companyData = companySnapshot.data();

          if (companyData.active !== true) {
            throw new Error(
              "Your company account is currently inactive."
            );
          }

          const name =
            currentUser.displayName ||
            adminData.name ||
            "Company Admin";

          setUser(currentUser);

          setAdmin({
            ...adminData,
            uid: currentUser.uid
          });

          setCompany({
            ...companyData,
            documentId: companySnapshot.id
          });

          setAccountName(name);
          setDisplayName(name);

          setPreferences(
            readPreferences(
              currentUser.uid,
              adminData.companyId
            )
          );
        } catch (error) {
          if (!isCurrent()) return;

          console.error("Settings load error:", error);

          setLoadError(getErrorMessage(error));
        } finally {
          if (isCurrent()) {
            setLoading(false);
          }
        }
      }
    );

    return () => {
      disposed = true;
      generation++;
      unsubscribe();
    };
  }, [navigate, refreshKey]);

  // =====================================================
  // AUTO DISMISS SUCCESS MESSAGE
  // =====================================================

  useEffect(() => {
    if (message?.type !== "success") return;

    const timer = setTimeout(() => {
      setMessage(null);
    }, 6000);

    return () => clearTimeout(timer);
  }, [message]);

  // =====================================================
  // CLOSE LOGOUT MODAL
  // =====================================================

  useEffect(() => {
    if (!showLogoutModal) return;

    const handleKeyDown = (event) => {
      if (event.key === "Escape" && !loggingOut) {
        setShowLogoutModal(false);
      }
    };

    window.addEventListener("keydown", handleKeyDown);

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [showLogoutModal, loggingOut]);

  // =====================================================
  // VERIFY CURRENT ACCOUNT
  // =====================================================

  function getCurrentAccount() {
    const currentUser = auth.currentUser;

    if (
      !currentUser ||
      !user ||
      currentUser.uid !== user.uid
    ) {
      throw new Error(
        "Your session has changed. Please sign in again."
      );
    }

    return currentUser;
  }

  // =====================================================
  // UPDATE PROFILE
  // =====================================================

  const handleSaveProfile = async (event) => {
    event.preventDefault();
    setMessage(null);

    const name = displayName.trim();

    if (name.length < 2 || name.length > 80) {
      showMessage(
        "error",
        "Please enter a valid name between 2 and 80 characters."
      );

      return;
    }

    setProfileSaving(true);

    try {
      const currentUser = getCurrentAccount();

      await updateProfile(currentUser, {
        displayName: name
      });

      if (auth.currentUser?.uid !== currentUser.uid) {
        return;
      }

      setAccountName(name);
      setDisplayName(name);

      showMessage(
        "success",
        "Your profile has been updated successfully."
      );
    } catch (error) {
      console.error("Profile update error:", error);

      showMessage("error", getErrorMessage(error));
    } finally {
      setProfileSaving(false);
    }
  };

  // =====================================================
  // CHANGE PASSWORD
  // =====================================================

  const handleChangePassword = async (event) => {
    event.preventDefault();
    setMessage(null);

    if (
      !currentPassword ||
      !newPassword ||
      !confirmPassword
    ) {
      showMessage(
        "error",
        "Please complete all password fields."
      );

      return;
    }

    if (newPassword.length < 8) {
      showMessage(
        "error",
        "New password must contain at least 8 characters."
      );

      return;
    }

    if (newPassword !== confirmPassword) {
      showMessage(
        "error",
        "New password and confirmation do not match."
      );

      return;
    }

    if (newPassword === currentPassword) {
      showMessage(
        "error",
        "New password must be different from your current password."
      );

      return;
    }

    setPasswordSaving(true);

    try {
      const currentUser = getCurrentAccount();

      if (!currentUser.email) {
        throw new Error(
          "No email address is associated with this account."
        );
      }

      const credential = EmailAuthProvider.credential(
        currentUser.email,
        currentPassword
      );

      await reauthenticateWithCredential(
        currentUser,
        credential
      );

      if (auth.currentUser?.uid !== currentUser.uid) {
        throw new Error("Your session has changed.");
      }

      await updatePassword(
        currentUser,
        newPassword
      );

      clearPasswords();

      showMessage(
        "success",
        "Your password has been changed successfully."
      );
    } catch (error) {
      console.error("Password change error:", error);

      showMessage("error", getErrorMessage(error));
    } finally {
      setPasswordSaving(false);
    }
  };

  // =====================================================
  // SEND PASSWORD RESET EMAIL
  // =====================================================

  const handlePasswordReset = async () => {
    setMessage(null);
    setResetSending(true);

    try {
      const currentUser = getCurrentAccount();

      if (!currentUser.email) {
        throw new Error(
          "No email address is associated with your account."
        );
      }

      await sendPasswordResetEmail(
        auth,
        currentUser.email
      );

      showMessage(
        "success",
        "Password reset email sent. Please check your inbox."
      );
    } catch (error) {
      console.error("Password reset error:", error);

      showMessage("error", getErrorMessage(error));
    } finally {
      setResetSending(false);
    }
  };

  // =====================================================
  // DASHBOARD PREFERENCES
  // =====================================================

  const updatePreference = (key, value) => {
    setPreferences((previous) => ({
      ...previous,
      [key]: value
    }));
  };

  const handleSavePreferences = (event) => {
    event.preventDefault();
    setMessage(null);

    try {
      const currentUser = getCurrentAccount();

      localStorage.setItem(
        getPreferencesKey(
          currentUser.uid,
          admin.companyId
        ),
        JSON.stringify(preferences)
      );

      showMessage(
        "success",
        "Your preferences have been saved on this browser."
      );
    } catch (error) {
      showMessage("error", getErrorMessage(error));
    }
  };

  const handleResetPreferences = () => {
    setPreferences({
      ...DEFAULT_PREFERENCES
    });

    showMessage(
      "success",
      "Default values restored. Click Save Preferences to save them."
    );
  };

  // =====================================================
  // SIGN OUT
  // =====================================================

  const handleLogout = async () => {
    setLoggingOut(true);
    setMessage(null);

    try {
      await signOut(auth);

      setShowLogoutModal(false);

      navigate("/company/login", {
        replace: true
      });
    } catch (error) {
      setShowLogoutModal(false);

      showMessage("error", getErrorMessage(error));
    } finally {
      setLoggingOut(false);
    }
  };

  // =====================================================
  // LOADING STATE
  // =====================================================

  if (loading) {
    return (
      <div className="cst-page">
        <div className="cst-state-card">
          <RefreshCw
            size={36}
            className="cst-spinner"
          />

          <h3>Loading Settings</h3>

          <p>
            Retrieving your administrator and company information.
          </p>
        </div>
      </div>
    );
  }

  // =====================================================
  // ERROR STATE
  // =====================================================

  if (loadError || !user || !admin || !company) {
    return (
      <div className="cst-page">
        <div className="cst-state-card cst-error-state">
          <AlertCircle size={36} />

          <h3>Unable to Load Settings</h3>

          <p>
            {loadError || "Account information is unavailable."}
          </p>

          <button
            className="cst-primary-button"
            onClick={() =>
              setRefreshKey((value) => value + 1)
            }
          >
            <RefreshCw size={16} />
            Try Again
          </button>

          <button
            className="cst-secondary-button"
            onClick={handleLogout}
            disabled={loggingOut}
          >
            <LogOut size={16} />
            {loggingOut ? "Signing Out..." : "Sign Out"}
          </button>

          {message && (
            <p role="alert">{message.text}</p>
          )}
        </div>
      </div>
    );
  }

  // =====================================================
  // MAIN INTERFACE
  // =====================================================

  return (
    <div className="cst-page">

      {/* PAGE HEADER */}

      <div className="cst-page-header">
        <div>
          <div className="cst-eyebrow">
            <SettingsIcon size={15} />
            ACCOUNT MANAGEMENT
          </div>

          <h1>Settings</h1>

          <p>
            Manage your administrator profile, company
            information and account preferences.
          </p>
        </div>

        <button
          className="cst-secondary-button"
          disabled={busy}
          onClick={() =>
            setRefreshKey((value) => value + 1)
          }
        >
          <RefreshCw size={16} />
          Refresh
        </button>
      </div>

      {/* PROFILE BANNER */}

      <div className="cst-profile-banner">
        <div className="cst-profile-identity">
          <div className="cst-avatar">
            {getInitials(accountName)}
          </div>

          <div className="cst-profile-text">
            <h2>{accountName}</h2>
            <p>{user.email}</p>

            <div className="cst-profile-tags">
              <span className="cst-role-badge">
                <ShieldCheck size={14} />
                Company Admin
              </span>

              <span className="cst-active-badge">
                <span className="cst-status-dot" />
                Active Account
              </span>
            </div>
          </div>
        </div>

        <div className="cst-banner-company">
          <div className="cst-banner-company-icon">
            <Building2 size={24} />
          </div>

          <div>
            <span>Organization</span>
            <strong>{company.name || "Company"}</strong>
          </div>
        </div>
      </div>

      {/* SUCCESS AND ERROR MESSAGE */}

      {message && (
        <div
          className={`cst-message cst-message-${message.type}`}
          role={message.type === "error" ? "alert" : "status"}
        >
          {message.type === "success"
            ? <CheckCircle2 size={20} />
            : <AlertCircle size={20} />
          }

          <span>{message.text}</span>

          <button
            type="button"
            onClick={() => setMessage(null)}
            aria-label="Dismiss message"
          >
            <X size={17} />
          </button>
        </div>
      )}

      {/* SETTINGS LAYOUT */}

      <div className="cst-layout">

        {/* SETTINGS NAVIGATION */}

        <aside className="cst-navigation">
          <div className="cst-navigation-title">
            SETTINGS
          </div>

          {TABS.map((tab) => {
            const Icon = tab.icon;

            return (
              <button
                key={tab.id}
                type="button"
                className={`cst-nav-item ${
                  activeTab === tab.id
                    ? "cst-nav-active"
                    : ""
                }`}
                aria-current={
                  activeTab === tab.id ? "page" : undefined
                }
                disabled={busy}
                onClick={() => {
                  setActiveTab(tab.id);
                  setMessage(null);
                  clearPasswords();
                }}
              >
                <div className="cst-nav-icon">
                  <Icon size={20} strokeWidth={1.8} />
                </div>

                <div className="cst-nav-text">
                  <strong>{tab.label}</strong>
                  <span>{tab.description}</span>
                </div>

                <ChevronRight
                  size={15}
                  className="cst-nav-arrow"
                />
              </button>
            );
          })}

          <div className="cst-nav-divider" />

          <button
            type="button"
            className="cst-nav-logout"
            disabled={busy}
            onClick={() => setShowLogoutModal(true)}
          >
            <LogOut size={19} />
            Sign Out
          </button>
        </aside>

        {/* SETTINGS CONTENT */}

        <main className="cst-content">

          {/* =========================================
              MY PROFILE
          ========================================= */}

          {activeTab === "profile" && (
            <section className="cst-panel">

              <SectionHeader
                icon={UserRound}
                title="My Profile"
                description="Manage your personal account information."
              />

              <div className="cst-profile-preview">
                <div className="cst-large-avatar">
                  {getInitials(displayName || accountName)}
                </div>

                <div>
                  <h3>{accountName}</h3>
                  <p>Company Administrator</p>
                </div>
              </div>

              <form onSubmit={handleSaveProfile}>
                <div className="cst-form-grid">

                  <div className="cst-field">
                    <label htmlFor="cst-name">
                      Display Name
                    </label>

                    <input
                      id="cst-name"
                      type="text"
                      value={displayName}
                      onChange={(e) =>
                        setDisplayName(e.target.value)
                      }
                      placeholder="Enter your full name"
                      maxLength={80}
                      disabled={profileSaving}
                      required
                    />
                  </div>

                  <ReadOnlyField
                    label="Email Address"
                    value={user.email}
                    icon={Mail}
                  />

                  <ReadOnlyField
                    label="Account Role"
                    value="Company Administrator"
                    icon={ShieldCheck}
                  />

                  <ReadOnlyField
                    label="Assigned Company"
                    value={company.name}
                    icon={Building2}
                  />

                </div>

                <Notice>
                  Your company assignment and administrative
                  permissions are managed by the Super Admin.
                  Display name changes update your Firebase
                  Authentication profile.
                </Notice>

                <div className="cst-form-footer">
                  <button
                    type="submit"
                    className="cst-primary-button"
                    disabled={profileSaving}
                  >
                    {profileSaving
                      ? <RefreshCw
                          size={17}
                          className="cst-spinner"
                        />
                      : <Save size={17} />
                    }

                    {profileSaving
                      ? "Saving Changes..."
                      : "Save Changes"
                    }
                  </button>
                </div>
              </form>
            </section>
          )}

          {/* =========================================
              COMPANY INFORMATION
          ========================================= */}

          {activeTab === "company" && (
            <section className="cst-panel">

              <SectionHeader
                icon={Building2}
                title="Company Information"
                description="View your registered organization details."
              />

              <div className="cst-company-card">
                <div className="cst-company-logo">
                  <Building2 size={34} />
                </div>

                <div>
                  <h3>{company.name}</h3>
                  <p>ActiveWatch Fleet Organization</p>

                  <span className="cst-active-badge">
                    <span className="cst-status-dot" />
                    Active Company
                  </span>
                </div>
              </div>

              <div className="cst-info-grid">

                <InfoItem
                  icon={Building2}
                  label="Company Name"
                  value={company.name}
                />

                <InfoItem
                  icon={Fingerprint}
                  label="Company ID"
                  value={company.documentId}
                />

                <InfoItem
                  icon={CalendarDays}
                  label="Registration Date"
                  value={formatDate(company.createdAt)}
                />

                <InfoItem
                  icon={ShieldCheck}
                  label="Company Status"
                  value={company.active ? "Active" : "Inactive"}
                />

                <InfoItem
                  icon={UserRound}
                  label="Administrator"
                  value={accountName}
                />

                <InfoItem
                  icon={Mail}
                  label="Administrator Email"
                  value={user.email}
                />

              </div>

              <Notice>
                Company registration details are read-only.
                Contact the Super Admin if your organization
                information needs to be updated.
              </Notice>

            </section>
          )}

          {/* =========================================
              ACCOUNT SECURITY
          ========================================= */}

          {activeTab === "security" && (
            <>
              <section className="cst-panel">

                <SectionHeader
                  icon={LockKeyhole}
                  title="Change Password"
                  description="Update your administrator account password."
                />

                <form onSubmit={handleChangePassword}>
                  <div className="cst-security-form">

                    <PasswordField
                      id="cst-current-password"
                      label="Current Password"
                      value={currentPassword}
                      onChange={setCurrentPassword}
                      autoComplete="current-password"
                      disabled={passwordSaving}
                    />

                    <PasswordField
                      id="cst-new-password"
                      label="New Password"
                      value={newPassword}
                      onChange={setNewPassword}
                      autoComplete="new-password"
                      disabled={passwordSaving}
                    />

                    <PasswordField
                      id="cst-confirm-password"
                      label="Confirm New Password"
                      value={confirmPassword}
                      onChange={setConfirmPassword}
                      autoComplete="new-password"
                      disabled={passwordSaving}
                    />

                  </div>

                  <div className="cst-password-requirements">
                    <h4>Password Requirements</h4>

                    <div
                      className={
                        newPassword.length >= 8
                          ? "cst-requirement-valid"
                          : ""
                      }
                    >
                      <CheckCircle2 size={15} />
                      At least 8 characters
                    </div>

                    <div
                      className={
                        newPassword &&
                        newPassword !== currentPassword
                          ? "cst-requirement-valid"
                          : ""
                      }
                    >
                      <CheckCircle2 size={15} />
                      Different from current password
                    </div>

                    <div
                      className={
                        newPassword &&
                        newPassword === confirmPassword
                          ? "cst-requirement-valid"
                          : ""
                      }
                    >
                      <CheckCircle2 size={15} />
                      Password confirmation matches
                    </div>
                  </div>

                  <div className="cst-form-footer">
                    <button
                      type="submit"
                      className="cst-primary-button"
                      disabled={busy}
                    >
                      <KeyRound size={17} />

                      {passwordSaving
                        ? "Updating Password..."
                        : "Update Password"
                      }
                    </button>
                  </div>
                </form>

              </section>

              <section className="cst-panel">

                <SectionHeader
                  icon={Mail}
                  title="Password Recovery"
                  description="Request a password reset link through your registered email."
                />

                <div className="cst-action-row">
                  <div>
                    <h3>Reset Password via Email</h3>

                    <p>
                      A password reset link will be sent to
                      {" "}{user.email}.
                    </p>
                  </div>

                  <button
                    className="cst-secondary-button"
                    onClick={handlePasswordReset}
                    disabled={busy}
                  >
                    <Mail size={16} />

                    {resetSending
                      ? "Sending..."
                      : "Send Reset Email"
                    }
                  </button>
                </div>

              </section>
            </>
          )}

          {/* =========================================
              DASHBOARD PREFERENCES
          ========================================= */}

          {activeTab === "preferences" && (
            <section className="cst-panel">

              <SectionHeader
                icon={Monitor}
                title="Dashboard Preferences"
                description="Configure your preferred dashboard display options."
              />

              <form onSubmit={handleSavePreferences}>

                <div className="cst-form-grid">

                  <div className="cst-field">
                    <label htmlFor="cst-language">
                      Interface Language
                    </label>

                    <select id="cst-language" disabled>
                      <option>English</option>
                    </select>
                  </div>

                  <div className="cst-field">
                    <label htmlFor="cst-theme">
                      Dashboard Theme
                    </label>

                    <select id="cst-theme" disabled>
                      <option>Light — ActiveWatch Teal</option>
                    </select>
                  </div>

                  <div className="cst-field">
                    <label htmlFor="cst-date-format">
                      Preferred Date Format
                    </label>

                    <select
                      id="cst-date-format"
                      value={preferences.dateFormat}
                      onChange={(e) =>
                        updatePreference(
                          "dateFormat",
                          e.target.value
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

                  <div className="cst-field">
                    <label htmlFor="cst-time-format">
                      Preferred Time Format
                    </label>

                    <select
                      id="cst-time-format"
                      value={preferences.timeFormat}
                      onChange={(e) =>
                        updatePreference(
                          "timeFormat",
                          e.target.value
                        )
                      }
                    >
                      <option value="12">
                        12 Hour (AM / PM)
                      </option>

                      <option value="24">
                        24 Hour
                      </option>
                    </select>
                  </div>

                  <div className="cst-field">
                    <label htmlFor="cst-report-period">
                      Preferred Reporting Period
                    </label>

                    <select
                      id="cst-report-period"
                      value={preferences.reportPeriod}
                      onChange={(e) =>
                        updatePreference(
                          "reportPeriod",
                          e.target.value
                        )
                      }
                    >
                      <option value="7">Last 7 Days</option>
                      <option value="30">Last 30 Days</option>
                      <option value="90">Last 90 Days</option>
                    </select>
                  </div>

                </div>

                <Notice>
                  Preferences are saved locally in this browser.
                  Other dashboard pages must be connected to these
                  settings before their display and reporting
                  defaults change automatically.
                </Notice>

                <div className="cst-form-footer cst-footer-between">

                  <button
                    type="button"
                    className="cst-secondary-button"
                    onClick={handleResetPreferences}
                  >
                    <RefreshCw size={16} />
                    Restore Defaults
                  </button>

                  <button
                    type="submit"
                    className="cst-primary-button"
                  >
                    <Save size={17} />
                    Save Preferences
                  </button>

                </div>

              </form>
            </section>
          )}

          {/* =========================================
              NOTIFICATION PREFERENCES
          ========================================= */}

          {activeTab === "notifications" && (
            <section className="cst-panel">

              <SectionHeader
                icon={Bell}
                title="Notification Preferences"
                description="Manage your preferred notification options."
              />

              <form onSubmit={handleSavePreferences}>

                <div className="cst-toggle-list">

                  <ToggleSetting
                    icon={Mail}
                    title="Email Notifications"
                    description="Preference for receiving company safety updates through email."
                    checked={preferences.emailNotifications}
                    onChange={(value) =>
                      updatePreference(
                        "emailNotifications",
                        value
                      )
                    }
                  />

                  <ToggleSetting
                    icon={AlertCircle}
                    title="Safety Incident Notifications"
                    description="Preference for receiving notifications about driver safety incidents."
                    checked={preferences.incidentNotifications}
                    onChange={(value) =>
                      updatePreference(
                        "incidentNotifications",
                        value
                      )
                    }
                  />

                </div>

                <Notice>
                  Notification preferences are saved locally.
                  Automatic email and incident notification
                  delivery requires a separate notification service.
                </Notice>

                <div className="cst-form-footer">
                  <button
                    type="submit"
                    className="cst-primary-button"
                  >
                    <Save size={17} />
                    Save Preferences
                  </button>
                </div>

              </form>
            </section>
          )}

          {/* =========================================
              ACCOUNT AND SESSION
          ========================================= */}

          {activeTab === "session" && (
            <>
              <section className="cst-panel">

                <SectionHeader
                  icon={Fingerprint}
                  title="Account Overview"
                  description="View your authentication and account details."
                />

                <div className="cst-info-grid">

                  <InfoItem
                    icon={Fingerprint}
                    label="Administrator UID"
                    value={user.uid}
                  />

                  <InfoItem
                    icon={Mail}
                    label="Registered Email"
                    value={user.email}
                  />

                  <InfoItem
                    icon={ShieldCheck}
                    label="Account Type"
                    value="Company Administrator"
                  />

                  <InfoItem
                    icon={CheckCircle2}
                    label="Email Verification"
                    value={
                      user.emailVerified
                        ? "Verified"
                        : "Not verified"
                    }
                  />

                  <InfoItem
                    icon={CalendarDays}
                    label="Account Created"
                    value={formatDate(
                      user.metadata?.creationTime
                    )}
                  />

                  <InfoItem
                    icon={Clock}
                    label="Last Sign In"
                    value={formatDate(
                      user.metadata?.lastSignInTime
                    )}
                  />

                  <InfoItem
                    icon={Building2}
                    label="Assigned Organization"
                    value={company.name}
                  />

                  <InfoItem
                    icon={ShieldCheck}
                    label="Administrator Status"
                    value={admin.active ? "Active" : "Inactive"}
                  />

                </div>
              </section>

              <section className="cst-panel">

                <SectionHeader
                  icon={Monitor}
                  title="Current Session"
                  description="Manage your current dashboard login session."
                />

                <div className="cst-session-card">
                  <div className="cst-session-icon">
                    <Monitor size={25} />
                  </div>

                  <div className="cst-session-text">
                    <h3>Current Browser Session</h3>

                    <p>Signed in as {user.email}</p>

                    <span className="cst-active-badge">
                      <span className="cst-status-dot" />
                      Current Session
                    </span>
                  </div>
                </div>

                <div className="cst-action-row">
                  <div>
                    <h3>Sign Out of ActiveWatch</h3>

                    <p>
                      End your current session and return
                      to the company login page.
                    </p>
                  </div>

                  <button
                    className="cst-danger-button"
                    onClick={() =>
                      setShowLogoutModal(true)
                    }
                  >
                    <LogOut size={17} />
                    Sign Out
                  </button>
                </div>

              </section>
            </>
          )}

        </main>
      </div>

      {/* PAGE FOOTER */}

      <div className="cst-page-footer">
        <div>
          <ShieldCheck size={15} />
          ActiveWatch DMS — Company Administration
        </div>

        <span>
          Company ID: {company.documentId}
        </span>
      </div>

      {/* LOGOUT CONFIRMATION MODAL */}

      {showLogoutModal && (
        <div
          className="cst-modal-overlay"
          onClick={() => {
            if (!loggingOut) {
              setShowLogoutModal(false);
            }
          }}
        >
          <div
            className="cst-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="cst-logout-title"
            onClick={(event) => event.stopPropagation()}
          >
            <button
              type="button"
              className="cst-modal-close"
              disabled={loggingOut}
              onClick={() => setShowLogoutModal(false)}
              aria-label="Close confirmation"
            >
              <X size={20} />
            </button>

            <div className="cst-modal-icon">
              <LogOut size={29} />
            </div>

            <h2 id="cst-logout-title">
              Confirm Sign Out
            </h2>

            <p>
              Are you sure you want to sign out of
              your ActiveWatch company dashboard?
            </p>

            <div className="cst-modal-actions">

              <button
                className="cst-secondary-button"
                disabled={loggingOut}
                onClick={() => setShowLogoutModal(false)}
              >
                Cancel
              </button>

              <button
                className="cst-danger-button"
                disabled={loggingOut}
                onClick={handleLogout}
              >
                <LogOut size={16} />

                {loggingOut
                  ? "Signing Out..."
                  : "Sign Out"
                }
              </button>

            </div>
          </div>
        </div>
      )}

    </div>
  );
}