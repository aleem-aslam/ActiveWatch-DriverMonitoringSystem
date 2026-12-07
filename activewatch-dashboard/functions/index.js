
const { initializeApp } = require("firebase-admin/app");
const { getAuth } = require("firebase-admin/auth");
const {
  getFirestore,
  FieldValue
} = require("firebase-admin/firestore");

const { setGlobalOptions } = require("firebase-functions");
const { onCall, HttpsError } = require("firebase-functions/v2/https");

initializeApp();

const auth = getAuth();
const db = getFirestore();

const SUPER_ADMIN_UID = "jSiFloiQEzdNoAkqS5TT7GFa6Pc2";

setGlobalOptions({
  maxInstances: 5
});

// ============================================
// CREATE COMPANY ADMIN
// ============================================

exports.createCompanyAdmin = onCall(async (request) => {
  // 1. Verify authentication
  if (!request.auth) {
    throw new HttpsError(
      "unauthenticated",
      "You must sign in first."
    );
  }

  // 2. Only the existing Super Admin is authorized
  if (request.auth.uid !== SUPER_ADMIN_UID) {
    throw new HttpsError(
      "permission-denied",
      "Only the Super Admin can create administrators."
    );
  }

  // 3. Verify Super Admin Firestore document
  const superAdminRef = db
    .collection("admins")
    .doc(SUPER_ADMIN_UID);

  const superAdminSnap = await superAdminRef.get();

  if (!superAdminSnap.exists) {
    throw new HttpsError(
      "permission-denied",
      "Super Admin record not found."
    );
  }

  const superAdminData = superAdminSnap.data();

  if (
    superAdminData.role !== "admin" ||
    superAdminData.accountType !== "super_admin" ||
    superAdminData.active !== true ||
    superAdminData.isOwner !== true
  ) {
    throw new HttpsError(
      "permission-denied",
      "Super Admin account is not authorized."
    );
  }

  // 4. Validate input
  const { name, email, password, companyId } = request.data || {};

  if (
    typeof name !== "string" ||
    typeof email !== "string" ||
    typeof password !== "string" ||
    typeof companyId !== "string"
  ) {
    throw new HttpsError(
      "invalid-argument",
      "All administrator fields are required."
    );
  }

  const cleanName = name.trim();
  const cleanEmail = email.trim().toLowerCase();
  const cleanCompanyId = companyId.trim();

  if (
    !cleanName ||
    !cleanEmail ||
    !cleanCompanyId ||
    password.length < 6 ||
    password.length > 128
  ) {
    throw new HttpsError(
      "invalid-argument",
      "Please provide valid administrator details."
    );
  }

  if (
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)
  ) {
    throw new HttpsError(
      "invalid-argument",
      "Please enter a valid email address."
    );
  }

  // 5. Verify company
  const companyRef = db
    .collection("companies")
    .doc(cleanCompanyId);

  const companySnap = await companyRef.get();

  if (!companySnap.exists || companySnap.data().active !== true) {
    throw new HttpsError(
      "failed-precondition",
      "Selected company does not exist or is inactive."
    );
  }

  // 6. Create Firebase Authentication account
  let newUser = null;

  try {
    newUser = await auth.createUser({
      email: cleanEmail,
      password,
      displayName: cleanName,
      emailVerified: false,
      disabled: false
    });

    // 7. Create administrator Firestore document
    await db
      .collection("admins")
      .doc(newUser.uid)
      .create({
        uid: newUser.uid,
        name: cleanName,
        email: cleanEmail,
        role: "admin",
        accountType: "company_admin",
        companyId: cleanCompanyId,
        active: true,
        createdAt: FieldValue.serverTimestamp()
      });

    return {
      success: true,
      message: "Company Admin created successfully.",
      uid: newUser.uid,
      email: cleanEmail,
      companyId: cleanCompanyId
    };

  } catch (error) {
    // 8. Roll back Auth account if Firestore creation fails
    if (newUser) {
      try {
        await auth.deleteUser(newUser.uid);
      } catch (rollbackError) {
        console.error(
          "Administrator rollback failed:",
          rollbackError
        );
      }
    }

    if (error instanceof HttpsError) {
      throw error;
    }

    if (error.code === "auth/email-already-exists") {
      throw new HttpsError(
        "already-exists",
        "An account with this email already exists."
      );
    }

    console.error("Company Admin creation failed:", error);

    throw new HttpsError(
      "internal",
      "Unable to create Company Admin. Please try again."
    );
  }
});
