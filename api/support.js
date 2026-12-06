import { sendSupportEmail } from "../server/mailer.js";

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ ok: false, error: "Method not allowed" });
  }

  try {
    const { name, email, category, subject, message, area } = req.body || {};
    if (!message || !String(message).trim()) {
      return res.status(400).json({ ok: false, error: "Please describe your issue." });
    }

    const result = await sendSupportEmail({
      name,
      email,
      category,
      subject,
      message: String(message).trim().slice(0, 2000),
      area,
      userAgent: req.headers["user-agent"] || "",
    });

    return res.status(200).json({ ok: true, ...result });
  } catch (err) {
    return res.status(500).json({ ok: false, sent: false, reason: err?.message || "server_error" });
  }
}
