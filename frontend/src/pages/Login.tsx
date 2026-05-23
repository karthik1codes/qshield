import { FormEvent, useState } from "react";
import { Link } from "react-router-dom";
import { api, getStoredPublicKeySig, getStoredSecretKeySig, stubSign } from "../api/client";
import { useAuth } from "../context/AuthContext";
import { formatApiError, formatLocalDateTime } from "../lib/auth";
import PageHeader from "../components/ui/PageHeader";
import Card from "../components/ui/Card";
import Input from "../components/ui/Input";
import Button from "../components/ui/Button";
import Alert from "../components/ui/Alert";
import Badge from "../components/ui/Badge";
import StatCard from "../components/ui/StatCard";

type AuthPhase = "idle" | "challenge" | "signed" | "complete";

export default function Login() {
  const { userId: storedUserId, setUserId, setToken, deviceId, isAuthenticated, token, signOut } =
    useAuth();
  const [userId, setUserIdInput] = useState(storedUserId ?? "");
  const [phase, setPhase] = useState<AuthPhase>(isAuthenticated ? "complete" : "idle");
  const [challengeMeta, setChallengeMeta] = useState<{ expires_at: string; expires_in: number } | null>(
    null
  );
  const [risk, setRisk] = useState<{
    score: number;
    factors: string[];
    recommendation: string;
  } | null>(null);
  const [alert, setAlert] = useState<{ variant: "info" | "success" | "warning" | "error"; message: string } | null>(null);
  const [loading, setLoading] = useState(false);

  async function onAuthenticate(e: FormEvent) {
    e.preventDefault();
    if (!userId.trim()) {
      setAlert({ variant: "warning", message: "Enter the workforce user identifier from enrollment." });
      return;
    }
    setLoading(true);
    setAlert(null);
    setPhase("challenge");
    try {
      const challenge = await api.authChallenge(userId.trim(), deviceId);
      setChallengeMeta({ expires_at: challenge.expires_at, expires_in: challenge.expires_in });
      setPhase("signed");

      const secretKeySig = getStoredSecretKeySig();
      let signature: string;
      if (secretKeySig) {
        const signed = await api.authSign(challenge.nonce, secretKeySig);
        signature = signed.signature;
      } else {
        signature = stubSign(challenge.nonce);
      }
      const publicKeySig = getStoredPublicKeySig() ?? undefined;
      const auth = await api.authenticate({
        challenge_id: challenge.challenge_id,
        user_id: userId.trim(),
        device_id: deviceId,
        signature,
        public_key_sig: publicKeySig,
      });

      if (auth.authenticated && auth.access_token) {
        setUserId(userId.trim());
        setToken(auth.access_token);
        setPhase("complete");
        setChallengeMeta(null);
        setAlert({
          variant: "success",
          message: "Session established via ML-DSA challenge-response. Access token issued.",
        });
      } else {
        setPhase("idle");
        setAlert({ variant: "error", message: "Signature verification failed. Re-enroll device keys." });
      }
    } catch (err) {
      setPhase("idle");
      setAlert({ variant: "error", message: formatApiError(err) });
    } finally {
      setLoading(false);
    }
  }

  async function onRiskAnalysis() {
    if (!userId.trim()) return;
    setLoading(true);
    try {
      const res = await api.riskAnalysis(userId.trim(), deviceId);
      setRisk({
        score: res.risk_score,
        factors: res.factors,
        recommendation: res.recommendation,
      });
    } catch (err) {
      setAlert({ variant: "error", message: formatApiError(err) });
    } finally {
      setLoading(false);
    }
  }

  function handleSignOut() {
    signOut();
    setPhase("idle");
    setRisk(null);
    setChallengeMeta(null);
    setAlert({ variant: "info", message: "Session terminated." });
  }

  return (
    <>
      <PageHeader
        breadcrumb="Authentication"
        title="Passwordless workforce sign-in"
        description="Authenticate using post-quantum challenge-response bound to your trusted device."
        actions={
          isAuthenticated ? (
            <Button variant="secondary" size="sm" onClick={handleSignOut}>
              Terminate session
            </Button>
          ) : undefined
        }
      />

      {alert && (
        <Alert variant={alert.variant} onDismiss={() => setAlert(null)}>
          {alert.message}
        </Alert>
      )}

      <div className="auth-split">
        <aside className="auth-panel">
          <h2>Enterprise authentication</h2>
          <p>
            No passwords. Each sign-in uses a fresh cryptographic challenge signed with your
            device-bound ML-DSA key pair.
          </p>
          <ul>
            <li>Challenge nonce expires in 5 minutes</li>
            <li>Device fingerprint must match enrollment</li>
            <li>JWT issued on successful verification</li>
            <li>Optional continuous risk assessment</li>
          </ul>

          <div style={{ marginTop: "1.5rem" }}>
            <p style={{ fontSize: "0.8rem", color: "var(--text-muted)", margin: "0 0 0.5rem" }}>
              Authentication flow
            </p>
            <FlowStep done={phase !== "idle"} label="1. Request challenge" />
            <FlowStep done={phase === "signed" || phase === "complete"} label="2. Sign with Dilithium" />
            <FlowStep done={phase === "complete"} label="3. Receive access token" />
          </div>
        </aside>

        <div>
          <div className="grid-2" style={{ marginBottom: "1rem" }}>
            <StatCard
              label="Flow status"
              value={
                phase === "complete"
                  ? "Authenticated"
                  : phase === "challenge"
                    ? "Awaiting signature"
                    : "Ready"
              }
              status={phase === "complete" ? "success" : "warning"}
            />
            <StatCard
              label="Trusted device"
              value={deviceId.slice(0, 12) + "…"}
              detail="Bound at enrollment"
              status="info"
            />
          </div>

          <Card title="Sign in" subtitle="PQC challenge-response authentication">
            <form onSubmit={onAuthenticate}>
              <Input
                label="Workforce user ID"
                value={userId}
                onChange={(e) => setUserIdInput(e.target.value)}
                placeholder="UUID from enrollment"
                hint="Copy from the enrollment confirmation or administrator portal."
                disabled={isAuthenticated}
              />

              {challengeMeta && (phase === "challenge" || phase === "signed") && (
                <Alert variant="info" title="Challenge issued">
                  Nonce expires at {formatLocalDateTime(challengeMeta.expires_at)}
                </Alert>
              )}

              <div className="actions-row">
                <Button
                  type="submit"
                  loading={loading}
                  disabled={isAuthenticated}
                  size="lg"
                  fullWidth
                >
                  {isAuthenticated ? "Session active" : "Sign challenge (ML-DSA)"}
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  onClick={onRiskAnalysis}
                  loading={loading}
                  disabled={!userId.trim()}
                >
                  Assess fraud risk
                </Button>
              </div>
            </form>

            {!storedUserId && (
              <p style={{ marginTop: "1rem", fontSize: "0.85rem", color: "var(--text-secondary)" }}>
                No enrollment found.{" "}
                <Link to="/register">Enroll a workforce identity</Link> first.
              </p>
            )}
          </Card>

          {risk && (
            <Card title="Risk assessment" subtitle="Continuous trust evaluation" style={{ marginTop: "1rem" }}>
              <div className="metric-row">
                <span className="metric-row__label">Risk score</span>
                <Badge tone={risk.score > 0.5 ? "danger" : risk.score > 0.25 ? "warning" : "success"}>
                  {(risk.score * 100).toFixed(0)}%
                </Badge>
              </div>
              <div className="metric-row">
                <span className="metric-row__label">Recommendation</span>
                <span>{risk.recommendation}</span>
              </div>
              <div className="metric-row">
                <span className="metric-row__label">Factors</span>
                <span>{risk.factors.join(" · ") || "None detected"}</span>
              </div>
            </Card>
          )}

          {token && isAuthenticated && (
            <Card title="Active session" subtitle="Bearer access token (truncated)" style={{ marginTop: "1rem" }}>
              <code className="token-box">{token}</code>
              <p style={{ margin: "0.75rem 0 0", fontSize: "0.8rem", color: "var(--text-muted)" }}>
                Store securely. In production, use HttpOnly cookies or secure enclave storage.
              </p>
            </Card>
          )}
        </div>
      </div>
    </>
  );
}

function FlowStep({ done, label }: { done: boolean; label: string }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", marginBottom: "0.35rem" }}>
      <span style={{ color: done ? "var(--success)" : "var(--text-muted)" }}>
        {done ? "✓" : "○"}
      </span>
      <span style={{ fontSize: "0.85rem", color: done ? "var(--text)" : "var(--text-muted)" }}>
        {label}
      </span>
    </div>
  );
}
