'use client';
import { useEffect, useRef, useState } from 'react';
import { Dialog } from '@/components/ui/Dialog';
import { subscribeToUiEvents } from '@/lib/shared/feedback';
import { Button } from '@/components/ui/Button';

/* Render toast notifications and confirmation dialogs raised by shared feedback helpers. */
export function UiHost() {
  const [toasts, setToasts] = useState([]);
  const [confirm, setConfirm] = useState(null);
  const toastSequence = useRef(0);

  useEffect(
    () =>
      subscribeToUiEvents(event => {
        if (event.kind === 'toast') {
          const toastId = ++toastSequence.current;
          setToasts(currentToasts => [...currentToasts, { id: toastId, msg: event.msg, type: event.type }]);
          setTimeout(() => setToasts(currentToasts => currentToasts.filter(toast => toast.id !== toastId)), event.type === 'err' ? 6000 : 3000);
        } else if (event.kind === 'ask') {
          setConfirm(event);
        }
      }),
    [],
  );

  const answer = answerValue => {
    confirm?.resolve(answerValue);
    setConfirm(null);
  };

  return (
    <>
      <div id="toasts" aria-live="polite">
        {toasts.map(toast => (
          <div key={toast.id} className={'toast' + (toast.type === 'err' ? ' err' : '')}>
            {toast.msg}
          </div>
        ))}
      </div>
      {confirm && (
        <Dialog className="dlg" onClose={() => answer(false)}>
          <p>{confirm.msg}</p>
          <div className="row">
            <Button variant="outline" className="btn ghost" onClick={() => answer(false)}>Batal</Button>
            <Button variant="destructive" className="btn danger" onClick={() => answer(true)}>{confirm.ok}</Button>
          </div>
        </Dialog>
      )}
    </>
  );
}
