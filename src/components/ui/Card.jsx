export function Card({ as: Component = 'div', className = '', ...props }) {
  return <Component className={`ui-card ${className}`.trim()} {...props} />;
}
