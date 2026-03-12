import { signInWithPopup } from "firebase/auth";
import { collection, query, where, getDocs, doc, getDoc } from "firebase/firestore";
import { auth, db, googleProvider } from "../firebase";
import { useNavigate } from "react-router-dom";
import neuLogo from "../assets/neulogo.png";

export default function Login() {
  const navigate = useNavigate();

  const handleLogin = async () => {
    try {
      const result = await signInWithPopup(auth, googleProvider);
      const user = result.user;

      const TEST_EMAILS = ["neu.test.staff@gmail.com"];

      // Step 1: Check NEU email domain
      if (!user.email.endsWith("@neu.edu.ph") && !TEST_EMAILS.includes(user.email)) {
        await auth.signOut();
        navigate("/unauthorized");
        return;
      }

      // Step 2: Check if Admin (by document ID)
      const adminSnap = await getDoc(doc(db, "admins", user.email));
      if (adminSnap.exists()) {
        navigate("/admin");
        return;
      }

      // Step 3: Check if Professor (by email FIELD — not document ID)
      const profQuery = query(
        collection(db, "professors"),
        where("email", "==", user.email)
      );
      const profSnap = await getDocs(profQuery);

      if (!profSnap.empty) {
        const profData = profSnap.docs[0].data();
        if (profData.isBlocked) {
          await auth.signOut();
          navigate("/blocked");
          return;
        }
        navigate("/professor");
        return;
      }

      // Step 4: Not found in any collection
      await auth.signOut();
      navigate("/unauthorized");

    } catch (error) {
      console.error("Login error:", error);
      alert("Login failed. Please try again.");
    }
  };

  return (
    <div style={styles.container}>
      <div style={styles.card}>
        <img src={neuLogo} alt="NEU Logo" style={styles.logo} />
        <h1 style={styles.title}>NEU Laboratory Usage Log</h1>
        <p style={styles.subtitle}>College of Computing Studies</p>
        <div style={styles.divider} />
        <button onClick={handleLogin} style={styles.googleBtn}>
          <img
            src="https://www.gstatic.com/firebasejs/ui/2.0.0/images/auth/google.svg"
            alt="Google"
            style={{ width: 20, marginRight: 10 }}
          />
          Sign in with Google
        </button>
        <p style={styles.note}>Only @neu.edu.ph accounts are allowed</p>
      </div>
    </div>
  );
}

const styles = {
  container: {
    minHeight: "100vh", display: "flex", alignItems: "center",
    justifyContent: "center", backgroundColor: "#F5F5F5", padding: 20,
  },
  card: {
    backgroundColor: "#fff", borderRadius: 16, padding: "48px 40px",
    maxWidth: 420, width: "100%", textAlign: "center",
    boxShadow: "0 4px 24px rgba(0,0,0,0.1)", border: "1px solid #E0E0E0",
  },
  logo: { width: 100, height: 100, marginBottom: 16 },
  title: { fontSize: 22, fontWeight: "bold", color: "#1A6B2A", marginBottom: 6 },
  subtitle: { fontSize: 14, color: "#666", marginBottom: 24 },
  divider: { height: 1, backgroundColor: "#E0E0E0", marginBottom: 24 },
  googleBtn: {
    display: "flex", alignItems: "center", justifyContent: "center",
    width: "100%", padding: "12px 24px", backgroundColor: "#1A6B2A",
    color: "#fff", border: "none", borderRadius: 8, fontSize: 15,
    fontWeight: "bold", marginBottom: 16, cursor: "pointer",
  },
  note: { fontSize: 12, color: "#999" },
};