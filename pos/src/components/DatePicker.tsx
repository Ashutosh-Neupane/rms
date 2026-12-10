import { useState, useRef, useEffect, useMemo, useCallback, useLayoutEffect } from 'react';
import { createPortal } from 'react-dom';
import { Button, cn, popupContainer } from '@trevo/ui';

interface DatePickerProps {
  id?: string;
  value: string; // YYYY-MM-DD
  placeholder?: string;
  error?: boolean;
  minDate?: string;
  maxDate?: string;
  onChange: (id: string, value: string) => void;
  onBlur?: (id: string) => void;
  className?: string;
  disabled?: boolean;
  buttonClassName?: string;
  formatDisplay?: (val: string) => string;
  align?: 'left' | 'right';
}

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'
];

const WEEKDAYS = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];

export function DatePicker({
  id = 'date-picker',
  value,
  placeholder = 'dd-mm-yyyy',
  error,
  minDate,
  maxDate,
  onChange,
  onBlur,
  className,
  disabled = false,
  buttonClassName,
  formatDisplay,
  align = 'left',
}: DatePickerProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [portalStyle, setPortalStyle] = useState<{
    top: number;
    left: number;
    zIndex: number;
  } | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);

  // Parse YYYY-MM-DD into Date object
  const selectedDate = useMemo(() => {
    if (!value) return new Date();
    const parts = value.split('-');
    if (parts.length === 3) {
      const year = parseInt(parts[0], 10);
      const month = parseInt(parts[1], 10) - 1;
      const day = parseInt(parts[2], 10);
      return new Date(year, month, day);
    }
    return new Date();
  }, [value]);

  const [viewDate, setViewDate] = useState<Date>(selectedDate);

  useEffect(() => {
    setViewDate(selectedDate);
  }, [selectedDate]);

  // Display text formatted as DD-MM-YYYY or custom via formatDisplay
  const displayText = useMemo(() => {
    if (!value) return '';
    if (formatDisplay) return formatDisplay(value);
    const parts = value.split('-');
    if (parts.length === 3) {
      return `${parts[2].padStart(2, '0')}-${parts[1].padStart(2, '0')}-${parts[0]}`;
    }
    return value;
  }, [value, formatDisplay]);

  const updatePosition = useCallback(() => {
    if (!containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const dropdownWidth = 280;
    const gap = 4;
    const viewportWidth = window.innerWidth || document.documentElement.clientWidth;
    const viewportHeight = window.innerHeight || document.documentElement.clientHeight;

    let left = align === 'right' ? rect.right - dropdownWidth : rect.left;
    if (left + dropdownWidth > viewportWidth - 16) {
      left = Math.max(16, viewportWidth - 16 - dropdownWidth);
    }
    if (left < 16) {
      left = 16;
    }

    const spaceBelow = viewportHeight - rect.bottom - gap;
    const dropdownHeight = 320;
    let top = rect.bottom + gap;
    if (spaceBelow < dropdownHeight && rect.top - gap > spaceBelow) {
      top = Math.max(16, rect.top - gap - dropdownHeight);
    }

    setPortalStyle({
      top,
      left,
      zIndex: 9999,
    });
  }, [align]);

  const handleToggle = () => {
    if (disabled) return;
    if (!isOpen) {
      updatePosition();
      setIsOpen(true);
    } else {
      setIsOpen(false);
    }
  };

  useLayoutEffect(() => {
    if (!isOpen) {
      setPortalStyle(null);
      return;
    }

    updatePosition();

    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);

    return () => {
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
    };
  }, [isOpen, updatePosition]);

  useEffect(() => {
    if (!isOpen) return;

    function handleClickOutside(event: MouseEvent) {
      const target = event.target as Node;
      if (
        containerRef.current &&
        !containerRef.current.contains(target) &&
        dropdownRef.current &&
        !dropdownRef.current.contains(target)
      ) {
        setIsOpen(false);
        onBlur?.(id);
      }
    }

    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isOpen, id, onBlur]);

  const calendarDays = useMemo(() => {
    const year = viewDate.getFullYear();
    const month = viewDate.getMonth();

    const firstDayIndex = new Date(year, month, 1).getDay();
    const totalDaysInMonth = new Date(year, month + 1, 0).getDate();
    const prevMonthDays = new Date(year, month, 0).getDate();

    const days = [];

    for (let i = firstDayIndex - 1; i >= 0; i--) {
      days.push({
        day: prevMonthDays - i,
        isCurrentMonth: false,
        isPrev: true,
        dateStr: ''
      });
    }

    for (let d = 1; d <= totalDaysInMonth; d++) {
      const mStr = String(month + 1).padStart(2, '0');
      const dStr = String(d).padStart(2, '0');
      days.push({
        day: d,
        isCurrentMonth: true,
        isPrev: false,
        dateStr: `${year}-${mStr}-${dStr}`
      });
    }

    const remaining = 35 - days.length >= 0 ? 35 - days.length : 42 - days.length;
    for (let i = 1; i <= remaining; i++) {
      days.push({
        day: i,
        isCurrentMonth: false,
        isPrev: false,
        dateStr: ''
      });
    }

    return days;
  }, [viewDate]);

  const handlePrevMonth = (e: React.MouseEvent) => {
    e.stopPropagation();
    setViewDate(new Date(viewDate.getFullYear(), viewDate.getMonth() - 1, 1));
  };

  const handleNextMonth = (e: React.MouseEvent) => {
    e.stopPropagation();
    setViewDate(new Date(viewDate.getFullYear(), viewDate.getMonth() + 1, 1));
  };

  const handleSelectDay = (dateStr: string) => {
    if (!dateStr) return;
    if (minDate && dateStr < minDate) return;
    if (maxDate && dateStr > maxDate) return;
    onChange(id, dateStr);
    setIsOpen(false);
    onBlur?.(id);
  };

  const handleTodayClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    const today = new Date();
    const yStr = today.getFullYear();
    const mStr = String(today.getMonth() + 1).padStart(2, '0');
    const dStr = String(today.getDate()).padStart(2, '0');
    const todayStr = `${yStr}-${mStr}-${dStr}`;

    if (minDate && todayStr < minDate) return;
    if (maxDate && todayStr > maxDate) return;

    setViewDate(today);
    onChange(id, todayStr);
    setIsOpen(false);
    onBlur?.(id);
  };

  const dropdownContent = isOpen && portalStyle ? (
    <div
      ref={dropdownRef}
      style={{
        position: 'fixed',
        top: `${portalStyle.top}px`,
        left: `${portalStyle.left}px`,
        zIndex: portalStyle.zIndex,
      }}
      className="bg-white border border-gray-200 rounded-xl shadow-xl p-4 w-[280px] focus:outline-none"
    >
      {/* Header */}
      <div className="flex items-center justify-between mb-3 px-1">
        <Button variant="ghost" size="icon"
          type="button"
          onClick={handlePrevMonth}
          aria-label="Previous month"
          className="rounded-full text-gray-500"
        >
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 19l-7-7 7-7" />
          </svg>
        </Button>
        <span className="text-sm font-semibold text-gray-800">
          {MONTH_NAMES[viewDate.getMonth()]} {viewDate.getFullYear()}
        </span>
        <Button variant="ghost" size="icon"
          type="button"
          onClick={handleNextMonth}
          aria-label="Next month"
          className="rounded-full text-gray-500"
        >
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 5l7 7-7 7" />
          </svg>
        </Button>
      </div>

      {/* Weekday headers */}
      <div className="grid grid-cols-7 gap-1 text-center mb-1">
        {WEEKDAYS.map((wd) => (
          <span key={wd} className="text-xs font-semibold text-gray-400 py-1">
            {wd}
          </span>
        ))}
      </div>

      {/* Days Grid */}
      <div className="grid grid-cols-7 gap-1 text-center">
        {calendarDays.map((item, index) => {
          if (!item.isCurrentMonth) {
            return (
              <div key={index} className="text-xs py-1.5 text-gray-300 select-none">
                {item.day}
              </div>
            );
          }

          const isSelected = item.dateStr === value;
          const isToday = item.dateStr === new Date().toISOString().slice(0, 10);
          const isDisabled = (minDate && item.dateStr < minDate) || (maxDate && item.dateStr > maxDate);

          return (
            <Button size="sm"
              key={index}
              type="button"
              disabled={!!isDisabled}
              onClick={() => handleSelectDay(item.dateStr)}
              variant={isSelected ? 'default' : 'ghost'}
              className={cn(
                'w-full px-0 text-xs',
                isSelected && 'font-bold',
                !isSelected && isToday && 'bg-primary-50 font-semibold text-primary-700',
                !isSelected && !isToday && (isDisabled ? 'text-gray-300' : 'text-gray-700')
              )}
            >
              {item.day}
            </Button>
          );
        })}
      </div>

      {/* Footer - Today */}
      <div className="mt-3 pt-2 border-t border-gray-100 flex justify-end">
        <Button variant="ghost" size="sm"
          type="button"
          onClick={handleTodayClick}
          className="text-sm font-semibold text-primary-600"
        >
          Today
        </Button>
      </div>
    </div>
  ) : null;

  return (
    <div ref={containerRef} className={`relative ${className ?? 'w-full'}`}>
      <Button variant="outline"
        id={id}
        type="button"
        disabled={disabled}
        onClick={handleToggle}
        className={cn('w-full justify-between gap-2 text-gray-700', buttonClassName, error && 'border-red-300')}
      >
        <span>{displayText || placeholder}</span>
        <svg
          xmlns="http://www.w3.org/2000/svg"
          width="16"
          height="16"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="text-gray-400"
        >
          <rect width="18" height="18" x="3" y="4" rx="2" ry="2" />
          <line x1="16" x2="16" y1="2" y2="6" />
          <line x1="8" x2="8" y1="2" y2="6" />
          <line x1="3" x2="21" y1="10" y2="10" />
        </svg>
      </Button>

      {typeof document !== 'undefined' && dropdownContent && createPortal(dropdownContent, popupContainer(containerRef.current))}
    </div>
  );
}
