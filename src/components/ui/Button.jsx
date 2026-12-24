import { forwardRef } from 'react';

const variants = ['default', 'destructive', 'outline', 'secondary', 'ghost', 'link'];
const sizes = ['default', 'sm', 'lg', 'icon'];

export const Button = forwardRef(function Button(
  { className = '', variant = 'default', size = 'default', type = 'button', ...props },
  ref,
) {
  const safeVariant = variants.includes(variant) ? variant : 'default';
  const safeSize = sizes.includes(size) ? size : 'default';

  return (
    <button
      ref={ref}
      type={type}
      className={`ui-button ui-button--${safeVariant} ui-button--${safeSize} ${className}`.trim()}
      {...props}
    />
  );
});
