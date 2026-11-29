import { ChevronRight, Globe2, Info, TriangleAlert } from "lucide-react";

// Side-panel card for the selected region, with a breadcrumb
// (Global › Country › State / Province) whose parts are clickable.
function RegionPanel({ country, division, loading, error, notice, onGlobal, onCountry }) {
  const region = division ?? country;

  return (
    <section className="location-panel region-panel" aria-live="polite">
      <div className="panel-heading">
        <div className="panel-icon"><Globe2 size={19} /></div>
        <div className="panel-heading-text">
          <p className="eyebrow">{division ? "SELECTED STATE / PROVINCE" : "SELECTED REGION"}</p>
          <h2>{region ? region.name : "Global view"}</h2>
        </div>
      </div>

      <nav className="crumbs" aria-label="Region hierarchy">
        <button type="button" onClick={onGlobal} disabled={!country} className={!country ? "current" : ""}>Global</button>
        {country && (
          <>
            <ChevronRight size={13} />
            <button type="button" onClick={onCountry} disabled={!division} className={!division ? "current" : ""}>{country.name}</button>
          </>
        )}
        {division && (
          <>
            <ChevronRight size={13} />
            <span className="current">{division.name}</span>
          </>
        )}
      </nav>

      {loading && <p className="region-status">Loading boundary…</p>}
      {error && (
        <p className="region-status region-error" role="alert"><TriangleAlert size={14} /> {error}</p>
      )}
      {notice && !loading && <p className="region-status"><Info size={14} /> {notice}</p>}

      {region ? (
        <dl className="region-facts">
          <div><dt>LEVEL</dt><dd>{division ? division.type ?? "First-level division" : "Country"}</dd></div>
          <div><dt>CODE</dt><dd>{division ? division.iso3166_2 ?? division.adm1Code ?? division.id : country.iso3 ?? country.id}</dd></div>
          <div><dt>{division ? "COUNTRY" : "CONTINENT"}</dt><dd>{division ? country.name : country.continent}</dd></div>
          <div><dt>{division ? "CONTINENT" : "SUBREGION"}</dt><dd>{division ? country.continent : country.subregion ?? "—"}</dd></div>
          {!division && (
            <div className="wide">
              <dt>FIRST-LEVEL DIVISIONS</dt>
              <dd>
                {country.adminDivisionsAvailable
                  ? `${country.divisionCount} available — pick one from the list or click it on the globe`
                  : "No boundaries in the Natural Earth dataset for this country"}
              </dd>
            </div>
          )}
        </dl>
      ) : (
        !loading && (
          <p className="region-hint">
            Click a country on the globe, pick one from the lists, or search by name. Then choose a state or province.
          </p>
        )
      )}

      {division && (
        <div className="region-actions">
          <button type="button" className="region-reset" onClick={onCountry}>← Back to {country.name}</button>
          <button type="button" className="region-reset" onClick={onGlobal}>Global view</button>
        </div>
      )}
      {country && !division && (
        <div className="region-actions">
          <button type="button" className="region-reset" onClick={onGlobal}>← Back to global view</button>
        </div>
      )}

      <p className="region-attribution">
        Boundaries: Natural Earth (public domain), 1:10m generalised — approximate, not survey-grade.
      </p>
    </section>
  );
}

export default RegionPanel;
