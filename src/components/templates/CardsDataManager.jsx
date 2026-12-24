'use client';
import { useState } from 'react';
import { Icon } from '@/components/ui/Icon';
import { RfidCards } from '@/components/templates/RfidCards';
import { RfidEnrollment } from '@/components/templates/RfidEnrollment';

export function CardsDataManager({ columns }) {
  const [open, setOpen] = useState(false);
  const [refreshToken, setRefreshToken] = useState(0);

  const refresh = () => setRefreshToken(value => value + 1);

  return (
    <>
      <div className="head">
        <div>
          <h1>Data Kartu</h1>
          <p className="muted">Kelola kartu RFID dan penghubungannya dengan pengguna.</p>
        </div>
        <button type="button" className="btn" onClick={() => setOpen(true)}>
          <Icon name="plus" />Tambah kartu RFID
        </button>
      </div>

      <RfidCards columns={columns} refreshToken={refreshToken} onChanged={refresh} />

      {open && (
        <RfidEnrollment
          onClose={() => setOpen(false)}
          onDone={() => {
            refresh();
            setOpen(false);
          }}
        />
      )}
    </>
  );
}
