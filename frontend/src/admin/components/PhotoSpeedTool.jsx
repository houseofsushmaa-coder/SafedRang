import React, { useState } from "react";
import { Zap } from "lucide-react";
import toast from "react-hot-toast";
import { optimiseAllPhotos } from "../photoOptimizer";
import { Section } from "./AdminUI";

const mb = (bytes) => `${(bytes / (1024 * 1024)).toFixed(1)} MB`;

// Admin → Settings: shrink existing product photos so the shop loads fast on phones.
export default function PhotoSpeedTool() {
  const [state, setState] = useState(null);
  const [running, setRunning] = useState(false);

  const run = async () => {
    if (!window.confirm("Compress all product photos stored on Supabase? A backup of every original is kept in the originals/ folder. Keep this tab open until it finishes.")) return;
    setRunning(true);
    setState({ done: 0, total: 0, saved: 0, optimised: 0, errors: [] });
    try {
      const result = await optimiseAllPhotos(setState);
      setState(result);
      if (result.errors.length) toast.error(`Finished with ${result.errors.length} problem(s) — see below.`);
      else toast.success(`Done — ${result.optimised} photos optimised, ${mb(result.saved)} saved.`);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setRunning(false);
    }
  };

  const pct = state?.total ? Math.round((state.done / state.total) * 100) : 0;

  return (
    <Section title="Photo speed" subtitle="Make product photos load fast on phones">
      <p style={{ fontSize: "0.85rem", color: "var(--admin-text-muted)", margin: "0 0 12px", lineHeight: 1.6 }}>
        New uploads are compressed automatically. This one-off tool does the same for photos you uploaded earlier: each
        becomes a sharp 1600px photo (usually 150–300 KB instead of 600 KB–1 MB) plus a small thumbnail for the shop grid.
        Addresses don't change, and the originals are backed up.
      </p>
      <button type="button" className="admin-btn icon-left" onClick={run} disabled={running}>
        <Zap size={15} /> {running ? `Optimising… ${pct}%` : "Optimise product photos"}
      </button>
      {state && (
        <div style={{ marginTop: 14, fontSize: "0.85rem" }}>
          <div style={{ height: 8, borderRadius: 999, background: "var(--admin-surface-3)", overflow: "hidden", maxWidth: 420 }}>
            <div style={{ width: `${pct}%`, height: "100%", background: "var(--admin-success)", transition: "width 0.3s" }} />
          </div>
          <p style={{ margin: "8px 0 0", color: "var(--admin-text-muted)" }}>
            {state.done} of {state.total || "…"} photos checked · {state.optimised} optimised · {mb(state.saved)} saved
          </p>
          {state.errors?.length > 0 && (
            <ul style={{ margin: "8px 0 0", paddingLeft: 18, color: "var(--admin-danger)", fontSize: "0.8rem" }}>
              {state.errors.slice(0, 5).map((e, i) => (
                <li key={i}>{e}</li>
              ))}
            </ul>
          )}
        </div>
      )}
    </Section>
  );
}
