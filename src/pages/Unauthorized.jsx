export default function Unauthorized() {
  return (
    <div style={styles.container}>
      <div style={styles.card}>
        <div style={styles.icon}>🚫</div>
        <h2 style={styles.title}>Access Denied</h2>
        <p style={styles.message}>
          Your account is not registered in the system.
        </p>
        <p style={styles.sub}>
          Please contact the CSD office to request access.
        </p>
        <button onClick={() => window.location.href = "/"} style={styles.btn}>
          Back to Login
        </button>
      </div>
    </div>
  );
}

const styles = {
  container: {
    minHeight: "100vh", display: "flex", alignItems: "center",
    justifyContent: "center", backgroundColor: "#F5F5F5",
  },
  card: {
    backgroundColor: "#fff", borderRadius: 16, padding: "48px 40px",
    maxWidth: 400, width: "100%", textAlign: "center",
    boxShadow: "0 4px 24px rgba(0,0,0,0.1)",
  },
  icon: { fontSize: 64, marginBottom: 16 },
  title: { fontSize: 24, fontWeight: "bold", color: "#C0392B", marginBottom: 12 },
  message: { fontSize: 15, color: "#333", marginBottom: 8 },
  sub: { fontSize: 13, color: "#999", marginBottom: 24 },
  btn: {
    padding: "12px 32px", backgroundColor: "#1A6B2A", color: "#fff",
    border: "none", borderRadius: 8, fontSize: 14, fontWeight: "bold",
    cursor: "pointer",
  },
};