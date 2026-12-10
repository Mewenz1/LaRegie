import { describe, expect, test } from "bun:test";
import { zipSync, strToU8 } from "fflate";
import { parseTvTimeCsv, parseTvTimeFile } from "../lib/tvtime";

const csv = `series_name,episode_name,rating,year
The Sopranos,Pilot,5,1999
The Sopranos,46 Long,4,1999
Dark,Secrets,5,2017
`;

describe("import TV Time", () => {
  test("agrège les épisodes par série et ramène les notes sur 10", () => {
    const titles = parseTvTimeCsv(csv);
    expect(titles).toHaveLength(2);
    expect(titles[0]).toMatchObject({ title: "The Sopranos", year: 1999, rating: 10 });
    expect(titles[1]).toMatchObject({ title: "Dark", rating: 10 });
  });

  test("accepte un ZIP contenant plusieurs CSV", () => {
    const zip = zipSync({
      "tracking-prod-records.csv": strToU8(csv),
      "seen_episode.csv": strToU8("show_name,episode\nFleabag,1\n"),
    });
    const titles = parseTvTimeFile("export-tvtime.zip", zip);
    expect(titles.map((t) => t.title)).toEqual(["The Sopranos", "Dark", "Fleabag"]);
  });

  test("fichier inconnu : aucun titre, pas de plantage", () => {
    expect(parseTvTimeCsv("a,b\n1,2\n")).toEqual([]);
  });
});
