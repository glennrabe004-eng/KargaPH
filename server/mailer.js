import nodemailer from "nodemailer";

function buildLoginEmailHtml({ name, email, loginTime, device }) {
  const safeName = (name || "Driver").replace(/[<>&"]/g, "");
  const safeDevice = (device || "Web Browser").replace(/[<>&"]/g, "");

  return `
  <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background: #0B1220; color: #FFFFFF; padding: 28px 16px;">
    <div style="max-width: 520px; margin: 0 auto; background: #121F2D; border: 1px solid #243447; border-radius: 14px; padding: 24px;">
      <div style="font-size: 22px; font-weight: 800; margin-bottom: 12px;">
        Karga<span style="color: #FD9911;">PH</span>
      </div>
      <h2 style="margin: 0 0 8px; font-size: 18px; color: #FFFFFF;">New Google Sign-In Alert</h2>
      <p style="margin: 0 0 18px; font-size: 14px; color: #8E9CAE; line-height: 1.5;">
        Hi <strong style="color: #FFFFFF;">${safeName}</strong>, your Google account (<strong style="color: #FFFFFF;">${email}</strong>) was just used to sign in to <strong style="color: #FD9911;">KargaPH</strong>.
      </p>
      <div style="background: #162334; border: 1px solid #243447; border-radius: 10px; padding: 14px; font-size: 13px; color: #DCE4EE; line-height: 1.7;">
        <div><strong>Time (PHT):</strong> ${loginTime}</div>
        <div><strong>Device:</strong> ${safeDevice}</div>
      </div>
      <p style="margin: 18px 0 0; font-size: 12px; color: #8E9CAE; line-height: 1.5;">
        If this was you, you can safely ignore this email. If you did not sign in, please review your Google account security settings.
      </p>
    </div>
  </div>`;
}

export async function sendGoogleLoginEmail({ email, name, userAgent }) {
  if (!email || !email.includes("@")) {
    return { sent: false, reason: "invalid_email" };
  }

  const loginTime = new Date().toLocaleString("en-PH", {
    timeZone: "Asia/Manila",
    dateStyle: "medium",
    timeStyle: "short",
  });
  const device = userAgent ? userAgent.slice(0, 120) : "Web Browser";
  const subject = "KargaPH Security Alert: New Google Sign-In";
  const html = buildLoginEmailHtml({ name, email, loginTime, device });
  const text = `Hi ${name || "Driver"},\n\nYour Google account (${email}) just signed in to KargaPH.\nTime (PHT): ${loginTime}\nDevice: ${device}\n\nIf this was not you, please check your Google account security settings.`;

  // Option 0: Brevo (Sendinblue) REST API (HTTPS port 443 — sends to ANY email on Render Free without a custom domain)
  const brevoKey = process.env.BREVO_API_KEY;
  if (brevoKey) {
    try {
      const senderEmail = process.env.BREVO_SENDER_EMAIL || process.env.GMAIL_USER || process.env.ADMIN_EMAIL || "glennbertrabe@gmail.com";
      const res = await fetch("https://api.brevo.com/v3/smtp/email", {
        method: "POST",
        headers: {
          "api-key": brevoKey,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          sender: { name: "KargaPH", email: senderEmail },
          to: [{ email, name: name || "Driver" }],
          subject,
          htmlContent: html,
          textContent: text,
        }),
      });
      if (res.ok) {
        return { sent: true, provider: "brevo" };
      }
      const errBody = await res.text().catch(() => "");
      console.error("[KargaPH Mailer] Brevo error:", res.status, errBody);
    } catch (err) {
      console.error("[KargaPH Mailer] Brevo fetch error:", err?.message || err);
    }
  }

  // Option 1: Resend REST API (HTTPS port 443 — works on Render Free, Vercel, etc.)
  const resendKey = process.env.RESEND_API_KEY;
  if (resendKey) {
    try {
      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${resendKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: process.env.MAIL_FROM || "KargaPH <onboarding@resend.dev>",
          to: [email],
          subject,
          text,
          html,
        }),
      });
      if (res.ok) {
        return { sent: true, provider: "resend" };
      }
      const errBody = await res.text().catch(() => "");
      console.error("[KargaPH Mailer] Resend error:", res.status, errBody);
    } catch (err) {
      console.error("[KargaPH Mailer] Resend fetch error:", err?.message || err);
    }
  }

  // Option 2: Gmail SMTP (GMAIL_USER + GMAIL_APP_PASSWORD) or generic SMTP
  const smtpUser = process.env.GMAIL_USER || process.env.SMTP_USER;
  const smtpPass = process.env.GMAIL_APP_PASSWORD || process.env.SMTP_PASS;
  const smtpHost = process.env.SMTP_HOST;

  if (smtpUser && smtpPass) {
    try {
      const transporter = smtpHost
        ? nodemailer.createTransport({
            host: smtpHost,
            port: Number(process.env.SMTP_PORT || 587),
            secure: process.env.SMTP_SECURE === "true",
            auth: { user: smtpUser, pass: smtpPass },
          })
        : nodemailer.createTransport({
            service: "gmail",
            auth: { user: smtpUser, pass: smtpPass },
          });

      await transporter.sendMail({
        from: process.env.MAIL_FROM || `KargaPH <${smtpUser}>`,
        to: email,
        subject,
        text,
        html,
      });

      return { sent: true, provider: smtpHost ? "smtp" : "gmail" };
    } catch (err) {
      console.error("[KargaPH Mailer] SMTP send error:", err?.message || err);
      return { sent: false, reason: err?.message || "smtp_error" };
    }
  }

  console.info(`[KargaPH Mailer] Login notification ready for ${email} (set RESEND_API_KEY or GMAIL_USER & GMAIL_APP_PASSWORD to deliver email).`);
  return { sent: false, reason: "not_configured" };
}

export async function sendSupportEmail({ name, email, category, subject, message, area, userAgent }) {
  const adminEmail = process.env.ADMIN_EMAIL || process.env.GMAIL_USER || process.env.SMTP_USER;
  if (!adminEmail) {
    return { sent: false, reason: "admin_email_not_configured" };
  }

  const esc = (v) => String(v || "").replace(/[<>&"]/g, "");
  const submittedAt = new Date().toLocaleString("en-PH", {
    timeZone: "Asia/Manila",
    dateStyle: "medium",
    timeStyle: "short",
  });
  const ticketId = `KP-${Date.now().toString(36).toUpperCase().slice(-6)}`;
  const mailSubject = `[KargaPH Support ${ticketId}] ${category || "General"}: ${subject || "User Report"}`;
  const html = `
  <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background: #0B1220; color: #FFFFFF; padding: 28px 16px;">
    <div style="max-width: 560px; margin: 0 auto; background: #121F2D; border: 1px solid #243447; border-radius: 14px; padding: 24px;">
      <div style="font-size: 22px; font-weight: 800; margin-bottom: 10px;">
        Karga<span style="color: #FD9911;">PH</span> <span style="font-size: 13px; color: #8E9CAE; font-weight: 600;">Support Ticket ${ticketId}</span>
      </div>
      <h2 style="margin: 0 0 12px; font-size: 17px; color: #FFFFFF;">${esc(subject || "Problem Report")}</h2>
      <div style="background: #162334; border: 1px solid #243447; border-radius: 10px; padding: 14px; font-size: 13px; color: #DCE4EE; line-height: 1.7; margin-bottom: 14px;">
        <div><strong>Category:</strong> ${esc(category || "General")}</div>
        <div><strong>From:</strong> ${esc(name || "Driver")} (${esc(email || "Not provided")})</div>
        <div><strong>Area:</strong> ${esc(area || "Unknown")}</div>
        <div><strong>Time (PHT):</strong> ${submittedAt}</div>
        <div><strong>Device:</strong> ${esc((userAgent || "Web Browser").slice(0, 120))}</div>
      </div>
      <div style="background: #0F1A28; border-left: 3px solid #FD9911; padding: 14px; border-radius: 6px; font-size: 14px; color: #FFFFFF; white-space: pre-wrap; line-height: 1.6;">${esc(message)}</div>
    </div>
  </div>`;
  const text = `KargaPH Support Ticket ${ticketId}\nCategory: ${category}\nFrom: ${name} (${email || "N/A"})\nArea: ${area || "Unknown"}\nTime (PHT): ${submittedAt}\n\n${message}`;

  const brevoKey = process.env.BREVO_API_KEY;
  if (brevoKey) {
    try {
      const senderEmail = process.env.BREVO_SENDER_EMAIL || process.env.GMAIL_USER || "glennbertrabe@gmail.com";
      const res = await fetch("https://api.brevo.com/v3/smtp/email", {
        method: "POST",
        headers: { "api-key": brevoKey, "Content-Type": "application/json" },
        body: JSON.stringify({
          sender: { name: "KargaPH Support", email: senderEmail },
          to: [{ email: adminEmail }],
          replyTo: email && email.includes("@") ? { email, name: name || "Driver" } : undefined,
          subject: mailSubject,
          htmlContent: html,
          textContent: text,
        }),
      });
      if (res.ok) return { sent: true, ticketId, provider: "brevo" };
    } catch {}
  }

  const resendKey = process.env.RESEND_API_KEY;
  if (resendKey) {
    try {
      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: `Bearer ${resendKey}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          from: process.env.MAIL_FROM || "KargaPH Support <onboarding@resend.dev>",
          to: [adminEmail],
          reply_to: email && email.includes("@") ? email : undefined,
          subject: mailSubject,
          text,
          html,
        }),
      });
      if (res.ok) return { sent: true, ticketId, provider: "resend" };
    } catch {}
  }

  const smtpUser = process.env.GMAIL_USER || process.env.SMTP_USER;
  const smtpPass = process.env.GMAIL_APP_PASSWORD || process.env.SMTP_PASS;
  const smtpHost = process.env.SMTP_HOST;

  if (smtpUser && smtpPass) {
    try {
      const transporter = smtpHost
        ? nodemailer.createTransport({
            host: smtpHost,
            port: Number(process.env.SMTP_PORT || 587),
            secure: process.env.SMTP_SECURE === "true",
            auth: { user: smtpUser, pass: smtpPass },
          })
        : nodemailer.createTransport({
            service: "gmail",
            auth: { user: smtpUser, pass: smtpPass },
          });

      await transporter.sendMail({
        from: process.env.MAIL_FROM || `KargaPH Support <${smtpUser}>`,
        to: adminEmail,
        replyTo: email && email.includes("@") ? email : undefined,
        subject: mailSubject,
        text,
        html,
      });

      return { sent: true, ticketId, provider: smtpHost ? "smtp" : "gmail" };
    } catch (err) {
      console.error("[KargaPH Support Mailer] SMTP error:", err?.message || err);
      return { sent: false, ticketId, reason: err?.message || "smtp_error" };
    }
  }

  return { sent: false, ticketId, reason: "not_configured" };
}

export async function sendAdminTicketReply({ toEmail, driverName, ticketId, subject, replyMessage, adminName }) {
  if (!toEmail || !toEmail.includes("@")) {
    return { sent: false, reason: "invalid_email" };
  }
  const smtpUser = process.env.GMAIL_USER || process.env.SMTP_USER;
  const smtpPass = process.env.GMAIL_APP_PASSWORD || process.env.SMTP_PASS;
  const smtpHost = process.env.SMTP_HOST;
  if (!smtpUser || !smtpPass) {
    return { sent: false, reason: "not_configured" };
  }

  const esc = (v) => String(v || "").replace(/[<>&"]/g, "");
  const mailSubject = `Re: [KargaPH Support ${ticketId}] ${subject || "Your Report"}`;
  const html = `
  <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background: #0B1220; color: #FFFFFF; padding: 28px 16px;">
    <div style="max-width: 540px; margin: 0 auto; background: #121F2D; border: 1px solid #243447; border-radius: 14px; padding: 24px;">
      <div style="font-size: 22px; font-weight: 800; margin-bottom: 10px;">
        Karga<span style="color: #FD9911;">PH</span> <span style="font-size: 13px; color: #8E9CAE; font-weight: 600;">Support Reply</span>
      </div>
      <p style="margin: 0 0 14px; font-size: 14px; color: #8E9CAE;">
        Hi <strong style="color: #FFFFFF;">${esc(driverName || "Driver")}</strong>, here is an update regarding ticket <strong style="color: #FD9911;">${esc(ticketId)}</strong>:
      </p>
      <div style="background: #162334; border-left: 3px solid #FD9911; padding: 14px; border-radius: 8px; font-size: 14px; color: #FFFFFF; white-space: pre-wrap; line-height: 1.6;">${esc(replyMessage)}</div>
      <p style="margin: 16px 0 0; font-size: 12px; color: #8E9CAE;">— ${esc(adminName || "KargaPH Admin")}</p>
    </div>
  </div>`;
  const text = `Hi ${driverName || "Driver"},\n\nUpdate on your KargaPH support ticket ${ticketId}:\n\n${replyMessage}\n\n— ${adminName || "KargaPH Admin"}`;

  try {
    const transporter = smtpHost
      ? nodemailer.createTransport({
          host: smtpHost,
          port: Number(process.env.SMTP_PORT || 587),
          secure: process.env.SMTP_SECURE === "true",
          auth: { user: smtpUser, pass: smtpPass },
        })
      : nodemailer.createTransport({
          service: "gmail",
          auth: { user: smtpUser, pass: smtpPass },
        });

    await transporter.sendMail({
      from: process.env.MAIL_FROM || `KargaPH Support <${smtpUser}>`,
      to: toEmail,
      subject: mailSubject,
      text,
      html,
    });
    return { sent: true };
  } catch (err) {
    console.error("[KargaPH Admin Reply Mailer] error:", err?.message || err);
    return { sent: false, reason: err?.message || "smtp_error" };
  }
}

export async function sendSignupOtpEmail({ email, name, code }) {
  if (!email || !email.includes("@") || !code) {
    return { sent: false, reason: "invalid_params" };
  }

  const esc = (v) => String(v || "").replace(/[<>&"]/g, "");
  const safeName = esc(name || "Driver");
  const safeCode = esc(code);
  const subject = `${safeCode} is your KargaPH verification code`;
  const html = `
  <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background: #0B1220; color: #FFFFFF; padding: 28px 16px;">
    <div style="max-width: 500px; margin: 0 auto; background: #121F2D; border: 1px solid #243447; border-radius: 14px; padding: 26px;">
      <div style="font-size: 22px; font-weight: 800; margin-bottom: 12px;">
        Karga<span style="color: #FD9911;">PH</span>
      </div>
      <h2 style="margin: 0 0 8px; font-size: 18px; color: #FFFFFF;">Verify your email address</h2>
      <p style="margin: 0 0 18px; font-size: 14px; color: #8E9CAE; line-height: 1.5;">
        Hi <strong style="color: #FFFFFF;">${safeName}</strong>, enter the 6-digit security code below to finish creating your KargaPH account:
      </p>
      <div style="background: #0F1A28; border: 1px solid rgba(253, 153, 17, 0.45); border-radius: 12px; padding: 18px; text-align: center; letter-spacing: 8px; font-size: 30px; font-weight: 800; color: #FD9911; margin-bottom: 18px;">
        ${safeCode}
      </div>
      <p style="margin: 0; font-size: 12px; color: #8E9CAE; line-height: 1.5;">
        This code expires in <strong>10 minutes</strong>. Never share this code with anyone. If you did not request this, you can safely ignore this email.
      </p>
    </div>
  </div>`;
  const text = `Hi ${name || "Driver"},\n\nYour KargaPH verification code is: ${code}\n\nThis code expires in 10 minutes. Never share it with anyone.`;

  // Option 0: Brevo REST API
  const brevoKey = process.env.BREVO_API_KEY;
  if (brevoKey) {
    try {
      const senderEmail = process.env.BREVO_SENDER_EMAIL || process.env.GMAIL_USER || process.env.ADMIN_EMAIL || "kargaph4@gmail.com";
      const res = await fetch("https://api.brevo.com/v3/smtp/email", {
        method: "POST",
        headers: { "api-key": brevoKey, "Content-Type": "application/json" },
        body: JSON.stringify({
          sender: { name: "KargaPH Security", email: senderEmail },
          to: [{ email, name: name || "Driver" }],
          subject,
          htmlContent: html,
          textContent: text,
        }),
      });
      if (res.ok) return { sent: true, provider: "brevo" };
      const errBody = await res.text().catch(() => "");
      console.error("[KargaPH OTP Mailer] Brevo error:", res.status, errBody);
    } catch (err) {
      console.error("[KargaPH OTP Mailer] Brevo fetch error:", err?.message || err);
    }
  }

  // Option 1: Resend REST API
  const resendKey = process.env.RESEND_API_KEY;
  if (resendKey) {
    try {
      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: `Bearer ${resendKey}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          from: process.env.MAIL_FROM || "KargaPH Security <onboarding@resend.dev>",
          to: [email],
          subject,
          text,
          html,
        }),
      });
      if (res.ok) return { sent: true, provider: "resend" };
    } catch {}
  }

  // Option 2: Gmail / SMTP
  const smtpUser = process.env.GMAIL_USER || process.env.SMTP_USER;
  const smtpPass = process.env.GMAIL_APP_PASSWORD || process.env.SMTP_PASS;
  const smtpHost = process.env.SMTP_HOST;
  if (smtpUser && smtpPass) {
    try {
      const transporter = smtpHost
        ? nodemailer.createTransport({
            host: smtpHost,
            port: Number(process.env.SMTP_PORT || 587),
            secure: process.env.SMTP_SECURE === "true",
            auth: { user: smtpUser, pass: smtpPass },
          })
        : nodemailer.createTransport({
            service: "gmail",
            auth: { user: smtpUser, pass: smtpPass },
          });
      await transporter.sendMail({
        from: process.env.MAIL_FROM || `KargaPH Security <${smtpUser}>`,
        to: email,
        subject,
        text,
        html,
      });
      return { sent: true, provider: smtpHost ? "smtp" : "gmail" };
    } catch (err) {
      console.error("[KargaPH OTP Mailer] SMTP error:", err?.message || err);
      return { sent: false, reason: err?.message || "smtp_error" };
    }
  }

  return { sent: false, reason: "not_configured" };
}

export async function sendPasswordResetOtpEmail({ email, name, code }) {
  if (!email || !email.includes("@") || !code) {
    return { sent: false, reason: "invalid_params" };
  }

  const esc = (v) => String(v || "").replace(/[<>&"]/g, "");
  const safeName = esc(name || "Driver");
  const safeCode = esc(code);
  const subject = `${safeCode} is your KargaPH password reset code`;
  const html = `
  <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background: #0B1220; color: #FFFFFF; padding: 28px 16px;">
    <div style="max-width: 500px; margin: 0 auto; background: #121F2D; border: 1px solid #243447; border-radius: 14px; padding: 26px;">
      <div style="font-size: 22px; font-weight: 800; margin-bottom: 12px;">
        Karga<span style="color: #FD9911;">PH</span>
      </div>
      <h2 style="margin: 0 0 8px; font-size: 18px; color: #FFFFFF;">Reset your password</h2>
      <p style="margin: 0 0 18px; font-size: 14px; color: #8E9CAE; line-height: 1.5;">
        Hi <strong style="color: #FFFFFF;">${safeName}</strong>, use the 6-digit security code below to reset your KargaPH password:
      </p>
      <div style="background: #0F1A28; border: 1px solid rgba(253, 153, 17, 0.45); border-radius: 12px; padding: 18px; text-align: center; letter-spacing: 8px; font-size: 30px; font-weight: 800; color: #FD9911; margin-bottom: 18px;">
        ${safeCode}
      </div>
      <p style="margin: 0; font-size: 12px; color: #8E9CAE; line-height: 1.5;">
        This code expires in <strong>10 minutes</strong>. If you did not request a password reset, you can safely ignore this email—your account remains secure.
      </p>
    </div>
  </div>`;
  const text = `Hi ${name || "Driver"},\n\nYour KargaPH password reset code is: ${code}\n\nThis code expires in 10 minutes. If you did not request this, ignore this email.`;

  const brevoKey = process.env.BREVO_API_KEY;
  if (brevoKey) {
    try {
      const senderEmail = process.env.BREVO_SENDER_EMAIL || process.env.GMAIL_USER || process.env.ADMIN_EMAIL || "kargaph4@gmail.com";
      const res = await fetch("https://api.brevo.com/v3/smtp/email", {
        method: "POST",
        headers: { "api-key": brevoKey, "Content-Type": "application/json" },
        body: JSON.stringify({
          sender: { name: "KargaPH Security", email: senderEmail },
          to: [{ email, name: name || "Driver" }],
          subject,
          htmlContent: html,
          textContent: text,
        }),
      });
      if (res.ok) return { sent: true, provider: "brevo" };
    } catch {}
  }

  const resendKey = process.env.RESEND_API_KEY;
  if (resendKey) {
    try {
      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: `Bearer ${resendKey}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          from: process.env.MAIL_FROM || "KargaPH Security <onboarding@resend.dev>",
          to: [email],
          subject,
          text,
          html,
        }),
      });
      if (res.ok) return { sent: true, provider: "resend" };
    } catch {}
  }

  const smtpUser = process.env.GMAIL_USER || process.env.SMTP_USER;
  const smtpPass = process.env.GMAIL_APP_PASSWORD || process.env.SMTP_PASS;
  const smtpHost = process.env.SMTP_HOST;
  if (smtpUser && smtpPass) {
    try {
      const transporter = smtpHost
        ? nodemailer.createTransport({
            host: smtpHost,
            port: Number(process.env.SMTP_PORT || 587),
            secure: process.env.SMTP_SECURE === "true",
            auth: { user: smtpUser, pass: smtpPass },
          })
        : nodemailer.createTransport({
            service: "gmail",
            auth: { user: smtpUser, pass: smtpPass },
          });
      await transporter.sendMail({
        from: process.env.MAIL_FROM || `KargaPH Security <${smtpUser}>`,
        to: email,
        subject,
        text,
        html,
      });
      return { sent: true, provider: smtpHost ? "smtp" : "gmail" };
    } catch (err) {
      return { sent: false, reason: err?.message || "smtp_error" };
    }
  }

  return { sent: false, reason: "not_configured" };
}

