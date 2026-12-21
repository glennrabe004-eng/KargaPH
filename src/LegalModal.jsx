import { IconX } from "./icons.jsx";

export default function LegalModal({ tab = "privacy", onClose, onSwitchTab }) {
  const isPrivacy = tab === "privacy";

  return (
    <div className="kp-modal-backdrop" onClick={onClose} role="dialog" aria-modal="true" aria-label={isPrivacy ? "Privacy Policy" : "Terms of Service"}>
      <div className="kp-legal-modal" onClick={(e) => e.stopPropagation()}>
        <div className="kp-legal-header">
          <div>
            <h2 className="kp-legal-title">
              Karga<span style={{ color: "var(--accent)" }}>PH</span> {isPrivacy ? "Privacy Policy" : "Terms of Service"}
            </h2>
            <div className="kp-legal-meta">Effective 2026 · Compliant with PH Data Privacy Act (RA 10173)</div>
          </div>
          <button type="button" className="kp-legal-close" onClick={onClose} aria-label="Close">
            <IconX size={18} />
          </button>
        </div>

        <div className="kp-legal-tabs">
          <button
            type="button"
            className={`kp-legal-tab ${isPrivacy ? "active" : ""}`}
            onClick={() => onSwitchTab?.("privacy")}
          >
            Privacy Policy
          </button>
          <button
            type="button"
            className={`kp-legal-tab ${!isPrivacy ? "active" : ""}`}
            onClick={() => onSwitchTab?.("terms")}
          >
            Terms of Service
          </button>
        </div>

        <div className="kp-legal-body">
          {isPrivacy ? (
            <>
              <h4>1. Information We Collect</h4>
              <p>
                KargaPH collects only the data needed to provide gas station &amp; EV charging station lookup, live navigation, and account features:
              </p>
              <ul>
                <li><strong>Account Details:</strong> Your name, email address, and profile photo (when signing in with Google OAuth 2.0 or Email OTP).</li>
                <li><strong>GPS Location:</strong> Used only while you search nearby stations or run live turn-by-turn navigation. You may browse or search cities manually without sharing GPS.</li>
                <li><strong>Driver Preferences &amp; Logs:</strong> Saved favorite stations, crowdsourced fuel price reports, vehicle profile, and maintenance reminders.</li>
              </ul>

              <h4>2. How We Use Your Data</h4>
              <p>
                We use your information strictly to locate nearby fuel and EV charging stations, send security sign-in alerts and 6-digit OTP verification codes, respond to Help &amp; Support tickets, and protect KargaPH against spam or unauthorized access. We never sell your personal data to third parties.
              </p>

              <h4>3. Google OAuth &amp; Third-Party Services</h4>
              <p>
                When you choose <em>Sign in with Google</em>, KargaPH receives only your basic Google profile (name, email, avatar) to authenticate your session. Map tiles and routing use OpenStreetMap / OSRM / Google Maps tile services.
              </p>

              <h4>4. Cookies &amp; Security</h4>
              <p>
                KargaPH uses secure, HTTP-only session cookies to keep you signed in, salted password hashing, rate limiting, and brute-force lockout protection.
              </p>

              <h4>5. Your Rights (Republic Act No. 10173)</h4>
              <p>
                Under the Philippine Data Privacy Act of 2012, you have the right to access, export (via Settings &rarr; Export Data), correct, or permanently delete your KargaPH account and associated records at any time. For privacy concerns, email <strong>kargaph4@gmail.com</strong>.
              </p>
            </>
          ) : (
            <>
              <h4>1. Acceptance of Terms</h4>
              <p>
                By accessing or using KargaPH (as a Guest or registered Driver), you agree to these Terms of Service.
              </p>

              <h4>2. Crowdsourced Fuel Prices &amp; Station Data</h4>
              <p>
                Station locations and fuel prices shown on KargaPH combine public map data, admin-verified listings, and crowdsourced driver reports. Prices are provided for reference only—always verify posted pump prices directly at the station.
              </p>

              <h4>3. Road Safety &amp; Navigation</h4>
              <p>
                Never operate your phone while driving. Follow Philippine traffic laws, road signs, and local ordinances at all times. KargaPH is not liable for routing discrepancies, road closures, or station availability.
              </p>

              <h4>4. Account Responsibility &amp; Fair Use</h4>
              <p>
                You agree to provide accurate registration information and submit truthful fuel price reports. Automated scraping, fake/dummy accounts, spam reports, or attempts to bypass authentication may result in immediate account suspension.
              </p>

              <h4>5. Non-Affiliation Notice</h4>
              <p>
                KargaPH is an independent driver utility platform and is not officially affiliated with, endorsed by, or sponsored by Petron, Shell, Caltex, Cleanfuel, Phoenix, Seaoil, Unioil, ACMobility, or any fuel/EV brand displayed on the map. All brand names remain the property of their respective owners.
              </p>
            </>
          )}
        </div>

        <div className="kp-legal-footer">
          <button type="button" className="kp-legal-ok" onClick={onClose}>
            Got it
          </button>
        </div>
      </div>
    </div>
  );
}
