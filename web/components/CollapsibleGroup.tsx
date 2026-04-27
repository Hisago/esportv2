'use client'

import { useState } from "react";

export default function CollapsibleGroup({
  header,
  children,
  defaultOpen = true,
}: {
  header: React.ReactNode;
  children: React.ReactNode;
  defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);

  return (
    <div style={{ overflow: "hidden" }}>
      <div
        onClick={() => setOpen(o => !o)}
        style={{ cursor: "pointer", userSelect: "none" }}
      >
        {/* Inject chevron into header area */}
        <div style={{ position: "relative" }}>
          {header}
          <div style={{
            position: "absolute", right: 14, top: "50%", transform: `translateY(-50%) rotate(${open ? 0 : -90}deg)`,
            transition: "transform 0.2s", color: "var(--text-dim)",
            pointerEvents: "none",
          }}>
            <svg width="14" height="14" fill="none" viewBox="0 0 24 24">
              <path d="M6 9l6 6 6-6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </div>
        </div>
      </div>

      {open && children}
    </div>
  );
}
