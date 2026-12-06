import { useState, useEffect } from "react";
import { GoogleOAuthProvider } from "@react-oauth/google";
import Auth from "./Auth.jsx";
import Home from "./Home.jsx";

export default function App() {
  const [user, setUser] = useState(null);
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
  ) : (
    <Auth
      onLogin={login}
      isGoogleConfigured={isGoogleConfigured}
      googleScriptError={googleScriptError}
    />
  );

  return isGoogleConfigured ? (
    <GoogleOAuthProvider
      clientId={rawClientId.trim()}
      onScriptLoadError={() => setGoogleScriptError(true)}
    >
      {content}
    </GoogleOAuthProvider>
  ) : (
    content
  );
}
