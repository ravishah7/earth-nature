import { X } from "lucide-react";

// Small label in the corner of the globe so the selected region is always
// visible (and clearable) even when the panel is collapsed on a phone.
function RegionChip({ region, loading, onReset }) {
  return (
    <div className="region-chip" aria-live="polite">
      <span className="region-chip-dot" />
      <span className="region-chip-name">
        {loading ? "Loading…" : region ? region.name : "Global view"}
      </span>
      {region && (
        <button type="button" onClick={onReset} aria-label="Back to global view" title="Back to global view">
          <X size={15} />
        </button>
      )}
    </div>
  );
}

export default RegionChip;
