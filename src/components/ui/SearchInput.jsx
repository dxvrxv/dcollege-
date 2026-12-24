import { Input } from '@/components/ui/Input';

export function SearchInput({ value, onChange, placeholder = 'Search...', className = '', ...props }) {
  return (
    <Input
      type="search"
      value={value}
      onChange={onChange}
      placeholder={placeholder}
      className={`min-w-64 ${className}`.trim()}
      {...props}
    />
  );
}
