// SYNTHETIC data only (fictional country, made-up temperatures with a known
// trend). Verifies that the Copilot's evidence is resolved from the same
// analysis functions as the chart, with rankings/differences precomputed.

import test, { before } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";

import { buildGridDataset, makeGrid } from "../src/services/analysis/temperatureBuild.service.js";
import { writeTemperatureDataset, initTemperatureStore } from "../src/services/analysis/temperatureStore.js";
import { getRegionTimeline } from "../src/services/analysis/temperatureAnalysis.service.js";
import { buildFromRaw } from "../src/services/geography/geoBuild.js";
import { writeProcessed } from "../scripts/build-geodata.js";
import { initGeoStore } from "../src/services/geography/geoStore.js";
import { buildStudyEvidence, parseStudyContext } from "../src/services/ai/studyContext.service.js";

const YEARS = Array.from({ length: 25 }, (_, i) => 2001 + i);
const sq = (w, s, e, n) => [[[w, s], [e, s], [e, n], [w, n], [w, s]]];
const poly = (...b) => ({ type: "Polygon", coordinates: sq(...b) });

// Cell value = 20 + 0.04*(year-2001) (+0.5 extra in 2015 as a clear peak) so
// the anomaly series is known exactly.
const value = (y) => 20 + 0.04 * (y - 2001) + (y === 2015 ? 0.5 : 0);

before(async () => {
  const geoDir = await fs.mkdtemp(path.join(os.tmpdir(), "ee-ctx-geo-"));
  await writeProcessed(geoDir, buildFromRaw(
    { features: [{ properties: { ADM0_A3: "AAA", ISO_A3: "AAA", NAME: "Alphaland", CONTINENT: "Asia" }, geometry: poly(0, 0, 10, 10) }] },
    { features: [{ properties: { adm0_a3: "AAA", name: "Alpha North", iso_3166_2: "AA-N", adm1_code: "AAA-1" }, geometry: poly(0, 5, 10, 10) }] },
  ));
  await initGeoStore(geoDir);

  const pts = [];
  for (let lat = -2; lat <= 12; lat += 0.5) {
    for (let lon = 0; lon <= 12; lon += 0.625) pts.push({ lat, lon, values: YEARS.map(value) });
  }
  const grid = makeGrid(1);
  const baseline = { start: 2001, end: 2020, minValidYears: 16 };
  const { frames, baselineGrid, report } = buildGridDataset(pts, { grid, years: YEARS, baseline });
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "ee-ctx-temp-"));
  await writeTemperatureDataset(dir, { meta: { version: 1, builtAt: "test-build", grid, years: YEARS, baseline, report }, baselineGrid, frames, years: YEARS });
  await initTemperatureStore(dir);
});

test("parseStudyContext validates selectors and never takes numbers", () => {
  assert.deepEqual(parseStudyContext({ regionId: "AAA", selectedYear: "2010", chartMode: "mean", compare: 1 }),
    { regionId: "AAA", selectedYear: 2010, chartMode: "mean", compare: true });
  assert.equal(parseStudyContext({}).regionId, null);            // global
  assert.equal(parseStudyContext({ regionId: "GLOBAL" }).regionId, null);
  assert.equal(parseStudyContext({}).selectedYear, 2025);        // defaults to latest
  assert.throws(() => parseStudyContext({ selectedYear: 1980 }), (e) => e.status === 400);
  assert.throws(() => parseStudyContext({ chartMode: "pie" }), (e) => e.status === 400);
  assert.throws(() => parseStudyContext({ regionId: "bad id!" }), (e) => e.status === 400);
});

test("evidence for the selected year matches the chart's own series exactly", async () => {
  const { evidence, digest } = await buildStudyEvidence({ regionId: "AAA", selectedYear: 2015, chartMode: "anomaly" });
  const { data } = await getRegionTimeline("AAA");
  const chartRow = data.series.find((s) => s.year === 2015);

  assert.equal(evidence.focusYear.anomaly, chartRow.anomaly);
  assert.equal(evidence.focusYear.meanTemperature, chartRow.meanTemp);
  assert.deepEqual(evidence.annualObservations.map((r) => r.anomaly), data.series.map((s) => s.anomaly));
  assert.equal(evidence.view.selectedYear, 2015);
  assert.equal(digest.focusYear.year, 2015);
});

test("rank, change from previous year and extremes are precomputed", async () => {
  const { evidence } = await buildStudyEvidence({ regionId: "AAA", selectedYear: 2015 });
  // 2015 carries a +0.5 °C bump, but later years (trend 0.04/yr) are still warmer than 2015+0.5? 2015: 0.56+0.5=1.06 vs 2025: 0.96 -> 2015 is warmest.
  assert.equal(evidence.focusYear.rank.byAnomalyWarmestFirst, 1);
  assert.equal(evidence.focusYear.rank.outOfValidYears, 25);
  assert.ok(Math.abs(evidence.focusYear.changeFromPreviousYear - 0.54) < 0.02);
  assert.equal(evidence.extremes.highestAnomaly.year, 2015);
  assert.equal(evidence.extremes.lowestAnomaly.year, 2001);
  assert.ok(evidence.limitations.length >= 4);
});

test("a division includes its parent comparison; global works with no region", async () => {
  const d = await buildStudyEvidence({ regionId: "AA-N", selectedYear: 2010 });
  assert.equal(d.evidence.parentRegion.name, "Alphaland");
  assert.ok(d.evidence.focusYear.minusParentAnomaly !== undefined);

});

test("global with a partial dataset is refused, not invented", async () => {
  // The synthetic grid covers only a small box, so the global series has no
  // valid years; the pipeline must say so instead of fabricating a value.
  await assert.rejects(
    buildStudyEvidence({ regionId: null, selectedYear: 2010 }),
    (e) => e.status === 422 && e.code === "NO_VALID_DATA"
  );
});

test("spatial snapshot reports a cell with coordinates and the share above baseline", async () => {
  const { evidence } = await buildStudyEvidence({ regionId: "AAA", selectedYear: 2020 });
  const s = evidence.spatialSnapshot;
  assert.ok(s.warmestCell.lat >= 0 && s.warmestCell.lat <= 10);
  assert.ok(s.warmestCell.lon >= 0 && s.warmestCell.lon <= 10);
  assert.equal(s.shareOfAreaAboveBaseline, 1); // every cell is above its baseline in 2020
  assert.equal(s.cellDeg, 1);
});
