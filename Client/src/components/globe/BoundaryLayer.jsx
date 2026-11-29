import { useEffect, useRef } from "react";
import {
  Cartesian3,
  ClassificationType,
  Color,
  CustomDataSource,
  PolygonHierarchy,
} from "cesium";

import { flyHome, flyToBbox } from "../../utils/geoUtils";

const CYAN = Color.fromCssColorString("#65d7ff");
const WHITE = Color.WHITE;
const HALO = Color.BLACK.withAlpha(0.55);

const toPositions = (ring) => Cartesian3.fromDegreesArray(ring.flat());
const touchesPole = (ring) => ring.some(([, lat]) => Math.abs(lat) >= 89.9);
const polygonsOf = (g) => (g.type === "Polygon" ? [g.coordinates] : g.coordinates);

// Draws a Polygon/MultiPolygon. `fill` is an optional Color for a terrain-
// draped fill; `lines` is a list of { color, width } drawn (in order) as
// ground-clamped outlines of every ring. Two lines (a dark halo under a bright
// one) keep the selected outline readable on top of any heatmap colour.
function drawGeometry(entities, geometry, { fill, lines }) {
  for (const [outer, ...holes] of polygonsOf(geometry)) {
    // Rings that run along a pole (Antarctica) cannot be filled on a globe.
    if (fill && !touchesPole(outer)) {
      entities.add({
        polygon: {
          hierarchy: new PolygonHierarchy(
            toPositions(outer),
            holes.map((h) => new PolygonHierarchy(toPositions(h)))
          ),
          material: fill,
          classificationType: ClassificationType.TERRAIN,
        },
      });
    }
    for (const ring of [outer, ...holes]) {
      const positions = toPositions(ring);
      for (const { color, width } of lines) {
        entities.add({ polyline: { positions, width, material: color, clampToGround: true } });
      }
    }
  }
}

// Replace everything in a data source, batching so Cesium updates once.
function redraw(dataSource, draw) {
  const { entities } = dataSource;
  entities.suspendEvents();
  try {
    entities.removeAll();
    draw(entities);
  } catch (err) {
    console.error("[BoundaryLayer] could not draw boundary", err);
  } finally {
    entities.resumeEvents();
  }
}

// Three layers, bottom to top:
//   overview — faint outlines of every state/province of the selected country
//   country  — the selected country's outline (+ light fill)
//   division — the selected state/province (halo + white outline + fill)
// The camera flies to the most specific selection.
function BoundaryLayer({ viewer, countryBoundary, divisionBoundary, overview }) {
  const sources = useRef(null); // { overview, country, division }
  const hadSelection = useRef(false);

  // Data sources: created once per viewer.
  useEffect(() => {
    if (!viewer) return;
    const made = {
      overview: new CustomDataSource("division-overview"),
      country: new CustomDataSource("selected-country"),
      division: new CustomDataSource("selected-division"),
    };
    Object.values(made).forEach((ds) => viewer.dataSources.add(ds));
    sources.current = made;
    return () => {
      sources.current = null;
      if (viewer.isDestroyed()) return;
      Object.values(made).forEach((ds) => viewer.dataSources.remove(ds, true));
    };
  }, [viewer]);

  const hasDivision = Boolean(divisionBoundary);

  // Camera first, so a drawing problem can never stop the zoom.
  const target = divisionBoundary ?? countryBoundary;
  useEffect(() => {
    if (!viewer) return;
    if (target) {
      hadSelection.current = true;
      flyToBbox(viewer, target.properties.focusBbox ?? target.properties.bbox);
    } else if (hadSelection.current) {
      hadSelection.current = false;
      flyHome(viewer); // back to the global view
    }
  }, [viewer, target]);

  useEffect(() => {
    const ds = sources.current?.overview;
    if (!ds) return;
    redraw(ds, (entities) => {
      for (const f of overview?.features ?? []) {
        drawGeometry(entities, f.geometry, { lines: [{ color: CYAN.withAlpha(0.5), width: 1.2 }] });
      }
    });
  }, [viewer, overview]);

  useEffect(() => {
    const ds = sources.current?.country;
    if (!ds) return;
    redraw(ds, (entities) => {
      if (!countryBoundary) return;
      drawGeometry(entities, countryBoundary.geometry, {
        // Lighter fill once a division is chosen so it stands out.
        fill: CYAN.withAlpha(hasDivision ? 0.05 : 0.14),
        lines: [{ color: CYAN, width: 2.5 }],
      });
    });
  }, [viewer, countryBoundary, hasDivision]);

  useEffect(() => {
    const ds = sources.current?.division;
    if (!ds) return;
    redraw(ds, (entities) => {
      if (!divisionBoundary) return;
      drawGeometry(entities, divisionBoundary.geometry, {
        fill: WHITE.withAlpha(0.14),
        lines: [{ color: HALO, width: 6 }, { color: WHITE, width: 2.5 }],
      });
    });
  }, [viewer, divisionBoundary]);

  return null;
}

export default BoundaryLayer;
