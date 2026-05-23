import {
  getDeviceId,
  getValidStoredToken,
  SESSION_EXPIRED_EVENT,
  stubSign,
} from "../lib/auth";

const API_BASE = "/api/v1";

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const token = getValidStoredToken();
  const res = await fetch(`${API_BASE}${path}`, {
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options?.headers,
    },
    ...options,
  });
  if (!res.ok) {
    if (res.status === 401) {
      window.dispatchEvent(new Event(SESSION_EXPIRED_EVENT));
    }
    const err = await res.json().catch(() => ({ detail: res.statusText }));
    const detail = err.detail;
    const message =
      typeof detail === "string"
        ? detail
        : Array.isArray(detail)
          ? detail.map((d: { msg?: string }) => d.msg).join(", ")
          : "Request failed";
    throw new Error(message);
  }
  return res.json();
}

export interface RegisterPayload {
  email?: string;
  phone?: string;
  device_id: string;
  public_key_kem?: string;
  public_key_sig?: string;
}

export const api = {
  health: () => fetch("/health").then((r) => r.json()),

  register: (body: RegisterPayload) =>
    request<{
      user_id: string;
      message: string;
      secret_key_sig?: string;
      public_key_sig?: string;
      pqc_backend?: string;
    }>("/register", {
      method: "POST",
      body: JSON.stringify(body),
    }),

  authSign: (message: string, secret_key_sig: string) =>
    request<{ signature: string; sig_algorithm: string; backend: string }>(
      "/authenticate/sign",
      {
        method: "POST",
        body: JSON.stringify({ message, secret_key_sig }),
      }
    ),

  verifyFace: (
    user_id: string,
    image_data: string,
    options?: { capture_mode?: "live"; frames?: string[] }
  ) =>
    request<{
      verified: boolean;
      liveness_score: number;
      match_score: number;
      risk_score: number;
      liveness_method?: string;
    }>("/verify-face", {
      method: "POST",
      body: JSON.stringify({
        user_id,
        image_data,
        capture_mode: options?.capture_mode ?? "live",
        frames: options?.frames,
      }),
    }),

  authChallenge: (user_id: string, device_id: string) =>
    request<{ challenge_id: string; nonce: string; expires_at: string; expires_in: number }>(
      "/authenticate/challenge",
      { method: "POST", body: JSON.stringify({ user_id, device_id }) }
    ),

  authenticate: (body: {
    challenge_id: string;
    user_id: string;
    device_id: string;
    signature: string;
    public_key_sig?: string;
  }) =>
    request<{ authenticated: boolean; access_token?: string }>("/authenticate", {
      method: "POST",
      body: JSON.stringify(body),
    }),

  riskAnalysis: (user_id: string, device_id: string) =>
    request<{
      risk_score: number;
      factors: string[];
      recommendation: string;
    }>("/risk-analysis", {
      method: "POST",
      body: JSON.stringify({ user_id, device_id }),
    }),

  quantumThreat: (key_bits = 2048) =>
    request<{
      algorithm: string;
      qubits: number;
      depth: number;
      threat_level: string;
      description: string;
    }>(`/quantum/threat-analysis?key_bits=${key_bits}`),

  quantumSimulate: (n_qubits = 3) =>
    request<Record<string, unknown>>(`/quantum/simulate?n_qubits=${n_qubits}`),

  pqcMigration: () =>
    request<{ recommendations: Array<Record<string, string>> }>(
      "/quantum/pqc-migration"
    ),

  keyParams: () =>
    request<{ kem_algorithm: string; sig_algorithm: string; note: string }>(
      "/generate-keys"
    ),

  me: () =>
    request<{
      user_id: string;
      device_id: string;
      issuer: string;
      expires_at: string;
    }>("/me"),
};

export {
  getDeviceId,
  getStoredPublicKeySig,
  getStoredSecretKeySig,
  setDevicePqcKeys,
  stubSign,
};
