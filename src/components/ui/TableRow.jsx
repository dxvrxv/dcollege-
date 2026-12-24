export function TableRow({ className = '', ...props }) {
  return <tr className={`border-b border-slate-200 ${className}`.trim()} {...props} />;
}
