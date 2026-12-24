import { Select } from '@/components/ui/Select';

export function FilterSelect({ label, value, options = [], onChange, className = '' }) {
  return (
    <label className={`flex items-center gap-2 ${className}`.trim()}>
      <span className="text-sm text-slate-600">{label}</span>
      <Select value={value} onChange={onChange} aria-label={label}>
        <option value="">All</option>
        {options.map(option => (
          <option key={option.value} value={option.value}>{option.label}</option>
        ))}
      </Select>
    </label>
  );
}
