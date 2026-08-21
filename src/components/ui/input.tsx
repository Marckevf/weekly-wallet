import { cn } from "@/lib/utils";
import { forwardRef } from "react";

export const Input = forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(
  function Input({ className, ...props }, ref) {
    return (
      <input
        ref={ref}
        className={cn(
          "w-full rounded-xl border border-line bg-surface-2 px-3.5 py-2.5 text-sm text-ink",
          "placeholder:text-ink-dim focus:border-accent",
          className
        )}
        {...props}
      />
    );
  }
);

export const Select = forwardRef<HTMLSelectElement, React.SelectHTMLAttributes<HTMLSelectElement>>(
  function Select({ className, ...props }, ref) {
    return (
      <select
        ref={ref}
        className={cn(
          "w-full appearance-none rounded-xl border border-line bg-surface-2 px-3.5 py-2.5 text-sm",
          className
        )}
        {...props}
      />
    );
  }
);
