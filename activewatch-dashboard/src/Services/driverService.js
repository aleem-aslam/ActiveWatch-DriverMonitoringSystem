import {
  createUserWithEmailAndPassword,
  updateProfile,
  deleteUser,
  signOut
} from "firebase/auth";

import {
  doc,
  getDocFromServer,
  writeBatch,
  serverTimestamp
} from "firebase/firestore";

import { auth, secondaryAuth, db } from "../firebase";

let registrationInProgress = false;

// Verify the currently logged-in Company Admin
async function verifyCompanyAdmin() {
  const currentAdmin = auth.currentUser;

  if (!currentAdmin) {
    throw new Error("You must be logged in.");
  }

  const adminRef = doc(db, "admins", currentAdmin.uid);
  const adminSnap = await getDocFromServer(adminRef);

  if (!adminSnap.exists()) {
    throw new Error("Administrator profile not found.");
  }

  const adminData = adminSnap.data();

  if (
    adminData.role !== "admin" ||
    adminData.accountType !== "company_admin" ||
    adminData.active !== true ||
    !adminData.companyId
  ) {
    throw new Error(
      "You are not authorized to create drivers."
    );
  }

  const companyRef = doc(
    db,
    "companies",
    adminData.companyId
  );

  const companySnap = await getDocFromServer(companyRef);

  if (!companySnap.exists()) {
    throw new Error("Company not found.");
  }

  if (companySnap.data().active !== true) {
    throw new Error("Your company is inactive.");
  }

  return {
    adminUid: currentAdmin.uid,
    companyId: adminData.companyId,
    companyName: companySnap.data().name
  };
}

// Create a new company driver
export async function createDriver({
  fullName,
  email,
  password,
  phone = "",
  age = "",
  gender = "",
  experienceYears = 0,
  licenseNumber = "",
  licenseExpiry = "",
  vehicleBrand = "",
  vehicleModel = "",
  vehicleYear = "",
  registrationNumber = ""
}) {
  if (registrationInProgress) {
    throw new Error(
      "A driver registration is already in progress."
    );
  }

  const clean = (value) => String(value ?? "").trim();

  const cleanName = clean(fullName);
  const cleanEmail = clean(email).toLowerCase();

  if (!cleanName || !cleanEmail || !password) {
    throw new Error(
      "Name, email and password are required."
    );
  }

  if (password.length < 6) {
    throw new Error(
      "Password must contain at least 6 characters."
    );
  }

  const experience = Number(experienceYears || 0);

  if (!Number.isFinite(experience) || experience < 0) {
    throw new Error("Invalid driving experience.");
  }

  registrationInProgress = true;

  let newDriver = null;
  let commitAttempted = false;

  try {
    // Verify administrator and company
    const admin = await verifyCompanyAdmin();

    // Clear any previous secondary session
    if (secondaryAuth.currentUser) {
      await signOut(secondaryAuth);
    }

    // Create Firebase Authentication account
    const credential =
      await createUserWithEmailAndPassword(
        secondaryAuth,
        cleanEmail,
        password
      );

    newDriver = credential.user;

    const uid = newDriver.uid;

    // Update Firebase Authentication display name
    await updateProfile(newDriver, {
      displayName: cleanName
    });

    // Verify that the primary admin session has not changed
    const verifiedAdmin = await verifyCompanyAdmin();

    if (
      verifiedAdmin.adminUid !== admin.adminUid ||
      verifiedAdmin.companyId !== admin.companyId
    ) {
      throw new Error(
        "Administrator session or company has changed."
      );
    }

    // Driver profile reference
    const userRef = doc(db, "users", uid);

    // Company assignment reference
    const assignmentRef = doc(
      db,
      "driverAssignments",
      uid
    );

    // Create both Firestore documents atomically
    const batch = writeBatch(db);

    batch.set(userRef, {
      uid: uid,
      email: newDriver.email || cleanEmail,
      fullName: cleanName,
      phone: clean(phone),
      photoURL: "",
      provider: "password",
      accountStatus: "active",
      createdAt: serverTimestamp(),
      lastLogin: serverTimestamp(),

      driverProfile: {
        age: clean(age),
        gender: clean(gender),
        experienceYears: experience,
        licenseNumber: clean(licenseNumber),
        licenseExpiry: clean(licenseExpiry)
      },

      vehicle: {
        brand: clean(vehicleBrand),
        model: clean(vehicleModel),
        year: clean(vehicleYear),
        registrationNumber: clean(registrationNumber)
      },

      settings: {
        theme: "system",
        language: "en",
        alertSound: true,
        vibration: true,
        drowsinessSensitivity: 80,
        alertDurationSeconds: 0.5,
        noFaceAlert: false,
        saveDrowsyImages: false,
        accidentDetection: true
      },

      statistics: {
        totalTrips: 0,
        totalDistance: 0,
        dangerEvents: 0,
        accidents: 0
      }
    });

    // Automatically assign driver to the admin's company
    batch.set(assignmentRef, {
      uid: uid,
      companyId: admin.companyId,
      active: true,
      assignedAt: serverTimestamp()
    });

    commitAttempted = true;

    await batch.commit();

    return {
      success: true,
      uid: uid,
      fullName: cleanName,
      email: cleanEmail,
      companyId: admin.companyId,
      companyName: admin.companyName
    };

  } catch (error) {
    // Roll back the newly created Auth account if
    // Firestore registration definitely did not complete.
    if (newDriver) {
      let safeToDelete = !commitAttempted;

      if (commitAttempted) {
        try {
          const [profileSnap, assignmentSnap] =
            await Promise.all([
              getDocFromServer(
                doc(db, "users", newDriver.uid)
              ),
              getDocFromServer(
                doc(db, "driverAssignments", newDriver.uid)
              )
            ]);

          safeToDelete =
            !profileSnap.exists() &&
            !assignmentSnap.exists();

        } catch {
          safeToDelete = false;
        }
      }

      if (safeToDelete) {
        try {
          await deleteUser(newDriver);
        } catch (cleanupError) {
          console.error(
            "Driver account cleanup failed:",
            cleanupError
          );

          throw new Error(
            `Registration failed. Manual account cleanup ` +
            `may be required for UID: ${newDriver.uid}`
          );
        }
      } else {
        throw new Error(
          `Registration could not be confirmed. ` +
          `Check Firebase records for UID: ${newDriver.uid} ` +
          `before retrying.`
        );
      }
    }

    throw error;

  } finally {
    // Sign out only the secondary Firebase session
    try {
      if (secondaryAuth.currentUser) {
        await signOut(secondaryAuth);
      }
    } catch (error) {
      console.error(
        "Secondary session cleanup failed:",
        error
      );
    }

    registrationInProgress = false;
  }
}