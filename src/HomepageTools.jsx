import { useState, useEffect } from "react";
import {
  IconX,
  IconCheck,
  IconGas,
  IconTrash,
  IconExternalLink,
  IconShieldAlert,
  IconCalculator,
  IconReceipt,
  IconTag,
  IconStar,
} from "./icons.jsx";

export const STATION_AMENITIES = [
  { id: "cr", label: "CR / Restroom", short: "CR" },
  { id: "air_water", label: "Air & Water", short: "Air & Water" },
  { id: "store", label: "Convenience Store (7-Eleven / Treats / Select)", short: "Store" },
  { id: "atm", label: "ATM", short: "ATM" },
  { id: "carwash", label: "Car Wash", short: "Car Wash" },
  { id: "ev", label: "EV Charging", short: "EV" },
];

export const LTO_MONTH_BY_DIGIT = {
  "1": { monthIdx: 0, name: "January" },
  "2": { monthIdx: 1, name: "February" },
  "3": { monthIdx: 2, name: "March" },
  "4": { monthIdx: 3, name: "April" },
  "5": { monthIdx: 4, name: "May" },
  "6": { monthIdx: 5, name: "June" },
  "7": { monthIdx: 6, name: "July" },
  "8": { monthIdx: 7, name: "August" },
  "9": { monthIdx: 8, name: "September" },
  "0": { monthIdx: 9, name: "October" },
};

export function getMaintenanceAlerts(user) {
  if (!user) return [];
  const alerts = [];
  const now = new Date();
  const currentMonth = now.getMonth();

  if (user.plateEnding && LTO_MONTH_BY_DIGIT[String(user.plateEnding)]) {
    const { monthIdx, name } = LTO_MONTH_BY_DIGIT[String(user.plateEnding)];
    if (monthIdx === currentMonth) {
      alerts.push(`LTO Registration due this month (${name}, Plate ending ${user.plateEnding})`);
    } else if ((currentMonth + 1) % 12 === monthIdx) {
      alerts.push(`LTO Registration due next month (${name}, Plate ending ${user.plateEnding})`);
    }
  }

  const checkDate = (dateStr, label) => {
    if (!dateStr) return;
    const target = new Date(`${dateStr}T00:00:00`);
    if (Number.isNaN(target.getTime())) return;
    const diffDays = Math.ceil((target.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
    if (diffDays < 0) {
      alerts.push(`${label} overdue by ${Math.abs(diffDays)} day${Math.abs(diffDays) === 1 ? "" : "s"}`);
    } else if (diffDays <= 14) {
      alerts.push(`${label} due in ${diffDays === 0 ? "today" : `${diffDays} day${diffDays === 1 ? "" : "s"}`}`);
    }
  };

  checkDate(user.nextOilChangeDate, "Oil Change");
  checkDate(user.nextPmsDate, "PMS Schedule");

  return alerts;
}

export function speakNavAlert(text, enabled = true, lang = "en-PH") {
  if (!enabled || !text || typeof window === "undefined" || !("speechSynthesis" in window)) return;
  try {
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = lang || "en-PH";
    utter.rate = 1.02;
    utter.pitch = 1.0;
    window.speechSynthesis.speak(utter);
  } catch {}
}

export const DEFAULT_FUEL_PRICES = {
  "Unleaded (91)": 58.9,
  "Premium (95)": 62.4,
  "Racing (97/100)": 68.5,
  Diesel: 55.2,
  "EV / Hybrid": 14.0,
};

// Typical Philippine road fuel efficiency (km per liter)
export const VEHICLE_KML = {
  motorcycle: 38,
  car: 12.5,
  jeep: 7.5,
  truck: 5.5,
};

export function estimateFuelCost(distanceKm, vehicleId, fuelType = "Unleaded (91)", customPricePerLiter) {
  const kml = VEHICLE_KML[vehicleId] ?? 12.5;
  if (!kml || !distanceKm || distanceKm <= 0) {
    return { liters: 0, cost: 0, pricePerLiter: 0 };
  }
  const pricePerLiter = customPricePerLiter ?? DEFAULT_FUEL_PRICES[fuelType] ?? 58.9;
  const liters = distanceKm / kml;
  const cost = liters * pricePerLiter;
  return {
    liters: Number(liters.toFixed(2)),
    cost: Math.round(cost),
    pricePerLiter,
  };
}

export function formatRelativeTime(ts) {
  if (!ts) return "";
  const diffMin = Math.max(0, Math.floor((Date.now() - ts) / 60000));
  if (diffMin < 1) return "Just now";
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  return `${diffDay}d ago`;
}

// 1. Community Fuel Price Report Modal
export function PriceReportModal({ station, existingReport, user, onSave, onClose }) {
  const [unleaded, setUnleaded] = useState(existingReport?.unleaded ?? "");
  const [premium, setPremium] = useState(existingReport?.premium ?? "");
  const [diesel, setDiesel] = useState(existingReport?.diesel ?? "");
  const [err, setErr] = useState("");

  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const handleSubmit = (e) => {
    e.preventDefault();
    const u = unleaded !== "" ? Number(unleaded) : null;
    const p = premium !== "" ? Number(premium) : null;
    const d = diesel !== "" ? Number(diesel) : null;

    if (!u && !p && !d) {
      setErr("Enter at least one fuel price per liter (₱).");
      return;
    }
    if ([u, p, d].some((v) => v !== null && (Number.isNaN(v) || v <= 0 || v > 300))) {
      setErr("Please enter valid Philippine fuel prices (e.g. 58.90).");
      return;
    }

    onSave(station.id, {
      unleaded: u ? Number(u.toFixed(2)) : existingReport?.unleaded ?? null,
      premium: p ? Number(p.toFixed(2)) : existingReport?.premium ?? null,
      diesel: d ? Number(d.toFixed(2)) : existingReport?.diesel ?? null,
      updatedBy: user?.name || "Driver",
      updatedAt: Date.now(),
    });
    onClose();
  };

  return (
    <div className="kp-profile-overlay" onClick={onClose} role="presentation">
      <div className="kp-profile-modal kp-tool-modal" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
        <div className="kp-profile-header">
          <div>
            <h2 className="kp-profile-title kp-tool-title">
              <IconTag size={18} /> Report Fuel Prices
            </h2>
            <p className="kp-profile-subtitle">{station.name} · {station.addr}</p>
          </div>
          <button type="button" className="kp-profile-close" onClick={onClose} aria-label="Close">
            <IconX size={18} />
          </button>
        </div>

        <form className="kp-profile-form" onSubmit={handleSubmit}>
          <div className="kp-tool-price-grid">
            <div className="kp-profile-field">
              <label htmlFor="pr-unleaded" className="kp-profile-label">Unleaded 91 (₱/L)</label>
              <input
                id="pr-unleaded"
                type="number"
                step="0.05"
                min="1"
                max="300"
                className="kp-profile-input"
                placeholder="e.g. 58.90"
                value={unleaded}
                onChange={(e) => { setUnleaded(e.target.value); setErr(""); }}
              />
            </div>
            <div className="kp-profile-field">
              <label htmlFor="pr-premium" className="kp-profile-label">Premium 95 (₱/L)</label>
              <input
                id="pr-premium"
                type="number"
                step="0.05"
                min="1"
                max="300"
                className="kp-profile-input"
                placeholder="e.g. 62.40"
                value={premium}
                onChange={(e) => { setPremium(e.target.value); setErr(""); }}
              />
            </div>
            <div className="kp-profile-field">
              <label htmlFor="pr-diesel" className="kp-profile-label">Diesel (₱/L)</label>
              <input
                id="pr-diesel"
                type="number"
                step="0.05"
                min="1"
                max="300"
                className="kp-profile-input"
                placeholder="e.g. 55.20"
                value={diesel}
                onChange={(e) => { setDiesel(e.target.value); setErr(""); }}
              />
            </div>
          </div>

          {err && <div className="kp-status-alert">{err}</div>}

          <div className="kp-profile-actions">
            <span className="kp-profile-hint">Shared with KargaPH drivers on this device.</span>
            <div className="kp-profile-action-btns">
              <button type="button" className="kp-profile-btn-cancel" onClick={onClose}>Cancel</button>
              <button type="submit" className="kp-profile-btn-save">Submit Prices</button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}

// 2. Fuel Cost & Trip Estimator Modal
export function TripEstimatorModal({ defaultDistance = 15, defaultVehicle = "car", defaultFuel = "Unleaded (91)", onClose }) {
  const [distance, setDistance] = useState(String(defaultDistance > 0 ? Number(defaultDistance.toFixed(1)) : 15));
  const [kml, setKml] = useState(String(VEHICLE_KML[defaultVehicle] || 12.5));
  const [pricePerLiter, setPricePerLiter] = useState(String(DEFAULT_FUEL_PRICES[defaultFuel] || 58.9));
  const [roundTrip, setRoundTrip] = useState(false);

  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const dNum = Math.max(0, Number(distance) || 0) * (roundTrip ? 2 : 1);
  const kmlNum = Math.max(0.1, Number(kml) || 12.5);
  const priceNum = Math.max(0, Number(pricePerLiter) || 0);
  const litersNeeded = dNum / kmlNum;
  const totalCost = litersNeeded * priceNum;

  const presets = [
    { label: "Motorcycle (38 km/L)", kml: 38 },
    { label: "Sedan / Car (12.5 km/L)", kml: 12.5 },
    { label: "SUV / Jeep (8 km/L)", kml: 8 },
    { label: "Truck (5.5 km/L)", kml: 5.5 },
  ];

  return (
    <div className="kp-profile-overlay" onClick={onClose} role="presentation">
      <div className="kp-profile-modal kp-tool-modal" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
        <div className="kp-profile-header">
          <div>
            <h2 className="kp-profile-title kp-tool-title">
              <IconCalculator size={18} /> Fuel Cost & Trip Estimator
            </h2>
            <p className="kp-profile-subtitle">Estimate fuel liters and peso budget before you hit the road</p>
          </div>
          <button type="button" className="kp-profile-close" onClick={onClose} aria-label="Close">
            <IconX size={18} />
          </button>
        </div>

        <div className="kp-estimator-result-card">
          <div className="kp-estimator-stat">
            <span className="kp-estimator-stat-label">Estimated Cost</span>
            <span className="kp-estimator-stat-value kp-amber-text">₱{totalCost.toLocaleString("en-PH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
          </div>
          <div className="kp-estimator-stat">
            <span className="kp-estimator-stat-label">Fuel Needed</span>
            <span className="kp-estimator-stat-value">{litersNeeded.toFixed(2)} L</span>
          </div>
          <div className="kp-estimator-stat">
            <span className="kp-estimator-stat-label">Total Distance</span>
            <span className="kp-estimator-stat-value">{dNum.toFixed(1)} km</span>
          </div>
        </div>

        <div className="kp-profile-form">
          <div className="kp-profile-section">
            <label className="kp-profile-label">Quick Vehicle Efficiency Preset</label>
            <div className="kp-profile-vehicle-row">
              {presets.map((p) => (
                <button
                  key={p.label}
                  type="button"
                  className={`kp-profile-vehicle-chip ${Number(kml) === p.kml ? "active" : ""}`}
                  onClick={() => setKml(String(p.kml))}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          <div className="kp-tool-price-grid">
            <div className="kp-profile-field">
              <label htmlFor="est-dist" className="kp-profile-label">Distance (km)</label>
              <input
                id="est-dist"
                type="number"
                step="0.5"
                min="0"
                className="kp-profile-input"
                value={distance}
                onChange={(e) => setDistance(e.target.value)}
              />
            </div>
            <div className="kp-profile-field">
              <label htmlFor="est-kml" className="kp-profile-label">Efficiency (km/L)</label>
              <input
                id="est-kml"
                type="number"
                step="0.5"
                min="1"
                className="kp-profile-input"
                value={kml}
                onChange={(e) => setKml(e.target.value)}
              />
            </div>
            <div className="kp-profile-field">
              <label htmlFor="est-price" className="kp-profile-label">Fuel Price (₱/L)</label>
              <input
                id="est-price"
                type="number"
                step="0.1"
                min="1"
                className="kp-profile-input"
                value={pricePerLiter}
                onChange={(e) => setPricePerLiter(e.target.value)}
              />
            </div>
          </div>

          <label className="kp-roundtrip-toggle">
            <input
              type="checkbox"
              checked={roundTrip}
              onChange={(e) => setRoundTrip(e.target.checked)}
            />
            <span>Calculate as Round Trip (2× distance)</span>
          </label>

          <div className="kp-profile-actions">
            <span className="kp-profile-hint">Tip: Select any station route to pre-fill its distance.</span>
            <button type="button" className="kp-profile-btn-save" onClick={onClose}>Done</button>
          </div>
        </div>
      </div>
    </div>
  );
}

// 3. Fuel Expense & Refuel Log Modal
export function FuelLogModal({ logs, defaultStation = "", defaultFuel = "Unleaded (91)", onAddLog, onDeleteLog, onClose }) {
  const [stationName, setStationName] = useState(defaultStation);
  const [fuelType, setFuelType] = useState(defaultFuel);
  const [amount, setAmount] = useState("");
  const [liters, setLiters] = useState("");
  const [odometer, setOdometer] = useState("");
  const [err, setErr] = useState("");

  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const now = new Date();
  const thisMonthLogs = logs.filter((l) => {
    const d = new Date(l.date);
    return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
  });
  const monthSpend = thisMonthLogs.reduce((sum, l) => sum + (Number(l.amount) || 0), 0);
  const monthLiters = thisMonthLogs.reduce((sum, l) => sum + (Number(l.liters) || 0), 0);

  const handleSubmit = (e) => {
    e.preventDefault();
    const amt = Number(amount);
    const ltr = Number(liters);
    if (!amt || amt <= 0) {
      setErr("Please enter the total amount paid (₱).");
      return;
    }
    onAddLog({
      id: `log-${Date.now()}`,
      station: stationName.trim() || "Gas Station",
      fuelType,
      amount: Number(amt.toFixed(2)),
      liters: ltr > 0 ? Number(ltr.toFixed(2)) : Number((amt / (DEFAULT_FUEL_PRICES[fuelType] || 58.9)).toFixed(2)),
      odometer: odometer.trim(),
      date: new Date().toISOString(),
    });
    setAmount("");
    setLiters("");
    setOdometer("");
    setErr("");
  };

  return (
    <div className="kp-profile-overlay" onClick={onClose} role="presentation">
      <div className="kp-profile-modal" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
        <div className="kp-profile-header">
          <div>
            <h2 className="kp-profile-title kp-tool-title">
              <IconReceipt size={18} /> Fuel Expense & Refuel Log
            </h2>
            <p className="kp-profile-subtitle">Track your refuels, liters, and monthly fuel budget</p>
          </div>
          <button type="button" className="kp-profile-close" onClick={onClose} aria-label="Close">
            <IconX size={18} />
          </button>
        </div>

        <div className="kp-estimator-result-card">
          <div className="kp-estimator-stat">
            <span className="kp-estimator-stat-label">This Month</span>
            <span className="kp-estimator-stat-value kp-amber-text">₱{monthSpend.toLocaleString("en-PH", { maximumFractionDigits: 0 })}</span>
          </div>
          <div className="kp-estimator-stat">
            <span className="kp-estimator-stat-label">Liters Logged</span>
            <span className="kp-estimator-stat-value">{monthLiters.toFixed(1)} L</span>
          </div>
          <div className="kp-estimator-stat">
            <span className="kp-estimator-stat-label">Total Entries</span>
            <span className="kp-estimator-stat-value">{logs.length}</span>
          </div>
        </div>

        <form className="kp-profile-form" onSubmit={handleSubmit}>
          <div className="kp-profile-fields-grid">
            <div className="kp-profile-field">
              <label htmlFor="fl-station" className="kp-profile-label">Station</label>
              <input
                id="fl-station"
                type="text"
                className="kp-profile-input"
                placeholder="e.g. Petron Antipolo"
                value={stationName}
                onChange={(e) => setStationName(e.target.value)}
              />
            </div>
            <div className="kp-profile-field">
              <label htmlFor="fl-fuel" className="kp-profile-label">Fuel Type</label>
              <select
                id="fl-fuel"
                className="kp-profile-input"
                value={fuelType}
                onChange={(e) => setFuelType(e.target.value)}
              >
                {Object.keys(DEFAULT_FUEL_PRICES).map((f) => (
                  <option key={f} value={f}>{f}</option>
                ))}
              </select>
            </div>
            <div className="kp-profile-field">
              <label htmlFor="fl-amount" className="kp-profile-label">Amount Paid (₱)</label>
              <input
                id="fl-amount"
                type="number"
                step="1"
                min="1"
                className="kp-profile-input"
                placeholder="e.g. 1000"
                value={amount}
                onChange={(e) => { setAmount(e.target.value); setErr(""); }}
              />
            </div>
            <div className="kp-profile-field">
              <label htmlFor="fl-liters" className="kp-profile-label">Liters (optional)</label>
              <input
                id="fl-liters"
                type="number"
                step="0.1"
                min="0"
                className="kp-profile-input"
                placeholder="Auto-calculated if blank"
                value={liters}
                onChange={(e) => setLiters(e.target.value)}
              />
            </div>
          </div>

          <div className="kp-log-submit-row">
            <input
              type="text"
              className="kp-profile-input"
              placeholder="Odometer / Note (optional, e.g. 24,500 km)"
              value={odometer}
              onChange={(e) => setOdometer(e.target.value)}
            />
            <button type="submit" className="kp-profile-btn-save kp-log-add-btn">
              <IconCheck size={15} /> Log Refuel
            </button>
          </div>

          {err && <div className="kp-status-alert">{err}</div>}
        </form>

        <div className="kp-fuel-log-list">
          {logs.length === 0 ? (
            <div className="kp-fuel-log-empty">
              <IconGas size={22} />
              <span>No refuel logs yet. Add your first fill-up above!</span>
            </div>
          ) : (
            logs.map((item) => (
              <div key={item.id} className="kp-fuel-log-item">
                <div className="kp-fuel-log-main">
                  <div className="kp-fuel-log-station">{item.station}</div>
                  <div className="kp-fuel-log-meta">
                    <span>{item.fuelType}</span>
                    <span>·</span>
                    <span>{item.liters} L</span>
                    {item.odometer && (
                      <>
                        <span>·</span>
                        <span>{item.odometer}</span>
                      </>
                    )}
                    <span>·</span>
                    <span>{new Date(item.date).toLocaleDateString("en-PH", { month: "short", day: "numeric" })}</span>
                  </div>
                </div>
                <div className="kp-fuel-log-right">
                  <span className="kp-fuel-log-amount">₱{Number(item.amount).toLocaleString("en-PH")}</span>
                  <button
                    type="button"
                    className="kp-fuel-log-del"
                    onClick={() => onDeleteLog(item.id)}
                    aria-label="Delete log"
                    title="Delete entry"
                  >
                    <IconTrash size={14} />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

// 4. Emergency & Roadside Assistance Modal (PH Hotlines + Nearby Vulcanizing)
const PH_HOTLINES = [
  { name: "National Emergency Hotline", number: "911", tel: "911", desc: "Police, Fire & Medical" },
  { name: "MMDA Traffic & Roadside", number: "136", tel: "136", desc: "Metro Manila towing & assistance" },
  { name: "NLEX / SCTEX Hotline", number: "(02) 1-35000", tel: "+632135000", desc: "North Luzon Expressway patrol" },
  { name: "SLEX / Skyway Hotline", number: "(02) 5318-8655", tel: "+63253188655", desc: "South Luzon Expressway assistance" },
  { name: "CALAX / CAVITEX Hotline", number: "(02) 1-35000", tel: "+632135000", desc: "Cavite–Laguna Expressway" },
  { name: "Philippine Red Cross", number: "143", tel: "143", desc: "24/7 Emergency ambulance" },
];

export function RoadsideModal({ coords, onClose }) {
  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const lat = coords?.[0] ?? 14.5842;
  const lon = coords?.[1] ?? 121.1763;

  return (
    <div className="kp-profile-overlay" onClick={onClose} role="presentation">
      <div className="kp-profile-modal kp-tool-modal" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
        <div className="kp-profile-header">
          <div>
            <h2 className="kp-profile-title kp-tool-title kp-sos-title">
              <IconShieldAlert size={19} /> Roadside & Emergency SOS
            </h2>
            <p className="kp-profile-subtitle">Quick Philippine highway hotlines & nearby repair shops</p>
          </div>
          <button type="button" className="kp-profile-close" onClick={onClose} aria-label="Close">
            <IconX size={18} />
          </button>
        </div>

        <div className="kp-sos-quick-actions">
          <a
            href={`https://www.google.com/maps/search/vulcanizing+shop/@${lat},${lon},15z`}
            target="_blank"
            rel="noreferrer"
            className="kp-sos-map-btn"
          >
            <span>Nearest Vulcanizing Shop</span>
            <IconExternalLink size={14} />
          </a>
          <a
            href={`https://www.google.com/maps/search/auto+repair+towing/@${lat},${lon},14z`}
            target="_blank"
            rel="noreferrer"
            className="kp-sos-map-btn"
          >
            <span>Auto Repair & Towing</span>
            <IconExternalLink size={14} />
          </a>
        </div>

        <div className="kp-hotline-list">
          {PH_HOTLINES.map((h) => (
            <div key={h.name} className="kp-hotline-item">
              <div className="kp-hotline-info">
                <span className="kp-hotline-name">{h.name}</span>
                <span className="kp-hotline-desc">{h.desc}</span>
              </div>
              <a href={`tel:${h.tel}`} className="kp-hotline-call-btn">
                Call {h.number}
              </a>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

// 5. Station Amenities & 1-5 Star Rating Modal
export function StationAmenitiesModal({
  station,
  existingAmenities = [],
  existingRating = null,
  onSave,
  onClose,
}) {
  const [selected, setSelected] = useState(existingAmenities);
  const [stars, setStars] = useState(existingRating?.userStars || 0);

  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const toggleAmenity = (id) => {
    setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    onSave(station.id, selected, stars);
    onClose();
  };

  return (
    <div className="kp-profile-overlay" onClick={onClose} role="presentation">
      <div className="kp-profile-modal kp-tool-modal" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
        <div className="kp-profile-header">
          <div>
            <h2 className="kp-profile-title kp-tool-title">
              <IconStar size={18} filled /> Amenities & Rating
            </h2>
            <p className="kp-profile-subtitle">{station.name} · {station.addr}</p>
          </div>
          <button type="button" className="kp-profile-close" onClick={onClose} aria-label="Close">
            <IconX size={18} />
          </button>
        </div>

        <form className="kp-profile-form" onSubmit={handleSubmit}>
          <div className="kp-profile-section">
            <label className="kp-profile-label">Rate this Station (1–5 Stars)</label>
            <div className="kp-star-rating-row" role="radiogroup" aria-label="Station star rating">
              {[1, 2, 3, 4, 5].map((n) => (
                <button
                  key={n}
                  type="button"
                  className={`kp-star-rate-btn ${n <= stars ? "active" : ""}`}
                  onClick={() => setStars(n)}
                  aria-label={`Rate ${n} out of 5 stars`}
                >
                  <IconStar size={24} filled={n <= stars} />
                </button>
              ))}
              {stars > 0 && <span className="kp-star-rate-label">{stars}.0 / 5.0</span>}
            </div>
          </div>

          <div className="kp-profile-section">
            <label className="kp-profile-label">Tag Available Amenities</label>
            <div className="kp-amenity-tag-grid">
              {STATION_AMENITIES.map((a) => {
                const active = selected.includes(a.id);
                return (
                  <button
                    key={a.id}
                    type="button"
                    className={`kp-amenity-toggle-chip ${active ? "active" : ""}`}
                    onClick={() => toggleAmenity(a.id)}
                    aria-pressed={active}
                  >
                    {active && <IconCheck size={13} />}
                    <span>{a.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="kp-profile-actions">
            <span className="kp-profile-hint">Helps other Filipino drivers pick the best stop.</span>
            <div className="kp-profile-action-btns">
              <button type="button" className="kp-profile-btn-cancel" onClick={onClose}>Cancel</button>
              <button type="submit" className="kp-profile-btn-save">Save Tags & Rating</button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}

// 6. Universal Mobile Install App Guide Modal (iOS Safari + Android Chrome/Browsers)
export function InstallAppModal({ onClose }) {
  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const ua = typeof navigator !== "undefined" ? navigator.userAgent || "" : "";
  const isIos = /iPhone|iPad|iPod/i.test(ua);
  const isInApp = /FBAN|FBAV|Instagram|Messenger|Line\//i.test(ua);

  return (
    <div className="kp-profile-overlay" onClick={onClose} role="presentation">
      <div className="kp-profile-modal kp-tool-modal" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
        <div className="kp-profile-header">
          <div>
            <h2 className="kp-profile-title">Install KargaPH App</h2>
            <p className="kp-profile-subtitle">
              Add KargaPH to your home screen for full-screen mobile app access
            </p>
          </div>
          <button type="button" className="kp-profile-close" onClick={onClose} aria-label="Close">
            <IconX size={18} />
          </button>
        </div>

        {isInApp && (
          <div className="kp-status-alert">
            You are viewing inside an in-app browser (Messenger / Facebook). Tap the menu and choose{" "}
            <strong>Open in {isIos ? "Safari" : "Chrome"}</strong> first to install.
          </div>
        )}

        <div className="kp-profile-form">
          {isIos ? (
            <div className="kp-install-steps">
              <div className="kp-install-step">
                <span className="kp-install-num">1</span>
                <span>
                  Open this page in <strong>Safari</strong> and tap the <strong>Share</strong> icon{" "}
                  (square with up arrow) at the bottom of your screen.
                </span>
              </div>
              <div className="kp-install-step">
                <span className="kp-install-num">2</span>
                <span>
                  Scroll down and tap <strong>Add to Home Screen</strong>.
                </span>
              </div>
              <div className="kp-install-step">
                <span className="kp-install-num">3</span>
                <span>
                  Tap <strong>Add</strong> in the top right — the <strong>KargaPH</strong> app icon will appear on your iPhone!
                </span>
              </div>
            </div>
          ) : (
            <div className="kp-install-steps">
              <div className="kp-install-step">
                <span className="kp-install-num">1</span>
                <span>
                  Tap the browser menu (<strong>⋮</strong> three dots at the top right of Chrome or Edge).
                </span>
              </div>
              <div className="kp-install-step">
                <span className="kp-install-num">2</span>
                <span>
                  Tap <strong>Install app</strong> or <strong>Add to Home screen</strong>.
                </span>
              </div>
              <div className="kp-install-step">
                <span className="kp-install-num">3</span>
                <span>
                  Tap <strong>Install</strong> — the <strong>KargaPH</strong> icon will appear on your home screen &amp; app drawer!
                </span>
              </div>
            </div>
          )}

          <div className="kp-profile-actions">
            <span className="kp-profile-hint">Works offline &amp; launches full-screen like a native app.</span>
            <button type="button" className="kp-profile-btn-save" onClick={onClose}>
              Got it
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
