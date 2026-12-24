'use client';
import { useEffect, useRef } from 'react';

export default function Dialog({ onClose, className, label, backdrop = false, locked = false, children }) {
  const dialogRef = useRef(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);

  return (
    <dialog
      ref={dialogRef}
      className={className}
      aria-label={label}
      onCancel={event => {
        event.preventDefault();
        if (!locked) onClose?.();
      }}
      onClose={() => {
        if (locked) dialogRef.current?.showModal();
        else onClose?.();
      }}
      onClick={event => {
        if (backdrop && !locked && event.target === dialogRef.current) onClose?.();
      }}
    >
      {children}
    </dialog>
  );
}
