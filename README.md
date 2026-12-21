# KargaPH

### A Progressive Web Application for Real-Time Gas Station and EV Charging Station Locator with Crowdsourced Fuel Price Monitoring and GPS Navigation

![KargaPH Laptop and Mobile Preview](public/kargaph-promo-mockup.jpg)

**Live Demo:** https://kargaph.onrender.com  
**Tagline:** *Hanap gas. Tuloy ang biyahe.*

---

## Overview
**KargaPH** is an installable cross-platform Progressive Web Application (PWA) built for Filipino motorists—supporting motorcycles, cars, jeepneys, trucks, and electric vehicles (EVs). It helps drivers locate nearby gas stations and EV charging hubs across the Philippines, compare crowdsourced fuel prices, estimate trip fuel costs, and navigate live with voice alerts.

## Core Features
- **Instant Guest Map Preview (No Login Wall):** Open KargaPH and immediately search nearby gas stations and EV charging hubs across the Philippines—sign in only when saving favorites or submitting reports.
- **Verified Crowdsourced Fuel Prices:** Report Unleaded (91), Premium (95), and Diesel prices with automatic **Last Updated** timestamps, **Fresh / Recent / May be outdated** badges, community **Confirm Price** upvotes, and **Cheapest Nearby** sorting.
- **Live GPS Routing & Voice Alerts:** Turn-by-turn OSRM navigation for motorcycles, cars, jeepneys, and trucks with English (PH) & Filipino/Tagalog voice alerts, plus one-tap handoff to Google Maps or Waze.
- **Tight Account Security & Legal Compliance:** Email-only sign-in, Google OAuth 2.0 with login alerts, 6-digit Email OTP verification & password reset, DNS mail-domain checks, rate limiting, and built-in Privacy Policy (PH RA 10173) & Terms of Service.
- **Installable PWA & Admin Dashboard:** Works full-screen on Android/iOS with offline caching, backed by an Admin Dashboard for live analytics, verified stations, PH Tuesday fuel advisories, and support tickets.

## Tech Stack
- **Frontend:** React 18, Vite, Leaflet / React-Leaflet, `@react-oauth/google`, PWA (Service Worker + Web App Manifest)
- **Backend:** Node.js (22+), Express 5, SQLite (`node:sqlite`), Brevo / Resend / Nodemailer

## Running Locally
```bash
npm install
npm run dev
```
Open http://localhost:5173 in your browser.
