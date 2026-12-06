import crypto from "node:crypto";
import dotenv from "dotenv";
import { OAuth2Client } from "google-auth-library";

dotenv.config({ override: true });

// Helper to determine if a real Google Client ID is configured
export function isValidGoogleClientId(id) {
    if (!id || typeof id !== "string") return false;
    const trimmed = id.trim();
    if (
        trimmed === "" ||
        trimmed === "missing" ||
        trimmed.includes("your-client-id") ||
        trimmed.includes("PASTE_YOUR_") ||
        trimmed.includes("YOUR_GOOGLE_CLIENT_ID") ||
        trimmed.includes("[PASTE_YOUR") ||
        trimmed.includes("your-google-client-id") ||
        trimmed.length < 25
    ) {
        return false;
    }
    return true;
}

// Password security using native scrypt with timing-safe comparison
export function hashPassword(password) {
    const salt = crypto.randomBytes(16).toString("hex");
    const hash = crypto.scryptSync(password, salt, 64).toString("hex");
    return { salt, hash };
}

export function verifyPassword(password, salt, storedHash) {
    if (!password || !salt || !storedHash) return false;
    try {
        const hash = crypto.scryptSync(password, salt, 64).toString("hex");
        return crypto.timingSafeEqual(Buffer.from(hash, "hex"), Buffer.from(storedHash, "hex"));
    } catch {
        return false;
    }
}

// Generate cryptographically secure session IDs
export function generateSessionId() {
    return crypto.randomBytes(32).toString("hex");
}

// Google ID token verification
export async function verifyGoogleToken(idToken, explicitClientId) {
    const clientId = explicitClientId || process.env.GOOGLE_CLIENT_ID || process.env.VITE_GOOGLE_CLIENT_ID;

    if (!isValidGoogleClientId(clientId)) {
        const error = new Error("Google Client ID is not configured in server environment.");
        error.code = "MISSING_CLIENT_ID";
        throw error;
    }

    if (!idToken) {
        const error = new Error("No Google ID token provided.");
        error.code = "MISSING_TOKEN";
        throw error;
    }

    const client = new OAuth2Client(clientId);

    try {
        const ticket = await client.verifyIdToken({
            idToken,
            audience: clientId,
        });

        const payload = ticket.getPayload();
        if (!payload) {
            throw new Error("Unable to retrieve Google user payload.");
        }

        // Verify issuer
        if (payload.iss !== "accounts.google.com" && payload.iss !== "https://accounts.google.com") {
            throw new Error(`Invalid Google token issuer: ${payload.iss}`);
        }

        // Verify token expiration
        const now = Math.floor(Date.now() / 1000);
        if (payload.exp < now) {
            throw new Error("Google ID token has expired.");
        }

        return {
            sub: payload.sub,
            email: payload.email,
            email_verified: payload.email_verified,
            name: payload.name || payload.given_name || payload.email.split("@")[0],
            picture: payload.picture || null,
        };
    } catch (err) {
        const error = new Error(`Google verification failed: ${err.message}`);
        error.code = "VERIFICATION_FAILED";
        error.originalError = err;
        throw error;
    }
}
