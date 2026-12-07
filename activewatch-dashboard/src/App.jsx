
import React, { useEffect, useState } from "react";

import {
  BrowserRouter,
  Routes,
  Route,
  Navigate,
  NavLink,
  useNavigate,
  useLocation
} from "react-router-dom";

import {
  LayoutDashboard,
  Building2,
  Users,
  Truck,
  AlertTriangle,
  BarChart3,
  Settings,
  ShieldCheck,
  LogOut,
  UserRound,
  ChevronDown,
  Pencil,
  LockKeyhole,
  X
} from "lucide-react";

import {
  onAuthStateChanged,
  signOut,
  updateProfile,
  updatePassword,
  EmailAuthProvider,
  reauthenticateWithCredential
} from "firebase/auth";

import { doc, getDoc } from "firebase/firestore";

import { auth, db } from "./firebase";

// =====================================================
// SUPER ADMIN PAGES
// =====================================================

import SuperAdminDashboard from "./pages/SuperAdminDashboard";
import CompanyManagement from "./pages/CompanyManagement";
import CreateCompanyAdmin from "./pages/CreateCompanyAdmin";
import AllDrivers from "./pages/AllDrivers";
import AllVehicles from "./pages/AllVehicles";
import AllIncidents from "./pages/AllIncidents";
import PlatformAnalytics from "./pages/PlatformAnalytics";
import PlatformSettings from "./pages/PlatformSettings";

// =====================================================
// COMPANY ADMIN COMPONENTS
// =====================================================

import Sidebar from "./Components/Sidebar";
import Header from "./Components/Header";

// =====================================================
// COMPANY ADMIN PAGES
// =====================================================

import Dashboard from "./pages/Dashboard";
import Drivers from "./pages/Drivers";
import Vehicles from "./pages/Vehicles";
import LiveMap from "./pages/LiveMap";
import Incidents from "./pages/Incidents";
import Analytics from "./pages/Analytics";
import Reports from "./pages/Reports";
import SettingsPage from "./pages/Settings";

// =====================================================
// AUTHENTICATION
// =====================================================

import AdminLogin from "./pages/AdminLogin";
import FirebaseConnectionTest from "./FirebaseConnectionTest";

import "./index.css";

const SUPER_ADMIN_UID = "jSiFloiQEzdNoAkqS5TT7GFa6Pc2";


// =====================================================
// ADMIN PROTECTION
// =====================================================

function AdminProtected({ children }) {

  const [status, setStatus] = useState("loading");

  const [adminData, setAdminData] = useState(null);

  const location = useLocation();

  useEffect(() => {

    const unsubscribe = onAuthStateChanged(
      auth,
      async (user) => {

        if (!user) {

          setAdminData(null);
          setStatus("unauthorized");

          return;

        }

        try {

          const adminRef = doc(db, "admins", user.uid);

          const adminSnap = await getDoc(adminRef);

          if (!adminSnap.exists()) {

            await signOut(auth);

            setStatus("unauthorized");

            return;

          }

          const data = adminSnap.data();

          if (
            data.role !== "admin" ||
            data.active !== true
          ) {

            await signOut(auth);

            setStatus("unauthorized");

            return;

          }

          // SUPER ADMIN VERIFICATION

          if (user.uid === SUPER_ADMIN_UID) {

            if (
              data.accountType !== "super_admin" ||
              data.isOwner !== true
            ) {

              await signOut(auth);

              setStatus("unauthorized");

              return;

            }

            setAdminData({

              ...data,

              uid: user.uid,

              accountType: "super_admin"

            });

          } else {

            // COMPANY ADMIN VERIFICATION

            if (
              data.accountType !== "company_admin" ||
              !data.companyId
            ) {

              await signOut(auth);

              setStatus("unauthorized");

              return;

            }

            setAdminData({

              ...data,

              uid: user.uid,

              accountType: "company_admin"

            });

          }

          setStatus("authorized");

        } catch (error) {

          console.error(
            "Administrator verification error:",
            error
          );

          await signOut(auth);

          setStatus("unauthorized");

        }

      }

    );

    return () => unsubscribe();

  }, []);


  // LOADING STATE

  if (status === "loading") {

    return (

      <div className="auth-loading">

        Verifying administrator access...

      </div>

    );

  }


  // UNAUTHORIZED ACCESS

  if (status === "unauthorized") {

    const loginPath =

      location.pathname.startsWith("/super-admin")

        ? "/super-admin/login"

        : "/company/login";

    return (

      <Navigate
        to={loginPath}
        replace
      />

    );

  }

  return React.cloneElement(children, { adminData });

}


// =====================================================
// SUPER ADMIN PROFILE
// =====================================================

function SuperAdminProfile({
  adminData,
  handleLogout
}) {

  const user = auth.currentUser;

  const [open, setOpen] = useState(false);

  const [modal, setModal] = useState(null);

  const [name, setName] = useState(

    user?.displayName ||

    adminData?.name ||

    "Super Admin"

  );

  const [photoURL, setPhotoURL] = useState(

    user?.photoURL || ""

  );

  const [imageError, setImageError] = useState(false);

  const [draftName, setDraftName] = useState(name);

  const [draftPhoto, setDraftPhoto] = useState(photoURL);

  const [currentPassword, setCurrentPassword] =
    useState("");

  const [newPassword, setNewPassword] =
    useState("");

  const [confirmPassword, setConfirmPassword] =
    useState("");

  const [message, setMessage] = useState("");

  const [error, setError] = useState("");

  const [loading, setLoading] = useState(false);


  // ===================================================
  // OPEN PROFILE MODAL
  // ===================================================

  const openModal = (type) => {

    setOpen(false);

    setError("");

    setMessage("");

    setDraftName(name);

    setDraftPhoto(photoURL);

    setCurrentPassword("");

    setNewPassword("");

    setConfirmPassword("");

    setModal(type);

  };


  // ===================================================
  // CLOSE PROFILE MODAL
  // ===================================================

  const closeModal = () => {

    if (loading) return;

    setModal(null);

    setError("");

    setMessage("");

    setCurrentPassword("");

    setNewPassword("");

    setConfirmPassword("");

  };


  // ===================================================
  // CLOSE USING ESCAPE KEY
  // ===================================================

  useEffect(() => {

    const handleEscape = (event) => {

      if (event.key === "Escape" && !loading) {

        setOpen(false);

        setModal(null);

        setCurrentPassword("");

        setNewPassword("");

        setConfirmPassword("");

        setError("");

        setMessage("");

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
  // UPDATE PROFILE USING FIREBASE AUTH
  // ===================================================

  const handleUpdateProfile = async (event) => {

    event.preventDefault();

    setError("");

    setMessage("");

    if (!user) {

      setError("No authenticated user found.");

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

          throw new Error("Invalid image URL");

        }

      } catch {

        setError(
          "Please enter a valid HTTPS profile image URL."
        );

        return;

      }

    }

    setLoading(true);

    try {

      await updateProfile(user, {

        displayName: draftName.trim(),

        photoURL: draftPhoto.trim() || null

      });

      setName(draftName.trim());

      setPhotoURL(draftPhoto.trim());

      setImageError(false);

      setMessage("Profile updated successfully.");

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
  // CHANGE PASSWORD USING FIREBASE AUTH
  // ===================================================

  const handleChangePassword = async (event) => {

    event.preventDefault();

    setError("");

    setMessage("");

    if (!user?.email) {

      setError("No authenticated email account found.");

      return;

    }

    if (

      !user.providerData.some(

        (provider) => provider.providerId === "password"

      )

    ) {

      setError(

        "Password changes are only available for email/password accounts."

      );

      return;

    }

    if (newPassword.length < 6) {

      setError(
        "Password must contain at least 6 characters."
      );

      return;

    }

    if (newPassword !== confirmPassword) {

      setError("New passwords do not match.");

      return;

    }

    if (currentPassword === newPassword) {

      setError(

        "Your new password must be different from your current password."

      );

      return;

    }

    setLoading(true);

    try {

      const credential = EmailAuthProvider.credential(

        user.email,

        currentPassword

      );

      await reauthenticateWithCredential(

        user,

        credential

      );

      await updatePassword(

        user,

        newPassword

      );

      setCurrentPassword("");

      setNewPassword("");

      setConfirmPassword("");

      setMessage("Password changed successfully.");

    } catch (err) {

      console.error("Password update error:", err.code);

      if (

        err.code === "auth/wrong-password" ||

        err.code === "auth/invalid-credential" ||

        err.code === "auth/invalid-login-credentials"

      ) {

        setError("Current password is incorrect.");

      } else if (

        err.code === "auth/weak-password" ||

        err.code === "auth/password-does-not-meet-requirements"

      ) {

        setError(

          "The new password does not meet the password requirements."

        );

      } else if (

        err.code === "auth/too-many-requests"

      ) {

        setError(

          "Too many attempts. Please try again later."

        );

      } else if (

        err.code === "auth/network-request-failed"

      ) {

        setError(

          "Network error. Please check your internet connection."

        );

      } else {

        setError(

          "Unable to change your password. Please try again."

        );

      }

    } finally {

      setLoading(false);

    }

  };


  // ===================================================
  // PROFILE INTERFACE
  // ===================================================

  return (

    <div className="sa-profile-wrapper">


      {/* HEADER PROFILE BUTTON */}

      <button
        type="button"
        className="sa-profile-trigger"
        onClick={() => setOpen((previous) => !previous)}
        aria-expanded={open}
        aria-label="Administrator profile"
      >

        <div className="sa-profile-avatar">

          {photoURL && !imageError ? (

            <img
              src={photoURL}
              alt="Administrator"
              referrerPolicy="no-referrer"
              onError={() => setImageError(true)}
            />

          ) : (

            <UserRound
              size={23}
              strokeWidth={1.8}
            />

          )}

        </div>


        <div className="sa-profile-details">

          <strong>{name}</strong>

          <span>Platform Administrator</span>

        </div>


        <ChevronDown
          size={16}
          className={
            open
              ? "sa-profile-chevron active"
              : "sa-profile-chevron"
          }
        />

      </button>


      {/* =============================================
          PROFILE DROPDOWN
      ============================================= */}

      {open && (

        <>

          <div
            className="sa-profile-overlay"
            onClick={() => setOpen(false)}
          />


          <div className="sa-profile-dropdown">

            <div className="sa-dropdown-user">

              <strong>{name}</strong>

              <span>

                {user?.email || "No email available"}

              </span>

            </div>


            <div className="sa-dropdown-divider" />


            {/* MY PROFILE */}

            <button
              type="button"
              onClick={() => openModal("profile")}
            >

              <UserRound size={18} />

              <span>My Profile</span>

            </button>


            {/* EDIT PROFILE */}

            <button
              type="button"
              onClick={() => openModal("edit")}
            >

              <Pencil size={18} />

              <span>Edit Profile</span>

            </button>


            {/* CHANGE PASSWORD */}

            <button
              type="button"
              onClick={() => openModal("password")}
            >

              <LockKeyhole size={18} />

              <span>Change Password</span>

            </button>


            <div className="sa-dropdown-divider" />


            {/* SIGN OUT */}

            <button
              type="button"
              className="sa-dropdown-logout"
              onClick={handleLogout}
            >

              <LogOut size={18} />

              <span>Sign Out</span>

            </button>

          </div>

        </>

      )}


      {/* =============================================
          PROFILE MODAL
      ============================================= */}

      {modal && (

        <div className="sa-modal-backdrop">

          <div
            className="sa-profile-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="sa-modal-title"
          >


            {/* MODAL HEADER */}

            <div className="sa-modal-header">

              <h2 id="sa-modal-title">

                {modal === "profile" && "My Profile"}

                {modal === "edit" && "Edit Profile"}

                {modal === "password" && "Change Password"}

              </h2>


              <button
                type="button"
                onClick={closeModal}
                disabled={loading}
                aria-label="Close dialog"
              >

                <X size={22} />

              </button>

            </div>


            {/* =========================================
                VIEW PROFILE
            ========================================= */}

            {modal === "profile" && (

              <div className="sa-profile-view">

                <div className="sa-large-avatar">

                  {photoURL && !imageError ? (

                    <img
                      src={photoURL}
                      alt="Administrator"
                      referrerPolicy="no-referrer"
                      onError={() => setImageError(true)}
                    />

                  ) : (

                    <UserRound size={40} />

                  )}

                </div>


                <h3>{name}</h3>

                <p>{user?.email}</p>


                <span className="sa-role-badge">

                  <ShieldCheck size={15} />

                  Super Admin

                </span>


                <div className="sa-profile-information">

                  <label>Full Name</label>

                  <strong>{name}</strong>


                  <label>Email Address</label>

                  <strong>

                    {user?.email || "Not available"}

                  </strong>


                  <label>Account Type</label>

                  <strong>

                    Platform Administrator

                  </strong>


                  <label>Account Status</label>

                  <strong>

                    {adminData?.active === true

                      ? "Active"

                      : "Not active"}

                  </strong>


                  <label>Email Verification</label>

                  <strong>

                    {user?.emailVerified

                      ? "Verified"

                      : "Not verified"}

                  </strong>

                </div>


                <button
                  type="button"
                  className="sa-primary-button"
                  onClick={() => openModal("edit")}
                >

                  <Pencil size={16} />

                  Edit Profile

                </button>

              </div>

            )}


            {/* =========================================
                EDIT PROFILE
            ========================================= */}

            {modal === "edit" && (

              <form
                className="sa-profile-form"
                onSubmit={handleUpdateProfile}
              >

                <div className="sa-form-avatar-preview">

                  {photoURL && !imageError ? (

                    <img
                      src={photoURL}
                      alt="Current profile"
                      referrerPolicy="no-referrer"
                      onError={() => setImageError(true)}
                    />

                  ) : (

                    <UserRound size={38} />

                  )}

                </div>


                <label htmlFor="sa-full-name">

                  Full Name

                </label>

                <input
                  id="sa-full-name"
                  type="text"
                  value={draftName}
                  onChange={(event) =>
                    setDraftName(event.target.value)
                  }
                  placeholder="Enter your full name"
                  autoComplete="name"
                  disabled={loading}
                  required
                />


                <label htmlFor="sa-email">

                  Email Address

                </label>

                <input
                  id="sa-email"
                  type="email"
                  value={user?.email || ""}
                  disabled
                />


                <label htmlFor="sa-photo-url">

                  Profile Picture URL

                </label>

                <input
                  id="sa-photo-url"
                  type="url"
                  placeholder="https://example.com/profile.jpg"
                  value={draftPhoto}
                  onChange={(event) =>
                    setDraftPhoto(event.target.value)
                  }
                  disabled={loading}
                />


                <small className="sa-form-hint">

                  Enter an HTTPS image URL, or leave it
                  empty to use the default profile icon.

                </small>


                {error && (

                  <div
                    className="sa-form-error"
                    role="alert"
                  >

                    {error}

                  </div>

                )}


                {message && (

                  <div
                    className="sa-form-success"
                    role="status"
                  >

                    {message}

                  </div>

                )}


                <div className="sa-modal-actions">

                  <button
                    type="button"
                    className="sa-secondary-button"
                    onClick={closeModal}
                    disabled={loading}
                  >

                    Close

                  </button>


                  <button
                    type="submit"
                    className="sa-primary-button"
                    disabled={loading}
                  >

                    {loading

                      ? "Saving..."

                      : "Save Changes"}

                  </button>

                </div>

              </form>

            )}


            {/* =========================================
                CHANGE PASSWORD
            ========================================= */}

            {modal === "password" && (

              <form
                className="sa-profile-form"
                onSubmit={handleChangePassword}
              >

                <p className="sa-form-description">

                  Enter your current password and choose
                  a new password for your administrator account.

                </p>


                <label htmlFor="sa-current-password">

                  Current Password

                </label>

                <input
                  id="sa-current-password"
                  type="password"
                  placeholder="Enter current password"
                  autoComplete="current-password"
                  value={currentPassword}
                  onChange={(event) =>
                    setCurrentPassword(event.target.value)
                  }
                  disabled={loading}
                  required
                />


                <label htmlFor="sa-new-password">

                  New Password

                </label>

                <input
                  id="sa-new-password"
                  type="password"
                  placeholder="Enter new password"
                  autoComplete="new-password"
                  value={newPassword}
                  onChange={(event) =>
                    setNewPassword(event.target.value)
                  }
                  minLength={6}
                  disabled={loading}
                  required
                />


                <label htmlFor="sa-confirm-password">

                  Confirm New Password

                </label>

                <input
                  id="sa-confirm-password"
                  type="password"
                  placeholder="Confirm new password"
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(event) =>
                    setConfirmPassword(event.target.value)
                  }
                  disabled={loading}
                  required
                />


                <small className="sa-form-hint">

                  Use a strong, unique password that meets
                  your Firebase password policy.

                </small>


                {error && (

                  <div
                    className="sa-form-error"
                    role="alert"
                  >

                    {error}

                  </div>

                )}


                {message && (

                  <div
                    className="sa-form-success"
                    role="status"
                  >

                    {message}

                  </div>

                )}


                <div className="sa-modal-actions">

                  <button
                    type="button"
                    className="sa-secondary-button"
                    onClick={closeModal}
                    disabled={loading}
                  >

                    Close

                  </button>


                  <button
                    type="submit"
                    className="sa-primary-button"
                    disabled={loading}
                  >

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

    </div>

  );

}


// =====================================================
// SUPER ADMIN DASHBOARD LAYOUT
// =====================================================

function SuperAdminLayout({ adminData }) {

  const navigate = useNavigate();


  // ===================================================
  // SUPER ADMIN LOGOUT
  // ===================================================

  const handleLogout = async () => {

    try {

      await signOut(auth);

      navigate("/super-admin/login", {

        replace: true

      });

    } catch (error) {

      console.error("Logout error:", error);

    }

  };


  // ===================================================
  // SUPER ADMIN NAVIGATION
  // ===================================================

  const navigationGroups = [

    {

      title: "WORKSPACE",

      items: [

        {

          label: "Overview",

          path: "/super-admin",

          icon: LayoutDashboard,

          end: true

        }

      ]

    },

    {

      title: "SUPER ADMINISTRATION",

      items: [

        {

          label: "Companies",

          path: "/super-admin/companies",

          icon: Building2

        },

        {

          label: "Administrators",

          path: "/super-admin/administrators",

          icon: ShieldCheck

        },

        {

          label: "All Drivers",

          path: "/super-admin/drivers",

          icon: Users

        },

        {

          label: "All Vehicles",

          path: "/super-admin/vehicles",

          icon: Truck

        },

        {

          label: "All Incidents",

          path: "/super-admin/incidents",

          icon: AlertTriangle

        }

      ]

    },

    {

      title: "PLATFORM",

      items: [

        {

          label: "Platform Analytics",

          path: "/super-admin/analytics",

          icon: BarChart3

        },

        {

          label: "Platform Settings",

          path: "/super-admin/settings",

          icon: Settings

        }

      ]

    }

  ];


  // ===================================================
  // SUPER ADMIN INTERFACE
  // ===================================================

  return (

    <div className="super-admin-app">


      {/* =============================================
          SUPER ADMIN HEADER
      ============================================= */}

      <header className="super-admin-header">


        {/* ACTIVEWATCH BRAND */}

        <NavLink
          to="/super-admin"
          className="super-admin-brand"
          end
        >

          <div className="super-admin-logo">

            <ShieldCheck
              size={28}
              strokeWidth={2}
            />

          </div>


          <div className="super-admin-brand-text">

            <h2>ActiveWatch</h2>

            <span>PLATFORM ADMIN</span>

          </div>

        </NavLink>


        {/* HEADER TITLE */}

        <div className="super-admin-header-title">

          <h3>Super Admin Dashboard</h3>

          <span>Platform Management</span>

        </div>


        {/* FUNCTIONAL ADMIN PROFILE */}

        <div className="super-admin-header-actions">

          <SuperAdminProfile
            adminData={adminData}
            handleLogout={handleLogout}
          />

        </div>

      </header>


      {/* =============================================
          SUPER ADMIN SIDEBAR
      ============================================= */}

      <aside className="super-admin-sidebar">

        <nav
          className="super-admin-nav"
          aria-label="Super Admin navigation"
        >

          {navigationGroups.map((group) => (

            <div
              className="super-admin-nav-group"
              key={group.title}
            >

              {group.items.map((item) => {

                const Icon = item.icon;

                return (

                  <NavLink
                    key={item.path}
                    to={item.path}
                    end={item.end}
                    title={item.label}
                    aria-label={item.label}
                    className={({ isActive }) =>
                      isActive

                        ? "super-admin-nav-link active"

                        : "super-admin-nav-link"
                    }
                  >

                    <Icon
                      size={22}
                      strokeWidth={1.9}
                    />


                    <span className="super-admin-tooltip">

                      {item.label}

                    </span>

                  </NavLink>

                );

              })}

            </div>

          ))}

        </nav>


        {/* SIDEBAR BOTTOM */}

        <div className="super-admin-sidebar-bottom">

          <button
            type="button"
            className="super-admin-logout"
            onClick={handleLogout}
            title="Sign Out"
            aria-label="Sign Out"
          >

            <LogOut
              size={22}
              strokeWidth={1.9}
            />

            <span className="super-admin-tooltip">

              Sign Out

            </span>

          </button>

        </div>

      </aside>


      {/* =============================================
          SUPER ADMIN MAIN AREA
      ============================================= */}

      <div className="super-admin-main">

        <main className="super-admin-content">

          <Routes>


            {/* =====================================
                1. SUPER ADMIN OVERVIEW
            ===================================== */}

            <Route
              index
              element={<SuperAdminDashboard />}
            />


            {/* =====================================
                2. COMPANY MANAGEMENT
            ===================================== */}

            <Route
              path="companies"
              element={<CompanyManagement />}
            />


            {/* =====================================
                3. COMPANY ADMINISTRATORS
            ===================================== */}

            <Route
              path="administrators"
              element={<CreateCompanyAdmin />}
            />


            {/* =====================================
                4. ALL DRIVERS
            ===================================== */}

            <Route
              path="drivers"
              element={<AllDrivers />}
            />


            {/* =====================================
                5. ALL VEHICLES
            ===================================== */}

            <Route
              path="vehicles"
              element={<AllVehicles />}
            />


            {/* =====================================
                6. ALL INCIDENTS
            ===================================== */}

            <Route
              path="incidents"
              element={<AllIncidents />}
            />


            {/* =====================================
                7. PLATFORM ANALYTICS
            ===================================== */}

            <Route
              path="analytics"
              element={<PlatformAnalytics />}
            />


            {/* =====================================
                8. PLATFORM SETTINGS
            ===================================== */}

            <Route
              path="settings"
              element={<PlatformSettings />}
            />


            {/* FALLBACK ROUTE */}

            <Route
              path="*"
              element={
                <Navigate
                  to="/super-admin"
                  replace
                />
              }
            />

          </Routes>

        </main>

      </div>

    </div>

  );

}


// =====================================================
// COMPANY ADMIN DASHBOARD LAYOUT
// =====================================================

function CompanyDashboardLayout() {

  return (

    <div className="app">

      <FirebaseConnectionTest />


      {/* COMPANY SIDEBAR */}

      <Sidebar />


      <div className="main-area">


        {/* COMPANY HEADER */}

        <Header />


        {/* ===========================================
            COMPANY PAGE CONTENT
        =========================================== */}

        <main className="page-content">

          <Routes>


            {/* COMPANY OVERVIEW */}

            <Route
              index
              element={<Dashboard />}
            />


            {/* COMPANY DRIVERS */}

            <Route
              path="drivers"
              element={<Drivers />}
            />


            {/* COMPANY VEHICLES */}

            <Route
              path="vehicles"
              element={<Vehicles />}
            />


            {/* LIVE MAP */}

            <Route
              path="live-map"
              element={<LiveMap />}
            />


            {/* COMPANY INCIDENTS */}

            <Route
              path="incidents"
              element={<Incidents />}
            />


            {/* COMPANY ANALYTICS */}

            <Route
              path="analytics"
              element={<Analytics />}
            />


            {/* COMPANY REPORTS */}

            <Route
              path="reports"
              element={<Reports />}
            />


            {/* COMPANY SETTINGS */}

            <Route
              path="settings"
              element={<SettingsPage />}
            />


            {/* FALLBACK ROUTE */}

            <Route
              path="*"
              element={
                <Navigate
                  to="/company"
                  replace
                />
              }
            />

          </Routes>

        </main>

      </div>

    </div>

  );

}


// =====================================================
// ROLE-BASED ROUTING
// =====================================================

function DashboardRouter({ adminData }) {

  return (

    <Routes>


      {/* =============================================
          SUPER ADMIN ROUTES
      ============================================= */}

      {adminData.accountType === "super_admin" && (

        <>

          <Route
            path="super-admin/*"
            element={
              <SuperAdminLayout
                adminData={adminData}
              />
            }
          />


          <Route
            path="*"
            element={
              <Navigate
                to="/super-admin"
                replace
              />
            }
          />

        </>

      )}


      {/* =============================================
          COMPANY ADMIN ROUTES
      ============================================= */}

      {adminData.accountType === "company_admin" && (

        <>

          <Route
            path="company/*"
            element={
              <CompanyDashboardLayout />
            }
          />


          <Route
            path="*"
            element={
              <Navigate
                to="/company"
                replace
              />
            }
          />

        </>

      )}

    </Routes>

  );

}


// =====================================================
// MAIN APPLICATION
// =====================================================

function App() {

  return (

    <BrowserRouter>

      <Routes>


        {/* ===========================================
            SUPER ADMIN LOGIN
        =========================================== */}

        <Route
          path="/super-admin/login"
          element={
            <AdminLogin
              accountType="super_admin"
            />
          }
        />


        {/* ===========================================
            COMPANY ADMIN LOGIN
        =========================================== */}

        <Route
          path="/company/login"
          element={
            <AdminLogin
              accountType="company_admin"
            />
          }
        />


        {/* ===========================================
            LEGACY ADMIN LOGIN
        =========================================== */}

        <Route
          path="/admin-login"
          element={
            <Navigate
              to="/company/login"
              replace
            />
          }
        />


        {/* ===========================================
            PROTECTED DASHBOARD ROUTES
        =========================================== */}

        <Route
          path="/*"
          element={
            <AdminProtected>

              <DashboardRouter />

            </AdminProtected>
          }
        />

      </Routes>

    </BrowserRouter>

  );

}

export default App;

// =====================================================
// END OF APP.JSX
// =====================================================
