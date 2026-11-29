import { getBoundaryFeature, getDivisionsOverview } from "../services/geography/boundary.service.js";
import { getGeoStore } from "../services/geography/geoStore.js";
import { sendOk } from "../utils/response.js";
import { parseRegionId } from "../utils/validators.js";

export const boundary = async (req, res) => {
  const feature = await getBoundaryFeature(parseRegionId(req.params.regionId));
  const { source, resolution } = getGeoStore().meta;
  // Boundaries only change when the dataset is rebuilt.
  res.set("Cache-Control", "public, max-age=86400");
  sendOk(res, feature, { source, resolution });
};

export const divisionsOverview = async (req, res) => {
  const countryId = parseRegionId(req.params.countryId);
  const collection = await getDivisionsOverview(countryId);
  const { source, resolution } = getGeoStore().meta;
  res.set("Cache-Control", "public, max-age=86400");
  sendOk(res, collection, {
    source,
    resolution,
    missing: collection.features.length
      ? []
      : [{ regionId: countryId, reason: "No first-level administrative boundaries in the Natural Earth dataset for this country." }],
  });
};
