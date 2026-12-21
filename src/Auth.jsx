import { useState, useEffect, useRef } from "react";
import { useGoogleLogin } from "@react-oauth/google";
import LegalModal from "./LegalModal.jsx";
import {
  IconGas,
  IconUser,
  IconLock,
  IconEye,
  IconEyeOff,
  IconArrowRight,
  IconGoogle,
  IconCheck,
  IconCircle,
  IconMiniCar,
  IconTrash,
  IconUsers,
  IconChevronDown,
} from "./icons.jsx";

// Live Google OAuth button with prompt="select_account" ensuring the official Google Account Chooser is displayed
function GoogleOAuthButton({
  onLogin,
  setLoading,
  setErr,
  loading,
  isSuccessSweep,
  setIsSuccessSweep,
  onRequireLinking,
  onOpenChooser,
}) {
  const handleTokenSuccess = async (tokenResponse) => {
    if (!tokenResponse?.access_token) {
      setErr("Failed to receive Google access token. Please try again.");
      return;
    }

    setLoading(true);
    setErr("");

    let googleProfile = null;

    // 1. Fetch user info directly from Google's UserInfo API
    try {
      const gRes = await fetch("https://www.googleapis.com/oauth2/v3/userinfo", {
        headers: { Authorization: `Bearer ${tokenResponse.access_token}` },
      });
      if (gRes.ok) {
        googleProfile = await gRes.json();
      }
    } catch (e) {
      console.warn("Direct Google userinfo fetch notice:", e);
    }

    // 2. Try backend verification if backend is reachable
    try {
      const authRes = await fetch("/api/auth/google", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          accessToken: tokenResponse.access_token,
          googleUser: googleProfile,
        }),
      });

      let data = null;
      try {
        data = await authRes.json();
      } catch {}

      if (authRes.status === 409 && data?.requiresLinking) {
        setLoading(false);
        if (onRequireLinking) {
          onRequireLinking({
            accessToken: tokenResponse.access_token,
            email: data.email,
            name: data.name,
          });
        }
        return;
      }

      if (authRes.ok && data?.ok && data?.user) {
        try {
          localStorage.setItem("gf_current_user", JSON.stringify(data.user));
          const isHiddenAdmin =
            data.user.role === "admin" ||
            (data.user.email && data.user.email.toLowerCase() === "kargaph4@gmail.com");
          if (!isHiddenAdmin) {
            const localList = JSON.parse(localStorage.getItem("gf_local_users") || "[]");
            const updated = [data.user, ...localList.filter((u) => u.id !== data.user.id)].slice(0, 10);
            localStorage.setItem("gf_local_users", JSON.stringify(updated));
          }
          sessionStorage.setItem(
            "gf_login_alert",
            JSON.stringify({
              email: data.user.email,
              sent: Boolean(data.emailNotification?.sent),
              reason: data.emailNotification?.reason || "",
              at: Date.now(),
            })
          );
        } catch {}

        setLoading(false);
        setIsSuccessSweep(true);
        setTimeout(() => {
          onLogin(data.user);
        }, 450);
        return;
      }
    } catch {
      // Backend unavailable (static hosting like Netlify/Vercel)
    }

    // 3. Fallback for static / Vercel hosting: proceed with Google profile & trigger /api/notify-login
    if (googleProfile) {
      const googleUser = {
        id: `google-${googleProfile.sub}`,
        name: googleProfile.name || googleProfile.email?.split("@")[0] || "Google User",
        email: googleProfile.email,
        picture: googleProfile.picture || null,
        role: "user",
        provider: "google",
      };

      let emailSent = false;
      let emailReason = "not_configured";
      if (googleUser.email) {
        try {
          const notifyRes = await fetch("/api/notify-login", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              email: googleUser.email,
              name: googleUser.name,
              siteUrl: window.location.origin,
            }),
          });
          if (notifyRes.ok) {
            const notifyData = await notifyRes.json().catch(() => null);
            emailSent = Boolean(notifyData?.sent);
            emailReason = notifyData?.reason || "";
          }
        } catch {}
      }

      try {
        localStorage.setItem("gf_current_user", JSON.stringify(googleUser));
        const isHiddenAdmin =
          googleUser.email && googleUser.email.toLowerCase() === "kargaph4@gmail.com";
        if (!isHiddenAdmin) {
          const localList = JSON.parse(localStorage.getItem("gf_local_users") || "[]");
          const updated = [googleUser, ...localList.filter((u) => u.id !== googleUser.id)].slice(0, 10);
          localStorage.setItem("gf_local_users", JSON.stringify(updated));
        }
        sessionStorage.setItem(
          "gf_login_alert",
          JSON.stringify({
            email: googleUser.email,
            sent: emailSent,
            reason: emailReason,
            at: Date.now(),
          })
        );
      } catch {}

      setLoading(false);
      setIsSuccessSweep(true);
      setTimeout(() => {
        onLogin(googleUser);
      }, 450);
      return;
    }

    setLoading(false);
    setErr("Google sign-in could not be completed. Please try again.");
  };

  const loginWithGoogle = useGoogleLogin({
    onSuccess: handleTokenSuccess,
    onError: (err) => {
      setLoading(false);
      if (err?.error === "popup_closed" || err?.error === "access_denied") {
        return;
      }
      console.warn("Google sign-in error:", err);
      setErr("Google sign-in was cancelled or encountered an error. Please verify network or domain settings.");
    },
    prompt: "select_account",
  });

  const handleClick = () => {
    if (loading || isSuccessSweep) return;
    setErr("");
    setLoading(true);
    loginWithGoogle();
  };

  return (
    <div className="google-btn-wrapper">
      <button
        type="button"
        className="google-custom-btn"
        onClick={handleClick}
        disabled={loading || isSuccessSweep}
        aria-label="Sign in with Google"
      >
        <span className="google-white-badge">
          <IconGoogle size={18} />
        </span>
        <span className="google-btn-text">Sign in with Google</span>
      </button>
    </div>
  );
}

function GoogleFallbackButton({ onDemoSignIn, loading, isSuccessSweep }) {
  return (
    <div className="google-btn-wrapper">
      <button
        type="button"
        className="google-custom-btn"
        onClick={onDemoSignIn}
        disabled={loading || isSuccessSweep}
        aria-label="Sign in with Google"
      >
        <span className="google-white-badge">
          <IconGoogle size={18} />
        </span>
        <span className="google-btn-text">Sign in with Google</span>
      </button>
    </div>
  );
}

// Password rule: 8+ chars, 1 capital letter, 1 special character
const rules = (p) => [
  ["At least 8 characters", p.length >= 8],
  ["1 capital letter", /[A-Z]/.test(p)],
  ["1 special character", /[^A-Za-z0-9]/.test(p)],
];

export default function Auth({ onLogin, onGuestBrowse, isGoogleConfigured: propConfigured, googleScriptError }) {
  const [mode, setMode] = useState("login"); // Default to Sign-In for returning drivers
  const [direction, setDirection] = useState("to-login"); // "to-login" | "to-signup"
  const [transitionStage, setTransitionStage] = useState("idle"); // "idle" | "exiting" | "entering"
  const nameInputRef = useRef(null);

  // Forgot Password flow state
  const [forgotMode, setForgotMode] = useState(false); // false | "request" | "verify"
  const [resetEmail, setResetEmail] = useState("");
  const [resetOtp, setResetOtp] = useState("");
  const [resetNewPw, setResetNewPw] = useState("");
  const [resetMsg, setResetMsg] = useState("");
  const [legalTab, setLegalTab] = useState(null); // null | "privacy" | "terms"

  // Smooth 250ms mode transition with direction reversal and rapid-click protection
  const handleSwitchMode = (targetMode) => {
    if (transitionStage !== "idle" || mode === targetMode || loading || isSuccessSweep) return;

    const nextDir = targetMode === "login" ? "to-login" : "to-signup";
    setDirection(nextDir);
    setTransitionStage("exiting");
    setErr("");
    setOtpStep(false);
    setOtpCode("");

    // Step 1: Slide & fade out (110ms)
    setTimeout(() => {
      setMode(targetMode);
      setTransitionStage("entering");

      // Step 2: Slide & fade in from opposite side (140ms, total ~250ms)
      setTimeout(() => {
        setTransitionStage("idle");
        nameInputRef.current?.focus();
      }, 140);
    }, 110);
  };

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [pw, setPw] = useState("");
  const [websiteHp, setWebsiteHp] = useState(""); // Invisible honeypot trap for spam bots
  const [otpStep, setOtpStep] = useState(false);
  const [otpCode, setOtpCode] = useState("");
  const [otpCooldown, setOtpCooldown] = useState(0);
  const formLoadedAtRef = useRef(Date.now());
  const [show, setShow] = useState(false);
  const [err, setErr] = useState("");
  const [loading, setLoading] = useState(false);
  const [isSuccessSweep, setIsSuccessSweep] = useState(false);

  useEffect(() => {
    if (otpCooldown <= 0) return;
    const t = setTimeout(() => setOtpCooldown((s) => Math.max(0, s - 1)), 1000);
    return () => clearTimeout(t);
  }, [otpCooldown]);

  // Account linking state when Google email matches a local password account
  const [linkingState, setLinkingState] = useState(null); // { credential, email, name }
  const [linkPassword, setLinkPassword] = useState("");

  // Existing registered accounts list & removal state
  const [existingAccounts, setExistingAccounts] = useState([]);
  const [showAccounts, setShowAccounts] = useState(true);
  const [deletingId, setDeletingId] = useState(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);

  const rawClientId =
    import.meta.env.VITE_GOOGLE_CLIENT_ID ||
    "354629013970-n12o5069q3346m7c32nbsgee2p3u0ah7.apps.googleusercontent.com";
  const isGoogleConfigured = propConfigured ?? Boolean(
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

  // Load ONLY device-local saved accounts (never fetch global server users or expose admin account)
  const fetchExistingAccounts = () => {
    try {
      const localList = JSON.parse(localStorage.getItem("gf_local_users") || "[]");
      if (Array.isArray(localList)) {
        const filtered = localList.filter(
          (u) =>
            u.role !== "admin" &&
            (!u.email || u.email.toLowerCase() !== "kargaph4@gmail.com")
        );
        setExistingAccounts(filtered);
        if (filtered.length !== localList.length) {
          localStorage.setItem("gf_local_users", JSON.stringify(filtered));
        }
      }
    } catch {}
  };

  useEffect(() => {
    fetchExistingAccounts();
  }, []);

  // Delete an account permanently from the database or local storage
  const handleDeleteAccount = async (id, accountName) => {
    setDeletingId(id);
    try {
      await fetch(`/api/users/${id}`, {
        method: "DELETE",
        headers: { Origin: window.location.origin },
      });
    } catch {}

    try {
      const localList = JSON.parse(localStorage.getItem("gf_local_users") || "[]");
      const updated = localList.filter((acc) => acc.id !== id);
      localStorage.setItem("gf_local_users", JSON.stringify(updated));
    } catch {}

    setExistingAccounts((prev) => prev.filter((acc) => acc.id !== id));
    setConfirmDeleteId(null);
    setErr("");
    setDeletingId(null);
  };

  // Security: Pre-fill login form for saved account (never allow passwordless bypass login)
  const handleSelectAccount = (account) => {
    if (loading || isSuccessSweep) return;
    setErr("");
    setOtpStep(false);
    if (account.provider === "google") {
      setMode("login");
      setErr(`Please click "Sign in with Google" to verify ${account.email || account.name}.`);
      return;
    }
    setMode("login");
    setEmail(account.email || "");
    setPw("");
    setErr("Please enter your password to sign in securely.");
  };

  // Client-side dummy account & disposable email pre-check (mirrored on server)
  const validateSignupFields = (rawName, rawEmail) => {
    const cleanName = rawName.trim();
    if (cleanName.length < 3 || cleanName.length > 40) {
      return "Please enter your real name (3–40 characters).";
    }
    if (!/^[A-Za-zÀ-ÖØ-öø-ÿ][A-Za-zÀ-ÖØ-öø-ÿ\s.'-]{1,38}[A-Za-zÀ-ÖØ-öø-ÿ.]$/.test(cleanName)) {
      return "Name must use real letters only (no random numbers or symbols).";
    }
    const letters = cleanName.toLowerCase().replace(/[^a-z]/g, "");
    if (/(.)\1\1/.test(letters) || (letters.length >= 4 && !/[aeiou]/.test(letters))) {
      return "Suspicious or dummy name detected. Please enter your real name.";
    }
    if (/^(test|testing|dummy|fake|spam|bot|admin|root|guest|user|sample|demo|qwerty|asdf|zxcv|abcde)$/i.test(letters)) {
      return "Dummy or reserved names are not allowed. Please enter your real name.";
    }
    const cleanEmail = rawEmail.trim().toLowerCase();
    if (!cleanEmail || !/^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(cleanEmail)) {
      return "Please enter a valid email address.";
    }
    const [, domain] = cleanEmail.split("@");
    const blockedDomains = [
      "mailinator.com", "yopmail.com", "tempmail.com", "temp-mail.org",
      "10minutemail.com", "guerrillamail.com", "trashmail.com", "sharklasers.com",
      "getnada.com", "maildrop.cc", "fakeinbox.com", "example.com", "test.com", "dummy.com",
    ];
    if (blockedDomains.includes(domain)) {
      return "Temporary or disposable emails are not allowed. Use a real email (e.g. Gmail).";
    }
    return null;
  };

  // Form submission: Strict server-verified registration or login (no dummy offline account bypass)
  const submit = async (e) => {
    e.preventDefault();
    if (loading || isSuccessSweep || transitionStage !== "idle") return;
    setErr("");

    if (websiteHp.trim() !== "") {
      setErr("Automated spam request blocked.");
      return;
    }

    const trimmedName = name.trim();
    const trimmedEmail = email.trim().toLowerCase();
    if (mode === "login") {
      if (!trimmedEmail || !/^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(trimmedEmail)) {
        setErr("Please enter a valid email address.");
        return;
      }
    } else {
      if (!trimmedName) {
        setErr("Please enter your full name.");
        return;
      }
      const dummyErr = validateSignupFields(trimmedName, trimmedEmail);
      if (dummyErr) {
        setErr(dummyErr);
        return;
      }
    }
    if (!pw) {
      setErr("Please enter your password.");
      return;
    }

    if (mode === "signup" && !rules(pw).every((r) => r[1])) {
      setErr("Password doesn't meet the requirements.");
      return;
    }

    setLoading(true);

    // Step 1 of Signup: Request real 6-digit Email OTP verification code
    if (mode === "signup" && !otpStep) {
      try {
        const res = await fetch("/api/auth/request-otp", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({
            name: trimmedName,
            email: email.trim().toLowerCase(),
            password: pw,
            website: websiteHp,
            formElapsedMs: Date.now() - formLoadedAtRef.current,
          }),
        });
        const data = await res.json().catch(() => null);
        setLoading(false);
        if (!res.ok || !data?.ok) {
          setErr(data?.error || "Could not send verification code. Please check your details.");
          return;
        }
        setOtpCode("");
        setOtpCooldown(45);
        setOtpStep(true);
      } catch {
        setLoading(false);
        setErr("Unable to reach server. Please check your internet connection or use Sign in with Google.");
      }
      return;
    }

    // Step 2 of Signup: Verify 6-digit Email OTP before creating account
    if (mode === "signup" && otpStep) {
      if (!/^\d{6}$/.test(otpCode.trim())) {
        setLoading(false);
        setErr("Please enter the 6-digit verification code sent to your email.");
        return;
      }
    }

    try {
      const endpoint = mode === "signup" ? "/api/auth/register" : "/api/auth/login";
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          name: mode === "signup" ? trimmedName : undefined,
          email: trimmedEmail,
          password: pw,
          otpCode: mode === "signup" ? otpCode.trim() : undefined,
          website: websiteHp,
          formElapsedMs: Date.now() - formLoadedAtRef.current,
        }),
      });

      let data = null;
      try {
        data = await res.json();
      } catch {
        // Non-JSON response
      }

      if (!res.ok || !data?.ok) {
        setLoading(false);
        setErr(data?.error || "Authentication failed. Please check your details and try again.");
        return;
      }

      // Success: Play 450ms amber road-sweep transition, then update app state
      try {
        localStorage.setItem("gf_current_user", JSON.stringify(data.user));
        const isHiddenAdmin =
          data.user.role === "admin" ||
          (data.user.email && data.user.email.toLowerCase() === "kargaph4@gmail.com");
        if (!isHiddenAdmin) {
          const localList = JSON.parse(localStorage.getItem("gf_local_users") || "[]");
          const updated = [data.user, ...localList.filter((u) => u.id !== data.user.id)].slice(0, 10);
          localStorage.setItem("gf_local_users", JSON.stringify(updated));
        }
      } catch {}

      setLoading(false);
      setIsSuccessSweep(true);
      setTimeout(() => {
        onLogin(data.user);
      }, 450);
    } catch {
      setLoading(false);
      setErr("Unable to verify account with server. Please check your internet connection or use Sign in with Google.");
    }
  };

  // Google Sign-In Success Handler: Sends Google ID Token to backend for cryptographic verification
  const handleGoogleCredential = async (credentialResponse) => {
    if (loading || isSuccessSweep) return;
    setErr("");

    const idToken = credentialResponse?.credential;
    if (!idToken) {
      setErr("Failed to obtain Google authentication token.");
      return;
    }

    setLoading(true);

    try {
      const res = await fetch("/api/auth/google", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ credential: idToken }),
      });

      const data = await res.json();

      if (res.status === 409 && data.requiresLinking) {
        // Existing password account found with same email - prompt for proof of ownership
        setLoading(false);
        setLinkingState({
          credential: idToken,
          email: data.email,
          name: data.name,
        });
        return;
      }

      if (!res.ok || !data.ok) {
        setLoading(false);
        setErr(data.error || "Google verification failed on backend.");
        return;
      }

      // Real session established in backend! Play 450ms road sweep and enter homepage
      setLoading(false);
      setIsSuccessSweep(true);
      setTimeout(() => {
        onLogin(data.user);
      }, 450);
    } catch {
      setLoading(false);
      setErr("Connection to authentication server failed.");
    }
  };

  const handleGoogleError = () => {
    setLoading(false);
    setErr("Google sign-in was cancelled or encountered an error.");
  };

  // Forgot Password Step 1: Send 6-digit reset OTP to registered email
  const handleForgotRequest = async (e) => {
    e.preventDefault();
    if (loading) return;
    setErr("");
    setResetMsg("");
    const targetEmail = resetEmail.trim().toLowerCase();
    if (!targetEmail || !/^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(targetEmail)) {
      setErr("Please enter a valid email address.");
      return;
    }
    setLoading(true);
    try {
      const res = await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: targetEmail, website: websiteHp }),
      });
      const data = await res.json().catch(() => null);
      setLoading(false);
      if (!res.ok || !data?.ok) {
        setErr(data?.error || "Could not send reset code.");
        return;
      }
      setResetMsg(data.message || "If an account with that email exists, a 6-digit reset code has been sent.");
      setForgotMode("verify");
    } catch {
      setLoading(false);
      setErr("Unable to reach server. Please check your internet connection.");
    }
  };

  // Forgot Password Step 2: Verify 6-digit OTP & save new password
  const handleResetConfirm = async (e) => {
    e.preventDefault();
    if (loading) return;
    setErr("");
    setResetMsg("");
    if (!/^\d{6}$/.test(resetOtp.trim())) {
      setErr("Please enter the 6-digit reset code from your email.");
      return;
    }
    if (!rules(resetNewPw).every((r) => r[1])) {
      setErr("New password must be 8+ chars with 1 capital letter and 1 special character.");
      return;
    }
    setLoading(true);
    try {
      const res = await fetch("/api/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: resetEmail.trim().toLowerCase(),
          otpCode: resetOtp.trim(),
          newPassword: resetNewPw,
        }),
      });
      const data = await res.json().catch(() => null);
      setLoading(false);
      if (!res.ok || !data?.ok) {
        setErr(data?.error || "Could not reset password.");
        return;
      }
      setEmail(resetEmail.trim().toLowerCase());
      setPw("");
      setForgotMode(false);
      setResetOtp("");
      setResetNewPw("");
      setMode("login");
      setResetMsg("Password updated! Sign in with your new password.");
    } catch {
      setLoading(false);
      setErr("Unable to reach server. Please try again.");
    }
  };

  // Account linking submission with password verification
  const submitAccountLink = async (e) => {
    e.preventDefault();
    if (!linkPassword) {
      setErr("Please enter your password to link your Google account.");
      return;
    }

    setLoading(true);
    setErr("");

    try {
      const res = await fetch("/api/auth/google", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          credential: linkingState?.credential,
          accessToken: linkingState?.accessToken,
          googleUser: linkingState?.googleUser,
          linkPassword: linkPassword,
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.ok) {
        setLoading(false);
        setErr(data.error || "Incorrect password. Could not link account.");
        return;
      }

      setLoading(false);
      setLinkingState(null);
      setIsSuccessSweep(true);
      setTimeout(() => {
        onLogin(data.user);
      }, 450);
    } catch {
      setLoading(false);
      setErr("Failed to link account due to connection error.");
    }
  };

  // Demo Google Sign-In for testing the backend database session only if Client ID is not configured
  const handleDemoGoogleSignIn = async () => {
    setLoading(true);
    setErr("");

    const driverName = name.trim() || "KargaPH Driver";
    const driverEmail = name.trim()
      ? `${name.trim().toLowerCase().replace(/[^a-z0-9]/g, "")}@gmail.com`
      : `driver_${Date.now().toString().slice(-4)}@gmail.com`;

    try {
      const res = await fetch("/api/auth/google", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          isDemo: true,
          demoUser: {
            name: driverName,
            email: driverEmail,
            picture: null,
          },
        }),
      });

      let data = null;
      try {
        data = await res.json();
      } catch {}

      if (res.ok && data?.ok && data?.user) {
        try {
          localStorage.setItem("gf_current_user", JSON.stringify(data.user));
          const localList = JSON.parse(localStorage.getItem("gf_local_users") || "[]");
          const updated = [data.user, ...localList.filter((u) => u.id !== data.user.id)].slice(0, 10);
          localStorage.setItem("gf_local_users", JSON.stringify(updated));
        } catch {}

        setLoading(false);
        setIsSuccessSweep(true);
        setTimeout(() => {
          onLogin(data.user);
        }, 450);
        return;
      }

      throw new Error("Demo endpoint unavailable on host");
    } catch (err) {
      console.warn("Authentication endpoint connection notice, proceeding with local profile:", err);
      const fallbackUser = {
        id: `demo-${Date.now()}`,
        name: driverName,
        email: driverEmail,
        picture: null,
        role: "user",
        provider: "google",
      };
      try {
        localStorage.setItem("gf_current_user", JSON.stringify(fallbackUser));
        const localList = JSON.parse(localStorage.getItem("gf_local_users") || "[]");
        const updated = [fallbackUser, ...localList.filter((u) => u.id !== fallbackUser.id)].slice(0, 10);
        localStorage.setItem("gf_local_users", JSON.stringify(updated));
      } catch {}
      setLoading(false);
      setIsSuccessSweep(true);
      setTimeout(() => {
        onLogin(fallbackUser);
      }, 450);
    }
  };

  return (
    <div className={`karga-auth-page ${isSuccessSweep ? "is-exiting-page" : ""}`}>
      {/* 450ms Amber Road-Sweep Transition Overlay upon confirmed success */}
      {isSuccessSweep && <div className="road-sweep-overlay" />}

      {/* Static coastal background & minimal overlay */}
      <div className="karga-bg-wrap">
        <div className="karga-bg-image" />
        <div className="karga-navy-overlay" />
      </div>

      {/* Header: Transparent, absolute top */}
      <header className="karga-header">
        <div className="karga-logo">
          <IconGas size={24} className="logo-icon" />
          <span className="logo-text">
            Karga<span className="logo-ph">PH</span>
          </span>
        </div>
        <div className="header-tagline">Made for Philippine roads.</div>
      </header>

      {/* Two-column Main Section */}
      <main className="karga-main-grid">
        {/* Left Section */}
        <section className="karga-left-section">
          <div className="eyebrow-text">FOR EVERY FILIPINO DRIVER</div>

          <h1 className="hero-headline">
            <span className="headline-line headline-white">Hanap gas.</span>
            <span className="headline-line headline-amber">Tuloy ang</span>
            <span className="headline-line headline-amber">biyahe.</span>
          </h1>

          <div className="hero-subtext">
            <p>Your next fuel stop starts here.</p>
            <p>Sign in and get ready for the road.</p>
          </div>
        </section>

        {/* Right Section: Sign-in card */}
        <section className="karga-right-section">
          <div className="karga-card">
            {/* Forgot Password Flow */}
            {forgotMode ? (
              <div className="account-linking-box">
                <h2 className="card-title">Reset Password</h2>
                <p className="card-subtitle" style={{ marginBottom: "16px" }}>
                  {forgotMode === "request"
                    ? "Enter your registered email address and we'll send a 6-digit security code."
                    : `Enter the 6-digit code sent to ${resetEmail.trim().toLowerCase()} and choose a new password.`}
                </p>

                {forgotMode === "request" ? (
                  <form onSubmit={handleForgotRequest} className="card-form" noValidate>
                    <div className="form-group">
                      <label className="form-label" htmlFor="reset-email">Email Address</label>
                      <div className="input-box">
                        <IconUser size={19} className="input-icon" />
                        <input
                          id="reset-email"
                          type="email"
                          placeholder="e.g. juandelacruz@gmail.com"
                          value={resetEmail}
                          onChange={(e) => setResetEmail(e.target.value)}
                          disabled={loading}
                          autoFocus
                        />
                      </div>
                    </div>
                    {err && <div className="error-alert" role="alert">{err}</div>}
                    <button type="submit" className="karga-submit-btn" disabled={loading}>
                      <span className="submit-label">{loading ? "Sending code..." : "Send 6-Digit Reset Code"}</span>
                    </button>
                  </form>
                ) : (
                  <form onSubmit={handleResetConfirm} className="card-form" noValidate>
                    {resetMsg && <div className="kp-info-banner">{resetMsg}</div>}
                    <div className="form-group">
                      <label className="form-label" htmlFor="reset-otp">6-Digit Security Code</label>
                      <input
                        id="reset-otp"
                        type="text"
                        inputMode="numeric"
                        maxLength={6}
                        className="kp-otp-input"
                        placeholder="000000"
                        value={resetOtp}
                        onChange={(e) => setResetOtp(e.target.value.replace(/\D/g, "").slice(0, 6))}
                        disabled={loading}
                        autoFocus
                      />
                    </div>
                    <div className="form-group">
                      <label className="form-label" htmlFor="reset-new-pw">New Password</label>
                      <div className="input-box">
                        <IconLock size={19} className="input-icon" />
                        <input
                          id="reset-new-pw"
                          type={show ? "text" : "password"}
                          placeholder="Create a strong new password"
                          value={resetNewPw}
                          onChange={(e) => setResetNewPw(e.target.value)}
                          disabled={loading}
                        />
                        <button
                          type="button"
                          className="pw-toggle-btn"
                          onClick={() => setShow(!show)}
                          aria-label={show ? "Hide password" : "Show password"}
                        >
                          {show ? <IconEyeOff size={19} /> : <IconEye size={19} />}
                        </button>
                      </div>
                    </div>
                    <div className="rules-dropdown">
                      <ul className="rules-list">
                        {rules(resetNewPw).map(([text, ok]) => (
                          <li key={text} className={`rule-item ${ok ? "is-valid" : ""}`}>
                            <span className="rule-badge">
                              {ok ? <IconCheck size={12} /> : <IconCircle size={12} />}
                            </span>
                            <span>{text}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                    {err && <div className="error-alert" role="alert">{err}</div>}
                    <button type="submit" className="karga-submit-btn" disabled={loading}>
                      <span className="submit-label">{loading ? "Updating..." : "Reset Password"}</span>
                    </button>
                  </form>
                )}

                <button
                  type="button"
                  className="ghost"
                  style={{ width: "100%", marginTop: "10px", padding: "10px", borderRadius: "10px", color: "#8E9CAE", cursor: "pointer", background: "transparent", border: "1px solid rgba(255,255,255,0.12)" }}
                  onClick={() => {
                    setForgotMode(false);
                    setErr("");
                    setResetMsg("");
                  }}
                >
                  Back to Sign In
                </button>
              </div>
            ) : linkingState ? (
              <div className="account-linking-box">
                <h2 className="card-title">Link Account</h2>
                <p className="card-subtitle" style={{ marginBottom: "18px" }}>
                  An existing account for <b>{linkingState.email}</b> was found. Enter your password to securely link your Google account.
                </p>
                <form onSubmit={submitAccountLink}>
                  <div className="form-group">
                    <label className="form-label" htmlFor="link-password">Account Password</label>
                    <div className="input-box">
                      <IconLock size={19} className="input-icon" />
                      <input
                        id="link-password"
                        type="password"
                        placeholder="Enter your password"
                        value={linkPassword}
                        onChange={(e) => setLinkPassword(e.target.value)}
                        disabled={loading}
                      />
                    </div>
                  </div>
                  {err && <div className="error-alert">{err}</div>}
                  <button type="submit" className="karga-submit-btn" disabled={loading}>
                    <span className="submit-label">{loading ? "Verifying..." : "Verify & Link Account"}</span>
                  </button>
                  <button
                    type="button"
                    className="ghost"
                    style={{ width: "100%", marginTop: "10px", padding: "10px", borderRadius: "10px", color: "#8E9CAE" }}
                    onClick={() => { setLinkingState(null); setErr(""); }}
                  >
                    Cancel
                  </button>
                </form>
              </div>
            ) : (
              <div
                className={`card-animated-body dir-${direction} stage-${transitionStage}`}
                aria-live="polite"
                aria-busy={transitionStage !== "idle"}
              >
                <div className="card-header">
                  <h2 className="card-title">
                    {mode === "login" ? "Tara, biyahe na!" : "Create account."}
                  </h2>
                  {mode === "login" && (
                    <p className="card-subtitle">
                      Sign in to find your next fuel stop.
                    </p>
                  )}
                </div>

                <form onSubmit={submit} className="card-form" noValidate>
                  {/* Invisible Honeypot Trap for Spam Bots */}
                  <div className="kp-hp-field" aria-hidden="true">
                    <label htmlFor="website">Website</label>
                    <input
                      id="website"
                      name="website"
                      type="text"
                      tabIndex={-1}
                      autoComplete="off"
                      value={websiteHp}
                      onChange={(e) => setWebsiteHp(e.target.value)}
                    />
                  </div>

                  {/* Full Name Field (Signup only) */}
                  {mode === "signup" && (
                    <div className="form-group">
                      <label className="form-label" htmlFor="name">Full Name</label>
                      <div className="input-box">
                        <IconUser size={19} className="input-icon" />
                        <input
                          ref={nameInputRef}
                          id="name"
                          name="name"
                          type="text"
                          placeholder="Enter your real name"
                          value={name}
                          onChange={(e) => setName(e.target.value)}
                          autoComplete="name"
                          maxLength={40}
                          disabled={loading || isSuccessSweep || transitionStage !== "idle"}
                        />
                      </div>
                    </div>
                  )}

                  {/* Email Address Field (Unique identifier for both Sign In and Sign Up) */}
                  <div className="form-group">
                    <label className="form-label" htmlFor="auth-email">Email Address</label>
                    <div className="input-box">
                      <IconUser size={19} className="input-icon" />
                      <input
                        ref={mode === "login" ? nameInputRef : undefined}
                        id="auth-email"
                        name="email"
                        type="email"
                        placeholder="e.g. juandelacruz@gmail.com"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        autoComplete="email"
                        maxLength={80}
                        disabled={loading || isSuccessSweep || transitionStage !== "idle"}
                      />
                    </div>
                  </div>

                  {/* Password Field */}
                  <div className="form-group">
                    <div className="kp-label-row">
                      <label className="form-label" htmlFor="password">Password</label>
                      {mode === "login" && (
                        <button
                          type="button"
                          className="kp-forgot-link"
                          onClick={() => {
                            setResetEmail(email);
                            setResetOtp("");
                            setResetNewPw("");
                            setErr("");
                            setResetMsg("");
                            setForgotMode("request");
                          }}
                        >
                          Forgot password?
                        </button>
                      )}
                    </div>
                    <div className="input-box">
                      <IconLock size={19} className="input-icon" />
                      <input
                        id="password"
                        name="password"
                        type={show ? "text" : "password"}
                        placeholder={mode === "login" ? "Enter your password" : "Create password"}
                        value={pw}
                        onChange={(e) => setPw(e.target.value)}
                        autoComplete={mode === "login" ? "current-password" : "new-password"}
                        disabled={loading || isSuccessSweep || transitionStage !== "idle"}
                      />
                      <button
                        type="button"
                        className="pw-toggle-btn"
                        onClick={() => setShow(!show)}
                        aria-label={show ? "Hide password" : "Show password"}
                      >
                        {show ? <IconEyeOff size={19} /> : <IconEye size={19} />}
                      </button>
                    </div>
                  </div>
                  {resetMsg && mode === "login" && <div className="kp-info-banner">{resetMsg}</div>}

                  {/* Password rules in signup mode (or 6-digit Email OTP verification step) */}
                  {mode === "signup" && !otpStep && (
                    <div className="rules-dropdown">
                      <ul className="rules-list">
                        {rules(pw).map(([text, ok]) => (
                          <li key={text} className={`rule-item ${ok ? "is-valid" : ""}`}>
                            <span className="rule-badge">
                              {ok ? <IconCheck size={12} /> : <IconCircle size={12} />}
                            </span>
                            <span>{text}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {mode === "signup" && otpStep && (
                    <div className="kp-otp-panel">
                      <div className="kp-otp-title">Email Verification Required</div>
                      <p className="kp-otp-desc">
                        Enter the 6-digit security code sent to <strong>{email.trim().toLowerCase()}</strong>.
                      </p>
                      <input
                        id="signup-otp"
                        type="text"
                        inputMode="numeric"
                        maxLength={6}
                        autoComplete="one-time-code"
                        className="kp-otp-input"
                        placeholder="000000"
                        value={otpCode}
                        onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                        disabled={loading || isSuccessSweep}
                        autoFocus
                      />
                      <div className="kp-otp-actions">
                        <button
                          type="button"
                          className="kp-otp-link-btn"
                          disabled={loading || otpCooldown > 0}
                          onClick={async () => {
                            setErr("");
                            setLoading(true);
                            try {
                              const res = await fetch("/api/auth/request-otp", {
                                method: "POST",
                                headers: { "Content-Type": "application/json" },
                                credentials: "include",
                                body: JSON.stringify({
                                  name: name.trim(),
                                  email: email.trim().toLowerCase(),
                                  password: pw,
                                  website: websiteHp,
                                  formElapsedMs: Date.now() - formLoadedAtRef.current,
                                }),
                              });
                              const data = await res.json().catch(() => null);
                              if (!res.ok || !data?.ok) {
                                setErr(data?.error || "Could not resend code.");
                              } else {
                                setOtpCooldown(45);
                              }
                            } catch {
                              setErr("Failed to resend verification code.");
                            }
                            setLoading(false);
                          }}
                        >
                          {otpCooldown > 0 ? `Resend code (${otpCooldown}s)` : "Resend code"}
                        </button>
                        <button
                          type="button"
                          className="kp-otp-link-btn"
                          disabled={loading}
                          onClick={() => {
                            setOtpStep(false);
                            setOtpCode("");
                            setErr("");
                          }}
                        >
                          Edit email
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Error message */}
                  {err && (
                    <div className="error-alert" role="alert">
                      {err}
                    </div>
                  )}

                  {/* Full-width Amber-to-Orange Button */}
                  <button
                    type="submit"
                    className="karga-submit-btn"
                    disabled={loading || isSuccessSweep || transitionStage !== "idle"}
                  >
                    {loading ? (
                      <div className="btn-driver-lane">
                        <div className="dashed-lane-track" />
                        <div className="mini-car-driver">
                          <IconMiniCar size={18} color="#0B1220" />
                        </div>
                        <span className="driver-lane-text">Verifying engine...</span>
                      </div>
                    ) : (
                      <>
                        <span className="submit-label">
                          {mode === "login"
                            ? "Sign in"
                            : otpStep
                            ? "Verify & Create account"
                            : "Continue with Email"}
                        </span>
                        <IconArrowRight size={19} className="submit-arrow" />
                      </>
                    )}
                  </button>

                  {/* Divider */}
                  <div className="divider-row">
                    <span className="divider-line" />
                    <span className="divider-label">or continue with</span>
                    <span className="divider-line" />
                  </div>

                  {/* Google Sign-In Button */}
                  <div className="google-sign-in-slot">
                    {isGoogleConfigured ? (
                      <GoogleOAuthButton
                        onLogin={onLogin}
                        setLoading={setLoading}
                        setErr={setErr}
                        loading={loading || transitionStage !== "idle"}
                        isSuccessSweep={isSuccessSweep}
                        setIsSuccessSweep={setIsSuccessSweep}
                        onRequireLinking={setLinkingState}
                      />
                    ) : (
                      <GoogleFallbackButton
                        onDemoSignIn={handleDemoGoogleSignIn}
                        loading={loading || transitionStage !== "idle"}
                        isSuccessSweep={isSuccessSweep}
                      />
                    )}
                  </div>

                  {/* Existing Accounts Section with Remove and Delete */}
                  {existingAccounts.length > 0 && (
                    <div className="existing-accounts-box">
                      <button
                        type="button"
                        className="existing-accounts-toggle"
                        aria-expanded={showAccounts}
                        onClick={() => setShowAccounts(!showAccounts)}
                      >
                        <span style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                          <IconUsers size={16} />
                          <span>Existing Accounts</span>
                          <span className="existing-accounts-badge">{existingAccounts.length}</span>
                        </span>
                        <span style={{ display: "inline-flex", alignItems: "center", gap: "4px" }}>
                          <span>{showAccounts ? "Hide" : "View"}</span>
                          <IconChevronDown size={14} className="kp-chevron" />
                        </span>
                      </button>

                      {showAccounts && (
                        <div className="accounts-list">
                          {existingAccounts.map((acc) => {
                            const initials = (acc.name || "U")
                              .split(" ")
                              .map((w) => w[0])
                              .join("")
                              .slice(0, 2)
                              .toUpperCase();

                            const isConfirming = confirmDeleteId === acc.id;
                            const isDeleting = deletingId === acc.id;

                            return (
                              <div key={acc.id} className="account-item">
                                <div
                                  className="account-left"
                                  onClick={() => handleSelectAccount(acc)}
                                  title={`Select ${acc.name} to sign in`}
                                >
                                  {acc.picture ? (
                                    <img src={acc.picture} alt={acc.name} referrerPolicy="no-referrer" className="account-avatar-img" />
                                  ) : (
                                    <div className="account-avatar-initials">{initials}</div>
                                  )}
                                  <div className="account-details">
                                    <div className="account-name-row">
                                      <span className="account-name">{acc.name}</span>
                                      <span className={`account-provider-tag ${acc.provider}`}>
                                        {acc.provider === "google" ? "GOOGLE" : "PASSWORD"}
                                      </span>
                                    </div>
                                    {acc.email && <span className="account-email">{acc.email}</span>}
                                  </div>
                                </div>

                                {isConfirming ? (
                                  <div className="account-delete-confirm">
                                    <button
                                      type="button"
                                      className="account-delete-confirm-btn"
                                      onClick={() => handleDeleteAccount(acc.id, acc.name)}
                                      disabled={isDeleting}
                                    >
                                      {isDeleting ? "Deleting..." : "Delete"}
                                    </button>
                                    <button
                                      type="button"
                                      className="account-delete-cancel-btn"
                                      onClick={() => setConfirmDeleteId(null)}
                                      disabled={isDeleting}
                                    >
                                      Cancel
                                    </button>
                                  </div>
                                ) : (
                                  <button
                                    type="button"
                                    className="account-delete-btn"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setConfirmDeleteId(acc.id);
                                    }}
                                    title={`Delete account ${acc.name}`}
                                    aria-label={`Delete account ${acc.name}`}
                                  >
                                    <IconTrash size={15} />
                                  </button>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Guest Map Preview button (no login wall) */}
                  {onGuestBrowse && (
                    <button
                      type="button"
                      className="kp-guest-btn"
                      disabled={loading || isSuccessSweep}
                      onClick={onGuestBrowse}
                    >
                      Explore Map as Guest &rarr;
                    </button>
                  )}

                  {/* Footer switch prompt */}
                  <div className="card-switch-prompt">
                    <span className="switch-text">
                      {mode === "login" ? "New to KargaPH? " : "Already have an account? "}
                    </span>
                    <button
                      type="button"
                      className="switch-btn"
                      disabled={transitionStage !== "idle"}
                      onClick={() => handleSwitchMode(mode === "login" ? "signup" : "login")}
                    >
                      {mode === "login" ? "Create an account" : "Sign in"}
                    </button>
                  </div>

                  {/* Privacy Policy & Terms of Service */}
                  <div className="kp-auth-legal-row">
                    <span>By continuing, you agree to our </span>
                    <button type="button" className="kp-legal-link" onClick={() => setLegalTab("terms")}>
                      Terms
                    </button>
                    <span> &amp; </span>
                    <button type="button" className="kp-legal-link" onClick={() => setLegalTab("privacy")}>
                      Privacy Policy
                    </button>
                  </div>
                </form>
              </div>
            )}
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="karga-footer">
        <div className="footer-left" data-phrase="Hanap gas. Tuloy ang biyahe.">
          Hanap gas. Tuloy ang biyahe.
        </div>
        <div className="footer-right">Cars · Motorcycles · Trucks · EV Charging</div>
      </footer>

      {legalTab && (
        <LegalModal
          tab={legalTab}
          onClose={() => setLegalTab(null)}
          onSwitchTab={(t) => setLegalTab(t)}
        />
      )}
    </div>
  );
}
