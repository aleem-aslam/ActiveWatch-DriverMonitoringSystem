
import React, {
  useEffect,
  useState
} from "react";

import {
  ShieldCheck,
  Users,
  UserCheck,
  UserX,
  UserPlus,
  UserRound,
  Search,
  RefreshCw,
  Eye,
  EyeOff,
  Pencil,
  Power,
  X,
  Building2,
  Mail,
  LockKeyhole,
  CheckCircle2,
  AlertCircle,
  CalendarDays,
  KeyRound
} from "lucide-react";

import {
  collection,
  getDocs,
  doc,
  updateDoc,
  query,
  where
} from "firebase/firestore";

import {
  sendPasswordResetEmail
} from "firebase/auth";

import {
  auth,
  db
} from "../firebase";

import {
  createCompanyAdmin
} from "../Services/adminService";

import "./CreateCompanyAdmin.css";


// =====================================================
// INITIAL FORM
// =====================================================

const initialForm = {
  name: "",
  email: "",
  password: "",
  confirmPassword: "",
  companyId: ""
};


// =====================================================
// MAIN COMPONENT
// =====================================================

export default function CreateCompanyAdmin() {

  // ===================================================
  // STATES
  // ===================================================

  const [admins, setAdmins] = useState([]);
  const [companies, setCompanies] = useState([]);

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const [search, setSearch] = useState("");
  const [companyFilter, setCompanyFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");

  const [modal, setModal] = useState(null);
  const [selectedAdmin, setSelectedAdmin] = useState(null);

  const [form, setForm] = useState(initialForm);

  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] =
    useState(false);

  const [success, setSuccess] = useState("");
  const [error, setError] = useState("");
  const [formError, setFormError] = useState("");


  // ===================================================
  // FETCH ADMINISTRATORS AND COMPANIES
  // ===================================================

  const fetchData = async () => {

    setLoading(true);
    setError("");

    try {

      const adminsQuery = query(
        collection(db, "admins"),
        where("accountType", "==", "company_admin")
      );

      const [adminsSnapshot, companiesSnapshot] =
        await Promise.all([
          getDocs(adminsQuery),
          getDocs(collection(db, "companies"))
        ]);

      const adminsData = adminsSnapshot.docs.map(
        (item) => ({
          ...item.data(),
          documentId: item.id
        })
      );

      const companiesData = companiesSnapshot.docs.map(
        (item) => ({
          ...item.data(),
          documentId: item.id
        })
      );

      adminsData.sort((a, b) =>
        (a.name || a.email || "").localeCompare(
          b.name || b.email || ""
        )
      );

      companiesData.sort((a, b) =>
        (a.name || "").localeCompare(b.name || "")
      );

      setAdmins(adminsData);
      setCompanies(companiesData);

    } catch (err) {

      console.error(
        "Error fetching administrators:",
        err
      );

      setError(
        err.code === "permission-denied"
          ? "You do not have permission to access administrator records."
          : "Unable to load administrators and companies."
      );

    } finally {

      setLoading(false);

    }

  };


  // ===================================================
  // INITIAL DATA LOADING
  // ===================================================

  useEffect(() => {

    fetchData();

  }, []);


  // ===================================================
  // COMPANY HELPERS
  // ===================================================

  const getCompanyName = (companyId) => {

    const company = companies.find(
      (item) => item.documentId === companyId
    );

    return company?.name || "Unknown Company";

  };


  const activeCompanies = companies.filter(
    (company) => company.active === true
  );


  // ===================================================
  // FORMAT DATE
  // ===================================================

  const formatDate = (timestamp) => {

    if (!timestamp) return "Not available";

    try {

      const date =
        typeof timestamp.toDate === "function"
          ? timestamp.toDate()
          : new Date(timestamp);

      if (Number.isNaN(date.getTime())) {
        return "Not available";
      }

      return date.toLocaleDateString("en-GB", {
        day: "2-digit",
        month: "short",
        year: "numeric"
      });

    } catch {

      return "Not available";

    }

  };


  // ===================================================
  // STATISTICS
  // ===================================================

  const totalAdmins = admins.length;

  const activeAdmins = admins.filter(
    (admin) => admin.active === true
  ).length;

  const inactiveAdmins = admins.filter(
    (admin) => admin.active === false
  ).length;


  // ===================================================
  // SEARCH AND FILTERING
  // ===================================================

  const filteredAdmins = admins.filter((admin) => {

    const searchValue = search.trim().toLowerCase();

    const matchesSearch =

      (admin.name || "")
        .toLowerCase()
        .includes(searchValue) ||

      (admin.email || "")
        .toLowerCase()
        .includes(searchValue) ||

      getCompanyName(admin.companyId)
        .toLowerCase()
        .includes(searchValue);

    const matchesCompany =

      companyFilter === "all" ||

      admin.companyId === companyFilter;

    const matchesStatus =

      statusFilter === "all" ||

      (
        statusFilter === "active" &&
        admin.active === true
      ) ||

      (
        statusFilter === "inactive" &&
        admin.active === false
      );

    return (
      matchesSearch &&
      matchesCompany &&
      matchesStatus
    );

  });


  // ===================================================
  // FORM INPUT HANDLER
  // ===================================================

  const handleChange = (event) => {

    const { name, value } = event.target;

    setForm((previous) => ({
      ...previous,
      [name]: value
    }));

    setFormError("");

  };


  // ===================================================
  // OPEN CREATE ADMINISTRATOR MODAL
  // ===================================================

  const openCreateModal = () => {

    setForm({ ...initialForm });

    setSelectedAdmin(null);

    setFormError("");
    setSuccess("");
    setError("");

    setShowPassword(false);
    setShowConfirmPassword(false);

    setModal("create");

  };


  // ===================================================
  // OPEN VIEW ADMINISTRATOR MODAL
  // ===================================================

  const openViewModal = (admin) => {

    setSelectedAdmin(admin);

    setFormError("");

    setModal("view");

  };


  // ===================================================
  // OPEN EDIT ADMINISTRATOR MODAL
  // ===================================================

  const openEditModal = (admin) => {

    setSelectedAdmin(admin);

    setForm({
      ...initialForm,
      name: admin.name || "",
      email: admin.email || "",
      companyId: admin.companyId || ""
    });

    setFormError("");
    setSuccess("");
    setError("");

    setModal("edit");

  };


  // ===================================================
  // OPEN STATUS CONFIRMATION MODAL
  // ===================================================

  const openStatusModal = (admin) => {

    setSelectedAdmin(admin);

    setFormError("");
    setSuccess("");
    setError("");

    setModal("status");

  };


  // ===================================================
  // OPEN PASSWORD RESET MODAL
  // ===================================================

  const openResetModal = (admin) => {

    setSelectedAdmin(admin);

    setFormError("");
    setSuccess("");
    setError("");

    setModal("reset");

  };


  // ===================================================
  // CLOSE MODAL
  // ===================================================

  const closeModal = () => {

    if (submitting) return;

    setModal(null);
    setSelectedAdmin(null);
    setForm({ ...initialForm });
    setFormError("");
    setShowPassword(false);
    setShowConfirmPassword(false);

  };


  // ===================================================
  // ESCAPE KEY SUPPORT
  // ===================================================

  useEffect(() => {

    const handleEscape = (event) => {

      if (event.key === "Escape" && !submitting) {

        setModal(null);
        setSelectedAdmin(null);
        setForm({ ...initialForm });
        setFormError("");
        setShowPassword(false);
        setShowConfirmPassword(false);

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

  }, [submitting]);


  // ===================================================
  // FIREBASE ERROR HANDLING
  // ===================================================

  const getErrorMessage = (err) => {

    switch (err.code) {

      case "auth/email-already-in-use":

        return "An account with this email already exists.";

      case "auth/invalid-email":

        return "Please enter a valid email address.";

      case "auth/weak-password":

        return "The password does not meet Firebase requirements.";

      case "auth/password-does-not-meet-requirements":

        return "Please choose a stronger password.";

      case "auth/network-request-failed":

        return "Network error. Check your internet connection.";

      case "auth/too-many-requests":

        return "Too many requests. Please try again later.";

      case "permission-denied":

        return "You do not have permission to perform this action.";

      case "auth/user-not-found":

        return "The administrator account was not found.";

      default:

        return err.message ||
          "Something went wrong. Please try again.";

    }

  };


  // ===================================================
  // CREATE COMPANY ADMINISTRATOR
  // ===================================================

  const handleCreateAdmin = async (event) => {

    event.preventDefault();

    if (submitting) return;

    setFormError("");
    setSuccess("");

    const name = form.name.trim();
    const email = form.email.trim().toLowerCase();

    if (!name) {

      setFormError(
        "Please enter the administrator's full name."
      );

      return;

    }

    if (!email) {

      setFormError("Please enter an email address.");

      return;

    }

    if (!form.companyId) {

      setFormError("Please select a company.");

      return;

    }

    const company = activeCompanies.find(
      (item) => item.documentId === form.companyId
    );

    if (!company) {

      setFormError(
        "Please select an active company."
      );

      return;

    }

    if (form.password.length < 6) {

      setFormError(
        "Password must contain at least 6 characters."
      );

      return;

    }

    if (form.password !== form.confirmPassword) {

      setFormError("Passwords do not match.");

      return;

    }

    const duplicateEmail = admins.some(
      (admin) =>
        (admin.email || "").toLowerCase() === email
    );

    if (duplicateEmail) {

      setFormError(
        "An administrator with this email already exists."
      );

      return;

    }

    setSubmitting(true);

    try {

      // Use the existing administrator service.
      // The service uses secondaryAuth to preserve
      // the primary Super Admin session.

      await createCompanyAdmin({

        name,

        email,

        password: form.password,

        companyId: form.companyId

      });

      setSuccess(
        "Company administrator created successfully."
      );

      setForm({ ...initialForm });

      setShowPassword(false);
      setShowConfirmPassword(false);

      setModal(null);

      await fetchData();

    } catch (err) {

      console.error(
        "Administrator creation error:",
        err
      );

      setFormError(getErrorMessage(err));

    } finally {

      setSubmitting(false);

    }

  };


  // ===================================================
  // UPDATE ADMINISTRATOR
  // ===================================================

  const handleUpdateAdmin = async (event) => {

    event.preventDefault();

    if (!selectedAdmin || submitting) return;

    setFormError("");

    if (!form.name.trim()) {

      setFormError(
        "Please enter the administrator's full name."
      );

      return;

    }

    if (!form.companyId) {

      setFormError("Please select a company.");

      return;

    }

    const validCompany = companies.find(
      (company) =>
        company.documentId === form.companyId &&
        (
          company.active === true ||
          company.documentId === selectedAdmin.companyId
        )
    );

    if (!validCompany) {

      setFormError(
        "Please select a valid company."
      );

      return;

    }

    setSubmitting(true);

    try {

      const adminRef = doc(
        db,
        "admins",
        selectedAdmin.documentId
      );

      await updateDoc(adminRef, {

        name: form.name.trim(),

        companyId: form.companyId

      });

      setSuccess(
        "Administrator information updated successfully."
      );

      setModal(null);
      setSelectedAdmin(null);
      setForm({ ...initialForm });

      await fetchData();

    } catch (err) {

      console.error(
        "Administrator update error:",
        err
      );

      setFormError(getErrorMessage(err));

    } finally {

      setSubmitting(false);

    }

  };


  // ===================================================
  // ACTIVATE / DEACTIVATE ADMINISTRATOR
  // ===================================================

  const handleToggleStatus = async () => {

    if (!selectedAdmin || submitting) return;

    setFormError("");
    setSubmitting(true);

    try {

      const newStatus =
        selectedAdmin.active !== true;

      const adminRef = doc(
        db,
        "admins",
        selectedAdmin.documentId
      );

      await updateDoc(adminRef, {

        active: newStatus

      });

      setSuccess(
        newStatus
          ? "Administrator activated successfully."
          : "Administrator deactivated successfully."
      );

      setModal(null);
      setSelectedAdmin(null);

      await fetchData();

    } catch (err) {

      console.error(
        "Administrator status error:",
        err
      );

      setFormError(getErrorMessage(err));

    } finally {

      setSubmitting(false);

    }

  };


  // ===================================================
  // SEND PASSWORD RESET EMAIL
  // ===================================================

  const handlePasswordReset = async () => {

    if (!selectedAdmin?.email || submitting) return;

    setFormError("");
    setSubmitting(true);

    try {

      await sendPasswordResetEmail(
        auth,
        selectedAdmin.email
      );

      setSuccess(
        `Password reset request submitted for ${selectedAdmin.email}.`
      );

      setModal(null);
      setSelectedAdmin(null);

    } catch (err) {

      console.error(
        "Password reset error:",
        err
      );

      setFormError(getErrorMessage(err));

    } finally {

      setSubmitting(false);

    }

  };


  // ===================================================
  // PAGE INTERFACE
  // ===================================================

  return (

    <div className="ca-page">

      {/* =============================================
          PAGE HEADER
      ============================================= */}

      <div className="ca-page-header">

        <div className="ca-heading">

          <div className="ca-heading-icon">

            <ShieldCheck size={28} />

          </div>

          <div>

            <span className="ca-eyebrow">

              SUPER ADMINISTRATION

            </span>

            <h1>Company Administrators</h1>

            <p>
              Manage administrator accounts and company access.
            </p>

          </div>

        </div>


        <div className="ca-header-actions">

          <button
            type="button"
            className="ca-secondary-btn"
            onClick={fetchData}
            disabled={loading || submitting}
          >

            <RefreshCw
              size={17}
              className={loading ? "ca-spinning" : ""}
            />

            Refresh

          </button>


          <button
            type="button"
            className="ca-primary-btn"
            onClick={openCreateModal}
            disabled={loading || submitting}
          >

            <UserPlus size={18} />

            Add Administrator

          </button>

        </div>

      </div>


      {/* =============================================
          SUCCESS MESSAGE
      ============================================= */}

      {success && (

        <div
          className="ca-success-message"
          role="status"
        >

          <CheckCircle2 size={20} />

          <span>{success}</span>

          <button
            type="button"
            onClick={() => setSuccess("")}
            aria-label="Dismiss message"
          >

            <X size={18} />

          </button>

        </div>

      )}


      {/* =============================================
          ERROR MESSAGE
      ============================================= */}

      {error && (

        <div
          className="ca-error-message"
          role="alert"
        >

          <AlertCircle size={20} />

          <span>{error}</span>

          <button
            type="button"
            onClick={() => setError("")}
            aria-label="Dismiss error"
          >

            <X size={18} />

          </button>

        </div>

      )}


      {/* =============================================
          STATISTICS CARDS
      ============================================= */}

      <div className="ca-stats-grid">


        {/* TOTAL ADMINISTRATORS */}

        <div className="ca-stat-card">

          <div className="ca-stat-icon teal">

            <Users size={24} />

          </div>

          <div>

            <span>Total Administrators</span>

            <h2>{loading || error ? "—" : totalAdmins}</h2>

            <p>Registered company administrators</p>

          </div>

        </div>


        {/* ACTIVE ADMINISTRATORS */}

        <div className="ca-stat-card">

          <div className="ca-stat-icon green">

            <UserCheck size={24} />

          </div>

          <div>

            <span>Active Administrators</span>

            <h2>{loading || error ? "—" : activeAdmins}</h2>

            <p>Accounts marked as active</p>

          </div>

        </div>


        {/* INACTIVE ADMINISTRATORS */}

        <div className="ca-stat-card">

          <div className="ca-stat-icon red">

            <UserX size={24} />

          </div>

          <div>

            <span>Inactive Administrators</span>

            <h2>{loading || error ? "—" : inactiveAdmins}</h2>

            <p>Accounts marked as inactive</p>

          </div>

        </div>


        {/* REGISTERED COMPANIES */}

        <div className="ca-stat-card">

          <div className="ca-stat-icon blue">

            <Building2 size={24} />

          </div>

          <div>

            <span>Registered Companies</span>

            <h2>{loading || error ? "—" : companies.length}</h2>

            <p>Companies on the platform</p>

          </div>

        </div>

      </div>


      {/* =============================================
          ADMINISTRATORS TABLE
      ============================================= */}

      <div className="ca-table-card">

        <div className="ca-table-header">

          <div>

            <h2>Registered Administrators</h2>

            <p>
              View and manage company administrator accounts.
            </p>

          </div>

          <span className="ca-record-count">

            {loading || error
              ? "—"
              : `${totalAdmins} Administrators`}

          </span>

        </div>


        {/* SEARCH AND FILTERS */}

        <div className="ca-toolbar">

          <div className="ca-search">

            <Search size={19} />

            <input
              type="text"
              placeholder="Search administrators..."
              value={search}
              onChange={(event) =>
                setSearch(event.target.value)
              }
              aria-label="Search administrators"
            />

          </div>


          {/* COMPANY FILTER */}

          <div className="ca-filter">

            <select
              value={companyFilter}
              onChange={(event) =>
                setCompanyFilter(event.target.value)
              }
              aria-label="Filter by company"
            >

              <option value="all">

                All Companies

              </option>

              {companies.map((company) => (

                <option
                  key={company.documentId}
                  value={company.documentId}
                >

                  {company.name}

                </option>

              ))}

            </select>

          </div>


          {/* STATUS FILTER */}

          <div className="ca-filter">

            <select
              value={statusFilter}
              onChange={(event) =>
                setStatusFilter(event.target.value)
              }
              aria-label="Filter by status"
            >

              <option value="all">All Status</option>

              <option value="active">Active</option>

              <option value="inactive">Inactive</option>

            </select>

          </div>

        </div>


        {/* TABLE */}

        <div className="ca-table-responsive">

          <table className="ca-table">

            <thead>

              <tr>

                <th>Administrator</th>

                <th>Company</th>

                <th>Role</th>

                <th>Created Date</th>

                <th>Status</th>

                <th>Actions</th>

              </tr>

            </thead>


            <tbody>

              {/* LOADING STATE */}

              {loading ? (

                <tr>

                  <td
                    colSpan={6}
                    className="ca-empty-state"
                  >

                    <RefreshCw
                      size={30}
                      className="ca-spinning"
                    />

                    <h3>Loading administrators...</h3>

                    <p>
                      Retrieving records from Firebase.
                    </p>

                  </td>

                </tr>

              ) : error ? (

                <tr>

                  <td
                    colSpan={6}
                    className="ca-empty-state"
                  >

                    <AlertCircle size={32} />

                    <h3>Unable to load records</h3>

                    <p>
                      Check your connection or Firebase permissions.
                    </p>

                  </td>

                </tr>

              ) : filteredAdmins.length === 0 ? (

                <tr>

                  <td
                    colSpan={6}
                    className="ca-empty-state"
                  >

                    <Users size={38} />

                    <h3>No administrators found</h3>

                    <p>
                      Create an administrator or adjust your filters.
                    </p>

                  </td>

                </tr>

              ) : (

                filteredAdmins.map((admin) => (

                  <tr key={admin.documentId}>


                    {/* ADMINISTRATOR INFORMATION */}

                    <td>

                      <div className="ca-admin-cell">

                        <div className="ca-admin-avatar">

                          <UserRound size={21} />

                        </div>

                        <div>

                          <strong>

                            {admin.name || "Company Administrator"}

                          </strong>

                          <span>

                            {admin.email || "No email"}

                          </span>

                        </div>

                      </div>

                    </td>


                    {/* COMPANY */}

                    <td>

                      <div className="ca-company-cell">

                        <Building2 size={16} />

                        <span>

                          {getCompanyName(admin.companyId)}

                        </span>

                      </div>

                    </td>


                    {/* ROLE */}

                    <td>

                      <span className="ca-role-badge">

                        <ShieldCheck size={14} />

                        Company Admin

                      </span>

                    </td>


                    {/* CREATED DATE */}

                    <td>

                      <div className="ca-date-cell">

                        <CalendarDays size={15} />

                        {formatDate(admin.createdAt)}

                      </div>

                    </td>


                    {/* ACCOUNT STATUS */}

                    <td>

                      <span
                        className={`ca-status-badge ${
                          admin.active === true
                            ? "active"
                            : admin.active === false
                            ? "inactive"
                            : "unknown"
                        }`}
                      >

                        <span className="ca-status-dot" />

                        {admin.active === true
                          ? "Active"
                          : admin.active === false
                          ? "Inactive"
                          : "Unknown"}

                      </span>

                    </td>


                    {/* ACTION BUTTONS */}

                    <td>

                      <div className="ca-row-actions">


                        {/* VIEW */}

                        <button
                          type="button"
                          className="ca-action-btn"
                          title="View Administrator"
                          aria-label="View Administrator"
                          onClick={() =>
                            openViewModal(admin)
                          }
                        >

                          <Eye size={17} />

                        </button>


                        {/* EDIT */}

                        <button
                          type="button"
                          className="ca-action-btn"
                          title="Edit Administrator"
                          aria-label="Edit Administrator"
                          onClick={() =>
                            openEditModal(admin)
                          }
                        >

                          <Pencil size={16} />

                        </button>


                        {/* PASSWORD RESET */}

                        <button
                          type="button"
                          className="ca-action-btn reset"
                          title="Reset Password"
                          aria-label="Reset Password"
                          disabled={!admin.email}
                          onClick={() =>
                            openResetModal(admin)
                          }
                        >

                          <KeyRound size={17} />

                        </button>


                        {/* ACTIVATE / DEACTIVATE */}

                        <button
                          type="button"
                          className={`ca-action-btn ${
                            admin.active === true
                              ? "deactivate"
                              : "activate"
                          }`}
                          title={
                            admin.active === true
                              ? "Deactivate Administrator"
                              : "Activate Administrator"
                          }
                          aria-label={
                            admin.active === true
                              ? "Deactivate Administrator"
                              : "Activate Administrator"
                          }
                          onClick={() =>
                            openStatusModal(admin)
                          }
                        >

                          <Power size={17} />

                        </button>

                      </div>

                    </td>

                  </tr>

                ))

              )}

            </tbody>

          </table>

        </div>


        {/* TABLE FOOTER */}

        <div className="ca-table-footer">

          {loading || error ? (

            <span>Administrator records unavailable</span>

          ) : (

            <span>

              Showing {filteredAdmins.length} of{" "}
              {totalAdmins} administrators

            </span>

          )}

        </div>

      </div>


      {/* =============================================
          MODAL CONTAINER
      ============================================= */}

      {modal && (

        <div className="ca-modal-backdrop">

          <div
            className="ca-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="ca-modal-title"
          >


            {/* MODAL HEADER */}

            <div className="ca-modal-header">

              <h2 id="ca-modal-title">

                {modal === "create" &&
                  "Create Company Administrator"}

                {modal === "edit" &&
                  "Edit Administrator"}

                {modal === "view" &&
                  "Administrator Details"}

                {modal === "status" &&
                  (
                    selectedAdmin?.active === true
                      ? "Deactivate Administrator"
                      : "Activate Administrator"
                  )}

                {modal === "reset" &&
                  "Reset Administrator Password"}

              </h2>

              <button
                type="button"
                className="ca-close-btn"
                onClick={closeModal}
                disabled={submitting}
                aria-label="Close modal"
              >

                <X size={22} />

              </button>

            </div>


            {/* =========================================
                CREATE AND EDIT ADMINISTRATOR FORM
            ========================================= */}

            {(modal === "create" || modal === "edit") && (

              <form
                className="ca-form"
                onSubmit={
                  modal === "create"
                    ? handleCreateAdmin
                    : handleUpdateAdmin
                }
              >


                <div className="ca-form-banner">

                  <div className="ca-form-banner-icon">

                    <ShieldCheck size={25} />

                  </div>

                  <div>

                    <strong>

                      Company Administrator

                    </strong>

                    <p>

                      {modal === "create"
                        ? "Register a new company administrator account."
                        : "Update administrator information and company assignment."}

                    </p>

                  </div>

                </div>


                {/* FULL NAME */}

                <div className="ca-form-group">

                  <label htmlFor="ca-name">

                    Full Name

                    <span>*</span>

                  </label>

                  <div className="ca-input-wrapper">

                    <UserRound size={18} />

                    <input
                      id="ca-name"
                      type="text"
                      name="name"
                      value={form.name}
                      onChange={handleChange}
                      placeholder="Enter administrator name"
                      autoComplete="name"
                      disabled={submitting}
                      required
                    />

                  </div>

                </div>


                {/* EMAIL ADDRESS */}

                <div className="ca-form-group">

                  <label htmlFor="ca-email">

                    Email Address

                    <span>*</span>

                  </label>

                  <div className="ca-input-wrapper">

                    <Mail size={18} />

                    <input
                      id="ca-email"
                      type="email"
                      name="email"
                      value={form.email}
                      onChange={handleChange}
                      placeholder="Enter email address"
                      autoComplete="email"
                      disabled={
                        modal === "edit" || submitting
                      }
                      required
                    />

                  </div>

                  {modal === "edit" && (

                    <small>

                      The Firebase Authentication email cannot
                      be changed from this form.

                    </small>

                  )}

                </div>


                {/* PASSWORD FIELDS */}

                {modal === "create" && (

                  <>


                    {/* PASSWORD */}

                    <div className="ca-form-group">

                      <label htmlFor="ca-password">

                        Password

                        <span>*</span>

                      </label>

                      <div className="ca-input-wrapper">

                        <LockKeyhole size={18} />

                        <input
                          id="ca-password"
                          type={
                            showPassword
                              ? "text"
                              : "password"
                          }
                          name="password"
                          value={form.password}
                          onChange={handleChange}
                          placeholder="Enter password"
                          autoComplete="new-password"
                          minLength={6}
                          disabled={submitting}
                          required
                        />

                        <button
                          type="button"
                          className="ca-password-toggle"
                          onClick={() =>
                            setShowPassword(
                              (previous) => !previous
                            )
                          }
                          aria-label={
                            showPassword
                              ? "Hide password"
                              : "Show password"
                          }
                        >

                          {showPassword ? (

                            <EyeOff size={18} />

                          ) : (

                            <Eye size={18} />

                          )}

                        </button>

                      </div>

                      <small>

                        Use a strong password with at least
                        6 characters.

                      </small>

                    </div>


                    {/* CONFIRM PASSWORD */}

                    <div className="ca-form-group">

                      <label htmlFor="ca-confirm-password">

                        Confirm Password

                        <span>*</span>

                      </label>

                      <div className="ca-input-wrapper">

                        <LockKeyhole size={18} />

                        <input
                          id="ca-confirm-password"
                          type={
                            showConfirmPassword
                              ? "text"
                              : "password"
                          }
                          name="confirmPassword"
                          value={form.confirmPassword}
                          onChange={handleChange}
                          placeholder="Confirm password"
                          autoComplete="new-password"
                          disabled={submitting}
                          required
                        />

                        <button
                          type="button"
                          className="ca-password-toggle"
                          onClick={() =>
                            setShowConfirmPassword(
                              (previous) => !previous
                            )
                          }
                          aria-label={
                            showConfirmPassword
                              ? "Hide password confirmation"
                              : "Show password confirmation"
                          }
                        >

                          {showConfirmPassword ? (

                            <EyeOff size={18} />

                          ) : (

                            <Eye size={18} />

                          )}

                        </button>

                      </div>

                    </div>

                  </>

                )}


                {/* ASSIGN COMPANY */}

                <div className="ca-form-group">

                  <label htmlFor="ca-company">

                    Assign Company

                    <span>*</span>

                  </label>

                  <div className="ca-input-wrapper">

                    <Building2 size={18} />

                    <select
                      id="ca-company"
                      name="companyId"
                      value={form.companyId}
                      onChange={handleChange}
                      disabled={submitting}
                      required
                    >

                      <option value="">

                        Select a company

                      </option>

                      {companies
                        .filter(
                          (company) =>
                            company.active === true ||
                            (
                              modal === "edit" &&
                              company.documentId ===
                                selectedAdmin?.companyId
                            )
                        )
                        .map((company) => (

                          <option
                            key={company.documentId}
                            value={company.documentId}
                          >

                            {company.name}

                            {company.active !== true
                              ? " (Inactive)"
                              : ""}

                          </option>

                        ))}

                    </select>

                  </div>

                  {activeCompanies.length === 0 && (

                    <small className="ca-warning-text">

                      No active companies available.
                      Create or activate a company first.

                    </small>

                  )}

                </div>


                {/* ACCOUNT TYPE */}

                <div className="ca-form-group">

                  <label htmlFor="ca-account-type">

                    Account Type

                  </label>

                  <div className="ca-input-wrapper">

                    <ShieldCheck size={18} />

                    <input
                      id="ca-account-type"
                      type="text"
                      value="Company Administrator"
                      disabled
                    />

                  </div>

                </div>


                {/* INFORMATION MESSAGE */}

                <div className="ca-form-info">

                  <ShieldCheck size={20} />

                  <span>

                    {modal === "create"
                      ? "Account creation uses the secondary Firebase Authentication service."
                      : "Changes update the administrator's Firestore profile and company assignment."}

                  </span>

                </div>


                {/* FORM ERROR */}

                {formError && (

                  <div
                    className="ca-form-error"
                    role="alert"
                  >

                    <AlertCircle size={18} />

                    {formError}

                  </div>

                )}


                {/* FORM ACTIONS */}

                <div className="ca-modal-actions">

                  <button
                    type="button"
                    className="ca-secondary-btn"
                    onClick={closeModal}
                    disabled={submitting}
                  >

                    Cancel

                  </button>


                  <button
                    type="submit"
                    className="ca-primary-btn"
                    disabled={
                      submitting ||
                      (
                        modal === "create" &&
                        activeCompanies.length === 0
                      )
                    }
                  >

                    {submitting ? (

                      <RefreshCw
                        size={17}
                        className="ca-spinning"
                      />

                    ) : modal === "create" ? (

                      <UserPlus size={17} />

                    ) : (

                      <CheckCircle2 size={17} />

                    )}

                    {submitting
                      ? "Saving..."
                      : modal === "create"
                      ? "Create Administrator"
                      : "Save Changes"}

                  </button>

                </div>

              </form>

            )}


            {/* =========================================
                VIEW ADMINISTRATOR DETAILS
            ========================================= */}

            {modal === "view" && selectedAdmin && (

              <div className="ca-admin-details">


                <div className="ca-detail-profile">

                  <div className="ca-detail-avatar">

                    <UserRound size={36} />

                  </div>

                  <h3>

                    {selectedAdmin.name ||
                      "Company Administrator"}

                  </h3>

                  <p>

                    {selectedAdmin.email || "No email"}

                  </p>

                  <span
                    className={`ca-status-badge ${
                      selectedAdmin.active === true
                        ? "active"
                        : selectedAdmin.active === false
                        ? "inactive"
                        : "unknown"
                    }`}
                  >

                    <span className="ca-status-dot" />

                    {selectedAdmin.active === true
                      ? "Active"
                      : selectedAdmin.active === false
                      ? "Inactive"
                      : "Unknown"}

                  </span>

                </div>


                <div className="ca-detail-grid">

                  <div>

                    <label>Full Name</label>

                    <strong>

                      {selectedAdmin.name || "Not available"}

                    </strong>

                  </div>


                  <div>

                    <label>Email Address</label>

                    <strong>

                      {selectedAdmin.email || "Not available"}

                    </strong>

                  </div>


                  <div>

                    <label>Assigned Company</label>

                    <strong>

                      {getCompanyName(
                        selectedAdmin.companyId
                      )}

                    </strong>

                  </div>


                  <div>

                    <label>Company ID</label>

                    <strong>

                      {selectedAdmin.companyId ||
                        "Not assigned"}

                    </strong>

                  </div>


                  <div>

                    <label>Account Type</label>

                    <strong>

                      Company Administrator

                    </strong>

                  </div>


                  <div>

                    <label>Role</label>

                    <strong>

                      {selectedAdmin.role ||
                        "Not available"}

                    </strong>

                  </div>


                  <div>

                    <label>Created Date</label>

                    <strong>

                      {formatDate(
                        selectedAdmin.createdAt
                      )}

                    </strong>

                  </div>


                  <div>

                    <label>Administrator UID</label>

                    <strong className="ca-uid-text">

                      {selectedAdmin.documentId}

                    </strong>

                  </div>

                </div>


                <div className="ca-modal-actions">

                  <button
                    type="button"
                    className="ca-secondary-btn"
                    onClick={closeModal}
                  >

                    Close

                  </button>

                  <button
                    type="button"
                    className="ca-primary-btn"
                    onClick={() =>
                      openEditModal(selectedAdmin)
                    }
                  >

                    <Pencil size={16} />

                    Edit Administrator

                  </button>

                </div>

              </div>

            )}


            {/* =========================================
                STATUS CONFIRMATION
            ========================================= */}

            {modal === "status" && selectedAdmin && (

              <div className="ca-confirm-content">

                <div
                  className={`ca-confirm-icon ${
                    selectedAdmin.active === true
                      ? "danger"
                      : "success"
                  }`}
                >

                  {selectedAdmin.active === true ? (

                    <UserX size={32} />

                  ) : (

                    <UserCheck size={32} />

                  )}

                </div>


                <h3>

                  {selectedAdmin.active === true
                    ? "Deactivate this administrator?"
                    : "Activate this administrator?"}

                </h3>


                <p>

                  You are about to{" "}

                  {selectedAdmin.active === true
                    ? "deactivate"
                    : "activate"}

                  {" "}

                  <strong>

                    {selectedAdmin.name ||
                      selectedAdmin.email}

                  </strong>.

                </p>


                <div className="ca-form-info">

                  <AlertCircle size={20} />

                  <span>

                    {selectedAdmin.active === true
                      ? "This marks the administrator as inactive in Firestore. Existing sessions are not immediately revoked."
                      : "This marks the administrator as active in Firestore."}

                    {" "}The account and its records will not
                    be deleted.

                  </span>

                </div>


                {formError && (

                  <div
                    className="ca-form-error"
                    role="alert"
                  >

                    <AlertCircle size={18} />

                    {formError}

                  </div>

                )}


                <div className="ca-modal-actions">

                  <button
                    type="button"
                    className="ca-secondary-btn"
                    onClick={closeModal}
                    disabled={submitting}
                  >

                    Cancel

                  </button>


                  <button
                    type="button"
                    className={
                      selectedAdmin.active === true
                        ? "ca-danger-btn"
                        : "ca-primary-btn"
                    }
                    onClick={handleToggleStatus}
                    disabled={submitting}
                  >

                    <Power size={17} />

                    {submitting
                      ? "Updating..."
                      : selectedAdmin.active === true
                      ? "Deactivate"
                      : "Activate"}

                  </button>

                </div>

              </div>

            )}


            {/* =========================================
                PASSWORD RESET CONFIRMATION
            ========================================= */}

            {modal === "reset" && selectedAdmin && (

              <div className="ca-confirm-content">

                <div className="ca-confirm-icon reset">

                  <KeyRound size={32} />

                </div>

                <h3>Send password reset email?</h3>

                <p>

                  A password reset will be requested for:

                </p>

                <strong className="ca-reset-email">

                  {selectedAdmin.email}

                </strong>


                <div className="ca-form-info">

                  <Mail size={20} />

                  <span>

                    The administrator can use the Firebase
                    password reset link to choose a new password.
                    Their current password will not be displayed.

                  </span>

                </div>


                {formError && (

                  <div
                    className="ca-form-error"
                    role="alert"
                  >

                    <AlertCircle size={18} />

                    {formError}

                  </div>

                )}


                <div className="ca-modal-actions">

                  <button
                    type="button"
                    className="ca-secondary-btn"
                    onClick={closeModal}
                    disabled={submitting}
                  >

                    Cancel

                  </button>

                  <button
                    type="button"
                    className="ca-primary-btn"
                    onClick={handlePasswordReset}
                    disabled={submitting}
                  >

                    <Mail size={17} />

                    {submitting
                      ? "Sending..."
                      : "Send Reset Email"}

                  </button>

                </div>

              </div>

            )}

          </div>

        </div>

      )}

    </div>

  );

}
