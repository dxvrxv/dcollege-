export function Select({ className = '', children, ...props }) {
  return (
    <select className={`w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm ${className}`.trim()} {...props}>
      {children}
    </select>
  );
}
