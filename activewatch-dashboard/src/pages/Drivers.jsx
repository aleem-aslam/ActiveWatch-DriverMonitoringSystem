import React, {
  useEffect,
  useMemo,
  useState
} from "react";

import {
  Users,
  UserRound,
  UserPlus,
  Truck,
  Activity,
  ShieldCheck,
  Search,
  RefreshCw,
  Download,
  Eye,
  EyeOff,
  X,
  Mail,
  Phone,
  CalendarDays,
  Building2,
  AlertCircle,
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Gauge,
  Clock,
  Hash,
  Pencil,
  KeyRound,
  UserCheck,
  UserX,
  CheckCircle2,
  LockKeyhole
} from "lucide-react";

import {
  collection,
  doc,
  getDoc,
  getDocFromServer,
  query,
  where,
  onSnapshot,
  runTransaction
} from "firebase/firestore";

import {
  onAuthStateChanged,
  sendPasswordResetEmail
} from "firebase/auth";

import { auth, db } from "../firebase";
import { createDriver } from "../Services/driverService";

import "./Drivers.css";

const PAGE_SIZE = 10;

// =====================================================
// DEFAULT DRIVER FORM
// =====================================================

const EMPTY_FORM = {
  fullName: "",
  email: "",
  password: "",
  confirmPassword: "",
  phone: "",
  age: "",
  gender: "",
  experienceYears: 0,
  licenseNumber: "",
  licenseExpiry: "",
  vehicleBrand: "",
  vehicleModel: "",
  vehicleYear: "",
  registrationNumber: ""
};

// =====================================================
// HELPER FUNCTIONS
// =====================================================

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

function getDriverName(driver) {
  return (
    driver.fullName ||
    driver.name ||
    driver.email ||
    "Unknown Driver"
  );
}

function getVehicleName(driver) {
  const vehicle = driver.vehicle || {};

  return (
    [vehicle.brand, vehicle.model]
      .filter(Boolean)
      .join(" ") ||
    vehicle.registrationNumber ||
    (
      typeof driver.profile?.vehicle === "string"
        ? driver.profile.vehicle
        : ""
    ) ||
    "Not assigned"
  );
}

function getInitials(name) {
  return String(name || "Driver")
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word.charAt(0).toUpperCase())
    .join("");
}

function formatEventType(type) {
  if (!type) return "No recorded event";

  const rawType = String(type).toUpperCase();

  if (rawType.includes("DROWS")) {
    return "Drowsiness Detected";
  }

  if (rawType === "FCW") {
    return "Forward Collision Warning";
  }

  return rawType
    .replace(/_/g, " ")
    .toLowerCase()
    .replace(/\b\w/g, (letter) =>
      letter.toUpperCase()
    );
}

function formatNumber(value, unit = "") {
  if (
    typeof value !== "number" ||
    !Number.isFinite(value)
  ) {
    return "Not available";
  }

  return `${value.toFixed(1)}${unit ? ` ${unit}` : ""}`;
}

function csvCell(value) {
  let text = String(value ?? "");

  if (/^[\s]*[=+\-@]/.test(text)) {
    text = "'" + text;
  }

  return `"${text.replace(/"/g, '""')}"`;
}

function clean(value) {
  return String(value ?? "").trim();
}

function getErrorMessage(error) {
  switch (error?.code) {
    case "auth/email-already-in-use":
      return "This email address is already registered.";

    case "auth/invalid-email":
      return "Please enter a valid email address.";

    case "auth/weak-password":
      return "Please enter a stronger password.";

    case "auth/network-request-failed":
      return "Network error. Check your internet connection.";

    case "auth/too-many-requests":
      return "Too many requests. Please try again later.";

    case "permission-denied":
    case "firestore/permission-denied":
      return "Firebase permission denied. Check your Firestore security rules.";

    case "auth/operation-not-allowed":
      return "Email and password authentication is not enabled.";

    default:
      return error?.message || "An unexpected error occurred.";
  }
}

// =====================================================
// VERIFY COMPANY ADMIN
// =====================================================

async function verifyCompanyAdmin(expectedCompanyId) {
  const currentUser = auth.currentUser;

  if (!currentUser) {
    throw new Error("Please sign in again.");
  }

  const adminSnapshot = await getDocFromServer(
    doc(db, "admins", currentUser.uid)
  );

  if (!adminSnapshot.exists()) {
    throw new Error("Administrator account not found.");
  }

  const admin = adminSnapshot.data();

  if (
    admin.role !== "admin" ||
    admin.accountType !== "company_admin" ||
    admin.active !== true ||
    !admin.companyId ||
    admin.companyId !== expectedCompanyId
  ) {
    throw new Error("Company administrator access denied.");
  }

  const companySnapshot = await getDocFromServer(
    doc(db, "companies", admin.companyId)
  );

  if (
    !companySnapshot.exists() ||
    companySnapshot.data().active !== true
  ) {
    throw new Error("Your company account is inactive.");
  }

  return {
    adminUid: currentUser.uid,
    companyId: admin.companyId
  };
}

// =====================================================
// REUSABLE FORM FIELD
// =====================================================

function FormField({
  label,
  name,
  value,
  onChange,
  type = "text",
  placeholder = "",
  required = false,
  disabled = false,
  min,
  max,
  step,
  children
}) {
  return (
    <div className="cd-form-group">
      <label htmlFor={`cd-field-${name}`}>
        {label}

        {required && (
          <span className="cd-required"> *</span>
        )}
      </label>

      {children || (
        <input
          id={`cd-field-${name}`}
          name={name}
          type={type}
          value={value ?? ""}
          onChange={onChange}
          placeholder={placeholder}
          required={required}
          disabled={disabled}
          min={min}
          max={max}
          step={step}
        />
      )}
    </div>
  );
}

// =====================================================
// REUSABLE DETAIL ITEM
// =====================================================

function DetailItem({
  label,
  value,
  icon: Icon,
  fullWidth = false
}) {
  return (
    <div
      className={`cd-detail-item ${
        fullWidth ? "cd-full-width" : ""
      }`}
    >
      <label>
        {Icon && <Icon size={15} />}
        {label}
      </label>

      <strong>
        {value === null ||
        value === undefined ||
        value === ""
          ? "Not available"
          : value}
      </strong>
    </div>
  );
}

// =====================================================
// MAIN DRIVERS COMPONENT
// =====================================================

function Drivers() {
  // COMPANY INFORMATION

  const [companyName, setCompanyName] = useState("");
  const [companyId, setCompanyId] = useState("");

  // FIREBASE DATA

  const [assignments, setAssignments] = useState([]);
  const [profiles, setProfiles] = useState({});
  const [fleetRecords, setFleetRecords] = useState({});

  // SEARCH AND FILTERS

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [vehicleFilter, setVehicleFilter] = useState("all");
  const [currentPage, setCurrentPage] = useState(1);

  // LOADING AND ERROR STATES

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);
  const [lastUpdated, setLastUpdated] = useState(null);

  // DRIVER DETAILS

  const [selectedUid, setSelectedUid] = useState(null);

  // ADD AND EDIT DRIVER MODAL

  const [formMode, setFormMode] = useState(null);
  const [formData, setFormData] = useState({
    ...EMPTY_FORM
  });

  const [editingDriver, setEditingDriver] = useState(null);
  const [showPassword, setShowPassword] = useState(false);

  // ACTION CONFIRMATION

  const [confirmAction, setConfirmAction] = useState(null);

  // FORM STATES

  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState("");

  // NOTIFICATION

  const [notification, setNotification] = useState(null);

  // ===================================================
  // NOTIFICATION
  // ===================================================

  const notify = (type, message) => {
    setNotification({
      type,
      message
    });
  };

  useEffect(() => {
    if (!notification) return;

    const timer = setTimeout(() => {
      setNotification(null);
    }, 7000);

    return () => clearTimeout(timer);
  }, [notification]);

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
        setCompanyName("");
        setCompanyId("");

        setFormMode(null);
        setEditingDriver(null);
        setConfirmAction(null);
        setFormData({ ...EMPTY_FORM });
        setFormError("");
        setShowPassword(false);
        setNotification(null);

        const isCurrent = () =>
          !disposed && generation === authGeneration;

        if (!currentUser) {
          setError(
            "Please sign in to access driver management."
          );

          setLoading(false);
          return;
        }

        try {
          // Verify administrator account.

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

          // Retrieve only current company assignments.

          const assignmentsQuery = query(
            collection(db, "driverAssignments"),
            where("companyId", "==", currentCompanyId)
          );

          unsubscribeAssignments = onSnapshot(
            assignmentsQuery,

            (snapshot) => {
              if (!isCurrent()) return;

              const assignmentVersion =
                ++assignmentGeneration;

              clearDriverListeners();
              resetData();

              setLoading(true);
              setError("");

              const isAssignmentCurrent = () =>
                isCurrent() &&
                assignmentVersion === assignmentGeneration;

              const records = snapshot.docs
                .map((assignmentDocument) => ({
                  ...assignmentDocument.data(),
                  documentId: assignmentDocument.id
                }))
                .filter(
                  (assignment) =>
                    typeof assignment.uid === "string" &&
                    assignment.uid.trim() !== "" &&
                    !assignment.uid.includes("/")
                );

              const uniqueIds = new Set(
                records.map((record) => record.uid)
              );

              if (
                records.length !== snapshot.size ||
                uniqueIds.size !== records.length
              ) {
                setError(
                  "Invalid or duplicate driver assignments found."
                );

                setLoading(false);
                return;
              }

              setAssignments(records);

              // Only active assignments load personal
              // information and fleet telemetry.

              const activeRecords = records.filter(
                (assignment) => assignment.active === true
              );

              if (activeRecords.length === 0) {
                setLoading(false);
                setLastUpdated(new Date());
                return;
              }

              const pending = new Set();

              activeRecords.forEach(({ uid }) => {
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

              const handleListenerError = (key, err) => {
                if (!isAssignmentCurrent()) return;

                console.error("Driver listener error:", err);

                setError(
                  "Some driver data could not be loaded. Check Firebase permissions."
                );

                markReady(key);
              };

              activeRecords.forEach(({ uid }) => {
                // DRIVER PROFILE

                const unsubscribeProfile = onSnapshot(
                  doc(db, "users", uid),

                  (profileSnapshot) => {
                    if (!isAssignmentCurrent()) return;

                    setProfiles((previous) => {
                      const updated = { ...previous };

                      if (profileSnapshot.exists()) {
                        updated[uid] =
                          profileSnapshot.data();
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

                // FLEET RECORD

                const unsubscribeFleet = onSnapshot(
                  doc(db, "fleetDrivers", uid),

                  (fleetSnapshot) => {
                    if (!isAssignmentCurrent()) return;

                    setFleetRecords((previous) => {
                      const updated = { ...previous };

                      if (fleetSnapshot.exists()) {
                        updated[uid] =
                          fleetSnapshot.data();
                      } else {
                        delete updated[uid];
                      }

                      return updated;
                    });

                    markReady(`${uid}:fleet`);
                  },

                  (err) =>
                    handleListenerError(
                      `${uid}:fleet`,
                      err
                    )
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

              console.error("Assignment listener:", err);

              setError(
                "Unable to retrieve company driver assignments."
              );

              setLoading(false);
            }
          );
        } catch (err) {
          if (!isCurrent()) return;

          console.error("Driver management error:", err);

          setError(
            err.message ||
            "Unable to load company drivers."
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
  // COMBINE DRIVER INFORMATION
  // ===================================================

  const drivers = useMemo(() => {
    return assignments
      .map((assignment) => {
        const uid = assignment.uid;
        const active = assignment.active === true;

        const profile = active
          ? profiles[uid] || {}
          : {};

        const fleet = active
          ? fleetRecords[uid] || null
          : null;

        return {
          uid,
          documentId: assignment.documentId,
          companyId: assignment.companyId,
          assignedAt: assignment.assignedAt,
          active,

          name: active
            ? getDriverName(profile)
            : "Inactive Assignment",

          email: profile.email || "Not available",

          phone:
            profile.phone ||
            profile.phoneNumber ||
            "Not available",

          accountStatus:
            profile.accountStatus || "Not available",

          vehicle: active
            ? getVehicleName(profile)
            : "Not available",

          registrationNumber:
            profile.vehicle?.registrationNumber ||
            "Not available",

          vehicleBrand:
            profile.vehicle?.brand || "Not available",

          vehicleModel:
            profile.vehicle?.model || "Not available",

          vehicleYear:
            profile.vehicle?.year || "Not available",

          driverProfile: profile.driverProfile || {},

          rawProfile: profile,

          profileExists: Boolean(
            active && profiles[uid]
          ),

          fleetExists: Boolean(fleet),

          lastEvent: fleet?.lastEvent || null
        };
      })
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [assignments, profiles, fleetRecords]);

  // ===================================================
  // STATISTICS
  // ===================================================

  const totalDrivers = drivers.length;

  const activeDrivers = drivers.filter(
    (driver) => driver.active
  ).length;

  const inactiveDrivers = drivers.filter(
    (driver) => !driver.active
  ).length;

  const assignedVehicles = drivers.filter(
    (driver) =>
      driver.active &&
      driver.profileExists &&
      driver.vehicle !== "Not assigned"
  ).length;

  const totalFleetRecords = drivers.filter(
    (driver) => driver.fleetExists
  ).length;

  const stats = [
    {
      label: "Total Drivers",
      value: totalDrivers,
      icon: Users,
      color: "teal",
      description: "Company driver assignments"
    },
    {
      label: "Active Assignments",
      value: activeDrivers,
      icon: ShieldCheck,
      color: "green",
      description: `${inactiveDrivers} inactive assignments`
    },
    {
      label: "Assigned Vehicles",
      value: assignedVehicles,
      icon: Truck,
      color: "blue",
      description: "Drivers with vehicle profiles"
    },
    {
      label: "Fleet Records",
      value: totalFleetRecords,
      icon: Activity,
      color: "purple",
      description: "Drivers with recorded telemetry"
    }
  ];

  // ===================================================
  // SEARCH AND FILTERS
  // ===================================================

  const filteredDrivers = useMemo(() => {
    const keyword = search.trim().toLowerCase();

    return drivers.filter((driver) => {
      const matchesSearch = [
        driver.name,
        driver.email,
        driver.phone,
        driver.uid,
        driver.vehicle,
        driver.registrationNumber
      ].some((value) =>
        String(value || "")
          .toLowerCase()
          .includes(keyword)
      );

      const matchesStatus =
        statusFilter === "all" ||
        (
          statusFilter === "active" &&
          driver.active
        ) ||
        (
          statusFilter === "inactive" &&
          !driver.active
        );

      const hasVehicle =
        driver.active &&
        driver.profileExists &&
        driver.vehicle !== "Not assigned";

      const matchesVehicle =
        vehicleFilter === "all" ||
        (
          vehicleFilter === "assigned" &&
          hasVehicle
        ) ||
        (
          vehicleFilter === "unassigned" &&
          driver.active &&
          driver.profileExists &&
          !hasVehicle
        );

      return (
        matchesSearch &&
        matchesStatus &&
        matchesVehicle
      );
    });
  }, [
    drivers,
    search,
    statusFilter,
    vehicleFilter
  ]);

  useEffect(() => {
    setCurrentPage(1);
  }, [search, statusFilter, vehicleFilter]);

  const totalPages = Math.max(
    1,
    Math.ceil(filteredDrivers.length / PAGE_SIZE)
  );

  const safePage = Math.min(currentPage, totalPages);

  const startIndex = (safePage - 1) * PAGE_SIZE;

  const paginatedDrivers = filteredDrivers.slice(
    startIndex,
    startIndex + PAGE_SIZE
  );

  const selectedDriver = drivers.find(
    (driver) => driver.uid === selectedUid
  );

  const canManage =
    Boolean(companyId) &&
    !loading &&
    !error &&
    !submitting;

  // ===================================================
  // OPEN ADD DRIVER MODAL
  // ===================================================

  const openAddDriver = () => {
    if (!canManage) return;

    setSelectedUid(null);
    setEditingDriver(null);
    setFormData({ ...EMPTY_FORM });
    setFormError("");
    setShowPassword(false);
    setFormMode("create");
  };

  // ===================================================
  // OPEN EDIT DRIVER MODAL
  // ===================================================

  const openEditDriver = (driver) => {
    if (
      !canManage ||
      !driver.active ||
      !driver.profileExists
    ) {
      return;
    }

    const profile = driver.rawProfile || {};
    const personal = profile.driverProfile || {};
    const vehicle = profile.vehicle || {};

    setSelectedUid(null);
    setEditingDriver(driver);

    setFormData({
      ...EMPTY_FORM,

      fullName: profile.fullName || "",
      email: profile.email || "",
      phone: profile.phone || "",

      age: personal.age ?? "",
      gender: personal.gender || "",

      experienceYears:
        personal.experienceYears ?? 0,

      licenseNumber:
        personal.licenseNumber || "",

      licenseExpiry:
        personal.licenseExpiry || "",

      vehicleBrand: vehicle.brand || "",
      vehicleModel: vehicle.model || "",
      vehicleYear: vehicle.year || "",

      registrationNumber:
        vehicle.registrationNumber || ""
    });

    setFormError("");
    setShowPassword(false);
    setFormMode("edit");
  };

  // ===================================================
  // CLOSE DRIVER FORM
  // ===================================================

  const closeDriverForm = () => {
    if (submitting) return;

    setFormMode(null);
    setEditingDriver(null);
    setFormData({ ...EMPTY_FORM });
    setFormError("");
    setShowPassword(false);
  };

  // ===================================================
  // HANDLE FORM INPUT
  // ===================================================

  const handleFormChange = (event) => {
    const { name, value } = event.target;

    setFormData((previous) => ({
      ...previous,
      [name]: value
    }));

    setFormError("");
  };

  // ===================================================
  // VALIDATE DRIVER FORM
  // ===================================================

  const validateForm = () => {
    if (!clean(formData.fullName)) {
      return "Driver full name is required.";
    }

    if (
      formMode === "create" &&
      !clean(formData.email)
    ) {
      return "Email address is required.";
    }

    if (
      formMode === "create" &&
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(
        clean(formData.email)
      )
    ) {
      return "Please enter a valid email address.";
    }

    if (formMode === "create") {
      if (formData.password.length < 6) {
        return "Password must contain at least 6 characters.";
      }

      if (
        formData.password !==
        formData.confirmPassword
      ) {
        return "Passwords do not match.";
      }
    }

    if (formData.age !== "") {
      const age = Number(formData.age);

      if (
        !Number.isInteger(age) ||
        age < 18 ||
        age > 100
      ) {
        return "Please enter a valid driver age.";
      }
    }

    const experience = Number(
      formData.experienceYears || 0
    );

    if (
      !Number.isInteger(experience) ||
      experience < 0 ||
      experience > 80
    ) {
      return "Please enter valid driving experience.";
    }

    if (
      formData.age !== "" &&
      experience > Number(formData.age)
    ) {
      return "Driving experience cannot exceed the driver's age.";
    }

    if (formData.vehicleYear !== "") {
      const year = Number(formData.vehicleYear);

      if (
        !Number.isInteger(year) ||
        year < 1900 ||
        year > new Date().getFullYear() + 1
      ) {
        return "Please enter a valid vehicle year.";
      }
    }

    return "";
  };

  // ===================================================
  // UPDATE EXISTING DRIVER PROFILE
  // ===================================================

  async function updateDriverProfile(driver, data) {
    const admin = await verifyCompanyAdmin(companyId);

    const adminRef = doc(
      db,
      "admins",
      admin.adminUid
    );

    const companyRef = doc(
      db,
      "companies",
      admin.companyId
    );

    const assignmentRef = doc(
      db,
      "driverAssignments",
      driver.documentId
    );

    const profileRef = doc(
      db,
      "users",
      driver.uid
    );

    await runTransaction(db, async (transaction) => {
      const adminSnapshot =
        await transaction.get(adminRef);

      const companySnapshot =
        await transaction.get(companyRef);

      const assignmentSnapshot =
        await transaction.get(assignmentRef);

      const profileSnapshot =
        await transaction.get(profileRef);

      const currentAdmin = adminSnapshot.data();
      const currentCompany = companySnapshot.data();
      const assignment = assignmentSnapshot.data();

      if (
        auth.currentUser?.uid !== admin.adminUid ||
        !adminSnapshot.exists() ||
        currentAdmin.role !== "admin" ||
        currentAdmin.accountType !== "company_admin" ||
        currentAdmin.active !== true ||
        currentAdmin.companyId !== admin.companyId ||
        !companySnapshot.exists() ||
        currentCompany.active !== true
      ) {
        throw new Error(
          "Administrator authorization has changed."
        );
      }

      if (
        !assignmentSnapshot.exists() ||
        assignment.uid !== driver.uid ||
        assignment.companyId !== admin.companyId ||
        assignment.active !== true
      ) {
        throw new Error(
          "This driver is no longer actively assigned to your company."
        );
      }

      if (!profileSnapshot.exists()) {
        throw new Error(
          "Driver profile does not exist."
        );
      }

      // Update only selected profile fields.
      // Preserve settings, statistics and incident records.

      transaction.update(profileRef, {
        fullName: clean(data.fullName),
        phone: clean(data.phone),

        "driverProfile.age": clean(data.age),
        "driverProfile.gender": clean(data.gender),

        "driverProfile.experienceYears":
          Number(data.experienceYears || 0),

        "driverProfile.licenseNumber":
          clean(data.licenseNumber),

        "driverProfile.licenseExpiry":
          clean(data.licenseExpiry),

        "vehicle.brand": clean(data.vehicleBrand),
        "vehicle.model": clean(data.vehicleModel),
        "vehicle.year": clean(data.vehicleYear),

        "vehicle.registrationNumber":
          clean(data.registrationNumber)
      });
    });
  }

  // ===================================================
  // CREATE OR EDIT DRIVER
  // ===================================================

  const handleDriverSubmit = async (event) => {
    event.preventDefault();

    if (submitting || !companyId) return;

    const validationError = validateForm();

    if (validationError) {
      setFormError(validationError);
      return;
    }

    setSubmitting(true);
    setFormError("");

    const operationAdminUid = auth.currentUser?.uid;

    try {
      await verifyCompanyAdmin(companyId);

      if (formMode === "create") {
        const result = await createDriver({
          fullName: clean(formData.fullName),
          email: clean(formData.email),
          password: formData.password,
          phone: clean(formData.phone),
          age: clean(formData.age),
          gender: clean(formData.gender),

          experienceYears:
            Number(formData.experienceYears || 0),

          licenseNumber:
            clean(formData.licenseNumber),

          licenseExpiry:
            clean(formData.licenseExpiry),

          vehicleBrand:
            clean(formData.vehicleBrand),

          vehicleModel:
            clean(formData.vehicleModel),

          vehicleYear:
            clean(formData.vehicleYear),

          registrationNumber:
            clean(formData.registrationNumber)
        });

        if (
          auth.currentUser?.uid !== operationAdminUid
        ) {
          return;
        }

        notify(
          "success",
          `${result.fullName} has been registered successfully.`
        );

        setSearch("");
        setStatusFilter("all");
        setVehicleFilter("all");
        setCurrentPage(1);

      } else if (
        formMode === "edit" &&
        editingDriver
      ) {
        await updateDriverProfile(
          editingDriver,
          formData
        );

        if (
          auth.currentUser?.uid !== operationAdminUid
        ) {
          return;
        }

        notify(
          "success",
          "Driver information updated successfully."
        );

      } else {
        throw new Error("Invalid driver operation.");
      }

      setFormMode(null);
      setEditingDriver(null);
      setFormData({ ...EMPTY_FORM });
      setShowPassword(false);

    } catch (err) {
      console.error("Driver form error:", err);

      if (
        auth.currentUser?.uid === operationAdminUid
      ) {
        setFormError(getErrorMessage(err));
      }

    } finally {
      setSubmitting(false);
    }
  };

  // ===================================================
  // OPEN CONFIRMATION MODAL
  // ===================================================

  const openConfirmation = (type, driver) => {
    if (!canManage) return;

    setSelectedUid(null);
    setFormError("");

    setConfirmAction({
      type,
      driver
    });
  };

  // ===================================================
  // ACTIVATE / DEACTIVATE DRIVER ASSIGNMENT
  // ===================================================

  async function changeDriverStatus(driver, active) {
    const admin = await verifyCompanyAdmin(companyId);

    const adminRef = doc(
      db,
      "admins",
      admin.adminUid
    );

    const companyRef = doc(
      db,
      "companies",
      admin.companyId
    );

    const assignmentRef = doc(
      db,
      "driverAssignments",
      driver.documentId
    );

    await runTransaction(db, async (transaction) => {
      const adminSnapshot =
        await transaction.get(adminRef);

      const companySnapshot =
        await transaction.get(companyRef);

      const assignmentSnapshot =
        await transaction.get(assignmentRef);

      const currentAdmin = adminSnapshot.data();
      const currentCompany = companySnapshot.data();
      const assignment = assignmentSnapshot.data();

      if (
        auth.currentUser?.uid !== admin.adminUid ||
        !adminSnapshot.exists() ||
        currentAdmin.role !== "admin" ||
        currentAdmin.accountType !== "company_admin" ||
        currentAdmin.active !== true ||
        currentAdmin.companyId !== admin.companyId ||
        !companySnapshot.exists() ||
        currentCompany.active !== true
      ) {
        throw new Error(
          "Administrator authorization has changed."
        );
      }

      if (
        !assignmentSnapshot.exists() ||
        assignment.uid !== driver.uid ||
        assignment.companyId !== admin.companyId
      ) {
        throw new Error(
          "This driver is not assigned to your company."
        );
      }

      if (
        (assignment.active === true) !== driver.active
      ) {
        throw new Error(
          "Assignment status has changed. Please refresh and try again."
        );
      }

      // Only change assignment status.
      // Do not delete any driver data.

      transaction.update(assignmentRef, {
        active
      });
    });
  }

  // ===================================================
  // SEND DRIVER PASSWORD RESET EMAIL
  // ===================================================

  async function resetDriverPassword(driver) {
    const admin = await verifyCompanyAdmin(companyId);

    const assignmentSnapshot =
      await getDocFromServer(
        doc(
          db,
          "driverAssignments",
          driver.documentId
        )
      );

    const assignment = assignmentSnapshot.data();

    if (
      !assignmentSnapshot.exists() ||
      assignment.uid !== driver.uid ||
      assignment.companyId !== admin.companyId ||
      assignment.active !== true
    ) {
      throw new Error(
        "Driver is not actively assigned to your company."
      );
    }

    const profileSnapshot =
      await getDocFromServer(
        doc(db, "users", driver.uid)
      );

    if (!profileSnapshot.exists()) {
      throw new Error("Driver profile not found.");
    }

    const email = profileSnapshot.data().email;

    if (!email) {
      throw new Error(
        "Driver email address is not available."
      );
    }

    if (
      auth.currentUser?.uid !== admin.adminUid
    ) {
      throw new Error(
        "Administrator session has changed."
      );
    }

    await sendPasswordResetEmail(auth, email);
  }

  // ===================================================
  // HANDLE CONFIRMED ACTION
  // ===================================================

  const handleConfirmedAction = async () => {
    if (!confirmAction || submitting) return;

    const { type, driver } = confirmAction;

    const operationAdminUid = auth.currentUser?.uid;

    setSubmitting(true);
    setFormError("");

    try {
      if (type === "activate") {
        await changeDriverStatus(driver, true);

        if (
          auth.currentUser?.uid !== operationAdminUid
        ) return;

        notify(
          "success",
          "Driver assignment activated successfully."
        );
      }

      if (type === "deactivate") {
        await changeDriverStatus(driver, false);

        if (
          auth.currentUser?.uid !== operationAdminUid
        ) return;

        notify(
          "success",
          "Driver assignment deactivated successfully."
        );
      }

      if (type === "password") {
        await resetDriverPassword(driver);

        if (
          auth.currentUser?.uid !== operationAdminUid
        ) return;

        notify(
          "success",
          "Password reset request submitted successfully."
        );
      }

      setConfirmAction(null);

    } catch (err) {
      console.error("Driver action error:", err);

      if (
        auth.currentUser?.uid === operationAdminUid
      ) {
        setFormError(getErrorMessage(err));
      }

    } finally {
      setSubmitting(false);
    }
  };

  // ===================================================
  // CLOSE MODALS WITH ESCAPE
  // ===================================================

  useEffect(() => {
    const handleKeyDown = (event) => {
      if (
        event.key !== "Escape" ||
        submitting
      ) {
        return;
      }

      setSelectedUid(null);
      setFormMode(null);
      setEditingDriver(null);
      setConfirmAction(null);
      setFormData({ ...EMPTY_FORM });
      setFormError("");
      setShowPassword(false);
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
  }, [submitting]);

  // ===================================================
  // EXPORT CSV
  // ===================================================

  const exportDrivers = () => {
    if (loading || error) return;

    const rows = [
      [
        "Driver UID",
        "Driver Name",
        "Email",
        "Phone",
        "Vehicle",
        "Registration Number",
        "Company ID",
        "Assignment Status",
        "Assigned Date",
        "Latest Event"
      ],

      ...filteredDrivers.map((driver) => [
        driver.uid,
        driver.name,
        driver.email,
        driver.phone,
        driver.vehicle,
        driver.registrationNumber,
        driver.companyId,
        driver.active ? "Active" : "Inactive",
        formatDate(driver.assignedAt),
        formatEventType(driver.lastEvent?.type)
      ])
    ];

    const csv = rows
      .map((row) => row.map(csvCell).join(","))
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
    link.download = "activewatch-company-drivers.csv";

    document.body.appendChild(link);
    link.click();
    link.remove();

    setTimeout(
      () => URL.revokeObjectURL(url),
      1000
    );
  };

  const resetFilters = () => {
    setSearch("");
    setStatusFilter("all");
    setVehicleFilter("all");
    setCurrentPage(1);
  };

  const displayValue = (value) =>
    loading ? "..." : error ? "—" : value;

  // ===================================================
  // RENDER
  // ===================================================

  return (
    <div className="cd-page">

      {/* ========================================= */}
      {/* NOTIFICATION                              */}
      {/* ========================================= */}

      {notification && (
        <div
          className={`cd-notification ${notification.type}`}
          role="status"
        >
          {notification.type === "success" ? (
            <CheckCircle2 size={23} />
          ) : (
            <AlertCircle size={23} />
          )}

          <div>
            <strong>
              {notification.type === "success"
                ? "Success"
                : "Notification"}
            </strong>

            <p>{notification.message}</p>
          </div>

          <button
            type="button"
            onClick={() => setNotification(null)}
            aria-label="Close notification"
          >
            <X size={18} />
          </button>
        </div>
      )}

      {/* ========================================= */}
      {/* PAGE HEADER                               */}
      {/* ========================================= */}

      <div className="cd-page-header">
        <div className="cd-heading">

          <span className="cd-eyebrow">
            FLEET MANAGEMENT
          </span>

          <h1>Driver Management</h1>

          <p>
            Register and manage company drivers,
            vehicle profiles and recorded safety activity.
          </p>

        </div>

        <div className="cd-header-actions">

          <button
            type="button"
            className="cd-secondary-button"
            onClick={exportDrivers}
            disabled={
              loading ||
              Boolean(error) ||
              filteredDrivers.length === 0
            }
          >
            <Download size={17} />
            Export CSV
          </button>

          <button
            type="button"
            className="cd-secondary-button"
            onClick={() =>
              setRefreshKey(
                (previous) => previous + 1
              )
            }
            disabled={loading || submitting}
          >
            <RefreshCw
              size={17}
              className={
                loading ? "cd-spinning" : ""
              }
            />

            {loading ? "Loading..." : "Refresh"}
          </button>

          <button
            type="button"
            className="cd-primary-button"
            onClick={openAddDriver}
            disabled={!canManage}
          >
            <UserPlus size={18} />
            Add Driver
          </button>

        </div>
      </div>

      {/* ========================================= */}
      {/* COMPANY INFORMATION                       */}
      {/* ========================================= */}

      <div className="cd-company-banner">

        <div className="cd-company-info">

          <div className="cd-company-icon">
            <Building2 size={23} />
          </div>

          <div>
            <h3>
              {companyName || "Company Workspace"}
            </h3>

            <p>
              {companyId
                ? `Company ID: ${companyId}`
                : "Retrieving company information"}
            </p>
          </div>

        </div>

        <div className="cd-company-label">
          <ShieldCheck size={17} />
          Company Drivers
        </div>

      </div>

      {/* ========================================= */}
      {/* ERROR MESSAGE                             */}
      {/* ========================================= */}

      {error && (
        <div className="cd-error" role="alert">

          <AlertCircle size={20} />

          <div>
            <strong>
              Unable to load complete driver data
            </strong>

            <p>{error}</p>
          </div>

        </div>
      )}

      {/* ========================================= */}
      {/* STATISTICS                                */}
      {/* ========================================= */}

      <div className="cd-stats-grid">

        {stats.map((stat) => {
          const Icon = stat.icon;

          return (
            <div
              className="cd-stat-card"
              key={stat.label}
            >

              <div
                className={`cd-stat-icon ${stat.color}`}
              >
                <Icon
                  size={23}
                  strokeWidth={1.9}
                />
              </div>

              <div className="cd-stat-value">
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

      {/* ========================================= */}
      {/* DRIVER TABLE                              */}
      {/* ========================================= */}

      <section className="cd-table-card">

        <div className="cd-card-header">

          <div>
            <h2>Company Drivers</h2>

            <p>
              Manage drivers registered and assigned
              to your company.
            </p>
          </div>

          <span className="cd-record-count">
            {displayValue(totalDrivers)} Drivers
          </span>

        </div>

        {/* SEARCH AND FILTERS */}

        <div className="cd-toolbar">

          <div className="cd-search">

            <Search size={18} />

            <input
              type="search"
              placeholder="Search name, email, UID or vehicle..."
              value={search}
              onChange={(event) =>
                setSearch(event.target.value)
              }
              aria-label="Search company drivers"
            />

            {search && (
              <button
                type="button"
                onClick={() => setSearch("")}
                aria-label="Clear search"
              >
                <X size={16} />
              </button>
            )}

          </div>

          <select
            className="cd-filter"
            value={statusFilter}
            onChange={(event) =>
              setStatusFilter(event.target.value)
            }
            aria-label="Filter assignment status"
          >
            <option value="all">
              All Status
            </option>

            <option value="active">
              Active
            </option>

            <option value="inactive">
              Inactive
            </option>
          </select>

          <select
            className="cd-filter"
            value={vehicleFilter}
            onChange={(event) =>
              setVehicleFilter(event.target.value)
            }
            aria-label="Filter vehicle assignment"
          >
            <option value="all">
              All Vehicles
            </option>

            <option value="assigned">
              Assigned
            </option>

            <option value="unassigned">
              Not Assigned
            </option>
          </select>

          <button
            type="button"
            className="cd-reset-button"
            onClick={resetFilters}
          >
            Reset
          </button>

        </div>

        {/* DRIVER TABLE */}

        <div className="cd-table-wrapper">

          <table className="cd-table">

            <thead>
              <tr>
                <th>Driver</th>
                <th>Vehicle</th>
                <th>Assignment Status</th>
                <th>Fleet Record</th>
                <th>Assigned Date</th>
                <th>Actions</th>
              </tr>
            </thead>

            <tbody>

              {!loading &&
                !error &&
                paginatedDrivers.map((driver) => (

                  <tr key={driver.uid}>

                    {/* DRIVER */}

                    <td>

                      <div className="cd-driver-cell">

                        <div className="cd-driver-avatar">
                          {getInitials(driver.name)}
                        </div>

                        <div className="cd-driver-info">

                          <strong>
                            {driver.name}
                          </strong>

                          <span>
                            {driver.active
                              ? driver.email
                              : driver.uid}
                          </span>

                        </div>

                      </div>

                    </td>

                    {/* VEHICLE */}

                    <td>

                      <div className="cd-vehicle-cell">

                        <Truck size={17} />

                        <div>

                          <strong>
                            {driver.vehicle}
                          </strong>

                          <span>
                            {driver.registrationNumber}
                          </span>

                        </div>

                      </div>

                    </td>

                    {/* STATUS */}

                    <td>

                      <span
                        className={`cd-status ${
                          driver.active
                            ? "active"
                            : "inactive"
                        }`}
                      >

                        <i />

                        {driver.active
                          ? "Active"
                          : "Inactive"}

                      </span>

                    </td>

                    {/* FLEET RECORD */}

                    <td>

                      <span
                        className={`cd-fleet-status ${
                          driver.fleetExists
                            ? "available"
                            : ""
                        }`}
                      >

                        <Activity size={15} />

                        {!driver.active
                          ? "Unavailable"
                          : driver.fleetExists
                            ? "Recorded"
                            : "No Record"}

                      </span>

                    </td>

                    {/* ASSIGNED DATE */}

                    <td>

                      <div className="cd-date-cell">

                        <CalendarDays size={15} />

                        {formatDate(
                          driver.assignedAt
                        )}

                      </div>

                    </td>

                    {/* ACTIONS */}

                    <td>

                      <div className="cd-row-actions">

                        {/* VIEW DETAILS */}

                        <button
                          type="button"
                          className="cd-action-button"
                          title="View driver details"
                          aria-label={`View ${driver.name}`}
                          onClick={() =>
                            setSelectedUid(driver.uid)
                          }
                          disabled={submitting}
                        >
                          <Eye size={17} />
                        </button>

                        {/* EDIT DRIVER */}

                        {driver.active &&
                          driver.profileExists && (

                            <button
                              type="button"
                              className="cd-action-button edit"
                              title="Edit driver"
                              aria-label={`Edit ${driver.name}`}
                              onClick={() =>
                                openEditDriver(driver)
                              }
                              disabled={!canManage}
                            >
                              <Pencil size={16} />
                            </button>

                          )}

                        {/* PASSWORD RESET */}

                        {driver.active &&
                          driver.profileExists &&
                          driver.email !== "Not available" && (

                            <button
                              type="button"
                              className="cd-action-button password"
                              title="Reset password"
                              aria-label={`Reset password for ${driver.name}`}
                              onClick={() =>
                                openConfirmation(
                                  "password",
                                  driver
                                )
                              }
                              disabled={!canManage}
                            >
                              <KeyRound size={17} />
                            </button>

                          )}

                        {/* ACTIVATE / DEACTIVATE */}

                        <button
                          type="button"
                          className={`cd-action-button ${
                            driver.active
                              ? "danger"
                              : "success"
                          }`}
                          title={
                            driver.active
                              ? "Deactivate assignment"
                              : "Activate assignment"
                          }
                          aria-label={
                            driver.active
                              ? "Deactivate driver assignment"
                              : "Activate driver assignment"
                          }
                          onClick={() =>
                            openConfirmation(
                              driver.active
                                ? "deactivate"
                                : "activate",
                              driver
                            )
                          }
                          disabled={!canManage}
                        >

                          {driver.active ? (
                            <UserX size={17} />
                          ) : (
                            <UserCheck size={17} />
                          )}

                        </button>

                      </div>

                    </td>

                  </tr>
                ))}

              {/* EMPTY STATE */}

              {(loading ||
                error ||
                filteredDrivers.length === 0) && (

                <tr>

                  <td colSpan={6}>

                    <div className="cd-empty-state">

                      {loading ? (
                        <RefreshCw
                          size={34}
                          className="cd-spinning"
                        />
                      ) : (
                        <Users size={38} />
                      )}

                      <h3>
                        {loading
                          ? "Loading drivers..."
                          : error
                            ? "Driver data unavailable"
                            : totalDrivers === 0
                              ? "No drivers registered"
                              : "No matching drivers"}
                      </h3>

                      <p>
                        {loading
                          ? "Retrieving company records from Firebase."
                          : error
                            ? "Check your Firebase configuration and permissions."
                            : totalDrivers === 0
                              ? "Register your first driver to start managing your company fleet."
                              : "Try changing your search or filters."}
                      </p>

                      {!loading &&
                        !error &&
                        totalDrivers === 0 && (

                          <button
                            type="button"
                            className="cd-primary-button"
                            onClick={openAddDriver}
                            disabled={!canManage}
                          >
                            <UserPlus size={17} />
                            Add First Driver
                          </button>

                        )}

                      {!loading &&
                        !error &&
                        totalDrivers > 0 && (

                          <button
                            type="button"
                            className="cd-secondary-button"
                            onClick={resetFilters}
                          >
                            Clear Filters
                          </button>

                        )}

                    </div>

                  </td>

                </tr>
              )}

            </tbody>

          </table>

        </div>

        {/* PAGINATION */}

        <div className="cd-table-footer">

          <span>
            {loading || error
              ? "Records unavailable"
              : filteredDrivers.length === 0
                ? "Showing 0 drivers"
                : `Showing ${startIndex + 1}–${Math.min(
                    startIndex + PAGE_SIZE,
                    filteredDrivers.length
                  )} of ${filteredDrivers.length} drivers`}
          </span>

          <div className="cd-pagination">

            <button
              type="button"
              disabled={
                safePage <= 1 ||
                loading ||
                Boolean(error)
              }
              onClick={() =>
                setCurrentPage(safePage - 1)
              }
              aria-label="Previous page"
            >
              <ChevronLeft size={18} />
            </button>

            <span>
              {safePage} / {totalPages}
            </span>

            <button
              type="button"
              disabled={
                safePage >= totalPages ||
                loading ||
                Boolean(error)
              }
              onClick={() =>
                setCurrentPage(safePage + 1)
              }
              aria-label="Next page"
            >
              <ChevronRight size={18} />
            </button>

          </div>

        </div>

      </section>

      {/* ========================================= */}
      {/* PAGE FOOTER                               */}
      {/* ========================================= */}

      <div className="cd-footer">

        <span className="cd-sync-status">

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
            ? "Data unavailable or incomplete"
            : loading
              ? "Loading company records"
              : "Real-time listeners enabled"}

        </span>

        <span>
          {lastUpdated
            ? `Last received: ${lastUpdated.toLocaleTimeString()}`
            : "Waiting for data"}
        </span>

      </div>

      {/* ========================================= */}
      {/* ADD / EDIT DRIVER MODAL                   */}
      {/* ========================================= */}

      {formMode && (

        <div
          className="cd-modal-backdrop"
          onClick={closeDriverForm}
        >

          <div
            className="cd-modal cd-form-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="cd-driver-form-title"
            onClick={(event) =>
              event.stopPropagation()
            }
          >

            {/* MODAL HEADER */}

            <div className="cd-modal-header">

              <div className="cd-form-title">

                <div className="cd-form-icon">

                  {formMode === "create" ? (
                    <UserPlus size={24} />
                  ) : (
                    <Pencil size={23} />
                  )}

                </div>

                <div>

                  <h2 id="cd-driver-form-title">
                    {formMode === "create"
                      ? "Add New Driver"
                      : "Edit Driver"}
                  </h2>

                  <p>
                    {formMode === "create"
                      ? "Register a driver for your company."
                      : "Update driver and vehicle information."}
                  </p>

                </div>

              </div>

              <button
                type="button"
                className="cd-close-button"
                onClick={closeDriverForm}
                disabled={submitting}
                aria-label="Close driver form"
              >
                <X size={22} />
              </button>

            </div>

            {/* DRIVER FORM */}

            <form
              className="cd-driver-form"
              onSubmit={handleDriverSubmit}
            >

              <div className="cd-modal-body">

                {/* FORM ERROR */}

                {formError && (

                  <div
                    className="cd-form-error"
                    role="alert"
                  >

                    <AlertCircle size={20} />

                    <p>{formError}</p>

                  </div>

                )}

                {/* ============================= */}
                {/* PERSONAL INFORMATION          */}
                {/* ============================= */}

                <section className="cd-form-section">

                  <div className="cd-form-section-title">

                    <UserRound size={19} />

                    <div>

                      <h3>Personal Information</h3>

                      <p>
                        Driver identity and contact details.
                      </p>

                    </div>

                  </div>

                  <div className="cd-form-grid">

                    <FormField
                      label="Full Name"
                      name="fullName"
                      value={formData.fullName}
                      onChange={handleFormChange}
                      placeholder="Enter full name"
                      required
                      disabled={submitting}
                    />

                    <FormField
                      label="Email Address"
                      name="email"
                      type="email"
                      value={formData.email}
                      onChange={handleFormChange}
                      placeholder="driver@example.com"
                      required={formMode === "create"}
                      disabled={
                        submitting ||
                        formMode === "edit"
                      }
                    />

                    <FormField
                      label="Phone Number"
                      name="phone"
                      type="tel"
                      value={formData.phone}
                      onChange={handleFormChange}
                      placeholder="03XX XXXXXXX"
                      disabled={submitting}
                    />

                    <FormField
                      label="Age"
                      name="age"
                      type="number"
                      value={formData.age}
                      onChange={handleFormChange}
                      placeholder="Enter age"
                      min={18}
                      max={100}
                      disabled={submitting}
                    />

                    <FormField
                      label="Gender"
                      name="gender"
                    >

                      <select
                        id="cd-field-gender"
                        name="gender"
                        value={formData.gender}
                        onChange={handleFormChange}
                        disabled={submitting}
                      >

                        <option value="">
                          Select gender
                        </option>

                        <option value="Male">
                          Male
                        </option>

                        <option value="Female">
                          Female
                        </option>

                        <option value="Other">
                          Other
                        </option>

                        {formData.gender &&
                          ![
                            "Male",
                            "Female",
                            "Other"
                          ].includes(formData.gender) && (

                            <option value={formData.gender}>
                              {formData.gender}
                            </option>

                          )}

                      </select>

                    </FormField>

                  </div>

                  {formMode === "edit" && (

                    <div className="cd-form-note">

                      <LockKeyhole size={16} />

                      Login email cannot be changed
                      through this form.

                    </div>

                  )}

                </section>

                {/* ============================= */}
                {/* LOGIN CREDENTIALS             */}
                {/* ============================= */}

                {formMode === "create" && (

                  <section className="cd-form-section">

                    <div className="cd-form-section-title">

                      <LockKeyhole size={19} />

                      <div>

                        <h3>Login Credentials</h3>

                        <p>
                          Credentials for the ActiveWatch
                          mobile application.
                        </p>

                      </div>

                    </div>

                    <div className="cd-form-grid">

                      <FormField
                        label="Temporary Password"
                        name="password"
                        required
                      >

                        <div className="cd-password-field">

                          <input
                            id="cd-field-password"
                            name="password"
                            type={
                              showPassword
                                ? "text"
                                : "password"
                            }
                            value={formData.password}
                            onChange={handleFormChange}
                            placeholder="Minimum 6 characters"
                            autoComplete="new-password"
                            minLength={6}
                            required
                            disabled={submitting}
                          />

                          <button
                            type="button"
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

                      </FormField>

                      <FormField
                        label="Confirm Password"
                        name="confirmPassword"
                        required
                      >

                        <input
                          id="cd-field-confirmPassword"
                          name="confirmPassword"
                          type={
                            showPassword
                              ? "text"
                              : "password"
                          }
                          value={formData.confirmPassword}
                          onChange={handleFormChange}
                          placeholder="Confirm password"
                          autoComplete="new-password"
                          required
                          disabled={submitting}
                        />

                      </FormField>

                    </div>

                    <div className="cd-form-note">

                      <ShieldCheck size={17} />

                      Share the credentials securely with
                      the driver. Passwords are not stored
                      in Firestore.

                    </div>

                  </section>

                )}

                {/* ============================= */}
                {/* DRIVING INFORMATION           */}
                {/* ============================= */}

                <section className="cd-form-section">

                  <div className="cd-form-section-title">

                    <ShieldCheck size={19} />

                    <div>

                      <h3>Driving Information</h3>

                      <p>
                        Driving experience and license details.
                      </p>

                    </div>

                  </div>

                  <div className="cd-form-grid">

                    <FormField
                      label="Driving Experience (Years)"
                      name="experienceYears"
                      type="number"
                      value={formData.experienceYears}
                      onChange={handleFormChange}
                      placeholder="Enter experience"
                      min={0}
                      max={80}
                      step={1}
                      disabled={submitting}
                    />

                    <FormField
                      label="License Number"
                      name="licenseNumber"
                      value={formData.licenseNumber}
                      onChange={handleFormChange}
                      placeholder="Enter license number"
                      disabled={submitting}
                    />

                    <FormField
                      label="License Expiry"
                      name="licenseExpiry"
                      type="date"
                      value={formData.licenseExpiry}
                      onChange={handleFormChange}
                      disabled={submitting}
                    />

                  </div>

                </section>

                {/* ============================= */}
                {/* VEHICLE INFORMATION           */}
                {/* ============================= */}

                <section className="cd-form-section">

                  <div className="cd-form-section-title">

                    <Truck size={19} />

                    <div>

                      <h3>Vehicle Information</h3>

                      <p>
                        Vehicle associated with this driver.
                      </p>

                    </div>

                  </div>

                  <div className="cd-form-grid">

                    <FormField
                      label="Vehicle Brand"
                      name="vehicleBrand"
                      value={formData.vehicleBrand}
                      onChange={handleFormChange}
                      placeholder="e.g. Suzuki"
                      disabled={submitting}
                    />

                    <FormField
                      label="Vehicle Model"
                      name="vehicleModel"
                      value={formData.vehicleModel}
                      onChange={handleFormChange}
                      placeholder="e.g. Cultus"
                      disabled={submitting}
                    />

                    <FormField
                      label="Vehicle Year"
                      name="vehicleYear"
                      type="number"
                      value={formData.vehicleYear}
                      onChange={handleFormChange}
                      placeholder="e.g. 2018"
                      min={1900}
                      max={
                        new Date().getFullYear() + 1
                      }
                      disabled={submitting}
                    />

                    <FormField
                      label="Registration Number"
                      name="registrationNumber"
                      value={formData.registrationNumber}
                      onChange={handleFormChange}
                      placeholder="e.g. ABC-123"
                      disabled={submitting}
                    />

                  </div>

                </section>

                {/* ============================= */}
                {/* AUTOMATIC COMPANY ASSIGNMENT  */}
                {/* ============================= */}

                <div className="cd-assignment-box">

                  <div className="cd-assignment-icon">
                    <Building2 size={24} />
                  </div>

                  <div>

                    <h3>Company Assignment</h3>

                    <strong>{companyName}</strong>

                    <p>
                      {formMode === "create"
                        ? "The driver will automatically be assigned to your company."
                        : "The driver remains assigned to your company."}
                    </p>

                  </div>

                  <LockKeyhole size={19} />

                </div>

              </div>

              {/* FORM FOOTER */}

              <div className="cd-modal-footer">

                <button
                  type="button"
                  className="cd-secondary-button"
                  onClick={closeDriverForm}
                  disabled={submitting}
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  className="cd-primary-button"
                  disabled={
                    submitting ||
                    !companyId
                  }
                >

                  {submitting ? (

                    <RefreshCw
                      size={18}
                      className="cd-spinning"
                    />

                  ) : formMode === "create" ? (

                    <UserPlus size={18} />

                  ) : (

                    <CheckCircle2 size={18} />

                  )}

                  {submitting
                    ? formMode === "create"
                      ? "Creating Driver..."
                      : "Saving Changes..."
                    : formMode === "create"
                      ? "Create Driver"
                      : "Save Changes"}

                </button>

              </div>

            </form>

          </div>

        </div>

      )}

      {/* ========================================= */}
      {/* DRIVER DETAILS MODAL                      */}
      {/* ========================================= */}

      {selectedDriver && !error && (

        <div
          className="cd-modal-backdrop"
          onClick={() => setSelectedUid(null)}
        >

          <div
            className="cd-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="cd-modal-title"
            onClick={(event) =>
              event.stopPropagation()
            }
          >

            <div className="cd-modal-header">

              <div>

                <h2 id="cd-modal-title">
                  Driver Details
                </h2>

                <p>
                  Driver profile and recorded fleet information
                </p>

              </div>

              <button
                type="button"
                className="cd-close-button"
                onClick={() =>
                  setSelectedUid(null)
                }
                aria-label="Close driver details"
                autoFocus
              >
                <X size={21} />
              </button>

            </div>

            <div className="cd-modal-body">

              {/* PROFILE BANNER */}

              <div className="cd-profile-banner">

                <div className="cd-large-avatar">
                  {getInitials(selectedDriver.name)}
                </div>

                <div className="cd-profile-heading">

                  <h3>{selectedDriver.name}</h3>

                  <p>{selectedDriver.email}</p>

                  <span
                    className={`cd-status ${
                      selectedDriver.active
                        ? "active"
                        : "inactive"
                    }`}
                  >

                    <i />

                    {selectedDriver.active
                      ? "Active Assignment"
                      : "Inactive Assignment"}

                  </span>

                </div>

              </div>

              {/* PERSONAL INFORMATION */}

              <section className="cd-detail-section">

                <h3>
                  <UserRound size={18} />
                  Driver Information
                </h3>

                <div className="cd-detail-grid">

                  <DetailItem
                    label="Full Name"
                    value={selectedDriver.name}
                    icon={UserRound}
                  />

                  <DetailItem
                    label="Email Address"
                    value={selectedDriver.email}
                    icon={Mail}
                  />

                  <DetailItem
                    label="Phone Number"
                    value={selectedDriver.phone}
                    icon={Phone}
                  />

                  <DetailItem
                    label="Company"
                    value={companyName}
                    icon={Building2}
                  />

                  <DetailItem
                    label="Account Status"
                    value={selectedDriver.accountStatus}
                    icon={ShieldCheck}
                  />

                  <DetailItem
                    label="Assigned Date"
                    value={formatDate(
                      selectedDriver.assignedAt
                    )}
                    icon={CalendarDays}
                  />

                  <DetailItem
                    label="Firebase UID"
                    value={selectedDriver.uid}
                    icon={Hash}
                    fullWidth
                  />

                </div>

              </section>

              {/* LICENSE INFORMATION */}

              {selectedDriver.active && (

                <section className="cd-detail-section">

                  <h3>
                    <ShieldCheck size={18} />
                    Driving Information
                  </h3>

                  <div className="cd-detail-grid">

                    <DetailItem
                      label="Age"
                      value={
                        selectedDriver.driverProfile.age
                      }
                    />

                    <DetailItem
                      label="Gender"
                      value={
                        selectedDriver.driverProfile.gender
                      }
                    />

                    <DetailItem
                      label="Driving Experience"
                      value={
                        selectedDriver.driverProfile
                          .experienceYears !== undefined
                          ? `${selectedDriver.driverProfile.experienceYears} years`
                          : "Not available"
                      }
                    />

                    <DetailItem
                      label="License Number"
                      value={
                        selectedDriver.driverProfile
                          .licenseNumber
                      }
                    />

                    <DetailItem
                      label="License Expiry"
                      value={
                        selectedDriver.driverProfile
                          .licenseExpiry
                      }
                    />

                  </div>

                </section>

              )}

              {/* VEHICLE INFORMATION */}

              <section className="cd-detail-section">

                <h3>
                  <Truck size={18} />
                  Vehicle Information
                </h3>

                <div className="cd-detail-grid">

                  <DetailItem
                    label="Vehicle"
                    value={selectedDriver.vehicle}
                  />

                  <DetailItem
                    label="Registration Number"
                    value={
                      selectedDriver.registrationNumber
                    }
                  />

                  <DetailItem
                    label="Brand"
                    value={selectedDriver.vehicleBrand}
                  />

                  <DetailItem
                    label="Model"
                    value={selectedDriver.vehicleModel}
                  />

                  <DetailItem
                    label="Vehicle Year"
                    value={selectedDriver.vehicleYear}
                  />

                </div>

              </section>

              {/* LATEST SAFETY EVENT */}

              <section className="cd-detail-section">

                <h3>
                  <Activity size={18} />
                  Latest Safety Event
                </h3>

                {selectedDriver.lastEvent ? (

                  <>

                    <div className="cd-event-banner">

                      <AlertTriangle size={23} />

                      <div>

                        <strong>
                          {formatEventType(
                            selectedDriver.lastEvent.type
                          )}
                        </strong>

                        <p>
                          {formatDate(
                            selectedDriver.lastEvent
                              .occurredAtIso
                          )}
                        </p>

                      </div>

                    </div>

                    <div className="cd-detail-grid">

                      <DetailItem
                        label="Recorded Speed"
                        icon={Gauge}
                        value={formatNumber(
                          selectedDriver.lastEvent
                            .ownSpeedKmh,
                          "km/h"
                        )}
                      />

                      <DetailItem
                        label="Lead Vehicle Speed"
                        value={formatNumber(
                          selectedDriver.lastEvent
                            .leadSpeedKmh,
                          "km/h"
                        )}
                      />

                      <DetailItem
                        label="Recorded Distance"
                        value={formatNumber(
                          selectedDriver.lastEvent
                            .distanceMeters,
                          "m"
                        )}
                      />

                      <DetailItem
                        label="Time to Collision"
                        icon={Clock}
                        value={formatNumber(
                          selectedDriver.lastEvent
                            .ttcSeconds,
                          "s"
                        )}
                      />

                    </div>

                  </>

                ) : (

                  <div className="cd-no-event">

                    <ShieldCheck size={28} />

                    <p>
                      {selectedDriver.active
                        ? "No latest safety event is available."
                        : "Telemetry is unavailable for inactive assignments."}
                    </p>

                  </div>

                )}

              </section>

              <div className="cd-information">

                <AlertCircle size={18} />

                <p>
                  Assignment status does not indicate whether
                  a driver is currently online. Telemetry
                  values represent recorded events, not
                  necessarily current driving conditions.
                </p>

              </div>

            </div>

            {/* DETAILS FOOTER */}

            <div className="cd-modal-footer">

              <button
                type="button"
                className="cd-secondary-button"
                onClick={() => setSelectedUid(null)}
              >
                Close
              </button>

              {selectedDriver.active &&
                selectedDriver.profileExists && (

                  <button
                    type="button"
                    className="cd-primary-button"
                    onClick={() =>
                      openEditDriver(selectedDriver)
                    }
                    disabled={!canManage}
                  >
                    <Pencil size={17} />
                    Edit Driver
                  </button>

                )}

            </div>

          </div>

        </div>

      )}

      {/* ========================================= */}
      {/* ACTION CONFIRMATION MODAL                 */}
      {/* ========================================= */}

      {confirmAction && (

        <div
          className="cd-modal-backdrop"
          onClick={() => {
            if (!submitting) {
              setConfirmAction(null);
              setFormError("");
            }
          }}
        >

          <div
            className="cd-modal cd-confirm-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="cd-confirm-title"
            onClick={(event) =>
              event.stopPropagation()
            }
          >

            <div className="cd-modal-header">

              <h2 id="cd-confirm-title">

                {confirmAction.type === "activate"
                  ? "Activate Driver"
                  : confirmAction.type === "deactivate"
                    ? "Deactivate Driver"
                    : "Reset Driver Password"}

              </h2>

              <button
                type="button"
                className="cd-close-button"
                disabled={submitting}
                onClick={() => {
                  setConfirmAction(null);
                  setFormError("");
                }}
                aria-label="Close confirmation"
              >
                <X size={21} />
              </button>

            </div>

            <div className="cd-modal-body">

              <div
                className={`cd-confirm-icon ${
                  confirmAction.type === "deactivate"
                    ? "danger"
                    : "success"
                }`}
              >

                {confirmAction.type === "activate" ? (

                  <UserCheck size={32} />

                ) : confirmAction.type === "deactivate" ? (

                  <UserX size={32} />

                ) : (

                  <KeyRound size={32} />

                )}

              </div>

              <div className="cd-confirm-content">

                <h3>
                  {confirmAction.type === "activate"
                    ? "Activate this driver assignment?"
                    : confirmAction.type === "deactivate"
                      ? "Deactivate this driver assignment?"
                      : "Send password reset email?"}
                </h3>

                <p>

                  {confirmAction.type === "activate"
                    ? "The driver will become an active assignment in your company dashboard."
                    : confirmAction.type === "deactivate"
                      ? "The driver will no longer appear in active fleet monitoring. Existing driver records and incidents will not be deleted."
                      : "Firebase will process a password reset request for the driver's registered email address."}

                </p>

              </div>

              <div className="cd-confirm-driver">

                <div className="cd-driver-avatar">

                  {getInitials(
                    confirmAction.driver.name
                  )}

                </div>

                <div>

                  <strong>
                    {confirmAction.driver.name}
                  </strong>

                  <span>
                    {confirmAction.driver.active
                      ? confirmAction.driver.email
                      : confirmAction.driver.uid}
                  </span>

                </div>

              </div>

              {confirmAction.type === "deactivate" && (

                <div className="cd-information">

                  <AlertCircle size={18} />

                  <p>
                    This changes the company assignment.
                    Mobile application access restrictions
                    must also be enforced by authentication
                    checks and Firebase security rules.
                  </p>

                </div>

              )}

              {formError && (

                <div
                  className="cd-form-error"
                  role="alert"
                >

                  <AlertCircle size={18} />

                  <p>{formError}</p>

                </div>

              )}

            </div>

            <div className="cd-modal-footer">

              <button
                type="button"
                className="cd-secondary-button"
                disabled={submitting}
                onClick={() => {
                  setConfirmAction(null);
                  setFormError("");
                }}
              >
                Cancel
              </button>

              <button
                type="button"
                className={
                  confirmAction.type === "deactivate"
                    ? "cd-danger-button"
                    : "cd-primary-button"
                }
                onClick={handleConfirmedAction}
                disabled={submitting}
              >

                {submitting && (
                  <RefreshCw
                    size={17}
                    className="cd-spinning"
                  />
                )}

                {submitting
                  ? "Processing..."
                  : confirmAction.type === "activate"
                    ? "Activate Driver"
                    : confirmAction.type === "deactivate"
                      ? "Deactivate Driver"
                      : "Send Reset Email"}

              </button>

            </div>

          </div>

        </div>

      )}

    </div>
  );
}

export default Drivers;