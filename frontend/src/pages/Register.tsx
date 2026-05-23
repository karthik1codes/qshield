import { FormEvent, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api/client";
import { useAuth } from "../context/AuthContext";
import { formatApiError, setDevicePqcKeys } from "../lib/auth";
import type { LiveCaptureResult } from "../components/biometrics/LiveCameraCapture";
import LiveCameraCapture from "../components/biometrics/LiveCameraCapture";
import PageHeader from "../components/ui/PageHeader";
import StepIndicator, { type Step } from "../components/ui/StepIndicator";
import Card from "../components/ui/Card";
import Input from "../components/ui/Input";
import Button from "../components/ui/Button";
import Alert from "../components/ui/Alert";
import Badge from "../components/ui/Badge";

const STEPS: Step[] = [
  { id: "identity", label: "Identity", description: "Workforce profile" },
  { id: "device", label: "Device trust", description: "PQC key binding" },
  { id: "biometric", label: "Biometrics", description: "Live face verification" },
];

export default function Register() {
  const { userId, setUserId, setEmail: persistEmail, deviceId } = useAuth();
  const [step, setStep] = useState(0);
  const [orgName, setOrgName] = useState("");
  const [email, setEmail] = useState("");
  const [emailError, setEmailError] = useState("");
  const [liveCapture, setLiveCapture] = useState<LiveCaptureResult | null>(null);
  const [verifyResult, setVerifyResult] = useState<{
    verified: boolean;
    liveness: number;
    match: number;
    risk: number;
    livenessMethod?: string;
  } | null>(null);
  const [alert, setAlert] = useState<{ variant: "info" | "success" | "warning" | "error"; message: string } | null>(null);
  const [loading, setLoading] = useState(false);

  async function onIdentitySubmit(e: FormEvent) {
    e.preventDefault();
    setEmailError("");
    if (!email.trim()) {
      setEmailError("Work email is required for enterprise enrollment.");
      return;
    }
    setStep(1);
    setAlert(null);
  }

  async function onDeviceBind() {
    setLoading(true);
    setAlert(null);
    try {
      const res = await api.register({
        email: email.trim(),
        device_id: deviceId,
      });
      setUserId(res.user_id);
      persistEmail(email.trim());
      if (res.secret_key_sig && res.public_key_sig) {
        setDevicePqcKeys(res.public_key_sig, res.secret_key_sig);
      }
      const backendNote = res.pqc_backend === "liboqs" ? " (liboqs ML-DSA keys)" : "";
      setAlert({
        variant: "success",
        message: `${res.message}${backendNote}`,
      });
      setStep(2);
    } catch (err) {
      setAlert({ variant: "error", message: formatApiError(err) });
    } finally {
      setLoading(false);
    }
  }

  function onLiveCapture(result: LiveCaptureResult) {
    setLiveCapture(result);
    setVerifyResult(null);
    setAlert({ variant: "info", message: `${result.frames.length} live frames captured. Submit to run liveness evaluation.` });
  }

  async function onVerifyFace() {
    if (!userId || !liveCapture) {
      setAlert({ variant: "warning", message: "Complete device binding and capture live frames from the camera." });
      return;
    }
    setLoading(true);
    setAlert(null);
    try {
      const res = await api.verifyFace(userId, liveCapture.imageData, {
        capture_mode: "live",
        frames: liveCapture.frames,
      });
      setVerifyResult({
        verified: res.verified,
        liveness: res.liveness_score,
        match: res.match_score,
        risk: res.risk_score,
        livenessMethod: res.liveness_method,
      });
      setAlert({
        variant: res.verified ? "success" : "warning",
        message: res.verified
          ? "Biometric enrollment complete. Workforce member may authenticate."
          : `Verification incomplete. Liveness: ${res.liveness_method ?? "unknown"} · Risk: ${res.risk_score.toFixed(2)}`,
      });
    } catch (err) {
      setAlert({ variant: "error", message: formatApiError(err) });
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      <PageHeader
        breadcrumb="Workforce enrollment"
        title="Enterprise onboarding"
        description="Enroll workforce identities with device-bound post-quantum keys and live biometric verification."
      />

      <StepIndicator steps={STEPS} currentIndex={step} />

      {alert && (
        <Alert variant={alert.variant} onDismiss={() => setAlert(null)}>
          {alert.message}
        </Alert>
      )}

      <div className="auth-split">
        <aside className="auth-panel">
          <h2>Zero-trust enrollment</h2>
          <p>
            QuantumShield binds each workforce identity to a trusted endpoint using
            NIST-standard post-quantum cryptography before granting access.
          </p>
          <ul>
            <li>ML-KEM-768 for session key establishment</li>
            <li>ML-DSA-65 (Dilithium) for challenge signatures</li>
            <li>Live camera liveness (multi-frame, no uploads)</li>
            <li>Continuous device and fraud risk scoring</li>
          </ul>
          {userId && (
            <p style={{ marginTop: "1.5rem" }}>
              <Badge tone="success">Enrolled</Badge>
              <br />
              <code style={{ marginTop: "0.5rem", display: "inline-block" }}>{userId}</code>
            </p>
          )}
        </aside>

        <div>
          {step === 0 && (
            <Card title="Step 1 — Workforce identity" subtitle="Corporate email and organization">
              <form onSubmit={onIdentitySubmit}>
                <Input
                  label="Organization name"
                  value={orgName}
                  onChange={(e) => setOrgName(e.target.value)}
                  placeholder="Acme Corp"
                  hint="Displayed for audit context (not sent to API in MVP)."
                />
                <Input
                  label="Work email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="employee@company.com"
                  error={emailError}
                  required
                />
                <div className="actions-row">
                  <Button type="submit" size="lg">
                    Continue to device binding
                  </Button>
                </div>
              </form>
            </Card>
          )}

          {step === 1 && (
            <Card title="Step 2 — Device & cryptographic trust" subtitle="Bind this endpoint to the identity">
              <div className="metric-row">
                <span className="metric-row__label">Device fingerprint</span>
                <code title={deviceId}>{deviceId}</code>
              </div>
              <div className="metric-row">
                <span className="metric-row__label">Signature algorithm</span>
                <span>ML-DSA-65 (Dilithium3)</span>
              </div>
              <div className="metric-row">
                <span className="metric-row__label">KEM algorithm</span>
                <span>ML-KEM-768 (Kyber768)</span>
              </div>
              <p style={{ fontSize: "0.85rem", color: "var(--text-secondary)", margin: "1rem 0 0" }}>
                A device-scoped public key will be registered. Private keys remain on this endpoint.
              </p>
              <div className="actions-row">
                <Button variant="secondary" onClick={() => setStep(0)}>
                  Back
                </Button>
                <Button onClick={onDeviceBind} loading={loading} size="lg">
                  Bind device & register
                </Button>
              </div>
            </Card>
          )}

          {step === 2 && (
            <Card title="Step 3 — Live biometric enrollment" subtitle="Camera-only capture with multi-frame liveness">
              <LiveCameraCapture
                onCapture={onLiveCapture}
                disabled={loading || !userId}
                frameCount={3}
              />

              {liveCapture && !verifyResult && (
                <div className="metric-row" style={{ marginTop: "1rem" }}>
                  <span className="metric-row__label">Frames ready</span>
                  <Badge tone="info">{liveCapture.frames.length} live captures</Badge>
                </div>
              )}

              {verifyResult && (
                <div style={{ marginTop: "1.25rem" }}>
                  <div className="metric-row">
                    <span className="metric-row__label">Status</span>
                    <Badge tone={verifyResult.verified ? "success" : "warning"}>
                      {verifyResult.verified ? "Verified" : "Pending review"}
                    </Badge>
                  </div>
                  <div className="metric-row">
                    <span className="metric-row__label">Liveness method</span>
                    <span>{verifyResult.livenessMethod ?? "—"}</span>
                  </div>
                  <div className="metric-row">
                    <span className="metric-row__label">Liveness score</span>
                    <span>{(verifyResult.liveness * 100).toFixed(1)}%</span>
                  </div>
                  <div className="metric-row">
                    <span className="metric-row__label">Match score</span>
                    <span>{(verifyResult.match * 100).toFixed(1)}%</span>
                  </div>
                  <div className="progress">
                    <div
                      className="progress__bar"
                      style={{ width: `${verifyResult.match * 100}%` }}
                    />
                  </div>
                </div>
              )}

              <div className="actions-row">
                <Button variant="secondary" onClick={() => setStep(1)}>
                  Back
                </Button>
                <Button onClick={onVerifyFace} loading={loading} disabled={!liveCapture}>
                  Submit live biometric verification
                </Button>
                {verifyResult?.verified && (
                  <Link to="/login">
                    <Button variant="secondary">Proceed to authentication</Button>
                  </Link>
                )}
              </div>
            </Card>
          )}
        </div>
      </div>
    </>
  );
}
