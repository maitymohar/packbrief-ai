import { describe, expect, it } from "vitest";
import { parseJSONLoose } from "@/lib/gemini";
import { normBox } from "@/lib/image";

describe("parseJSONLoose (model output parsing)", () => {
  it("parses plain JSON", () => {
    expect(parseJSONLoose<{ a: number }>('{"a":1}')).toEqual({ a: 1 });
  });
  it("strips ```json fences", () => {
    expect(parseJSONLoose<{ a: number }>('```json\n{"a":2}\n```')).toEqual({ a: 2 });
  });
  it("extracts JSON surrounded by prose", () => {
    expect(parseJSONLoose<{ ok: boolean }>('Here you go:\n{"ok":true}\nThanks!')).toEqual({ ok: true });
  });
  it("throws on non-JSON", () => {
    expect(() => parseJSONLoose("no json here")).toThrow();
  });
});

describe("normBox (box_2d validation)", () => {
  it("accepts a valid [ymin,xmin,ymax,xmax] box", () => {
    expect(normBox([100, 200, 300, 400])).toEqual([100, 200, 300, 400]);
  });
  it("rescales 0-1 boxes to 0-1000", () => {
    expect(normBox([0.1, 0.2, 0.3, 0.4])).toEqual([100, 200, 300, 400]);
  });
  it("clamps values outside 0-1000", () => {
    expect(normBox([-5, 10, 1200, 900])).toEqual([0, 10, 1000, 900]);
  });
  it.each([
    ["wrong length", [1, 2, 3]],
    ["inverted y", [500, 100, 400, 200]],
    ["inverted x", [100, 500, 200, 400]],
    ["non-numeric", ["a", 1, 2, 3]],
    ["null", null],
    ["string", "100,200,300,400"],
  ])("rejects %s", (_name, value) => {
    expect(normBox(value)).toBeNull();
  });
});
