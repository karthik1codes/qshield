import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api/client";
import { useAuth } from "../context/AuthContext";
import { parseJwtPayload } from "../lib/auth";
import PageHeader from "../components/ui/PageHeader";
import StatCard from "../components/ui/StatCard";
import Card from "../components/ui/Card";
import Badge from "../components/ui/Badge";
import Button from "../components/ui/Button";
import Spinner from "../components/ui/Spinner";

export default function Dashboard() {
  const { userId, email, token, isAuthenticated, deviceId } = useAuth();
  const [health, setHealth] = useState<Record<string, string> | null>(null);
  const [keys, setKeys] = useState<Record<string, string> | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const loads: Promise<unknown>[] = [api.health(), api.keyParams()];
    if (isAuthenticated) {
      loads.push(api.me());
    }
    Promise.all(loads)
      .then(([h, k]) => {
        setHealth(h as Record<string, string>);
        setKeys(k as Record<string, string>);
      })
      .catch(console.error)
      .finally(() => setLoading(false));
  }, [isAuthenticated]);

  const tokenExp = token ? parseJwtPayload(token)?.exp : null;
  const expLabel =
    typeof tokenExp === "number"
      ? new Date(tokenExp * 1000).toLocaleString()
      : "—";

  return (
    <>
      <PageHeader
        breadcrumb="Security Operations"
        title="Identity Overview"
        description="Monitor platform health, post-quantum cryptography posture, and active workforce sessions."
        actions={
          !isAuthenticated ? (
            <Link to="/login">
              <Button size="md">Authenticate</Button>
            </Link>
          ) : (
            <Badge tone="success">Protected session</Badge>
          )
        }
      />

      {loading ? (
        <Spinner label="Loading platform status" />
      ) : (
        <>
          <div className="grid-4">
            <StatCard
              label="API Gateway"
              value={health?.status === "ok" ? "Operational" : "Degraded"}
              detail={health?.service ?? "QuantumShield API"}
              status={health?.status === "ok" ? "success" : "danger"}
            />
            <StatCard
              label="Key Encapsulation"
              value={keys?.kem_algorithm ?? "—"}
              detail="NIST ML-KEM"
              status="info"
            />
            <StatCard
              label="Digital Signatures"
              value={keys?.sig_algorithm ?? "—"}
              detail="NIST ML-DSA"
              status="info"
            />
            <StatCard
              label="Session"
              value={isAuthenticated ? "Active" : "None"}
              detail={isAuthenticated ? `Expires ${expLabel}` : "Sign in required"}
              status={isAuthenticated ? "success" : "warning"}
            />
          </div>

          <div className="grid-2" style={{ marginTop: "1rem" }}>
            <Card title="Workforce identity" subtitle="Current enrollment context">
              <div className="metric-row">
                <span className="metric-row__label">Principal email</span>
                <span>{email ?? "Not enrolled"}</span>
              </div>
              <div className="metric-row">
                <span className="metric-row__label">User identifier</span>
                <code>{userId ?? "—"}</code>
              </div>
              <div className="metric-row">
                <span className="metric-row__label">Trusted device</span>
                <code title={deviceId}>{deviceId.slice(0, 18)}…</code>
              </div>
              <div className="metric-row">
                <span className="metric-row__label">Auth method</span>
                <span>Passwordless · Dilithium challenge-response</span>
              </div>
              <div className="actions-row">
                <Link to="/register">
                  <Button variant="secondary" size="sm">
                    Enroll workforce
                  </Button>
                </Link>
                <Link to="/login">
                  <Button size="sm">Sign in</Button>
                </Link>
              </div>
            </Card>

            <Card title="Security capabilities" subtitle="Enterprise identity controls">
              <ul className="feature-list">
                {[
                  "Post-quantum key exchange (ML-KEM-768)",
                  "Post-quantum signatures (ML-DSA-65)",
                  "Live camera biometric verification (multi-frame liveness)",
                  "Device-bound zero-trust authentication",
                  "Continuous fraud risk scoring",
                  "Quantum threat intelligence (Qiskit)",
                ].map((item) => (
                  <li key={item}>
                    <span className="feature-list__check" aria-hidden>✓</span>
                    {item}
                  </li>
                ))}
              </ul>
            </Card>
          </div>

          <Card
            title="Quick actions"
            subtitle="Common administrator and analyst workflows"
            padding="lg"
            style={{ marginTop: "1rem" }}
          >
            <div className="grid-3">
              <ActionTile
                title="Workforce enrollment"
                desc="Register employees, bind devices, and complete biometric onboarding."
                to="/register"
                cta="Start enrollment"
              />
              <ActionTile
                title="Authenticate session"
                desc="Issue a PQC-signed challenge and obtain a short-lived access token."
                to="/login"
                cta="Sign in"
              />
              <ActionTile
                title="Threat intelligence"
                desc="Model RSA breakage timelines and review PQC migration guidance."
                to="/quantum"
                cta="Open lab"
              />
            </div>
          </Card>
        </>
      )}
    </>
  );
}

function ActionTile({
  title,
  desc,
  to,
  cta,
}: {
  title: string;
  desc: string;
  to: string;
  cta: string;
}) {
  return (
    <div
      style={{
        padding: "1rem",
        background: "var(--bg-root)",
        borderRadius: "var(--radius)",
        border: "1px solid var(--border)",
      }}
    >
      <h4 style={{ margin: "0 0 0.5rem", fontSize: "0.95rem" }}>{title}</h4>
      <p style={{ margin: "0 0 1rem", fontSize: "0.85rem", color: "var(--text-secondary)" }}>
        {desc}
      </p>
      <Link to={to}>
        <Button variant="secondary" size="sm">
          {cta}
        </Button>
      </Link>
    </div>
  );
}
