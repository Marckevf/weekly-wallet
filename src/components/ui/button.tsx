"use client";
import { cn } from "@/lib/utils";
import { forwardRef } from "react";

type Variant = "primary" | "ghost" | "danger";

const styles: Record<Variant, string> = {
  primary: "bg-accent text-black hover:opacity-90 font-semibold",
  ghost: "bg-surface-2 text-ink hover:bg-line",
  danger: "bg-danger/15 text-danger hover:bg-danger/25",
};

export const Button = forwardRef<
  HTMLButtonElement,
  React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }
>(function Button({ className, variant = "primary", ...props }, ref) {
  return (
    <button
      ref={ref}
      className={cn(
        "inline-flex items-center justify-center gap-2 rounded-full px-4 py-2 text-sm",
        "transition-[background,opacity,transform] active:scale-[0.98] disabled:opacity-40",
        styles[variant],
        className
      )}
      {...props}
    />
  );
});
