import { useCallback, useEffect, useRef, useState } from "react";
import { fetchBoundary, fetchDivisionsOverview } from "../services/boundaryApi";
import { locateRegion } from "../services/regionApi";

const EMPTY = {
  country: null,          // summary of the selected country
  division: null,         // summary of the selected state/province (inside `country`)
  countryBoundary: null,  // GeoJSON Feature
  divisionBoundary: null, // GeoJSON Feature
  overview: null,         // FeatureCollection of all divisions of `country`
  loading: false,
  error: null,
  notice: null,
};

// Single source of truth for "what is selected": Global → Country → State /
// Province. `region` (the ACTIVE region) is the division when one is selected,
// otherwise the country, so the chart, statistics and Copilot follow whichever
// level the person is studying. A request counter discards stale responses
// when the user clicks quickly.
export function useRegionSelection() {
  const [state, setState] = useState(EMPTY);
  const stateRef = useRef(EMPTY);
  const requestId = useRef(0);

  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  // Faint outlines of every division of the selected country (non-blocking).
  const loadOverview = useCallback(async (countryId) => {
    try {
      const overview = await fetchDivisionsOverview(countryId);
      setState((s) => (s.country?.id === countryId ? { ...s, overview } : s));
    } catch {
      /* the overview is decoration; selection still works without it */
    }
  }, []);

  const applyCountry = useCallback(async (summary, id) => {
    const feature = await fetchBoundary(summary.id);
    if (id !== requestId.current) return;
    setState((prev) => ({
      country: feature.properties,
      countryBoundary: feature,
      division: null,
      divisionBoundary: null,
      overview: prev.country?.id === summary.id ? prev.overview : null,
      loading: false,
      error: null,
      notice: null,
    }));
    if (feature.properties.adminDivisionsAvailable) loadOverview(summary.id);
  }, [loadOverview]);

  const applyDivision = useCallback(async (summary, id) => {
    const current = stateRef.current;
    const sameCountry = current.country?.id === summary.parentId;
    const [divisionFeature, countryFeature] = await Promise.all([
      fetchBoundary(summary.id),
      sameCountry ? Promise.resolve(current.countryBoundary) : fetchBoundary(summary.parentId),
    ]);
    if (id !== requestId.current) return;
    setState((prev) => ({
      country: countryFeature.properties,
      countryBoundary: countryFeature,
      division: divisionFeature.properties,
      divisionBoundary: divisionFeature,
      overview: prev.country?.id === summary.parentId ? prev.overview : null,
      loading: false,
      error: null,
      notice: null,
    }));
    if (!sameCountry) loadOverview(summary.parentId);
  }, [loadOverview]);

  const run = useCallback(async (work) => {
    const id = ++requestId.current;
    setState((s) => ({ ...s, loading: true, error: null, notice: null }));
    try {
      await work(id);
    } catch (err) {
      if (id === requestId.current) setState((s) => ({ ...s, loading: false, error: err.message }));
    }
  }, []);

  const selectCountry = useCallback((summary) => run((id) => applyCountry(summary, id)), [run, applyCountry]);
  const selectDivision = useCallback((summary) => run((id) => applyDivision(summary, id)), [run, applyDivision]);

  // Search results and drop-downs may hand us either level.
  const selectRegion = useCallback(
    (summary) => (summary.level === "admin1" ? selectDivision(summary) : selectCountry(summary)),
    [selectCountry, selectDivision]
  );

  // Globe click: if a country with division data is selected, try its
  // divisions first; otherwise (or if the click is elsewhere) pick the country.
  const selectByCoordinates = useCallback(
    (lat, lon) =>
      run(async (id) => {
        const current = stateRef.current;

        if (current.country?.adminDivisionsAvailable) {
          const { data: division } = await locateRegion(lat, lon, {
            level: "admin1",
            parentRegionId: current.country.id,
          });
          if (id !== requestId.current) return;
          if (division) return applyDivision(division, id);
        }

        const { data: country } = await locateRegion(lat, lon, { level: "country" });
        if (id !== requestId.current) return;

        if (!country) {
          setState((s) => ({ ...s, loading: false, notice: "No country boundary at this point (open ocean, or not in the dataset)." }));
          return;
        }
        if (country.id === current.country?.id) {
          setState((s) => ({
            ...s,
            loading: false,
            notice: current.country.adminDivisionsAvailable
              ? `No state/province boundary at this point in ${country.name}.`
              : `${country.name} has no state/province boundaries in the dataset.`,
          }));
          return;
        }
        return applyCountry(country, id);
      }),
    [run, applyCountry, applyDivision]
  );

  const clearDivision = useCallback(() => {
    requestId.current++;
    setState((s) => ({ ...s, division: null, divisionBoundary: null, loading: false, error: null, notice: null }));
  }, []);

  const clear = useCallback(() => {
    requestId.current++;
    setState(EMPTY);
  }, []);

  // One step up: division → country → global.
  const back = useCallback(() => {
    if (stateRef.current.division) clearDivision();
    else clear();
  }, [clearDivision, clear]);

  const region = state.division ?? state.country;
  const boundary = state.divisionBoundary ?? state.countryBoundary;

  return {
    ...state,
    region,
    boundary,
    selectRegion,
    selectCountry,
    selectDivision,
    selectByCoordinates,
    clearDivision,
    clear,
    back,
  };
}
