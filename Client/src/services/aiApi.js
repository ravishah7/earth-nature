import { apiGet, apiPost } from "./apiClient";

// The Copilot receives SELECTORS only — which region, which year, which chart
// view. The server resolves them against the same dataset that feeds the
// globe and graph, so numbers never travel from the browser.
//   context = { regionId | null (global), selectedYear, chartMode, compare }
function selectors(context) {
  return {
    regionId: context.regionId ?? null,
    selectedYear: context.selectedYear,
    chartMode: context.chartMode,
    compare: Boolean(context.compare),
  };
}

export async function sendCopilotMessage({ context, message, history = [], signal }) {
  const { data } = await apiPost(
    "/api/ai/chat",
    { context: selectors(context), message, history },
    { signal }
  );
  return data;
}

// What the Copilot would be given for this view (no API key needed).
export async function fetchCopilotContext(context, { signal } = {}) {
  const s = selectors(context);
  const { data } = await apiGet("/api/ai/context", {
    params: {
      regionId: s.regionId ?? undefined,
      selectedYear: s.selectedYear,
      chartMode: s.chartMode,
      compare: s.compare ? "true" : undefined,
    },
    signal,
  });
  return data.digest;
}
