interface ClockTimePickerProps {
  value: string; // HH:MM format
  onChange: (time: string) => void;
  label?: string;
}

export default function ClockTimePicker({ value, onChange, label }: ClockTimePickerProps) {
  const handleTimeChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const timeValue = e.target.value; // Format: HH:MM
    if (timeValue) {
      onChange(timeValue);
    }
  };

  return (
    <div className="relative">
      <input
        type="time"
        value={value || ''}
        onChange={handleTimeChange}
        aria-label={label || 'Time'}
        className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 hover:border-brand-400 focus:outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100"
      />
    </div>
  );
}
