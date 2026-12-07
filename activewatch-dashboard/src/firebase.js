
import { initializeApp, getApps } from "firebase/app";
import { getAuth } from "firebase/auth";
import { getFirestore } from "firebase/firestore";

const firebaseConfig = {
  apiKey: "AIzaSyBEfGNXeDFnEzM_sI0X-pgXkFQ2z6OjHWA",
  authDomain: "activewatch-dms-8794e.firebaseapp.com",
  databaseURL: "https://activewatch-dms-8794e-default-rtdb.asia-southeast1.firebasedatabase.app",
  projectId: "activewatch-dms-8794e",
  storageBucket: "activewatch-dms-8794e.firebasestorage.app",
  messagingSenderId: "685443010530",
  appId: "1:685443010530:web:1d9251aef8b804245233bb"
};

const app = getApps().find(item => item.name === "[DEFAULT]") ||
  initializeApp(firebaseConfig);

export const auth = getAuth(app);
export const db = getFirestore(app);

const adminCreatorApp = getApps().find(item => item.name === "adminCreator") ||
  initializeApp(firebaseConfig, "adminCreator");

export const secondaryAuth = getAuth(adminCreatorApp);

export default app;
