'use client';
import { useEffect, useRef, useState } from 'react';
import Dialog from './ui/Dialog';
import { subscribeToUiEvents } from '@/lib/shared/feedback';
import { Button } from '@/components/ui/Button';

/* Render toast notifications and confirmation dialogs raised by shared feedback helpers. */
export default function UiHost() {
  const [toasts, setToasts] = useState([]);
  const [confirm, setConfirm] = useState(null);
  const seq = useRef(0);

  useEffect(
    () =>
      subscribeToUiEvents(e => {
        if (e.kind === 'toast') {
          const id = ++seq.current;
          setToasts(t => [...t, { id, msg: e.msg, type: e.type }]);
          setTimeout(() => setToasts(t => t.filter(x => x.id !== id)), e.type === 'err' ? 6000 : 3000);
        } else if (e.kind === 'ask') {
          setConfirm(e);
        }
      }),
    [],
  );

  const answer = v => {
    confirm?.resolve(v);
    setConfirm(null);
  };

  return (
    <>
      <div id="toasts" aria-live="polite">
        {toasts.map(t => (
          <div key={t.id} className={'toast' + (t.type === 'err' ? ' err' : '')}>
            {t.msg}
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
