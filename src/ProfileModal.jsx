import { useState, useEffect } from "react";
import {
  IconX,
  IconCheck,
  IconStar,
  IconMapPin,
  AvatarDriverMan,
  AvatarDriverWoman,
} from "./icons.jsx";
import { LTO_MONTH_BY_DIGIT } from "./HomepageTools.jsx";

const FUEL_TYPES = [
  "Unleaded (91)",
  "Premium (95)",
  "Racing (97/100)",
  "Diesel",
  "EV / Hybrid",
];

const PREFERRED_BRANDS = [
  "Any",
  "Petron",
  "Shell",
  "Caltex",
  "Cleanfuel",
  "Phoenix",
  "Seaoil",
  "Unioil",
];

export function UserAvatar({ user, size = 34, className = "" }) {
  const [imgFailed, setImgFailed] = useState(false);
  const avatarType = user?.avatarType || (user?.picture ? "photo" : "initials");
  const initials = (user?.name || "U")
    .split(" ")
    .filter(Boolean)
    .map((w) => w[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  useEffect(() => {
    setImgFailed(false);
  }, [user?.picture]);

  if (avatarType === "driver-man") {
    return <AvatarDriverMan size={size} className={`kp-driver-avatar-svg ${className}`} />;
  }
  if (avatarType === "driver-woman") {
    return <AvatarDriverWoman size={size} className={`kp-driver-avatar-svg ${className}`} />;
  }
  if (avatarType === "photo" && user?.picture && !imgFailed) {
    return (
      <img
        src={user.picture}
        alt={user.name || "Driver"}
        referrerPolicy="no-referrer"
        onError={() => setImgFailed(true)}
        className={`kp-user-avatar ${className}`}
        style={{ width: size, height: size }}
      />
    );
  }
  return (
    <div
      className={`kp-user-avatar kp-user-initials ${className}`}
      style={{ width: size, height: size, fontSize: Math.max(12, Math.round(size * 0.38)) }}
    >
      {initials}
    </div>
  );
}

export default function ProfileModal({
  user,
  vehicles,
  favoritesCount,
  currentArea,
  onSave,
  onClose,
}) {
  const [displayName, setDisplayName] = useState(user.name || "");
  const [avatarType, setAvatarType] = useState(
    user.avatarType || (user.picture ? "photo" : "driver-man")
  );
  const [defaultVehicle, setDefaultVehicle] = useState(user.defaultVehicle || "car");
  const [fuelType, setFuelType] = useState(user.fuelType || "Unleaded (91)");
  const [vehicleNickname, setVehicleNickname] = useState(user.vehicleNickname || "");
  const [preferredBrand, setPreferredBrand] = useState(user.preferredBrand || "Any");
  const [plateEnding, setPlateEnding] = useState(user.plateEnding || "");
  const [nextOilChangeDate, setNextOilChangeDate] = useState(user.nextOilChangeDate || "");
  const [nextOilChangeKm, setNextOilChangeKm] = useState(user.nextOilChangeKm || "");
  const [nextPmsDate, setNextPmsDate] = useState(user.nextPmsDate || "");
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  const previewUser = {
    ...user,
    name: displayName.trim() || user.name || "Driver",
    avatarType,
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    const cleanedName = displayName.trim() || user.name || "KargaPH Driver";
    onSave({
      name: cleanedName,
      avatarType,
      defaultVehicle,
      fuelType,
      vehicleNickname: vehicleNickname.trim(),
      preferredBrand,
      plateEnding,
      nextOilChangeDate,
      nextOilChangeKm: nextOilChangeKm.trim(),
      nextPmsDate,
    });
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 2000);
  };

  const avatarOptions = [
    {
      id: "driver-man",
      label: "Man Driver",
      render: <AvatarDriverMan size={48} />,
    },
    {
      id: "driver-woman",
      label: "Woman Driver",
      render: <AvatarDriverWoman size={48} />,
    },
    ...(user.picture
      ? [
          {
            id: "photo",
            label: "Google Photo",
            render: (
              <img
                src={user.picture}
                alt={user.name}
                referrerPolicy="no-referrer"
                className="kp-avatar-choice-img"
              />
            ),
          },
        ]
      : []),
    {
      id: "initials",
      label: "Initials",
      render: (
        <div className="kp-user-avatar kp-user-initials kp-avatar-choice-initials">
          {(previewUser.name || "U")
            .split(" ")
            .filter(Boolean)
            .map((w) => w[0])
            .join("")
            .slice(0, 2)
            .toUpperCase()}
        </div>
      ),
    },
  ];

  return (
    <div className="kp-profile-overlay" onClick={onClose} role="presentation">
      <div
        className="kp-profile-modal"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="kp-profile-title"
      >
        {/* Header */}
        <div className="kp-profile-header">
          <div>
            <h2 id="kp-profile-title" className="kp-profile-title">Driver Profile</h2>
            <p className="kp-profile-subtitle">View your account details & customize your KargaPH experience</p>
          </div>
          <button
            type="button"
            className="kp-profile-close"
            onClick={onClose}
            aria-label="Close profile"
          >
            <IconX size={18} />
          </button>
        </div>

        {/* Account Summary Card */}
        <div className="kp-profile-summary">
          <UserAvatar user={previewUser} size={64} />
          <div className="kp-profile-summary-info">
            <div className="kp-profile-summary-name-row">
              <span className="kp-profile-summary-name">{previewUser.name}</span>
              <span className="kp-profile-provider-badge">
                {user.provider === "google" ? "Google Account" : "KargaPH Account"}
              </span>
            </div>
            {user.email && <div className="kp-profile-summary-email">{user.email}</div>}
            <div className="kp-profile-summary-meta">
              <span>
                <IconStar size={13} filled /> {favoritesCount} Saved {favoritesCount === 1 ? "Station" : "Stations"}
              </span>
              <span>
                <IconMapPin size={13} /> {currentArea}
              </span>
            </div>
          </div>
        </div>

        {/* Customization Form */}
        <form className="kp-profile-form" onSubmit={handleSubmit}>
          {/* Avatar Picker */}
          <div className="kp-profile-section">
            <label className="kp-profile-label">Choose Driver Avatar</label>
            <div className="kp-avatar-grid">
              {avatarOptions.map((opt) => {
                const selected = avatarType === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    className={`kp-avatar-option ${selected ? "selected" : ""}`}
                    onClick={() => setAvatarType(opt.id)}
                    aria-pressed={selected}
                  >
                    <div className="kp-avatar-option-icon">{opt.render}</div>
                    <span className="kp-avatar-option-label">{opt.label}</span>
                    {selected && (
                      <span className="kp-avatar-check" aria-hidden="true">
                        <IconCheck size={11} />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Account Info & Preferences */}
          <div className="kp-profile-fields-grid">
            <div className="kp-profile-field">
              <label htmlFor="kp-prof-name" className="kp-profile-label">Display Name</label>
              <input
                id="kp-prof-name"
                type="text"
                className="kp-profile-input"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="Your driver name"
                maxLength={40}
              />
            </div>

            <div className="kp-profile-field">
              <label htmlFor="kp-prof-nick" className="kp-profile-label">Vehicle Name / Plate (Optional)</label>
              <input
                id="kp-prof-nick"
                type="text"
                className="kp-profile-input"
                value={vehicleNickname}
                onChange={(e) => setVehicleNickname(e.target.value)}
                placeholder="e.g. Honda Click, Vios"
                maxLength={32}
              />
            </div>

            <div className="kp-profile-field">
              <label htmlFor="kp-prof-fuel" className="kp-profile-label">Preferred Fuel</label>
              <select
                id="kp-prof-fuel"
                className="kp-profile-input"
                value={fuelType}
                onChange={(e) => setFuelType(e.target.value)}
              >
                {FUEL_TYPES.map((f) => (
                  <option key={f} value={f}>{f}</option>
                ))}
              </select>
            </div>

            <div className="kp-profile-field">
              <label htmlFor="kp-prof-brand" className="kp-profile-label">Favorite Gas Brand</label>
              <select
                id="kp-prof-brand"
                className="kp-profile-input"
                value={preferredBrand}
                onChange={(e) => setPreferredBrand(e.target.value)}
              >
                {PREFERRED_BRANDS.map((b) => (
                  <option key={b} value={b}>{b}</option>
                ))}
              </select>
            </div>
          </div>

          {/* Default Vehicle Selector */}
          <div className="kp-profile-section">
            <label className="kp-profile-label">Default Vehicle for Navigation</label>
            <div className="kp-profile-vehicle-row">
              {vehicles.map((v) => {
                const VIcon = v.Icon;
                const active = defaultVehicle === v.id;
                return (
                  <button
                    key={v.id}
                    type="button"
                    className={`kp-profile-vehicle-chip ${active ? "active" : ""}`}
                    onClick={() => setDefaultVehicle(v.id)}
                    aria-pressed={active}
                  >
                    <VIcon size={16} />
                    <span>{v.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Vehicle Maintenance & LTO Reminders */}
          <div className="kp-profile-maint-box">
            <div className="kp-profile-maint-header">
              <span className="kp-profile-label">Vehicle Maintenance & LTO Reminders</span>
              {plateEnding && LTO_MONTH_BY_DIGIT[plateEnding] && (
                <span className="kp-lto-month-pill">
                  LTO Renewal: {LTO_MONTH_BY_DIGIT[plateEnding].name}
                </span>
              )}
            </div>
            <div className="kp-profile-fields-grid">
              <div className="kp-profile-field">
                <label htmlFor="kp-prof-plate" className="kp-profile-label">Plate Ending Digit (LTO)</label>
                <select
                  id="kp-prof-plate"
                  className="kp-profile-input"
                  value={plateEnding}
                  onChange={(e) => setPlateEnding(e.target.value)}
                >
                  <option value="">Not set</option>
                  {["1", "2", "3", "4", "5", "6", "7", "8", "9", "0"].map((d) => (
                    <option key={d} value={d}>
                      Ends in {d} ({LTO_MONTH_BY_DIGIT[d].name})
                    </option>
                  ))}
                </select>
              </div>
              <div className="kp-profile-field">
                <label htmlFor="kp-prof-oil-km" className="kp-profile-label">Next Oil Change (km)</label>
                <input
                  id="kp-prof-oil-km"
                  type="text"
                  className="kp-profile-input"
                  placeholder="e.g. 30,000 km"
                  value={nextOilChangeKm}
                  onChange={(e) => setNextOilChangeKm(e.target.value)}
                  maxLength={20}
                />
              </div>
              <div className="kp-profile-field">
                <label htmlFor="kp-prof-oil-date" className="kp-profile-label">Next Oil Change Date</label>
                <input
                  id="kp-prof-oil-date"
                  type="date"
                  className="kp-profile-input"
                  value={nextOilChangeDate}
                  onChange={(e) => setNextOilChangeDate(e.target.value)}
                />
              </div>
              <div className="kp-profile-field">
                <label htmlFor="kp-prof-pms-date" className="kp-profile-label">Next PMS Schedule</label>
                <input
                  id="kp-prof-pms-date"
                  type="date"
                  className="kp-profile-input"
                  value={nextPmsDate}
                  onChange={(e) => setNextPmsDate(e.target.value)}
                />
              </div>
            </div>
          </div>

          {/* Actions */}
          <div className="kp-profile-actions">
            {savedNotice ? (
              <span className="kp-profile-saved-toast">
                <IconCheck size={14} /> Profile updated!
              </span>
            ) : (
              <span className="kp-profile-hint">Changes are saved to your account automatically.</span>
            )}
            <div className="kp-profile-action-btns">
              <button type="button" className="kp-profile-btn-cancel" onClick={onClose}>
                Close
              </button>
              <button type="submit" className="kp-profile-btn-save">
                Save Changes
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
