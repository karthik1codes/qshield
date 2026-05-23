import Badge from "./Badge";

export default function StatCard({
  label,
  value,
  detail,
  status = "neutral",
}: {
  label: string;
  value: string;
  detail?: string;
  status?: "neutral" | "success" | "warning" | "danger" | "info";
}) {
  return (
    <article className="stat-card">
      <p className="stat-card__label">{label}</p>
      <p className="stat-card__value">{value}</p>
      {detail && (
        <Badge tone={status === "neutral" ? "info" : status}>{detail}</Badge>
      )}
    </article>
  );
}
