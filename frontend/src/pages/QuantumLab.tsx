import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api/client";
import { useAuth } from "../context/AuthContext";
import { formatApiError } from "../lib/auth";
import PageHeader from "../components/ui/PageHeader";
import Card from "../components/ui/Card";
import Button from "../components/ui/Button";
import Badge from "../components/ui/Badge";
import Alert from "../components/ui/Alert";
import Spinner from "../components/ui/Spinner";
import Input from "../components/ui/Input";

type Tab = "threat" | "simulation" | "migration";

function threatTone(level: string): "danger" | "warning" | "info" | "neutral" {
  if (level.includes("critical")) return "danger";
  if (level.includes("high")) return "warning";
  if (level.includes("elevated")) return "info";
  return "neutral";
}

export default function QuantumLab() {
  const { isAuthenticated } = useAuth();
  const [tab, setTab] = useState<Tab>("threat");
  const [keyBits, setKeyBits] = useState(2048);
  const [threat, setThreat] = useState<{
    algorithm: string;
    qubits: number;
    depth: number;
    threat_level: string;
    description: string;
  } | null>(null);
  const [sim, setSim] = useState<Record<string, unknown> | null>(null);
  const [migration, setMigration] = useState<Array<Record<string, string>>>([]);
  const [loading, setLoading] = useState(false);
  const [migrationLoading, setMigrationLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isAuthenticated) {
      setMigrationLoading(false);
      return;
    }
    api
      .pqcMigration()
      .then((r) => setMigration(r.recommendations))
      .catch((e) => setError(formatApiError(e)))
      .finally(() => setMigrationLoading(false));
  }, [isAuthenticated]);

  async function loadThreat() {
    setLoading(true);
    setError(null);
    try {
      const data = await api.quantumThreat(keyBits);
      setThreat(data);
    } catch (e) {
      setError(formatApiError(e));
    } finally {
      setLoading(false);
    }
  }

  async function loadSim() {
    setLoading(true);
    setError(null);
    try {
      const data = await api.quantumSimulate(3);
      setSim(data);
    } catch (e) {
      setError(formatApiError(e));
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      <PageHeader
        breadcrumb="Threat intelligence"
        title="Quantum security lab"
        description="Model harvest-now-decrypt-later risk, simulate quantum circuits, and plan post-quantum migration."
      />

      {error && (
        <Alert variant="error" onDismiss={() => setError(null)}>
          {error}
        </Alert>
      )}

      {!isAuthenticated && (
        <Alert variant="warning">
          Sign in to access threat intelligence APIs. Sessions expire after 2 minutes.{" "}
          <Link to="/login">Authenticate</Link>
        </Alert>
      )}

      <div className="tabs" role="tablist">
        {(
          [
            ["threat", "RSA threat model"],
            ["simulation", "Circuit simulation"],
            ["migration", "PQC migration"],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            className={`tab ${tab === id ? "tab--active" : ""}`}
            onClick={() => setTab(id)}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === "threat" && (
        <Card
          title="Shor's algorithm threat analysis"
          subtitle="Estimated logical qubits required to break RSA key sizes"
        >
          <Input
            label="RSA modulus size (bits)"
            type="number"
            value={String(keyBits)}
            onChange={(e) => setKeyBits(Number(e.target.value))}
            min={512}
            max={4096}
            step={256}
            hint="2048-bit RSA is the enterprise standard under active quantum threat modeling."
          />
          <Button onClick={loadThreat} loading={loading}>
            Run threat analysis
          </Button>

          {threat && (
            <div style={{ marginTop: "1.5rem" }}>
              <div className="grid-3">
                <StatInline label="Algorithm" value={threat.algorithm} />
                <StatInline
                  label="Logical qubits (est.)"
                  value={threat.qubits.toLocaleString()}
                />
                <StatInline label="Demo circuit depth" value={String(threat.depth)} />
              </div>
              <div className="metric-row" style={{ marginTop: "1rem" }}>
                <span className="metric-row__label">Threat level</span>
                <Badge tone={threatTone(threat.threat_level)}>
                  {threat.threat_level.replace(/_/g, " ")}
                </Badge>
              </div>
              <p
                className={`threat-${threat.threat_level.split("_")[0]}`}
                style={{ margin: "1rem 0 0", fontSize: "0.9rem", lineHeight: 1.6 }}
              >
                {threat.description}
              </p>
            </div>
          )}
        </Card>
      )}

      {tab === "simulation" && (
        <Card title="Qiskit statevector simulation" subtitle="Educational 3-qubit demonstration circuit">
          <p style={{ margin: "0 0 1rem", fontSize: "0.9rem", color: "var(--text-secondary)" }}>
            Runs a small period-finding style circuit to illustrate quantum simulation capabilities
            integrated with the identity platform.
          </p>
          <Button onClick={loadSim} loading={loading}>
            Execute 3-qubit simulation
          </Button>
          {loading && <Spinner />}
          {sim && <pre className="pre-block">{JSON.stringify(sim, null, 2)}</pre>}
        </Card>
      )}

      {tab === "migration" && (
        <Card
          title="Post-quantum migration roadmap"
          subtitle="NIST-recommended replacements for classical algorithms"
        >
          {migrationLoading ? (
            <Spinner label="Loading migration guide" />
          ) : (
            <div style={{ overflowX: "auto" }}>
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Classical</th>
                    <th>PQC replacement</th>
                    <th>Enterprise use case</th>
                  </tr>
                </thead>
                <tbody>
                  {migration.map((row, i) => (
                    <tr key={i}>
                      <td>{row.classical}</td>
                      <td>
                        <code>{row.pqc_replacement}</code>
                      </td>
                      <td>{row.use_case}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}
    </>
  );
}

function StatInline({ label, value }: { label: string; value: string }) {
  return (
    <div
      style={{
        padding: "1rem",
        background: "var(--bg-root)",
        borderRadius: "var(--radius)",
        border: "1px solid var(--border)",
      }}
    >
      <p style={{ margin: 0, fontSize: "0.75rem", color: "var(--text-muted)" }}>{label}</p>
      <p style={{ margin: "0.25rem 0 0", fontWeight: 700, fontSize: "1.1rem" }}>{value}</p>
    </div>
  );
}
