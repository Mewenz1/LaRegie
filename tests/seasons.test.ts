import { describe, expect, test } from "bun:test";
import { averageSeasonRatings } from "../lib/seasons";

describe("moyenne des notes de saisons", () => {
  test("moyenne arrondie au dixième", () => {
    expect(averageSeasonRatings([8, 7])).toBe(7.5);
    expect(averageSeasonRatings([10, 9, 8])).toBe(9);
    expect(averageSeasonRatings([7, 8, 8])).toBe(7.7);
    expect(averageSeasonRatings([9.5, 8.5])).toBe(9);
  });

  test("ignore les saisons sans note", () => {
    expect(averageSeasonRatings([8, null, undefined])).toBe(8);
    expect(averageSeasonRatings([null, undefined])).toBeNull();
    expect(averageSeasonRatings([])).toBeNull();
  });
});
