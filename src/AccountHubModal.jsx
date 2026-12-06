import { useState, useEffect } from "react";
import {
  IconX,
  IconCheck,
  IconSettings,
  IconShieldCheck,
  IconHelpCircle,
  IconLock,
  IconLogout,
  IconChevronDown,
} from "./icons.jsx";
import { speakNavAlert } from "./HomepageTools.jsx";

const SUPPORT_CATEGORIES = [
  "Map / GPS Issue",
  "Gas Station Info",
  "Google Sign-In / Account",
  "Bug / Error",
  "Feature Suggestion",
];

const QUICK_FAQS = [
  {
    q: "Why isn't my live GPS location updating?",
    a: "Make sure Location / GPS permission is allowed for this site in your browser settings and that you're on HTTPS or localhost.",
  },
  {
    q: "How do I update fuel prices for a gas station?",
    a: "Click 'Report ₱' on any gas station card in the sidebar to submit Unleaded, Premium, or Diesel prices.",
  },
  {
    q: "How do Google Sign-In security alerts work?",
    a: "Every time you sign in with Google, KargaPH automatically sends a sign-in alert email with the time and device to your Gmail inbox.",
  },
];

export default function AccountHubModal({
  initialTab = "settings",
  user,
  currentArea,
  settings,
  onSaveSettings,
  onExportData,
  loginHistory,
  onLogoutAll,
  onClose,
}) {
  const [tab, setTab] = useState(initialTab);

  // Settings form state
  const [defaultMap, setDefaultMap] = useState(settings.defaultMap || "googleRoads");
  const [distanceUnit, setDistanceUnit] = useState(settings.distanceUnit || "km");
  const [searchRadiusKm, setSearchRadiusKm] = useState(String(settings.searchRadiusKm || 5));
  const [themeMode, setThemeMode] = useState(settings.themeMode || "dark");
  const [largeText, setLargeText] = useState(Boolean(settings.largeText));
  const [defaultSort, setDefaultSort] = useState(settings.defaultSort || "nearest");
  const [defaultOnly24h, setDefaultOnly24h] = useState(Boolean(settings.defaultOnly24h));
  const [externalMapApp, setExternalMapApp] = useState(settings.externalMapApp || "google");
  const [voiceEnabled, setVoiceEnabled] = useState(settings.voiceEnabled ?? true);
  const [voiceLang, setVoiceLang] = useState(settings.voiceLang || "en-PH");
  const [autoLocate, setAutoLocate] = useState(settings.autoLocate ?? true);
  const [emailAlerts, setEmailAlerts] = useState(settings.emailAlerts ?? true);
  const [settingsSaved, setSettingsSaved] = useState(false);

  // Security state
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [pwMsg, setPwMsg] = useState(null); // { type: 'ok' | 'err', text }
  const [pwLoading, setPwLoading] = useState(false);
  const [loggingOutAll, setLoggingOutAll] = useState(false);

  // Help & Support state
  const [category, setCategory] = useState(SUPPORT_CATEGORIES[0]);
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [supportSending, setSupportSending] = useState(false);
  const [supportStatus, setSupportStatus] = useState(null);
  const [openFaqIdx, setOpenFaqIdx] = useState(null);
  const ticketKey = `gf_support_tickets_${user.id || user.email || "default"}`;
  const [tickets, setTickets] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem(ticketKey) || "[]");
    } catch {
      return [];
    }
  });

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const handleSaveSettings = (e) => {
    e.preventDefault();
    onSaveSettings({
      defaultMap,
      distanceUnit,
      searchRadiusKm: Number(searchRadiusKm) || 5,
      themeMode,
      largeText,
      defaultSort,
      defaultOnly24h,
      externalMapApp,
      voiceEnabled,
      voiceLang,
      autoLocate,
      emailAlerts,
    });
    setSettingsSaved(true);
    setTimeout(() => setSettingsSaved(false), 2000);
  };

  const handleTestVoice = () => {
    const sample =
      voiceLang === "fil-PH"
        ? "Handa na ang KargaPH voice navigation. Ingat sa biyahe!"
        : "KargaPH voice navigation is ready. Safe driving!";
    speakNavAlert(sample, true, voiceLang);
  };

  const handleClearCache = () => {
    try {
      localStorage.removeItem("gf_station_prices");
      localStorage.removeItem("gf_favs");
    } catch {}
    setSettingsSaved(true);
    setTimeout(() => setSettingsSaved(false), 2000);
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    setPwMsg(null);
    if (!currentPassword || !newPassword) {
      setPwMsg({ type: "err", text: "Please fill in both password fields." });
      return;
    }
    if (newPassword.length < 8 || !/[A-Z]/.test(newPassword) || !/[^A-Za-z0-9]/.test(newPassword)) {
      setPwMsg({ type: "err", text: "New password needs 8+ chars, 1 capital letter, and 1 special character." });
      return;
    }
    setPwLoading(true);
    try {
      const res = await fetch("/api/auth/change-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      const data = await res.json().catch(() => null);
      if (res.ok && data?.ok) {
        setCurrentPassword("");
        setNewPassword("");
        setPwMsg({ type: "ok", text: "Password updated successfully." });
      } else {
        setPwMsg({ type: "err", text: data?.error || "Could not update password." });
      }
    } catch {
      setPwMsg({ type: "err", text: "Unable to reach authentication server." });
    } finally {
      setPwLoading(false);
    }
  };

  const handleLogoutAllDevices = async () => {
    setLoggingOutAll(true);
    try {
      await fetch("/api/auth/logout-all", { method: "POST", credentials: "include" });
    } catch {}
    setLoggingOutAll(false);
    onLogoutAll();
  };

  const handleSubmitSupport = async (e) => {
    e.preventDefault();
    setSupportStatus(null);
    if (!message.trim()) {
      setSupportStatus({ type: "err", text: "Please describe the problem so the admin can help." });
      return;
    }

    setSupportSending(true);
    let sent = false;
    let ticketId = `KP-${Date.now().toString(36).toUpperCase().slice(-6)}`;

    try {
      const res = await fetch("/api/support", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: user.name,
          email: user.email || "",
          category,
          subject: subject.trim() || `${category} Report`,
          message: message.trim(),
          area: currentArea,
        }),
      });
      const data = await res.json().catch(() => null);
      if (res.ok && data?.ok) {
        sent = Boolean(data.sent);
        if (data.ticketId) ticketId = data.ticketId;
      }
    } catch {}

    const newTicket = {
      id: ticketId,
      category,
      subject: subject.trim() || `${category} Report`,
      message: message.trim(),
      sent,
      createdAt: new Date().toISOString(),
    };
    const nextTickets = [newTicket, ...tickets].slice(0, 15);
    setTickets(nextTickets);
    try {
      localStorage.setItem(ticketKey, JSON.stringify(nextTickets));
    } catch {}

    setSubject("");
    setMessage("");
    setSupportSending(false);
    setSupportStatus({
      type: "ok",
      text: sent
        ? `Report ${ticketId} sent directly to the KargaPH Admin email!`
        : `Report ${ticketId} saved locally. Configure email on the server to notify Admin inbox.`,
    });
  };

  return (
    <div className="kp-profile-overlay" onClick={onClose} role="presentation">
      <div
        className="kp-profile-modal kp-hub-modal"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="kp-hub-title"
      >
        {/* Header */}
        <div className="kp-profile-header">
          <div>
            <h2 id="kp-hub-title" className="kp-profile-title">
              {tab === "settings"
                ? "App Settings"
                : tab === "security"
                ? "Security & Privacy"
                : "Help & Support"}
            </h2>
            <p className="kp-profile-subtitle">
              {tab === "settings"
                ? "Customize your map, units, and notification preferences"
                : tab === "security"
                ? "Protect your account, review login activity, and manage sessions"
                : "Report a problem directly to the KargaPH Admin"}
            </p>
          </div>
          <button type="button" className="kp-profile-close" onClick={onClose} aria-label="Close">
            <IconX size={18} />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="kp-hub-tabs" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={tab === "settings"}
            className={`kp-hub-tab ${tab === "settings" ? "active" : ""}`}
            onClick={() => setTab("settings")}
          >
            <IconSettings size={15} />
            <span>Settings</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "security"}
            className={`kp-hub-tab ${tab === "security" ? "active" : ""}`}
            onClick={() => setTab("security")}
          >
            <IconShieldCheck size={15} />
            <span>Security</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "support"}
            className={`kp-hub-tab ${tab === "support" ? "active" : ""}`}
            onClick={() => setTab("support")}
          >
            <IconHelpCircle size={15} />
            <span>Help & Support</span>
          </button>
        </div>

        {/* TAB 1: SETTINGS */}
        {tab === "settings" && (
          <form className="kp-profile-form" onSubmit={handleSaveSettings}>
            <div className="kp-profile-fields-grid">
              <div className="kp-profile-field">
                <label htmlFor="set-map" className="kp-profile-label">Default Map Layer</label>
                <select
                  id="set-map"
                  className="kp-profile-input"
                  value={defaultMap}
                  onChange={(e) => setDefaultMap(e.target.value)}
                >
                  <option value="googleRoads">Google Maps (Roads)</option>
                  <option value="googleHybrid">Google Satellite</option>
                  <option value="osm">OpenStreetMap</option>
                </select>
              </div>

              <div className="kp-profile-field">
                <label htmlFor="set-radius" className="kp-profile-label">Search Radius</label>
                <select
                  id="set-radius"
                  className="kp-profile-input"
                  value={searchRadiusKm}
                  onChange={(e) => setSearchRadiusKm(e.target.value)}
                >
                  <option value="2">2 km (City / Nearby)</option>
                  <option value="5">5 km (Standard)</option>
                  <option value="10">10 km (Wide Area)</option>
                  <option value="15">15 km (Provincial Highway)</option>
                </select>
              </div>

              <div className="kp-profile-field">
                <label htmlFor="set-unit" className="kp-profile-label">Distance Unit</label>
                <select
                  id="set-unit"
                  className="kp-profile-input"
                  value={distanceUnit}
                  onChange={(e) => setDistanceUnit(e.target.value)}
                >
                  <option value="km">Kilometers (km)</option>
                  <option value="mi">Miles (mi)</option>
                </select>
              </div>

              <div className="kp-profile-field">
                <label htmlFor="set-theme" className="kp-profile-label">Display & Theme Mode</label>
                <select
                  id="set-theme"
                  className="kp-profile-input"
                  value={themeMode}
                  onChange={(e) => setThemeMode(e.target.value)}
                >
                  <option value="dark">Dark Mode (Night Driving)</option>
                  <option value="light">Light Mode (Daytime)</option>
                  <option value="auto">Auto (System Default)</option>
                </select>
              </div>

              <div className="kp-profile-field">
                <label htmlFor="set-sort" className="kp-profile-label">Default Station Sort</label>
                <select
                  id="set-sort"
                  className="kp-profile-input"
                  value={defaultSort}
                  onChange={(e) => setDefaultSort(e.target.value)}
                >
                  <option value="nearest">Nearest First</option>
                  <option value="cheapest_unleaded">Cheapest Unleaded</option>
                  <option value="cheapest_diesel">Cheapest Diesel</option>
                  <option value="highest_rated">Highest Rated</option>
                </select>
              </div>

              <div className="kp-profile-field">
                <label htmlFor="set-ext-map" className="kp-profile-label">External Maps App</label>
                <select
                  id="set-ext-map"
                  className="kp-profile-input"
                  value={externalMapApp}
                  onChange={(e) => setExternalMapApp(e.target.value)}
                >
                  <option value="google">Google Maps</option>
                  <option value="waze">Waze</option>
                </select>
              </div>
            </div>

            {/* Voice Navigation Controls */}
            <div className="kp-settings-voice-box">
              <div className="kp-settings-voice-row">
                <div className="kp-profile-field" style={{ flex: 1 }}>
                  <label htmlFor="set-voice-lang" className="kp-profile-label">Voice Navigation Language</label>
                  <select
                    id="set-voice-lang"
                    className="kp-profile-input"
                    value={voiceLang}
                    onChange={(e) => setVoiceLang(e.target.value)}
                  >
                    <option value="en-PH">English (Philippines)</option>
                    <option value="fil-PH">Filipino / Tagalog</option>
                  </select>
                </div>
                <button type="button" className="kp-profile-btn-cancel kp-test-voice-btn" onClick={handleTestVoice}>
                  🔊 Test Voice
                </button>
              </div>
            </div>

            <div className="kp-toggle-list">
              <label className="kp-toggle-row">
                <div>
                  <div className="kp-toggle-title">Voice Turn-by-Turn & Arrival Alerts</div>
                  <div className="kp-toggle-desc">Announce route start, recalculations, and arrival during live GPS navigation.</div>
                </div>
                <input
                  type="checkbox"
                  checked={voiceEnabled}
                  onChange={(e) => setVoiceEnabled(e.target.checked)}
                />
              </label>

              <label className="kp-toggle-row">
                <div>
                  <div className="kp-toggle-title">Larger Driver Text</div>
                  <div className="kp-toggle-desc">Increase station names, fuel prices, and ETA text size for easier reading.</div>
                </div>
                <input
                  type="checkbox"
                  checked={largeText}
                  onChange={(e) => setLargeText(e.target.checked)}
                />
              </label>

              <label className="kp-toggle-row">
                <div>
                  <div className="kp-toggle-title">24/7 Open Stations Only by Default</div>
                  <div className="kp-toggle-desc">Automatically filter for 24/7 open gas stations when loading the homepage.</div>
                </div>
                <input
                  type="checkbox"
                  checked={defaultOnly24h}
                  onChange={(e) => setDefaultOnly24h(e.target.checked)}
                />
              </label>

              <label className="kp-toggle-row">
                <div>
                  <div className="kp-toggle-title">Auto-Locate on Startup</div>
                  <div className="kp-toggle-desc">Automatically center the map on your GPS location when opening KargaPH.</div>
                </div>
                <input
                  type="checkbox"
                  checked={autoLocate}
                  onChange={(e) => setAutoLocate(e.target.checked)}
                />
              </label>

              <label className="kp-toggle-row">
                <div>
                  <div className="kp-toggle-title">Google Sign-In Email Alerts</div>
                  <div className="kp-toggle-desc">Receive an email notification whenever your Google account signs in.</div>
                </div>
                <input
                  type="checkbox"
                  checked={emailAlerts}
                  onChange={(e) => setEmailAlerts(e.target.checked)}
                />
              </label>
            </div>

            {/* Data Export / Backup */}
            <div className="kp-export-row">
              <span className="kp-profile-label">Export / Backup My Data</span>
              <div className="kp-export-btns">
                <button
                  type="button"
                  className="kp-profile-btn-cancel"
                  onClick={() => onExportData?.("json")}
                >
                  Export JSON
                </button>
                <button
                  type="button"
                  className="kp-profile-btn-cancel"
                  onClick={() => onExportData?.("csv")}
                >
                  Export Fuel Logs (CSV)
                </button>
                <button type="button" className="kp-profile-btn-cancel" onClick={handleClearCache}>
                  Reset Cache
                </button>
              </div>
            </div>

            <div className="kp-profile-actions">
              <span className="kp-profile-hint">All settings apply immediately on save.</span>
              <div className="kp-profile-action-btns">
                {settingsSaved && (
                  <span className="kp-profile-saved-toast">
                    <IconCheck size={14} /> Saved!
                  </span>
                )}
                <button type="submit" className="kp-profile-btn-save">Save Settings</button>
              </div>
            </div>
          </form>
        )}

        {/* TAB 2: SECURITY */}
        {tab === "security" && (
          <div className="kp-profile-form">
            <div className="kp-security-status-grid">
              <div className="kp-security-card">
                <span className="kp-security-badge ok">Active</span>
                <div className="kp-security-card-title">Auth Protection</div>
                <div className="kp-security-card-desc">
                  {user.provider === "google"
                    ? "Verified via Google OAuth 2.0 + Gmail login alerts"
                    : "Salted Scrypt password hash + HTTP-only session cookie"}
                </div>
              </div>
              <div className="kp-security-card">
                <span className="kp-security-badge ok">Enabled</span>
                <div className="kp-security-card-title">Request Guard</div>
                <div className="kp-security-card-desc">
                  Rate limiting, CSRF origin checks & strict security headers
                </div>
              </div>
            </div>

            {user.provider !== "google" && (
              <form className="kp-security-pw-box" onSubmit={handleChangePassword}>
                <div className="kp-profile-label kp-tool-title">
                  <IconLock size={14} /> Change Account Password
                </div>
                <div className="kp-profile-fields-grid">
                  <input
                    type="password"
                    className="kp-profile-input"
                    placeholder="Current password"
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                  />
                  <input
                    type="password"
                    className="kp-profile-input"
                    placeholder="New password (8+ chars, A-Z, symbol)"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                  />
                </div>
                {pwMsg && (
                  <div className={pwMsg.type === "ok" ? "kp-profile-saved-toast" : "kp-status-alert"}>
                    {pwMsg.text}
                  </div>
                )}
                <div className="kp-security-pw-actions">
                  <button type="submit" className="kp-profile-btn-save" disabled={pwLoading}>
                    {pwLoading ? "Updating..." : "Update Password"}
                  </button>
                </div>
              </form>
            )}

            <div className="kp-profile-section">
              <label className="kp-profile-label">Recent Login Activity</label>
              <div className="kp-activity-list">
                {loginHistory.length === 0 ? (
                  <div className="kp-fuel-log-empty">No recent activity recorded yet.</div>
                ) : (
                  loginHistory.map((item) => (
                    <div key={item.id} className="kp-activity-item">
                      <div>
                        <div className="kp-activity-title">
                          {item.provider === "google" ? "Google Sign-In" : "Password Sign-In"} · {item.device}
                        </div>
                        <div className="kp-activity-meta">
                          {new Date(item.at).toLocaleString("en-PH", { dateStyle: "medium", timeStyle: "short" })}
                        </div>
                      </div>
                      <span className="kp-security-badge ok">Verified</span>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="kp-profile-actions">
              <span className="kp-profile-hint">Revoke active sessions across all browsers.</span>
              <button
                type="button"
                className="kp-security-logout-all-btn"
                onClick={handleLogoutAllDevices}
                disabled={loggingOutAll}
              >
                <IconLogout size={15} />
                <span>{loggingOutAll ? "Signing out..." : "Sign Out All Devices"}</span>
              </button>
            </div>
          </div>
        )}

        {/* TAB 3: HELP & SUPPORT */}
        {tab === "support" && (
          <div className="kp-profile-form">
            <form className="kp-profile-form" onSubmit={handleSubmitSupport}>
              <div className="kp-profile-fields-grid">
                <div className="kp-profile-field">
                  <label htmlFor="sup-cat" className="kp-profile-label">Problem Category</label>
                  <select
                    id="sup-cat"
                    className="kp-profile-input"
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                  >
                    {SUPPORT_CATEGORIES.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </div>
                <div className="kp-profile-field">
                  <label htmlFor="sup-sub" className="kp-profile-label">Subject</label>
                  <input
                    id="sup-sub"
                    type="text"
                    className="kp-profile-input"
                    placeholder="Short summary of the issue"
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    maxLength={80}
                  />
                </div>
              </div>

              <div className="kp-profile-field">
                <label htmlFor="sup-msg" className="kp-profile-label">Describe the Problem</label>
                <textarea
                  id="sup-msg"
                  className="kp-profile-textarea"
                  rows={3}
                  placeholder="Tell the KargaPH Admin what happened, what page or station was affected, and any error you saw..."
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  maxLength={2000}
                />
              </div>

              {supportStatus && (
                <div className={supportStatus.type === "ok" ? "kp-support-success" : "kp-status-alert"}>
                  {supportStatus.text}
                </div>
              )}

              <div className="kp-profile-actions">
                <span className="kp-profile-hint">Sent directly to the KargaPH Admin email.</span>
                <button type="submit" className="kp-profile-btn-save" disabled={supportSending}>
                  {supportSending ? "Sending..." : "Send Report to Admin"}
                </button>
              </div>
            </form>

            {tickets.length > 0 && (
              <div className="kp-profile-section">
                <label className="kp-profile-label">Your Submitted Reports</label>
                <div className="kp-activity-list">
                  {tickets.slice(0, 4).map((t) => (
                    <div key={t.id} className="kp-activity-item">
                      <div>
                        <div className="kp-activity-title">{t.id} · {t.subject}</div>
                        <div className="kp-activity-meta">
                          {t.category} · {new Date(t.createdAt).toLocaleDateString("en-PH", { month: "short", day: "numeric" })}
                        </div>
                      </div>
                      <span className={`kp-security-badge ${t.sent ? "ok" : "warn"}`}>
                        {t.sent ? "Emailed Admin" : "Saved"}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="kp-profile-section">
              <label className="kp-profile-label">Quick Help & FAQs</label>
              <div className="kp-faq-list">
                {QUICK_FAQS.map((faq, idx) => {
                  const open = openFaqIdx === idx;
                  return (
                    <div key={faq.q} className="kp-faq-item">
                      <button
                        type="button"
                        className="kp-faq-question"
                        onClick={() => setOpenFaqIdx(open ? null : idx)}
                        aria-expanded={open}
                      >
                        <span>{faq.q}</span>
                        <IconChevronDown size={15} className="kp-chevron" />
                      </button>
                      {open && <p className="kp-faq-answer">{faq.a}</p>}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
