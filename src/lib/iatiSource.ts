/**
 * Retrieval dates of the IATI and OECD data. Server components
 * only: the source manifests are too long for the browser bundle.
 */
import iati from "../../data/iati/source-manifest.json";
import oda from "../../data/oda/source-manifest.json";

function retrieved(iso: string) {
  const date = iso.slice(0, 10);
  return {
    date,
    label: new Intl.DateTimeFormat("en-GB", {
      day: "numeric",
      month: "long",
      year: "numeric",
      timeZone: "UTC",
    }).format(new Date(`${date}T00:00:00Z`)),
  };
}

export const IATI_RETRIEVED = retrieved(iati.retrievedAt);
export const ODA_RETRIEVED = retrieved(oda.retrievedAt);
