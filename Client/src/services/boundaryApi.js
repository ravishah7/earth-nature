import { apiGet } from "./apiClient";

// Boundaries are large; keep each one after the first load so re-selecting a
// region (or going back to it) is instant. In-flight requests are shared.
const loaded = new Map();
const inflight = new Map();

function cachedGet(key, path) {
  if (loaded.has(key)) return Promise.resolve(loaded.get(key));
  if (!inflight.has(key)) {
    const p = apiGet(path)
      .then((r) => {
        loaded.set(key, r.data);
        return r.data;
      })
      .finally(() => inflight.delete(key));
    inflight.set(key, p);
  }
  return inflight.get(key);
}

// GeoJSON Feature for a country or a first-level division.
export const fetchBoundary = (regionId) =>
  cachedGet(`b:${regionId}`, `/api/regions/${encodeURIComponent(regionId)}/boundary`);

// FeatureCollection of every first-level division of a country (empty when
// the dataset has none for that country).
export const fetchDivisionsOverview = (countryId) =>
  cachedGet(`o:${countryId}`, `/api/regions/${encodeURIComponent(countryId)}/administrative-divisions/boundaries`);
