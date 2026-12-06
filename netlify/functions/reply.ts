import nodemailer from "nodemailer";

export const handler = async (event: any) => {
  if (event.httpMethod !== "POST") {
    return {
      statusCode: 405,
      body: JSON.stringify({ error: "Method not allowed" }),
    };
  }

  const configuredPin = process.env.ADMIN_PIN || process.env.VITE_ADMIN_PIN;
  const providedPin =
    event.headers?.["x-admin-pin"] || event.headers?.["X-Admin-Pin"];
  if (configuredPin && providedPin !== configuredPin) {
    return {
      statusCode: 401,
      body: JSON.stringify({ error: "Unauthorized: invalid admin PIN" }),
    };
  }

  const body = event.body ? JSON.parse(event.body) : {};
  const { to, recipientName, subject, message } = body;

  if (!to || !subject || !message) {
    return {
      statusCode: 400,
      body: JSON.stringify({
        error: "Recipient email, subject, and message are required.",
      }),
    };
  }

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
      return {
        statusCode: 502,
        body: JSON.stringify({ error: `Resend error: ${errText}` }),
      };
    }

    return {
      statusCode: 200,
      body: JSON.stringify({ ok: true, provider: "resend" }),
    };
  }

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

    return {
      statusCode: 200,
      body: JSON.stringify({ ok: true, provider: "gmail" }),
    };
  }

  return {
    statusCode: 501,
    body: JSON.stringify({
      error:
        "Email provider not configured. Set GMAIL_USER + GMAIL_APP_PASSWORD or RESEND_API_KEY in environment variables.",
    }),
  };
};
