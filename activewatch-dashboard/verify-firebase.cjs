
const { initializeApp, cert } = require("firebase-admin/app");
const { getAuth } = require("firebase-admin/auth");

const serviceAccount = require("./serviceAccountKey.json");
const config = require("./activewatch-setup.json");

console.log("Service Account Project:", serviceAccount.project_id);
console.log("Configuration Project:", config.projectId);

if (serviceAccount.project_id !== config.projectId) {
  throw new Error("Firebase project ID mismatch.");
}

const app = initializeApp({
  credential: cert(serviceAccount),
  projectId: config.projectId,
});

const auth = getAuth(app);

async function verifyAdmins() {
  try {
    console.log("\nFirebase project verified.");
    console.log("Checking administrator accounts...\n");

    const superAdmin = await auth.getUser(
      config.admins.superAdminUid
    );

    console.log("Super Admin found:", superAdmin.uid);
    console.log("Super Admin email:", superAdmin.email);

    const companyAdmin = await auth.getUser(
      config.admins.companyAdminUid
    );

    console.log("\nCompany Admin found:", companyAdmin.uid);
    console.log("Company Admin email:", companyAdmin.email);

    console.log("\nVerification successful.");
    console.log("No Firebase database records were modified.");

  } catch (error) {
    console.error("\nVerification failed:", error.message);
  }
}

verifyAdmins();
