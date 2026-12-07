import React, { useState, useEffect } from "react";

import {
  signInWithEmailAndPassword,
  sendPasswordResetEmail,
  signOut
} from "firebase/auth";

import {
  doc,
  getDoc,
  collection,
  getDocs,
  query,
  where
} from "firebase/firestore";

import { auth, db } from "../firebase";
import { useNavigate } from "react-router-dom";

import {
  Building2,
  ChevronDown
} from "lucide-react";

import "./AdminLogin.css";

const SUPER_ADMIN_UID = "jSiFloiQEzdNoAkqS5TT7GFa6Pc2";

function AdminLogin({ accountType = "company_admin" }) {
  const navigate = useNavigate();

  const isSuperAdminLogin = accountType === "super_admin";

  // LOGIN STATES

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [forgotLoading, setForgotLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  // COMPANY STATES

  const [companies, setCompanies] = useState([]);
  const [selectedCompany, setSelectedCompany] = useState("");
  const [companiesLoading, setCompaniesLoading] = useState(
    !isSuperAdminLogin
  );
  const [companiesError, setCompaniesError] = useState("");
  const [refreshCompanies, setRefreshCompanies] = useState(0);

  // =====================================================
  // FETCH ACTIVE COMPANIES
  // =====================================================

  useEffect(() => {
    let cancelled = false;

    setSelectedCompany("");
    setCompanies([]);
    setCompaniesError("");

    if (isSuperAdminLogin) {
      setCompaniesLoading(false);
      return;
    }

    const fetchCompanies = async () => {
      setCompaniesLoading(true);

      try {
        const companiesRef = collection(db, "companies");

        const companiesQuery = query(
          companiesRef,
          where("active", "==", true)
        );

        const snapshot = await getDocs(companiesQuery);

        const companyList = snapshot.docs
          .map((companyDoc) => ({
            id: companyDoc.id,
            name: companyDoc.data().name
          }))
          .filter(
            (company) =>
              typeof company.name === "string" &&
              company.name.trim() !== ""
          )
          .sort((a, b) => a.name.localeCompare(b.name));

        if (!cancelled) {
          setCompanies(companyList);
        }

      } catch (err) {
        console.error("Error fetching companies:", err);

        if (!cancelled) {
          setCompaniesError(
            "Unable to load companies. Please try again."
          );
        }

      } finally {
        if (!cancelled) {
          setCompaniesLoading(false);
        }
      }
    };

    fetchCompanies();

    return () => {
      cancelled = true;
    };

  }, [isSuperAdminLogin, refreshCompanies]);

  // =====================================================
  // LOGIN
  // =====================================================

  const handleLogin = async (e) => {
    e.preventDefault();

    if (loading) return;

    setError("");
    setSuccess("");

    // COMPANY SELECTION VALIDATION

    if (!isSuperAdminLogin) {
      if (companiesLoading) {
        setError("Please wait while companies are loading.");
        return;
      }

      if (!selectedCompany) {
        setError("Please select your company.");
        return;
      }

      const validCompany = companies.some(
        (company) => company.id === selectedCompany
      );

      if (!validCompany) {
        setError("Please select a valid company.");
        return;
      }
    }

    // EMAIL AND PASSWORD VALIDATION

    if (!email.trim() || !password) {
      setError("Please enter your email and password.");
      return;
    }

    setLoading(true);

    let authenticatedUser = null;

    try {
      // FIREBASE AUTHENTICATION

      const result = await signInWithEmailAndPassword(
        auth,
        email.trim(),
        password
      );

      const user = result.user;

      authenticatedUser = user;

      // FETCH ADMINISTRATOR DOCUMENT

      const adminRef = doc(db, "admins", user.uid);
      const adminSnap = await getDoc(adminRef);

      if (!adminSnap.exists()) {
        await signOut(auth);

        setError("Administrator account not found.");
        return;
      }

      const adminData = adminSnap.data();

      // VERIFY ADMINISTRATOR STATUS

      if (
        adminData.role !== "admin" ||
        adminData.active !== true
      ) {
        await signOut(auth);

        setError(
          "Your administrator account is inactive or unauthorized."
        );

        return;
      }

      // =====================================================
      // SUPER ADMIN LOGIN
      // =====================================================

      if (isSuperAdminLogin) {
        if (
          user.uid !== SUPER_ADMIN_UID ||
          adminData.accountType !== "super_admin" ||
          adminData.isOwner !== true
        ) {
          await signOut(auth);

          setError(
            "This login page is only for the Super Admin."
          );

          return;
        }

        navigate("/super-admin", {
          replace: true
        });

        return;
      }

      // =====================================================
      // COMPANY ADMIN LOGIN
      // =====================================================

      if (
        user.uid === SUPER_ADMIN_UID ||
        adminData.accountType !== "company_admin" ||
        !adminData.companyId
      ) {
        await signOut(auth);

        setError(
          "This login page is only for authorized Company Admins."
        );

        return;
      }

      // VERIFY SELECTED COMPANY

      if (adminData.companyId !== selectedCompany) {
        await signOut(auth);

        setError(
          "Your administrator account is not associated with the selected company."
        );

        return;
      }

      // VERIFY COMPANY EXISTS

      const companyRef = doc(
        db,
        "companies",
        adminData.companyId
      );

      const companySnap = await getDoc(companyRef);

      if (!companySnap.exists()) {
        await signOut(auth);

        setError(
          "Your assigned company could not be found."
        );

        return;
      }

      const companyData = companySnap.data();

      // VERIFY COMPANY IS ACTIVE

      if (companyData.active !== true) {
        await signOut(auth);

        setError(
          "Your company account is inactive. Please contact the Super Admin."
        );

        return;
      }

      // SUCCESSFUL COMPANY LOGIN

      navigate("/company", {
        replace: true
      });

    } catch (err) {
      console.error("Administrator login error:", err);

      // CLEAR AUTHENTICATION IF VERIFICATION FAILED

      if (
        authenticatedUser &&
        auth.currentUser?.uid === authenticatedUser.uid
      ) {
        try {
          await signOut(auth);
        } catch (signOutError) {
          console.error(
            "Unable to clear login session:",
            signOutError
          );
        }
      }

      switch (err.code) {
        case "auth/invalid-email":
          setError("Please enter a valid email address.");
          break;

        case "auth/user-not-found":
        case "auth/wrong-password":
        case "auth/invalid-credential":
          setError("Invalid email or password.");
          break;

        case "auth/user-disabled":
          setError("Your account has been disabled.");
          break;

        case "auth/too-many-requests":
          setError(
            "Too many attempts. Please try again later."
          );
          break;

        case "auth/network-request-failed":
          setError(
            "Network error. Please check your internet connection."
          );
          break;

        case "permission-denied":
          setError(
            "Unable to verify administrator permissions."
          );
          break;

        default:
          setError(
            "Unable to sign in. Please try again."
          );
      }

    } finally {
      setLoading(false);
    }
  };

  // =====================================================
  // FORGOT PASSWORD
  // =====================================================

  const handleForgotPassword = async () => {
    if (forgotLoading || loading) return;

    setError("");
    setSuccess("");

    if (!email.trim()) {
      setError("Please enter your email address first.");
      return;
    }

    setForgotLoading(true);

    try {
      await sendPasswordResetEmail(
        auth,
        email.trim()
      );

      setSuccess(
        "If an account exists for this email, a password reset link will be sent."
      );

    } catch (err) {
      console.error("Password reset error:", err);

      if (err.code === "auth/user-not-found") {
        setSuccess(
          "If an account exists for this email, a password reset link will be sent."
        );

      } else if (err.code === "auth/invalid-email") {
        setError("Please enter a valid email address.");

      } else {
        setError(
          "Unable to send reset email. Please try again."
        );
      }

    } finally {
      setForgotLoading(false);
    }
  };

  // =====================================================
  // LOGIN INTERFACE
  // =====================================================

  return (
    <div className="admin-login-container">

      <div className="admin-login-card">

        {/* BRAND */}

        <div className="admin-login-brand">

          <div className="admin-login-logo">
            AW
          </div>

          <h1>ActiveWatch</h1>

          <p>Driver Monitoring System</p>

        </div>

        {/* LOGIN HEADING */}

        <div className="admin-login-heading">

          <h2>
            {isSuperAdminLogin
              ? "Super Admin Sign In"
              : "Company Admin Sign In"}
          </h2>

          <p>
            {isSuperAdminLogin
              ? "Sign in to manage the ActiveWatch platform."
              : "Sign in to access your company dashboard."}
          </p>

        </div>

        {/* ERROR MESSAGE */}

        {error && (
          <div
            className="admin-login-error"
            role="alert"
          >
            {error}
          </div>
        )}

        {/* SUCCESS MESSAGE */}

        {success && (
          <div
            className="admin-login-success"
            role="status"
          >
            {success}
          </div>
        )}

        {/* LOGIN FORM */}

        <form onSubmit={handleLogin}>

          {/* COMPANY SELECTION */}

          {!isSuperAdminLogin && (
            <div className="admin-login-field">

              <label htmlFor="admin-company">
                Select Company
                <span className="admin-required">*</span>
              </label>

              <div className="admin-company-wrapper">

                <Building2
                  size={19}
                  className="admin-company-icon"
                />

                <select
                  id="admin-company"
                  className="admin-company-select"
                  value={selectedCompany}
                  onChange={(e) => {
                    setSelectedCompany(e.target.value);
                    setError("");
                    setSuccess("");
                  }}
                  disabled={
                    companiesLoading ||
                    loading ||
                    forgotLoading ||
                    companies.length === 0
                  }
                  required
                >

                  <option value="" disabled>

                    {companiesLoading
                      ? "Loading companies..."
                      : companiesError
                        ? "Unable to load companies"
                        : companies.length === 0
                          ? "No active companies available"
                          : "Choose your company"}

                  </option>

                  {companies.map((company) => (
                    <option
                      key={company.id}
                      value={company.id}
                    >
                      {company.name}
                    </option>
                  ))}

                </select>

                <ChevronDown
                  size={17}
                  className="admin-company-chevron"
                />

              </div>

              {companiesError && (
                <div className="admin-company-error">

                  <span>{companiesError}</span>

                  <button
                    type="button"
                    disabled={loading || forgotLoading}
                    onClick={() =>
                      setRefreshCompanies((value) => value + 1)
                    }
                  >
                    Try Again
                  </button>

                </div>
              )}

              {!companiesLoading &&
                !companiesError &&
                companies.length === 0 && (
                  <p className="admin-company-hint">
                    No active companies found. Please contact
                    the Super Admin.
                  </p>
                )}

              {selectedCompany && (
                <p className="admin-company-hint">
                  Sign in using your assigned company
                  administrator account.
                </p>
              )}

            </div>
          )}

          {/* EMAIL ADDRESS */}

          <div className="admin-login-field">

            <label htmlFor="admin-email">
              Email Address
            </label>

            <input
              id="admin-email"
              type="email"
              placeholder="Enter your email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="username"
              disabled={loading || forgotLoading}
              required
            />

          </div>

          {/* PASSWORD */}

          <div className="admin-login-field">

            <label htmlFor="admin-password">
              Password
            </label>

            <div className="admin-password-wrapper">

              <input
                id="admin-password"
                type={showPassword ? "text" : "password"}
                placeholder="Enter your password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="current-password"
                disabled={loading || forgotLoading}
                required
              />

              <button
                type="button"
                className="admin-password-toggle"
                onClick={() =>
                  setShowPassword((value) => !value)
                }
                aria-label={
                  showPassword
                    ? "Hide password"
                    : "Show password"
                }
              >
                {showPassword ? "Hide" : "Show"}
              </button>

            </div>

          </div>

          {/* FORGOT PASSWORD */}

          <div className="admin-login-forgot">

            <button
              type="button"
              onClick={handleForgotPassword}
              disabled={forgotLoading || loading}
            >
              {forgotLoading
                ? "Sending..."
                : "Forgot Password?"}
            </button>

          </div>

          {/* LOGIN BUTTON */}

          <button
            type="submit"
            className="admin-login-button"
            disabled={
              loading ||
              forgotLoading ||
              (
                !isSuperAdminLogin &&
                (
                  companiesLoading ||
                  !selectedCompany ||
                  companies.length === 0
                )
              )
            }
          >
            {loading ? "Signing In..." : "Sign In"}
          </button>

        </form>

        {/* FOOTER */}

        <div className="admin-login-footer">

          <span>
            {isSuperAdminLogin
              ? "Secure Platform Owner Access"
              : "Secure Company Administrator Access"}
          </span>

          <p>
            © 2026 ActiveWatch DMS. All rights reserved.
          </p>

        </div>

      </div>

    </div>
  );
}

export default AdminLogin;