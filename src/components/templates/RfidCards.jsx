'use client';
import { useCallback, useEffect, useState } from 'react';
import { Icon } from '@/components/ui/Icon';
import { supabaseClient, fetchAllRows } from '@/lib/shared/supabase';
import { ROLE_LABELS } from '@/lib/attendance';
import { requestConfirmation, showToast } from '@/lib/shared/feedback';
import { Dialog } from '@/components/ui/Dialog';
import { DataTable } from '@/components/templates/DataTable';
import { rfidCardColumns } from '@/components/templates/columns/rfid-card-columns';

function normalizeUid(value) {
  return String(value || '').trim().replace(/[\s:-]/g, '').toUpperCase();
}

export function RfidCards({ columns = rfidCardColumns, refreshToken, onChanged }) {
  const [cards, setCards] = useState([]);
  const [status, setStatus] = useState('loading');
  const [refreshing, setRefreshing] = useState(false);
  const [selected, setSelected] = useState(null);
  const [editingCard, setEditingCard] = useState(false);
  const [uidDraft, setUidDraft] = useState('');
  const [activeDraft, setActiveDraft] = useState(true);
  const [busyId, setBusyId] = useState(null);

  const load = useCallback(async () => {
    setRefreshing(true);
    const { data, error } = await fetchAllRows(() =>
      supabaseClient
        .from('users')
        .select('id,nama,role,rfid_uid,active')
        .not('rfid_uid', 'is', null)
        .neq('rfid_uid', '')
        .order('nama')
        .order('id'),
    );
    setRefreshing(false);
    if (error) {
      setStatus('error');
      showToast('Gagal memuat kartu RFID: ' + error.message, 'err');
      return;
    }
    setCards(data || []);
    setStatus('ready');
  }, []);

  useEffect(() => {
    load();
  }, [load, refreshToken]);

  const tableData = cards.map(card => ({
    ...card,
    name: card.nama || '',
    roleLabel: ROLE_LABELS[card.role] || card.role || '-',
    statusLabel: card.active ? 'Aktif' : 'Nonaktif',
  }));

  async function saveCard(card) {
    const normalizedUid = normalizeUid(uidDraft);
    if (!/^(?:[0-9A-F]{2}){2,16}$/.test(normalizedUid)) {
      showToast('UID harus berupa 4–32 digit heksadesimal.', 'err');
      return;
    }
    if (card.active && !activeDraft && !(await requestConfirmation(`Nonaktifkan kartu ${card.rfid_uid} untuk ${card.nama}? Pengguna ini tidak dapat melakukan absensi sampai diaktifkan kembali.`))) return;
    setBusyId(card.id);
    const { error } = await supabaseClient.from('users').update({ rfid_uid: normalizedUid, active: activeDraft }).eq('id', card.id);
    setBusyId(null);
    if (error) {
      showToast(error.code === '23505' ? 'UID kartu sudah dipakai orang lain.' : error.message, 'err');
      return;
    }
    setSelected(null);
    setEditingCard(false);
    showToast('Data kartu diperbarui');
    await load();
    onChanged?.();
  }

  async function removeUid(card) {
    if (!(await requestConfirmation(`Hapus UID kartu ${card.rfid_uid} dari ${card.nama}? Data orang dan riwayat absensi tetap disimpan.`))) return;
    setBusyId(card.id);
    const { error } = await supabaseClient.from('users').update({ rfid_uid: null }).eq('id', card.id);
    setBusyId(null);
    if (error) {
      showToast(error.message, 'err');
      return;
    }
    showToast('UID kartu dilepas');
    setSelected(null);
    setEditingCard(false);
    await load();
    onChanged?.();
  }

  function openCard(card) {
    setSelected(card);
    setEditingCard(false);
    setUidDraft(card.rfid_uid || '');
    setActiveDraft(!!card.active);
  }

  return (
    <>
      <DataTable
        title="Registered RFID cards"
        description="Disabling a card also disables attendance access. Removing a UID keeps the person and attendance history."
        columns={columns}
        data={tableData}
        searchKey="rfid_uid"
        loading={status === 'loading'}
        errorMessage={status === 'error' ? 'Card data could not be loaded. Check your connection and refresh.' : undefined}
        emptyMessage={cards.length ? 'No cards match the search or filters.' : 'No RFID cards registered yet.'}
        refreshing={refreshing}
        onRefresh={load}
        onRowClick={openCard}
        renderCell={(card, column) => {
          if (column.key === 'name') return <b>{card.name || '-'}</b>;
          if (column.key === 'roleLabel') return <span className="pill">{card.roleLabel}</span>;
          if (column.key === 'rfid_uid') return <small>{card.rfid_uid}</small>;
          if (column.key === 'statusLabel') return <span className={card.active ? 'pill ok' : 'pill bad'}>{card.statusLabel}</span>;
          return card[column.key] ?? '-';
        }}
      />
      {selected && (
        <Dialog
          className="drawer"
          label={`${editingCard ? 'Edit' : 'Detail'} kartu ${selected.nama}`}
          onClose={() => {
            if (!busyId) {
              setSelected(null);
              setEditingCard(false);
            }
          }}
        >
          <div className="df">
            <header className="dh">
              <div className="vh">
                <span className="av lg">{(selected.nama || '?').trim().slice(0, 1).toUpperCase()}</span>
                <div>
                  <h2>{selected.nama || '-'}</h2>
                  <small>{ROLE_LABELS[selected.role] || selected.role}</small>
                </div>
              </div>
              <button type="button" className="icon-btn" aria-label="Tutup" disabled={!!busyId} onClick={() => {
                setSelected(null);
                setEditingCard(false);
              }}>
                <Icon name="x" />
              </button>
            </header>
            <div className="db">
              <section className="vsec">
                <h3>Data kartu</h3>
                {editingCard ? (
                  <form
                    className="fg"
                    onSubmit={event => {
                      event.preventDefault();
                      saveCard(selected);
                    }}
                  >
                    <label className="full">
                      UID Kartu
                      <input
                        value={uidDraft}
                        onChange={event => setUidDraft(event.target.value)}
                        disabled={busyId === selected.id}
                        autoFocus
                        required
                      />
                    </label>
                    <label className="full">
                      Status kartu
                      <select
                        value={activeDraft ? 'active' : 'inactive'}
                        onChange={event => setActiveDraft(event.target.value === 'active')}
                        disabled={busyId === selected.id}
                      >
                        <option value="active">Aktif</option>
                        <option value="inactive">Nonaktif</option>
                      </select>
                    </label>
                    <footer className="ff full">
                      <button type="button" className="btn ghost" disabled={!!busyId} onClick={() => setEditingCard(false)}>Batal</button>
                      <button type="submit" className="btn" disabled={!!busyId}>
                        {busyId === selected.id ? 'Menyimpan…' : 'Simpan'}
                      </button>
                    </footer>
                  </form>
                ) : (
                  <dl className="kv">
                    <div><dt>UID Kartu</dt><dd>{selected.rfid_uid || <span className="muted">-</span>}</dd></div>
                    <div><dt>Status kartu</dt><dd><span className={selected.active ? 'pill ok' : 'pill bad'}>{selected.active ? 'Aktif' : 'Nonaktif'}</span></dd></div>
                  </dl>
                )}
              </section>
            </div>
            {!editingCard && (
              <footer className="dfoot">
                <button type="button" className="btn ghost del" disabled={!!busyId} onClick={() => removeUid(selected)}>
                  <Icon name="trash" size={16} />Hapus
                </button>
                <button type="button" className="btn" onClick={() => setEditingCard(true)}><Icon name="edit" size={16} />Edit</button>
              </footer>
            )}
          </div>
        </Dialog>
      )}
    </>
  );
}
