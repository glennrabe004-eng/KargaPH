import { useState, useEffect, Component } from "react";
import { GoogleOAuthProvider } from "@react-oauth/google";
import Auth from "./Auth.jsx";
import Home from "./Home.jsx";

class AppErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  componentDidCatch(err) {
    console.error("[KargaPH UI Error]", err);
  }
  render() {
    if (this.state.hasError) {
      return (
        <div style={{ minHeight: "100vh", display: "grid", placeItems: "center", background: "#0B1220", color: "#fff", padding: 24, textAlign: "center" }}>
          <div style={{ maxWidth: 400, background: "#121F2D", border: "1px solid #243447", borderRadius: 14, padding: 24 }}>
            <h2 style={{ margin: "0 0 8px", color: "#FD9911" }}>KargaPH</h2>
            <p style={{ margin: "0 0 16px", color: "#8E9CAE", fontSize: 14 }}>Something went wrong loading this view.</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              style={{ padding: "10px 18px", borderRadius: 10, border: "none", background: "#FD9911", color: "#0B1220", fontWeight: 700, cursor: "pointer" }}
            >
              Reload App
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

const GUEST_USER = {
  id: "guest",
  name: "Guest Driver",
  email: "",
  role: "guest",
  provider: "guest",
  isGuest: true,
};

export default function App() {
  const [user, setUser] = useState(null);
  const [guestMode, setGuestMode] = useState(true); // Land directly on live map preview (no login wall)
  const [googleScriptError, setGoogleScriptError] = useState(false);

  const mergeSavedProfile = (userData) => {
    if (!userData) return null;
    try {
      const key = `gf_profile_${userData.id || userData.email || userData.name}`;
      const saved = JSON.parse(localStorage.getItem(key) || "null");
      if (saved && typeof saved === "object") {
        return { ...userData, ...saved };
      }
    } catch {}
    return userData;
  };

  useEffect(() => {
    fetch("/api/auth/me", { credentials: "include" })
      .then((res) => {
        if (!res.ok) throw new Error("No backend session");
        return res.json();
      })
      .then((data) => {
        if (data?.ok && data?.user) {
          const merged = mergeSavedProfile(data.user);
          setUser(merged);
          try {
            localStorage.setItem("gf_current_user", JSON.stringify(merged));
          } catch {}
        } else {
          throw new Error("Invalid session");
        }
      })
      .catch(() => {
        // Fallback for static deployments (Netlify, GitHub Pages, etc.)
        try {
          const cachedUser = localStorage.getItem("gf_current_user");
          if (cachedUser) {
            setUser(mergeSavedProfile(JSON.parse(cachedUser)));
          }
        } catch {}
      });
  }, []);

  const login = (userData) => {
    const merged = mergeSavedProfile(userData);
    try {
      localStorage.setItem("gf_current_user", JSON.stringify(merged));
    } catch {}
    setUser(merged);
    setGuestMode(false);
  };

  const updateUser = (updates) => {
    setUser((prev) => {
      if (!prev) return prev;
      const next = { ...prev, ...updates };
      try {
        const key = `gf_profile_${prev.id || prev.email || prev.name}`;
        localStorage.setItem(key, JSON.stringify({
          name: next.name,
          avatarType: next.avatarType,
          defaultVehicle: next.defaultVehicle,
          fuelType: next.fuelType,
          vehicleNickname: next.vehicleNickname,
          preferredBrand: next.preferredBrand,
          plateEnding: next.plateEnding,
          nextOilChangeDate: next.nextOilChangeDate,
          nextOilChangeKm: next.nextOilChangeKm,
          nextPmsDate: next.nextPmsDate,
        }));
        localStorage.setItem("gf_current_user", JSON.stringify(next));
        const localList = JSON.parse(localStorage.getItem("gf_local_users") || "[]");
        if (Array.isArray(localList)) {
          const updatedList = localList.map((u) => (u.id === next.id ? { ...u, ...updates } : u));
          localStorage.setItem("gf_local_users", JSON.stringify(updatedList));
        }
      } catch {}
      return next;
    });
  };

  const logout = async () => {
    try {
      await fetch("/api/auth/logout", {
        method: "POST",
        credentials: "include",
      });
    } catch (e) {
      console.error("Logout error:", e);
    }
    try {
      localStorage.removeItem("gf_current_user");
    } catch {}
    setUser(null);
    setGuestMode(false);
  };

  const rawClientId =
    import.meta.env.VITE_GOOGLE_CLIENT_ID ||
    "354629013970-n12o5069q3346m7c32nbsgee2p3u0ah7.apps.googleusercontent.com";

  // Validate that a genuine client ID is configured (not empty or template placeholder)
  const isGoogleConfigured = Boolean(
    rawClientId &&
    typeof rawClientId === "string" &&
    rawClientId.trim() !== "" &&
    rawClientId !== "missing" &&
    !rawClientId.includes("your-client-id") &&
    !rawClientId.includes("PASTE_YOUR_") &&
    !rawClientId.includes("YOUR_GOOGLE_CLIENT_ID") &&
    !rawClientId.includes("[PASTE_YOUR") &&
    !rawClientId.includes("your-google-client-id") &&
    rawClientId.trim().length >= 25
  );


  const content = user ? (
    <Home user={user} onLogout={logout} onUpdateUser={updateUser} />
  ) : guestMode ? (
    <Home
      user={GUEST_USER}
      onLogout={() => setGuestMode(false)}
      onRequireAuth={() => setGuestMode(false)}
      onUpdateUser={() => setGuestMode(false)}
    />
  ) : (
    <Auth
      onLogin={login}
      onGuestBrowse={() => setGuestMode(true)}
      isGoogleConfigured={isGoogleConfigured}
      googleScriptError={googleScriptError}
    />
  );

  return (
    <AppErrorBoundary>
      {isGoogleConfigured ? (
        <GoogleOAuthProvider
          clientId={rawClientId.trim()}
          onScriptLoadError={() => setGoogleScriptError(true)}
        >
          {content}
        </GoogleOAuthProvider>
      ) : (
        content
      )}
    </AppErrorBoundary>
  );
}
