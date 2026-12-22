import { useState, useEffect, useCallback, useMemo } from "react";
import { MapContainer, TileLayer, Marker, useMap } from "react-leaflet";
import L from "leaflet";
import {
  IconGas,
  IconUsers,
  IconShieldCheck,
  IconRefresh,
  IconTrash,
  IconCheck,
  IconLogout,
  IconSearch,
  IconTag,
  IconStar,
  IconMapPin,
  IconClock,
  IconUser,
  IconLocate,
} from "./icons.jsx";
import { STATION_AMENITIES } from "./HomepageTools.jsx";

function formatUptime(sec = 0) {
  if (!sec || sec < 60) return `${sec || 0}s`;
  const hrs = Math.floor(sec / 3600);
  const mins = Math.floor((sec % 3600) / 60);
  return hrs > 0 ? `${hrs}h ${mins}m` : `${mins}m`;
}

// Known Philippine city/area coordinates for the live mini-map
const PH_AREA_COORDS = [
  { match: "antipolo", coords: [14.5863, 121.1753], label: "Antipolo" },
  { match: "makati", coords: [14.5547, 121.0244], label: "Makati" },
  { match: "quezon", coords: [14.676, 121.0437], label: "Quezon City" },
  { match: "manila", coords: [14.5995, 120.9842], label: "Manila" },
  { match: "taguig", coords: [14.5176, 121.0509], label: "Taguig" },
  { match: "pasig", coords: [14.5764, 121.0851], label: "Pasig" },
  { match: "cebu", coords: [10.3157, 123.8854], label: "Cebu" },
  { match: "davao", coords: [7.1907, 125.4553], label: "Davao" },
  { match: "tagaytay", coords: [14.1153, 120.9621], label: "Tagaytay" },
  { match: "baguio", coords: [16.4023, 120.596], label: "Baguio" },
  { match: "cavite", coords: [14.4791, 120.897], label: "Cavite" },
  { match: "laguna", coords: [14.2691, 121.4113], label: "Laguna" },
  { match: "bulacan", coords: [14.7942, 120.8799], label: "Bulacan" },
  { match: "rizal", coords: [14.6037, 121.3084], label: "Rizal" },
  { match: "pampanga", coords: [15.0794, 120.62], label: "Pampanga" },
  { match: "iloilo", coords: [10.7202, 122.5621], label: "Iloilo" },
];

function resolveAreaCoords(areaName = "") {
  const lower = String(areaName || "").toLowerCase();
  const hit = PH_AREA_COORDS.find((c) => lower.includes(c.match));
  if (hit) return hit;
  return { coords: [14.5863, 121.1753], label: (areaName || "Antipolo").split(",")[0].trim() || "Philippines" };
}

const adminPinIcon = L.divIcon({
  className: "kp-ad-map-pin-wrap",
  html: `<div class="kp-ad-map-pin"><span class="kp-ad-map-pin-pulse"></span><span class="kp-ad-map-pin-drop"></span><span class="kp-ad-map-pin-dot"></span></div>`,
  iconSize: [34, 42],
  iconAnchor: [17, 36],
});

function MiniMapRecenter({ coords }) {
  const map = useMap();
  useEffect(() => {
    if (coords && coords.length === 2) {
      map.setView(coords, 12, { animate: true });
    }
  }, [coords, map]);
  return null;
}

// Crisp inline icons for sidebar & KPI cards matching the dashboard design
const IconPulse = ({ size = 16 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <polyline points="22 12 18 12 15 21 9 3 6 12 2 12" />
  </svg>
);

const IconTicket = ({ size = 16 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M2 9a3 3 0 0 1 0 6v2a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-2a3 3 0 0 1 0-6V7a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2Z" />
    <path d="M13 5v2M13 17v2M13 11v2" />
  </svg>
);

const IconMegaphone = ({ size = 16 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="m3 11 18-5v12L3 14v-3z" />
    <path d="M11.6 16.8a3 3 0 1 1-5.8-1.6" />
  </svg>
);

const IconDatabase = ({ size = 16 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <ellipse cx="12" cy="5" rx="9" ry="3" />
    <path d="M3 5v14c0 1.66 4.03 3 9 3s9-1.34 9-3V5" />
    <path d="M3 12c0 1.66 4.03 3 9 3s9-1.34 9-3" />
  </svg>
);

const IconMapNav = ({ size = 16 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <polygon points="3 6 9 3 15 6 21 3 21 18 15 21 9 18 3 21" />
    <line x1="9" y1="3" x2="9" y2="18" />
    <line x1="15" y1="6" x2="15" y2="21" />
  </svg>
);

const IconMenu = ({ size = 20 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <line x1="3" y1="6" x2="21" y2="6" />
    <line x1="3" y1="12" x2="21" y2="12" />
    <line x1="3" y1="18" x2="21" y2="18" />
  </svg>
);

export default function AdminDashboard({
  user,
  advisory,
  announcement,
  onAdvisoryUpdated,
  onAnnouncementUpdated,
  onBackToMap,
  onLogout,
}) {
  const [activeTab, setActiveTab] = useState("live"); // Default to Live Traffic matching dashboard design
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [globalSearch, setGlobalSearch] = useState("");
  const [focusedArea, setFocusedArea] = useState("");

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

  // Community moderation data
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

    // Local fallback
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
        emailAlerts: "Brevo / Serverless",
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

  const effectiveSearch = (globalSearch || userSearch).trim().toLowerCase();

  const filteredOnlineUsers = useMemo(() => {
    const list = liveAnalytics.onlineUsers || [];
    if (!effectiveSearch) return list;
    return list.filter((ou) =>
      `${ou.name || ""} ${ou.email || ""} ${ou.area || ""} ${ou.device || ""} ${ou.vehicle || ""}`
        .toLowerCase()
        .includes(effectiveSearch)
    );
  }, [liveAnalytics.onlineUsers, effectiveSearch]);

  const filteredUsers = users.filter((u) => {
    if (!effectiveSearch) return true;
    return (
      (u.name || "").toLowerCase().includes(effectiveSearch) ||
      (u.email || "").toLowerCase().includes(effectiveSearch) ||
      (u.provider || "").toLowerCase().includes(effectiveSearch)
    );
  });

  const filteredTickets = tickets.filter((t) => {
    const matchStatus = ticketFilter === "all" || (t.status || "open") === ticketFilter;
    if (!matchStatus) return false;
    if (!effectiveSearch) return true;
    return `${t.id || ""} ${t.subject || ""} ${t.name || ""} ${t.email || ""} ${t.area || ""} ${t.message || ""}`
      .toLowerCase()
      .includes(effectiveSearch);
  });

  const totalTickets = stats.openTickets + stats.resolvedTickets;
  const resolutionRate = totalTickets > 0 ? Math.round((stats.resolvedTickets / totalTickets) * 100) : 100;
  const googlePct = stats.totalUsers > 0 ? Math.round((stats.googleUsers / stats.totalUsers) * 100) : 0;
  const priceEntries = Object.entries(communityPrices);
  const ratedStationIds = Array.from(
    new Set([...Object.keys(communityRatings), ...Object.keys(communityAmenities)])
  );
  const communityCount = priceEntries.length + ratedStationIds.length;

  const navItems = [
    { id: "live", label: "Live Traffic", count: liveAnalytics.onlineNow, isLive: true },
    { id: "overview", label: "Overview & Health", Icon: IconPulse },
    { id: "tickets", label: "Support Tickets", Icon: IconTicket, count: tickets.length },
    { id: "users", label: "Drivers", Icon: IconUsers, count: users.length },
    { id: "stations", label: "Verified Stations", Icon: IconGas, count: customStations.length },
    { id: "advisory", label: "Advisory & Broadcasts", Icon: IconMegaphone },
    { id: "community", label: "Community Data", Icon: IconDatabase, count: communityCount },
  ];

  const currentNav = navItems.find((n) => n.id === activeTab) || navItems[0];
  const topAreaObj = liveAnalytics.topAreas?.[0] || { area: "Antipolo, Rizal", c: liveAnalytics.onlineNow || 0 };
  const activeMapArea = focusedArea || topAreaObj.area || "Antipolo, Rizal";
  const resolvedMapPoint = resolveAreaCoords(activeMapArea);

  const chartDays = liveAnalytics.last7Days || [];
  const chartMax = Math.max(
    4,
    ...chartDays.map((d) => (d.visits || 0) + (d.routes || 0) + (d.searches || 0) + (d.logins || 0))
  );
  const chartStep = Math.ceil(chartMax / 4);
  const yTicks = [chartStep * 4, chartStep * 3, chartStep * 2, chartStep, 0];

  return (
    <div className="kp-ad-shell">
      {/* Mobile Sidebar Backdrop */}
      {sidebarOpen && <div className="kp-ad-sidebar-backdrop" onClick={() => setSidebarOpen(false)} />}

      {/* Left Sidebar */}
      <aside className={`kp-ad-sidebar ${sidebarOpen ? "open" : ""}`} aria-label="Admin Navigation">
        <div className="kp-ad-sidebar-top">
          <div className="kp-ad-brand">
            <IconGas size={22} className="kp-brand-icon" />
            <span className="kp-ad-brand-text">
              Karga<span className="kp-brand-accent">PH</span>
            </span>
            <span className="kp-ad-role-pill">ADMIN</span>
          </div>
        </div>

        <nav className="kp-ad-nav">
          {navItems.map((item) => {
            const isActive = activeTab === item.id;
            const ItemIcon = item.Icon;
            return (
              <button
                key={item.id}
                type="button"
                className={`kp-ad-nav-item ${isActive ? "active" : ""}`}
                onClick={() => {
                  setActiveTab(item.id);
                  setSidebarOpen(false);
                }}
              >
                <span className="kp-ad-nav-left">
                  {item.isLive ? (
                    <span className={`kp-ad-live-indicator ${isActive ? "amber" : ""}`} />
                  ) : (
                    ItemIcon && <ItemIcon size={16} />
                  )}
                  <span>{item.label}</span>
                </span>
                {typeof item.count === "number" && (
                  <span className={`kp-ad-nav-count ${isActive ? "active" : ""}`}>({item.count})</span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="kp-ad-sidebar-footer">
          <button type="button" className="kp-ad-foot-link" onClick={onBackToMap}>
            <IconMapNav size={16} />
            <span>Back to Driver Map</span>
          </button>
          <button type="button" className="kp-ad-foot-link" onClick={onLogout}>
            <IconLogout size={16} />
            <span>Logout</span>
          </button>

          <div className="kp-ad-profile-chip" title={user?.email || "Admin"}>
            <span className="kp-ad-profile-left">
              <span className="kp-ad-profile-avatar">
                <IconUser size={14} />
              </span>
              <span className="kp-ad-profile-label">Admin Profile</span>
            </span>
            <span className="kp-ad-online-dot" />
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="kp-ad-content-wrap">
        {/* Top Header Bar */}
        <header className="kp-ad-topbar">
          <div className="kp-ad-topbar-left">
            <button
              type="button"
              className="kp-ad-mobile-menu-btn"
              onClick={() => setSidebarOpen((o) => !o)}
              aria-label="Toggle admin menu"
            >
              <IconMenu size={20} />
            </button>
            <div>
              <div className="kp-ad-page-title-row">
                <h1 className="kp-ad-page-title">{currentNav.label}</h1>
                {activeTab === "live" && (
                  <span className="kp-ad-live-pill">
                    <span className="kp-ad-online-dot" /> Live Now
                  </span>
                )}
              </div>
              <div className="kp-ad-breadcrumb">
                Dashboard <span className="kp-ad-crumb-sep">/</span> {currentNav.label}
              </div>
            </div>
          </div>

          <div className="kp-ad-search-box">
            <IconSearch size={15} className="kp-ad-search-icon" />
            <input
              type="text"
              placeholder="Search drivers, areas, tickets, vehicles..."
              value={globalSearch}
              onChange={(e) => setGlobalSearch(e.target.value)}
              aria-label="Search admin dashboard"
            />
          </div>

          <div className="kp-ad-topbar-right">
            <label className="kp-ad-switch-wrap" title="Auto-refresh Live Traffic every 15 seconds">
              <input
                type="checkbox"
                checked={autoRefreshLive}
                onChange={(e) => setAutoRefreshLive(e.target.checked)}
              />
              <span className="kp-ad-switch-track">
                <span className="kp-ad-switch-thumb" />
              </span>
              <span className="kp-ad-switch-label">Auto-refresh (15s)</span>
            </label>

            <button type="button" className="kp-ad-btn-outline" onClick={loadOverview} disabled={loading}>
              <IconRefresh size={14} className={loading ? "kp-spin" : ""} />
              <span>Refresh</span>
            </button>

            <button type="button" className="kp-ad-btn-amber" onClick={onBackToMap}>
              &larr; Back to Driver Map
            </button>
          </div>
        </header>

        <main className="kp-ad-main">
          {notice && (
            <div className="kp-support-success" role="status">
              <IconCheck size={15} /> {notice}
            </div>
          )}

          {/* 4-Card KPI Metric Row */}
          <section className="kp-ad-kpi-grid">
            <div
              className="kp-ad-kpi-card kp-ad-kpi-clickable"
              onClick={() => setActiveTab("live")}
              role="button"
              tabIndex={0}
            >
              <div className="kp-ad-kpi-head">
                <span className="kp-ad-kpi-label">Online Right Now</span>
                <span className="kp-ad-kpi-live-badge">
                  <span className="kp-ad-online-dot" /> LIVE NOW
                </span>
              </div>
              <div className="kp-ad-kpi-val-row">
                <span className="kp-ad-kpi-val kp-ad-green">{liveAnalytics.onlineNow}</span>
                <span className="kp-ad-kpi-green-dot" />
              </div>
              <div className="kp-ad-kpi-sub">
                {liveAnalytics.navigatingNow} navigating · {liveAnalytics.active24hCount} active (24h)
              </div>
            </div>

            <div
              className="kp-ad-kpi-card kp-ad-kpi-clickable"
              onClick={() => setActiveTab("users")}
              role="button"
              tabIndex={0}
            >
              <div className="kp-ad-kpi-head">
                <span className="kp-ad-kpi-label">Registered Drivers</span>
                <span className="kp-ad-kpi-icon"><IconUsers size={18} /></span>
              </div>
              <div className="kp-ad-kpi-val">{stats.totalUsers}</div>
              <div className="kp-ad-kpi-sub">+{stats.newUsers7d} in last 7 days</div>
            </div>

            <div className="kp-ad-kpi-card">
              <div className="kp-ad-kpi-head">
                <span className="kp-ad-kpi-label">Today&apos;s Activity</span>
                <span className="kp-ad-kpi-icon"><IconPulse size={18} /></span>
              </div>
              <div className="kp-ad-kpi-val kp-ad-amber">{liveAnalytics.todayRoutes}</div>
              <div className="kp-ad-kpi-sub">
                {liveAnalytics.todayRoutes} routes · {liveAnalytics.todaySearches} searches · {liveAnalytics.todayLogins} logins
              </div>
            </div>

            <div
              className="kp-ad-kpi-card kp-ad-kpi-clickable"
              onClick={() => setActiveTab("tickets")}
              role="button"
              tabIndex={0}
            >
              <div className="kp-ad-kpi-head">
                <span className="kp-ad-kpi-label">Support Tickets</span>
                <span className="kp-ad-kpi-icon"><IconTicket size={18} /></span>
              </div>
              <div className="kp-ad-kpi-val">{stats.openTickets}</div>
              <div className="kp-ad-kpi-sub">
                {stats.openTickets} open · {stats.resolvedTickets} resolved ({resolutionRate}%)
              </div>
            </div>
          </section>

          {/* TAB: LIVE TRAFFIC (Exact 2-Column Bento Match) */}
          {activeTab === "live" && (
            <div className="kp-ad-bento-grid">
              {/* Left Column */}
              <div className="kp-ad-bento-left">
                {/* Live Drivers Online Now Table Card */}
                <section className="kp-ad-card">
                  <div className="kp-ad-card-head">
                    <div>
                      <h2 className="kp-ad-card-title">
                        Live Drivers Online Now ({filteredOnlineUsers.length})
                      </h2>
                      <p className="kp-ad-card-sub">
                        Drivers active in the last 3 minutes · {liveAnalytics.active24hCount} unique active in last 24 hours
                      </p>
                    </div>
                  </div>

                  {filteredOnlineUsers.length === 0 ? (
                    <div className="kp-ad-empty-table">No active drivers online in the last 3 minutes.</div>
                  ) : (
                    <div className="kp-ad-table-wrap">
                      <table className="kp-ad-table">
                        <thead>
                          <tr>
                            <th>DRIVER</th>
                            <th>STATUS</th>
                            <th>DEVICE &amp; VEHICLE</th>
                            <th>AREA</th>
                            <th>LAST ACTIVE</th>
                            <th>ACTION</th>
                          </tr>
                        </thead>
                        <tbody>
                          {filteredOnlineUsers.map((ou) => {
                            const secAgo = Math.max(
                              1,
                              Math.round((Date.now() - new Date(ou.last_seen_at).getTime()) / 1000)
                            );
                            const seenLabel = secAgo < 60 ? `${secAgo}s ago` : `${Math.floor(secAgo / 60)}m ago`;
                            const initial = (ou.name || "K").trim().charAt(0).toUpperCase();
                            return (
                              <tr key={ou.client_id}>
                                <td>
                                  <div className="kp-ad-driver-cell">
                                    <span className="kp-ad-driver-avatar">{initial}</span>
                                    <div>
                                      <div className="kp-ad-driver-name">{ou.name || "Driver"}</div>
                                      <div className="kp-ad-driver-email">{ou.email || "Guest"}</div>
                                    </div>
                                  </div>
                                </td>
                                <td>
                                  <span className={`kp-ad-status-pill ${ou.is_navigating ? "nav" : "online"}`}>
                                    <span className="kp-ad-online-dot" />
                                    {ou.is_navigating ? "Navigating" : "Online"}
                                  </span>
                                </td>
                                <td>
                                  <div className="kp-ad-device-pills">
                                    <span className="kp-ad-tag-dark">
                                      {ou.device || "Desktop"} · {ou.browser || "Browser"}
                                    </span>
                                    <span className="kp-ad-tag-amber">
                                      {(ou.vehicle || "car").toUpperCase()}
                                    </span>
                                  </div>
                                </td>
                                <td>
                                  <span className="kp-ad-icon-text">
                                    <IconMapPin size={13} />
                                    <span>{ou.area || "Philippines"}</span>
                                  </span>
                                </td>
                                <td>
                                  <span className="kp-ad-icon-text muted">
                                    <IconClock size={13} />
                                    <span>Active {seenLabel}</span>
                                  </span>
                                </td>
                                <td>
                                  <button
                                    type="button"
                                    className="kp-ad-locate-btn"
                                    onClick={() => {
                                      setFocusedArea(ou.area || "Antipolo, Rizal");
                                      showToast(`Located ${ou.name || "Driver"} in ${ou.area || "Philippines"}`);
                                    }}
                                  >
                                    <IconLocate size={13} />
                                    <span>Locate</span>
                                  </button>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </section>

                {/* 7-Day Usage & Traffic Trend (PHT) Chart Card */}
                <section className="kp-ad-card">
                  <div className="kp-ad-card-head">
                    <div>
                      <h2 className="kp-ad-card-title">7-Day Usage &amp; Traffic Trend (PHT)</h2>
                      <p className="kp-ad-card-sub">
                        Daily activity pings, routes planned, city searches, and logins
                      </p>
                    </div>
                  </div>

                  <div className="kp-ad-chart-shell">
                    <div className="kp-ad-chart-yaxis">
                      {yTicks.map((t) => (
                        <span key={t}>{t}</span>
                      ))}
                    </div>
                    <div className="kp-ad-chart-plot">
                      <div className="kp-ad-chart-gridlines">
                        {yTicks.map((t) => (
                          <div key={t} className="kp-ad-chart-gridline" />
                        ))}
                      </div>
                      <div className="kp-ad-chart-bars">
                        {chartDays.map((d) => {
                          const total =
                            (d.visits || 0) + (d.routes || 0) + (d.searches || 0) + (d.logins || 0);
                          const pct = total > 0 ? Math.max(8, Math.round((total / (chartStep * 4)) * 100)) : 0;
                          return (
                            <div
                              key={d.day}
                              className="kp-ad-bar-col"
                              title={`${d.label}: ${total} events (${d.logins} logins, ${d.routes} routes, ${d.searches} searches)`}
                            >
                              <div className="kp-ad-bar-stage">
                                <span className="kp-ad-bar-num">{total}</span>
                                {total > 0 && (
                                  <div className="kp-ad-bar-rect" style={{ height: `${pct}%` }} />
                                )}
                              </div>
                              <span className="kp-ad-bar-date">{d.label}</span>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                </section>
              </div>

              {/* Right Column */}
              <div className="kp-ad-bento-right">
                {/* Top Active Areas / Cities (24h) with Dark Mini-Map */}
                <section className="kp-ad-card">
                  <h2 className="kp-ad-card-title" style={{ marginBottom: 12 }}>
                    Top Active Areas / Cities (24h)
                  </h2>

                  <div className="kp-ad-top-area-row">
                    <span className="kp-ad-top-area-name">{activeMapArea}</span>
                    <span className="kp-ad-driver-count-pill">
                      {topAreaObj.c || liveAnalytics.onlineNow || 1} driver
                      {(topAreaObj.c || liveAnalytics.onlineNow || 1) === 1 ? "" : "s"}
                    </span>
                  </div>

                  <div className="kp-ad-minimap-box">
                    <MapContainer
                      center={resolvedMapPoint.coords}
                      zoom={12}
                      zoomControl={false}
                      attributionControl={false}
                      scrollWheelZoom={false}
                      className="kp-ad-minimap-leaflet"
                    >
                      <TileLayer
                        url="https://mt{s}.google.com/vt/lyrs=m&x={x}&y={y}&z={z}"
                        subdomains={["0", "1", "2", "3"]}
                      />
                      <MiniMapRecenter coords={resolvedMapPoint.coords} />
                      <Marker position={resolvedMapPoint.coords} icon={adminPinIcon} />
                    </MapContainer>
                    <div className="kp-ad-minimap-label">{resolvedMapPoint.label}</div>
                  </div>

                  {liveAnalytics.topAreas?.length > 1 && (
                    <div className="kp-ad-extra-areas">
                      {liveAnalytics.topAreas.slice(1, 5).map((a) => (
                        <button
                          key={a.area}
                          type="button"
                          className="kp-ad-extra-area-row"
                          onClick={() => setFocusedArea(a.area)}
                        >
                          <span>{a.area}</span>
                          <span className="kp-ad-driver-count-pill">
                            {a.c} driver{a.c === 1 ? "" : "s"}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </section>

                {/* Devices & Vehicles (24h) Card */}
                <section className="kp-ad-card">
                  <h2 className="kp-ad-card-title" style={{ marginBottom: 16 }}>
                    Devices &amp; Vehicles (24h)
                  </h2>

                  <div className="kp-ad-progress-list">
                    {(liveAnalytics.deviceBreakdown?.length > 0
                      ? liveAnalytics.deviceBreakdown
                      : [{ device: "Desktop", c: liveAnalytics.active24hCount || 0 }]
                    ).map((dev) => {
                      const total = Math.max(1, liveAnalytics.active24hCount);
                      const pct = dev.c > 0 ? Math.round((dev.c / total) * 100) : 0;
                      return (
                        <div key={dev.device} className="kp-ad-prog-item">
                          <div className="kp-ad-prog-head">
                            <span>{dev.device}</span>
                            <strong>{dev.c} ({pct}%)</strong>
                          </div>
                          <div className="kp-ad-prog-track">
                            <div
                              className={`kp-ad-prog-fill ${dev.device === "Mobile" ? "green" : "cyan"}`}
                              style={{ width: `${Math.max(pct, dev.c > 0 ? 8 : 0)}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}

                    {(liveAnalytics.vehicleBreakdown?.length > 0
                      ? liveAnalytics.vehicleBreakdown
                      : [{ vehicle: "car", c: liveAnalytics.active24hCount || 0 }]
                    ).map((v) => {
                      const total = Math.max(1, liveAnalytics.active24hCount);
                      const pct = v.c > 0 ? Math.round((v.c / total) * 100) : 0;
                      return (
                        <div key={v.vehicle} className="kp-ad-prog-item">
                          <div className="kp-ad-prog-head">
                            <span>Vehicle: {v.vehicle}</span>
                            <strong>{v.c} ({pct}%)</strong>
                          </div>
                          <div className="kp-ad-prog-track">
                            <div
                              className="kp-ad-prog-fill amber"
                              style={{ width: `${Math.max(pct, v.c > 0 ? 8 : 0)}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>
              </div>
            </div>
          )}

          {/* TAB: OVERVIEW & SYSTEM HEALTH */}
          {activeTab === "overview" && (
            <div className="kp-admin-overview-grid">
              <section className="kp-ad-card">
                <div className="kp-admin-panel-head">
                  <h2 className="kp-ad-card-title">Driver &amp; Support Analytics</h2>
                  <div className="kp-admin-filter-group">
                    <button type="button" className="kp-ad-btn-outline" onClick={() => exportCsv("users")}>
                      Export Drivers CSV
                    </button>
                    <button type="button" className="kp-ad-btn-outline" onClick={() => exportCsv("tickets")}>
                      Export Tickets CSV
                    </button>
                  </div>
                </div>

                <div className="kp-ad-progress-list" style={{ marginTop: 14 }}>
                  <div className="kp-ad-prog-item">
                    <div className="kp-ad-prog-head">
                      <span>Google Sign-In Drivers</span>
                      <strong>{stats.googleUsers} ({googlePct}%)</strong>
                    </div>
                    <div className="kp-ad-prog-track">
                      <div className="kp-ad-prog-fill amber" style={{ width: `${googlePct}%` }} />
                    </div>
                  </div>
                  <div className="kp-ad-prog-item">
                    <div className="kp-ad-prog-head">
                      <span>Password Accounts</span>
                      <strong>{stats.localUsers} ({stats.totalUsers > 0 ? 100 - googlePct : 0}%)</strong>
                    </div>
                    <div className="kp-ad-prog-track">
                      <div className="kp-ad-prog-fill cyan" style={{ width: `${stats.totalUsers > 0 ? 100 - googlePct : 0}%` }} />
                    </div>
                  </div>
                  <div className="kp-ad-prog-item">
                    <div className="kp-ad-prog-head">
                      <span>Support Ticket Resolution Rate</span>
                      <strong>{resolutionRate}% ({stats.resolvedTickets}/{totalTickets})</strong>
                    </div>
                    <div className="kp-ad-prog-track">
                      <div className="kp-ad-prog-fill green" style={{ width: `${resolutionRate}%` }} />
                    </div>
                  </div>
                </div>
              </section>

              <section className="kp-ad-card">
                <h2 className="kp-ad-card-title" style={{ marginBottom: 14 }}>System Health &amp; Status</h2>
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

              <section className="kp-ad-card kp-admin-span-2">
                <h2 className="kp-ad-card-title" style={{ marginBottom: 12 }}>Admin Audit &amp; Activity Log</h2>
                {auditLogs.length === 0 ? (
                  <div className="kp-ad-empty-table">No admin actions recorded yet. Actions you take will appear here.</div>
                ) : (
                  <div className="kp-admin-list">
                    {auditLogs.slice(0, 12).map((log) => (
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
                        <span className="kp-ad-tag-amber">AUDIT</span>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>
          )}

          {/* TAB: SUPPORT TICKETS */}
          {activeTab === "tickets" && (
            <section className="kp-ad-card">
              <div className="kp-admin-panel-head">
                <h2 className="kp-ad-card-title">Driver Problem Reports</h2>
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
                  <button type="button" className="kp-ad-btn-outline" onClick={() => exportCsv("tickets")}>
                    Export CSV
                  </button>
                </div>
              </div>

              {filteredTickets.length === 0 ? (
                <div className="kp-ad-empty-table">No support tickets in this view.</div>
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
                            className="kp-ad-btn-outline"
                            onClick={() => handleToggleTicketStatus(t)}
                          >
                            <IconCheck size={14} />
                            <span>{isResolved ? "Reopen" : "Mark Resolved"}</span>
                          </button>
                          {t.email && (
                            <button
                              type="button"
                              className="kp-ad-btn-outline"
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

          {/* TAB: REGISTERED DRIVERS */}
          {activeTab === "users" && (
            <section className="kp-ad-card">
              <div className="kp-admin-panel-head">
                <h2 className="kp-ad-card-title">Registered Accounts ({filteredUsers.length})</h2>
                <div className="kp-admin-filter-group">
                  <div className="kp-input-field kp-admin-search">
                    <IconSearch size={15} className="kp-field-icon" />
                    <input
                      type="text"
                      placeholder="Filter driver name or email..."
                      value={userSearch}
                      onChange={(e) => setUserSearch(e.target.value)}
                    />
                  </div>
                  <button type="button" className="kp-ad-btn-outline" onClick={() => exportCsv("users")}>
                    Export CSV
                  </button>
                </div>
              </div>

              {filteredUsers.length === 0 ? (
                <div className="kp-ad-empty-table">No matching accounts found.</div>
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
                            <span className="kp-ad-tag-dark">{(u.provider || "local").toUpperCase()}</span>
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
                                className="kp-ad-btn-outline"
                                onClick={() => handleToggleUserRole(u)}
                              >
                                {u.role === "admin" ? "Set User" : "Make Admin"}
                              </button>
                              <button
                                type="button"
                                className="kp-ad-btn-outline"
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

          {/* TAB: VERIFIED STATIONS */}
          {activeTab === "stations" && (
            <div className="kp-admin-list" style={{ gap: 18 }}>
              <section className="kp-ad-card">
                <div className="kp-admin-panel-head">
                  <div>
                    <h2 className="kp-ad-card-title">Add Verified Gas / EV Station</h2>
                    <p className="kp-ad-card-sub">
                      Admin-verified stations appear live on the driver map with a Verified badge and official prices.
                    </p>
                  </div>
                  <button type="button" className="kp-ad-btn-outline" onClick={handleUseMyCoords}>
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

              <section className="kp-ad-card">
                <h2 className="kp-ad-card-title" style={{ marginBottom: 12 }}>
                  Published Verified Stations ({customStations.length})
                </h2>
                {customStations.length === 0 ? (
                  <div className="kp-ad-empty-table">No custom verified stations added yet.</div>
                ) : (
                  <div className="kp-admin-list">
                    {customStations.map((st) => (
                      <div key={st.id} className="kp-admin-user-row">
                        <div className="kp-admin-user-info">
                          <div className="kp-admin-user-name-row">
                            <strong>{st.name}</strong>
                            <span className="kp-verified-badge">✓ Verified</span>
                            <span className="kp-ad-tag-dark">{st.brand}</span>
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

          {/* TAB: ADVISORY & BROADCASTS */}
          {activeTab === "advisory" && (
            <div className="kp-admin-list" style={{ gap: 18 }}>
              <section className="kp-ad-card">
                <h2 className="kp-ad-card-title">Live PH Tuesday Fuel Advisory</h2>
                <p className="kp-ad-card-sub" style={{ marginBottom: 14 }}>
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

              <section className="kp-ad-card">
                <h2 className="kp-ad-card-title">Site-Wide Broadcast Announcement</h2>
                <p className="kp-ad-card-sub" style={{ marginBottom: 14 }}>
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

          {/* TAB: COMMUNITY DATA */}
          {activeTab === "community" && (
            <div className="kp-admin-list" style={{ gap: 18 }}>
              <section className="kp-ad-card">
                <h2 className="kp-ad-card-title" style={{ marginBottom: 12, display: "flex", alignItems: "center", gap: 8 }}>
                  <IconTag size={16} /> Community Fuel Price Reports ({priceEntries.length})
                </h2>
                {priceEntries.length === 0 ? (
                  <div className="kp-ad-empty-table">No driver fuel price reports submitted yet.</div>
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

              <section className="kp-ad-card">
                <h2 className="kp-ad-card-title" style={{ marginBottom: 12, display: "flex", alignItems: "center", gap: 8 }}>
                  <IconStar size={16} filled /> Station Ratings &amp; Amenity Tags ({ratedStationIds.length})
                </h2>
                {ratedStationIds.length === 0 ? (
                  <div className="kp-ad-empty-table">No station ratings or amenities tagged yet.</div>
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
                                return meta ? <span key={aid} className="kp-ad-tag-dark">{meta.short}</span> : null;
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
    </div>
  );
}
