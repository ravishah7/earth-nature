import TemperatureChart from "../temperature/TemperatureChart";
import TemperatureComparison from "../temperature/TemperatureComparison";

// Chart + region comparison, with loading / error states. Rendered in the
// dock under the globe (wide layout) or in the "Chart" tab (stacked layout).
function TemperatureDashboard({ temperature, timeline, regionTimeline, chartView, onChartViewChange }) {
  if (temperature.status !== "ready") {
    return (
      <p className="dash-message">
        {temperature.status === "loading" ? "Loading NASA temperature grid…" : "Temperature data is not available yet."}
      </p>
    );
  }
  if (regionTimeline.status === "error") {
    return <p className="dash-message text-danger" role="alert">{regionTimeline.error}</p>;
  }
  if (regionTimeline.status !== "ready" || !regionTimeline.data) {
    return <p className="dash-message">Loading regional timeline…</p>;
  }

  const baselineLabel = temperature.data.meta.baseline.replace(" mean of each grid cell", "");
  return (
    <div className="chart-panel">
      <div className="chart-panel-main">
        <TemperatureChart
          timelineData={regionTimeline.data}
          selectedYear={timeline.year}
          baselineLabel={baselineLabel}
          mode={chartView.mode}
          compare={chartView.compare}
          onModeChange={(mode) => onChartViewChange({ ...chartView, mode })}
          onCompareChange={(compare) => onChartViewChange({ ...chartView, compare })}
        />
      </div>
      <div className="chart-panel-side">
        <TemperatureComparison timelineData={regionTimeline.data} />
      </div>
    </div>
  );
}

export default TemperatureDashboard;
