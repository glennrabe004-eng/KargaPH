import { sendGoogleLoginEmail } from "../server/mailer.js";

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ ok: false, error: "Method not allowed" });
  }

  try {
    const { email, name, siteUrl } = req.body || {};
    if (!email) {
      return res.status(400).json({ ok: false, error: "Email is required" });
    }

    const result = await sendGoogleLoginEmail({
      email,
      name,
      siteUrl: siteUrl || req.headers.origin || "KargaPH",
      userAgent: req.headers["user-agent"] || "",
    });

    return res.status(200).json({ ok: true, ...result });
  } catch (err) {
    return res.status(500).json({ ok: false, sent: false, reason: err?.message || "server_error" });
  }
}
