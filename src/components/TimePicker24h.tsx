// src/components/TimePicker24h.tsx
// Tarayıcı dilinden bağımsız özel 24 saat (00:00 – 23:55, 5 dk adımlı) saat seçici.
// Yerel <input type="time"> bileşeninin OS/tarayıcı kaynaklı AM/PM göstermesini kesin olarak engeller.

import { Clock } from 'lucide-react';
import { getTimeOptionsWithValue, normalizeTime24h } from '../utils/timeFormat';

interface TimePicker24hProps {
  id: string;
  value: string;
  onChange: (nextTime24h: string) => void;
  ariaLabel?: string;
  required?: boolean;
  className?: string;
}

export function TimePicker24h({
  id,
  value,
  onChange,
  ariaLabel,
  required,
  className = '',
}: TimePicker24hProps) {
  const normalizedValue = normalizeTime24h(value);
  const options = getTimeOptionsWithValue(normalizedValue);

  return (
    <div className="relative mt-1.5">
      <Clock
        className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500 dark:text-slate-400"
        aria-hidden="true"
      />
      <select
        id={id}
        aria-label={ariaLabel}
        required={required}
        value={normalizedValue}
        onChange={(e) => onChange(normalizeTime24h(e.target.value, normalizedValue))}
        data-testid={`timepicker-24h-${id}`}
        className={`w-full appearance-none rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-12 font-mono-tabular text-sm text-slate-900 focus:border-sky-700 focus:outline-2 focus:outline-offset-1 focus:outline-sky-600 dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-100 dark:focus:border-sky-400 min-h-[42px] ${className}`}
      >
        {options.map((slot) => (
          <option key={slot} value={slot}>
            {slot}
          </option>
        ))}
      </select>
      <span
        aria-hidden="true"
        className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[11px] font-semibold font-mono-tabular text-slate-600 dark:text-slate-400"
      >
        24s
      </span>
    </div>
  );
}
