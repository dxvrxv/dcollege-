export function TableCell({ className = '', ...props }) {
  return <td className={`px-4 py-3 ${className}`.trim()} {...props} />;
}
