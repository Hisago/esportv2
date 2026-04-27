'use client'

import { useState } from "react";

type Tab = "upcoming" | "recent";

export default function MatchesTabs({
  upcomingContent,
  recentContent,
  upcomingCount,
  recentCount,
}: {
  upcomingContent: React.ReactNode;
  recentContent: React.ReactNode;
  upcomingCount: number;
  recentCount: number;
}) {
  const [tab, setTab] = useState<Tab>("upcoming");

  return (
    <div>
      {/* Toggle */}
      <div style={{
        display: "flex", gap: 2, marginBottom: 20,
        background: "var(--surface)", border: "1px solid var(--border)",
        borderRadius: 8, padding: 3, width: "fit-content",
      }}>
        {([
          { key: "upcoming", label: "À venir", count: upcomingCount },
          { key: "recent",   label: "Résultats", count: recentCount },
        ] as { key: Tab; label: string; count: number }[]).map(t => (
          <button
            key={t.key}
            onClick={() => setTab(t.key)}
            style={{
              display: "flex", alignItems: "center", gap: 7,
              fontSize: 14, fontWeight: tab === t.key ? 600 : 500,
              color: tab === t.key ? "var(--text)" : "var(--text-muted)",
              background: tab === t.key ? "var(--surface-2)" : "transparent",
              border: "none", borderRadius: 6,
              padding: "6px 14px", cursor: "pointer",
              transition: "all 0.15s",
            }}
          >
            {t.label}
            {t.count > 0 && (
              <span style={{
                fontSize: 11, fontWeight: 600,
                color: tab === t.key ? "var(--text-muted)" : "var(--text-dim)",
                background: "var(--surface-2)",
                padding: "1px 7px", borderRadius: 20,
              }}>{t.count}</span>
            )}
          </button>
        ))}
      </div>

      {/* Contenu */}
      {tab === "upcoming" ? upcomingContent : recentContent}
    </div>
  );
}
