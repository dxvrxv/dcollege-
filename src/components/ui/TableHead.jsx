export function TableHead({ className = '', ...props }) {
  return <th className={`px-4 py-3 text-left font-medium text-slate-700 ${className}`.trim()} {...props} />;
}
