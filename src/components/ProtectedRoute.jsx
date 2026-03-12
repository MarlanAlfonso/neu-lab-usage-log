// DESIGN PATTERN: Strategy Pattern

import { useEffect, useState } from "react";
import { getAuth, onAuthStateChanged } from "firebase/auth";
import { Navigate } from "react-router-dom";
import { authStrategies } from "../auth/authStrategies";

export default function ProtectedRoute({ children, role }) {
  const [status, setStatus] = useState("loading");

  useEffect(() => {
const unsub = onAuthStateChanged(getAuth(), async (user) => {
      // No user logged in → redirect to login
      if (!user) {
        setStatus("no-user");
        return;
      }

      // Look up the strategy for this role
      const strategy = authStrategies[role];

      // Role doesn't exist in our strategies → deny access
      if (!strategy) {
        setStatus("denied");
        return;
      }

      // Run the strategy and get the result
      try {
        const result = await strategy(user);
        setStatus(result);
      } catch (error) {
        console.error("Auth strategy error:", error);
        setStatus("denied");
      }

    });

    return () => unsub();
  }, [role]);

  // Render based on status
  if (status === "loading") {
    return (
      <div style={{ padding: 40, textAlign: "center", fontFamily: "Arial" }}>
        Loading...
      </div>
    );
  }

  if (status === "no-user")  return <Navigate to="/" />;
  if (status === "denied")   return <Navigate to="/unauthorized" />;
  if (status === "blocked")  return <Navigate to="/blocked" />;

  return children;
}