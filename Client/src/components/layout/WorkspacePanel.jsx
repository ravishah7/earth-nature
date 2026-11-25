import { ChevronDown, ChevronUp, Compass, Sparkles, TrendingUp } from "lucide-react";

const TAB_META = {
  explore: { label: "Explore", Icon: Compass },
  chart: { label: "Chart", Icon: TrendingUp },
  copilot: { label: "Copilot", Icon: Sparkles },
};

// Tabbed side panel (wide layout) / bottom sheet (stacked layout).
// Every tab body is kept mounted (just hidden) so a Copilot conversation or a
// half-typed search is never lost when switching tabs. Panes that are cheap to
// rebuild and measure their own size (the chart) are passed as null while
// inactive.
function WorkspacePanel({ layout, tabs, activeTab, onTab, panes, sheetOpen, onSheetToggle }) {
  const stacked = layout === "stacked";
  const open = !stacked || sheetOpen;

  return (
    <aside className={`panel panel--${layout} ${open ? "is-open" : "is-closed"}`}>
      <div className="panel-tabs" role="tablist" aria-label="Workspace">
        {tabs.map((id) => {
          const { label, Icon } = TAB_META[id];
          const selected = id === activeTab;
          return (
            <button
              key={id}
              type="button"
              role="tab"
              id={`tab-${id}`}
              aria-selected={selected}
              aria-controls={`pane-${id}`}
              className="panel-tab"
              onClick={() => (stacked && selected ? onSheetToggle() : onTab(id))}
            >
              <Icon size={16} />
              <span>{label}</span>
            </button>
          );
        })}
        {stacked && (
          <button type="button" className="sheet-toggle" onClick={onSheetToggle}
            aria-label={sheetOpen ? "Collapse panel" : "Expand panel"} aria-expanded={sheetOpen}>
            {sheetOpen ? <ChevronDown size={18} /> : <ChevronUp size={18} />}
          </button>
        )}
      </div>

      <div className="panel-body" hidden={!open}>
        {tabs.map((id) => (
          <div
            key={id}
            id={`pane-${id}`}
            role="tabpanel"
            aria-labelledby={`tab-${id}`}
            className={`pane pane--${id}`}
            hidden={id !== activeTab}
          >
            {panes[id]}
          </div>
        ))}
      </div>
    </aside>
  );
}

export default WorkspacePanel;
