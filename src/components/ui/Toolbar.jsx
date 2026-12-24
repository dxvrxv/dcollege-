export function Toolbar({ className = '', ...props }) {
  return <div className={`flex flex-wrap items-center gap-3 ${className}`.trim()} {...props} />;
}
