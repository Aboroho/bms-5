import type { ReactNode } from "react";

export function MetricCard({ label, value, delta, detail, icon, tone = "green" }: { label: string; value: string; delta?: string; detail?: string; icon: ReactNode; tone?: "green" | "blue" | "amber" | "violet" }) {
  return (
    <article className="metric-card">
      <div className={`metric-icon metric-${tone}`}>{icon}</div>
      <div className="metric-content">
        <div className="metric-top"><span>{label}</span>{delta && <span className="metric-delta">{delta}</span>}</div>
        <strong>{value}</strong>
        {detail && <small>{detail}</small>}
      </div>
    </article>
  );
}
