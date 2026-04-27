import GameSidebar from "@/components/GameSidebar";

export default async function GameLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ game: string }>;
}) {
  const { game } = await params;

  return (
    <div style={{ maxWidth: 1180, margin: "0 auto", display: "flex", minHeight: "100%", width: "100%" }}>
      {/* Sidebar */}
      <div style={{
        width: 240, flexShrink: 0,
        borderRight: "1px solid var(--border)",
        padding: "24px 12px",
        position: "sticky", top: 0, alignSelf: "flex-start",
        maxHeight: "calc(100vh - 96px)", overflowY: "auto",
      }}>
        <GameSidebar game={game} />
      </div>

      {/* Contenu */}
      <div style={{ flex: 1, minWidth: 0, padding: "32px 28px" }}>
        {children}
      </div>
    </div>
  );
}
