
import { useState, useCallback, useMemo } from "react";

import EarthGlobe from "./components/globe/EarthGlobe";
import BoundaryLayer from "./components/globe/BoundaryLayer";
import TemperatureLayer from "./components/globe/TemperatureLayer";
import Navbar from "./components/layout/Navbar";
import LocationPanel from "./components/layout/LocationPanel";
import RegionChip from "./components/layout/RegionChip";
import WorkspacePanel from "./components/layout/WorkspacePanel";
import RegionSearch from "./components/geography/RegionSearch";
import RegionSelector from "./components/geography/RegionSelector";
import RegionPanel from "./components/dashboard/RegionPanel";
import TemperatureDashboard from "./components/dashboard/TemperatureDashboard";
import TemperatureLegend from "./components/temperature/TemperatureLegend";
import TemperatureStatistics from "./components/temperature/TemperatureStatistics";
import TimelineBar from "./components/temperature/TimelineBar";
import EarthCopilot from "./components/ai/EarthCopilot";

import { useTemperatureData } from "./hooks/useTemperatureData";
import { useTimeline } from "./hooks/useTimeline";
import { useRegionTimeline } from "./hooks/useRegionTimeline";
import { useRegionSelection } from "./hooks/useRegionSelection";
import { useLayoutMode, useMediaQuery } from "./hooks/useLayoutMode";
import { flyHome, flyToBbox } from "./utils/geoUtils";

import "./App.css";
import "./styles/geography.css";
import "./styles/temperature.css";
import "./styles/copilot.css";

const TABS = {
  wide: ["explore", "copilot"],
  stacked: ["explore", "chart", "copilot"],
};

function App() {
  const layout = useLayoutMode(); // "wide" | "stacked"
  const roomy = useMediaQuery("(min-width: 1024px) and (min-height: 780px)");

  const [location, setLocation] = useState(null);
  const [viewer, setViewer] = useState(null);
  const selection = useRegionSelection();
  const { selectByCoordinates, selectRegion, clear, clearDivision, back, country, division } = selection;

  // One dataset, one timeline, one selected region: the globe, chart,
  // statistics AND the AI Copilot all read from these, so they cannot disagree.
  const temperature = useTemperatureData();
  const years = temperature.data?.years;
  const timeline = useTimeline({ min: years?.[0] ?? 2001, max: years?.at(-1) ?? 2025 });
  const regionTimeline = useRegionTimeline(selection.region?.id ?? null, temperature.data);

  // What the chart is showing (lifted so the Copilot knows too).
  const [chartView, setChartView] = useState({ mode: "anomaly", compare: true });

  // ----- layout state -----
  const [tab, setTab] = useState("explore");
  const [sheetOpen, setSheetOpen] = useState(() => window.innerHeight >= 700);
  const [chartOpenChoice, setChartOpenChoice] = useState(null); // null = automatic
  const [legendOpenChoice, setLegendOpenChoice] = useState(null);
  const chartOpen = chartOpenChoice ?? roomy;
  const legendOpen = legendOpenChoice ?? roomy;

  const tabs = TABS[layout];
  const activeTab = tabs.includes(tab) ? tab : "explore";

  const handleTab = useCallback((id) => {
    setTab(id);
    setSheetOpen(true);
  }, []);

  // Clicking the globe records coordinates and resolves the country there.
  const handleLocationSelect = useCallback((coordinates) => {
    setLocation(coordinates);
    selectByCoordinates(coordinates.latitude, coordinates.longitude);
  }, [selectByCoordinates]);

  // Choosing a continent only moves the camera; continents have no boundary.
  const handleContinentFocus = useCallback((continent) => {
    if (continent?.focusBbox) flyToBbox(viewer, continent.focusBbox, { ratio: 0.05 });
    else flyHome(viewer);
  }, [viewer]);

  // The pipeline to the Copilot: selectors only (the server resolves numbers).
  const studyContext = useMemo(() => ({
    regionId: selection.region?.id ?? null,
    regionName: division && country ? `${division.name}, ${country.name}` : selection.region?.name ?? "Global",
    parentName: division ? country?.name : null,
    selectedYear: timeline.year,
    chartMode: chartView.mode,
    compare: chartView.compare,
    playing: timeline.playing,
  }), [selection.region, country, division, timeline.year, timeline.playing, chartView]);

  const baselineLabel = temperature.data?.meta.baseline.replace(" mean of each grid cell", "");

  const chart = (
    <TemperatureDashboard
      temperature={temperature}
      timeline={timeline}
      regionTimeline={regionTimeline}
      chartView={chartView}
      onChartViewChange={setChartView}
    />
  );

  const panes = {
    explore: (
      <>
        <RegionSearch onSelect={selectRegion} />
        <RegionSelector
          country={country}
          division={division}
          onSelect={selectRegion}
          onContinentFocus={handleContinentFocus}
        />
        <RegionPanel
          country={country}
          division={division}
          loading={selection.loading}
          error={selection.error}
          notice={selection.notice}
          onGlobal={clear}
          onCountry={clearDivision}
        />
        <TemperatureStatistics
          timelineData={regionTimeline.data}
          year={timeline.year}
          status={regionTimeline.status}
          error={regionTimeline.error}
        />
        <LocationPanel location={location} />
      </>
    ),
    chart: layout === "stacked" && activeTab === "chart" ? chart : null,
    copilot: <EarthCopilot context={studyContext} ready={temperature.status === "ready"} />,
  };

  return (
    <main className="app-shell">
      <Navbar />

      <div className={`workspace workspace--${layout}`}>

        {/* Globe, timeline and (wide layout) chart dock */}
        <section className="center">
          <div className="globe-stage">
            <EarthGlobe onLocationSelect={handleLocationSelect} onViewerReady={setViewer} />
            <BoundaryLayer
              viewer={viewer}
              countryBoundary={selection.countryBoundary}
              divisionBoundary={selection.divisionBoundary}
              overview={selection.overview}
            />
            <TemperatureLayer viewer={viewer} data={temperature.data} timeline={timeline} />

            <div className="stage-top-left">
              <RegionChip country={country} division={division} loading={selection.loading} onBack={back} />
            </div>
            {temperature.status === "ready" && (
              <div className="stage-top-right">
                <TemperatureLegend
                  baselineLabel={baselineLabel}
                  open={legendOpen}
                  onToggle={() => setLegendOpenChoice(!legendOpen)}
                />
              </div>
            )}
          </div>

          <TimelineBar
            timeline={timeline}
            temperature={temperature}
            chartToggle={layout === "wide" ? { open: chartOpen, onToggle: () => setChartOpenChoice(!chartOpen) } : null}
          />

          {layout === "wide" && chartOpen && <div className="dock-chart">{chart}</div>}
        </section>

        {/* Left side panel (wide) / bottom sheet (stacked) */}
        <WorkspacePanel
          layout={layout}
          tabs={tabs}
          activeTab={activeTab}
          onTab={handleTab}
          panes={panes}
          sheetOpen={sheetOpen}
          onSheetToggle={() => setSheetOpen((o) => !o)}
        />

      </div>
      <footer className="app-footer">
        <span>EarthExplorer</span>
        <span>Exploring Earth, one place at a time.</span>
      </footer>
    </main>
  );
}

export default App;
