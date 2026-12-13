import path from "node:path";
import { fileURLToPath } from "node:url";
import express from "express";
import { app } from "./app.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = process.env.PORT || 5000;

// In production, serve built frontend assets from dist
const distPath = path.join(__dirname, "..", "dist");
app.use(express.static(distPath));

// For SPA routing in production (Express 5 compatible)
app.use((req, res, next) => {
    if (req.method !== "GET" || req.path.startsWith("/api/")) return next();
    res.sendFile(path.join(distPath, "index.html"), (err) => {
        if (err) next(err);
    });
});

// Global Express error handler — prevents unhandled exceptions from showing raw HTTP 500 crashes
app.use((err, req, res, _next) => {
    console.error("[KargaPH Server Error]", req.method, req.path, err?.message || err);
    if (req.path.startsWith("/api/")) {
        return res.status(err?.status || 500).json({
            ok: false,
            error: "Temporary server error. Please try again.",
        });
    }
    res.sendFile(path.join(distPath, "index.html"), (sendErr) => {
        if (sendErr) {
            res.status(500).send("KargaPH is restarting. Please refresh in a moment.");
        }
    });
});

app.listen(PORT, () => {
    console.log(`[KargaPH Server] Backend running on http://localhost:${PORT}`);
});
