# KargaPH

### A Progressive Web Application for Real-Time Gas Station and EV Charging Station Locator with Crowdsourced Fuel Price Monitoring and GPS Navigation

![KargaPH Laptop and Mobile Preview](public/kargaph-promo-mockup.jpg)

**Live Demo:** https://kargaph.onrender.com  
**Tagline:** *Hanap gas. Tuloy ang biyahe.*

---

## Overview
**KargaPH** is an installable cross-platform Progressive Web Application (PWA) built for Filipino motorists—supporting motorcycles, cars, jeepneys, trucks, and electric vehicles (EVs). It helps drivers locate nearby gas stations and EV charging hubs across the Philippines, compare crowdsourced fuel prices, estimate trip fuel costs, and navigate live with voice alerts.

## Key Features
- **Real-Time Gas Station & EV Charging Locator**: Interactive Leaflet map with Google Maps, Satellite, and OpenStreetMap layers, Philippine city/highway search, and quick brand/EV/24/7 filters.
- **Live GPS Navigation & Voice Alerts**: Route planning via OSRM with vehicle-based ETA, trip fuel cost estimation, and built-in Web Speech API voice alerts (English PH & Filipino/Tagalog), plus one-tap handoff to Google Maps or Waze.
- **Crowdsourced Fuel Prices, Amenities & Ratings**: Drivers can report Unleaded (91), Premium (95), and Diesel prices, sort by cheapest fuel nearby, tag station amenities, and submit 1–5 star ratings.
- **Driver Profile & Maintenance Reminders**: Customizable driver avatars (Man/Woman Driver or Google Photo), fuel expense & refuel log, and Vehicle Maintenance / PH LTO Registration renewal reminders.
- **Roadside SOS & Notification Center**: One-tap Philippine emergency/expressway hotlines (911, MMDA 136, NLEX, SLEX, CALAX, Red Cross 143), nearby vulcanizing shop finder, and header Notification Bell.
- **Installable Mobile PWA (Android & iOS)**: Works full-screen on mobile home screens with offline station caching.
- **Admin Dashboard**: Live user traffic analytics, 7-day usage charts, registered driver & session management, support tickets with in-app email replies, verified gas/EV station manager, live PH fuel advisories, and site-wide broadcasts.

## Tech Stack
- **Frontend:** React 18, Vite, Leaflet / React-Leaflet, `@react-oauth/google`, PWA (Service Worker + Web App Manifest)
- **Backend:** Node.js (22+), Express 5, SQLite (`node:sqlite`), Brevo / Resend / Nodemailer

## Running Locally
```bash
npm install
npm run dev
```
Open http://localhost:5173 in your browser.
