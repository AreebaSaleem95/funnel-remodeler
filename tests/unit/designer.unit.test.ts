import {
  DEFAULT_DESIGN,
  buildPlanSummaryText,
  describeDesign,
  estimateRange,
  formatUsd,
} from "@/lib/designer/config";

describe("3D Kitchen Designer & Price Guide Config", () => {
  test("computes deterministic indicative price range for default design", () => {
    const range = estimateRange(DEFAULT_DESIGN);
    expect(range.low).toBeGreaterThan(15000);
    expect(range.high).toBeGreaterThan(range.low);
    expect(range.low % 100).toBe(0);
    expect(range.high % 100).toBe(0);
  });

  test("increases range when cabinet run and extras increase", () => {
    const smaller = estimateRange({ ...DEFAULT_DESIGN, run: 12, extras: [] });
    const larger = estimateRange({
      ...DEFAULT_DESIGN,
      run: 30,
      extras: ["pantry", "pendants", "backsplash", "led"],
    });
    expect(larger.low).toBeGreaterThan(smaller.low);
    expect(larger.high).toBeGreaterThan(smaller.high);
  });

  test("formats USD cleanly without cents and builds human-readable summary", () => {
    expect(formatUsd(24500)).toBe("$24,500");

    const desc = describeDesign({
      layout: "l-shape",
      finish: "walnut",
      countertop: "marble",
      run: 24,
      extras: ["pantry", "led"],
    });
    expect(desc.layout).toBe("L-shaped");
    expect(desc.finish).toBe("Walnut");
    expect(desc.countertop).toBe("Marble");
    expect(desc.run).toBe("24 ft of cabinets");
    expect(desc.extras).toBe("tall pantry, under-cabinet light");

    const summary = buildPlanSummaryText(DEFAULT_DESIGN);
    expect(summary).toContain("Island kitchen");
    expect(summary).toContain("natural oak cabinets");
    expect(summary).toContain("Indicative guide:");
  });
});
