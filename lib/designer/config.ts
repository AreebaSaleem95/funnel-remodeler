export interface LayoutOption {
  id: "galley" | "l-shape" | "u-shape" | "island";
  name: string;
  note: string;
  factor: number;
  extraCost?: number;
}

export interface FinishOption {
  id: "oak" | "midnight" | "sage" | "clay" | "walnut";
  name: string;
  note: string;
  img: string;
  swatch: string;
  ratePerFt: number;
}

export interface CountertopOption {
  id: "quartz" | "travertine" | "marble" | "porcelain";
  name: string;
  color: string;
  ratePerFt: number;
}

export interface ExtraOption {
  id: "pantry" | "pendants" | "backsplash" | "led";
  name: string;
  cost: number;
}

export interface KitchenStyleCard {
  id: string;
  title: string;
  img: string;
  finish: FinishOption["id"];
  text: string;
  alt: string;
  specs: Array<[string, string]>;
}

export interface KitchenDesignState {
  layout: LayoutOption["id"];
  finish: FinishOption["id"];
  countertop: CountertopOption["id"];
  run: number;
  extras: ExtraOption["id"][];
}

export const LAYOUTS: LayoutOption[] = [
  { id: "galley", name: "Galley", note: "Two parallel runs, best for narrow rooms.", factor: 1 },
  {
    id: "l-shape",
    name: "L-shaped",
    note: "Two walls meet in a corner, open to the room.",
    factor: 1.05,
  },
  {
    id: "u-shape",
    name: "U-shaped",
    note: "Three walls of storage and counter space.",
    factor: 1.12,
  },
  {
    id: "island",
    name: "Island",
    note: "One long wall plus a seating island.",
    factor: 1.08,
    extraCost: 6500,
  },
];

export const FINISHES: FinishOption[] = [
  {
    id: "oak",
    name: "Natural oak",
    note: "Pale oak fronts, travertine and brass.",
    img: "k4-complete",
    swatch: "#c49a6c",
    ratePerFt: 650,
  },
  {
    id: "midnight",
    name: "Midnight",
    note: "Deep navy lacquer around warm stone.",
    img: "f-midnight",
    swatch: "#23304a",
    ratePerFt: 700,
  },
  {
    id: "sage",
    name: "Garden sage",
    note: "Muted green storage and an oak island.",
    img: "f-sage",
    swatch: "#97a48e",
    ratePerFt: 680,
  },
  {
    id: "clay",
    name: "Soft clay",
    note: "Linen white storage, a terracotta island.",
    img: "f-clay",
    swatch: "#b0644a",
    ratePerFt: 680,
  },
  {
    id: "walnut",
    name: "Walnut",
    note: "Dark walnut grain, top to bottom.",
    img: "f-walnut",
    swatch: "#5e3c27",
    ratePerFt: 780,
  },
];

export const COUNTERTOPS: CountertopOption[] = [
  { id: "quartz", name: "Quartz", color: "#ece8e1", ratePerFt: 120 },
  { id: "travertine", name: "Travertine", color: "#d8c8b2", ratePerFt: 160 },
  { id: "marble", name: "Marble", color: "#f3f1ee", ratePerFt: 210 },
  { id: "porcelain", name: "Porcelain", color: "#b9b4ad", ratePerFt: 140 },
];

export const EXTRAS: ExtraOption[] = [
  { id: "pantry", name: "Tall pantry", cost: 3200 },
  { id: "pendants", name: "Pendant lights", cost: 1400 },
  { id: "backsplash", name: "Stone backsplash", cost: 2600 },
  { id: "led", name: "Under-cabinet light", cost: 900 },
];

export const KITCHEN_STYLES: KitchenStyleCard[] = [
  {
    id: "walnut-travertine",
    title: "Walnut & travertine",
    img: "d-walnut-side",
    finish: "walnut",
    text: "Dark walnut grain from floor to ceiling, softened by a honed travertine island.",
    alt: "A walnut kitchen with a travertine island, oak stools and a cup of coffee",
    specs: [
      ["Cabinets", "Walnut"],
      ["Countertop", "Travertine"],
      ["Light", "Warm under-cabinet LED"],
    ],
  },
  {
    id: "oak-brass",
    title: "Oak & brass",
    img: "d-joinery",
    finish: "oak",
    text: "Pale oak fronts with dovetailed drawers, brushed brass and a calm stone top.",
    alt: "An open oak drawer with dovetail joints under a travertine countertop",
    specs: [
      ["Cabinets", "Natural oak"],
      ["Countertop", "Travertine"],
      ["Hardware", "Brushed brass"],
    ],
  },
  {
    id: "midnight-lacquer",
    title: "Midnight lacquer",
    img: "f-midnight",
    finish: "midnight",
    text: "Deep navy storage wall and island, with warm stone and oak stools for contrast.",
    alt: "A navy kitchen with a warm stone countertop, pendant lights and oak stools",
    specs: [
      ["Cabinets", "Midnight"],
      ["Countertop", "Quartz"],
      ["Light", "Pendant lights"],
    ],
  },
];

export const RUN_CONFIG = { min: 10, max: 40, step: 1, default: 20 };
export const RANGE_SPREAD = { low: 0.9, high: 1.18 };

export const DEFAULT_DESIGN: KitchenDesignState = {
  layout: "island",
  finish: "oak",
  countertop: "travertine",
  run: RUN_CONFIG.default,
  extras: ["pendants"],
};

export function findById<T extends { id: string }>(list: T[], id: string): T {
  return list.find((item) => item.id === id) ?? list[0];
}

function roundTo(value: number, step: number): number {
  return Math.round(value / step) * step;
}

export function estimateRange(design: KitchenDesignState): { low: number; high: number } {
  const layout = findById(LAYOUTS, design.layout);
  const finish = findById(FINISHES, design.finish);
  const top = findById(COUNTERTOPS, design.countertop);
  const extrasSet = new Set(design.extras);
  const extrasCost = EXTRAS.filter((e) => extrasSet.has(e.id)).reduce((sum, e) => sum + e.cost, 0);
  const base =
    design.run * (finish.ratePerFt + top.ratePerFt) * layout.factor + (layout.extraCost || 0);
  const total = base + extrasCost;
  return {
    low: roundTo(total * RANGE_SPREAD.low, 100),
    high: roundTo(total * RANGE_SPREAD.high, 100),
  };
}

const usdFormatter = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  maximumFractionDigits: 0,
});

export function formatUsd(amount: number): string {
  return usdFormatter.format(amount);
}

export function describeDesign(design: KitchenDesignState) {
  const extrasSet = new Set(design.extras);
  const picked = EXTRAS.filter((e) => extrasSet.has(e.id)).map((e) => e.name.toLowerCase());
  return {
    layout: findById(LAYOUTS, design.layout).name,
    finish: findById(FINISHES, design.finish).name,
    countertop: findById(COUNTERTOPS, design.countertop).name,
    run: `${design.run} ft of cabinets`,
    extras: picked.length ? picked.join(", ") : "no extras",
  };
}

export function buildPlanSummaryText(design: KitchenDesignState): string {
  const plan = describeDesign(design);
  const { low, high } = estimateRange(design);
  return `${plan.layout} kitchen, ${plan.finish.toLowerCase()} cabinets, ${plan.countertop.toLowerCase()} countertop, ${plan.run}, ${plan.extras}. Indicative guide: ${formatUsd(low)} to ${formatUsd(high)}.`;
}
