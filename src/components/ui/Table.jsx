export function Table({ className = '', ...props }) {
  return <table className={`w-full border-collapse text-sm ${className}`.trim()} {...props} />;
}
