// The Copilot's data pipeline.
//
// The browser sends only SELECTORS describing what the person is studying:
//   { regionId | null (global), selectedYear, chartMode, compare }
// It never sends numbers. This module resolves those selectors against the
// same server-side dataset and the same analysis functions that feed the
// globe, graph and statistics panel, so the Copilot and the screen cannot
// disagree. Rankings, differences and extremes are computed here so the
// language model never has to do arithmetic.

import { getTemperatureStore } from "../analysis/temperatureStore.js";
import {
  getRegionTimeline,
  getMask,
  isGlobalId,
  GLOBAL_ID,
} from "../analysis/temperatureAnalysis.service.js";
import { cellAnomalyStats } from "../analysis/aggregation.service.js";
import { HttpError } from "../../utils/response.js";
import { parseRegionId } from "../../utils/validators.js";

const r3 = (x) => Math.round(x * 1000) / 1000;
const CHART_MODES = new Set(["anomaly", "mean"]);

// Validate the selectors from a request body / query. Returns a clean object.
export function parseStudyContext(raw = {}) {
  const store = getTemperatureStore();
  const regionId = isGlobalId(raw.regionId) ? null : parseRegionId(raw.regionId);

  let selectedYear = raw.selectedYear;
  if (selectedYear === undefined || selectedYear === null || selectedYear === "") {
    selectedYear = store.years.at(-1);
  }
  selectedYear = Number(selectedYear);
  if (!store.years.includes(selectedYear)) {
    throw new HttpError(
      400,
      "INVALID_YEAR",
      `selectedYear must be one of ${store.years[0]}–${store.years.at(-1)}.`
    );
  }

  const chartMode = raw.chartMode ?? "anomaly";
  if (!CHART_MODES.has(chartMode)) {
    throw new HttpError(400, "INVALID_CHART_MODE", "chartMode must be 'anomaly' or 'mean'.");
  }
  return { regionId, selectedYear, chartMode, compare: Boolean(raw.compare) };
}

function extremes(valid) {
  const best = (key, dir) =>
    valid.reduce((a, r) => (dir * (r[key] - a[key]) > 0 ? r : a));
  const hiA = best("anomaly", 1), loA = best("anomaly", -1);
  const hiT = best("meanTemp", 1), loT = best("meanTemp", -1);
  return {
    highestAnomaly: { year: hiA.year, anomaly: hiA.anomaly },
    lowestAnomaly: { year: loA.year, anomaly: loA.anomaly },
    highestTemperature: { year: hiT.year, meanTemperature: hiT.meanTemp },
    lowestTemperature: { year: loT.year, meanTemperature: loT.meanTemp },
  };
}

// What the person is looking at right now, with every comparison pre-computed.
function focusYearBlock(data, year) {
  const row = data.series.find((s) => s.year === year);
  const prev = data.series.find((s) => s.year === year - 1);
  const globalRow = data.global.series.find((s) => s.year === year);
  const parentRow = data.parent?.series.find((s) => s.year === year);

  const valid = data.series.filter((s) => s.anomaly !== null);
  let rank = null;
  if (row && row.anomaly !== null) {
    rank = {
      byAnomalyWarmestFirst: 1 + valid.filter((s) => s.anomaly > row.anomaly).length,
      outOfValidYears: valid.length,
    };
  }
  const diff = (a, b) => (a != null && b != null ? r3(a - b) : null);

  return {
    year,
    hasData: Boolean(row && row.anomaly !== null),
    anomaly: row?.anomaly ?? null,
    meanTemperature: row?.meanTemp ?? null,
    baselineTemperature: row?.baselineTemp ?? null,
    coverage: row?.coverage ?? null,
    changeFromPreviousYear: diff(row?.anomaly, prev?.anomaly),
    rank,
    minusGlobalAnomaly: data.region.level === "global" ? null : diff(row?.anomaly, globalRow?.anomaly),
    minusParentAnomaly: parentRow ? diff(row?.anomaly, parentRow.anomaly) : null,
  };
}

const LIMITATIONS = [
  "Values are annual means of NASA POWER T2M (MERRA-2 reanalysis air temperature at 2 m), not land-surface temperature and not raw station observations.",
  "Anomaly = annual mean minus the baseline-period mean of the same grid cell; it is not an absolute temperature.",
  "The grid is coarse; regional values are area-weighted averages of grid cells and cannot describe cities or street-level conditions.",
  "The linear trend is descriptive. No significance test is implemented and the data alone cannot establish a cause.",
];

// Build everything the Copilot may use, plus a short digest for the UI.
export async function buildStudyEvidence(rawContext) {
  const ctx = parseStudyContext(rawContext);
  const store = getTemperatureStore();
  const { data, meta } = await getRegionTimeline(ctx.regionId);

  const valid = data.series.filter((s) => s.anomaly !== null && s.meanTemp !== null);
  if (valid.length === 0) {
    throw new HttpError(422, "NO_VALID_DATA", "This region has no valid annual observations to analyse.");
  }

  const focus = focusYearBlock(data, ctx.selectedYear);
  const mask = await getMask(ctx.regionId, store.grid);
  const spatial = cellAnomalyStats(mask, store, ctx.selectedYear);
  const missingYears = data.series.filter((s) => s.anomaly === null).map((s) => s.year);

  const evidence = {
    view: {
      description:
        "What the person is looking at right now. 'This year' / 'now' means selectedYear. The globe colours show temperature ANOMALY for selectedYear.",
      regionId: ctx.regionId ?? GLOBAL_ID,
      selectedYear: ctx.selectedYear,
      chartMode: ctx.chartMode === "anomaly" ? "annual anomaly" : "annual mean air temperature",
      comparisonLinesShown: ctx.compare,
      yearRange: [data.years[0], data.years.at(-1)],
    },
    region: data.region,
    focusYear: focus,
    spatialSnapshot: spatial,
    years: data.years,
    annualObservations: data.series.map((row) => ({
      year: row.year,
      meanTemperature: row.meanTemp,
      anomaly: row.anomaly,
      coverage: row.coverage,
    })),
    regionalSummary: data.summary,
    parentRegion: data.parent ? { name: data.parent.name, summary: data.parent.summary } : null,
    globalComparison: data.global?.summary ?? null,
    coverage: data.coverage,
    notes: data.notes,
    metadata: {
      source: meta.source,
      resolution: meta.resolution,
      baseline: meta.baseline,
      units: meta.units,
      missing: meta.missing,
      datasetBuiltAt: store.meta.builtAt,
    },
    extremes: extremes(valid),
    limitations: LIMITATIONS,
  };

  // Compact, human-readable view of the same evidence for the interface.
  const digest = {
    region: { id: ctx.regionId ?? GLOBAL_ID, name: data.region.name, level: data.region.level },
    view: { selectedYear: ctx.selectedYear, chartMode: ctx.chartMode, compare: ctx.compare, yearRange: evidence.view.yearRange },
    focusYear: focus,
    spatialSnapshot: spatial,
    series: { validYears: valid.length, totalYears: data.series.length, missingYears },
    trend: data.summary.trend ? { perDecade: data.summary.trend.perDecade, stdErrPerDecade: data.summary.trend.stdErrPerDecade } : null,
    recentMinusBaseline: data.summary.recentMinusBaseline,
    baseline: meta.baseline,
    resolution: meta.resolution,
    source: meta.source,
    datasetBuiltAt: store.meta.builtAt,
    warnings: data.notes,
  };

  return { context: ctx, evidence, digest, regionName: data.region.name };
}
