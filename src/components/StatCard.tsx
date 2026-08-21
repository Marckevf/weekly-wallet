import { Card, CardLabel } from "@/components/ui/card";
import { cn } from "@/lib/utils";

export function StatCard({
  label, value, sub, tone = "default",
}: {
  label: string; value: string; sub?: string;
  tone?: "default" | "good" | "warn" | "bad";
}) {
  return (
    <Card className="animate-rise">
      <CardLabel>{label}</CardLabel>
      <p
        className={cn(
          "tnum mt-1.5 text-2xl font-bold tracking-tight",
          tone === "good" && "text-accent",
          tone === "warn" && "text-warn",
          tone === "bad" && "text-danger"
        )}
      >
        {value}
      </p>
      {sub && <p className="mt-1 text-xs text-ink-dim">{sub}</p>}
    </Card>
  );
}
