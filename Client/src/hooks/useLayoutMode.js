import { useSyncExternalStore } from "react";

// Generic media-query hook (re-renders only when the match flips).
export function useMediaQuery(query, serverValue = false) {
  return useSyncExternalStore(
    (onChange) => {
      const mql = window.matchMedia(query);
      mql.addEventListener("change", onChange);
      return () => mql.removeEventListener("change", onChange);
    },
    () => window.matchMedia(query).matches,
    () => serverValue
  );
}

// "wide"    ≥ 1024 px  laptops, desktops, iPad landscape / iPad Pro:
//                      side panel on the left, globe + timeline + chart dock on the right.
// "stacked" < 1024 px  phones and iPad portrait: globe on top, timeline bar under it,
//                      tabbed bottom sheet below.
// The globe lives in the same place in the React tree in both modes, so
// resizing or rotating the device never rebuilds the Cesium viewer.
export function useLayoutMode() {
  return useMediaQuery("(min-width: 1024px)", true) ? "wide" : "stacked";
}
