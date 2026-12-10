import type { ReactNode } from 'react';
import { Input, cn } from '@trevo/ui';

export function Field({ label, htmlFor, hint, children }: { label: string; htmlFor?: string; hint?: string; children: ReactNode }) {
  return (
    <div>
      <label htmlFor={htmlFor} className="mb-1.5 block text-sm font-medium text-gray-700">{label}</label>
      {children}
      {hint && <p className="mt-1 text-xs text-gray-500">{hint}</p>}
    </div>
  );
}

interface NumberFieldProps {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  suffix?: string;
  label?: string;
  placeholder?: string;
  className?: string;
}

/** Number input with its unit shown inside. */
export function NumberField({ id, value, onChange, suffix, label, placeholder, className }: NumberFieldProps) {
  return (
    <div className={cn('relative', className)}>
      <Input
        id={id}
        type="number"
        inputMode="decimal"
        min={0}
        step="any"
        value={value}
        placeholder={placeholder}
        aria-label={label}
        onChange={(e) => onChange(e.target.value)}
        className={suffix ? 'pe-14' : undefined}
      />
      {suffix && <span className="pointer-events-none absolute end-3 top-1/2 -translate-y-1/2 text-xs text-gray-500">{suffix}</span>}
    </div>
  );
}
