import { describe, expect, it } from "vitest";
import { cardShape } from "@/frontend/utils/cardShape";

describe("card shape", () => {
  it.each([
    [3, 2, "3px", "16px"],
    [4, 4, "3px", "16px"],
    [5, 2, "2px", "10px"],
    [2, 7, "2px", "10px"],
    [8, 1, "1px", "8px"],
    [10, 6, "1px", "8px"]
  ])("gives a %i by %i grid a %s inset and a %s radius", (columns, rows, gap, radius) => {
    expect(cardShape(columns, rows)).toEqual({ "--card-gap": gap, "--card-radius": radius });
  });
});
