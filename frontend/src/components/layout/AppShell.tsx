import { Link, useLocation, useNavigate } from "react-router-dom";
import { ReactNode } from "react";
import { useAuth } from "../../context/AuthContext";
import Badge from "../ui/Badge";

const NAV = [
  { to: "/", label: "Overview", icon: "◫" },
  { to: "/register", label: "Enrollment", icon: "◎" },
  { to: "/login", label: "Authentication", icon: "⛨" },
  { to: "/quantum", label: "Threat Intelligence", icon: "⌬" },
] as const;

export default function AppShell({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { userId, email, isAuthenticated, deviceId, signOut } = useAuth();

  function handleSignOut() {
    signOut();
    navigate("/login");
  }

  return (
    <div className="shell">
      <aside className="shell__sidebar">
        <div className="shell__brand">
          <img src="/shield.svg" alt="" width={32} height={32} />
          <div>
            <span className="shell__product">QuantumShield</span>
            <span className="shell__tagline">Identity Platform</span>
          </div>
        </div>

        <nav className="shell__nav" aria-label="Main">
          {NAV.map(({ to, label, icon }) => (
            <Link
              key={to}
              to={to}
              className={`shell__nav-link ${pathname === to ? "shell__nav-link--active" : ""}`}
            >
              <span className="shell__nav-icon" aria-hidden>{icon}</span>
              {label}
            </Link>
          ))}
        </nav>

        <div className="shell__sidebar-footer">
          <p className="shell__compliance">SOC 2 · FIPS 203 · Zero Trust</p>
          <p className="shell__version">Enterprise MVP v0.1</p>
        </div>
      </aside>

      <div className="shell__main">
        <header className="shell__topbar">
          <div className="shell__topbar-left">
            <Badge tone="info">Production tenant</Badge>
            <Badge tone={isAuthenticated ? "success" : "warning"}>
              {isAuthenticated ? "Session active" : "Unauthenticated"}
            </Badge>
          </div>
          <div className="shell__topbar-right">
            <div className="shell__session">
              {email && <span className="shell__email">{email}</span>}
              {userId && (
                <code className="shell__user-id" title={userId}>
                  {userId.slice(0, 8)}…
                </code>
              )}
              <span className="shell__device" title={deviceId}>
                Device {deviceId.slice(0, 8)}…
              </span>
            </div>
            {isAuthenticated ? (
              <button type="button" className="shell__signout" onClick={handleSignOut}>
                Sign out
              </button>
            ) : (
              <Link to="/login" className="shell__signin-link">
                Sign in
              </Link>
            )}
          </div>
        </header>

        <main className="shell__content">{children}</main>

        <footer className="shell__footer">
          <span>ML-KEM-768 · ML-DSA-65 · Qiskit threat modeling</span>
          <span>© QuantumShield Identity</span>
        </footer>
      </div>
    </div>
  );
}
