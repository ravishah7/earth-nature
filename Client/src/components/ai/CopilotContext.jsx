import { useEffect, useState } from "react";
import { ChevronDown, ChevronUp, Eye } from "lucide-react";
import { fetchCopilotContext } from "../../services/aiApi";

const sign = (v, d = 2) => (v === null || v === undefined ? "—" : `${v > 0 ? "+" : ""}${v.toFixed(d)} °C`);
const ordinal = (n) => `${n}`;

// "What the Copilot sees": the chips are the current selection; the
// expandable list is the server-side digest of the exact evidence behind the
// next answer (fetched only while expanded and paused, so animating the
// timeline does not spam the server).
function CopilotContext({ context }) {
  const [open, setOpen] = useState(false);
  const [digest, setDigest] = useState(null);
  const [error, setError] = useState("");
  const { regionId, selectedYear, chartMode, compare, playing } = context;

  useEffect(() => {
    if (!open || playing) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        setDigest(await fetchCopilotContext({ regionId, selectedYear, chartMode, compare }, { signal: controller.signal }));
        setError("");
      } catch (err) {
        if (err.name !== "AbortError") setError(err.message);
      }
    }, 300);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [open, playing, regionId, selectedYear, chartMode, compare]);

  const f = digest?.focusYear;
  const sp = digest?.spatialSnapshot;

  return (
    <div className="copilot-context">
      <div className="copilot-chips" aria-label="Data in view">
        <span className="chip chip--accent">{context.regionName || "Global"}</span>
        <span className="chip">{selectedYear}</span>
        <span className="chip">{chartMode === "anomaly" ? "Anomaly view" : "Annual mean view"}</span>
        {playing && <span className="chip chip--warn">playing — uses the year at send time</span>}
      </div>

      <button type="button" className="copilot-context-toggle" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
        <Eye size={14} /> What the Copilot sees {open ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
      </button>

      {open && (
        <div className="copilot-digest">
          {error && <p className="text-danger">{error}</p>}
          {!digest && !error && <p>{playing ? "Pause the timeline to inspect the evidence." : "Loading…"}</p>}
          {digest && (
            <dl>
              <div><dt>{digest.region.name} · {digest.view.selectedYear}</dt>
                <dd>{f.hasData ? `${sign(f.anomaly)} anomaly · ${f.meanTemperature.toFixed(1)} °C mean (2 m air)` : "No valid data this year"}</dd></div>
              {f.rank && <div><dt>Rank</dt><dd>{ordinal(f.rank.byAnomalyWarmestFirst)} warmest of {f.rank.outOfValidYears} years</dd></div>}
              {f.changeFromPreviousYear !== null && <div><dt>Change vs previous year</dt><dd>{sign(f.changeFromPreviousYear)}</dd></div>}
              {f.minusGlobalAnomaly !== null && <div><dt>vs global anomaly</dt><dd>{sign(f.minusGlobalAnomaly)}</dd></div>}
              {f.minusParentAnomaly !== null && <div><dt>vs parent country</dt><dd>{sign(f.minusParentAnomaly)}</dd></div>}
              {digest.trend && <div><dt>Trend {digest.view.yearRange[0]}–{digest.view.yearRange[1]}</dt><dd>{sign(digest.trend.perDecade)} / decade (± {digest.trend.stdErrPerDecade?.toFixed(2)} s.e.), descriptive</dd></div>}
              <div><dt>Valid years</dt><dd>{digest.series.validYears} of {digest.series.totalYears}{digest.series.missingYears.length ? ` (missing ${digest.series.missingYears.join(", ")})` : ""}</dd></div>
              {sp && <div><dt>Within the region ({sp.cellDeg}° cells)</dt>
                <dd>warmest {sign(sp.warmestCell.anomaly)} near {sp.warmestCell.lat}°, {sp.warmestCell.lon}° · coolest {sign(sp.coolestCell.anomaly)} near {sp.coolestCell.lat}°, {sp.coolestCell.lon}° · {Math.round(sp.shareOfAreaAboveBaseline * 100)}% of area above baseline</dd></div>}
              <div><dt>Baseline</dt><dd>{digest.baseline}</dd></div>
              <div><dt>Source</dt><dd>{digest.source}</dd></div>
              {digest.warnings?.map((w) => <div key={w}><dt>⚠ Note</dt><dd>{w}</dd></div>)}
            </dl>
          )}
        </div>
      )}
    </div>
  );
}

export default CopilotContext;
