// The console's device preview opens pop-ups (reminder card, tours, celebrations…) at /__preview/<page id>,
// so they show in a real phone- or iPad-sized screen too.
import { useState } from "react";
import { PAGES } from "@/components/dev/PagePreview";

export default function PreviewPopup({ id }: { id: string }) {
  const page = PAGES.find((p) => p.id === id);
  const [closed, setClosed] = useState(false);
  const [n, setN] = useState(0);
  if (!page?.render) return <div style={{ padding: 24, fontFamily: "system-ui" }}>Nothing to show for “{id}”.</div>;
  if (closed) {
    return (
      <div style={{ height: "100vh", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 12, fontFamily: "system-ui", color: "#888" }}>
        Pop-up closed
        <button onClick={() => { setClosed(false); setN((x) => x + 1); }} style={{ padding: "8px 16px", borderRadius: 10, border: 0, background: "#C9A063", fontWeight: 600 }}>Show it again</button>
      </div>
    );
  }
  return <div key={n} style={{ minHeight: "100vh" }}>{page.render(() => setClosed(true))}</div>;
}
