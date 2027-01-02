import worldMap from "@svg-maps/world";
import { countryName } from "@/lib/countries";
import { slugify } from "@/lib/slug";

type MapLocation = { id: string; name: string; path: string };
type WorldMapShape = { viewBox: string; locations: MapLocation[] };

const MAP = worldMap as unknown as WorldMapShape;

/** Nombre de pays dessinés sur la carte du monde. */
export const WORLD_COUNTRIES_TOTAL = MAP.locations.length;

/**
 * Carte du monde des pays vus : les pays qui ont au moins un film ou une série
 * dans l'historique sont colorés avec la couleur d'accent de l'espace.
 * Au survol, le pays affiche son nombre de titres ; au clic, il ouvre les titres vus du pays.
 */
export function StatsCountryMap({ counts, kind = "film" }: { counts: Record<string, number>; kind?: "film" | "tv" }) {
  const seen = new Set(Object.keys(counts).map((c) => c.toLowerCase()));
  const count = seen.size;
  const noun = kind === "film" ? "film" : "série";
  return (
    <div className="stats-map">
      <svg
        viewBox={MAP.viewBox}
        role="img"
        aria-label={`Carte du monde : ${count} pays vus sur ${WORLD_COUNTRIES_TOTAL}`}
        className="h-auto w-full"
      >
        {MAP.locations.map((loc) => {
          const code = loc.id.toUpperCase();
          const on = seen.has(loc.id.toLowerCase());
          const name = countryName(code, loc.name);
          const titles = counts[code] ?? 0;
          const label = on
            ? `${name} : ${titles.toLocaleString("fr-FR")} ${noun}${titles > 1 ? "s" : ""}`
            : name;
          if (!on) {
            return (
              <path key={loc.id} d={loc.path} className="stats-map-country">
                <title>{label}</title>
              </path>
            );
          }
          return (
            <a
              key={loc.id}
              href={`/vus?${kind === "tv" ? "type=tv&" : ""}pays=${slugify(name)}`}
              aria-label={label}
              className="stats-map-link"
            >
              <path d={loc.path} className="stats-map-country stats-map-on">
                <title>{label}</title>
              </path>
            </a>
          );
        })}
      </svg>
    </div>
  );
}
