import { ChevronDown, ChevronUp, Pause, Play, RotateCcw } from "lucide-react";

const SPEEDS = [
  { label: "0.5×", value: 0.5 },
  { label: "1×", value: 1 },
  { label: "2×", value: 2 },
  { label: "4×", value: 4 },
];

// One compact row that is always visible under the globe: play / pause,
// reset, the selected year, the year slider and the speed. On narrow
// screens it wraps into two rows. `chartToggle` (wide layout only) shows or
// hides the chart dock.
function TimelineBar({ timeline, temperature, chartToggle }) {
  const { year, min, max, playing, speed, setSpeed, seek, play, pause, reset } = timeline;
  const ready = temperature.status === "ready";

  if (!ready) {
    return (
      <div className="timeline-bar timeline-bar--message" role="status">
        {temperature.status === "loading" && "Loading NASA temperature grid…"}
        {temperature.status === "unavailable" && (
          <>Temperature data not built yet. In <code>Server</code> run <code>npm run data:temperature</code>, then restart the server.</>
        )}
        {temperature.status === "error" && <span className="text-danger">{temperature.error}</span>}
      </div>
    );
  }

  return (
    <div className="timeline-bar">
      <div className="tl-buttons">
        <button type="button" className="tl-btn tl-btn--primary" onClick={playing ? pause : play}
          aria-label={playing ? "Pause animation" : "Play animation"}>
          {playing ? <Pause size={18} /> : <Play size={18} />}
          <span>{playing ? "Pause" : "Play"}</span>
        </button>
        <button type="button" className="tl-btn" onClick={reset} aria-label="Reset to first year" title="Reset">
          <RotateCcw size={17} />
        </button>
      </div>

      <div className="tl-year" aria-live="polite">
        <small>YEAR</small>
        <strong>{year}</strong>
      </div>

      <div className="tl-slider">
        <input type="range" min={min} max={max} step={1} value={year} aria-label="Select year"
          onChange={(e) => { pause(); seek(Number(e.target.value)); }} />
        <div className="tl-ends"><span>{min}</span><span>{max}</span></div>
      </div>

      <label className="tl-speed">
        <span>SPEED</span>
        <select value={speed} onChange={(e) => setSpeed(Number(e.target.value))}>
          {SPEEDS.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
        </select>
      </label>

      {chartToggle && (
        <button type="button" className="tl-btn tl-chart-toggle" onClick={chartToggle.onToggle}
          aria-expanded={chartToggle.open}>
          Chart {chartToggle.open ? <ChevronDown size={16} /> : <ChevronUp size={16} />}
        </button>
      )}
    </div>
  );
}

export default TimelineBar;
