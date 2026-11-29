import { X } from "lucide-react";

// Corner label on the globe: always shows what is selected and steps back one
// level (state → country → global) so it works even when the panel is collapsed.
function RegionChip({ country, division, loading, onBack }) {
  const label = loading ? "Loading…" : division ? `${division.name} · ${country.name}` : country ? country.name : "Global view";
  return (
    <div className="region-chip" aria-live="polite">
      <span className="region-chip-dot" />
      <span className="region-chip-name">{label}</span>
      {country && (
        <button type="button" onClick={onBack} aria-label={division ? `Back to ${country.name}` : "Back to global view"} title="Back one level">
          <X size={15} />
        </button>
      )}
    </div>
  );
}

export default RegionChip;
