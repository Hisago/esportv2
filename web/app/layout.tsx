import type { Metadata } from "next";
import { Geist } from "next/font/google";
import Link from "next/link";
import NavClient from "@/components/NavClient";
import GameTabs from "@/components/GameTabs";
import "./globals.css";

const geist = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "Esport Hub",
  description: "Résultats et matchs esport",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr" className={geist.variable}>
      <body className="min-h-screen flex flex-col" style={{ background: "var(--bg)", color: "var(--text)" }}>
        <header style={{ background: "var(--surface)", borderBottom: "1px solid var(--border)" }}>
          <div className="max-w-5xl mx-auto px-6 h-16 flex items-center gap-8">
            <Link href="/" className="flex items-center gap-2">
              <div style={{
                width: 32, height: 32, borderRadius: 7,
                background: "var(--accent)",
                display: "flex", alignItems: "center", justifyContent: "center",
                fontSize: 16, fontWeight: 800, color: "#fff", letterSpacing: -1
              }}>E</div>
              <span style={{ fontWeight: 700, fontSize: 16, color: "var(--text)", letterSpacing: "-0.3px" }}>
                Esport Hub
              </span>
            </Link>

            <nav className="flex items-center gap-1">
              <NavClient />
            </nav>
          </div>
        </header>
        <GameTabs />

        <main className="flex-1 w-full">
          {children}
        </main>

        <footer style={{ borderTop: "1px solid var(--border)", padding: "16px 24px", textAlign: "center" }}>
          <span style={{ fontSize: 12, color: "var(--text-muted)" }}>
            Données fournies par PandaScore
          </span>
        </footer>
      </body>
    </html>
  );
}
