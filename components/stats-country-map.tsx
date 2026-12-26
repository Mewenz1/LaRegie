import worldMap from "@svg-maps/world";
import { countryName } from "@/lib/countries";

type MapLocation = { id: string; name: string; path: string };
type WorldMapShape = { viewBox: string; locations: MapLocation[] };

const MAP = worldMap as unknown as WorldMapShape;

/**
 * Carte du monde des pays vus : les pays qui ont au moins un film ou une série
 * dans l'historique sont colorés avec la couleur d'accent de l'espace.
 */
export function StatsCountryMap({ codes }: { codes: string[] }) {
  const seen = new Set(codes.map((c) => c.toLowerCase()));
  const count = seen.size;
  return (
    <div className="stats-map">
      <svg
        viewBox={MAP.viewBox}
        role="img"
        aria-label={`Carte du monde : ${count} pays où tu as déjà vu au moins un titre`}
        className="h-auto w-full"
      >
        {MAP.locations.map((loc) => {
          const on = seen.has(loc.id.toLowerCase());
          const name = countryName(loc.id.toUpperCase(), loc.name);
          return (
            <path
              key={loc.id}
              d={loc.path}
              className={on ? "stats-map-country stats-map-on" : "stats-map-country"}
            >
              {on && <title>{name}</title>}
            </path>
          );
        })}
      </svg>
    </div>
  );
}
