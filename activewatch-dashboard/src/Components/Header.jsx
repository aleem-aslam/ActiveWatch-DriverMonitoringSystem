
import React, { useEffect, useState } from "react";

import { NavLink, useNavigate } from "react-router-dom";

import {
  ShieldCheck,
  UserRound,
  ChevronDown,
  Pencil,
  LockKeyhole,
  LogOut,
  Building2,
  Mail,
  X,
  Eye,
  EyeOff,
  Save,
  LoaderCircle,
  AlertCircle,
  CheckCircle2
} from "lucide-react";

import {
  onAuthStateChanged,
  updateProfile,
  updatePassword,
  EmailAuthProvider,
  reauthenticateWithCredential,
  signOut
} from "firebase/auth";

import { doc, getDoc } from "firebase/firestore";

import { auth, db } from "../firebase";

import "./Header.css";


// =====================================================
// COMPANY ADMIN HEADER
// =====================================================

function Header() {
  const navigate = useNavigate();

  const [user, setUser] = useState(auth.currentUser);
  const [adminData, setAdminData] = useState(null);
  const [companyData, setCompanyData] = useState(null);

  const [profileName, setProfileName] = useState("");
  const [photoURL, setPhotoURL] = useState("");
  const [imageError, setImageError] = useState(false);

  const [loadingAccount, setLoadingAccount] = useState(true);
  const [accountError, setAccountError] = useState("");

  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [modal, setModal] = useState(null);

  const [draftName, setDraftName] = useState("");
  const [draftPhoto, setDraftPhoto] = useState("");

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const [showPasswords, setShowPasswords] = useState(false);

  const [loading, setLoading] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const displayName =
    profileName ||
    adminData?.name ||
    "Company Admin";

  const companyName =
    companyData?.name ||
    (loadingAccount
      ? "Loading company..."
      : "Company unavailable");


  // ===================================================
  // LOAD ADMINISTRATOR AND COMPANY INFORMATION
  // ===================================================

  useEffect(() => {
    let mounted = true;
    let requestId = 0;

    const unsubscribe = onAuthStateChanged(
      auth,
      async (currentUser) => {
        const currentRequest = ++requestId;

        const isCurrent = () =>
          mounted && currentRequest === requestId;

        if (!isCurrent()) return;

        setUser(currentUser);
        setAdminData(null);
        setCompanyData(null);
        setAccountError("");
        setLoadingAccount(true);

        setProfileName(currentUser?.displayName || "");
        setPhotoURL(currentUser?.photoURL || "");
        setImageError(false);

        if (!currentUser) {
          setLoadingAccount(false);
          return;
        }

        try {
          const adminRef = doc(
            db,
            "admins",
            currentUser.uid
          );

          const adminSnap = await getDoc(adminRef);

          if (!isCurrent()) return;

          if (!adminSnap.exists()) {
            throw new Error(
              "Administrator record not found."
            );
          }

          const data = adminSnap.data();

          if (
            data.role !== "admin" ||
            data.accountType !== "company_admin" ||
            data.active !== true ||
            !data.companyId
          ) {
            throw new Error(
              "Company administrator access unavailable."
            );
          }

          setAdminData(data);

          setProfileName(
            currentUser.displayName ||
            data.name ||
            "Company Admin"
          );

          // Load assigned company only.

          const companyRef = doc(
            db,
            "companies",
            data.companyId
          );

          const companySnap = await getDoc(companyRef);

          if (!isCurrent()) return;

          if (companySnap.exists()) {
            setCompanyData({
              ...companySnap.data(),
              documentId: companySnap.id
            });
          } else {
            setAccountError(
              "Assigned company record not found."
            );
          }

        } catch (err) {
          if (!isCurrent()) return;

          console.error(
            "Company header loading error:",
            err
          );

          setAccountError(
            "Unable to load administrator or company information."
          );

        } finally {
          if (isCurrent()) {
            setLoadingAccount(false);
          }
        }
      }
    );

    return () => {
      mounted = false;
      unsubscribe();
    };
  }, []);


  // ===================================================
  // OPEN PROFILE MODAL
  // ===================================================

  const openModal = (type) => {
    setDropdownOpen(false);
    setError("");
    setSuccess("");

    setDraftName(displayName);
    setDraftPhoto(photoURL);

    setCurrentPassword("");
    setNewPassword("");
    setConfirmPassword("");

    setShowPasswords(false);
    setModal(type);
  };


  // ===================================================
  // CLOSE PROFILE MODAL
  // ===================================================

  const closeModal = () => {
    if (loading) return;

    setModal(null);
    setError("");
    setSuccess("");

    setCurrentPassword("");
    setNewPassword("");
    setConfirmPassword("");
    setShowPasswords(false);
  };


  // ===================================================
  // ESCAPE KEY SUPPORT
  // ===================================================

  useEffect(() => {
    const handleEscape = (event) => {
      if (event.key === "Escape" && !loading) {
        setDropdownOpen(false);
        setModal(null);
        setError("");
        setSuccess("");
        setCurrentPassword("");
        setNewPassword("");
        setConfirmPassword("");
        setShowPasswords(false);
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
  }, [loading]);


  // ===================================================
  // UPDATE PROFILE
  // ===================================================

  const handleUpdateProfile = async (event) => {
    event.preventDefault();

    setError("");
    setSuccess("");

    const currentUser = auth.currentUser;

    if (!currentUser) {
      setError("No authenticated account found.");
      return;
    }

    if (!draftName.trim()) {
      setError("Please enter your full name.");
      return;
    }

    if (draftPhoto.trim()) {
      try {
        const url = new URL(draftPhoto.trim());

        if (url.protocol !== "https:") {
          throw new Error("Invalid URL");
        }
      } catch {
        setError(
          "Please enter a valid HTTPS image URL."
        );
        return;
      }
    }

    setLoading(true);

    try {
      await updateProfile(currentUser, {
        displayName: draftName.trim(),
        photoURL: draftPhoto.trim() || null
      });

      setProfileName(draftName.trim());
      setPhotoURL(draftPhoto.trim());
      setImageError(false);

      setSuccess("Profile updated successfully.");

    } catch (err) {
      console.error("Profile update error:", err);

      setError(
        "Unable to update your profile. Please try again."
      );

    } finally {
      setLoading(false);
    }
  };


  // ===================================================
  // CHANGE PASSWORD
  // ===================================================

  const handleChangePassword = async (event) => {
    event.preventDefault();

    setError("");
    setSuccess("");

    const currentUser = auth.currentUser;

    if (!currentUser?.email) {
      setError("No authenticated email account found.");
      return;
    }

    if (
      !currentUser.providerData.some(
        (provider) => provider.providerId === "password"
      )
    ) {
      setError(
        "Password changes require an email/password account."
      );
      return;
    }

    if (!currentPassword) {
      setError("Please enter your current password.");
      return;
    }

    if (newPassword.length < 6) {
      setError(
        "New password must contain at least 6 characters."
      );
      return;
    }

    if (newPassword !== confirmPassword) {
      setError("New passwords do not match.");
      return;
    }

    if (currentPassword === newPassword) {
      setError(
        "New password must be different from your current password."
      );
      return;
    }

    setLoading(true);

    try {
      const credential = EmailAuthProvider.credential(
        currentUser.email,
        currentPassword
      );

      await reauthenticateWithCredential(
        currentUser,
        credential
      );

      await updatePassword(
        currentUser,
        newPassword
      );

      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setShowPasswords(false);

      setSuccess("Password changed successfully.");

    } catch (err) {
      console.error("Password change error:", err.code);

      switch (err.code) {
        case "auth/wrong-password":
        case "auth/invalid-credential":
        case "auth/invalid-login-credentials":
          setError("Current password is incorrect.");
          break;

        case "auth/weak-password":
        case "auth/password-does-not-meet-requirements":
          setError(
            "Password does not meet the security requirements."
          );
          break;

        case "auth/too-many-requests":
          setError(
            "Too many attempts. Please try again later."
          );
          break;

        case "auth/network-request-failed":
          setError(
            "Network error. Check your internet connection."
          );
          break;

        default:
          setError(
            "Unable to change password. Please try again."
          );
      }

    } finally {
      setLoading(false);
    }
  };


  // ===================================================
  // SIGN OUT
  // ===================================================

  const handleLogout = async () => {
    if (loggingOut || loading) return;

    setLoggingOut(true);
    setError("");

    try {
      await signOut(auth);

      navigate("/company/login", {
        replace: true
      });

    } catch (err) {
      console.error("Sign-out error:", err);

      setError(
        "Unable to sign out. Please try again."
      );

    } finally {
      setLoggingOut(false);
    }
  };


  // ===================================================
  // PROFILE AVATAR
  // ===================================================

  const renderAvatar = (size = 23) => {
    if (photoURL && !imageError) {
      return (
        <img
          src={photoURL}
          alt="Administrator profile"
          referrerPolicy="no-referrer"
          onError={() => setImageError(true)}
        />
      );
    }

    return (
      <UserRound
        size={size}
        strokeWidth={1.8}
      />
    );
  };


  // ===================================================
  // FORM MESSAGES
  // ===================================================

  const renderMessages = () => (
    <>
      {error && (
        <div className="ch-message error" role="alert">
          <AlertCircle size={18} />
          <span>{error}</span>
        </div>
      )}

      {success && (
        <div className="ch-message success" role="status">
          <CheckCircle2 size={18} />
          <span>{success}</span>
        </div>
      )}
    </>
  );


  // ===================================================
  // HEADER INTERFACE
  // ===================================================

  return (
    <header className="company-header">

      {/* ACTIVEWATCH BRAND */}

      <NavLink
        to="/company"
        className="ch-brand"
        end
      >
        <div className="ch-logo">
          <ShieldCheck
            size={28}
            strokeWidth={2}
            aria-hidden="true"
          />
        </div>

        <div className="ch-brand-text">
          <h2>ActiveWatch</h2>
          <span>FLEET MANAGEMENT</span>
        </div>
      </NavLink>


      {/* COMPANY INFORMATION */}

      <div className="ch-header-title">
        <h3>Company Dashboard</h3>

        <div className="ch-company-name">
          <Building2 size={14} />

          <span title={accountError || companyName}>
            {companyName}
          </span>
        </div>
      </div>


      {/* HEADER ACTIONS */}

      <div className="ch-header-actions">

        <div className="ch-role-label">
          <ShieldCheck size={16} />
          <span>Company Admin</span>
        </div>


        {/* PROFILE BUTTON */}

        <div className="ch-profile-wrapper">

          <button
            type="button"
            className="ch-profile-trigger"
            onClick={() => {
              setError("");
              setDropdownOpen((previous) => !previous);
            }}
            aria-expanded={dropdownOpen}
            aria-label="Administrator profile"
          >
            <div className="ch-profile-avatar">
              {renderAvatar()}
            </div>

            <div className="ch-profile-details">
              <strong>{displayName}</strong>
              <span>Administrator</span>
            </div>

            <ChevronDown
              size={16}
              className={
                dropdownOpen
                  ? "ch-chevron active"
                  : "ch-chevron"
              }
            />
          </button>


          {/* PROFILE DROPDOWN */}

          {dropdownOpen && (
            <>
              <div
                className="ch-dropdown-overlay"
                onClick={() => setDropdownOpen(false)}
              />

              <div className="ch-dropdown">

                <div className="ch-dropdown-user">
                  <div className="ch-dropdown-avatar">
                    {renderAvatar(25)}
                  </div>

                  <div>
                    <strong>{displayName}</strong>

                    <span>
                      {user?.email || "Email unavailable"}
                    </span>
                  </div>
                </div>

                <div className="ch-dropdown-divider" />

                <button
                  type="button"
                  onClick={() => openModal("profile")}
                >
                  <UserRound size={18} />
                  <span>My Profile</span>
                </button>

                <button
                  type="button"
                  onClick={() => openModal("edit")}
                >
                  <Pencil size={18} />
                  <span>Edit Profile</span>
                </button>

                <button
                  type="button"
                  onClick={() => openModal("password")}
                >
                  <LockKeyhole size={18} />
                  <span>Change Password</span>
                </button>

                <div className="ch-dropdown-divider" />

                {error && (
                  <div
                    className="ch-dropdown-error"
                    role="alert"
                  >
                    {error}
                  </div>
                )}

                <button
                  type="button"
                  className="ch-dropdown-logout"
                  onClick={handleLogout}
                  disabled={loggingOut}
                >
                  {loggingOut ? (
                    <LoaderCircle
                      size={18}
                      className="ch-spinning"
                    />
                  ) : (
                    <LogOut size={18} />
                  )}

                  <span>
                    {loggingOut
                      ? "Signing Out..."
                      : "Sign Out"}
                  </span>
                </button>

              </div>
            </>
          )}

        </div>
      </div>


      {/* PROFILE MODAL */}

      {modal && (
        <div
          className="ch-modal-backdrop"
          onClick={closeModal}
        >
          <div
            className="ch-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="ch-modal-title"
            onClick={(event) => event.stopPropagation()}
          >

            {/* MODAL HEADER */}

            <div className="ch-modal-header">

              <div className="ch-modal-heading">

                <div className="ch-modal-heading-icon">
                  {modal === "profile" && (
                    <UserRound size={22} />
                  )}

                  {modal === "edit" && (
                    <Pencil size={22} />
                  )}

                  {modal === "password" && (
                    <LockKeyhole size={22} />
                  )}
                </div>

                <div>
                  <h2 id="ch-modal-title">
                    {modal === "profile" && "My Profile"}
                    {modal === "edit" && "Edit Profile"}
                    {modal === "password" && "Change Password"}
                  </h2>

                  <p>Manage your administrator account</p>
                </div>

              </div>

              <button
                type="button"
                className="ch-modal-close"
                onClick={closeModal}
                disabled={loading}
                aria-label="Close dialog"
              >
                <X size={22} />
              </button>

            </div>


            {/* VIEW PROFILE */}

            {modal === "profile" && (
              <div className="ch-modal-body">

                <div className="ch-profile-view">

                  <div className="ch-large-avatar">
                    {renderAvatar(40)}
                  </div>

                  <h3>{displayName}</h3>

                  <p>{user?.email}</p>

                  <span className="ch-profile-badge">
                    <ShieldCheck size={15} />
                    Company Administrator
                  </span>

                </div>

                {accountError && (
                  <div className="ch-message error">
                    <AlertCircle size={18} />
                    <span>{accountError}</span>
                  </div>
                )}

                <div className="ch-profile-grid">

                  <div className="ch-profile-item">
                    <span>
                      <UserRound size={15} />
                      Full Name
                    </span>

                    <strong>{displayName}</strong>
                  </div>

                  <div className="ch-profile-item">
                    <span>
                      <Mail size={15} />
                      Email Address
                    </span>

                    <strong>
                      {user?.email || "N/A"}
                    </strong>
                  </div>

                  <div className="ch-profile-item">
                    <span>
                      <Building2 size={15} />
                      Company
                    </span>

                    <strong>{companyName}</strong>
                  </div>

                  <div className="ch-profile-item">
                    <span>
                      <Building2 size={15} />
                      Company ID
                    </span>

                    <strong>
                      {adminData?.companyId || "N/A"}
                    </strong>
                  </div>

                  <div className="ch-profile-item">
                    <span>
                      <ShieldCheck size={15} />
                      Account Status
                    </span>

                    <strong
                      className={
                        adminData?.active === true
                          ? "ch-status-active"
                          : ""
                      }
                    >
                      {!adminData
                        ? "Unavailable"
                        : adminData.active === true
                          ? "Active"
                          : "Inactive"}
                    </strong>
                  </div>

                  <div className="ch-profile-item">
                    <span>
                      <Mail size={15} />
                      Email Verification
                    </span>

                    <strong>
                      {!user
                        ? "Unavailable"
                        : user.emailVerified
                          ? "Verified"
                          : "Not Verified"}
                    </strong>
                  </div>

                </div>

                <div className="ch-modal-actions">

                  <button
                    type="button"
                    className="ch-secondary-button"
                    onClick={closeModal}
                  >
                    Close
                  </button>

                  <button
                    type="button"
                    className="ch-primary-button"
                    onClick={() => openModal("edit")}
                  >
                    <Pencil size={16} />
                    Edit Profile
                  </button>

                </div>

              </div>
            )}


            {/* EDIT PROFILE */}

            {modal === "edit" && (
              <form
                className="ch-modal-body ch-form"
                onSubmit={handleUpdateProfile}
              >

                <div className="ch-edit-avatar">
                  <div className="ch-large-avatar">
                    {renderAvatar(38)}
                  </div>

                  <p>Administrator profile picture</p>
                </div>

                <div className="ch-form-group">
                  <label htmlFor="ch-name">
                    Full Name
                  </label>

                  <input
                    id="ch-name"
                    type="text"
                    value={draftName}
                    onChange={(event) =>
                      setDraftName(event.target.value)
                    }
                    placeholder="Enter your full name"
                    autoComplete="name"
                    maxLength={100}
                    disabled={loading}
                    required
                  />
                </div>

                <div className="ch-form-group">
                  <label htmlFor="ch-email">
                    Email Address
                  </label>

                  <input
                    id="ch-email"
                    type="email"
                    value={user?.email || ""}
                    disabled
                  />

                  <small>
                    Email cannot be changed from this form.
                  </small>
                </div>

                <div className="ch-form-group">
                  <label htmlFor="ch-company">
                    Assigned Company
                  </label>

                  <input
                    id="ch-company"
                    type="text"
                    value={companyName}
                    disabled
                  />
                </div>

                <div className="ch-form-group">
                  <label htmlFor="ch-photo">
                    Profile Picture URL
                  </label>

                  <input
                    id="ch-photo"
                    type="url"
                    value={draftPhoto}
                    onChange={(event) =>
                      setDraftPhoto(event.target.value)
                    }
                    placeholder="https://example.com/photo.jpg"
                    disabled={loading}
                  />

                  <small>
                    Enter an HTTPS image URL or leave
                    empty to use the default avatar.
                  </small>
                </div>

                {renderMessages()}

                <div className="ch-modal-actions">

                  <button
                    type="button"
                    className="ch-secondary-button"
                    onClick={closeModal}
                    disabled={loading}
                  >
                    Close
                  </button>

                  <button
                    type="submit"
                    className="ch-primary-button"
                    disabled={loading || !user}
                  >
                    {loading ? (
                      <LoaderCircle
                        size={17}
                        className="ch-spinning"
                      />
                    ) : (
                      <Save size={17} />
                    )}

                    {loading
                      ? "Saving..."
                      : "Save Changes"}
                  </button>

                </div>

              </form>
            )}


            {/* CHANGE PASSWORD */}

            {modal === "password" && (
              <form
                className="ch-modal-body ch-form"
                onSubmit={handleChangePassword}
              >

                <div className="ch-security-notice">

                  <ShieldCheck size={22} />

                  <div>
                    <strong>Account Security</strong>

                    <p>
                      Enter your current password to
                      securely update your account password.
                    </p>
                  </div>

                </div>

                <div className="ch-form-group">
                  <label htmlFor="ch-current-password">
                    Current Password
                  </label>

                  <div className="ch-password-wrapper">

                    <input
                      id="ch-current-password"
                      type={
                        showPasswords ? "text" : "password"
                      }
                      value={currentPassword}
                      onChange={(event) =>
                        setCurrentPassword(event.target.value)
                      }
                      placeholder="Enter current password"
                      autoComplete="current-password"
                      disabled={loading}
                      required
                    />

                    <button
                      type="button"
                      className="ch-password-toggle"
                      onClick={() =>
                        setShowPasswords(!showPasswords)
                      }
                      aria-label={
                        showPasswords
                          ? "Hide passwords"
                          : "Show passwords"
                      }
                    >
                      {showPasswords ? (
                        <EyeOff size={18} />
                      ) : (
                        <Eye size={18} />
                      )}
                    </button>

                  </div>
                </div>

                <div className="ch-form-group">
                  <label htmlFor="ch-new-password">
                    New Password
                  </label>

                  <input
                    id="ch-new-password"
                    type={
                      showPasswords ? "text" : "password"
                    }
                    value={newPassword}
                    onChange={(event) =>
                      setNewPassword(event.target.value)
                    }
                    placeholder="Enter new password"
                    autoComplete="new-password"
                    minLength={6}
                    disabled={loading}
                    required
                  />

                  <small>
                    Use a strong and unique password.
                  </small>
                </div>

                <div className="ch-form-group">
                  <label htmlFor="ch-confirm-password">
                    Confirm New Password
                  </label>

                  <input
                    id="ch-confirm-password"
                    type={
                      showPasswords ? "text" : "password"
                    }
                    value={confirmPassword}
                    onChange={(event) =>
                      setConfirmPassword(event.target.value)
                    }
                    placeholder="Confirm new password"
                    autoComplete="new-password"
                    disabled={loading}
                    required
                  />
                </div>

                {renderMessages()}

                <div className="ch-modal-actions">

                  <button
                    type="button"
                    className="ch-secondary-button"
                    onClick={closeModal}
                    disabled={loading}
                  >
                    Close
                  </button>

                  <button
                    type="submit"
                    className="ch-primary-button"
                    disabled={loading || !user}
                  >
                    {loading ? (
                      <LoaderCircle
                        size={17}
                        className="ch-spinning"
                      />
                    ) : (
                      <LockKeyhole size={17} />
                    )}

                    {loading
                      ? "Updating..."
                      : "Update Password"}
                  </button>

                </div>

              </form>
            )}

          </div>
        </div>
      )}

    </header>
  );
}

export default Header;
