import { useState, useEffect, useCallback, useRef, useMemo } from "react";
import { MapContainer, TileLayer, Marker, Polyline, useMap, useMapEvents } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import {
  IconGas,
  IconSearch,
  IconMapPin,
  IconLocate,
  IconRefresh,
  IconStar,
  IconClock,
  IconNavigation,
  IconExternalLink,
  IconLogout,
  IconChevronDown,
  IconTrash,
  IconX,
  IconMotorcycle,
  IconCar,
  IconJeep,
  IconTruck,
  IconPlay,
  IconPause,
  IconPencil,
  IconRoute,
  IconArrowRight,
  IconUser,
  IconCalculator,
  IconReceipt,
  IconShieldAlert,
  IconTag,
  IconSettings,
  IconShieldCheck,
  IconHelpCircle,
  IconBolt,
  IconBell,
  gasPinSvg,
  evPinSvg,
  clusterPinHtml,
  userPinSvg,
  wazeVehiclePinHtml,
} from "./icons.jsx";
import ProfileModal, { UserAvatar } from "./ProfileModal.jsx";
import AccountHubModal from "./AccountHubModal.jsx";
import LegalModal from "./LegalModal.jsx";
import AdminDashboard from "./AdminDashboard.jsx";
import {
  PriceReportModal,
  TripEstimatorModal,
  FuelLogModal,
  RoadsideModal,
  StationAmenitiesModal,
  InstallAppModal,
  STATION_AMENITIES,
  getMaintenanceAlerts,
  speakNavAlert,
  estimateFuelCost,
  formatRelativeTime,
} from "./HomepageTools.jsx";

const BRAND_CHIPS = ["Petron", "Shell", "Caltex", "Cleanfuel", "Phoenix", "Seaoil", "Unioil"];

const pin = (svgHtml, cls = "") =>
  L.divIcon({
    html: svgHtml,
    className: `leaflet-custom-marker ${cls}`,
    iconSize: [36, 36],
    iconAnchor: [18, 18],
  });

const dist = (a, b, c, d) => {
  const r = (x) => (x * Math.PI) / 180;
  const h = Math.sin(r(c - a) / 2) ** 2 + Math.cos(r(a)) * Math.cos(r(c)) * Math.sin(r(d - b) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
};

const fmt = (k) => (k < 1 ? `${Math.round(k * 1000)} m` : `${k.toFixed(1)} km`);

// Calculate remaining distance along route polyline from current position to destination
function calculateRemainingRouteDistance(userPt, pts) {
  if (!userPt || !pts || pts.length === 0) return 0;
  if (pts.length === 1) return dist(userPt[0], userPt[1], pts[0][0], pts[0][1]);

  let closestIdx = 0;
  let minDist = Infinity;

  for (let i = 0; i < pts.length; i++) {
    const d = dist(userPt[0], userPt[1], pts[i][0], pts[i][1]);
    if (d < minDist) {
      minDist = d;
      closestIdx = i;
    }
  }

  if (closestIdx >= pts.length - 1) {
    return dist(userPt[0], userPt[1], pts[pts.length - 1][0], pts[pts.length - 1][1]);
  }

  let remaining = dist(userPt[0], userPt[1], pts[closestIdx][0], pts[closestIdx][1]);
  for (let i = closestIdx; i < pts.length - 1; i++) {
    remaining += dist(pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1]);
  }

  return remaining;
}

// Robust Map Controller that invalidates size, handles follow mode, and detects manual pan
function MapController({ center, userCoords, isNavigating, isFollowing, onUserPan }) {
  const map = useMap();

  useMapEvents({
    dragstart: () => {
      onUserPan();
    },
  });

  useEffect(() => {
    if (!map) return;
    map.invalidateSize({ pan: false });

    const timers = [
      setTimeout(() => map.invalidateSize({ pan: false }), 50),
      setTimeout(() => map.invalidateSize({ pan: false }), 200),
      setTimeout(() => map.invalidateSize({ pan: false }), 500),
    ];

    const container = map.getContainer();
    let ro;
    if (container && window.ResizeObserver) {
      ro = new ResizeObserver(() => {
        map.invalidateSize({ pan: false });
      });
      ro.observe(container);
    }

    return () => {
      timers.forEach(clearTimeout);
      if (ro) ro.disconnect();
    };
  }, [map]);

  useEffect(() => {
    if (isNavigating && isFollowing && userCoords && map) {
      map.panTo(userCoords, { animate: true, duration: 0.4 });
    } else if (!isNavigating && center && map) {
      map.flyTo(center, Math.max(map.getZoom(), 13), { duration: 1.0 });
    }
  }, [center, userCoords, isNavigating, isFollowing, map]);

  return null;
}

// Recenter Control rendered inside MapContainer to access useMap()
function RecenterControl({ userCoords, isNavigating, isFollowing, onRecenter }) {
  const map = useMap();
  if (!isNavigating || isFollowing || !userCoords) return null;

  return (
    <button
      type="button"
      className="kp-recenter-btn"
      onClick={() => {
        onRecenter();
        map.panTo(userCoords, { animate: true, duration: 0.5 });
      }}
      title="Recenter on your location"
    >
      <IconLocate size={15} />
      <span>Recenter</span>
    </button>
  );
}

// Marker clustering that renders navy circles with amber borders and counts, splitting as you zoom
function ClusteredMarkers({ stations, sel, onSelectStation }) {
  const map = useMap();
  const [zoom, setZoom] = useState(map.getZoom());

  useMapEvents({
    zoomend: () => setZoom(map.getZoom()),
  });

  const clusters = useMemo(() => {
    if (!stations.length) return [];
    const radius = 45; // screen pixel radius for clustering
    const projected = stations.map((s) => ({
      ...s,
      pt: map.project(L.latLng(s.lat, s.lon), zoom),
    }));

    const result = [];
    const visited = new Set();

    for (let i = 0; i < projected.length; i++) {
      if (visited.has(i)) continue;
      visited.add(i);
      const group = [projected[i]];

      for (let j = i + 1; j < projected.length; j++) {
        if (visited.has(j)) continue;
        const dx = projected[i].pt.x - projected[j].pt.x;
        const dy = projected[i].pt.y - projected[j].pt.y;
        if (Math.hypot(dx, dy) <= radius) {
          visited.add(j);
          group.push(projected[j]);
        }
      }

      if (group.length === 1) {
        result.push({
          type: "single",
          id: group[0].id,
          station: group[0],
          lat: group[0].lat,
          lon: group[0].lon,
        });
      } else {
        const avgLat = group.reduce((sum, g) => sum + g.lat, 0) / group.length;
        const avgLon = group.reduce((sum, g) => sum + g.lon, 0) / group.length;
        result.push({
          type: "cluster",
          id: `cluster-${group[0].id}-${group.length}`,
          count: group.length,
          stations: group,
          lat: avgLat,
          lon: avgLon,
        });
      }
    }
    return result;
  }, [stations, zoom, map]);

  return (
    <>
      {clusters.map((c) => {
        if (c.type === "cluster") {
          return (
            <Marker
              key={c.id}
              position={[c.lat, c.lon]}
              icon={pin(clusterPinHtml(c.count), "cluster-marker")}
              eventHandlers={{
                click: () => {
                  map.flyTo([c.lat, c.lon], Math.min(map.getZoom() + 2, 18), { duration: 0.6 });
                },
              }}
            />
          );
        }

        const isSelected = sel?.id === c.station.id;
        const pinSvg = c.station.type === "ev" ? evPinSvg : gasPinSvg;
        return (
          <Marker
            key={c.id}
            position={[c.lat, c.lon]}
            icon={pin(pinSvg, isSelected ? "selected-marker" : "")}
            eventHandlers={{
              click: () => onSelectStation(c.station),
            }}
          />
        );
      })}
    </>
  );
}

const rawMapsKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY || "";
const googleMapsApiKey = rawMapsKey.includes("PASTE_YOUR") ? "" : rawMapsKey;

const MAP_LAYERS = {
  googleRoads: {
    name: "Google Maps",
    url: "https://mt{s}.google.com/vt/lyrs=m&x={x}&y={y}&z={z}",
    subdomains: ["0", "1", "2", "3"],
    attribution: "&copy; Google Maps",
    maxZoom: 20,
  },
  googleHybrid: {
    name: "Satellite",
    url: "https://mt{s}.google.com/vt/lyrs=y&x={x}&y={y}&z={z}",
    subdomains: ["0", "1", "2", "3"],
    attribution: "&copy; Google Maps",
    maxZoom: 20,
  },
  osm: {
    name: "OpenStreetMap",
    url: "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
    subdomains: [],
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    maxZoom: 19,
  },
};

export const VEHICLES = [
  { id: "motorcycle", label: "Motorcycle", Icon: IconMotorcycle, speed: 38, emoji: "🏍️", note: "Fast in traffic" },
  { id: "car", label: "Car", Icon: IconCar, speed: 28, emoji: "🚗", note: "Standard drive" },
  { id: "jeep", label: "Jeep", Icon: IconJeep, speed: 20, emoji: "🚙", note: "PH Jeepney" },
  { id: "truck", label: "Truck", Icon: IconTruck, speed: 22, emoji: "🚚", note: "Heavy vehicle" },
];

export default function Home({ user, onLogout, onUpdateUser, onRequireAuth }) {
  const isGuest = Boolean(user?.isGuest || user?.role === "guest");
  const [guestPromptAction, setGuestPromptAction] = useState(null);
  const requireSignedIn = (actionLabel = "use this feature") => {
    if (!isGuest) return false;
    setGuestPromptAction(actionLabel);
    return true;
  };
  const [hasEntered, setHasEntered] = useState(false);

  // Play entrance animation once on entrance, total sequence under 600ms
  useEffect(() => {
    const timer = setTimeout(() => {
      setHasEntered(true);
    }, 550);
    return () => clearTimeout(timer);
  }, []);

  const [center, setCenter] = useState([14.5842, 121.1763]); // Antipolo default
  const [me, setMe] = useState(null);
  const [currentArea, setCurrentArea] = useState("Antipolo, Rizal");
  const [stations, setStations] = useState([]);
  const [filter, setFilter] = useState("");
  const [q, setQ] = useState("");
  const [sel, setSel] = useState(null);
  const [route, setRoute] = useState(null);
  const [loading, setLoading] = useState(false);
  const [msg, setMsg] = useState("");
  const [favs, setFavs] = useState(() => JSON.parse(localStorage.getItem("gf_favs") || "[]"));
  const [onlyFav, setOnlyFav] = useState(false);
  const settingsKey = `gf_settings_${user.id || user.email || "default"}`;
  const [settings, setSettings] = useState(() => {
    const defaults = {
      defaultMap: "googleRoads",
      distanceUnit: "km",
      searchRadiusKm: 5,
      themeMode: "dark",
      largeText: false,
      defaultSort: "nearest",
      defaultOnly24h: false,
      externalMapApp: "google",
      voiceEnabled: true,
      voiceLang: "en-PH",
      autoLocate: true,
      emailAlerts: true,
    };
    try {
      const saved = JSON.parse(localStorage.getItem(`gf_settings_${user.id || user.email || "default"}`) || "null");
      if (saved && typeof saved === "object") {
        return { ...defaults, ...saved };
      }
    } catch {}
    return defaults;
  });
  const [brandFilter, setBrandFilter] = useState("");
  const [amenityFilter, setAmenityFilter] = useState("");
  const [sortBy, setSortBy] = useState(settings.defaultSort || "nearest"); // "nearest" | "cheapest_unleaded" | "cheapest_diesel" | "highest_rated"
  const [only24h, setOnly24h] = useState(Boolean(settings.defaultOnly24h));
  const [onlyNearby, setOnlyNearby] = useState(false);
  const [onlyEv, setOnlyEv] = useState(false);
  const [showFuelAdvisory, setShowFuelAdvisory] = useState(true);
  const [fuelAdvisory, setFuelAdvisory] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem("gf_fuel_advisory") || "null");
      if (saved) return saved;
    } catch {}
    return {
      gasolineDelta: "+₱0.80/L",
      dieselDelta: "-₱0.40/L",
      keroseneDelta: "-₱0.20/L",
      note: "Tip: Gas up before Tuesday 6:00 AM if using gasoline.",
    };
  });
  const [siteAnnouncement, setSiteAnnouncement] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem("gf_site_announcement") || "null");
    } catch {
      return null;
    }
  });
  const [dismissedAnnouncement, setDismissedAnnouncement] = useState(false);
  const isAdmin =
    user?.role === "admin" ||
    (user?.email && user.email.toLowerCase() === "kargaph4@gmail.com");
  const [showAdminDashboard, setShowAdminDashboard] = useState(false);
  const [voiceEnabled, setVoiceEnabled] = useState(settings.voiceEnabled ?? true);
  const [installPrompt, setInstallPrompt] = useState(() =>
    typeof window !== "undefined" ? window.__kargaphInstallPrompt || null : null
  );
  const [installModalOpen, setInstallModalOpen] = useState(false);
  const [isInstalledPwa, setIsInstalledPwa] = useState(() => {
    if (typeof window === "undefined") return false;
    return (
      window.matchMedia?.("(display-mode: standalone)").matches ||
      window.navigator?.standalone === true
    );
  });
  const [amenityModalStation, setAmenityModalStation] = useState(null);
  const [stationAmenities, setStationAmenities] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem("gf_station_amenities") || "{}");
    } catch {
      return {};
    }
  });
  const [stationRatings, setStationRatings] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem("gf_station_ratings") || "{}");
    } catch {
      return {};
    }
  });
  const [navTab, setNavTab] = useState("find");
  const [mapLayerKey, setMapLayerKey] = useState(settings.defaultMap || "googleRoads");
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const readNotifKey = `gf_read_notifs_${user.id || user.email || "default"}`;
  const [readNotifIds, setReadNotifIds] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem(`gf_read_notifs_${user.id || user.email || "default"}`) || "[]");
    } catch {
      return [];
    }
  });
  const notifMenuRef = useRef(null);
  const [profileOpen, setProfileOpen] = useState(false);
  const [hubTab, setHubTab] = useState(null); // null | "settings" | "security" | "support"
  const [estimatorOpen, setEstimatorOpen] = useState(false);
  const [fuelLogOpen, setFuelLogOpen] = useState(false);
  const [roadsideOpen, setRoadsideOpen] = useState(false);
  const [toolsMenuOpen, setToolsMenuOpen] = useState(false);
  const [legalTab, setLegalTab] = useState(null);
  const toolsMenuRef = useRef(null);
  const [priceReportStation, setPriceReportStation] = useState(null);
  const loginHistoryKey = `gf_login_history_${user.id || user.email || "default"}`;
  const [loginHistory, setLoginHistory] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem(`gf_login_history_${user.id || user.email || "default"}`) || "[]");
    } catch {
      return [];
    }
  });
  const [stationPrices, setStationPrices] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem("gf_station_prices") || "{}");
    } catch {
      return {};
    }
  });
  const fuelLogKey = `gf_fuel_logs_${user.id || user.email || "default"}`;
  const [fuelLogs, setFuelLogs] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem(`gf_fuel_logs_${user.id || user.email || "default"}`) || "[]");
    } catch {
      return [];
    }
  });
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deletingMe, setDeletingMe] = useState(false);

  // Live Device Geolocation & Real-World Navigation States
  const [vehicleMode, setVehicleMode] = useState(
    user.defaultVehicle && user.defaultVehicle !== "walking" ? user.defaultVehicle : "car"
  );
  const [loginAlert, setLoginAlert] = useState(() => {
    try {
      const raw = sessionStorage.getItem("gf_login_alert");
      if (raw) {
        sessionStorage.removeItem("gf_login_alert");
        return JSON.parse(raw);
      }
    } catch {}
    return null;
  });
  const [isNavigating, setIsNavigating] = useState(false);
  const [isFollowing, setIsFollowing] = useState(true);
  const [hasArrived, setHasArrived] = useState(false);
  const [locationStatus, setLocationStatus] = useState(null); // { type: 'warning' | 'error', message: string }

  const watchIdRef = useRef(null);
  const watchdogTimerRef = useRef(null);
  const lastAcceptedRef = useRef({
    coords: null,
    timestamp: 0,
    accuracy: Infinity,
  });
  const arrivalCountRef = useRef(0);
  const offRouteCountRef = useRef(0);
  const lastRecalcTimeRef = useRef(0);

  const isNavigatingRef = useRef(isNavigating);
  isNavigatingRef.current = isNavigating;

  const selRef = useRef(sel);
  selRef.current = sel;

  const routeRef = useRef(route);
  routeRef.current = route;

  const voiceEnabledRef = useRef(voiceEnabled);
  voiceEnabledRef.current = voiceEnabled;

  const voiceLangRef = useRef(settings.voiceLang || "en-PH");
  voiceLangRef.current = settings.voiceLang || "en-PH";

  const searchRadiusRef = useRef(settings.searchRadiusKm || 5);
  searchRadiusRef.current = settings.searchRadiusKm || 5;

  const maintenanceAlerts = useMemo(() => getMaintenanceAlerts(user), [user]);

  const notifications = useMemo(() => {
    const items = [];
    if (siteAnnouncement?.enabled && (siteAnnouncement.title || siteAnnouncement.message)) {
      items.push({
        id: `ann-${siteAnnouncement.updatedAt || siteAnnouncement.title || "live"}`,
        type: siteAnnouncement.level === "warning" ? "warn" : "info",
        title: siteAnnouncement.title || "KargaPH Broadcast",
        body: siteAnnouncement.message || "",
        tag: "Admin Notice",
      });
    }
    if (fuelAdvisory) {
      items.push({
        id: `adv-${fuelAdvisory.gasolineDelta}-${fuelAdvisory.dieselDelta}`,
        type: "amber",
        title: "PH Tuesday Fuel Advisory",
        body: `Gasoline ${fuelAdvisory.gasolineDelta} · Diesel ${fuelAdvisory.dieselDelta} · Kerosene ${fuelAdvisory.keroseneDelta}`,
        tag: "Fuel Price",
      });
    }
    maintenanceAlerts.forEach((alertText, idx) => {
      items.push({
        id: `maint-${idx}-${alertText}`,
        type: "warn",
        title: "Vehicle Maintenance / LTO",
        body: alertText,
        tag: "Reminder",
        action: "profile",
      });
    });
    if (user?.provider === "google") {
      items.push({
        id: `sec-google-${user.email || user.id}`,
        type: "ok",
        title: "Google Sign-In Active",
        body: `Signed in securely as ${user.email || user.name}.`,
        tag: "Security",
        action: "security",
      });
    }
    return items;
  }, [siteAnnouncement, fuelAdvisory, maintenanceAlerts, user]);

  const unreadNotifCount = notifications.filter((n) => !readNotifIds.includes(n.id)).length;

  const markAllNotifsRead = () => {
    const allIds = notifications.map((n) => n.id);
    setReadNotifIds(allIds);
    try {
      localStorage.setItem(readNotifKey, JSON.stringify(allIds));
    } catch {}
  };

  const handleClickNotification = (item) => {
    if (!readNotifIds.includes(item.id)) {
      const next = [...readNotifIds, item.id];
      setReadNotifIds(next);
      try {
        localStorage.setItem(readNotifKey, JSON.stringify(next));
      } catch {}
    }
    setNotifOpen(false);
    if (item.action === "profile") setProfileOpen(true);
    if (item.action === "security") setHubTab("security");
  };

  // Apply Dark / Light / Auto Theme Mode to document root
  useEffect(() => {
    const mode = settings.themeMode || "dark";
    const apply = () => {
      const resolved =
        mode === "auto"
          ? window.matchMedia?.("(prefers-color-scheme: light)").matches
            ? "light"
            : "dark"
          : mode;
      document.documentElement.dataset.theme = resolved;
    };
    apply();
    if (mode === "auto" && window.matchMedia) {
      const mq = window.matchMedia("(prefers-color-scheme: light)");
      mq.addEventListener?.("change", apply);
      return () => mq.removeEventListener?.("change", apply);
    }
    return () => {
      document.documentElement.dataset.theme = "dark";
    };
  }, [settings.themeMode]);

  // Lightweight Live User Presence Heartbeat (every 45s while active)
  const sendTelemetryPing = useCallback(
    (eventType = "ping") => {
      try {
        let clientId = localStorage.getItem("gf_client_id");
        if (!clientId) {
          clientId = `cid-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
          localStorage.setItem("gf_client_id", clientId);
        }
        fetch("/api/telemetry/ping", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            clientId,
            userId: user?.id,
            name: user?.name,
            email: user?.email,
            area: currentArea,
            vehicle: vehicleMode,
            isNavigating: isNavigatingRef.current,
            eventType,
          }),
        }).catch(() => {});
      } catch {}
    },
    [user?.id, user?.name, user?.email, currentArea, vehicleMode]
  );

  useEffect(() => {
    sendTelemetryPing("login");
    const interval = setInterval(() => {
      if (document.visibilityState === "visible") {
        sendTelemetryPing("ping");
      }
    }, 45000);
    return () => clearInterval(interval);
  }, [sendTelemetryPing]);

  // Fetch live PH fuel advisory & site announcement published by Admin
  useEffect(() => {
    fetch("/api/advisory")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.ok && d.advisory) {
          setFuelAdvisory(d.advisory);
        }
        if (d?.ok && d.announcement) {
          setSiteAnnouncement(d.announcement);
        }
      })
      .catch(() => {});
  }, []);

  // Sync with globally captured PWA beforeinstallprompt & appinstalled events
  useEffect(() => {
    if (window.__kargaphInstallPrompt) {
      setInstallPrompt(window.__kargaphInstallPrompt);
    }
    const onInstallReady = () => {
      if (window.__kargaphInstallPrompt) {
        setInstallPrompt(window.__kargaphInstallPrompt);
      }
    };
    const onBeforeInstall = (e) => {
      e.preventDefault();
      window.__kargaphInstallPrompt = e;
      setInstallPrompt(e);
    };
    const onInstalled = () => {
      setIsInstalledPwa(true);
      setInstallPrompt(null);
      window.__kargaphInstallPrompt = null;
      setInstallModalOpen(false);
    };
    window.addEventListener("kargaph-install-ready", onInstallReady);
    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    window.addEventListener("appinstalled", onInstalled);
    window.addEventListener("kargaph-app-installed", onInstalled);
    return () => {
      window.removeEventListener("kargaph-install-ready", onInstallReady);
      window.removeEventListener("beforeinstallprompt", onBeforeInstall);
      window.removeEventListener("appinstalled", onInstalled);
      window.removeEventListener("kargaph-app-installed", onInstalled);
    };
  }, []);

  const handleInstallPwa = async () => {
    const promptEvent = installPrompt || window.__kargaphInstallPrompt;
    if (promptEvent) {
      try {
        await promptEvent.prompt();
        const choice = await promptEvent.userChoice;
        if (choice?.outcome === "accepted") {
          setIsInstalledPwa(true);
        }
      } catch {}
      setInstallPrompt(null);
      window.__kargaphInstallPrompt = null;
      return;
    }
    // iOS Safari, Firefox, Samsung Internet, or browsers without beforeinstallprompt
    setInstallModalOpen(true);
  };

  const toggleVoiceNav = () => {
    setVoiceEnabled((prev) => {
      const next = !prev;
      try {
        localStorage.setItem("gf_voice_nav", String(next));
      } catch {}
      if (!next && typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
      return next;
    });
  };

  const saveStationAmenitiesAndRating = (stationId, amenitiesList, stars) => {
    setStationAmenities((prev) => {
      const next = { ...prev, [stationId]: amenitiesList };
      try {
        localStorage.setItem("gf_station_amenities", JSON.stringify(next));
      } catch {}
      return next;
    });

    if (stars > 0) {
      setStationRatings((prev) => {
        const cur = prev[stationId];
        const count = cur ? (cur.userStars ? cur.count : cur.count + 1) : 1;
        const avg = cur
          ? Number((((cur.avg * cur.count - (cur.userStars || 0) + stars) / count)).toFixed(1))
          : Number(stars.toFixed(1));
        const next = { ...prev, [stationId]: { avg, count, userStars: stars } };
        try {
          localStorage.setItem("gf_station_ratings", JSON.stringify(next));
        } catch {}
        return next;
      });
    }
  };

  // Distance & travel time calculator per vehicle
  const getVehicleDistAndMin = useCallback((distKm, vehicleId) => {
    const v = VEHICLES.find((item) => item.id === vehicleId) || VEHICLES[1];
    const km = Number(distKm.toFixed(1));
    const min = Math.max(1, Math.round((km / v.speed) * 60));
    return { km, min };
  }, []);

  // Calculate remaining distance along route polyline from accepted device position
  const remainingRouteKm = useMemo(() => {
    if (!sel) return 0;
    const origin = me || center;
    if (!route || !route.pts || route.pts.length === 0) {
      return dist(origin[0], origin[1], sel.lat, sel.lon);
    }
    return calculateRemainingRouteDistance(origin, route.pts);
  }, [me, center, sel, route]);

  // Dynamic ETA calculation based strictly on real distance and vehicle speed (never a timer countdown)
  const currentNavStats = useMemo(() => {
    if (!sel) return null;
    return getVehicleDistAndMin(remainingRouteKm, vehicleMode);
  }, [remainingRouteKm, sel, vehicleMode, getVehicleDistAndMin]);

  const routeFuelEstimate = useMemo(() => {
    if (!sel || !currentNavStats) return null;
    const report = stationPrices[sel.id];
    const prefFuel = user.fuelType || "Unleaded (91)";
    const customPrice =
      prefFuel.includes("Diesel")
        ? report?.diesel
        : prefFuel.includes("Premium")
        ? report?.premium
        : report?.unleaded;
    return estimateFuelCost(currentNavStats.km, vehicleMode, prefFuel, customPrice || undefined);
  }, [sel, currentNavStats, vehicleMode, stationPrices, user.fuelType]);

  const savePriceReport = (stationId, report) => {
    setStationPrices((prev) => {
      const next = { ...prev, [stationId]: report };
      try {
        localStorage.setItem("gf_station_prices", JSON.stringify(next));
      } catch {}
      return next;
    });
  };

  const addFuelLog = (entry) => {
    setFuelLogs((prev) => {
      const next = [entry, ...prev].slice(0, 100);
      try {
        localStorage.setItem(fuelLogKey, JSON.stringify(next));
      } catch {}
      return next;
    });
  };

  const saveSettings = (next) => {
    const prevRadius = settings.searchRadiusKm;
    setSettings(next);
    if (next.defaultMap) setMapLayerKey(next.defaultMap);
    if (next.defaultSort) setSortBy(next.defaultSort);
    if (typeof next.defaultOnly24h === "boolean") setOnly24h(next.defaultOnly24h);
    if (typeof next.voiceEnabled === "boolean") setVoiceEnabled(next.voiceEnabled);
    try {
      localStorage.setItem(settingsKey, JSON.stringify(next));
    } catch {}
    if (next.searchRadiusKm && next.searchRadiusKm !== prevRadius) {
      searchRadiusRef.current = next.searchRadiusKm;
      load(...(me || center));
    }
  };

  const handleExportData = (format = "json") => {
    const stamp = new Date().toISOString().slice(0, 10);
    if (format === "csv") {
      const header = "Date,Station,Fuel Type,Amount (PHP),Liters,Odometer/Note\n";
      const rows = fuelLogs
        .map((l) =>
          [
            new Date(l.date).toLocaleDateString("en-PH"),
            `"${String(l.station || "").replace(/"/g, '""')}"`,
            `"${String(l.fuelType || "").replace(/"/g, '""')}"`,
            l.amount ?? "",
            l.liters ?? "",
            `"${String(l.odometer || "").replace(/"/g, '""')}"`,
          ].join(",")
        )
        .join("\n");
      const blob = new Blob([header + rows], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `kargaph-fuel-logs-${stamp}.csv`;
      a.click();
      URL.revokeObjectURL(url);
      return;
    }

    const payload = {
      exportedAt: new Date().toISOString(),
      driver: {
        name: user.name,
        email: user.email,
        defaultVehicle: user.defaultVehicle,
        fuelType: user.fuelType,
        vehicleNickname: user.vehicleNickname,
        preferredBrand: user.preferredBrand,
        plateEnding: user.plateEnding,
        nextOilChangeDate: user.nextOilChangeDate,
        nextOilChangeKm: user.nextOilChangeKm,
        nextPmsDate: user.nextPmsDate,
      },
      settings,
      favorites: favs,
      fuelLogs,
      stationPrices,
      stationAmenities,
      stationRatings,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `kargaph-backup-${stamp}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const formatDist = (km) => {
    if (settings.distanceUnit === "mi") {
      const mi = km * 0.621371;
      return `${mi.toFixed(1)} mi`;
    }
    return fmt(km);
  };

  useEffect(() => {
    const ua = navigator.userAgent || "";
    const deviceLabel = /Mobile|Android|iPhone/i.test(ua)
      ? "Mobile Browser"
      : /Edg\//i.test(ua)
      ? "Microsoft Edge"
      : /Chrome\//i.test(ua)
      ? "Google Chrome"
      : /Safari\//i.test(ua)
      ? "Safari"
      : "Web Browser";
    const entry = {
      id: `act-${Date.now()}`,
      provider: user.provider || "local",
      device: deviceLabel,
      at: Date.now(),
    };
    setLoginHistory((prev) => {
      // Avoid duplicate entry within 60 seconds
      if (prev[0] && Date.now() - prev[0].at < 60000) return prev;
      const next = [entry, ...prev].slice(0, 10);
      try {
        localStorage.setItem(loginHistoryKey, JSON.stringify(next));
      } catch {}
      return next;
    });
  }, [user.id, user.provider, loginHistoryKey]);

  const deleteFuelLog = (logId) => {
    setFuelLogs((prev) => {
      const next = prev.filter((l) => l.id !== logId);
      try {
        localStorage.setItem(fuelLogKey, JSON.stringify(next));
      } catch {}
      return next;
    });
  };

  const stopWatching = useCallback(() => {
    if (watchIdRef.current !== null && navigator.geolocation?.clearWatch) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
    if (watchdogTimerRef.current) {
      clearTimeout(watchdogTimerRef.current);
      watchdogTimerRef.current = null;
    }
  }, []);

  const directions = useCallback(async (s, originOverride) => {
    const o = originOverride || me || center;
    setSel(s);
    setHasArrived(false);
    arrivalCountRef.current = 0;
    sendTelemetryPing("route");
    try {
      const r = await fetch(`https://router.project-osrm.org/route/v1/driving/${o[1]},${o[0]};${s.lon},${s.lat}?overview=full&geometries=geojson`);
      const d = await r.json();
      if (d.routes?.[0]) {
        setRoute({
          km: d.routes[0].distance / 1000,
          min: Math.round(d.routes[0].duration / 60),
          pts: d.routes[0].geometry.coordinates.map(([x, y]) => [y, x]),
          id: s.id,
        });
      }
    } catch {
      const dKm = dist(o[0], o[1], s.lat, s.lon) * 1.25;
      const steps = 16;
      const pts = [];
      for (let i = 0; i <= steps; i++) {
        const factor = i / steps;
        const curve = Math.sin(factor * Math.PI) * 0.0025;
        pts.push([
          o[0] + (s.lat - o[0]) * factor + curve,
          o[1] + (s.lon - o[1]) * factor - curve,
        ]);
      }
      setRoute({
        km: dKm,
        min: Math.round((dKm / 28) * 60),
        pts,
        id: s.id,
      });
    }
  }, [me, center]);

  const handleAcceptedLocation = useCallback((pos) => {
    if (!pos || !pos.coords) return;
    const { latitude, longitude, accuracy, speed } = pos.coords;
    const timestamp = pos.timestamp || Date.now();
    const newCoords = [latitude, longitude];

    // Reset watchdog timer (alerts if updates cease for > 20s while navigating)
    if (watchdogTimerRef.current) clearTimeout(watchdogTimerRef.current);
    watchdogTimerRef.current = setTimeout(() => {
      if (isNavigatingRef.current) {
        setLocationStatus({
          type: "warning",
          message: "Location updates paused. Holding last confirmed position.",
        });
      }
    }, 20000);

    // 1. Check timestamp freshness
    if (timestamp && lastAcceptedRef.current.timestamp && timestamp < lastAcceptedRef.current.timestamp) {
      return;
    }

    // 2. Accuracy check (reject poor accuracy > 85m if a reliable fix already exists)
    if (accuracy > 85) {
      setLocationStatus({
        type: "warning",
        message: `Low GPS accuracy (±${Math.round(accuracy)}m). Holding position until signal improves...`,
      });
      if (lastAcceptedRef.current.coords && lastAcceptedRef.current.accuracy <= 50) {
        return;
      }
    } else {
      setLocationStatus(null);
    }

    // 3. Distance & speed checks against last accepted position
    if (lastAcceptedRef.current.coords) {
      const deltaKm = dist(
        lastAcceptedRef.current.coords[0],
        lastAcceptedRef.current.coords[1],
        latitude,
        longitude
      );
      const deltaMeters = deltaKm * 1000;
      const deltaSec = Math.max(0.1, (timestamp - lastAcceptedRef.current.timestamp) / 1000);
      const impliedSpeedKmh = deltaKm / (deltaSec / 3600);

      // Reject implausible jumps (> 160 km/h) if received within normal intervals (< 30s)
      if (deltaSec < 30 && impliedSpeedKmh > 160 && deltaMeters > 100) {
        console.warn("Implausible GPS jump rejected:", deltaMeters.toFixed(1), "m in", deltaSec.toFixed(1), "s");
        return;
      }

      // Filter small GPS fluctuations: movements under 5 meters when stationary (speed < 0.8 m/s)
      if (deltaMeters < 5 && (!speed || speed < 0.8)) {
        lastAcceptedRef.current.timestamp = timestamp;
        lastAcceptedRef.current.accuracy = accuracy;
        return;
      }
    }

    // Accept verified reading
    lastAcceptedRef.current = {
      coords: newCoords,
      timestamp,
      accuracy,
    };

    setMe(newCoords);

    // Navigation checks while active
    if (isNavigatingRef.current && selRef.current) {
      const targetStation = selRef.current;
      const distToStationKm = dist(latitude, longitude, targetStation.lat, targetStation.lon);
      const distToStationMeters = distToStationKm * 1000;

      // 8. Detect arrival using multiple reliable readings near station entrance (<= 35m)
      if (distToStationMeters <= 35 && accuracy <= 50) {
        arrivalCountRef.current += 1;
        if (arrivalCountRef.current >= 2) {
          setHasArrived(true);
          setIsNavigating(false);
          stopWatching();
          const arrivalMsg =
            voiceLangRef.current === "fil-PH"
              ? `Nakarating ka na sa ${targetStation.name}. Ingat sa biyahe!`
              : `You have arrived at ${targetStation.name}. Safe refueling!`;
          speakNavAlert(arrivalMsg, voiceEnabledRef.current, voiceLangRef.current);
        }
      } else {
        arrivalCountRef.current = 0;
      }

      // Check off-route: min distance to route polyline > 100m for 2 consecutive readings
      if (routeRef.current?.pts && routeRef.current.pts.length > 0) {
        let minRouteDistKm = Infinity;
        const pts = routeRef.current.pts;
        for (let i = 0; i < pts.length; i++) {
          const d = dist(latitude, longitude, pts[i][0], pts[i][1]);
          if (d < minRouteDistKm) minRouteDistKm = d;
        }

        if (minRouteDistKm > 0.1 && accuracy <= 50) {
          offRouteCountRef.current += 1;
          const now = Date.now();
          if (offRouteCountRef.current >= 2 && now - lastRecalcTimeRef.current > 8000) {
            lastRecalcTimeRef.current = now;
            offRouteCountRef.current = 0;
            const recalcMsg =
              voiceLangRef.current === "fil-PH"
                ? `Inaayos ang ruta papunta sa ${targetStation.name}.`
                : `Recalculating route to ${targetStation.name}.`;
            speakNavAlert(recalcMsg, voiceEnabledRef.current, voiceLangRef.current);
            directions(targetStation, newCoords);
          }
        } else {
          offRouteCountRef.current = 0;
        }
      }
    }
  }, [stopWatching, directions]);

  const startWatching = useCallback(() => {
    stopWatching();
    if (!navigator.geolocation) {
      setLocationStatus({
        type: "error",
        message: "Geolocation is not supported by your browser.",
      });
      return;
    }

    watchIdRef.current = navigator.geolocation.watchPosition(
      (pos) => {
        handleAcceptedLocation(pos);
      },
      (err) => {
        if (err.code === 1) {
          setLocationStatus({
            type: "error",
            message: "Location access denied. Please allow location access for live navigation.",
          });
        } else if (err.code === 2) {
          setLocationStatus({
            type: "warning",
            message: "GPS position unavailable. Waiting for satellite fix...",
          });
        } else if (err.code === 3) {
          setLocationStatus({
            type: "warning",
            message: "Location update timed out. Reconnecting...",
          });
        }
      },
      {
        enableHighAccuracy: true,
        maximumAge: 0,
        timeout: 15000,
      }
    );
  }, [stopWatching, handleAcceptedLocation]);

  // Clean up location watcher & watchdog timer on unmount
  useEffect(() => {
    return () => {
      stopWatching();
    };
  }, [stopWatching]);


  const accountMenuRef = useRef(null);

  // Dynamically load Google Maps JavaScript API if API Key is configured
  useEffect(() => {
    if (googleMapsApiKey && !window.google?.maps) {
      const existing = document.getElementById("google-maps-api-script");
      if (!existing) {
        const script = document.createElement("script");
        script.id = "google-maps-api-script";
        script.src = `https://maps.googleapis.com/maps/api/js?key=${googleMapsApiKey}&libraries=places,geometry`;
        script.async = true;
        script.defer = true;
        document.head.appendChild(script);
      }
    }
  }, []);

  // Close account & notification menus when tapping/clicking outside (supports mobile touch)
  useEffect(() => {
    function handleClickOutside(e) {
      if (accountMenuRef.current && !accountMenuRef.current.contains(e.target)) {
        setAccountMenuOpen(false);
        setShowDeleteConfirm(false);
      }
      if (notifMenuRef.current && !notifMenuRef.current.contains(e.target)) {
        setNotifOpen(false);
      }
      if (toolsMenuRef.current && !toolsMenuRef.current.contains(e.target)) {
        setToolsMenuOpen(false);
      }
    }
    document.addEventListener("pointerdown", handleClickOutside);
    return () => document.removeEventListener("pointerdown", handleClickOutside);
  }, []);

  const deleteAccount = async () => {
    setDeletingMe(true);
    try {
      const res = await fetch(`/api/users/${user.id}`, {
        method: "DELETE",
        headers: { Origin: window.location.origin },
      });
      const data = await res.json().catch(() => null);
      if (res.ok && data?.ok) {
        // Deleted on server
      }
    } catch {
      // Offline / static hosting
    } finally {
      try {
        const localList = JSON.parse(localStorage.getItem("gf_local_users") || "[]");
        localStorage.setItem(
          "gf_local_users",
          JSON.stringify(localList.filter((u) => u.id !== user.id))
        );
        localStorage.removeItem("gf_current_user");
      } catch {}
      setDeletingMe(false);
      setShowDeleteConfirm(false);
      setAccountMenuOpen(false);
      onLogout();
    }
  };

  // Realistic fallback stations generator for Philippine roads when external OSM APIs are unreachable
  const generateFallbackStations = useCallback((lat, lon, area = "Nearby Area") => {
    const brands = [
      { name: "Petron", brand: "Petron", street: "National Highway" },
      { name: "Shell", brand: "Shell", street: "Rizal Avenue" },
      { name: "Caltex", brand: "Caltex", street: "Circumferential Road" },
      { name: "Cleanfuel", brand: "Cleanfuel", street: "Main Boulevard" },
      { name: "Phoenix", brand: "Phoenix Petroleum", street: "Diversion Road" },
      { name: "Seaoil", brand: "Seaoil", street: "Barangay Road" },
      { name: "Unioil", brand: "Unioil", street: "Provincial Highway" },
      { name: "Total", brand: "Total", street: "East Service Road" },
    ];

    const offsets = [
      [0.0035, 0.0030],
      [-0.0042, 0.0025],
      [0.0028, -0.0051],
      [-0.0039, -0.0035],
      [0.0062, 0.0055],
      [-0.0068, 0.0048],
      [0.0051, -0.0072],
      [-0.0058, -0.0061],
    ];

    const cleanArea = (area || "").split(",")[0].trim() || "Station";

    return brands.map((item, idx) => {
      const [dLat, dLon] = offsets[idx % offsets.length];
      const sLat = Number((lat + dLat).toFixed(6));
      const sLon = Number((lon + dLon).toFixed(6));
      const km = Number(dist(lat, lon, sLat, sLon).toFixed(1));
      return {
        id: 980000 + idx,
        name: `${item.name} - ${cleanArea}`,
        brand: item.brand,
        addr: `${item.street}, ${area || "Philippine Road"}`,
        hours: "24/7",
        lat: sLat,
        lon: sLon,
        km,
      };
    }).sort((a, b) => a.km - b.km);
  }, []);

  const load = useCallback(async (lat, lon) => {
    setLoading(true);
    setMsg("");
    setRoute(null);

    let list = [];

    // 1. Try backend stations proxy with instant caching and multi-mirror failover
    try {
      const res = await fetch(`/api/stations?lat=${lat}&lon=${lon}`);
      if (res.ok) {
        const data = await res.json();
        if (data?.ok && Array.isArray(data.stations) && data.stations.length > 0) {
          list = data.stations;
        }
      }
    } catch {
      // Backend proxy unavailable, proceed to client fallback
    }

    // 2. Direct client-side fetch fallback if proxy did not return stations
    if (list.length === 0) {
      const radiusMeters = Math.round((searchRadiusRef.current || 5) * 1000);
      const query = `[out:json][timeout:15];(node["amenity"="fuel"](around:${radiusMeters},${lat},${lon});way["amenity"="fuel"](around:${radiusMeters},${lat},${lon});node["amenity"="charging_station"](around:${Math.max(radiusMeters, 8000)},${lat},${lon});way["amenity"="charging_station"](around:${Math.max(radiusMeters, 8000)},${lat},${lon}););out center tags;`;
      const mirrors = [
        "https://overpass.openstreetmap.fr/api/interpreter",
        "https://lz4.overpass-api.de/api/interpreter",
        "https://overpass-api.de/api/interpreter",
      ];

      for (const mirror of mirrors) {
        try {
          const controller = new AbortController();
          const timer = setTimeout(() => controller.abort(), 6000);
          const r = await fetch(mirror, {
            method: "POST",
            headers: {
              "Content-Type": "application/x-www-form-urlencoded",
            },
            body: "data=" + encodeURIComponent(query),
            signal: controller.signal,
          });
          clearTimeout(timer);
          if (r.ok) {
            const d = await r.json();
            if (d?.elements && Array.isArray(d.elements) && d.elements.length > 0) {
              list = d.elements.map((e) => {
                const la = e.lat ?? e.center?.lat ?? lat;
                const lo = e.lon ?? e.center?.lon ?? lon;
                const street = e.tags?.["addr:street"] || "";
                const city = e.tags?.["addr:city"] || "";
                const addr = [street, city].filter(Boolean).join(", ");
                const isEv = e.tags?.amenity === "charging_station";
                return {
                  id: e.id,
                  type: isEv ? "ev" : "fuel",
                  name: e.tags?.name || e.tags?.operator || e.tags?.brand || (isEv ? "EV Charging Station" : "Gas Station"),
                  brand: e.tags?.brand || e.tags?.operator || (isEv ? "EV Charging" : ""),
                  addr: addr || "Address not listed",
                  hours: e.tags?.opening_hours || (isEv ? "24/7" : ""),
                  evInfo: isEv ? "Type 2 / CCS2 · EV Charging" : "",
                  lat: la,
                  lon: lo,
                  km: Number(dist(lat, lon, la, lo).toFixed(1)),
                };
              }).sort((a, b) => a.km - b.km);
              break;
            }
          }
        } catch {
          // Try next mirror
        }
      }
    }

    // 3. Guaranteed Philippine stations fallback if external APIs are completely unreachable
    if (list.length === 0) {
      list = generateFallbackStations(lat, lon, currentArea);
    }

    // Ensure EV charging stations are always available for electric car drivers
    if (!list.some((s) => s.type === "ev")) {
      const cleanArea = (currentArea || "").split(",")[0].trim() || "Nearby";
      const evFallbacks = [
        { id: 995001, name: `ACMobility EV Hub - ${cleanArea}`, brand: "ACMobility", street: "Commercial Center", evInfo: "CCS2 DC Fast · 60 kW · Type 2", dLat: 0.0044, dLon: -0.0032 },
        { id: 995002, name: `Shell Recharge EV - ${cleanArea}`, brand: "Shell Recharge", street: "Main Highway", evInfo: "CCS2 Fast Charge · 50 kW", dLat: -0.0052, dLon: 0.0041 },
        { id: 995003, name: `SM EV Charging - ${cleanArea}`, brand: "SM EV", street: "Mall Parking", evInfo: "Type 2 AC · 22 kW", dLat: 0.0071, dLon: 0.0038 },
      ].map((h) => {
        const sLat = Number((lat + h.dLat).toFixed(6));
        const sLon = Number((lon + h.dLon).toFixed(6));
        return {
          id: h.id,
          type: "ev",
          name: h.name,
          brand: h.brand,
          addr: `${h.street}, ${currentArea || "Philippine Road"}`,
          hours: "24/7",
          evInfo: h.evInfo,
          lat: sLat,
          lon: sLon,
          km: Number(dist(lat, lon, sLat, sLon).toFixed(1)),
        };
      });
      list = [...list, ...evFallbacks].sort((a, b) => a.km - b.km);
    }

    // 4. Merge Admin-Verified Custom Stations
    try {
      let customList = [];
      try {
        const cRes = await fetch("/api/custom-stations");
        if (cRes.ok) {
          const cData = await cRes.json();
          if (cData?.ok && Array.isArray(cData.stations)) customList = cData.stations;
        }
      } catch {
        customList = JSON.parse(localStorage.getItem("gf_custom_stations") || "[]");
      }
      if (customList.length > 0) {
        const mappedCustom = customList.map((cs) => ({
          id: `custom-${cs.id}`,
          type: /ev|recharge|acmobility|charging/i.test(`${cs.brand} ${cs.name}`) ? "ev" : "fuel",
          name: cs.name,
          brand: cs.brand || "",
          addr: cs.addr,
          hours: cs.hours || "24/7",
          evInfo: /ev|recharge|acmobility|charging/i.test(`${cs.brand} ${cs.name}`) ? "Verified EV Charging Hub" : "",
          lat: Number(cs.lat),
          lon: Number(cs.lon),
          km: Number(dist(lat, lon, Number(cs.lat), Number(cs.lon)).toFixed(1)),
          verified: true,
          adminUnleaded: cs.unleaded_price ? Number(cs.unleaded_price) : null,
          adminDiesel: cs.diesel_price ? Number(cs.diesel_price) : null,
        }));
        list = [...mappedCustom, ...list].sort((a, b) => a.km - b.km);
      }
    } catch {}

    setStations(list);
    if (list.length > 0) {
      setSel(list[0]);
    } else {
      setSel(null);
    }

    setLoading(false);
  }, [directions, currentArea, generateFallbackStations]);

  const locate = () => {
    if (!navigator.geolocation) {
      setMsg("Geolocation is not supported by your browser.");
      load(14.5842, 121.1763);
      return;
    }
    setLoading(true);
    setMsg("");
    navigator.geolocation.getCurrentPosition(
      async (p) => {
        const c = [p.coords.latitude, p.coords.longitude];
        setMe(c);
        setCenter(c);
        try {
          const res = await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${c[0]}&lon=${c[1]}`);
          const data = await res.json();
          if (data && data.address) {
            const cityOrTown = data.address.city || data.address.town || data.address.municipality || data.address.suburb || "";
            const provinceOrState = data.address.state || data.address.province || data.address.region || "";
            if (cityOrTown && provinceOrState) {
              setCurrentArea(`${cityOrTown}, ${provinceOrState}`);
            } else if (cityOrTown) {
              setCurrentArea(cityOrTown);
            } else {
              setCurrentArea("Current Location");
            }
          }
        } catch {
          setCurrentArea("Current Location");
        }
        load(...c);
      },
      () => {
        setLoading(false);
        setMsg("Location access denied or unavailable. Showing Antipolo, Rizal.");
        setCurrentArea("Antipolo, Rizal");
        load(14.5842, 121.1763);
      },
      { timeout: 7000 }
    );
  };

  const search = async (e) => {
    if (e) e.preventDefault();
    if (!q.trim()) return;
    setLoading(true);
    setMsg("");
    try {
      const r = await fetch(`https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=ph&q=${encodeURIComponent(q)}`);
      const d = await r.json();
      if (!d[0]) {
        setMsg("Location not found in the Philippines.");
        setLoading(false);
        return;
      }
      const c = [+d[0].lat, +d[0].lon];
      setCenter(c);
      const parts = d[0].display_name.split(",");
      const area = parts.slice(0, 2).join(",").trim() || q;
      setCurrentArea(area);
      sendTelemetryPing("search");
      load(...c);
    } catch {
      setMsg("Search request failed. Please check connection.");
      setLoading(false);
    }
  };

  const toggleNavigation = () => {
    if (isNavigating) {
      setIsNavigating(false);
      setIsFollowing(false);
      stopWatching();
      setLocationStatus(null);
    } else {
      if (!sel) return;
      if (!route) {
        directions(sel);
      }
      setHasArrived(false);
      arrivalCountRef.current = 0;
      setIsNavigating(true);
      setIsFollowing(true);
      startWatching();
      const etaMin = currentNavStats?.min || Math.max(1, Math.round((sel.km / 28) * 60));
      const startMsg =
        voiceLangRef.current === "fil-PH"
          ? `Papunta na sa ${sel.name}. Tinatayang ${etaMin} minuto ang biyahe.`
          : `Navigating to ${sel.name}. Approximately ${etaMin} minutes away.`;
      speakNavAlert(startMsg, voiceEnabled, voiceLangRef.current);
    }
  };

  const removeNavigation = () => {
    setIsNavigating(false);
    setIsFollowing(false);
    stopWatching();
    setLocationStatus(null);
    setHasArrived(false);
    setRoute(null);
  };


  // Sync favorites with backend or local storage fallback
  useEffect(() => {
    fetch("/api/favorites", { credentials: "include" })
      .then((r) => {
        if (!r.ok) throw new Error("No backend favorites");
        return r.json();
      })
      .then((d) => {
        if (d.ok && Array.isArray(d.favorites)) {
          setFavs(d.favorites);
        }
      })
      .catch(() => {
        try {
          const localFavs = JSON.parse(localStorage.getItem("gf_favs") || "[]");
          if (Array.isArray(localFavs)) {
            setFavs(localFavs);
          }
        } catch {}
      });
  }, []);

  const toggleFav = async (id) => {
    if (requireSignedIn("save favorite stations")) return;
    const isFav = favs.includes(id);
    const n = isFav ? favs.filter((f) => f !== id) : [...favs, id];
    setFavs(n);
    localStorage.setItem("gf_favs", JSON.stringify(n));

    try {
      await fetch(`/api/favorites/${id}`, {
        method: "POST",
        credentials: "include",
      });
    } catch {}
  };

  useEffect(() => {
    if (settings.autoLocate) {
      locate();
    } else {
      load(14.5842, 121.1763);
    }
  }, []);

  const shown = useMemo(() => {
    const filtered = stations.filter((s) => {
      const qText = filter.toLowerCase();
      const matchesFilter = s.name.toLowerCase().includes(qText) || s.brand.toLowerCase().includes(qText);
      const matchesFav = !onlyFav || favs.includes(s.id);
      const matchesBrand =
        !brandFilter ||
        s.name.toLowerCase().includes(brandFilter.toLowerCase()) ||
        s.brand.toLowerCase().includes(brandFilter.toLowerCase());
      const matches24h = !only24h || (s.hours && s.hours.includes("24"));
      const matchesNearby = !onlyNearby || s.km <= 2;
      const matchesEv = !onlyEv || s.type === "ev";
      const matchesRadius = !settings.searchRadiusKm || s.km <= settings.searchRadiusKm;
      const matchesAmenity =
        !amenityFilter || (Array.isArray(stationAmenities[s.id]) && stationAmenities[s.id].includes(amenityFilter));
      return matchesFilter && matchesFav && matchesBrand && matches24h && matchesNearby && matchesEv && matchesRadius && matchesAmenity;
    });

    if (sortBy === "cheapest_unleaded") {
      return [...filtered].sort((a, b) => {
        const pa = stationPrices[a.id]?.unleaded ?? Infinity;
        const pb = stationPrices[b.id]?.unleaded ?? Infinity;
        return pa !== pb ? pa - pb : a.km - b.km;
      });
    }
    if (sortBy === "cheapest_diesel") {
      return [...filtered].sort((a, b) => {
        const pa = stationPrices[a.id]?.diesel ?? Infinity;
        const pb = stationPrices[b.id]?.diesel ?? Infinity;
        return pa !== pb ? pa - pb : a.km - b.km;
      });
    }
    if (sortBy === "highest_rated") {
      return [...filtered].sort((a, b) => {
        const ra = stationRatings[a.id]?.avg ?? 0;
        const rb = stationRatings[b.id]?.avg ?? 0;
        return rb !== ra ? rb - ra : a.km - b.km;
      });
    }
    return [...filtered].sort((a, b) => a.km - b.km);
  }, [stations, filter, onlyFav, favs, brandFilter, only24h, onlyNearby, onlyEv, settings.searchRadiusKm, amenityFilter, stationAmenities, sortBy, stationPrices, stationRatings]);

  const initials = (user.name || "U")
    .split(" ")
    .map((w) => w[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  if (isAdmin && showAdminDashboard) {
    return (
      <AdminDashboard
        user={user}
        advisory={fuelAdvisory}
        announcement={siteAnnouncement}
        onAdvisoryUpdated={(next) => {
          setFuelAdvisory(next);
          setShowFuelAdvisory(true);
        }}
        onAnnouncementUpdated={(next) => {
          setSiteAnnouncement(next);
          setDismissedAnnouncement(false);
        }}
        onBackToMap={() => setShowAdminDashboard(false)}
        onLogout={onLogout}
      />
    );
  }

  return (
    <div className={`kp-dashboard-layout ${hasEntered ? "kp-entered" : "kp-entering"} ${settings.largeText ? "kp-large-text" : ""}`}>
      {/* 1. Desktop Header (64px high, Logo left column, Navigation starting at x ≈ 445px) */}
      <header className="kp-header">
        <div className="kp-header-brand-wrap">
          <div className="kp-brand-logo">
            <IconGas size={30} className="kp-brand-icon" />
            <span className="kp-brand-title">
              Karga<span className="kp-brand-accent">PH</span>
            </span>
          </div>
        </div>

        <nav className="kp-header-nav" aria-label="Main Navigation">
          <button
            className={`kp-nav-link ${navTab === "find" && !onlyFav ? "active" : ""}`}
            onClick={() => {
              setNavTab("find");
              setOnlyFav(false);
            }}
          >
            <IconSearch size={16} />
            <span>Find fuel</span>
            <div className="kp-nav-indicator" />
          </button>

          <button
            className={`kp-nav-link ${navTab === "favs" || onlyFav ? "active" : ""}`}
            onClick={() => {
              if (requireSignedIn("view your favorite stations")) return;
              setNavTab("favs");
              setOnlyFav(true);
            }}
          >
            <IconStar size={16} filled={onlyFav} />
            <span>Favorites</span>
            <div className="kp-nav-indicator" />
          </button>

          <button
            className={`kp-nav-link ${profileOpen ? "active" : ""}`}
            onClick={() => {
              if (requireSignedIn("view your Driver Profile")) return;
              setAccountMenuOpen(false);
              setProfileOpen(true);
            }}
          >
            <IconUser size={16} />
            <span>Profile</span>
            {maintenanceAlerts.length > 0 && <span className="kp-nav-alert-dot" title="Maintenance or LTO reminder due" />}
            <div className="kp-nav-indicator" />
          </button>

          <button
            className={`kp-nav-link ${hubTab === "settings" ? "active" : ""}`}
            onClick={() => {
              if (requireSignedIn("manage Settings & Security")) return;
              setAccountMenuOpen(false);
              setHubTab("settings");
            }}
          >
            <IconSettings size={16} />
            <span>Settings</span>
            <div className="kp-nav-indicator" />
          </button>

          <button
            className={`kp-nav-link ${hubTab === "support" ? "active" : ""}`}
            onClick={() => {
              if (requireSignedIn("submit a Help & Support report")) return;
              setAccountMenuOpen(false);
              setHubTab("support");
            }}
          >
            <IconHelpCircle size={16} />
            <span>Help</span>
            <div className="kp-nav-indicator" />
          </button>

          {isAdmin && (
            <button
              className="kp-nav-link kp-nav-admin-link"
              onClick={() => {
                setAccountMenuOpen(false);
                setShowAdminDashboard(true);
              }}
              title="Open KargaPH Admin Dashboard"
            >
              <IconShieldCheck size={16} />
              <span>Admin</span>
              <div className="kp-nav-indicator" />
            </button>
          )}
        </nav>

        <div className="kp-header-right">
          {/* Notification Bell Center */}
          <div className="kp-notif-wrap" ref={notifMenuRef}>
            <button
              type="button"
              className={`kp-notif-btn ${notifOpen ? "active" : ""}`}
              onClick={() => {
                setNotifOpen(!notifOpen);
                setAccountMenuOpen(false);
              }}
              aria-expanded={notifOpen}
              aria-label="Notifications"
              title="Notifications"
            >
              <IconBell size={18} />
              {unreadNotifCount > 0 && (
                <span className="kp-notif-badge">{unreadNotifCount > 9 ? "9+" : unreadNotifCount}</span>
              )}
            </button>

            {notifOpen && (
              <div className="kp-notif-dropdown" role="region" aria-label="Notifications list">
                <div className="kp-notif-header">
                  <strong>Notifications</strong>
                  {unreadNotifCount > 0 && (
                    <button type="button" className="kp-notif-mark-btn" onClick={markAllNotifsRead}>
                      Mark all read
                    </button>
                  )}
                </div>

                {notifications.length === 0 ? (
                  <div className="kp-notif-empty">You&apos;re all caught up!</div>
                ) : (
                  <div className="kp-notif-list">
                    {notifications.map((n) => {
                      const isUnread = !readNotifIds.includes(n.id);
                      return (
                        <button
                          key={n.id}
                          type="button"
                          className={`kp-notif-item ${isUnread ? "unread" : ""}`}
                          onClick={() => handleClickNotification(n)}
                        >
                          <div className="kp-notif-item-top">
                            <span className="kp-notif-item-title">{n.title}</span>
                            <span className={`kp-notif-tag ${n.type}`}>{n.tag}</span>
                          </div>
                          <p className="kp-notif-item-body">{n.body}</p>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>

          {isGuest ? (
            <button
              type="button"
              className="kp-guest-signin-pill"
              onClick={() => onRequireAuth?.()}
              title="Sign in to save favorites, report fuel prices, and sync your vehicle profile"
            >
              Sign In
            </button>
          ) : (
            <>
              <div className="kp-account-menu-wrap" ref={accountMenuRef}>
              <button
                className="kp-user-profile-trigger"
                onClick={() => setAccountMenuOpen(!accountMenuOpen)}
                aria-expanded={accountMenuOpen}
                aria-label="User account menu"
              >
                <UserAvatar user={user} size={34} />
                <span className="kp-account-label">{user.name?.split(" ")[0] || "My account"}</span>
                <IconChevronDown size={14} className="kp-chevron" />
              </button>

              {accountMenuOpen && (
                <div className="kp-account-dropdown">
                  <div className="kp-account-info-header">
                    <div className="kp-dropdown-name">{user.name}</div>
                  {user.email && <div className="kp-dropdown-email">{user.email}</div>}
                </div>

                <div className="kp-dropdown-divider" />

                {isAdmin && (
                  <button
                    className="kp-dropdown-item kp-dropdown-admin-item"
                    onClick={() => {
                      setAccountMenuOpen(false);
                      setShowAdminDashboard(true);
                    }}
                  >
                    <IconShieldCheck size={15} />
                    <span>Admin Dashboard</span>
                  </button>
                )}

                <button
                  className="kp-dropdown-item"
                  onClick={() => {
                    setAccountMenuOpen(false);
                    setShowDeleteConfirm(false);
                    setProfileOpen(true);
                  }}
                >
                  <IconUser size={15} />
                  <span>My Profile & Avatar</span>
                </button>

                <button
                  className="kp-dropdown-item"
                  onClick={() => {
                    setAccountMenuOpen(false);
                    setShowDeleteConfirm(false);
                    setHubTab("settings");
                  }}
                >
                  <IconSettings size={15} />
                  <span>Settings</span>
                </button>

                <button
                  className="kp-dropdown-item"
                  onClick={() => {
                    setAccountMenuOpen(false);
                    setShowDeleteConfirm(false);
                    setHubTab("security");
                  }}
                >
                  <IconShieldCheck size={15} />
                  <span>Security</span>
                </button>

                <button
                  className="kp-dropdown-item"
                  onClick={() => {
                    setAccountMenuOpen(false);
                    setShowDeleteConfirm(false);
                    setHubTab("support");
                  }}
                >
                  <IconHelpCircle size={15} />
                  <span>Help & Support</span>
                </button>

                <div className="kp-dropdown-divider" />

                {showDeleteConfirm ? (
                  <div className="kp-delete-confirm-box">
                    <p className="kp-delete-warning">Permanently delete account?</p>
                    <div className="kp-delete-actions">
                      <button
                        className="kp-delete-confirm-btn"
                        onClick={deleteAccount}
                        disabled={deletingMe}
                      >
                        {deletingMe ? "Deleting..." : "Yes, Delete"}
                      </button>
                      <button
                        className="kp-delete-cancel-btn"
                        onClick={() => setShowDeleteConfirm(false)}
                        disabled={deletingMe}
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                ) : (
                  <button
                    className="kp-dropdown-item kp-danger-item"
                    onClick={() => setShowDeleteConfirm(true)}
                  >
                    <IconTrash size={15} />
                    <span>Delete Account</span>
                  </button>
                )}
              </div>
            )}
          </div>

          <button className="kp-logout-btn" onClick={onLogout} title="Logout of KargaPH">
            <IconLogout size={16} />
            <span>Logout</span>
          </button>
            </>
          )}
        </div>
      </header>

      {/* Main Content (Horizontal padding 28px, 12px gaps) */}
      <div className="kp-main-content">
        {loginAlert && (
          <div className={`kp-login-alert-banner ${loginAlert.sent ? "sent" : "info"}`} role="status">
            <div className="kp-login-alert-text">
              <strong>Google Sign-In Notification:</strong>{" "}
              {loginAlert.sent
                ? `A sign-in security alert was sent to ${loginAlert.email}.`
                : `Welcome! Signed in with Google as ${loginAlert.email}.`}
            </div>
            <button
              type="button"
              className="kp-login-alert-close"
              onClick={() => setLoginAlert(null)}
              aria-label="Dismiss notification"
            >
              <IconX size={15} />
            </button>
          </div>
        )}

        {/* 2. Scenic Hero Banner (172px high, 54px headline, 22px subtitle, scenery on right) */}
        <section className="kp-hero-banner">
          <div className="kp-hero-text-content">
            <h1 className="kp-hero-heading">
              <span className="kp-heading-white">Hanap gas.</span>
              <br />
              <span className="kp-heading-amber">Tuloy ang biyahe.</span>
            </h1>
            <p className="kp-hero-subtext">Find your next fuel stop with KargaPH.</p>
          </div>
        </section>

        {/* Admin Site-Wide Broadcast Announcement */}
        {siteAnnouncement?.enabled && !dismissedAnnouncement && (siteAnnouncement.title || siteAnnouncement.message) && (
          <div className={`kp-broadcast-banner ${siteAnnouncement.level || "info"}`} role="status">
            <div className="kp-broadcast-text">
              {siteAnnouncement.title && <strong>{siteAnnouncement.title}: </strong>}
              <span>{siteAnnouncement.message}</span>
            </div>
            <button
              type="button"
              className="kp-login-alert-close"
              onClick={() => setDismissedAnnouncement(true)}
              aria-label="Dismiss announcement"
            >
              <IconX size={14} />
            </button>
          </div>
        )}

        {/* Weekly PH Tuesday Fuel Price Trend & Rollback Advisory */}
        {showFuelAdvisory && (
          <div className="kp-fuel-advisory-bar" role="status">
            <div className="kp-advisory-content">
              <span className="kp-advisory-badge">PH Tuesday Fuel Advisory</span>
              <span className={`kp-advisory-pill ${fuelAdvisory.gasolineDelta?.startsWith("-") ? "down" : "up"}`}>
                Gasoline {fuelAdvisory.gasolineDelta}
              </span>
              <span className={`kp-advisory-pill ${fuelAdvisory.dieselDelta?.startsWith("-") ? "down" : "up"}`}>
                Diesel {fuelAdvisory.dieselDelta}
              </span>
              <span className={`kp-advisory-pill ${fuelAdvisory.keroseneDelta?.startsWith("-") ? "down" : "up"}`}>
                Kerosene {fuelAdvisory.keroseneDelta}
              </span>
              {fuelAdvisory.note && <span className="kp-advisory-note">{fuelAdvisory.note}</span>}
            </div>
            <button
              type="button"
              className="kp-login-alert-close"
              onClick={() => setShowFuelAdvisory(false)}
              aria-label="Dismiss fuel price advisory"
            >
              <IconX size={14} />
            </button>
          </div>
        )}

        {/* Vehicle Maintenance & LTO Reminder Banner */}
        {maintenanceAlerts.length > 0 && (
          <div className="kp-maint-alert-bar" role="alert">
            <div className="kp-maint-alert-text">
              <strong>Maintenance & LTO Reminder:</strong> {maintenanceAlerts.join(" · ")}
            </div>
            <button
              type="button"
              className="kp-maint-alert-btn"
              onClick={() => setProfileOpen(true)}
            >
              Update in Profile
            </button>
          </div>
        )}

        {/* 3. Search Panel & Quick Driver Tools */}
        <section className="kp-search-panel">
          <div className="kp-search-row-primary">
            <form className="kp-city-search-form" onSubmit={search}>
              <div className="kp-input-field kp-city-field">
                <IconSearch size={17} className="kp-field-icon" />
                <input
                  type="text"
                  placeholder="Search PH city or highway (e.g. Tagaytay, Makati, NLEX)..."
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  aria-label="Search Philippine city or highway"
                />
              </div>
              <button type="submit" className="kp-btn-city-go" disabled={loading || !q.trim()}>
                Go
              </button>
            </form>

            <div className="kp-input-field kp-filter-field">
              <IconGas size={18} className="kp-field-icon" />
              <input
                type="text"
                placeholder="Filter stations by name..."
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
                aria-label="Filter gas stations by name"
              />
            </div>

            <button
              type="button"
              className={`kp-btn-filter-favs ${onlyFav ? "active" : ""}`}
              onClick={() => {
                if (requireSignedIn("view your favorite stations")) return;
                setOnlyFav(!onlyFav);
                if (!onlyFav) setNavTab("favs");
                else setNavTab("find");
              }}
            >
              <IconStar size={16} filled={onlyFav} />
              <span>Favorites</span>
            </button>

            <button
              type="button"
              className="kp-btn-outline-location"
              onClick={locate}
              disabled={loading}
              title="Use current GPS location"
            >
              <IconLocate size={16} />
              <span>Use my location</span>
            </button>

            <button
              type="button"
              className="kp-btn-square-refresh"
              onClick={() => load(...(me || center))}
              disabled={loading}
              title="Refresh nearby stations"
              aria-label="Refresh stations"
            >
              <IconRefresh size={16} className={loading ? "kp-spin" : ""} />
            </button>
          </div>

          <div className="kp-quick-bar">
            <div className="kp-chip-scroll" role="group" aria-label="Quick brand and station filters">
              <button
                type="button"
                className={`kp-filter-chip ${!brandFilter && !only24h && !onlyNearby && !onlyEv ? "active" : ""}`}
                onClick={() => {
                  setBrandFilter("");
                  setAmenityFilter("");
                  setOnly24h(false);
                  setOnlyNearby(false);
                  setOnlyEv(false);
                }}
              >
                All
              </button>
              <button
                type="button"
                className={`kp-filter-chip kp-chip-ev ${onlyEv ? "active" : ""}`}
                onClick={() => {
                  setOnlyEv(!onlyEv);
                  if (!onlyEv) setBrandFilter("");
                }}
                title="Show Electric Vehicle (EV) Charging Stations"
              >
                <IconBolt size={13} />
                <span>EV Charging</span>
              </button>
              {BRAND_CHIPS.map((b) => (
                <button
                  key={b}
                  type="button"
                  className={`kp-filter-chip ${brandFilter === b ? "active" : ""}`}
                  onClick={() => setBrandFilter(brandFilter === b ? "" : b)}
                >
                  {b}
                </button>
              ))}
              <button
                type="button"
                className={`kp-filter-chip kp-chip-amenity ${only24h ? "active" : ""}`}
                onClick={() => setOnly24h(!only24h)}
              >
                24/7 Open
              </button>
              <button
                type="button"
                className={`kp-filter-chip kp-chip-amenity ${onlyNearby ? "active" : ""}`}
                onClick={() => setOnlyNearby(!onlyNearby)}
              >
                Near Me (&lt; 2 km)
              </button>
            </div>

            <div className="kp-driver-tools-group" ref={toolsMenuRef}>
              {!isInstalledPwa && (
                <button
                  type="button"
                  className="kp-tool-pill-btn kp-install-pwa-btn"
                  onClick={handleInstallPwa}
                  title="Install KargaPH on your iOS or Android home screen"
                >
                  <span>📲 Install App</span>
                </button>
              )}

              <div className="kp-tools-menu-wrap">
                <button
                  type="button"
                  className={`kp-tool-pill-btn ${toolsMenuOpen ? "active" : ""}`}
                  aria-expanded={toolsMenuOpen}
                  onClick={() => setToolsMenuOpen((o) => !o)}
                  title="Driver utilities and legal policies"
                >
                  <span>Driver Tools</span>
                  <IconChevronDown size={13} className="kp-chevron" />
                </button>

                {toolsMenuOpen && (
                  <div className="kp-tools-dropdown" role="menu">
                    <button
                      type="button"
                      className="kp-tools-item"
                      onClick={() => {
                        setToolsMenuOpen(false);
                        setEstimatorOpen(true);
                      }}
                    >
                      <IconCalculator size={15} />
                      <span>Trip Cost Estimator</span>
                    </button>
                    <button
                      type="button"
                      className="kp-tools-item"
                      onClick={() => {
                        setToolsMenuOpen(false);
                        if (requireSignedIn("use the Fuel Expense Log")) return;
                        setFuelLogOpen(true);
                      }}
                    >
                      <IconReceipt size={15} />
                      <span>Fuel Expense Log</span>
                      {fuelLogs.length > 0 && <span className="kp-tool-count">{fuelLogs.length}</span>}
                    </button>
                    <button
                      type="button"
                      className="kp-tools-item kp-tools-item-sos"
                      onClick={() => {
                        setToolsMenuOpen(false);
                        setRoadsideOpen(true);
                      }}
                    >
                      <IconShieldAlert size={15} />
                      <span>Roadside SOS &amp; Hotlines</span>
                    </button>
                    <div className="kp-dropdown-divider" />
                    <button
                      type="button"
                      className="kp-tools-item"
                      onClick={() => {
                        setToolsMenuOpen(false);
                        setLegalTab("privacy");
                      }}
                    >
                      <IconShieldCheck size={15} />
                      <span>Privacy Policy &amp; Terms</span>
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        </section>

        {/* 4. Main Workspace (418px Sidebar + 12px Gap + Flexible Map) */}
        <section className="kp-workspace-grid">
          {/* Station Sidebar (418px) */}
          <aside className="kp-station-sidebar">
            <div className="kp-sidebar-header">
              <div className="kp-sidebar-title-row">
                <h2 className="kp-sidebar-title">Nearby stations</h2>
                <span className="kp-count-badge">{shown.length}</span>
              </div>
              <div className="kp-sidebar-sub-row">
                <p className="kp-sidebar-area">Around {currentArea}</p>
                <select
                  className="kp-sort-select"
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value)}
                  aria-label="Sort gas stations"
                >
                  <option value="nearest">Sort: Nearest</option>
                  <option value="cheapest_unleaded">Sort: Cheapest Unleaded</option>
                  <option value="cheapest_diesel">Sort: Cheapest Diesel</option>
                  <option value="highest_rated">Sort: Highest Rated</option>
                </select>
              </div>
            </div>

            {msg && <div className="kp-status-alert">{msg}</div>}

            <div className="kp-station-list" role="list">
              {loading && stations.length === 0 && (
                <div className="kp-loading-state">
                  <IconRefresh size={20} className="kp-spin" />
                  <span>Finding nearby stations...</span>
                </div>
              )}

              {shown.map((s) => {
                const isSelected = sel?.id === s.id;
                const isFav = favs.includes(s.id);

                return (
                  <article
                    key={s.id}
                    className={`kp-station-card ${isSelected ? "selected" : ""}`}
                    onClick={() => {
                      setSel(s);
                      setCenter([s.lat, s.lon]);
                    }}
                    role="listitem"
                  >
                    <div className="kp-card-top">
                      <div className="kp-card-brand-group">
                        <div className={s.type === "ev" ? "kp-card-ev-badge" : "kp-card-pump-badge"}>
                          {s.type === "ev" ? <IconBolt size={16} /> : <IconGas size={16} />}
                        </div>
                        <h3 className="kp-card-station-name">{s.name}</h3>
                        {s.type === "ev" && (
                          <span className="kp-ev-pill">⚡ EV</span>
                        )}
                        {s.verified && (
                          <span className="kp-verified-badge" title="Verified by KargaPH Admin">✓ Verified</span>
                        )}
                        {stationRatings[s.id] && (
                          <span className="kp-card-rating-pill" title={`${stationRatings[s.id].count} rating(s)`}>
                            ★ {stationRatings[s.id].avg.toFixed(1)}
                          </span>
                        )}
                      </div>
                      <button
                        type="button"
                        className="kp-star-btn"
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleFav(s.id);
                        }}
                        aria-label={isFav ? "Remove favorite" : "Add favorite"}
                        title={isFav ? "Remove from favorites" : "Save to favorites"}
                      >
                        <IconStar size={18} filled={isFav} />
                      </button>
                    </div>

                    <div className="kp-card-info-row">
                      <IconMapPin size={14} className="kp-info-icon" />
                      <span className="kp-info-text">
                        {formatDist(s.km)} away · {s.addr}
                      </span>
                    </div>

                    <div className="kp-card-info-row">
                      <IconClock size={14} className="kp-info-icon" />
                      <span className="kp-info-text">{s.hours || "Hours not listed"}</span>
                    </div>

                    {s.type === "ev" && s.evInfo && (
                      <div className="kp-card-info-row kp-ev-info-row">
                        <IconBolt size={14} className="kp-ev-info-icon" />
                        <span className="kp-info-text">{s.evInfo}</span>
                      </div>
                    )}

                    {(stationPrices[s.id] || s.adminUnleaded || s.adminDiesel) && (() => {
                      const rp = stationPrices[s.id];
                      const updatedTs = rp?.updatedAt ? new Date(rp.updatedAt).getTime() : null;
                      const ageHours = updatedTs ? (Date.now() - updatedTs) / 3600000 : null;
                      const freshness = !rp
                        ? { cls: "fresh", label: "✓ Admin Verified" }
                        : ageHours !== null && ageHours <= 24
                        ? { cls: "fresh", label: "✓ Fresh" }
                        : ageHours !== null && ageHours <= 168
                        ? { cls: "recent", label: "Recent" }
                        : { cls: "stale", label: "May be outdated" };
                      const confirmCount = Number(rp?.confirmCount || 0);
                      const confirmedByMe = Array.isArray(rp?.confirmedBy) && rp.confirmedBy.includes(user.id || user.email);
                      return (
                        <div className="kp-card-price-strip" style={{ flexDirection: "column", alignItems: "stretch" }}>
                          <div className="kp-price-tags">
                            {(rp?.unleaded || s.adminUnleaded) && (
                              <span className="kp-price-tag">
                                91: ₱{(rp?.unleaded || s.adminUnleaded).toFixed(2)}
                              </span>
                            )}
                            {rp?.premium && (
                              <span className="kp-price-tag">95: ₱{rp.premium.toFixed(2)}</span>
                            )}
                            {(rp?.diesel || s.adminDiesel) && (
                              <span className="kp-price-tag">
                                Diesel: ₱{(rp?.diesel || s.adminDiesel).toFixed(2)}
                              </span>
                            )}
                          </div>
                          <div className="kp-price-meta-row">
                            <span style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
                              <span className={`kp-fresh-badge ${freshness.cls}`}>{freshness.label}</span>
                              <span>
                                {rp ? `Updated ${formatRelativeTime(rp.updatedAt)}` : "Verified rate"}
                              </span>
                            </span>
                            {rp && (
                              <button
                                type="button"
                                className={`kp-confirm-price-btn ${confirmedByMe ? "confirmed" : ""}`}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  if (requireSignedIn("confirm fuel prices")) return;
                                  const uid = user.id || user.email || "driver";
                                  const prevBy = Array.isArray(rp.confirmedBy) ? rp.confirmedBy : [];
                                  const already = prevBy.includes(uid);
                                  const nextBy = already ? prevBy.filter((x) => x !== uid) : [...prevBy, uid];
                                  const nextMap = {
                                    ...stationPrices,
                                    [s.id]: {
                                      ...rp,
                                      confirmedBy: nextBy,
                                      confirmCount: nextBy.length,
                                      updatedAt: already ? rp.updatedAt : new Date().toISOString(),
                                    },
                                  };
                                  setStationPrices(nextMap);
                                  try {
                                    localStorage.setItem("gf_station_prices", JSON.stringify(nextMap));
                                  } catch {}
                                }}
                                title="Confirm this price is still accurate at the pump"
                              >
                                {confirmedByMe ? "✓ Confirmed" : "✓ Confirm"}{confirmCount > 0 ? ` (${confirmCount})` : ""}
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })()}

                    {Array.isArray(stationAmenities[s.id]) && stationAmenities[s.id].length > 0 && (
                      <div className="kp-card-amenities-row">
                        {stationAmenities[s.id].map((aid) => {
                          const meta = STATION_AMENITIES.find((a) => a.id === aid);
                          return meta ? (
                            <span key={aid} className="kp-amenity-badge">{meta.short}</span>
                          ) : null;
                        })}
                      </div>
                    )}

                    <div className="kp-card-actions">
                      <button
                        type="button"
                        className="kp-btn-directions"
                        onClick={(e) => {
                          e.stopPropagation();
                          setSel(s);
                          setCenter([s.lat, s.lon]);
                          directions(s);
                        }}
                      >
                        <IconNavigation size={14} />
                        <span>Directions</span>
                      </button>

                      <button
                        type="button"
                        className="kp-btn-report-price"
                        onClick={(e) => {
                          e.stopPropagation();
                          if (requireSignedIn("report fuel prices")) return;
                          setPriceReportStation(s);
                        }}
                        title="Report or update fuel prices at this station"
                      >
                        <IconTag size={13} />
                        <span>{stationPrices[s.id] ? "Update ₱" : "Report ₱"}</span>
                      </button>

                      <button
                        type="button"
                        className="kp-btn-report-price"
                        onClick={(e) => {
                          e.stopPropagation();
                          if (requireSignedIn("rate stations and tag amenities")) return;
                          setAmenityModalStation(s);
                        }}
                        title="Tag station amenities and rate 1-5 stars"
                      >
                        <IconStar size={13} filled={Boolean(stationRatings[s.id])} />
                        <span>Amenities</span>
                      </button>

                      {isSelected && route && (
                        <button
                          type="button"
                          className="kp-btn-undo-directions"
                          onClick={(e) => {
                            e.stopPropagation();
                            removeNavigation();
                          }}
                          title="Remove navigation so you can see the map freely"
                        >
                          <IconX size={13} />
                          <span>Remove navigation</span>
                        </button>
                      )}


                      <a
                        href={
                          settings.externalMapApp === "waze"
                            ? `https://waze.com/ul?ll=${s.lat},${s.lon}&navigate=yes`
                            : `https://www.google.com/maps/dir/?api=1&destination=${s.lat},${s.lon}`
                        }
                        target="_blank"
                        rel="noreferrer"
                        className="kp-link-gmaps"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <span>{settings.externalMapApp === "waze" ? "Waze" : "Google Maps"}</span>
                        <IconExternalLink size={13} />
                      </a>
                    </div>
                  </article>
                );
              })}

              {!loading && shown.length === 0 && (
                <div className="kp-empty-state">
                  <IconGas size={28} />
                  <p>No stations matching criteria.</p>
                </div>
              )}
            </div>
          </aside>

          {/* Flexible Leaflet Map Container */}
          <div className="kp-map-column">
            {/* Dedicated "Plan your route" Top Panel (visible when route is active) */}
            {route && (
              <div className="kp-plan-route-panel">
                <div className="kp-plan-route-header">
                  <div className="kp-plan-route-header-left">
                    <IconRoute size={20} />
                    <h3 className="kp-plan-route-title">Plan your route</h3>
                  </div>
                  <div className="kp-plan-route-header-right">
                    <button
                      type="button"
                      className={`kp-voice-toggle-btn ${voiceEnabled ? "on" : ""}`}
                      onClick={toggleVoiceNav}
                      title={voiceEnabled ? "Voice navigation alerts enabled" : "Voice alerts muted"}
                      aria-pressed={voiceEnabled}
                    >
                      <span>{voiceEnabled ? "🔊 Voice On" : "🔇 Muted"}</span>
                    </button>
                    <button
                      type="button"
                      className="kp-btn-close-route-panel"
                      onClick={removeNavigation}
                      title="Remove navigation and see map freely"
                      aria-label="Remove navigation"
                    >
                      <IconX size={16} />
                    </button>
                  </div>
                </div>

                {locationStatus && (
                  <div className={`kp-location-status-banner ${locationStatus.type}`}>
                    <span className="kp-location-status-dot" />
                    <span>{locationStatus.message}</span>
                  </div>
                )}

                {/* Endpoints Row: Origin ➔ Destination */}
                <div className="kp-plan-route-endpoints">
                  <div className="kp-endpoint-box kp-endpoint-origin">
                    <span className="kp-origin-dot" />
                    <span className="kp-endpoint-text">Your location</span>
                  </div>

                  <div className="kp-endpoint-arrow">
                    <IconArrowRight size={16} />
                  </div>

                  <div className="kp-endpoint-box kp-endpoint-dest">
                    <span className="kp-dest-pump-badge">
                      <IconGas size={13} />
                    </span>
                    <span className="kp-endpoint-text">
                      {sel ? `${sel.name} · ${sel.addr}` : "Select a gasoline station"}
                    </span>
                    <span className="kp-endpoint-edit-icon" title="Select destination">
                      <IconPencil size={14} />
                    </span>
                  </div>
                </div>

                {/* Toolbar: 4 Vehicles, Metrics, Start Navigation & Remove Navigation */}
                <div className="kp-plan-route-actions-row">
                  <div className="kp-plan-vehicles-grid">
                    {VEHICLES.map((v) => {
                      const isActive = vehicleMode === v.id;
                      const VIcon = v.Icon;
                      return (
                        <button
                          key={v.id}
                          type="button"
                          className={`kp-plan-vehicle-btn ${isActive ? "active" : ""}`}
                          onClick={() => setVehicleMode(v.id)}
                          title={v.label}
                        >
                          <VIcon size={20} />
                          <span className="kp-plan-vehicle-label">{v.label}</span>
                        </button>
                      );
                    })}
                  </div>

                  <div className="kp-plan-metrics-group">
                    <div className="kp-plan-metric">
                      <div className="kp-metric-value">
                        {formatDist(currentNavStats?.km || (sel?.km ?? 1.5))}
                      </div>
                      <div className="kp-metric-label">Route distance</div>
                    </div>

                    <div className="kp-plan-metric">
                      <div className="kp-metric-value">
                        ~{currentNavStats?.min || (sel ? Math.round((sel.km / 28) * 60) : 3)} min
                      </div>
                      <div className="kp-metric-label">Estimated time</div>
                    </div>

                    {routeFuelEstimate && routeFuelEstimate.liters > 0 && (
                      <div className="kp-plan-metric">
                        <div className="kp-metric-value kp-amber-text">
                          ₱{routeFuelEstimate.cost}
                        </div>
                        <div className="kp-metric-label">Est. fuel ({routeFuelEstimate.liters} L)</div>
                      </div>
                    )}
                  </div>

                  <div className="kp-plan-nav-buttons-group">
                    <button
                      type="button"
                      className={`kp-btn-start-navigation ${isNavigating ? "driving" : ""}`}
                      onClick={toggleNavigation}
                    >
                      <IconNavigation size={16} />
                      <span>{isNavigating ? "Stop navigation" : "Start navigation"}</span>
                    </button>

                    <button
                      type="button"
                      className="kp-btn-remove-nav"
                      onClick={removeNavigation}
                      title="Remove navigation so you can see the map freely"
                    >
                      <IconX size={15} />
                      <span>Remove navigation</span>
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Map Wrapper with MapContainer */}
            <div className="kp-map-wrapper">
              <div className="kp-map-top-bar">
                <div className="kp-map-route-indicator-wrap">
                  {route && (
                    <button
                      type="button"
                      className="kp-btn-map-remove-nav"
                      onClick={removeNavigation}
                      title="Remove navigation to see map freely"
                    >
                      <IconX size={13} />
                      <span>Remove navigation</span>
                    </button>
                  )}
                  <span className="kp-estimated-route-label">
                    {route ? "Estimated route" : "Free map view"}
                  </span>
                </div>
                <div className="kp-map-layer-selector">
                  <button
                    type="button"
                    className={`kp-layer-btn ${mapLayerKey === "googleRoads" ? "active" : ""}`}
                    onClick={() => setMapLayerKey("googleRoads")}
                    title="Google Maps Roads"
                  >
                    Google Maps
                  </button>
                  <button
                    type="button"
                    className={`kp-layer-btn ${mapLayerKey === "googleHybrid" ? "active" : ""}`}
                    onClick={() => setMapLayerKey("googleHybrid")}
                    title="Google Satellite"
                  >
                    Satellite
                  </button>
                  <button
                    type="button"
                    className={`kp-layer-btn ${mapLayerKey === "osm" ? "active" : ""}`}
                    onClick={() => setMapLayerKey("osm")}
                    title="OpenStreetMap"
                  >
                    OSM
                  </button>
                </div>
              </div>

              {/* Arrival Celebration Card */}
              {hasArrived && sel && (
                <div className="waze-arrival-card">
                  <div className="waze-arrival-icon">🏁</div>
                  <div className="waze-arrival-body">
                    <h4 className="waze-arrival-title">You have arrived!</h4>
                    <p className="waze-arrival-desc">Reached {sel.name} · Safe refueling!</p>
                  </div>
                  <button
                    type="button"
                    className="waze-arrival-btn"
                    onClick={() => setHasArrived(false)}
                  >
                    Done
                  </button>
                </div>
              )}

              <MapContainer
                center={center}
                zoom={14}
                style={{ height: "100%", width: "100%" }}
                zoomControl={true}
              >
                {/* Google Maps / OSM basemap layer */}
                <TileLayer
                  key={mapLayerKey}
                  attribution={MAP_LAYERS[mapLayerKey].attribution}
                  url={MAP_LAYERS[mapLayerKey].url}
                  subdomains={MAP_LAYERS[mapLayerKey].subdomains}
                  maxZoom={MAP_LAYERS[mapLayerKey].maxZoom}
                />
                <MapController
                  center={center}
                  userCoords={me}
                  isNavigating={isNavigating}
                  isFollowing={isFollowing}
                  onUserPan={() => setIsFollowing(false)}
                />

                <RecenterControl
                  userCoords={me}
                  isNavigating={isNavigating}
                  isFollowing={isFollowing}
                  onRecenter={() => setIsFollowing(true)}
                />

                {(me || center) && (
                  <Marker
                    position={me || center}
                    icon={pin(wazeVehiclePinHtml(vehicleMode), "user-marker")}
                    zIndexOffset={2000}
                  />
                )}

                {/* Fixed Destination Pin at selected station */}
                {sel && (
                  <Marker
                    position={[sel.lat, sel.lon]}
                    icon={pin(sel.type === "ev" ? evPinSvg : gasPinSvg, "selected-marker destination-marker")}
                    zIndexOffset={1000}
                  />
                )}

                {/* Clustered markers for other stations */}
                <ClusteredMarkers
                  stations={shown.filter((s) => s.id !== sel?.id)}
                  sel={sel}
                  onSelectStation={(s) => {
                    setSel(s);
                    directions(s);
                  }}
                />

                {route && <Polyline positions={route.pts} color="#FFD000" weight={6} opacity={0.95} />}
              </MapContainer>
            </div>
          </div>
        </section>
      </div>

      {profileOpen && (
        <ProfileModal
          user={user}
          vehicles={VEHICLES}
          favoritesCount={favs.length}
          currentArea={currentArea}
          onSave={(updates) => {
            onUpdateUser?.(updates);
            if (updates.defaultVehicle) {
              setVehicleMode(updates.defaultVehicle);
            }
          }}
          onClose={() => setProfileOpen(false)}
        />
      )}

      {priceReportStation && (
        <PriceReportModal
          station={priceReportStation}
          existingReport={stationPrices[priceReportStation.id]}
          user={user}
          onSave={savePriceReport}
          onClose={() => setPriceReportStation(null)}
        />
      )}

      {estimatorOpen && (
        <TripEstimatorModal
          defaultDistance={currentNavStats?.km || sel?.km || 15}
          defaultVehicle={vehicleMode}
          defaultFuel={user.fuelType || "Unleaded (91)"}
          onClose={() => setEstimatorOpen(false)}
        />
      )}

      {fuelLogOpen && (
        <FuelLogModal
          logs={fuelLogs}
          defaultStation={sel?.name || ""}
          defaultFuel={user.fuelType || "Unleaded (91)"}
          onAddLog={addFuelLog}
          onDeleteLog={deleteFuelLog}
          onClose={() => setFuelLogOpen(false)}
        />
      )}

      {roadsideOpen && (
        <RoadsideModal
          coords={me || center}
          onClose={() => setRoadsideOpen(false)}
        />
      )}

      {amenityModalStation && (
        <StationAmenitiesModal
          station={amenityModalStation}
          existingAmenities={stationAmenities[amenityModalStation.id] || []}
          existingRating={stationRatings[amenityModalStation.id] || null}
          onSave={saveStationAmenitiesAndRating}
          onClose={() => setAmenityModalStation(null)}
        />
      )}

      {installModalOpen && (
        <InstallAppModal onClose={() => setInstallModalOpen(false)} />
      )}

      {hubTab && (
        <AccountHubModal
          initialTab={hubTab}
          user={user}
          currentArea={currentArea}
          settings={settings}
          onSaveSettings={saveSettings}
          onExportData={handleExportData}
          loginHistory={loginHistory}
          onLogoutAll={() => {
            setHubTab(null);
            onLogout();
          }}
          onClose={() => setHubTab(null)}
        />
      )}

      {legalTab && (
        <LegalModal
          tab={legalTab}
          onClose={() => setLegalTab(null)}
          onSwitchTab={(t) => setLegalTab(t)}
        />
      )}

      {guestPromptAction && (
        <div
          className="kp-modal-backdrop"
          onClick={() => setGuestPromptAction(null)}
          role="dialog"
          aria-modal="true"
          aria-label="Sign in required"
        >
          <div className="kp-guest-lock-modal" onClick={(e) => e.stopPropagation()}>
            <div className="kp-guest-lock-icon">
              <IconShieldCheck size={28} />
            </div>
            <h3 className="kp-guest-lock-title">Sign in required</h3>
            <p className="kp-guest-lock-msg">
              You need to sign in first to <strong>{guestPromptAction}</strong>. Create a free KargaPH account or continue with Google to unlock all driver features.
            </p>
            <div className="kp-guest-lock-actions">
              <button
                type="button"
                className="kp-guest-lock-primary"
                onClick={() => {
                  setGuestPromptAction(null);
                  onRequireAuth?.();
                }}
              >
                Sign In / Create Account
              </button>
              <button
                type="button"
                className="kp-guest-lock-secondary"
                onClick={() => setGuestPromptAction(null)}
              >
                Keep Browsing Map
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
