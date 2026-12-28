"use client";

import { Slider } from "@/components/ui/slider";
import { cn } from "@/lib/utils";

interface ScoreSliderRowProps {
  label: string;
  value: number;
  onChange: (value: number) => void;
}

export function ScoreSliderRow({ label, value, onChange }: ScoreSliderRowProps) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-sm">
        <span className="font-medium">{label}</span>
        <span
          className={cn(
            "inline-block min-w-9 rounded-md px-1.5 py-0.5 text-center text-xs font-bold tabular-nums",
            value >= 8
              ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
              : value >= 5
                ? "bg-amber-500/15 text-amber-600 dark:text-amber-400"
                : "bg-red-500/15 text-red-600 dark:text-red-400"
          )}
        >
          {value}
        </span>
      </div>
      <Slider
        min={0}
        max={10}
        step={1}
        value={[value]}
        onValueChange={([v]) => onChange(v)}
        aria-label={label}
      />
    </div>
  );
}
