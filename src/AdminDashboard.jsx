import { useState, useEffect, useCallback } from "react";
import {
  IconGas,
  IconUsers,
  IconShieldCheck,
  IconHelpCircle,
  IconRefresh,
  IconTrash,
  IconCheck,
  IconLogout,
  IconSearch,
  IconTag,
  IconStar,
} from "./icons.jsx";
import { STATION_AMENITIES } from "./HomepageTools.jsx";

function formatUptime(sec = 0) {
  if (!sec || sec < 60) return `${sec || 0}s`;
  const hrs = Math.floor(sec / 3600);
  const mins = Math.floor((sec % 3600) / 60);
  return hrs > 0 ? `${hrs}h ${mins}m` : `${mins}m`;
}

export default function AdminDashboard({
  user,
  advisory,
  announcement,
  onAdvisoryUpdated,
  onAnnouncementUpdated,
  onBackToMap,
  onLogout,
}) {
  const [activeTab, setActiveTab] = useState("overview"); // "overview" | "tickets" | "users" | "advisory" | "community"
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState({
    totalUsers: 0,
    googleUsers: 0,
    localUsers: 0,
    newUsers7d: 0,
    activeSessions: 0,
    openTickets: 0,
    resolvedTickets: 0,
    totalFavorites: 0,
  });
  const [systemHealth, setSystemHealth] = useState({
    database: "SQLite Online",
    emailAlerts: "Checking...",
    googleOAuth: "Configured",
    uptimeSeconds: 0,
    nodeVersion: "",
  });
  const [users, setUsers] = useState([]);
  const [tickets, setTickets] = useState([]);
  const [auditLogs, setAuditLogs] = useState([]);
  const [customStations, setCustomStations] = useState([]);
  const [liveAnalytics, setLiveAnalytics] = useState({
    onlineNow: 0,
    navigatingNow: 0,
    active24hCount: 0,
    todayRoutes: 0,
    todaySearches: 0,
    todayLogins: 0,
    onlineUsers: [],
    deviceBreakdown: [],
    vehicleBreakdown: [],
    topAreas: [],
    last7Days: [],
  });
  const [autoRefreshLive, setAutoRefreshLive] = useState(true);
  const [userSearch, setUserSearch] = useState("");
  const [ticketFilter, setTicketFilter] = useState("all");
  const [notice, setNotice] = useState("");

  // Inline Ticket Email Reply state
  const [replyTicketId, setReplyTicketId] = useState(null);
  const [replyMessage, setReplyMessage] = useState("");
  const [sendingReply, setSendingReply] = useState(false);

  // Add Verified Gas Station form state
  const [stName, setStName] = useState("");
  const [stBrand, setStBrand] = useState("Petron");
  const [stAddr, setStAddr] = useState("");
  const [stHours, setStHours] = useState("24/7");
  const [stLat, setStLat] = useState("14.5842");
  const [stLon, setStLon] = useState("121.1763");
  const [stUnleaded, setStUnleaded] = useState("");
  const [stDiesel, setStDiesel] = useState("");
  const [savingStation, setSavingStation] = useState(false);

  // Fuel Advisory state
  const [gasDelta, setGasDelta] = useState(advisory?.gasolineDelta || "+₱0.80/L");
  const [dieselDelta, setDieselDelta] = useState(advisory?.dieselDelta || "-₱0.40/L");
  const [keroseneDelta, setKeroseneDelta] = useState(advisory?.keroseneDelta || "-₱0.20/L");
  const [advisoryNote, setAdvisoryNote] = useState(
    advisory?.note || "Tip: Gas up before Tuesday 6:00 AM if using gasoline."
  );
  const [savingAdvisory, setSavingAdvisory] = useState(false);

  // Site-Wide Broadcast Announcement state
  const [annEnabled, setAnnEnabled] = useState(Boolean(announcement?.enabled));
  const [annLevel, setAnnLevel] = useState(announcement?.level || "info");
  const [annTitle, setAnnTitle] = useState(announcement?.title || "");
  const [annMessage, setAnnMessage] = useState(announcement?.message || "");
  const [savingAnnouncement, setSavingAnnouncement] = useState(false);

  // Community moderation data (fuel price reports & station ratings/amenities)
  const [communityPrices, setCommunityPrices] = useState({});
  const [communityRatings, setCommunityRatings] = useState({});
  const [communityAmenities, setCommunityAmenities] = useState({});

  const loadCommunityData = useCallback(() => {
    try {
      setCommunityPrices(JSON.parse(localStorage.getItem("gf_station_prices") || "{}"));
      setCommunityRatings(JSON.parse(localStorage.getItem("gf_station_ratings") || "{}"));
      setCommunityAmenities(JSON.parse(localStorage.getItem("gf_station_amenities") || "{}"));
    } catch {}
  }, []);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    loadCommunityData();
    try {
      const res = await fetch("/api/admin/overview", { credentials: "include" });
      if (res.ok) {
        const data = await res.json();
        if (data?.ok) {
          setStats((prev) => ({ ...prev, ...(data.stats || {}) }));
          setUsers(Array.isArray(data.users) ? data.users : []);
          setTickets(Array.isArray(data.tickets) ? data.tickets : []);
          setAuditLogs(Array.isArray(data.auditLogs) ? data.auditLogs : []);
          setCustomStations(Array.isArray(data.customStations) ? data.customStations : []);
          if (data.liveAnalytics) setLiveAnalytics(data.liveAnalytics);
          if (data.systemHealth) setSystemHealth(data.systemHealth);
          if (data.advisory) {
            setGasDelta(data.advisory.gasolineDelta);
            setDieselDelta(data.advisory.dieselDelta);
            setKeroseneDelta(data.advisory.keroseneDelta);
            setAdvisoryNote(data.advisory.note);
          }
          if (data.announcement) {
            setAnnEnabled(Boolean(data.announcement.enabled));
            setAnnLevel(data.announcement.level || "info");
            setAnnTitle(data.announcement.title || "");
            setAnnMessage(data.announcement.message || "");
          }
          setLoading(false);
          return;
        }
      }
    } catch {}

    // Static hosting local fallback
    try {
      const localUsers = JSON.parse(localStorage.getItem("gf_local_users") || "[]");
      const allTickets = [];
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && k.startsWith("gf_support_tickets_")) {
          const list = JSON.parse(localStorage.getItem(k) || "[]");
          if (Array.isArray(list)) allTickets.push(...list);
        }
      }
      setUsers(Array.isArray(localUsers) ? localUsers : []);
      setTickets(allTickets);
      const gCount = localUsers.filter((u) => u.provider === "google").length;
      setStats({
        totalUsers: localUsers.length,
        googleUsers: gCount,
        localUsers: localUsers.length - gCount,
        newUsers7d: localUsers.length,
        activeSessions: 1,
        openTickets: allTickets.filter((t) => (t.status || "open") === "open").length,
        resolvedTickets: allTickets.filter((t) => t.status === "resolved").length,
        totalFavorites: JSON.parse(localStorage.getItem("gf_favs") || "[]").length,
      });
      setSystemHealth({
        database: "Local Storage Mode",
        emailAlerts: "Vercel Serverless",
        googleOAuth: "Configured",
        uptimeSeconds: 0,
        nodeVersion: "Static",
      });
    } catch {}
    setLoading(false);
  }, [loadCommunityData]);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  // Auto-refresh live user traffic every 15s while Live Traffic tab is open
  useEffect(() => {
    if (!autoRefreshLive || activeTab !== "live") return;
    const timer = setInterval(() => {
      loadOverview();
    }, 15000);
    return () => clearInterval(timer);
  }, [autoRefreshLive, activeTab, loadOverview]);

  const showToast = (msg) => {
    setNotice(msg);
    setTimeout(() => setNotice(""), 2600);
  };

  const handleToggleTicketStatus = async (ticket) => {
    const nextStatus = ticket.status === "resolved" ? "open" : "resolved";
    setTickets((prev) => prev.map((t) => (t.id === ticket.id ? { ...t, status: nextStatus } : t)));
    setStats((prev) => ({
      ...prev,
      openTickets: Math.max(0, prev.openTickets + (nextStatus === "open" ? 1 : -1)),
      resolvedTickets: Math.max(0, prev.resolvedTickets + (nextStatus === "resolved" ? 1 : -1)),
    }));
    try {
      await fetch(`/api/admin/tickets/${ticket.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ status: nextStatus }),
      });
    } catch {}
    showToast(`Ticket ${ticket.id} marked as ${nextStatus}.`);
  };

  const handleDeleteTicket = async (ticketId) => {
    setTickets((prev) => prev.filter((t) => t.id !== ticketId));
    try {
      await fetch(`/api/admin/tickets/${ticketId}`, { method: "DELETE", credentials: "include" });
    } catch {}
    showToast(`Ticket ${ticketId} deleted.`);
  };

  const handleSendTicketReply = async (ticket) => {
    if (!replyMessage.trim()) return;
    setSendingReply(true);
    let sent = false;
    try {
      const res = await fetch(`/api/admin/tickets/${ticket.id}/reply`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          toEmail: ticket.email,
          driverName: ticket.name,
          subject: ticket.subject,
          replyMessage: replyMessage.trim(),
        }),
      });
      const data = await res.json().catch(() => null);
      if (res.ok && data?.ok) {
        sent = Boolean(data.sent);
      }
    } catch {}
    setTickets((prev) => prev.map((t) => (t.id === ticket.id ? { ...t, status: "resolved" } : t)));
    setSendingReply(false);
    setReplyTicketId(null);
    setReplyMessage("");
    showToast(sent ? `Reply emailed to ${ticket.email} & ticket resolved!` : `Ticket ${ticket.id} marked resolved.`);
  };

  const handleUseMyCoords = () => {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      (p) => {
        setStLat(p.coords.latitude.toFixed(6));
        setStLon(p.coords.longitude.toFixed(6));
      },
      () => {}
    );
  };

  const handleCreateStation = async (e) => {
    e.preventDefault();
    if (!stName.trim() || !stAddr.trim()) return;
    setSavingStation(true);
    const body = {
      name: stName.trim(),
      brand: stBrand,
      addr: stAddr.trim(),
      hours: stHours.trim() || "24/7",
      lat: Number(stLat) || 14.5842,
      lon: Number(stLon) || 121.1763,
      unleadedPrice: stUnleaded ? Number(stUnleaded) : null,
      dieselPrice: stDiesel ? Number(stDiesel) : null,
    };
    let created = null;
    try {
      const res = await fetch("/api/admin/stations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(body),
      });
      const data = await res.json().catch(() => null);
      if (res.ok && data?.ok && data.station) {
        created = data.station;
      }
    } catch {}

    if (!created) {
      created = {
        id: Date.now(),
        ...body,
        unleaded_price: body.unleadedPrice,
        diesel_price: body.dieselPrice,
        created_at: new Date().toISOString(),
      };
    }
    const nextList = [created, ...customStations];
    setCustomStations(nextList);
    try {
      localStorage.setItem("gf_custom_stations", JSON.stringify(nextList));
    } catch {}
    setStName("");
    setStAddr("");
    setStUnleaded("");
    setStDiesel("");
    setSavingStation(false);
    showToast(`Added verified station: ${created.name}`);
  };

  const handleDeleteStation = async (stationId) => {
    const nextList = customStations.filter((s) => s.id !== stationId);
    setCustomStations(nextList);
    try {
      localStorage.setItem("gf_custom_stations", JSON.stringify(nextList));
      await fetch(`/api/admin/stations/${stationId}`, { method: "DELETE", credentials: "include" });
    } catch {}
    showToast(`Removed verified station #${stationId}.`);
  };

  const handleToggleUserRole = async (targetUser) => {
    const nextRole = targetUser.role === "admin" ? "user" : "admin";
    setUsers((prev) => prev.map((u) => (u.id === targetUser.id ? { ...u, role: nextRole } : u)));
    try {
      await fetch(`/api/admin/users/${targetUser.id}/role`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ role: nextRole }),
      });
    } catch {}
    showToast(`${targetUser.name} is now ${nextRole.toUpperCase()}.`);
  };

  const handleForceLogoutUser = async (targetUser) => {
    try {
      await fetch(`/api/admin/users/${targetUser.id}/logout`, {
        method: "POST",
        credentials: "include",
      });
    } catch {}
    setUsers((prev) => prev.map((u) => (u.id === targetUser.id ? { ...u, active_sessions: 0 } : u)));
    showToast(`Revoked all active sessions for ${targetUser.name}.`);
  };

  const handleDeleteUser = async (targetUser) => {
    if (targetUser.id === user.id) return;
    setUsers((prev) => prev.filter((u) => u.id !== targetUser.id));
    setStats((prev) => ({ ...prev, totalUsers: Math.max(0, prev.totalUsers - 1) }));
    try {
      await fetch(`/api/admin/users/${targetUser.id}`, { method: "DELETE", credentials: "include" });
    } catch {}
    showToast(`Removed user ${targetUser.name}.`);
  };

  const handlePublishAdvisory = async (e) => {
    e.preventDefault();
    setSavingAdvisory(true);
    const payload = {
      gasolineDelta: gasDelta.trim() || "+₱0.00/L",
      dieselDelta: dieselDelta.trim() || "+₱0.00/L",
      keroseneDelta: keroseneDelta.trim() || "+₱0.00/L",
      note: advisoryNote.trim(),
    };
    try {
      await fetch("/api/admin/advisory", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(payload),
      });
    } catch {}
    try {
      localStorage.setItem("gf_fuel_advisory", JSON.stringify(payload));
    } catch {}
    onAdvisoryUpdated?.(payload);
    setSavingAdvisory(false);
    showToast("Live PH Fuel Advisory published to homepage!");
  };

  const handlePublishAnnouncement = async (e) => {
    e.preventDefault();
    setSavingAnnouncement(true);
    const payload = {
      enabled: annEnabled,
      level: annLevel,
      title: annTitle.trim(),
      message: annMessage.trim(),
    };
    try {
      await fetch("/api/admin/announcement", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(payload),
      });
    } catch {}
    try {
      localStorage.setItem("gf_site_announcement", JSON.stringify(payload));
    } catch {}
    onAnnouncementUpdated?.(payload);
    setSavingAnnouncement(false);
    showToast(annEnabled ? "Broadcast announcement published!" : "Broadcast announcement turned off.");
  };

  const handleDeletePriceReport = (stationId) => {
    const next = { ...communityPrices };
    delete next[stationId];
    setCommunityPrices(next);
    try {
      localStorage.setItem("gf_station_prices", JSON.stringify(next));
    } catch {}
    showToast(`Removed fuel price report for station #${stationId}.`);
  };

  const handleClearStationCommunity = (stationId) => {
    const nextR = { ...communityRatings };
    const nextA = { ...communityAmenities };
    delete nextR[stationId];
    delete nextA[stationId];
    setCommunityRatings(nextR);
    setCommunityAmenities(nextA);
    try {
      localStorage.setItem("gf_station_ratings", JSON.stringify(nextR));
      localStorage.setItem("gf_station_amenities", JSON.stringify(nextA));
    } catch {}
    showToast(`Cleared rating & amenities for station #${stationId}.`);
  };

  const exportCsv = (type) => {
    const stamp = new Date().toISOString().slice(0, 10);
    let csv = "";
    let filename = "";
    if (type === "users") {
      csv =
        "ID,Name,Email,Provider,Role,Favorites,Created At\n" +
        users
          .map((u) =>
            [
              u.id,
              `"${String(u.name || "").replace(/"/g, '""')}"`,
              `"${String(u.email || "").replace(/"/g, '""')}"`,
              u.provider || "local",
              u.role || "user",
              u.favorites_count ?? 0,
              u.created_at || "",
            ].join(",")
          )
          .join("\n");
      filename = `kargaph-drivers-${stamp}.csv`;
    } else {
      csv =
        "Ticket ID,Status,Category,Subject,From,Email,Area,Message,Created At\n" +
        tickets
          .map((t) =>
            [
              t.id,
              t.status || "open",
              `"${String(t.category || "").replace(/"/g, '""')}"`,
              `"${String(t.subject || "").replace(/"/g, '""')}"`,
              `"${String(t.name || "").replace(/"/g, '""')}"`,
              `"${String(t.email || "").replace(/"/g, '""')}"`,
              `"${String(t.area || "").replace(/"/g, '""')}"`,
              `"${String(t.message || "").replace(/"/g, '""')}"`,
              t.created_at || t.createdAt || "",
            ].join(",")
          )
          .join("\n");
      filename = `kargaph-tickets-${stamp}.csv`;
    }
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
    showToast(`Exported ${filename}`);
  };

  const filteredUsers = users.filter((u) => {
    const q = userSearch.toLowerCase();
    return (
      (u.name || "").toLowerCase().includes(q) ||
      (u.email || "").toLowerCase().includes(q) ||
      (u.provider || "").toLowerCase().includes(q)
    );
  });

  const filteredTickets = tickets.filter((t) => {
    if (ticketFilter === "all") return true;
    return (t.status || "open") === ticketFilter;
  });

  const totalTickets = stats.openTickets + stats.resolvedTickets;
  const resolutionRate = totalTickets > 0 ? Math.round((stats.resolvedTickets / totalTickets) * 100) : 100;
  const googlePct = stats.totalUsers > 0 ? Math.round((stats.googleUsers / stats.totalUsers) * 100) : 0;

  const priceEntries = Object.entries(communityPrices);
  const ratedStationIds = Array.from(
    new Set([...Object.keys(communityRatings), ...Object.keys(communityAmenities)])
  );

  return (
    <div className="kp-admin-page">
      {/* Top Bar */}
      <header className="kp-admin-header">
        <div className="kp-admin-brand">
          <IconGas size={26} className="kp-brand-icon" />
          <span className="kp-brand-title">
            Karga<span className="kp-brand-accent">PH</span>
          </span>
          <span className="kp-admin-pill">
            <IconShieldCheck size={13} /> Admin Dashboard
          </span>
        </div>

        <div className="kp-admin-header-actions">
          <button type="button" className="kp-admin-btn-secondary" onClick={loadOverview} disabled={loading}>
            <IconRefresh size={15} className={loading ? "kp-spin" : ""} />
            <span>Refresh</span>
          </button>
          <button type="button" className="kp-admin-btn-primary" onClick={onBackToMap}>
            ← Back to Driver Map
          </button>
          <button type="button" className="kp-logout-btn" onClick={onLogout}>
            <IconLogout size={15} />
            <span>Logout</span>
          </button>
        </div>
      </header>

      <main className="kp-admin-main">
        {notice && (
          <div className="kp-support-success" role="status">
            <IconCheck size={15} /> {notice}
          </div>
        )}

        {/* Stats Grid */}
        <section className="kp-admin-stats-grid">
          <div className="kp-admin-stat-card kp-stat-live-card" onClick={() => setActiveTab("live")} role="button" tabIndex={0}>
            <span className="kp-admin-stat-label kp-live-label">
              <span className="kp-live-dot" /> Online Right Now
            </span>
            <span className="kp-admin-stat-val kp-green-text">{liveAnalytics.onlineNow}</span>
            <span className="kp-admin-stat-sub">
              {liveAnalytics.navigatingNow} navigating · {liveAnalytics.active24hCount} active (24h)
            </span>
          </div>
          <div className="kp-admin-stat-card">
            <span className="kp-admin-stat-label">Registered Drivers</span>
            <span className="kp-admin-stat-val">{stats.totalUsers}</span>
            <span className="kp-admin-stat-sub">+{stats.newUsers7d} in last 7 days</span>
          </div>
          <div className="kp-admin-stat-card">
            <span className="kp-admin-stat-label">Today&apos;s Activity</span>
            <span className="kp-admin-stat-val kp-amber-text">{liveAnalytics.todayRoutes}</span>
            <span className="kp-admin-stat-sub">
              routes · {liveAnalytics.todaySearches} searches · {liveAnalytics.todayLogins} logins
            </span>
          </div>
          <div className="kp-admin-stat-card">
            <span className="kp-admin-stat-label">Support Tickets</span>
            <span className="kp-admin-stat-val">{stats.openTickets}</span>
            <span className="kp-admin-stat-sub">open · {stats.resolvedTickets} resolved ({resolutionRate}%)</span>
          </div>
        </section>

        {/* Navigation Tabs */}
        <div className="kp-admin-tabs-bar" role="tablist">
          {[
            { id: "live", label: `🟢 Live Traffic (${liveAnalytics.onlineNow})` },
            { id: "overview", label: "Overview & Health" },
            { id: "tickets", label: `Support Tickets (${tickets.length})` },
            { id: "users", label: `Drivers (${users.length})` },
            { id: "stations", label: `Verified Stations (${customStations.length})` },
            { id: "advisory", label: "Advisory & Broadcasts" },
            { id: "community", label: `Community Data (${priceEntries.length + ratedStationIds.length})` },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={activeTab === t.id}
              className={`kp-hub-tab ${activeTab === t.id ? "active" : ""}`}
              onClick={() => setActiveTab(t.id)}
            >
              <span>{t.label}</span>
            </button>
          ))}
        </div>

        {/* TAB: LIVE TRAFFIC & USAGE ANALYTICS */}
        {activeTab === "live" && (
          <div className="kp-admin-overview-grid">
            {/* Live Active Users Right Now */}
            <section className="kp-admin-panel kp-admin-span-2">
              <div className="kp-admin-panel-head">
                <div>
                  <h2 className="kp-admin-panel-title kp-live-label">
                    <span className="kp-live-dot" /> Live Drivers Online Now ({liveAnalytics.onlineNow})
                  </h2>
                  <p className="kp-profile-subtitle">
                    Drivers active in the last 3 minutes · {liveAnalytics.active24hCount} unique active in last 24 hours
                  </p>
                </div>
                <label className="kp-roundtrip-toggle">
                  <input
                    type="checkbox"
                    checked={autoRefreshLive}
                    onChange={(e) => setAutoRefreshLive(e.target.checked)}
                  />
                  <span>Auto-refresh (15s)</span>
                </label>
              </div>

              {liveAnalytics.onlineUsers.length === 0 ? (
                <div className="kp-fuel-log-empty">No other drivers online in the last 3 minutes.</div>
              ) : (
                <div className="kp-admin-list">
                  {liveAnalytics.onlineUsers.map((ou) => {
                    const secAgo = Math.max(1, Math.round((Date.now() - new Date(ou.last_seen_at).getTime()) / 1000));
                    const seenLabel = secAgo < 60 ? `${secAgo}s ago` : `${Math.floor(secAgo / 60)}m ago`;
                    return (
                      <div key={ou.client_id} className="kp-admin-user-row">
                        <div className="kp-admin-user-info">
                          <div className="kp-admin-user-name-row">
                            <span className={`kp-security-badge ${ou.is_navigating ? "warn" : "ok"}`}>
                              {ou.is_navigating ? "Navigating" : "Online"}
                            </span>
                            <strong>{ou.name || "Driver"}</strong>
                            <span className="kp-amenity-badge">{ou.device} · {ou.browser}</span>
                            <span className="kp-amenity-badge">{(ou.vehicle || "car").toUpperCase()}</span>
                          </div>
                          <div className="kp-admin-meta">
                            {ou.email || "Guest"} · Area: <strong>{ou.area || "Philippines"}</strong>
                          </div>
                        </div>
                        <span className="kp-admin-meta">Active {seenLabel}</span>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* 7-Day Usage Chart */}
            <section className="kp-admin-panel kp-admin-span-2">
              <h2 className="kp-admin-panel-title" style={{ marginBottom: 4 }}>7-Day Usage & Traffic Trend (PHT)</h2>
              <p className="kp-profile-subtitle" style={{ marginBottom: 14 }}>
                Daily activity pings, routes planned, city searches, and logins
              </p>
              <div className="kp-usage-chart">
                {(() => {
                  const maxVal = Math.max(
                    1,
                    ...liveAnalytics.last7Days.map((d) => d.visits + d.routes + d.searches + d.logins)
                  );
                  return liveAnalytics.last7Days.map((d) => {
                    const total = d.visits + d.routes + d.searches + d.logins;
                    const pct = Math.max(6, Math.round((total / maxVal) * 100));
                    return (
                      <div key={d.day} className="kp-chart-col" title={`${d.label}: ${total} events (${d.logins} logins, ${d.routes} routes, ${d.searches} searches)`}>
                        <span className="kp-chart-val">{total}</span>
                        <div className="kp-chart-bar-wrap">
                          <div className="kp-chart-bar" style={{ height: `${pct}%` }} />
                        </div>
                        <span className="kp-chart-label">{d.label}</span>
                      </div>
                    );
                  });
                })()}
              </div>
            </section>

            {/* Device & Vehicle Breakdown */}
            <section className="kp-admin-panel">
              <h2 className="kp-admin-panel-title" style={{ marginBottom: 12 }}>Devices & Vehicles (24h)</h2>
              <div className="kp-analytics-bars">
                {liveAnalytics.deviceBreakdown.length === 0 ? (
                  <div className="kp-admin-meta">No device data yet.</div>
                ) : (
                  liveAnalytics.deviceBreakdown.map((dev) => {
                    const total = Math.max(1, liveAnalytics.active24hCount);
                    const pct = Math.round((dev.c / total) * 100);
                    return (
                      <div key={dev.device} className="kp-bar-block">
                        <div className="kp-bar-header">
                          <span>{dev.device}</span>
                          <strong>{dev.c} ({pct}%)</strong>
                        </div>
                        <div className="kp-bar-track">
                          <div className={`kp-bar-fill ${dev.device === "Mobile" ? "green" : "blue"}`} style={{ width: `${pct}%` }} />
                        </div>
                      </div>
                    );
                  })
                )}
                {liveAnalytics.vehicleBreakdown.map((v) => {
                  const total = Math.max(1, liveAnalytics.active24hCount);
                  const pct = Math.round((v.c / total) * 100);
                  return (
                    <div key={v.vehicle} className="kp-bar-block">
                      <div className="kp-bar-header">
                        <span>Vehicle: {v.vehicle}</span>
                        <strong>{v.c} ({pct}%)</strong>
                      </div>
                      <div className="kp-bar-track">
                        <div className="kp-bar-fill amber" style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Top Active Areas */}
            <section className="kp-admin-panel">
              <h2 className="kp-admin-panel-title" style={{ marginBottom: 12 }}>Top Active Areas / Cities (24h)</h2>
              {liveAnalytics.topAreas.length === 0 ? (
                <div className="kp-admin-meta">No location activity recorded yet.</div>
              ) : (
                <div className="kp-admin-list">
                  {liveAnalytics.topAreas.map((a) => (
                    <div key={a.area} className="kp-activity-item">
                      <strong className="kp-activity-title">{a.area}</strong>
                      <span className="kp-security-badge ok">{a.c} driver{a.c === 1 ? "" : "s"}</span>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        )}

        {/* TAB 0: OVERVIEW & SYSTEM HEALTH */}
        {activeTab === "overview" && (
          <div className="kp-admin-overview-grid">
            {/* Analytics Breakdown */}
            <section className="kp-admin-panel">
              <div className="kp-admin-panel-head">
                <h2 className="kp-admin-panel-title">Driver & Support Analytics</h2>
                <div className="kp-admin-filter-group">
                  <button type="button" className="kp-admin-btn-secondary" onClick={() => exportCsv("users")}>
                    Export Drivers CSV
                  </button>
                  <button type="button" className="kp-admin-btn-secondary" onClick={() => exportCsv("tickets")}>
                    Export Tickets CSV
                  </button>
                </div>
              </div>

              <div className="kp-analytics-bars">
                <div className="kp-bar-block">
                  <div className="kp-bar-header">
                    <span>Google Sign-In Drivers</span>
                    <strong>{stats.googleUsers} ({googlePct}%)</strong>
                  </div>
                  <div className="kp-bar-track">
                    <div className="kp-bar-fill amber" style={{ width: `${googlePct}%` }} />
                  </div>
                </div>

                <div className="kp-bar-block">
                  <div className="kp-bar-header">
                    <span>Password Accounts</span>
                    <strong>{stats.localUsers} ({stats.totalUsers > 0 ? 100 - googlePct : 0}%)</strong>
                  </div>
                  <div className="kp-bar-track">
                    <div className="kp-bar-fill blue" style={{ width: `${stats.totalUsers > 0 ? 100 - googlePct : 0}%` }} />
                  </div>
                </div>

                <div className="kp-bar-block">
                  <div className="kp-bar-header">
                    <span>Support Ticket Resolution Rate</span>
                    <strong>{resolutionRate}% ({stats.resolvedTickets}/{totalTickets})</strong>
                  </div>
                  <div className="kp-bar-track">
                    <div className="kp-bar-fill green" style={{ width: `${resolutionRate}%` }} />
                  </div>
                </div>
              </div>
            </section>

            {/* System Health */}
            <section className="kp-admin-panel">
              <h2 className="kp-admin-panel-title" style={{ marginBottom: 14 }}>System Health & Status</h2>
              <div className="kp-health-grid">
                <div className="kp-health-item">
                  <span className="kp-admin-meta">Database</span>
                  <span className="kp-security-badge ok">{systemHealth.database}</span>
                </div>
                <div className="kp-health-item">
                  <span className="kp-admin-meta">Email Notifications</span>
                  <span className={`kp-security-badge ${systemHealth.emailAlerts.includes("Not") ? "warn" : "ok"}`}>
                    {systemHealth.emailAlerts}
                  </span>
                </div>
                <div className="kp-health-item">
                  <span className="kp-admin-meta">Google OAuth 2.0</span>
                  <span className="kp-security-badge ok">{systemHealth.googleOAuth}</span>
                </div>
                <div className="kp-health-item">
                  <span className="kp-admin-meta">Server Uptime</span>
                  <strong>{formatUptime(systemHealth.uptimeSeconds)} {systemHealth.nodeVersion ? `(${systemHealth.nodeVersion})` : ""}</strong>
                </div>
              </div>
            </section>

            {/* Admin Audit Log */}
            <section className="kp-admin-panel kp-admin-span-2">
              <h2 className="kp-admin-panel-title" style={{ marginBottom: 12 }}>Admin Audit & Activity Log</h2>
              {auditLogs.length === 0 ? (
                <div className="kp-fuel-log-empty">No admin actions recorded yet. Actions you take will appear here.</div>
              ) : (
                <div className="kp-admin-list">
                  {auditLogs.slice(0, 10).map((log) => (
                    <div key={log.id} className="kp-activity-item">
                      <div>
                        <div className="kp-activity-title">
                          <strong>{log.action}</strong> — {log.details}
                        </div>
                        <div className="kp-activity-meta">
                          By {log.admin_name} ·{" "}
                          {new Date(log.created_at).toLocaleString("en-PH", {
                            dateStyle: "medium",
                            timeStyle: "short",
                          })}
                        </div>
                      </div>
                      <span className="kp-amenity-badge">AUDIT</span>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        )}

        {/* TAB 1: SUPPORT TICKETS */}
        {activeTab === "tickets" && (
          <section className="kp-admin-panel">
            <div className="kp-admin-panel-head">
              <h2 className="kp-admin-panel-title">Driver Problem Reports</h2>
              <div className="kp-admin-filter-group">
                {["all", "open", "resolved"].map((f) => (
                  <button
                    key={f}
                    type="button"
                    className={`kp-filter-chip ${ticketFilter === f ? "active" : ""}`}
                    onClick={() => setTicketFilter(f)}
                  >
                    {f.charAt(0).toUpperCase() + f.slice(1)}
                  </button>
                ))}
                <button type="button" className="kp-admin-btn-secondary" onClick={() => exportCsv("tickets")}>
                  Export CSV
                </button>
              </div>
            </div>

            {filteredTickets.length === 0 ? (
              <div className="kp-fuel-log-empty">No support tickets in this view.</div>
            ) : (
              <div className="kp-admin-list">
                {filteredTickets.map((t) => {
                  const isResolved = t.status === "resolved";
                  return (
                    <article key={t.id} className="kp-admin-ticket-card">
                      <div className="kp-admin-ticket-top">
                        <div className="kp-admin-ticket-title-row">
                          <span className={`kp-security-badge ${isResolved ? "ok" : "warn"}`}>
                            {isResolved ? "Resolved" : "Open"}
                          </span>
                          <strong>{t.id}</strong>
                          <span>·</span>
                          <span className="kp-admin-ticket-subject">{t.subject}</span>
                        </div>
                        <span className="kp-admin-meta">
                          {new Date(t.created_at || t.createdAt).toLocaleString("en-PH", {
                            dateStyle: "medium",
                            timeStyle: "short",
                          })}
                        </span>
                      </div>

                      <div className="kp-admin-meta">
                        Category: <strong>{t.category}</strong> · From: <strong>{t.name || "Driver"}</strong>
                        {t.email ? ` (${t.email})` : ""} {t.area ? `· Area: ${t.area}` : ""}
                      </div>

                      <p className="kp-admin-ticket-msg">{t.message}</p>

                      <div className="kp-admin-ticket-actions">
                        <button
                          type="button"
                          className="kp-admin-btn-secondary"
                          onClick={() => handleToggleTicketStatus(t)}
                        >
                          <IconCheck size={14} />
                          <span>{isResolved ? "Reopen" : "Mark Resolved"}</span>
                        </button>
                        {t.email && (
                          <button
                            type="button"
                            className="kp-admin-btn-secondary"
                            onClick={() => {
                              setReplyTicketId(replyTicketId === t.id ? null : t.id);
                              setReplyMessage("");
                            }}
                          >
                            {replyTicketId === t.id ? "Close Reply" : "Send Email Reply"}
                          </button>
                        )}
                        <button
                          type="button"
                          className="kp-fuel-log-del"
                          onClick={() => handleDeleteTicket(t.id)}
                          title="Delete ticket"
                        >
                          <IconTrash size={15} />
                        </button>
                      </div>

                      {replyTicketId === t.id && (
                        <div className="kp-admin-reply-box">
                          <textarea
                            className="kp-profile-textarea"
                            rows={2}
                            placeholder={`Write a direct email reply to ${t.email}...`}
                            value={replyMessage}
                            onChange={(e) => setReplyMessage(e.target.value)}
                          />
                          <div className="kp-admin-reply-actions">
                            <button
                              type="button"
                              className="kp-profile-btn-save"
                              disabled={sendingReply || !replyMessage.trim()}
                              onClick={() => handleSendTicketReply(t)}
                            >
                              {sendingReply ? "Sending..." : "Send Reply & Resolve"}
                            </button>
                          </div>
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* TAB 2: REGISTERED DRIVERS */}
        {activeTab === "users" && (
          <section className="kp-admin-panel">
            <div className="kp-admin-panel-head">
              <h2 className="kp-admin-panel-title">Registered Accounts</h2>
              <div className="kp-admin-filter-group">
                <div className="kp-input-field kp-admin-search">
                  <IconSearch size={15} className="kp-field-icon" />
                  <input
                    type="text"
                    placeholder="Search driver name or email..."
                    value={userSearch}
                    onChange={(e) => setUserSearch(e.target.value)}
                  />
                </div>
                <button type="button" className="kp-admin-btn-secondary" onClick={() => exportCsv("users")}>
                  Export CSV
                </button>
              </div>
            </div>

            {filteredUsers.length === 0 ? (
              <div className="kp-fuel-log-empty">No matching accounts found.</div>
            ) : (
              <div className="kp-admin-list">
                {filteredUsers.map((u) => {
                  const isSelf = u.id === user.id;
                  return (
                    <div key={u.id} className="kp-admin-user-row">
                      <div className="kp-admin-user-info">
                        <div className="kp-admin-user-name-row">
                          <strong>{u.name}</strong>
                          <span className={`kp-security-badge ${u.role === "admin" ? "warn" : "ok"}`}>
                            {(u.role || "user").toUpperCase()}
                          </span>
                          <span className="kp-amenity-badge">{(u.provider || "local").toUpperCase()}</span>
                        </div>
                        <div className="kp-admin-meta">
                          {u.email || "No email"}
                          {typeof u.active_sessions === "number" ? ` · ${u.active_sessions} active session(s)` : ""}
                          {typeof u.favorites_count === "number" ? ` · ${u.favorites_count} saved station(s)` : ""}
                          {u.created_at ? ` · Joined ${new Date(u.created_at).toLocaleDateString("en-PH")}` : ""}
                        </div>
                      </div>
                      <div className="kp-admin-user-actions">
                        {!isSelf && (
                          <>
                            <button
                              type="button"
                              className="kp-admin-btn-secondary"
                              onClick={() => handleToggleUserRole(u)}
                            >
                              {u.role === "admin" ? "Set User" : "Make Admin"}
                            </button>
                            <button
                              type="button"
                              className="kp-admin-btn-secondary"
                              onClick={() => handleForceLogoutUser(u)}
                              title="Revoke all active login sessions for this user"
                            >
                              Force Logout
                            </button>
                            <button
                              type="button"
                              className="kp-fuel-log-del"
                              onClick={() => handleDeleteUser(u)}
                              title={`Delete ${u.name}`}
                            >
                              <IconTrash size={15} />
                            </button>
                          </>
                        )}
                        {isSelf && <span className="kp-admin-meta">Current Admin</span>}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* TAB: VERIFIED GAS STATIONS MANAGER */}
        {activeTab === "stations" && (
          <div className="kp-admin-list" style={{ gap: 18 }}>
            <section className="kp-admin-panel">
              <div className="kp-admin-panel-head">
                <div>
                  <h2 className="kp-admin-panel-title">Add Verified Gas Station</h2>
                  <p className="kp-profile-subtitle">
                    Admin-verified stations appear live on the driver map with a Verified badge and official prices.
                  </p>
                </div>
                <button type="button" className="kp-admin-btn-secondary" onClick={handleUseMyCoords}>
                  Use My Current GPS
                </button>
              </div>

              <form className="kp-profile-form" onSubmit={handleCreateStation}>
                <div className="kp-profile-fields-grid">
                  <div className="kp-profile-field">
                    <label htmlFor="st-name" className="kp-profile-label">Station Name</label>
                    <input
                      id="st-name"
                      type="text"
                      className="kp-profile-input"
                      placeholder="e.g. Petron Sumulong Highway"
                      value={stName}
                      onChange={(e) => setStName(e.target.value)}
                      required
                    />
                  </div>
                  <div className="kp-profile-field">
                    <label htmlFor="st-brand" className="kp-profile-label">Brand</label>
                    <select id="st-brand" className="kp-profile-input" value={stBrand} onChange={(e) => setStBrand(e.target.value)}>
                      {["Petron", "Shell", "Caltex", "Cleanfuel", "Phoenix", "Seaoil", "Unioil", "Total", "ACMobility EV", "Shell Recharge EV", "SM EV Charging", "Other"].map((b) => (
                        <option key={b} value={b}>{b}</option>
                      ))}
                    </select>
                  </div>
                  <div className="kp-profile-field">
                    <label htmlFor="st-addr" className="kp-profile-label">Address / Highway</label>
                    <input
                      id="st-addr"
                      type="text"
                      className="kp-profile-input"
                      placeholder="e.g. Sumulong Hwy, Antipolo, Rizal"
                      value={stAddr}
                      onChange={(e) => setStAddr(e.target.value)}
                      required
                    />
                  </div>
                  <div className="kp-profile-field">
                    <label htmlFor="st-hours" className="kp-profile-label">Operating Hours</label>
                    <input
                      id="st-hours"
                      type="text"
                      className="kp-profile-input"
                      placeholder="24/7"
                      value={stHours}
                      onChange={(e) => setStHours(e.target.value)}
                    />
                  </div>
                </div>

                <div className="kp-profile-fields-grid">
                  <div className="kp-profile-field">
                    <label htmlFor="st-lat" className="kp-profile-label">Latitude</label>
                    <input id="st-lat" type="number" step="0.000001" className="kp-profile-input" value={stLat} onChange={(e) => setStLat(e.target.value)} required />
                  </div>
                  <div className="kp-profile-field">
                    <label htmlFor="st-lon" className="kp-profile-label">Longitude</label>
                    <input id="st-lon" type="number" step="0.000001" className="kp-profile-input" value={stLon} onChange={(e) => setStLon(e.target.value)} required />
                  </div>
                  <div className="kp-profile-field">
                    <label htmlFor="st-unleaded" className="kp-profile-label">Official Unleaded 91 (₱/L)</label>
                    <input id="st-unleaded" type="number" step="0.05" className="kp-profile-input" placeholder="Optional, e.g. 58.90" value={stUnleaded} onChange={(e) => setStUnleaded(e.target.value)} />
                  </div>
                  <div className="kp-profile-field">
                    <label htmlFor="st-diesel" className="kp-profile-label">Official Diesel (₱/L)</label>
                    <input id="st-diesel" type="number" step="0.05" className="kp-profile-input" placeholder="Optional, e.g. 55.20" value={stDiesel} onChange={(e) => setStDiesel(e.target.value)} />
                  </div>
                </div>

                <div className="kp-profile-actions">
                  <span className="kp-profile-hint">Immediately synced to all drivers on the map.</span>
                  <button type="submit" className="kp-profile-btn-save" disabled={savingStation}>
                    {savingStation ? "Adding..." : "+ Add Verified Station"}
                  </button>
                </div>
              </form>
            </section>

            <section className="kp-admin-panel">
              <h2 className="kp-admin-panel-title" style={{ marginBottom: 12 }}>
                Published Verified Stations ({customStations.length})
              </h2>
              {customStations.length === 0 ? (
                <div className="kp-fuel-log-empty">No custom verified stations added yet.</div>
              ) : (
                <div className="kp-admin-list">
                  {customStations.map((st) => (
                    <div key={st.id} className="kp-admin-user-row">
                      <div className="kp-admin-user-info">
                        <div className="kp-admin-user-name-row">
                          <strong>{st.name}</strong>
                          <span className="kp-verified-badge">✓ Verified</span>
                          <span className="kp-amenity-badge">{st.brand}</span>
                          {st.unleaded_price && <span className="kp-price-tag">91: ₱{Number(st.unleaded_price).toFixed(2)}</span>}
                          {st.diesel_price && <span className="kp-price-tag">Diesel: ₱{Number(st.diesel_price).toFixed(2)}</span>}
                        </div>
                        <div className="kp-admin-meta">
                          {st.addr} · {st.hours} · ({Number(st.lat).toFixed(4)}, {Number(st.lon).toFixed(4)})
                        </div>
                      </div>
                      <button
                        type="button"
                        className="kp-fuel-log-del"
                        onClick={() => handleDeleteStation(st.id)}
                        title={`Delete ${st.name}`}
                      >
                        <IconTrash size={15} />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        )}

        {/* TAB 3: FUEL ADVISORY & SITE-WIDE BROADCAST */}
        {activeTab === "advisory" && (
          <div className="kp-admin-list" style={{ gap: 18 }}>
            <section className="kp-admin-panel">
              <h2 className="kp-admin-panel-title">Live PH Tuesday Fuel Advisory</h2>
              <p className="kp-profile-subtitle" style={{ marginBottom: 14 }}>
                Updates the weekly price hike / rollback banner shown to all drivers on the homepage.
              </p>

              <div className="kp-fuel-advisory-bar" style={{ marginBottom: 16 }}>
                <div className="kp-advisory-content">
                  <span className="kp-advisory-badge">PH Tuesday Fuel Advisory</span>
                  <span className={`kp-advisory-pill ${gasDelta.startsWith("-") ? "down" : "up"}`}>
                    Gasoline {gasDelta}
                  </span>
                  <span className={`kp-advisory-pill ${dieselDelta.startsWith("-") ? "down" : "up"}`}>
                    Diesel {dieselDelta}
                  </span>
                  <span className={`kp-advisory-pill ${keroseneDelta.startsWith("-") ? "down" : "up"}`}>
                    Kerosene {keroseneDelta}
                  </span>
                  <span className="kp-advisory-note">{advisoryNote}</span>
                </div>
              </div>

              <form className="kp-profile-form" onSubmit={handlePublishAdvisory}>
                <div className="kp-tool-price-grid">
                  <div className="kp-profile-field">
                    <label htmlFor="adv-gas" className="kp-profile-label">Gasoline Adjustment</label>
                    <input id="adv-gas" type="text" className="kp-profile-input" value={gasDelta} onChange={(e) => setGasDelta(e.target.value)} />
                  </div>
                  <div className="kp-profile-field">
                    <label htmlFor="adv-diesel" className="kp-profile-label">Diesel Adjustment</label>
                    <input id="adv-diesel" type="text" className="kp-profile-input" value={dieselDelta} onChange={(e) => setDieselDelta(e.target.value)} />
                  </div>
                  <div className="kp-profile-field">
                    <label htmlFor="adv-kero" className="kp-profile-label">Kerosene Adjustment</label>
                    <input id="adv-kero" type="text" className="kp-profile-input" value={keroseneDelta} onChange={(e) => setKeroseneDelta(e.target.value)} />
                  </div>
                </div>
                <div className="kp-profile-field">
                  <label htmlFor="adv-note" className="kp-profile-label">Driver Advisory Tip</label>
                  <input id="adv-note" type="text" className="kp-profile-input" value={advisoryNote} onChange={(e) => setAdvisoryNote(e.target.value)} />
                </div>
                <div className="kp-profile-actions">
                  <span className="kp-profile-hint">Changes take effect immediately on the driver homepage.</span>
                  <button type="submit" className="kp-profile-btn-save" disabled={savingAdvisory}>
                    {savingAdvisory ? "Publishing..." : "Publish Fuel Advisory"}
                  </button>
                </div>
              </form>
            </section>

            {/* Site-Wide Broadcast Announcement */}
            <section className="kp-admin-panel">
              <h2 className="kp-admin-panel-title">Site-Wide Broadcast Announcement</h2>
              <p className="kp-profile-subtitle" style={{ marginBottom: 14 }}>
                Display an important notice (e.g., road advisory, maintenance alert, or app update) to all drivers.
              </p>

              <form className="kp-profile-form" onSubmit={handlePublishAnnouncement}>
                <label className="kp-toggle-row">
                  <div>
                    <div className="kp-toggle-title">Enable Homepage Broadcast Banner</div>
                    <div className="kp-toggle-desc">When active, all drivers will see this announcement at the top of KargaPH.</div>
                  </div>
                  <input type="checkbox" checked={annEnabled} onChange={(e) => setAnnEnabled(e.target.checked)} />
                </label>

                <div className="kp-profile-fields-grid">
                  <div className="kp-profile-field">
                    <label htmlFor="ann-title" className="kp-profile-label">Announcement Title</label>
                    <input
                      id="ann-title"
                      type="text"
                      className="kp-profile-input"
                      placeholder="e.g. NLEX Road Advisory"
                      value={annTitle}
                      onChange={(e) => setAnnTitle(e.target.value)}
                      maxLength={80}
                    />
                  </div>
                  <div className="kp-profile-field">
                    <label htmlFor="ann-level" className="kp-profile-label">Banner Style</label>
                    <select id="ann-level" className="kp-profile-input" value={annLevel} onChange={(e) => setAnnLevel(e.target.value)}>
                      <option value="info">Info (Amber)</option>
                      <option value="warning">Warning / Alert (Red)</option>
                      <option value="success">Good News / Update (Green)</option>
                    </select>
                  </div>
                </div>

                <div className="kp-profile-field">
                  <label htmlFor="ann-msg" className="kp-profile-label">Message</label>
                  <input
                    id="ann-msg"
                    type="text"
                    className="kp-profile-input"
                    placeholder="Write the message drivers should see..."
                    value={annMessage}
                    onChange={(e) => setAnnMessage(e.target.value)}
                    maxLength={300}
                  />
                </div>

                <div className="kp-profile-actions">
                  <span className="kp-profile-hint">Saved to SQLite and broadcast live to all users.</span>
                  <button type="submit" className="kp-profile-btn-save" disabled={savingAnnouncement}>
                    {savingAnnouncement ? "Saving..." : "Save Broadcast"}
                  </button>
                </div>
              </form>
            </section>
          </div>
        )}

        {/* TAB 4: COMMUNITY DATA MODERATION */}
        {activeTab === "community" && (
          <div className="kp-admin-list" style={{ gap: 18 }}>
            <section className="kp-admin-panel">
              <h2 className="kp-admin-panel-title" style={{ marginBottom: 12 }}>
                <IconTag size={16} /> Community Fuel Price Reports ({priceEntries.length})
              </h2>
              {priceEntries.length === 0 ? (
                <div className="kp-fuel-log-empty">No driver fuel price reports submitted yet.</div>
              ) : (
                <div className="kp-admin-list">
                  {priceEntries.map(([stationId, rep]) => (
                    <div key={stationId} className="kp-admin-user-row">
                      <div className="kp-admin-user-info">
                        <div className="kp-admin-user-name-row">
                          <strong>Station #{stationId}</strong>
                          {rep.unleaded && <span className="kp-price-tag">91: ₱{rep.unleaded.toFixed(2)}</span>}
                          {rep.premium && <span className="kp-price-tag">95: ₱{rep.premium.toFixed(2)}</span>}
                          {rep.diesel && <span className="kp-price-tag">Diesel: ₱{rep.diesel.toFixed(2)}</span>}
                        </div>
                        <div className="kp-admin-meta">
                          Reported by {rep.updatedBy || "Driver"} ·{" "}
                          {rep.updatedAt ? new Date(rep.updatedAt).toLocaleString("en-PH") : ""}
                        </div>
                      </div>
                      <button
                        type="button"
                        className="kp-fuel-log-del"
                        onClick={() => handleDeletePriceReport(stationId)}
                        title="Remove price report"
                      >
                        <IconTrash size={15} />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="kp-admin-panel">
              <h2 className="kp-admin-panel-title" style={{ marginBottom: 12 }}>
                <IconStar size={16} filled /> Station Ratings & Amenity Tags ({ratedStationIds.length})
              </h2>
              {ratedStationIds.length === 0 ? (
                <div className="kp-fuel-log-empty">No station ratings or amenities tagged yet.</div>
              ) : (
                <div className="kp-admin-list">
                  {ratedStationIds.map((stationId) => {
                    const rating = communityRatings[stationId];
                    const ams = communityAmenities[stationId] || [];
                    return (
                      <div key={stationId} className="kp-admin-user-row">
                        <div className="kp-admin-user-info">
                          <div className="kp-admin-user-name-row">
                            <strong>Station #{stationId}</strong>
                            {rating && <span className="kp-card-rating-pill">★ {rating.avg.toFixed(1)} ({rating.count})</span>}
                          </div>
                          <div className="kp-card-amenities-row">
                            {ams.map((aid) => {
                              const meta = STATION_AMENITIES.find((a) => a.id === aid);
                              return meta ? <span key={aid} className="kp-amenity-badge">{meta.short}</span> : null;
                            })}
                          </div>
                        </div>
                        <button
                          type="button"
                          className="kp-fuel-log-del"
                          onClick={() => handleClearStationCommunity(stationId)}
                          title="Clear station tags and rating"
                        >
                          <IconTrash size={15} />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </div>
        )}
      </main>
    </div>
  );
}
