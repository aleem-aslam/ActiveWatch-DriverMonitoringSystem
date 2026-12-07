
import {
  createUserWithEmailAndPassword,
  updateProfile,
  signOut
} from "firebase/auth";

import {
  doc,
  getDoc,
  setDoc,
  serverTimestamp
} from "firebase/firestore";

import { auth, secondaryAuth, db } from "../firebase";

const SUPER_ADMIN_UID = "jSiFloiQEzdNoAkqS5TT7GFa6Pc2";

export async function createCompanyAdmin({
  name,
  email,
  password,
  companyId
}) {
  const currentAdmin = auth.currentUser;

  // Verify the current primary login
  if (!currentAdmin || currentAdmin.uid !== SUPER_ADMIN_UID) {
    throw new Error("Only the Super Admin can create administrators.");
  }

  const superAdminRef = doc(db, "admins", SUPER_ADMIN_UID);
  const superAdminSnap = await getDoc(superAdminRef);

  if (!superAdminSnap.exists()) {
    throw new Error("Super Admin record not found.");
  }

  const superAdminData = superAdminSnap.data();

  if (
    superAdminData.role !== "admin" ||
    superAdminData.accountType !== "super_admin" ||
    superAdminData.active !== true ||
    superAdminData.isOwner !== true
  ) {
    throw new Error("Your Super Admin account is not authorized.");
  }

  const cleanName = name.trim();
  const cleanEmail = email.trim().toLowerCase();

  if (!cleanName || !cleanEmail || !companyId || !password) {
    throw new Error("Please complete all fields.");
  }

  if (password.length < 6) {
    throw new Error("Password must contain at least 6 characters.");
  }

  // Verify selected company
  const companyRef = doc(db, "companies", companyId);
  const companySnap = await getDoc(companyRef);

  if (!companySnap.exists() || companySnap.data().active !== true) {
    throw new Error("The selected company does not exist or is inactive.");
  }

  let createdUser = null;

  try {
    // Create account using secondary Authentication.
    // This does not sign out the primary Super Admin.
    const result = await createUserWithEmailAndPassword(
      secondaryAuth,
      cleanEmail,
      password
    );

    createdUser = result.user;

    await updateProfile(createdUser, {
      displayName: cleanName
    });

    // Firestore uses the primary app's authentication.
    // Therefore, the Super Admin creates this document.
    await setDoc(doc(db, "admins", createdUser.uid), {
      uid: createdUser.uid,
      name: cleanName,
      email: cleanEmail,
      role: "admin",
      accountType: "company_admin",
      companyId,
      active: true,
      createdAt: serverTimestamp()
    });

    return {
      success: true,
      uid: createdUser.uid,
      email: cleanEmail
    };

  } catch (error) {
    // Remove the new Auth account if Firestore creation fails.
    if (createdUser) {
      try {
        await signOut(secondaryAuth);
        await secondaryAuth.currentUser?.delete();
      } catch (cleanupError) {
        console.error("Account cleanup failed:", cleanupError);
      }
    }

    if (error.code === "auth/email-already-in-use") {
      throw new Error("This email already has a Firebase Authentication account.");
    }

    if (error.code === "auth/invalid-email") {
      throw new Error("Please enter a valid email address.");
    }

    if (error.code === "auth/weak-password") {
      throw new Error("Please choose a stronger password.");
    }

    throw new Error(error.message || "Unable to create Company Admin.");
  } finally {
    // Keep the secondary Authentication session signed out.
    if (secondaryAuth.currentUser) {
      await signOut(secondaryAuth).catch(console.error);
    }
  }
}
