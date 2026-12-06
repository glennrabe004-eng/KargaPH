import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { app } from "./server/app.js";

export default defineConfig({
    plugins: [
        react(),
        {
            name: "kargaph-api-middleware",
            configureServer(server) {
                server.middlewares.use(app);
            },
        },
    ],
    server: {
        host: true,
        port: 5173,
    },
});
