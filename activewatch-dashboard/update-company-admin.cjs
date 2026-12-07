
const { initializeApp, cert } = require("firebase-admin/app");
const { getAuth } = require("firebase-admin/auth");
const { getFirestore } = require("firebase-admin/firestore");

const serviceAccount = require("./serviceAccountKey.json");
const config = require("./activewatch-setup.json");

initializeApp({
  credential: cert(serviceAccount),
  projectId: config.projectId
});

const auth = getAuth();
const db = getFirestore();

async function updateCompanyAdmin() {
  const uid = config.admins.companyAdminUid;
  const newEmail = "itexpert751@gmail.com";

  try {
    // Check whether the new email belongs to another account.
    try {
      const existing = await auth.getUserByEmail(newEmail);

      if (existing.uid !== uid) {
        throw new Error("This email is already used by another Firebase account.");
      }
    } catch (error) {
      if (error.code !== "auth/user-not-found") {
        throw error;
      }
    }

    // Update the existing account without changing its UID.
    const updatedUser = await auth.updateUser(uid, {
      email: newEmail,
      emailVerified: false
    });

    // Update the corresponding Firestore administrator document.
    await db.collection("admins").doc(uid).update({
      email: newEmail
    });

    console.log("Company Admin email updated successfully.");
    console.log("UID:", updatedUser.uid);
    console.log("New email:", updatedUser.email);
    console.log("UID preserved.");

    console.log("\nNow use Forgot Password on your login page.");

  } catch (error) {
    console.error("Update failed:", error.message);
  }
}

updateCompanyAdmin();
