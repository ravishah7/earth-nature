import { useEffect, useState } from "react";
import { fetchContinents } from "../../services/regionApi";
import CountrySelector from "./CountrySelector";
import AdministrativeDivisionSelector from "./AdministrativeDivisionSelector";

// Global → Continent → Country → State / Province.
function RegionSelector({ country, division, onSelect, onContinentFocus }) {
  const [continents, setContinents] = useState([]);
  const [continentId, setContinentId] = useState("");

  useEffect(() => {
    fetchContinents().then(setContinents).catch(() => setContinents([]));
  }, []);

  // Follow selections made via search or by clicking the globe.
  useEffect(() => {
    if (country?.continentId) setContinentId(country.continentId);
  }, [country?.continentId]);

  const handleContinent = (e) => {
    const id = e.target.value;
    setContinentId(id);
    onContinentFocus?.(continents.find((c) => c.id === id) ?? null);
  };

  return (
    <div className="geo-selectors">
      <label className="geo-field">
        <span>CONTINENT</span>
        <select value={continentId} onChange={handleContinent}>
          <option value="">All continents</option>
          {continents.map((c) => (
            <option key={c.id} value={c.id}>{c.name} ({c.countryCount})</option>
          ))}
        </select>
      </label>

      <CountrySelector continentId={continentId} value={country?.id ?? ""} onSelect={onSelect} />

      <AdministrativeDivisionSelector country={country} value={division?.id ?? ""} onSelect={onSelect} />
    </div>
  );
}

export default RegionSelector;
