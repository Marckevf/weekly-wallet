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

export interface Semester {
  id: string;
  user_id: string;
  name: string;
  total_budget: number;
  start_date: string;
  length_weeks: number;
  default_goal_id: string | null;
  is_active: boolean;
  rollover_overspend: boolean;
}

export interface Week {
  id: string;
  semester_id: string;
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
  semester_id: string;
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
  amount: number;
  source: string;
  created_at: string;
}

export interface RecurringExpense {
  id: string;
  semester_id: string;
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
