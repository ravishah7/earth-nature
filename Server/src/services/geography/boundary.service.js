import { getGeoStore, loadDivisionFeatures } from "./geoStore.js";
import { getRegionRecord, toSummary } from "./region.service.js";
import { HttpError } from "../../utils/response.js";
import { roundGeometry } from "../../utils/geoProcessing.js";

// Returns a GeoJSON Feature for a country or a first-level division.
// properties = the region summary (name, ids, bbox, focusBbox, …).
export async function getBoundaryFeature(regionId) {
  const record = getRegionRecord(regionId);
  if (!record) throw new HttpError(404, "REGION_NOT_FOUND", `Unknown region "${regionId}".`);
  const s = getGeoStore();

  let geometry;
  if (record.level === "country") {
    geometry = s.countryGeometry.get(regionId);
  } else {
    const features = await loadDivisionFeatures(record.parentId);
    geometry = features.find((f) => f.id === regionId)?.geometry;
  }
  if (!geometry) {
    throw new HttpError(404, "BOUNDARY_UNAVAILABLE", `No boundary available for "${regionId}".`);
  }
  return { type: "Feature", id: regionId, properties: toSummary(record), geometry };
}

// Overview of ALL first-level divisions of a country in one FeatureCollection,
// for drawing faint outlines around the selected state/province. Coordinates
// are rounded to 3 decimals (~100 m): far finer than the 1:10m source, and
// small enough to ship for large countries (the largest, Russia, is ~2 MB
// before compression).
const OVERVIEW_PRECISION = 3;
const OVERVIEW_CACHE_SIZE = 12;
const overviewCache = new Map();

export async function getDivisionsOverview(countryId) {
  const country = getGeoStore().countryById.get(countryId);
  if (!country) throw new HttpError(404, "REGION_NOT_FOUND", `Unknown country "${countryId}".`);

  if (overviewCache.has(countryId)) {
    const hit = overviewCache.get(countryId);
    overviewCache.delete(countryId);
    overviewCache.set(countryId, hit);
    return hit;
  }

  const features = [];
  for (const f of await loadDivisionFeatures(countryId)) {
    const geometry = roundGeometry(f.geometry, OVERVIEW_PRECISION);
    if (!geometry) continue;
    features.push({ type: "Feature", id: f.id, properties: toSummary(f.properties), geometry });
  }
  const result = { type: "FeatureCollection", features };
  overviewCache.set(countryId, result);
  if (overviewCache.size > OVERVIEW_CACHE_SIZE) overviewCache.delete(overviewCache.keys().next().value);
  return result;
}
