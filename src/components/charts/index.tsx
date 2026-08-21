"use client";
// All Recharts wrappers in one module — each accepts derived data only,
// keeping chart code free of fetching concerns.

import {
  Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Line, LineChart,
  Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import { CATEGORY_COLORS, type Category } from "@/lib/types";
import { usdShort } from "@/lib/utils";

const axis = { stroke: "rgb(var(--ink-dim))", fontSize: 11 };
const grid = { stroke: "rgb(var(--line))", strokeDasharray: "3 3", vertical: false };
const tooltipStyle = {
  backgroundColor: "rgb(var(--surface))",
  border: "1px solid rgb(var(--line))",
  borderRadius: 12,
  fontSize: 12,
  color: "rgb(var(--ink))",
};
const money = (v: number) => `$${Number(v).toFixed(2)}`;

export function WeeklySpendChart({
  data,
}: { data: { label: string; spent: number; budget: number }[] }) {
  return (
    <ResponsiveContainer width="100%" height={220}>
      <BarChart data={data}>
        <CartesianGrid {...grid} />
        <XAxis dataKey="label" {...axis} tickLine={false} axisLine={false} />
        <YAxis {...axis} tickFormatter={usdShort} tickLine={false} axisLine={false} width={44} />
        <Tooltip contentStyle={tooltipStyle} formatter={money} cursor={{ fill: "rgb(var(--surface-2))" }} />
        <Bar dataKey="spent" radius={[6, 6, 0, 0]}>
          {data.map((d, i) => (
            <Cell
              key={i}
              fill={d.spent > d.budget ? "rgb(var(--danger))" : "rgb(var(--accent))"}
            />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}

export function CategoryPieChart({
  data,
}: { data: { category: Category; total: number }[] }) {
  return (
    <ResponsiveContainer width="100%" height={220}>
      <PieChart>
        <Pie
          data={data} dataKey="total" nameKey="category"
          innerRadius={58} outerRadius={86} paddingAngle={3} strokeWidth={0}
        >
          {data.map((d) => (
            <Cell key={d.category} fill={CATEGORY_COLORS[d.category]} />
          ))}
        </Pie>
        <Tooltip contentStyle={tooltipStyle} formatter={money} />
      </PieChart>
    </ResponsiveContainer>
  );
}

export function GoalGrowthChart({
  data,
}: { data: { label: string; total: number }[] }) {
  return (
    <ResponsiveContainer width="100%" height={220}>
      <AreaChart data={data}>
        <defs>
          <linearGradient id="goalFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="rgb(var(--accent))" stopOpacity={0.35} />
            <stop offset="100%" stopColor="rgb(var(--accent))" stopOpacity={0} />
          </linearGradient>
        </defs>
        <CartesianGrid {...grid} />
        <XAxis dataKey="label" {...axis} tickLine={false} axisLine={false} />
        <YAxis {...axis} tickFormatter={usdShort} tickLine={false} axisLine={false} width={44} />
        <Tooltip contentStyle={tooltipStyle} formatter={money} />
        <Area
          type="monotone" dataKey="total"
          stroke="rgb(var(--accent))" strokeWidth={2}
          fill="url(#goalFill)"
        />
      </AreaChart>
    </ResponsiveContainer>
  );
}

export function BurnRateChart({
  data,
}: { data: { day: string; actual: number | null; ideal: number }[] }) {
  return (
    <ResponsiveContainer width="100%" height={220}>
      <LineChart data={data}>
        <CartesianGrid {...grid} />
        <XAxis dataKey="day" {...axis} tickLine={false} axisLine={false} minTickGap={40} />
        <YAxis {...axis} tickFormatter={usdShort} tickLine={false} axisLine={false} width={44} />
        <Tooltip contentStyle={tooltipStyle} formatter={money} />
        <Line
          type="monotone" dataKey="ideal" name="On pace"
          stroke="rgb(var(--ink-dim))" strokeWidth={1.5} strokeDasharray="4 4" dot={false}
        />
        <Line
          type="monotone" dataKey="actual" name="Actual"
          stroke="rgb(var(--accent))" strokeWidth={2.5} dot={false} connectNulls={false}
        />
      </LineChart>
    </ResponsiveContainer>
  );
}
