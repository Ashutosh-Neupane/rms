import React from 'react';
import { Switch } from '@trevo/ui';

export function ToggleRow({ label, hint, checked, onChange }: { label: string; hint: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-3 rounded-lg border border-gray-200 px-3 py-2">
      <span className="min-w-0">
        <span className="block text-sm font-medium text-gray-700">{label}</span>
        <span className="block truncate text-xs text-gray-500">{hint}</span>
      </span>
      <Switch checked={checked} onCheckedChange={onChange} />
    </label>
  );
}

/** Veg / Non-Veg / Egg mark (square with a dot). Grey dashed when unknown; faded when inherited. */
export function FoodMark({ type, dimmed }: { type?: string; dimmed?: boolean }) {
  const color = type === 'Veg' ? 'border-green-600 text-green-600' : type === 'Egg' ? 'border-amber-500 text-amber-500' : type === 'Non-Veg' ? 'border-red-600 text-red-600' : 'border-dashed border-gray-300 text-transparent';
  return (
    <span className={`inline-flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-[3px] border-2 ${color} ${dimmed ? 'opacity-50' : ''}`}>
      <span className="h-1.5 w-1.5 rounded-full bg-current" />
    </span>
  );
}
