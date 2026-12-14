// Presets for the new-period screen. Each one only pre-fills the form —
// name, weeks and start date stay editable, and the budget is always the
// user's to enter.

import type { PeriodType } from "./types";

export interface PeriodPreset {
  type: PeriodType;
  title: string;
  blurb: string;
  weeks: number | null;   // null → user picks (Custom)
  defaultName: (start: Date) => string;
}

const season = (d: Date) => {
  const m = d.getMonth();
  return m <= 4 ? "Spring" : m <= 7 ? "Summer" : "Fall";
};

export const PERIOD_PRESETS: PeriodPreset[] = [
  {
    type: "semester",
    title: "Semester",
    blurb: "16 weeks",
    weeks: 16,
    defaultName: (d) => `${season(d)} ${d.getFullYear()}`,
  },
  {
    type: "break",
    title: "Short break",
    blurb: "4 weeks · winter or spring break",
    weeks: 4,
    // Breaks starting Nov–Feb are winter break; anything else, spring break.
    defaultName: (d) =>
      `${[10, 11, 0, 1].includes(d.getMonth()) ? "Winter" : "Spring"} Break ${d.getFullYear()}`,
  },
  {
    type: "summer",
    title: "Summer",
    blurb: "12 weeks",
    weeks: 12,
    defaultName: (d) => `Summer ${d.getFullYear()}`,
  },
  {
    type: "custom",
    title: "Custom",
    blurb: "Pick your own length",
    weeks: null,
    defaultName: () => "My budget",
  },
];
