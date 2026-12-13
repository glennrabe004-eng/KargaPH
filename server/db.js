import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { DatabaseSync } from "node:sqlite";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Ensure data directory exists
const dataDir = path.join(__dirname, "..", "data");
if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
}

const dbPath = path.join(dataDir, "kargaph.db");
export const db = new DatabaseSync(dbPath);

// Enable foreign keys, WAL mode, and busy timeout to prevent SQLITE_BUSY 500 errors under concurrent requests
db.exec(`
  PRAGMA foreign_keys = ON;
  PRAGMA journal_mode = WAL;
  PRAGMA busy_timeout = 5000;

  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    provider TEXT NOT NULL,
    provider_sub TEXT,
    name TEXT NOT NULL,
    email TEXT UNIQUE,
    password_hash TEXT,
    password_salt TEXT,
    picture TEXT,
    role TEXT NOT NULL DEFAULT 'user',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    UNIQUE(provider, provider_sub)
  );

  CREATE TABLE IF NOT EXISTS sessions (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at TEXT NOT NULL,
    expires_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS favorites (
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    station_id INTEGER NOT NULL,
    created_at TEXT NOT NULL,
    PRIMARY KEY(user_id, station_id)
  );

  CREATE TABLE IF NOT EXISTS support_tickets (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    email TEXT,
    category TEXT NOT NULL,
    subject TEXT NOT NULL,
    message TEXT NOT NULL,
    area TEXT,
    status TEXT NOT NULL DEFAULT 'open',
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS fuel_advisory (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    gasoline_delta TEXT NOT NULL,
    diesel_delta TEXT NOT NULL,
    kerosene_delta TEXT NOT NULL,
    note TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS site_announcement (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    enabled INTEGER NOT NULL DEFAULT 0,
    level TEXT NOT NULL DEFAULT 'info',
    title TEXT NOT NULL DEFAULT '',
    message TEXT NOT NULL DEFAULT '',
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS admin_audit_logs (
    id TEXT PRIMARY KEY,
    admin_name TEXT NOT NULL,
    action TEXT NOT NULL,
    details TEXT NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS custom_stations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    brand TEXT NOT NULL,
    addr TEXT NOT NULL,
    hours TEXT NOT NULL DEFAULT '24/7',
    lat REAL NOT NULL,
    lon REAL NOT NULL,
    unleaded_price REAL,
    diesel_price REAL,
    created_by TEXT,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS user_presence (
    client_id TEXT PRIMARY KEY,
    user_id TEXT,
    name TEXT,
    email TEXT,
    device TEXT NOT NULL DEFAULT 'Desktop',
    browser TEXT NOT NULL DEFAULT 'Browser',
    area TEXT NOT NULL DEFAULT 'Unknown',
    vehicle TEXT NOT NULL DEFAULT 'car',
    is_navigating INTEGER NOT NULL DEFAULT 0,
    first_seen_at TEXT NOT NULL,
    last_seen_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS daily_usage_stats (
    day TEXT PRIMARY KEY,
    pings INTEGER NOT NULL DEFAULT 0,
    logins INTEGER NOT NULL DEFAULT 0,
    routes INTEGER NOT NULL DEFAULT 0,
    searches INTEGER NOT NULL DEFAULT 0
  );

  CREATE INDEX IF NOT EXISTS idx_presence_last_seen ON user_presence(last_seen_at);
  CREATE INDEX IF NOT EXISTS idx_sessions_user_id ON sessions(user_id);
  CREATE INDEX IF NOT EXISTS idx_sessions_expires_at ON sessions(expires_at);
  CREATE INDEX IF NOT EXISTS idx_users_provider_sub ON users(provider, provider_sub);
  CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);
`);

// User queries
export function findUserByGoogleSub(sub) {
    if (!sub) return null;
    const stmt = db.prepare("SELECT * FROM users WHERE provider_sub = ?");
    return stmt.get(sub) || null;
}

export function findUserByEmail(email) {
    if (!email) return null;
    const stmt = db.prepare("SELECT * FROM users WHERE LOWER(email) = LOWER(?)");
    return stmt.get(email) || null;
}

export function findUserByName(name) {
    if (!name) return null;
    const stmt = db.prepare("SELECT * FROM users WHERE LOWER(name) = LOWER(?)");
    return stmt.get(name) || null;
}

export function findUserById(id) {
    const stmt = db.prepare("SELECT * FROM users WHERE id = ?");
    return stmt.get(id) || null;
}

export function createGoogleUser({ id, sub, name, email, picture }) {
    const now = new Date().toISOString();
    const stmt = db.prepare(`
    INSERT INTO users (id, provider, provider_sub, name, email, picture, role, created_at, updated_at)
    VALUES (?, 'google', ?, ?, ?, ?, 'user', ?, ?)
  `);
    stmt.run(id, sub, name, email, picture, now, now);
    return findUserById(id);
}

export function updateGoogleUser(id, { name, picture, email }) {
    const now = new Date().toISOString();
    const stmt = db.prepare(`
    UPDATE users SET name = COALESCE(?, name), picture = COALESCE(?, picture), email = COALESCE(?, email), updated_at = ?
    WHERE id = ?
  `);
    stmt.run(name, picture, email || null, now, id);
    return findUserById(id);
}

export function linkGoogleToExistingUser(id, sub, picture) {
    const now = new Date().toISOString();
    const stmt = db.prepare(`
    UPDATE users SET provider_sub = ?, picture = COALESCE(?, picture), updated_at = ?
    WHERE id = ?
  `);
    stmt.run(sub, picture, now, id);
    return findUserById(id);
}

export function createLocalUser({ id, name, email, password_hash, password_salt }) {
    const now = new Date().toISOString();
    const stmt = db.prepare(`
    INSERT INTO users (id, provider, name, email, password_hash, password_salt, role, created_at, updated_at)
    VALUES (?, 'local', ?, ?, ?, ?, 'user', ?, ?)
  `);
    stmt.run(id, name, email || null, password_hash, password_salt, now, now);
    return findUserById(id);
}

// Session queries
export function createSession(sessionId, userId, expiresAt) {
    const now = new Date().toISOString();
    const stmt = db.prepare(`
    INSERT INTO sessions (id, user_id, created_at, expires_at)
    VALUES (?, ?, ?, ?)
  `);
    stmt.run(sessionId, userId, now, expiresAt);
}

export function findSession(sessionId) {
    const now = new Date().toISOString();
    const stmt = db.prepare(`
    SELECT s.id AS session_id, s.expires_at, u.*
    FROM sessions s
    JOIN users u ON s.user_id = u.id
    WHERE s.id = ? AND s.expires_at > ?
  `);
    return stmt.get(sessionId, now) || null;
}

export function deleteSession(sessionId) {
    const stmt = db.prepare("DELETE FROM sessions WHERE id = ?");
    stmt.run(sessionId);
}

export function deleteUserSessions(userId) {
    const stmt = db.prepare("DELETE FROM sessions WHERE user_id = ?");
    stmt.run(userId);
}

// Clean up expired sessions periodically
export function cleanExpiredSessions() {
    const now = new Date().toISOString();
    const stmt = db.prepare("DELETE FROM sessions WHERE expires_at <= ?");
    stmt.run(now);
}

// Retrieve public list of registered accounts (with session & favorites counts)
export function getAllUsers() {
    const now = new Date().toISOString();
    const stmt = db.prepare(`
    SELECT u.id, u.provider, u.name, u.email, u.picture, u.role, u.created_at,
      (SELECT COUNT(*) FROM sessions s WHERE s.user_id = u.id AND s.expires_at > ?) AS active_sessions,
      (SELECT COUNT(*) FROM favorites f WHERE f.user_id = u.id) AS favorites_count
    FROM users u
    ORDER BY u.created_at DESC
  `);
    return stmt.all(now) || [];
}

// Delete user by ID (cascades to sessions and favorites via foreign key constraints)
export function deleteUser(id) {
    if (!id) return false;
    const stmt = db.prepare("DELETE FROM users WHERE id = ?");
    const result = stmt.run(id);
    return result.changes > 0;
}

export function updateUserRole(id, role) {
    if (!id || !["user", "admin"].includes(role)) return false;
    const now = new Date().toISOString();
    const result = db.prepare("UPDATE users SET role = ?, updated_at = ? WHERE id = ?").run(role, now, id);
    return result.changes > 0;
}

// Support tickets
export function createSupportTicket({ id, name, email, category, subject, message, area }) {
    const now = new Date().toISOString();
    db.prepare(`
      INSERT INTO support_tickets (id, name, email, category, subject, message, area, status, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, 'open', ?)
    `).run(id, name || "Driver", email || "", category || "General", subject || "User Report", message, area || "", now);
}

export function getAllSupportTickets() {
    return db.prepare("SELECT * FROM support_tickets ORDER BY created_at DESC").all() || [];
}

export function updateSupportTicketStatus(id, status) {
    if (!id || !["open", "resolved"].includes(status)) return false;
    const result = db.prepare("UPDATE support_tickets SET status = ? WHERE id = ?").run(status, id);
    return result.changes > 0;
}

export function deleteSupportTicket(id) {
    if (!id) return false;
    const result = db.prepare("DELETE FROM support_tickets WHERE id = ?").run(id);
    return result.changes > 0;
}

// Live PH Fuel Advisory
const DEFAULT_ADVISORY = {
    gasolineDelta: "+₱0.80/L",
    dieselDelta: "-₱0.40/L",
    keroseneDelta: "-₱0.20/L",
    note: "Tip: Gas up before Tuesday 6:00 AM if using gasoline.",
};

export function getFuelAdvisory() {
    const row = db.prepare("SELECT * FROM fuel_advisory WHERE id = 1").get();
    if (!row) return DEFAULT_ADVISORY;
    return {
        gasolineDelta: row.gasoline_delta,
        dieselDelta: row.diesel_delta,
        keroseneDelta: row.kerosene_delta,
        note: row.note,
        updatedAt: row.updated_at,
    };
}

export function saveFuelAdvisory({ gasolineDelta, dieselDelta, keroseneDelta, note }) {
    const now = new Date().toISOString();
    db.prepare(`
      INSERT INTO fuel_advisory (id, gasoline_delta, diesel_delta, kerosene_delta, note, updated_at)
      VALUES (1, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        gasoline_delta = excluded.gasoline_delta,
        diesel_delta = excluded.diesel_delta,
        kerosene_delta = excluded.kerosene_delta,
        note = excluded.note,
        updated_at = excluded.updated_at
    `).run(gasolineDelta, dieselDelta, keroseneDelta, note || "", now);
    return getFuelAdvisory();
}

export function getAdminStats() {
    const now = new Date().toISOString();
    const weekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
    const totalUsers = db.prepare("SELECT COUNT(*) AS c FROM users").get()?.c || 0;
    const googleUsers = db.prepare("SELECT COUNT(*) AS c FROM users WHERE provider = 'google'").get()?.c || 0;
    const localUsers = db.prepare("SELECT COUNT(*) AS c FROM users WHERE provider != 'google'").get()?.c || 0;
    const newUsers7d = db.prepare("SELECT COUNT(*) AS c FROM users WHERE created_at >= ?").get(weekAgo)?.c || 0;
    const activeSessions = db.prepare("SELECT COUNT(*) AS c FROM sessions WHERE expires_at > ?").get(now)?.c || 0;
    const openTickets = db.prepare("SELECT COUNT(*) AS c FROM support_tickets WHERE status = 'open'").get()?.c || 0;
    const resolvedTickets = db.prepare("SELECT COUNT(*) AS c FROM support_tickets WHERE status = 'resolved'").get()?.c || 0;
    const totalFavorites = db.prepare("SELECT COUNT(*) AS c FROM favorites").get()?.c || 0;
    return { totalUsers, googleUsers, localUsers, newUsers7d, activeSessions, openTickets, resolvedTickets, totalFavorites };
}

// Site-wide Broadcast Announcement
export function getSiteAnnouncement() {
    const row = db.prepare("SELECT * FROM site_announcement WHERE id = 1").get();
    if (!row) {
        return { enabled: false, level: "info", title: "", message: "", updatedAt: null };
    }
    return {
        enabled: Boolean(row.enabled),
        level: row.level || "info",
        title: row.title || "",
        message: row.message || "",
        updatedAt: row.updated_at,
    };
}

export function saveSiteAnnouncement({ enabled, level, title, message }) {
    const now = new Date().toISOString();
    const safeLevel = ["info", "warning", "success"].includes(level) ? level : "info";
    db.prepare(`
      INSERT INTO site_announcement (id, enabled, level, title, message, updated_at)
      VALUES (1, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        enabled = excluded.enabled,
        level = excluded.level,
        title = excluded.title,
        message = excluded.message,
        updated_at = excluded.updated_at
    `).run(enabled ? 1 : 0, safeLevel, title || "", message || "", now);
    return getSiteAnnouncement();
}

// Admin Audit Logs
export function logAdminAction({ id, adminName, action, details }) {
    const now = new Date().toISOString();
    db.prepare(`
      INSERT INTO admin_audit_logs (id, admin_name, action, details, created_at)
      VALUES (?, ?, ?, ?, ?)
    `).run(id, adminName || "Admin", action, details || "", now);
}

export function getAdminAuditLogs(limit = 30) {
    return db.prepare("SELECT * FROM admin_audit_logs ORDER BY created_at DESC LIMIT ?").all(limit) || [];
}

// Admin-Managed Verified Custom Gas Stations
export function getCustomStations() {
    return db.prepare("SELECT * FROM custom_stations ORDER BY created_at DESC").all() || [];
}

export function createCustomStation({ name, brand, addr, hours, lat, lon, unleadedPrice, dieselPrice, createdBy }) {
    const now = new Date().toISOString();
    const res = db.prepare(`
      INSERT INTO custom_stations (name, brand, addr, hours, lat, lon, unleaded_price, diesel_price, created_by, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
        name,
        brand || "Other",
        addr,
        hours || "24/7",
        Number(lat),
        Number(lon),
        unleadedPrice ? Number(unleadedPrice) : null,
        dieselPrice ? Number(dieselPrice) : null,
        createdBy || "Admin",
        now
    );
    return db.prepare("SELECT * FROM custom_stations WHERE id = ?").get(res.lastInsertRowid);
}

export function deleteCustomStation(id) {
    if (!id) return false;
    const res = db.prepare("DELETE FROM custom_stations WHERE id = ?").run(Number(id));
    return res.changes > 0;
}

// Live User Presence & Usage Analytics
function getPhDateKey(dateObj = new Date()) {
    return new Intl.DateTimeFormat("en-CA", {
        timeZone: "Asia/Manila",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
    }).format(dateObj);
}

export function recordUserPresence({ clientId, userId, name, email, device, browser, area, vehicle, isNavigating, eventType }) {
    const now = new Date().toISOString();
    const day = getPhDateKey();

    if (clientId) {
        db.prepare(`
          INSERT INTO user_presence (client_id, user_id, name, email, device, browser, area, vehicle, is_navigating, first_seen_at, last_seen_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(client_id) DO UPDATE SET
            user_id = COALESCE(excluded.user_id, user_presence.user_id),
            name = COALESCE(excluded.name, user_presence.name),
            email = COALESCE(excluded.email, user_presence.email),
            device = excluded.device,
            browser = excluded.browser,
            area = excluded.area,
            vehicle = excluded.vehicle,
            is_navigating = excluded.is_navigating,
            last_seen_at = excluded.last_seen_at
        `).run(
            String(clientId).slice(0, 80),
            userId || null,
            name || "Guest Driver",
            email || "",
            device || "Desktop",
            browser || "Browser",
            area || "Philippines",
            vehicle || "car",
            isNavigating ? 1 : 0,
            now,
            now
        );
    }

    const col =
        eventType === "login"
            ? "logins"
            : eventType === "route"
            ? "routes"
            : eventType === "search"
            ? "searches"
            : "pings";

    db.prepare(`
      INSERT INTO daily_usage_stats (day, ${col}) VALUES (?, 1)
      ON CONFLICT(day) DO UPDATE SET ${col} = ${col} + 1
    `).run(day);
}

export function getLiveAnalytics() {
    const nowMs = Date.now();
    const onlineCutoff = new Date(nowMs - 3 * 60 * 1000).toISOString(); // last 3 minutes
    const dayCutoff = new Date(nowMs - 24 * 60 * 60 * 1000).toISOString(); // last 24 hours

    const onlineUsers = db
        .prepare("SELECT * FROM user_presence WHERE last_seen_at >= ? ORDER BY last_seen_at DESC LIMIT 50")
        .all(onlineCutoff) || [];
    const active24hCount = db
        .prepare("SELECT COUNT(*) AS c FROM user_presence WHERE last_seen_at >= ?")
        .get(dayCutoff)?.c || 0;
    const navigatingNow = onlineUsers.filter((u) => u.is_navigating).length;

    const deviceRows = db
        .prepare("SELECT device, COUNT(*) AS c FROM user_presence WHERE last_seen_at >= ? GROUP BY device")
        .all(dayCutoff) || [];
    const vehicleRows = db
        .prepare("SELECT vehicle, COUNT(*) AS c FROM user_presence WHERE last_seen_at >= ? GROUP BY vehicle ORDER BY c DESC")
        .all(dayCutoff) || [];
    const topAreas = db
        .prepare("SELECT area, COUNT(*) AS c FROM user_presence WHERE last_seen_at >= ? AND area != '' GROUP BY area ORDER BY c DESC LIMIT 6")
        .all(dayCutoff) || [];

    // Build last 7 days series (PHT)
    const dailyMap = new Map();
    const statsRows = db.prepare("SELECT * FROM daily_usage_stats ORDER BY day DESC LIMIT 7").all() || [];
    statsRows.forEach((r) => dailyMap.set(r.day, r));

    const last7Days = [];
    for (let i = 6; i >= 0; i--) {
        const d = new Date(nowMs - i * 24 * 60 * 60 * 1000);
        const key = getPhDateKey(d);
        const row = dailyMap.get(key) || { day: key, pings: 0, logins: 0, routes: 0, searches: 0 };
        last7Days.push({
            day: key,
            label: d.toLocaleDateString("en-PH", { timeZone: "Asia/Manila", month: "short", day: "numeric" }),
            visits: row.pings || 0,
            logins: row.logins || 0,
            routes: row.routes || 0,
            searches: row.searches || 0,
        });
    }

    const todayStats = last7Days[last7Days.length - 1] || { visits: 0, logins: 0, routes: 0, searches: 0 };

    return {
        onlineNow: onlineUsers.length,
        navigatingNow,
        active24hCount,
        todayRoutes: todayStats.routes,
        todaySearches: todayStats.searches,
        todayLogins: todayStats.logins,
        onlineUsers,
        deviceBreakdown: deviceRows,
        vehicleBreakdown: vehicleRows,
        topAreas,
        last7Days,
    };
}


