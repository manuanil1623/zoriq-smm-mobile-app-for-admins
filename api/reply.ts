import nodemailer from "nodemailer";

interface ReplyRequestBody {
  to?: string;
  recipientName?: string;
  subject?: string;
  message?: string;
}

export default async function handler(req: any, res: any) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const configuredPin = process.env.ADMIN_PIN || process.env.VITE_ADMIN_PIN;
  const providedPin = req.headers["x-admin-pin"];
  if (configuredPin && providedPin !== configuredPin) {
    return res.status(401).json({ error: "Unauthorized: invalid admin PIN" });
  }

  const body: ReplyRequestBody =
    typeof req.body === "string" ? JSON.parse(req.body) : req.body || {};
  const { to, recipientName, subject, message } = body;

  if (!to || !subject || !message) {
    return res
      .status(400)
      .json({ error: "Recipient email, subject, and message are required." });
  }

  // Option 1: Resend API
  const resendKey = process.env.RESEND_API_KEY;
  const fromEmail =
    process.env.REPLY_FROM_EMAIL || process.env.GMAIL_USER || "zoriq556@gmail.com";

  if (resendKey) {
    const r = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${resendKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: `ZORIQ <${fromEmail}>`,
        to: [to],
        reply_to: fromEmail,
        subject,
        text: message,
      }),
    });

    if (!r.ok) {
      const errText = await r.text();
      return res.status(502).json({ error: `Resend error: ${errText}` });
    }

    return res.status(200).json({ ok: true, provider: "resend" });
  }

  // Option 2: Gmail SMTP via Nodemailer (recommended for zoriq556@gmail.com)
  const gmailUser = process.env.GMAIL_USER;
  const gmailPass = process.env.GMAIL_APP_PASSWORD;

  if (gmailUser && gmailPass) {
    const transporter = nodemailer.createTransport({
      service: "gmail",
      auth: {
        user: gmailUser,
        pass: gmailPass,
      },
    });

    await transporter.sendMail({
      from: `"ZORIQ" <${gmailUser}>`,
      to: recipientName ? `"${recipientName}" <${to}>` : to,
      replyTo: gmailUser,
      subject,
      text: message,
    });

    return res.status(200).json({ ok: true, provider: "gmail" });
  }

  return res.status(501).json({
    error:
      "Email provider not configured. Set GMAIL_USER + GMAIL_APP_PASSWORD or RESEND_API_KEY in environment variables.",
  });
}
