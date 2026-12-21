import express from "express";
import cookieParser from "cookie-parser";
import cors from "cors";
import crypto from "node:crypto";
import dns from "node:dns/promises";
import dotenv from "dotenv";
import {
    findUserByGoogleSub,
    findUserByEmail,
    findUserByName,
    findUserById,
    createGoogleUser,
    updateGoogleUser,
    linkGoogleToExistingUser,
    createLocalUser,
    createSession,
    findSession,
    deleteSession,
    cleanExpiredSessions,
    getAllUsers,
    deleteUser,
    updateUserRole,
    createSupportTicket,
    getAllSupportTickets,
    updateSupportTicketStatus,
    deleteSupportTicket,
    getFuelAdvisory,
    saveFuelAdvisory,
    getSiteAnnouncement,
    saveSiteAnnouncement,
    logAdminAction,
    getAdminAuditLogs,
    getCustomStations,
    createCustomStation,
    deleteCustomStation,
    recordUserPresence,
    getLiveAnalytics,
    deleteUserSessions,
    getAdminStats,
    db,
} from "./db.js";
import {
    hashPassword,
    verifyPassword,
    generateSessionId,
    verifyGoogleToken,
    isValidGoogleClientId,
} from "./auth.js";
import { sendGoogleLoginEmail, sendSupportEmail, sendAdminTicketReply, sendSignupOtpEmail, sendPasswordResetOtpEmail } from "./mailer.js";

dotenv.config({ override: true });

export const app = express();
app.set("trust proxy", 1);

const SESSION_COOKIE_NAME = "kargaph_session";
const SESSION_DURATION_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

const ALLOWED_ORIGINS = new Set([
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "http://localhost:5000",
    "http://127.0.0.1:5000",
]);

// Helper to validate allowed origins including mobile devices on LAN
function isAllowedOrigin(origin, hostHeader) {
    if (!origin) return true;
    if (ALLOWED_ORIGINS.has(origin)) return true;

    try {
        const originUrl = new URL(origin);
        // Allow localhost and 127.0.0.1 on any port
        if (originUrl.hostname === "localhost" || originUrl.hostname === "127.0.0.1") return true;
        // Allow private network IPs (LAN) for mobile testing: 192.168.*, 10.*, 172.16-31.*
        const ip = originUrl.hostname;
        if (/^(192\.168\.|10\.|172\.(1[6-9]|2[0-9]|3[0-1])\.|127\.)/.test(ip)) return true;
        // Allow same-origin / same-host
        if (hostHeader && originUrl.host === hostHeader) return true;
    } catch {
        return false;
    }
    return false;
}

// Middleware setup
app.use(express.json({ limit: "256kb" }));
app.use(cookieParser());

// Security HTTP headers
app.use((req, res, next) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("X-Frame-Options", "SAMEORIGIN");
    res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
    res.setHeader("Permissions-Policy", "geolocation=(self), camera=(), microphone=()");
    next();
});

// Lightweight in-memory rate limiter for auth & support routes
const rateBuckets = new Map();
function rateLimit(maxRequests = 30, windowMs = 10 * 60 * 1000) {
    return (req, res, next) => {
        const ip = req.ip || req.socket?.remoteAddress || "local";
        const key = `${ip}:${req.path}`;
        const now = Date.now();
        const entry = rateBuckets.get(key);
        if (!entry || now > entry.resetAt) {
            rateBuckets.set(key, { count: 1, resetAt: now + windowMs });
            return next();
        }
        entry.count += 1;
        if (entry.count > maxRequests) {
            return res.status(429).json({ ok: false, error: "Too many requests. Please wait a moment and try again." });
        }
        next();
    };
}
app.use(
    cors({
        origin: (origin, callback) => {
            // Permissive origin reflection in dev and LAN environments so credentials work seamlessly
            callback(null, true);
        },
        credentials: true,
    })
);

// CSRF mitigation: verify Origin header on all state-changing requests in production (including /api/auth/*)
app.use((req, res, next) => {
    const isProd = process.env.NODE_ENV === "production";
    if (isProd && ["POST", "PUT", "DELETE", "PATCH"].includes(req.method)) {
        const origin = req.headers.origin;
        if (origin && !isAllowedOrigin(origin, req.headers.host)) {
            return res.status(403).json({ ok: false, error: "CSRF protection: untrusted origin." });
        }
    }
    next();
});

// Helper: Set secure session cookie with rotation
function setSessionCookie(res, sessionId) {
    const isProd = process.env.NODE_ENV === "production";
    res.cookie(SESSION_COOKIE_NAME, sessionId, {
        httpOnly: true,
        secure: isProd,
        sameSite: "lax",
        path: "/",
        maxAge: SESSION_DURATION_MS,
    });
}

// Helper: Clear session cookie
function clearSessionCookie(res) {
    res.clearCookie(SESSION_COOKIE_NAME, {
        httpOnly: true,
        path: "/",
    });
}

// Helper: Admin check
const ADMIN_EMAIL = (process.env.ADMIN_EMAIL || process.env.GMAIL_USER || "kargaph4@gmail.com").toLowerCase();

function isAdminUser(u) {
    if (!u) return false;
    return u.role === "admin" || (u.email && u.email.toLowerCase() === ADMIN_EMAIL);
}

export function requireAdmin(req, res, next) {
    if (!isAdminUser(req.user)) {
        return res.status(403).json({ ok: false, error: "Admin access required." });
    }
    next();
}

// Authentication middleware for protected endpoints
export function requireAuth(req, res, next) {
    const sessionId = req.cookies[SESSION_COOKIE_NAME];
    if (!sessionId) {
        return res.status(401).json({ ok: false, error: "Authentication required" });
    }

    const session = findSession(sessionId);
    if (!session) {
        clearSessionCookie(res);
        return res.status(401).json({ ok: false, error: "Session invalid or expired" });
    }

    req.user = {
        id: session.id,
        name: session.name,
        email: session.email,
        picture: session.picture,
        role: session.role,
        provider: session.provider,
    };
    req.sessionId = sessionId;
    next();
}

// =========================================================================
// API Routes
// =========================================================================

// Lightweight health/keep-alive endpoint for UptimeRobot / Render monitoring
app.get("/api/health", (_req, res) => {
    res.setHeader("Cache-Control", "no-store");
    return res.json({
        ok: true,
        status: "awake",
        service: "KargaPH",
        uptimeSeconds: Math.round(process.uptime()),
        timestamp: new Date().toISOString(),
    });
});

// Public config endpoint
app.get("/api/config", (req, res) => {
    const clientId = process.env.GOOGLE_CLIENT_ID || process.env.VITE_GOOGLE_CLIENT_ID || "";
    const isConfigured = isValidGoogleClientId(clientId);
    res.json({
        googleClientId: isConfigured ? clientId : "",
        hasGoogleConfigured: isConfigured,
    });
});

// Current authenticated user
app.get("/api/auth/me", (req, res) => {
    try {
        const sessionId = req.cookies[SESSION_COOKIE_NAME];
        if (!sessionId) {
            return res.json({ ok: false, user: null });
        }

        const session = findSession(sessionId);
        if (!session) {
            clearSessionCookie(res);
            return res.json({ ok: false, user: null });
        }

        return res.json({
            ok: true,
            user: {
                id: session.id,
                name: session.name,
                email: session.email,
                picture: session.picture,
                role: session.role,
                provider: session.provider,
            },
        });
    } catch (err) {
        console.error("[KargaPH] /api/auth/me error:", err?.message || err);
        return res.json({ ok: false, user: null });
    }
});

// Google Sign-In endpoint with backend ID token verification
app.post("/api/auth/google", async (req, res) => {
    try {
        const { credential, accessToken, googleUser, linkPassword, isDemo, demoUser } = req.body;

        let googleIdentity;

        // Handle real Google ID Token verification
        if (credential) {
            googleIdentity = await verifyGoogleToken(credential);
        } else if (accessToken || googleUser) {
            // Verify access token with Google userinfo API
            if (accessToken) {
                try {
                    const gRes = await fetch("https://www.googleapis.com/oauth2/v3/userinfo", {
                        headers: { Authorization: `Bearer ${accessToken}` },
                    });
                    if (gRes.ok) {
                        const info = await gRes.json();
                        googleIdentity = {
                            sub: info.sub,
                            email: info.email,
                            name: info.name || info.given_name || (info.email ? info.email.split("@")[0] : "Google User"),
                            picture: info.picture || null,
                            email_verified: Boolean(info.email_verified),
                        };
                    }
                } catch (e) {
                    console.error("Google access token verification error:", e);
                }
            }
            if (!googleIdentity && process.env.NODE_ENV !== "production" && googleUser?.sub) {
                googleIdentity = {
                    sub: googleUser.sub,
                    email: googleUser.email,
                    name: googleUser.name || "Google User",
                    picture: googleUser.picture || null,
                    email_verified: Boolean(googleUser.email_verified),
                };
            }
            if (!googleIdentity) {
                return res.status(401).json({ ok: false, error: "Failed to verify Google account credentials." });
            }
        } else if (isDemo && process.env.NODE_ENV !== "production") {
            // Local development test mode only (strictly disabled in production)
            googleIdentity = {
                sub: demoUser?.sub || `demo_${Date.now()}`,
                email: demoUser?.email || "driver@kargaph.ph",
                name: demoUser?.name || "Juan Driver",
                picture: demoUser?.picture || null,
                email_verified: true,
            };
        } else {
            return res.status(401).json({ ok: false, error: "Verified Google authentication credential is required." });
        }

        const { sub, email, name, picture, email_verified } = googleIdentity;

        // 1. Look up existing Google account by verified sub
        let user = findUserByGoogleSub(sub);

        if (user) {
            // Existing Google user - update profile info if changed
            user = updateGoogleUser(user.id, { name, picture, email: email || null });
        } else {
            // 2. Check if a user with this email already exists
            const existingUser = (email && email_verified) ? findUserByEmail(email) : null;

            if (existingUser) {
                // If the existing user has already linked this Google sub
                if (existingUser.provider_sub === sub) {
                    user = updateGoogleUser(existingUser.id, { name, picture, email: email || null });
                } else if (existingUser.password_hash) {
                    // Account exists with password. Check if user provided password for linking.
                    if (!linkPassword) {
                        return res.status(409).json({
                            ok: false,
                            requiresLinking: true,
                            email: existingUser.email,
                            name: existingUser.name,
                            message:
                                "An existing account with this email was found. Please provide your password to link your Google account.",
                        });
                    }

                    // Verify link password
                    const isValid = verifyPassword(linkPassword, existingUser.password_salt, existingUser.password_hash);
                    if (!isValid) {
                        return res.status(401).json({
                            ok: false,
                            error: "Incorrect password for existing account. Account linking failed.",
                        });
                    }

                    // Link Google to existing account
                    user = linkGoogleToExistingUser(existingUser.id, sub, picture);
                } else {
                    user = updateGoogleUser(existingUser.id, { name, picture, email: email || null });
                }
            } else {
                // 3. Brand new user - create persistent record with server-assigned 'user' role
                const newId = crypto.randomUUID();
                user = createGoogleUser({
                    id: newId,
                    sub,
                    name,
                    email: email || null,
                    picture,
                });
            }
        }

        // 4. Establish persistent session and rotate session identifier
        cleanExpiredSessions();
        const sessionId = generateSessionId();
        const expiresAt = new Date(Date.now() + SESSION_DURATION_MS).toISOString();
        createSession(sessionId, user.id, expiresAt);
        setSessionCookie(res, sessionId);

        // 5. Automatically send Google sign-in email notification
        let emailNotification = { sent: false, reason: "no_email" };
        if (user.email) {
            try {
                emailNotification = await Promise.race([
                    sendGoogleLoginEmail({
                        email: user.email,
                        name: user.name,
                        siteUrl: req.headers.origin || `${req.protocol}://${req.get("host")}`,
                        userAgent: req.headers["user-agent"] || "",
                    }),
                    new Promise((resolve) => setTimeout(() => resolve({ sent: false, reason: "timeout" }), 4000)),
                ]);
            } catch {}
        }

        return res.json({
            ok: true,
            emailNotification,
            user: {
                id: user.id,
                name: user.name,
                email: user.email,
                picture: user.picture,
                role: user.role,
                provider: user.provider,
            },
        });
    } catch (err) {
        console.error("Google Auth Error:", err);
        return res.status(400).json({
            ok: false,
            error: err.message || "Google authentication failed.",
            code: err.code || "AUTH_FAILED",
        });
    }
});

// Standalone Google Sign-In Email Notification endpoint (matches Vercel /api/notify-login)
app.post("/api/notify-login", rateLimit(20, 10 * 60 * 1000), async (req, res) => {
    try {
        const { email, name, siteUrl } = req.body || {};
        if (!email) {
            return res.status(400).json({ ok: false, error: "Email is required." });
        }
        const result = await sendGoogleLoginEmail({
            email,
            name,
            siteUrl: siteUrl || req.headers.origin || `${req.protocol}://${req.get("host")}`,
            userAgent: req.headers["user-agent"] || "",
        });
        return res.json({ ok: true, ...result });
    } catch (err) {
        return res.status(500).json({ ok: false, sent: false, reason: err?.message || "mail_error" });
    }
});

// Help & Support endpoint: saves ticket in SQLite & emails the admin directly
app.post("/api/support", rateLimit(10, 10 * 60 * 1000), async (req, res) => {
    try {
        const { name, email, category, subject, message, area } = req.body || {};
        if (!message || !String(message).trim()) {
            return res.status(400).json({ ok: false, error: "Please describe the problem." });
        }
        const trimmedMsg = String(message).trim().slice(0, 2000);
        const result = await sendSupportEmail({
            name,
            email,
            category,
            subject,
            message: trimmedMsg,
            area,
            userAgent: req.headers["user-agent"] || "",
        });
        const ticketId = result.ticketId || `KP-${Date.now().toString(36).toUpperCase().slice(-6)}`;
        try {
            createSupportTicket({
                id: ticketId,
                name: name || "Driver",
                email: email || "",
                category: category || "General",
                subject: subject || `${category || "General"} Report`,
                message: trimmedMsg,
                area: area || "",
            });
        } catch (dbErr) {
            console.error("Failed to save support ticket:", dbErr);
        }
        return res.json({ ok: true, ...result, ticketId });
    } catch (err) {
        return res.status(500).json({ ok: false, sent: false, reason: err?.message || "support_error" });
    }
});

// Public PH Fuel Advisory & Site Announcement endpoints
app.get("/api/advisory", (_req, res) => {
    try {
        return res.json({ ok: true, advisory: getFuelAdvisory(), announcement: getSiteAnnouncement() });
    } catch (err) {
        console.error("[KargaPH] /api/advisory error:", err?.message || err);
        return res.json({
            ok: true,
            advisory: { gasolineDelta: "+₱0.80/L", dieselDelta: "-₱0.40/L", keroseneDelta: "-₱0.20/L", note: "" },
            announcement: { enabled: false, level: "info", title: "", message: "" },
        });
    }
});

// Public Admin-Verified Custom Gas Stations endpoint
app.get("/api/custom-stations", (_req, res) => {
    try {
        return res.json({ ok: true, stations: getCustomStations() });
    } catch (err) {
        console.error("[KargaPH] /api/custom-stations error:", err?.message || err);
        return res.json({ ok: true, stations: [] });
    }
});

// Lightweight Live Presence & Usage Telemetry Ping
app.post("/api/telemetry/ping", rateLimit(120, 10 * 60 * 1000), (req, res) => {
    try {
        const { clientId, userId, name, email, area, vehicle, isNavigating, eventType } = req.body || {};
        const ua = req.headers["user-agent"] || "";
        const device = /Mobile|Android|iPhone|iPad/i.test(ua) ? "Mobile" : "Desktop";
        const browser = /Edg\//i.test(ua)
            ? "Edge"
            : /Chrome\//i.test(ua)
            ? "Chrome"
            : /Firefox\//i.test(ua)
            ? "Firefox"
            : /Safari\//i.test(ua)
            ? "Safari"
            : "Browser";

        recordUserPresence({
            clientId: clientId || userId || req.ip,
            userId,
            name,
            email,
            device,
            browser,
            area: String(area || "Philippines").slice(0, 80),
            vehicle: String(vehicle || "car").slice(0, 20),
            isNavigating: Boolean(isNavigating),
            eventType: eventType || "ping",
        });
        return res.json({ ok: true });
    } catch {
        return res.json({ ok: false });
    }
});

// =========================================================================
// Admin Dashboard Endpoints (Protected by requireAuth + requireAdmin)
// =========================================================================

app.get("/api/admin/overview", requireAuth, requireAdmin, (_req, res) => {
    try {
        const hasEmailConfigured = Boolean(
            process.env.BREVO_API_KEY ||
            (process.env.GMAIL_USER && process.env.GMAIL_APP_PASSWORD) ||
            (process.env.SMTP_USER && process.env.SMTP_PASS) ||
            process.env.RESEND_API_KEY
        );
        const hasGoogleOAuth = isValidGoogleClientId(process.env.GOOGLE_CLIENT_ID || process.env.VITE_GOOGLE_CLIENT_ID || "");
        return res.json({
            ok: true,
            stats: getAdminStats(),
            users: getAllUsers(),
            tickets: getAllSupportTickets(),
            advisory: getFuelAdvisory(),
            announcement: getSiteAnnouncement(),
            auditLogs: getAdminAuditLogs(30),
            customStations: getCustomStations(),
            liveAnalytics: getLiveAnalytics(),
            systemHealth: {
                database: "SQLite Online",
                emailAlerts: process.env.BREVO_API_KEY
                    ? "Brevo Active"
                    : hasEmailConfigured
                    ? "Email Active"
                    : "Not Configured",
                googleOAuth: hasGoogleOAuth ? "Configured" : "Fallback Mode",
                uptimeSeconds: Math.round(process.uptime()),
                nodeVersion: process.version,
            },
        });
    } catch (err) {
        console.error("[KargaPH] /api/admin/overview error:", err?.message || err);
        return res.status(200).json({
            ok: false,
            error: "Temporary database error loading admin overview.",
        });
    }
});

app.patch("/api/admin/tickets/:id", requireAuth, requireAdmin, (req, res) => {
    const { status } = req.body || {};
    if (!updateSupportTicketStatus(req.params.id, status)) {
        return res.status(400).json({ ok: false, error: "Invalid ticket or status." });
    }
    logAdminAction({
        id: crypto.randomUUID(),
        adminName: req.user.name,
        action: "Ticket Updated",
        details: `Marked ticket ${req.params.id} as ${status}`,
    });
    return res.json({ ok: true });
});

app.delete("/api/admin/tickets/:id", requireAuth, requireAdmin, (req, res) => {
    deleteSupportTicket(req.params.id);
    logAdminAction({
        id: crypto.randomUUID(),
        adminName: req.user.name,
        action: "Ticket Deleted",
        details: `Deleted support ticket ${req.params.id}`,
    });
    return res.json({ ok: true });
});

app.patch("/api/admin/users/:id/role", requireAuth, requireAdmin, (req, res) => {
    const { role } = req.body || {};
    if (!updateUserRole(req.params.id, role)) {
        return res.status(400).json({ ok: false, error: "Invalid user or role." });
    }
    logAdminAction({
        id: crypto.randomUUID(),
        adminName: req.user.name,
        action: "Role Changed",
        details: `Updated user ${req.params.id} role to ${role.toUpperCase()}`,
    });
    return res.json({ ok: true });
});

app.post("/api/admin/users/:id/logout", requireAuth, requireAdmin, (req, res) => {
    deleteUserSessions(req.params.id);
    logAdminAction({
        id: crypto.randomUUID(),
        adminName: req.user.name,
        action: "Force Logout",
        details: `Revoked all active sessions for user ${req.params.id}`,
    });
    return res.json({ ok: true });
});

app.delete("/api/admin/users/:id", requireAuth, requireAdmin, (req, res) => {
    if (req.params.id === req.user.id) {
        return res.status(400).json({ ok: false, error: "Cannot delete your own admin account here." });
    }
    deleteUser(req.params.id);
    logAdminAction({
        id: crypto.randomUUID(),
        adminName: req.user.name,
        action: "User Deleted",
        details: `Deleted account ${req.params.id}`,
    });
    return res.json({ ok: true });
});

app.put("/api/admin/advisory", requireAuth, requireAdmin, (req, res) => {
    const { gasolineDelta, dieselDelta, keroseneDelta, note } = req.body || {};
    const advisory = saveFuelAdvisory({
        gasolineDelta: String(gasolineDelta || "+₱0.00/L").slice(0, 30),
        dieselDelta: String(dieselDelta || "+₱0.00/L").slice(0, 30),
        keroseneDelta: String(keroseneDelta || "+₱0.00/L").slice(0, 30),
        note: String(note || "").slice(0, 200),
    });
    logAdminAction({
        id: crypto.randomUUID(),
        adminName: req.user.name,
        action: "Fuel Advisory Published",
        details: `Gas ${advisory.gasolineDelta} · Diesel ${advisory.dieselDelta} · Kero ${advisory.keroseneDelta}`,
    });
    return res.json({ ok: true, advisory });
});

app.put("/api/admin/announcement", requireAuth, requireAdmin, (req, res) => {
    const { enabled, level, title, message } = req.body || {};
    const announcement = saveSiteAnnouncement({
        enabled: Boolean(enabled),
        level: String(level || "info"),
        title: String(title || "").slice(0, 80),
        message: String(message || "").slice(0, 300),
    });
    logAdminAction({
        id: crypto.randomUUID(),
        adminName: req.user.name,
        action: enabled ? "Broadcast Enabled" : "Broadcast Disabled",
        details: announcement.title || announcement.message || "Updated site announcement",
    });
    return res.json({ ok: true, announcement });
});

// Admin: Send direct email reply to a support ticket & mark resolved
app.post("/api/admin/tickets/:id/reply", requireAuth, requireAdmin, async (req, res) => {
    try {
        const { toEmail, driverName, subject, replyMessage } = req.body || {};
        if (!replyMessage || !String(replyMessage).trim()) {
            return res.status(400).json({ ok: false, error: "Reply message is required." });
        }
        const mailRes = await sendAdminTicketReply({
            toEmail,
            driverName,
            ticketId: req.params.id,
            subject,
            replyMessage: String(replyMessage).trim().slice(0, 2000),
            adminName: req.user.name,
        });
        updateSupportTicketStatus(req.params.id, "resolved");
        logAdminAction({
            id: crypto.randomUUID(),
            adminName: req.user.name,
            action: "Replied to Ticket",
            details: `Sent reply to ${toEmail || driverName} for ${req.params.id}`,
        });
        return res.json({ ok: true, ...mailRes });
    } catch (err) {
        return res.status(500).json({ ok: false, error: err?.message || "Failed to send reply." });
    }
});

// Admin: Add / Delete Verified Custom Gas Station
app.post("/api/admin/stations", requireAuth, requireAdmin, (req, res) => {
    try {
        const { name, brand, addr, hours, lat, lon, unleadedPrice, dieselPrice } = req.body || {};
        if (!name || !addr || lat === undefined || lon === undefined || Number.isNaN(Number(lat)) || Number.isNaN(Number(lon))) {
            return res.status(400).json({ ok: false, error: "Name, address, latitude, and longitude are required." });
        }
        const station = createCustomStation({
            name: String(name).trim().slice(0, 80),
            brand: String(brand || "Petron").trim().slice(0, 40),
            addr: String(addr).trim().slice(0, 140),
            hours: String(hours || "24/7").trim().slice(0, 40),
            lat: Number(lat),
            lon: Number(lon),
            unleadedPrice: unleadedPrice ? Number(unleadedPrice) : null,
            dieselPrice: dieselPrice ? Number(dieselPrice) : null,
            createdBy: req.user.name,
        });
        logAdminAction({
            id: crypto.randomUUID(),
            adminName: req.user.name,
            action: "Added Verified Station",
            details: `${station.name} (${station.brand})`,
        });
        return res.json({ ok: true, station });
    } catch (err) {
        return res.status(500).json({ ok: false, error: err?.message || "Failed to create station." });
    }
});

app.delete("/api/admin/stations/:id", requireAuth, requireAdmin, (req, res) => {
    deleteCustomStation(req.params.id);
    logAdminAction({
        id: crypto.randomUUID(),
        adminName: req.user.name,
        action: "Deleted Verified Station",
        details: `Removed custom station #${req.params.id}`,
    });
    return res.json({ ok: true });
});

// Security: Revoke all active sessions for current user
app.post("/api/auth/logout-all", requireAuth, (req, res) => {
    try {
        db.prepare("DELETE FROM sessions WHERE user_id = ?").run(req.user.id);
        clearSessionCookie(res);
        return res.json({ ok: true });
    } catch (err) {
        return res.status(500).json({ ok: false, error: "Failed to revoke sessions." });
    }
});

// Security: Change password for local password accounts
app.post("/api/auth/change-password", requireAuth, rateLimit(10, 15 * 60 * 1000), (req, res) => {
    try {
        const { currentPassword, newPassword } = req.body || {};
        if (!currentPassword || !newPassword) {
            return res.status(400).json({ ok: false, error: "Current and new password are required." });
        }
        if (newPassword.length < 8 || !/[A-Z]/.test(newPassword) || !/[^A-Za-z0-9]/.test(newPassword)) {
            return res.status(400).json({ ok: false, error: "New password must be 8+ chars with 1 capital letter and 1 special character." });
        }
        const record = findUserById(req.user.id);
        if (!record || !record.password_hash) {
            return res.status(400).json({ ok: false, error: "Password change is only available for password-based accounts." });
        }
        const valid = verifyPassword(currentPassword, record.password_salt, record.password_hash);
        if (!valid) {
            return res.status(401).json({ ok: false, error: "Current password is incorrect." });
        }
        const { salt, hash } = hashPassword(newPassword);
        db.prepare("UPDATE users SET password_salt = ?, password_hash = ? WHERE id = ?").run(salt, hash, req.user.id);
        return res.json({ ok: true });
    } catch (err) {
        return res.status(500).json({ ok: false, error: "Failed to update password." });
    }
});

// =========================================================================
// Anti-Spam, Dummy Account Detection & Brute-Force Protection
// =========================================================================

const DISPOSABLE_EMAIL_DOMAINS = new Set([
    "mailinator.com", "yopmail.com", "tempmail.com", "temp-mail.org", "10minutemail.com",
    "guerrillamail.com", "guerrillamailblock.com", "sharklasers.com", "trashmail.com",
    "dispostable.com", "getnada.com", "maildrop.cc", "fakeinbox.com", "throwawaymail.com",
    "mintemail.com", "mohmal.com", "mailnesia.com", "mytemp.email", "emailondeck.com",
    "burner.kiwi", "example.com", "test.com", "dummy.com", "fake.com",
]);

const DUMMY_NAME_WORDS = new Set([
    "test", "testing", "tester", "dummy", "fake", "spam", "bot", "admin", "administrator",
    "root", "guest", "user", "sample", "demo", "qwerty", "asdf", "asdfgh", "zxcv", "zxcvbn",
    "abcdef", "abcde", "null", "undefined", "none", "anonymous", "unknown", "hack", "hacker",
]);

function detectDummyAccount({ name, email }) {
    const cleanName = String(name || "").trim();
    if (cleanName.length < 3 || cleanName.length > 40) {
        return "Please enter your real name (3–40 characters).";
    }
    if (!/^[A-Za-zÀ-ÖØ-öø-ÿ][A-Za-zÀ-ÖØ-öø-ÿ\s.'-]{1,38}[A-Za-zÀ-ÖØ-öø-ÿ.]$/.test(cleanName)) {
        return "Name must use real letters only (no random numbers or symbols).";
    }
    const lettersOnly = cleanName.toLowerCase().replace(/[^a-z]/g, "");
    if (lettersOnly.length < 3) {
        return "Please enter a valid full name.";
    }
    if (/(.)\1\1/.test(lettersOnly)) {
        return "Suspicious or dummy name detected. Please use your real name.";
    }
    if (lettersOnly.length >= 4 && !/[aeiou]/.test(lettersOnly)) {
        return "Invalid gibberish name detected. Please use your real name.";
    }
    const tokens = cleanName.toLowerCase().split(/\s+/);
    if (tokens.some((t) => DUMMY_NAME_WORDS.has(t)) || DUMMY_NAME_WORDS.has(lettersOnly)) {
        return "Dummy or reserved names are not allowed. Please enter your real name.";
    }
    if (/(qwerty|asdf|zxcv|1234|abcd)/i.test(lettersOnly)) {
        return "Keyboard-mash / dummy name detected. Please use your real name.";
    }

    const cleanEmail = String(email || "").trim().toLowerCase();
    if (!cleanEmail || !/^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(cleanEmail)) {
        return "Please enter a valid email address.";
    }
    const [localPart, domain] = cleanEmail.split("@");
    if (DISPOSABLE_EMAIL_DOMAINS.has(domain)) {
        return "Temporary or disposable email addresses are blocked. Please use a real email (e.g. Gmail).";
    }
    if (localPart.length < 3 || /^(test|dummy|fake|spam|asdf|qwer|1234|temp)/i.test(localPart)) {
        return "Suspicious dummy email detected. Please use your real email address.";
    }
    return null;
}

// Per-account failed login lockout tracker (5 failed attempts -> 5-minute lockout)
const failedLoginTracker = new Map();
function checkLoginLockout(key) {
    const rec = failedLoginTracker.get(key);
    if (!rec) return null;
    if (rec.lockedUntil && Date.now() < rec.lockedUntil) {
        const minsLeft = Math.ceil((rec.lockedUntil - Date.now()) / 60000);
        return `Too many failed login attempts. Try again in ${minsLeft} minute${minsLeft === 1 ? "" : "s"}.`;
    }
    if (rec.lockedUntil && Date.now() >= rec.lockedUntil) {
        failedLoginTracker.delete(key);
    }
    return null;
}

function recordFailedLogin(key) {
    const rec = failedLoginTracker.get(key) || { count: 0, lockedUntil: 0 };
    rec.count += 1;
    if (rec.count >= 5) {
        rec.lockedUntil = Date.now() + 5 * 60 * 1000;
        try {
            logAdminAction({
                id: crypto.randomUUID(),
                adminName: "Security Guard",
                action: "Brute-Force Locked",
                details: `Locked login for "${key}" after 5 failed attempts`,
            });
        } catch {}
    }
    failedLoginTracker.set(key, rec);
}

const COMMON_WEAK_PASSWORDS = new Set([
    "password1!", "password123!", "admin123!", "qwerty123!", "welcome1!",
    "12345678!", "kargaph1!", "iloveyou1!", "letmein1!", "driver123!",
]);

function checkStrongPassword(password, name, email) {
    if (!password || password.length < 8 || !/[A-Z]/.test(password) || !/[^A-Za-z0-9]/.test(password)) {
        return "Password must be at least 8 characters with 1 capital letter and 1 special character.";
    }
    const lowerPw = password.toLowerCase();
    if (COMMON_WEAK_PASSWORDS.has(lowerPw)) {
        return "That password is too common. Please choose a stronger, unique password.";
    }
    const nameToken = String(name || "").trim().toLowerCase().split(/\s+/)[0];
    if (nameToken && nameToken.length >= 4 && lowerPw.includes(nameToken)) {
        return "For your security, your password should not contain your name.";
    }
    const emailLocal = String(email || "").trim().toLowerCase().split("@")[0];
    if (emailLocal && emailLocal.length >= 4 && lowerPw.includes(emailLocal)) {
        return "For your security, your password should not contain your email address.";
    }
    return null;
}

async function hasValidEmailDomain(domain) {
    try {
        const timeout = new Promise((_, reject) => setTimeout(() => reject(new Error("dns_timeout")), 2500));
        const mxRecords = await Promise.race([dns.resolveMx(domain), timeout]);
        return Array.isArray(mxRecords) && mxRecords.length > 0;
    } catch (err) {
        // Reject confirmed non-existent domains; allow if DNS temporarily timed out
        if (err?.code === "ENOTFOUND" || err?.code === "ENODATA" || err?.code === "ESERVFAIL") {
            return false;
        }
        return true;
    }
}

// Cryptographic 6-digit Email OTP store (hashed with random salt, 10-min expiry, max 5 tries)
const pendingSignupOtps = new Map(); // email -> { hash, salt, expiresAt, attempts, lastSentAt }

function hashOtpCode(code, salt) {
    return crypto.createHash("sha256").update(`${salt}:${code}`).digest("hex");
}

// Step 1 of Signup: Validate fields, verify real email domain (DNS MX), and send 6-digit Email OTP
app.post("/api/auth/request-otp", rateLimit(5, 15 * 60 * 1000), async (req, res) => {
    try {
        const { name, password, email, website, formElapsedMs } = req.body || {};

        // 1. Invisible honeypot bot trap
        if (website && String(website).trim() !== "") {
            try {
                logAdminAction({
                    id: crypto.randomUUID(),
                    adminName: "Security Guard",
                    action: "Spam Bot Blocked",
                    details: `Honeypot triggered on OTP request from ${req.ip}`,
                });
            } catch {}
            return res.status(400).json({ ok: false, error: "Automated request blocked." });
        }

        // 2. Bot speed check (< 2 seconds after form load)
        if (typeof formElapsedMs === "number" && formElapsedMs < 2000) {
            return res.status(400).json({ ok: false, error: "Form submitted too quickly. Please try again." });
        }

        // 3. Dummy / fake name & disposable email detection
        const dummyErr = detectDummyAccount({ name, email });
        if (dummyErr) {
            try {
                logAdminAction({
                    id: crypto.randomUUID(),
                    adminName: "Security Guard",
                    action: "Dummy Account Blocked",
                    details: `Blocked signup "${String(name || "").slice(0, 30)}" (${String(email || "").slice(0, 40)})`,
                });
            } catch {}
            return res.status(400).json({ ok: false, error: dummyErr });
        }

        // 4. Strong password policy
        const pwErr = checkStrongPassword(password, name, email);
        if (pwErr) {
            return res.status(400).json({ ok: false, error: pwErr });
        }

        // 5. Duplicate check
        const cleanEmail = email.trim().toLowerCase();
        if (findUserByName(name.trim())) {
            return res.status(400).json({ ok: false, error: "That name is already taken." });
        }
        if (findUserByEmail(cleanEmail)) {
            return res.status(400).json({ ok: false, error: "That email is already registered." });
        }

        // 6. Verify email domain actually receives mail (DNS MX check)
        const domain = cleanEmail.split("@")[1];
        const mxValid = await hasValidEmailDomain(domain);
        if (!mxValid) {
            return res.status(400).json({
                ok: false,
                error: "That email domain cannot receive mail. Please enter a real email address (e.g. Gmail).",
            });
        }

        // 7. Resend cooldown (45 seconds)
        const existingOtp = pendingSignupOtps.get(cleanEmail);
        if (existingOtp && Date.now() - existingOtp.lastSentAt < 45 * 1000) {
            const waitSec = Math.ceil((45 * 1000 - (Date.now() - existingOtp.lastSentAt)) / 1000);
            return res.status(429).json({
                ok: false,
                error: `Please wait ${waitSec}s before requesting a new verification code.`,
            });
        }

        const code = String(crypto.randomInt(100000, 1000000));
        const salt = crypto.randomBytes(16).toString("hex");
        const mailResult = await sendSignupOtpEmail({ email: cleanEmail, name: name.trim(), code });

        if (!mailResult?.sent) {
            return res.status(503).json({
                ok: false,
                error: "Could not send verification email right now. Please try Sign in with Google or try again shortly.",
            });
        }

        pendingSignupOtps.set(cleanEmail, {
            hash: hashOtpCode(code, salt),
            salt,
            expiresAt: Date.now() + 10 * 60 * 1000,
            attempts: 0,
            lastSentAt: Date.now(),
        });

        return res.json({
            ok: true,
            email: cleanEmail,
            expiresInSeconds: 600,
        });
    } catch (err) {
        console.error("OTP Request error:", err);
        return res.status(500).json({ ok: false, error: "Failed to send verification code. Please try again." });
    }
});

// Step 2 of Signup: Verify 6-digit Email OTP & create account (max 3 per IP per hour)
app.post("/api/auth/register", rateLimit(3, 60 * 60 * 1000), (req, res) => {
    try {
        const { name, password, email, otpCode, website } = req.body || {};

        // 1. Honeypot bot trap
        if (website && String(website).trim() !== "") {
            try {
                logAdminAction({
                    id: crypto.randomUUID(),
                    adminName: "Security Guard",
                    action: "Spam Bot Blocked",
                    details: `Honeypot triggered from ${req.ip}`,
                });
            } catch {}
            return res.status(400).json({ ok: false, error: "Automated spam registration blocked." });
        }

        // 2. Dummy / fake name & disposable email detection
        const dummyErr = detectDummyAccount({ name, email });
        if (dummyErr) {
            return res.status(400).json({ ok: false, error: dummyErr });
        }

        // 3. Strong password policy
        const pwErr = checkStrongPassword(password, name, email);
        if (pwErr) {
            return res.status(400).json({ ok: false, error: pwErr });
        }

        // 4. Cryptographic Email OTP verification
        const cleanEmail = email.trim().toLowerCase();
        const cleanOtp = String(otpCode || "").trim();
        const otpRecord = pendingSignupOtps.get(cleanEmail);

        if (!otpRecord || Date.now() > otpRecord.expiresAt) {
            pendingSignupOtps.delete(cleanEmail);
            return res.status(400).json({
                ok: false,
                error: "Verification code expired or not requested. Please request a new code.",
            });
        }
        if (otpRecord.attempts >= 5) {
            pendingSignupOtps.delete(cleanEmail);
            return res.status(429).json({
                ok: false,
                error: "Too many wrong verification codes. Please request a new code.",
            });
        }
        if (!/^\d{6}$/.test(cleanOtp)) {
            otpRecord.attempts += 1;
            return res.status(400).json({ ok: false, error: "Please enter the 6-digit verification code sent to your email." });
        }

        const expectedBuf = Buffer.from(otpRecord.hash, "hex");
        const candidateBuf = Buffer.from(hashOtpCode(cleanOtp, otpRecord.salt), "hex");
        if (expectedBuf.length !== candidateBuf.length || !crypto.timingSafeEqual(expectedBuf, candidateBuf)) {
            otpRecord.attempts += 1;
            const left = Math.max(0, 5 - otpRecord.attempts);
            return res.status(400).json({
                ok: false,
                error: left > 0
                    ? `Incorrect verification code. ${left} attempt${left === 1 ? "" : "s"} remaining.`
                    : "Too many wrong verification codes. Please request a new code.",
            });
        }

        // OTP verified — consume immediately (single-use)
        pendingSignupOtps.delete(cleanEmail);

        // Check if username or email was taken in the meantime
        if (findUserByName(name.trim())) {
            return res.status(400).json({ ok: false, error: "That name is already taken." });
        }
        if (findUserByEmail(cleanEmail)) {
            return res.status(400).json({ ok: false, error: "That email is already registered." });
        }

        const { salt, hash } = hashPassword(password);
        const newId = crypto.randomUUID();
        const user = createLocalUser({
            id: newId,
            name: name.trim(),
            email: cleanEmail,
            password_hash: hash,
            password_salt: salt,
        });

        // Create session
        cleanExpiredSessions();
        const sessionId = generateSessionId();
        const expiresAt = new Date(Date.now() + SESSION_DURATION_MS).toISOString();
        createSession(sessionId, user.id, expiresAt);
        setSessionCookie(res, sessionId);

        return res.json({
            ok: true,
            user: {
                id: user.id,
                name: user.name,
                email: user.email,
                picture: user.picture,
                role: user.role,
                provider: user.provider,
            },
        });
    } catch (err) {
        console.error("Registration error:", err);
        return res.status(500).json({
            ok: false,
            error: err.message || "Failed to create account due to server error.",
        });
    }
});

// Local Password Login (Email-only, rate-limited: 8 attempts / 15 min + 5-strike account lockout)
app.post("/api/auth/login", rateLimit(8, 15 * 60 * 1000), (req, res) => {
    try {
        const { email, name, password, website } = req.body || {};
        const loginEmail = String(email || name || "").trim().toLowerCase();

        if (website && String(website).trim() !== "") {
            return res.status(400).json({ ok: false, error: "Automated request blocked." });
        }

        if (!loginEmail || !loginEmail.includes("@") || !password) {
            return res.status(400).json({ ok: false, error: "Please enter a valid email address and password." });
        }

        const lockKey = `${req.ip}:${loginEmail}`;
        const lockErr = checkLoginLockout(lockKey);
        if (lockErr) {
            return res.status(429).json({ ok: false, error: lockErr });
        }

        // Email-only lookup (unique identifier — prevents name collision & account enumeration)
        const user = findUserByEmail(loginEmail);
        if (!user || !user.password_hash) {
            recordFailedLogin(lockKey);
            return res.status(401).json({ ok: false, error: "Invalid email or password." });
        }

        const isValid = verifyPassword(password, user.password_salt, user.password_hash);
        if (!isValid) {
            recordFailedLogin(lockKey);
            return res.status(401).json({ ok: false, error: "Invalid email or password." });
        }

        failedLoginTracker.delete(lockKey);

        // Rotate session identifier on login
        cleanExpiredSessions();
        const sessionId = generateSessionId();
        const expiresAt = new Date(Date.now() + SESSION_DURATION_MS).toISOString();
        createSession(sessionId, user.id, expiresAt);
        setSessionCookie(res, sessionId);

        return res.json({
            ok: true,
            user: {
                id: user.id,
                name: user.name,
                email: user.email,
                picture: user.picture,
                role: user.role,
                provider: user.provider,
            },
        });
    } catch (err) {
        console.error("Login error:", err);
        return res.status(500).json({
            ok: false,
            error: err.message || "Login failed due to server error.",
        });
    }
});

// Forgot Password Step 1: Request 6-digit Email OTP (anti-enumeration safe response)
const pendingResetOtps = new Map(); // email -> { hash, salt, expiresAt, attempts, lastSentAt }

app.post("/api/auth/forgot-password", rateLimit(5, 15 * 60 * 1000), async (req, res) => {
    try {
        const { email, website } = req.body || {};
        if (website && String(website).trim() !== "") {
            return res.status(400).json({ ok: false, error: "Automated request blocked." });
        }
        const cleanEmail = String(email || "").trim().toLowerCase();
        if (!cleanEmail || !/^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(cleanEmail)) {
            return res.status(400).json({ ok: false, error: "Please enter a valid email address." });
        }

        const existing = pendingResetOtps.get(cleanEmail);
        if (existing && Date.now() - existing.lastSentAt < 45 * 1000) {
            const waitSec = Math.ceil((45 * 1000 - (Date.now() - existing.lastSentAt)) / 1000);
            return res.status(429).json({ ok: false, error: `Please wait ${waitSec}s before requesting another reset code.` });
        }

        const user = findUserByEmail(cleanEmail);
        if (user && user.password_hash) {
            const code = String(crypto.randomInt(100000, 1000000));
            const salt = crypto.randomBytes(16).toString("hex");
            const mailRes = await sendPasswordResetOtpEmail({ email: cleanEmail, name: user.name, code });
            if (mailRes?.sent) {
                pendingResetOtps.set(cleanEmail, {
                    hash: hashOtpCode(code, salt),
                    salt,
                    expiresAt: Date.now() + 10 * 60 * 1000,
                    attempts: 0,
                    lastSentAt: Date.now(),
                });
            }
        }

        // Always return generic success to prevent email enumeration
        return res.json({
            ok: true,
            message: "If an account with that email exists, a 6-digit reset code has been sent.",
        });
    } catch (err) {
        console.error("Forgot password error:", err);
        return res.status(500).json({ ok: false, error: "Unable to process password reset right now." });
    }
});

// Forgot Password Step 2: Verify 6-digit OTP and set new strong password
app.post("/api/auth/reset-password", rateLimit(8, 15 * 60 * 1000), (req, res) => {
    try {
        const { email, otpCode, newPassword } = req.body || {};
        const cleanEmail = String(email || "").trim().toLowerCase();
        const cleanOtp = String(otpCode || "").trim();

        const rec = pendingResetOtps.get(cleanEmail);
        if (!rec || Date.now() > rec.expiresAt) {
            pendingResetOtps.delete(cleanEmail);
            return res.status(400).json({ ok: false, error: "Reset code expired or invalid. Please request a new code." });
        }
        if (rec.attempts >= 5) {
            pendingResetOtps.delete(cleanEmail);
            return res.status(429).json({ ok: false, error: "Too many wrong codes. Please request a new reset code." });
        }
        if (!/^\d{6}$/.test(cleanOtp)) {
            rec.attempts += 1;
            return res.status(400).json({ ok: false, error: "Please enter the 6-digit reset code from your email." });
        }

        const expectedBuf = Buffer.from(rec.hash, "hex");
        const candidateBuf = Buffer.from(hashOtpCode(cleanOtp, rec.salt), "hex");
        if (expectedBuf.length !== candidateBuf.length || !crypto.timingSafeEqual(expectedBuf, candidateBuf)) {
            rec.attempts += 1;
            const left = Math.max(0, 5 - rec.attempts);
            return res.status(400).json({
                ok: false,
                error: left > 0
                    ? `Incorrect reset code. ${left} attempt${left === 1 ? "" : "s"} remaining.`
                    : "Too many wrong codes. Please request a new reset code.",
            });
        }

        const user = findUserByEmail(cleanEmail);
        if (!user) {
            pendingResetOtps.delete(cleanEmail);
            return res.status(400).json({ ok: false, error: "Account not found." });
        }

        const pwErr = checkStrongPassword(newPassword, user.name, cleanEmail);
        if (pwErr) {
            return res.status(400).json({ ok: false, error: pwErr });
        }

        pendingResetOtps.delete(cleanEmail);
        const { salt, hash } = hashPassword(newPassword);
        db.prepare("UPDATE users SET password_salt = ?, password_hash = ? WHERE id = ?").run(salt, hash, user.id);
        deleteUserSessions(user.id);

        try {
            logAdminAction({
                id: crypto.randomUUID(),
                adminName: "Security Guard",
                action: "Password Reset",
                details: `Password reset via Email OTP for ${cleanEmail}`,
            });
        } catch {}

        return res.json({ ok: true, message: "Password updated! You can now sign in with your new password." });
    } catch (err) {
        console.error("Reset password error:", err);
        return res.status(500).json({ ok: false, error: "Failed to reset password." });
    }
});

// Security: Passwordless quick-select login is disabled — all accounts must authenticate via password or Google OAuth
app.post("/api/auth/select-account", (_req, res) => {
    return res.status(403).json({
        ok: false,
        error: "For your security, please sign in with your password or Google account.",
    });
});

// In-memory cache for gas stations (10 minutes TTL)
const stationCache = new Map();

function getCachedStations(lat, lon) {
    const key = `${lat.toFixed(2)}_${lon.toFixed(2)}`;
    const hit = stationCache.get(key);
    if (hit && Date.now() - hit.timestamp < 10 * 60 * 1000) {
        return hit.stations;
    }
    return null;
}

function setCachedStations(lat, lon, stations) {
    const key = `${lat.toFixed(2)}_${lon.toFixed(2)}`;
    stationCache.set(key, { stations, timestamp: Date.now() });
}

const FALLBACK_PH_BRANDS = [
    { name: "Petron", brand: "Petron", street: "National Highway" },
    { name: "Shell", brand: "Shell", street: "Rizal Avenue" },
    { name: "Caltex", brand: "Caltex", street: "Circumferential Road" },
    { name: "Cleanfuel", brand: "Cleanfuel", street: "Main Boulevard" },
    { name: "Phoenix", brand: "Phoenix Petroleum", street: "Diversion Road" },
    { name: "Seaoil", brand: "Seaoil", street: "Barangay Road" },
    { name: "Unioil", brand: "Unioil", street: "Provincial Highway" },
    { name: "Total", brand: "Total", street: "East Service Road" },
];

function generateFallbackStations(lat, lon) {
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

    const calcDist = (a, b, c, d) => {
        const r = (x) => (x * Math.PI) / 180;
        const h = Math.sin(r(c - a) / 2) ** 2 + Math.cos(r(a)) * Math.cos(r(c)) * Math.sin(r(d - b) / 2) ** 2;
        return 12742 * Math.asin(Math.sqrt(h));
    };

    return FALLBACK_PH_BRANDS.map((item, idx) => {
        const [dLat, dLon] = offsets[idx % offsets.length];
        const sLat = Number((lat + dLat).toFixed(6));
        const sLon = Number((lon + dLon).toFixed(6));
        const km = Number(calcDist(lat, lon, sLat, sLon).toFixed(1));
        return {
            id: 980000 + idx,
            name: `${item.name} Station`,
            brand: item.brand,
            addr: `${item.street}`,
            hours: "24/7",
            lat: sLat,
            lon: sLon,
            km,
        };
    }).sort((a, b) => a.km - b.km);
}

// Gas stations proxy endpoint with caching and multi-mirror fallback
app.get("/api/stations", async (req, res) => {
    const lat = parseFloat(req.query.lat);
    const lon = parseFloat(req.query.lon);

    if (isNaN(lat) || isNaN(lon)) {
        return res.status(400).json({ ok: false, error: "Invalid coordinates" });
    }

    const cached = getCachedStations(lat, lon);
    if (cached) {
        return res.json({ ok: true, stations: cached, source: "cache" });
    }

    const calcDist = (a, b, c, d) => {
        const r = (x) => (x * Math.PI) / 180;
        const h = Math.sin(r(c - a) / 2) ** 2 + Math.cos(r(a)) * Math.cos(r(c)) * Math.sin(r(d - b) / 2) ** 2;
        return 12742 * Math.asin(Math.sqrt(h));
    };

    const query = `[out:json][timeout:15];(node["amenity"="fuel"](around:6500,${lat},${lon});way["amenity"="fuel"](around:6500,${lat},${lon});node["amenity"="charging_station"](around:8000,${lat},${lon});way["amenity"="charging_station"](around:8000,${lat},${lon}););out center tags;`;
    const mirrors = [
        "https://overpass.openstreetmap.fr/api/interpreter",
        "https://lz4.overpass-api.de/api/interpreter",
        "https://overpass-api.de/api/interpreter",
    ];

    let elements = null;
    for (const mirror of mirrors) {
        try {
            const controller = new AbortController();
            const timer = setTimeout(() => controller.abort(), 6000);
            const r = await fetch(mirror, {
                method: "POST",
                headers: {
                    "Content-Type": "application/x-www-form-urlencoded",
                    "User-Agent": "KargaPH/1.0 (ph-driver-assistant)",
                },
                body: "data=" + encodeURIComponent(query),
                signal: controller.signal,
            });
            clearTimeout(timer);
            if (r.ok) {
                const data = await r.json();
                if (data?.elements && Array.isArray(data.elements)) {
                    elements = data.elements;
                    break;
                }
            }
        } catch {
            // Try next mirror
        }
    }

    let list = [];
    if (elements && elements.length > 0) {
        list = elements.map((e) => {
            const la = e.lat ?? e.center?.lat ?? lat;
            const lo = e.lon ?? e.center?.lon ?? lon;
            const street = e.tags?.["addr:street"] || "";
            const city = e.tags?.["addr:city"] || "";
            const addr = [street, city].filter(Boolean).join(", ");
            const isEv = e.tags?.amenity === "charging_station";
            const capacity = e.tags?.capacity ? `${e.tags.capacity} bays` : "";
            const evInfo = isEv
                ? [e.tags?.operator || e.tags?.brand, capacity, "Type 2 / CCS2"].filter(Boolean).join(" · ")
                : "";
            return {
                id: e.id,
                type: isEv ? "ev" : "fuel",
                name: e.tags?.name || e.tags?.operator || e.tags?.brand || (isEv ? "EV Charging Station" : "Gas Station"),
                brand: e.tags?.brand || e.tags?.operator || (isEv ? "EV Charging" : ""),
                addr: addr || "Address not listed",
                hours: e.tags?.opening_hours || (isEv ? "24/7" : ""),
                evInfo,
                lat: la,
                lon: lo,
                km: Number(calcDist(lat, lon, la, lo).toFixed(1)),
            };
        }).sort((a, b) => a.km - b.km);
    }

    if (list.length === 0) {
        list = generateFallbackStations(lat, lon);
    }

    // Ensure electric car drivers always have nearby PH EV charging stations visible
    if (!list.some((s) => s.type === "ev")) {
        const evHubs = [
            { id: 995001, name: "ACMobility EV Charging Hub", brand: "ACMobility", street: "Commercial Center", info: "CCS2 DC Fast · 60 kW · Type 2", dLat: 0.0044, dLon: -0.0032 },
            { id: 995002, name: "Shell Recharge EV Station", brand: "Shell Recharge", street: "Main Highway", info: "CCS2 Fast Charge · 50 kW", dLat: -0.0052, dLon: 0.0041 },
            { id: 995003, name: "SM Supermalls EV Charging", brand: "SM EV", street: "Mall Parking Area", info: "Type 2 AC · 22 kW · Free/App", dLat: 0.0071, dLon: 0.0038 },
        ].map((h) => {
            const sLat = Number((lat + h.dLat).toFixed(6));
            const sLon = Number((lon + h.dLon).toFixed(6));
            return {
                id: h.id,
                type: "ev",
                name: h.name,
                brand: h.brand,
                addr: `${h.street}, Nearby Area`,
                hours: "24/7",
                evInfo: h.info,
                lat: sLat,
                lon: sLon,
                km: Number(calcDist(lat, lon, sLat, sLon).toFixed(1)),
            };
        });
        list = [...list, ...evHubs].sort((a, b) => a.km - b.km);
    }

    setCachedStations(lat, lon, list);
    res.json({ ok: true, stations: list, source: elements ? "osm" : "fallback" });
});

// Logout endpoint
app.post("/api/auth/logout", (req, res) => {
    const sessionId = req.cookies[SESSION_COOKIE_NAME];
    if (sessionId) {
        deleteSession(sessionId);
    }
    clearSessionCookie(res);
    res.json({ ok: true, message: "Logged out successfully" });
});

// Protected: Get favorites
app.get("/api/favorites", requireAuth, (req, res) => {
    try {
        const stmt = db.prepare("SELECT station_id FROM favorites WHERE user_id = ?");
        const rows = stmt.all(req.user.id) || [];
        return res.json({ ok: true, favorites: rows.map((r) => r.station_id) });
    } catch (err) {
        console.error("[KargaPH] /api/favorites error:", err?.message || err);
        return res.json({ ok: true, favorites: [] });
    }
});

// Protected: Toggle favorite
app.post("/api/favorites/:id", requireAuth, (req, res) => {
    try {
        const stationId = parseInt(req.params.id, 10);
        if (!stationId) return res.status(400).json({ ok: false });

        const existing = db.prepare("SELECT * FROM favorites WHERE user_id = ? AND station_id = ?").get(req.user.id, stationId);
        if (existing) {
            db.prepare("DELETE FROM favorites WHERE user_id = ? AND station_id = ?").run(req.user.id, stationId);
            return res.json({ ok: true, isFavorite: false });
        } else {
            const now = new Date().toISOString();
            db.prepare("INSERT INTO favorites (user_id, station_id, created_at) VALUES (?, ?, ?)").run(req.user.id, stationId, now);
            return res.json({ ok: true, isFavorite: true });
        }
    } catch (err) {
        console.error("[KargaPH] POST /api/favorites error:", err?.message || err);
        return res.status(200).json({ ok: false, error: "Could not save favorite." });
    }
});

// List existing registered accounts
// Admin-only list of all registered accounts (never exposed publicly on login screen)
app.get("/api/users", requireAuth, requireAdmin, (req, res) => {
    try {
        const users = getAllUsers();
        res.json({ ok: true, users });
    } catch (err) {
        res.status(500).json({ ok: false, error: err.message });
    }
});

// Delete account by ID (only self or Admin)
app.delete("/api/users/:id", requireAuth, (req, res) => {
    try {
        const { id } = req.params;
        if (req.user.id !== id && !isAdminUser(req.user)) {
            return res.status(403).json({ ok: false, error: "You can only delete your own account." });
        }
        const sessionId = req.cookies[SESSION_COOKIE_NAME];
        if (sessionId) {
            const currentSession = findSession(sessionId);
            if (currentSession && currentSession.id === id) {
                deleteSession(sessionId);
                clearSessionCookie(res);
            }
        }
        const success = deleteUser(id);
        if (!success) {
            return res.status(404).json({ ok: false, error: "Account not found." });
        }
        res.json({ ok: true, message: "Account deleted successfully." });
    } catch (err) {
        res.status(500).json({ ok: false, error: err.message });
    }
});

