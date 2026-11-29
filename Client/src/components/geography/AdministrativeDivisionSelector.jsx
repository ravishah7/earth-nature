import { useEffect, useMemo, useState } from "react";
import { fetchDivisions } from "../../services/regionApi";

// Most common division type in a country ("State", "Province", …) → label.
function labelFor(divisions) {
  const counts = new Map();
  for (const d of divisions) counts.set(d.type ?? "Division", (counts.get(d.type ?? "Division") ?? 0) + 1);
  const [top] = [...counts.entries()].sort((a, b) => b[1] - a[1])[0] ?? ["Division"];
  return top.toUpperCase();
}

// State / province drop-down for the selected country. Works for any country
// (names and types come from the data, nothing is hard-coded) and says plainly
// when the dataset has no first-level boundaries for it.
function AdministrativeDivisionSelector({ country, value, onSelect }) {
  const [result, setResult] = useState({ countryId: null, status: "idle", data: null });

  useEffect(() => {
    if (!country) return;
    let cancelled = false;
    fetchDivisions(country.id)
      .then((data) => !cancelled && setResult({ countryId: country.id, status: "ready", data }))
      .catch(() => !cancelled && setResult({ countryId: country.id, status: "error", data: null }));
    return () => { cancelled = true; };
  }, [country]);

  const current = country && result.countryId === country.id ? result : null;
  const divisions = current?.data?.divisions ?? [];

  // Group by type when a country mixes types (e.g. counties and districts).
  const groups = useMemo(() => {
    const byType = new Map();
    for (const d of divisions) {
      const key = d.type ?? "Division";
      if (!byType.has(key)) byType.set(key, []);
      byType.get(key).push(d);
    }
    return [...byType.entries()].sort((a, b) => b[1].length - a[1].length);
  }, [divisions]);

  let placeholder = "Select a country first";
  if (country && !current) placeholder = "Loading…";
  else if (current?.status === "error") placeholder = "Unavailable";
  else if (current?.status === "ready") placeholder = current.data.available ? "Select…" : "No boundaries available";

  const disabled = !current || current.status !== "ready" || !current.data.available;
  const label = divisions.length ? `${labelFor(divisions)} (${divisions.length})` : "STATE / PROVINCE";

  return (
    <div className="geo-field geo-field--full">
      <label>
        <span>{label}</span>
        <select
          value={value ?? ""}
          disabled={disabled}
          onChange={(e) => {
            const d = divisions.find((x) => x.id === e.target.value);
            if (d) onSelect(d);
          }}
        >
          <option value="">{placeholder}</option>
          {groups.length === 1
            ? groups[0][1].map((d) => <option key={d.id} value={d.id}>{d.name}</option>)
            : groups.map(([type, list]) => (
                <optgroup key={type} label={type}>
                  {list.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
                </optgroup>
              ))}
        </select>
      </label>
      {current?.status === "ready" && !current.data.available && (
        <small className="geo-note">{current.data.limitation}</small>
      )}
    </div>
  );
}

export default AdministrativeDivisionSelector;
