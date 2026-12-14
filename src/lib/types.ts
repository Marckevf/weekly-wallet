export const CATEGORIES = [
  "Food", "Coffee", "Entertainment", "Shopping",
  "Gas", "Subscriptions", "Travel", "Miscellaneous",
] as const;
export type Category = (typeof CATEGORIES)[number];

export const CATEGORY_COLORS: Record<Category, string> = {
  Food: "#FF9F0A",
  Coffee: "#A2845E",
  Entertainment: "#BF5AF2",
  Shopping: "#FF375F",
  Gas: "#64D2FF",
  Subscriptions: "#5E5CE6",
  Travel: "#30D158",
  Miscellaneous: "#98989D",
};

// A budget period: a semester, a break, a summer, or anything custom. The
// type only drives presets and wording — the budget math is identical.
export const PERIOD_TYPES = ["semester", "break", "summer", "custom"] as const;
export type PeriodType = (typeof PERIOD_TYPES)[number];

export const PERIOD_TYPE_LABELS: Record<PeriodType, string> = {
  semester: "Semester",
  break: "Break",
  summer: "Summer",
  custom: "Custom",
};

export interface Period {
  id: string;
  user_id: string;
  name: string;
  period_type: PeriodType;
  total_budget: number;
  start_date: string;
  length_weeks: number;
  default_goal_id: string | null;
  is_active: boolean;
  rollover_overspend: boolean;
  created_at: string;
}

export interface Week {
  id: string;
  period_id: string;
  week_index: number;
  start_date: string;
  end_date: string;
  budget: number;
  spent: number;
  leftover: number | null;
  status: "open" | "closed";
}

export interface Transaction {
  id: string;
  period_id: string;
  amount: number;
  category: Category;
  merchant: string;
  notes: string;
  occurred_on: string;
  created_at: string;
}

export interface Goal {
  id: string;
  name: string;
  emoji: string;
  target_amount: number;
  current_amount: number;
  created_at: string;
}

export interface GoalContribution {
  id: string;
  goal_id: string;
  week_id: string | null;
  amount: number;
  source: string;
  created_at: string;
}

export interface RecurringExpense {
  id: string;
  period_id: string;
  name: string;
  amount: number;
  category: Category;
  day_of_week: number;
  active: boolean;
}

// Queued by the iOS Shortcut via /api/quick-add; turned into a real
// transaction once the user confirms the pre-filled form.
export interface PendingQuickAdd {
  id: string;
  amount: number;
  category: Category | null;
  merchant: string;
  notes: string;
  occurred_on: string;
  created_at: string;
}
