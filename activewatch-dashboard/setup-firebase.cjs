
const fs = require("fs");
const path = require("path");

const { initializeApp, cert } = require("firebase-admin/app");
const { getAuth } = require("firebase-admin/auth");

const {
  getFirestore,
  FieldValue
} = require("firebase-admin/firestore");

// ----------------------------------
// LOAD CONFIGURATION
// ----------------------------------

const config = require("./activewatch-setup.json");
const serviceAccount = require("./serviceAccountKey.json");

// ----------------------------------
// VALIDATE CONFIGURATION
// ----------------------------------

if (serviceAccount.project_id !== config.projectId) {
  throw new Error("Firebase project mismatch. Setup cancelled.");
}

if (
  config.admins.superAdminUid ===
  config.admins.companyAdminUid
) {
  throw new Error("Administrator UIDs must be different.");
}

if (!config.company.id || !config.company.name) {
  throw new Error("Company configuration is incomplete.");
}

// ----------------------------------
// INITIALIZE FIREBASE
// ----------------------------------

initializeApp({
  credential: cert(serviceAccount),
  projectId: config.projectId
});

const auth = getAuth();
const db = getFirestore();

// ----------------------------------
// BACKUP EXISTING ADMINS
// ----------------------------------

async function backupAdmins() {
  const snapshot = await db.collection("admins").get();

  const backup = snapshot.docs.map((doc) => ({
    id: doc.id,
    data: doc.data()
  }));

  const filename =
    "admins-backup-" +
    new Date().toISOString().replace(/[:.]/g, "-") +
    ".json";

  fs.writeFileSync(
    path.join(__dirname, filename),
    JSON.stringify(backup, null, 2)
  );

  console.log("Admin backup created:", filename);

  return snapshot;
}

// ----------------------------------
// CHECK ADMIN SUBCOLLECTIONS
// ----------------------------------

async function checkAdminSubcollections(snapshot) {
  for (const doc of snapshot.docs) {
    const collections = await doc.ref.listCollections();

    if (collections.length > 0) {
      throw new Error(
        `Setup stopped: admins/${doc.id} contains subcollections. ` +
        "They must be backed up and reviewed before rebuilding admins."
      );
    }
  }

  console.log("Admin subcollection check passed.");
}

// ----------------------------------
// VERIFY AUTH ACCOUNTS
// ----------------------------------

async function verifyAdminAccounts() {
  const superAdmin = await auth.getUser(
    config.admins.superAdminUid
  );

  const companyAdmin = await auth.getUser(
    config.admins.companyAdminUid
  );

  if (superAdmin.disabled || companyAdmin.disabled) {
    throw new Error(
      "One or both administrator Authentication accounts are disabled."
    );
  }

  console.log("Super Admin verified:", superAdmin.uid);
  console.log("Company Admin verified:", companyAdmin.uid);

  return { superAdmin, companyAdmin };
}

// ----------------------------------
// CREATE OR UPDATE COMPANY
// ----------------------------------

async function createCompany() {
  const companyRef = db
    .collection("companies")
    .doc(config.company.id);

  const existing = await companyRef.get();

  if (existing.exists) {
    await companyRef.set({
      name: config.company.name,
      active: config.company.active,
      updatedAt: FieldValue.serverTimestamp()
    }, { merge: true });

    console.log("Existing company updated.");
  } else {
    await companyRef.set({
      id: config.company.id,
      name: config.company.name,
      active: config.company.active,
      createdAt: FieldValue.serverTimestamp()
    });

    console.log("Company created.");
  }
}

// ----------------------------------
// CREATE MISSING DRIVER ASSIGNMENTS
// ----------------------------------

async function createDriverAssignments() {
  if (!config.assignExistingUsersToCompany) {
    console.log("Automatic driver assignment disabled.");
    return;
  }

  // READ ONLY: users collection.
  const usersSnapshot = await db
    .collection("users")
    .get();

  console.log("Existing users found:", usersSnapshot.size);

  let created = 0;
  let skipped = 0;

  for (const userDoc of usersSnapshot.docs) {
    const uid = userDoc.id;

    const assignmentRef = db
      .collection("driverAssignments")
      .doc(uid);

    const wasCreated = await db.runTransaction(
      async (transaction) => {
        const existing = await transaction.get(assignmentRef);

        if (existing.exists) {
          return false;
        }

        transaction.create(assignmentRef, {
          uid,
          companyId: config.company.id,
          active: true,
          assignedAt: FieldValue.serverTimestamp()
        });

        return true;
      }
    );

    if (wasCreated) {
      created++;
    } else {
      skipped++;
    }
  }

  console.log("New assignments:", created);
  console.log("Existing assignments preserved:", skipped);
}

// ----------------------------------
// REBUILD ADMIN DOCUMENTS
// ----------------------------------

async function rebuildAdmins(superAdmin, companyAdmin) {
  const adminsRef = db.collection("admins");

  const superAdminRef = adminsRef.doc(superAdmin.uid);
  const companyAdminRef = adminsRef.doc(companyAdmin.uid);

  // First create/update the two required administrators.
  // This ensures they exist before old documents are removed.

  const batch = db.batch();

  batch.set(superAdminRef, {
    uid: superAdmin.uid,
    name: superAdmin.displayName || "Super Admin",
    email: superAdmin.email || "",
    role: "admin",
    accountType: "super_admin",
    isOwner: true,
    active: true,
    createdAt: FieldValue.serverTimestamp()
  });

  batch.set(companyAdminRef, {
    uid: companyAdmin.uid,
    name: companyAdmin.displayName || "Company Administrator",
    email: companyAdmin.email || "",
    role: "admin",
    accountType: "company_admin",
    companyId: config.company.id,
    active: true,
    createdAt: FieldValue.serverTimestamp()
  });

  await batch.commit();

  console.log("Super Admin created/updated.");
  console.log("Company Admin created/updated.");

  // Now remove only other top-level admin documents.
  // Never delete the two required administrator documents.

  const snapshot = await adminsRef.get();

  const documentsToDelete = snapshot.docs.filter(
    (doc) =>
      doc.id !== superAdmin.uid &&
      doc.id !== companyAdmin.uid
  );

  for (let i = 0; i < documentsToDelete.length; i += 450) {
    const deleteBatch = db.batch();

    documentsToDelete
      .slice(i, i + 450)
      .forEach((doc) => {
        deleteBatch.delete(doc.ref);
      });

    await deleteBatch.commit();
  }

  console.log(
    "Old administrator documents removed:",
    documentsToDelete.length
  );
}

// ----------------------------------
// MAIN SETUP
// ----------------------------------

async function setupFirebase() {
  try {
    console.log("--------------------------------");
    console.log("ACTIVEWATCH FIREBASE SETUP");
    console.log("--------------------------------");

    console.log("Project:", config.projectId);

    // Verify both Auth accounts first.
    const { superAdmin, companyAdmin } =
      await verifyAdminAccounts();

    // Back up admins before making changes.
    const adminSnapshot = await backupAdmins();

    // Stop if admin subcollections exist.
    await checkAdminSubcollections(adminSnapshot);

    // Create company.
    await createCompany();

    // Read users and create only missing assignments.
    await createDriverAssignments();

    // Rebuild administrator documents.
    await rebuildAdmins(superAdmin, companyAdmin);

    console.log("--------------------------------");
    console.log("FIREBASE SETUP COMPLETED");
    console.log("--------------------------------");

    console.log("Protected collections:");
    console.log("- users");
    console.log("- fleetDrivers");
    console.log("- fleetEvents");

    console.log("Authentication accounts preserved.");

  } catch (error) {
    console.error("--------------------------------");
    console.error("FIREBASE SETUP FAILED");
    console.error(error);
    console.error("--------------------------------");

    process.exitCode = 1;
  }
}

setupFirebase();
