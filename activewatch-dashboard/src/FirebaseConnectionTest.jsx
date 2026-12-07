
import { useEffect } from "react";
import { doc, getDoc } from "firebase/firestore";
import { db } from "./firebase";

function FirebaseConnectionTest() {
  useEffect(() => {
    async function testConnection() {
      try {
        const driverRef = doc(
          db,
          "fleetDrivers",
          "ya9fnscDICN8sPv8a7LSSCSpmPd2"
        );

        const driverSnap = await getDoc(driverRef);

        if (driverSnap.exists()) {
          console.log("Firebase connected successfully!");
          console.log("Driver data:", driverSnap.data());
        } else {
          console.log("Document not found.");
        }
      } catch (error) {
        console.error("Firebase connection error:", error);
      }
    }

    testConnection();
  }, []);

  return null;
}

export default FirebaseConnectionTest;
