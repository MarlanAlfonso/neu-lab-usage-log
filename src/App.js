import { BrowserRouter as Router, Routes, Route } from "react-router-dom";
import ProtectedRoute from "./components/ProtectedRoute";
import Login from "./pages/Login.jsx";
import Unauthorized from "./pages/Unauthorized.jsx";
import Blocked from "./pages/Blocked.jsx";
import AdminDashboard from "./pages/AdminDashboard.jsx";
import ProfessorDashboard from "./pages/ProfessorDashboard.jsx";
import TimeIn from "./pages/TimeIn.jsx";
import ActiveSession from "./pages/ActiveSession.jsx";

function App() {
  return (
    <Router>
      <Routes>

        {/* Public routes */}
        <Route path="/" element={<Login />} />
        <Route path="/unauthorized" element={<Unauthorized />} />
        <Route path="/blocked" element={<Blocked />} />

        {/* Admin routes */}
        <Route
          path="/admin"
          element={
            <ProtectedRoute role="admin">
              <AdminDashboard />
            </ProtectedRoute>
          }
        />

        {/* Professor routes */}
        <Route
          path="/professor"
          element={
            <ProtectedRoute role="professor">
              <ProfessorDashboard />
            </ProtectedRoute>
          }
        />
        <Route
          path="/time-in"
          element={
            <ProtectedRoute role="professor">
              <TimeIn />
            </ProtectedRoute>
          }
        />
        {/* ✅ FIX: Path-based route for QR code scans — /time-in/M101        */}
        {/* Android camera apps strip query strings (?room=M101) when opening  */}
        {/* URLs, so the room is now encoded in the path instead.              */}
        <Route
          path="/time-in/:roomCode"
          element={
            <ProtectedRoute role="professor">
              <TimeIn />
            </ProtectedRoute>
          }
        />
        <Route
          path="/active-session"
          element={
            <ProtectedRoute role="professor">
              <ActiveSession />
            </ProtectedRoute>
          }
        />

      </Routes>
    </Router>
  );
}

export default App;