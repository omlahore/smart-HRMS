import { useState, useRef, useEffect } from 'react';
import { Calendar, ChevronLeft, ChevronRight, X } from 'lucide-react';

type DatePickerProps = {
  value: string; // YYYY-MM-DD format
  onChange: (date: string) => void;
  label?: string | React.ReactNode;
  min?: string;
  max?: string;
  className?: string;
  disabled?: boolean;
  placeholder?: string;
};

/**
 * Custom styled date picker component
 * Provides consistent, beautiful date selection across all browsers
 */
export default function DatePicker({
  value,
  onChange,
  label,
  min,
  max,
  className = '',
  disabled = false,
  placeholder = 'Select date',
}: DatePickerProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [viewDate, setViewDate] = useState(() => {
    if (value) {
      const date = new Date(value);
      return new Date(date.getFullYear(), date.getMonth(), 1);
    }
    return new Date(new Date().getFullYear(), new Date().getMonth(), 1);
  });
  const containerRef = useRef<HTMLDivElement>(null);

  // Close on outside click
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };

    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
      return () => document.removeEventListener('mousedown', handleClickOutside);
    }
  }, [isOpen]);

  // Update viewDate when value changes
  useEffect(() => {
    if (value) {
      const date = new Date(value);
      setViewDate(new Date(date.getFullYear(), date.getMonth(), 1));
    }
  }, [value]);

  const formatDisplayDate = (dateStr: string | null): string => {
    if (!dateStr) return placeholder;
    const date = new Date(dateStr);
    const day = date.getDate();
    const monthNames = [
      'January', 'February', 'March', 'April', 'May', 'June',
      'July', 'August', 'September', 'October', 'November', 'December'
    ];
    const month = monthNames[date.getMonth()];
    const year = date.getFullYear();
    return `${day} ${month} ${year}`;
  };

  const formatInputDate = (date: Date): string => {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  };

  const isDateDisabled = (date: Date): boolean => {
    const dateStr = formatInputDate(date);
    if (min && dateStr < min) return true;
    if (max && dateStr > max) return true;
    return false;
  };

  const isToday = (date: Date): boolean => {
    const today = new Date();
    return (
      date.getDate() === today.getDate() &&
      date.getMonth() === today.getMonth() &&
      date.getFullYear() === today.getFullYear()
    );
  };

  const isSelected = (date: Date): boolean => {
    if (!value) return false;
    const selected = new Date(value);
    return (
      date.getDate() === selected.getDate() &&
      date.getMonth() === selected.getMonth() &&
      date.getFullYear() === selected.getFullYear()
    );
  };

  const handleDateClick = (date: Date) => {
    if (isDateDisabled(date)) return;
    onChange(formatInputDate(date));
    setIsOpen(false);
  };

  const handleClear = (e: React.MouseEvent) => {
    e.stopPropagation();
    onChange('');
    setIsOpen(false);
  };

  const navigateMonth = (direction: 'prev' | 'next') => {
    setViewDate((prev) => {
      const newDate = new Date(prev);
      if (direction === 'prev') {
        newDate.setMonth(newDate.getMonth() - 1);
      } else {
        newDate.setMonth(newDate.getMonth() + 1);
      }
      return newDate;
    });
  };

  const getCalendarDays = (): Date[] => {
    const year = viewDate.getFullYear();
    const month = viewDate.getMonth();
    const firstDay = new Date(year, month, 1);
    const lastDay = new Date(year, month + 1, 0);
    const startDate = new Date(firstDay);
    startDate.setDate(startDate.getDate() - startDate.getDay()); // Start from Sunday
    
    const days: Date[] = [];
    const current = new Date(startDate);
    // Show 6 weeks (42 days) to ensure full month display
    for (let i = 0; i < 42; i++) {
      days.push(new Date(current));
      current.setDate(current.getDate() + 1);
    }
    return days;
  };

  const monthNames = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'
  ];

  const weekDays = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

  return (
    <div className={`relative ${className}`} ref={containerRef}>
      {label && (
        <label className="mb-1 block text-xs font-medium text-slate-600">
          {typeof label === 'string' ? label : label}
        </label>
      )}
      <div
        role="button"
        tabIndex={disabled ? -1 : 0}
        onClick={() => !disabled && setIsOpen(!isOpen)}
        onKeyDown={(e) => {
          if (disabled) return;
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            setIsOpen(!isOpen);
          }
        }}
        className={`flex w-full items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm transition-colors focus:outline-none focus:ring-2 focus:ring-brand-100 ${
          disabled
            ? 'cursor-not-allowed bg-slate-50 text-slate-400'
            : 'hover:border-brand-300 focus:border-brand-400'
        } ${isOpen ? 'border-brand-400 ring-2 ring-brand-100' : ''}`}
      >
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <Calendar className="h-4 w-4 shrink-0 text-slate-400" />
          <span className={`whitespace-nowrap ${value ? 'text-slate-900' : 'text-slate-400'}`}>
            {formatDisplayDate(value)}
          </span>
        </div>
        {value && !disabled && (
          <button
            type="button"
            onClick={handleClear}
            className="rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
            aria-label="Clear date"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      {isOpen && !disabled && (
        <div className="absolute left-0 top-full z-50 mt-2 w-80 rounded-2xl border border-slate-200 bg-white p-4 shadow-xl ring-1 ring-slate-200">
          {/* Header */}
          <div className="mb-4 flex items-center justify-between">
            <button
              type="button"
              onClick={() => navigateMonth('prev')}
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition-colors"
              aria-label="Previous month"
            >
              <ChevronLeft className="h-5 w-5" />
            </button>
            <div className="flex items-center gap-2">
              <select
                value={viewDate.getMonth()}
                onChange={(e) => {
                  const newMonth = parseInt(e.target.value);
                  setViewDate(new Date(viewDate.getFullYear(), newMonth, 1));
                }}
                className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-sm font-semibold text-slate-900 focus:border-brand-400 focus:outline-none focus:ring-2 focus:ring-brand-100"
              >
                {monthNames.map((month, idx) => (
                  <option key={idx} value={idx}>
                    {month}
                  </option>
                ))}
              </select>
              <select
                value={viewDate.getFullYear()}
                onChange={(e) => {
                  const newYear = parseInt(e.target.value);
                  setViewDate(new Date(newYear, viewDate.getMonth(), 1));
                }}
                className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-sm font-semibold text-slate-900 focus:border-brand-400 focus:outline-none focus:ring-2 focus:ring-brand-100"
              >
                {(() => {
                  const currentYear = new Date().getFullYear();
                  const startYear = currentYear - 99; // 100 years back from current year
                  const endYear = currentYear + 50; // 50 years into the future
                  const years: number[] = [];
                  for (let year = startYear; year <= endYear; year++) {
                    years.push(year);
                  }
                  return years.map((year) => (
                    <option key={year} value={year}>
                      {year}
                    </option>
                  ));
                })()}
              </select>
            </div>
            <button
              type="button"
              onClick={() => navigateMonth('next')}
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition-colors"
              aria-label="Next month"
            >
              <ChevronRight className="h-5 w-5" />
            </button>
          </div>

          {/* Weekday headers */}
          <div className="mb-2 grid grid-cols-7 gap-1">
            {weekDays.map((day) => (
              <div
                key={day}
                className={`text-center text-xs font-semibold py-2 ${
                  day === 'Sun' || day === 'Sat' ? 'text-red-500' : 'text-slate-500'
                }`}
              >
                {day}
              </div>
            ))}
          </div>

          {/* Calendar grid */}
          <div className="grid grid-cols-7 gap-1">
            {getCalendarDays().map((date, idx) => {
              const isCurrentMonth = date.getMonth() === viewDate.getMonth();
              const isDisabled = isDateDisabled(date);
              const isSelectedDate = isSelected(date);
              const isTodayDate = isToday(date);

              return (
                <button
                  key={idx}
                  type="button"
                  onClick={() => handleDateClick(date)}
                  disabled={isDisabled}
                  className={`
                    relative h-9 rounded-lg text-sm font-medium transition-all
                    ${!isCurrentMonth ? 'text-slate-300' : 'text-slate-700'}
                    ${isDisabled ? 'cursor-not-allowed opacity-40' : 'hover:bg-slate-100 cursor-pointer'}
                    ${isSelectedDate 
                      ? 'bg-brand-600 text-white hover:bg-brand-700 shadow-sm' 
                      : isTodayDate && !isSelectedDate
                      ? 'bg-brand-50 text-brand-700 ring-1 ring-brand-200'
                      : ''
                    }
                    ${(date.getDay() === 0 || date.getDay() === 6) && !isSelectedDate && isCurrentMonth
                      ? 'text-red-500'
                      : ''
                    }
                  `}
                >
                  {date.getDate()}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
