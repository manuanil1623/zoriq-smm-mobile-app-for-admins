# ZORIQ Inbox — Mobile Inquiry & Direct Reply App

A separate, mobile-first installable app (PWA) for **ZORIQ** to view every inquiry submitted on the website (with full sender contact details) and reply directly from your phone.

## Features

- **Full Sender Details**: Displays sender's Full Name, Business Name, Email Address (tap to copy or email), Phone / WhatsApp Number (tap to copy, call, or open WhatsApp), Service Required, Budget, Project Description, and Timestamp.
- **Direct In-App Email Reply**: Compose and send replies directly from `zoriq556@gmail.com` via `/api/reply` (Vercel or Netlify serverless function) + native `mailto:` fallback and reply history tracking.
- **Realtime Sync**: Subscribes to Supabase `contact_inquiries` so new website submissions appear automatically.
- **PIN Lock Screen**: Protects client inquiry data behind an admin PIN (`VITE_ADMIN_PIN`, default `2026`).
- **Installable Mobile App (PWA)**: Installable on Android (Chrome → Install App) and iPhone (Safari → Share → Add to Home Screen) for a standalone full-screen mobile app experience.

## Setup

1. **Database (Supabase)**:
   Run `supabase-schema.sql` in your Supabase SQL Editor. Use the same `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` on both the main ZORIQ website and this app.

2. **Environment Variables**:
   Copy `.env.example` to `.env` (and configure in Vercel or Netlify):
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
   - `VITE_ADMIN_PIN` & `ADMIN_PIN`
   - `GMAIL_USER=zoriq556@gmail.com`
   - `GMAIL_APP_PASSWORD` (Google Account → Security → 2-Step Verification → App Passwords)

3. **Run Locally**:
   ```bash
   npm install
   npm run dev
   ```
   Open on your phone or browser at `http://localhost:5175`.
