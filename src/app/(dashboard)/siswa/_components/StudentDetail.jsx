'use client';
import { Icon } from '@/components/ui/Icon';
import { Dialog } from '@/components/ui/Dialog';
import { supabaseClient } from '@/lib/shared/supabase';
import { STUDENT_TABLE } from '@/lib/shared/constants';
import { formatDate, formatPhoneNumber, getStudentGradeLevel, formatIndonesianCurrency, ensurePhoneNumberLeadingZero } from '@/lib/shared/format';
import { STUDENT_FEE_CATEGORIES } from '@/lib/students/config';
import { getStudentTestPlans, formatAdmissionTestPlan } from '@/lib/students/helpers';
import { requestConfirmation, showToast } from '@/lib/shared/feedback';

const Item = ({ label, value, isWide, children }) => {
  const content = children !== undefined ? children : value == null || String(value).trim() === '' ? null : String(value);
  return (
    <div className={isWide ? 'w' : undefined}>
      <dt>{label}</dt>
      <dd>{content || <span className="muted">-</span>}</dd>
    </div>
  );
};
const Sect = ({ title, children }) => (
  <section className="vsec">
    <h3>{title}</h3>
    {children}
  </section>
);
const formatAttendanceDate = value => {
  const dateMatch = /^(\d{4})-(\d{2})-(\d{2})/.exec(value || '');
  return dateMatch ? formatDate(new Date(+dateMatch[1], dateMatch[2] - 1, +dateMatch[3])) : '';
};
const WhatsAppContactLink = ({ value }) => {
  const normalizedPhoneNumber = ensurePhoneNumberLeadingZero(value);
  return normalizedPhoneNumber ? (
    <a className="lnk" href={`https://wa.me/62${normalizedPhoneNumber.slice(1)}`} target="_blank" rel="noopener noreferrer" title="Hubungi lewat WhatsApp">{formatPhoneNumber(normalizedPhoneNumber)}</a>
  ) : null;
};

/* Student review screen; the only place with Edit and Delete actions. */
export default function StudentDetail({ studentRecord, rfid, rfidLoadError, onClose, onEdit, onDeleted }) {
  const gradeLevelLabel = getStudentGradeLevel(studentRecord);
  const feeDetails = studentRecord.rincian_biaya || {};
  const plans = getStudentTestPlans(studentRecord);
  const selectedProgramLabel = String(studentRecord.pilihan_program_bimbel || '').replace(/^LAINNYA:\s*/, 'Lainnya: ');
  const birthPlaceAndDate = [studentRecord.tempat_lahir, formatAttendanceDate(studentRecord.tanggal_lahir)].filter(Boolean).join(', ');
  const displayedFeeCategories = STUDENT_FEE_CATEGORIES.filter(([key]) => feeDetails[key]?.jumlah || feeDetails[key]?.keterangan);

  const renderParentFields = (parentRole, parentRoleLabel) => (
    <>
      <Item label={`Nama ${parentRoleLabel}`} value={studentRecord[`nama_${parentRole}`]} />
      <Item label={`Pekerjaan ${parentRoleLabel}`} value={studentRecord[`pekerjaan_${parentRole}`]} />
      <Item label={`Nomor ponsel ${parentRoleLabel}`}><WhatsAppContactLink value={studentRecord[`nomor_ponsel_${parentRole}`]} /></Item>
      <Item label={`Pendidikan terakhir ${parentRoleLabel}`} value={studentRecord[`pendidikan_terakhir_${parentRole}`]} />
    </>
  );

  async function deleteStudentRecord() {
    if (!(await requestConfirmation(`Hapus data ${studentRecord.nama_lengkap}? Data diarsipkan dan masih bisa dipulihkan oleh admin database.`))) return;
    const { error } = await supabaseClient.from(STUDENT_TABLE).update({ deleted_at: new Date().toISOString() }).eq('id', studentRecord.id);
    if (error) return showToast(error.message, 'err');
    showToast('Pelajar dihapus');
    onDeleted();
  }

  return (
    <Dialog className="drawer" label="Detail pelajar" onClose={onClose}>
      <div className="df">
        <header className="dh">
          <div className="vh">
            <span className="av lg">{(studentRecord.nama_lengkap || '?').trim().slice(0, 1).toUpperCase()}</span>
            <div>
              <h2>{studentRecord.nama_lengkap || '-'}</h2>
              <small>{[gradeLevelLabel, studentRecord.nama_kelas, selectedProgramLabel].filter(Boolean).join(' · ') || 'Belum ada program'}</small>
            </div>
          </div>
          <button type="button" className="icon-btn" aria-label="Tutup" onClick={onClose}><Icon name="x" /></button>
        </header>
        <div className="db">
          <Sect title="Data pelajar">
            <dl className="kv">
              <Item label="Nama lengkap" value={studentRecord.nama_lengkap} />
              <Item label="Nama panggilan" value={studentRecord.nama_panggilan} />
              <Item label="Jenis kelamin" value={studentRecord.jenis_kelamin} />
              <Item label="Agama" value={studentRecord.agama} />
              <Item label="Tempat, tanggal lahir" value={birthPlaceAndDate} />
              <Item label="Tinggi / berat" value={[studentRecord.tinggi_badan && studentRecord.tinggi_badan + ' cm', studentRecord.berat_badan && studentRecord.berat_badan + ' kg'].filter(Boolean).join(' / ')} />
              <Item label="Asal sekolah" value={studentRecord.asal_sekolah} />
              <Item label="Kartu RFID" value={rfidLoadError ? 'Tidak dapat dimuat' : rfid?.rfid_uid ? `${rfid.rfid_uid} · ${rfid.active ? 'Aktif' : 'Nonaktif'}` : 'Belum terdaftar'} />
              <Item label="Nomor ponsel"><WhatsAppContactLink value={studentRecord.nomor_ponsel} /></Item>
              <Item label="Instagram">
                {studentRecord.instagram ? (
                  <a className="lnk" href={`https://instagram.com/${encodeURIComponent(String(studentRecord.instagram).replace(/^@/, ''))}`} target="_blank" rel="noopener noreferrer">{studentRecord.instagram}</a>
                ) : null}
              </Item>
              <Item label="Rekomendasi" value={studentRecord.rekomendasi} />
              <Item label="Alamat" value={studentRecord.alamat_siswa} isWide />
            </dl>
          </Sect>
          <Sect title="Orang tua">
            <dl className="kv">
              {renderParentFields('ayah', 'ayah')}
              {renderParentFields('ibu', 'ibu')}
              <Item label="Alamat orang tua" value={studentRecord.alamat_orangtua} isWide />
            </dl>
          </Sect>
          <Sect title="Program">
            <dl className="kv">
              <Item label="No. Registrasi" value={studentRecord.no_registrasi} />
              <Item label="Tanggal pendaftaran" value={formatDate(studentRecord.tanggal_pendaftaran, true)} />
              <Item label="Tingkat Kelas" value={gradeLevelLabel} />
              <Item label="Program" value={selectedProgramLabel} />
              <Item label="Keterangan program & fasilitas" value={studentRecord.keterangan_program_bimbel} isWide />
            </dl>
          </Sect>
          {plans.length > 0 && (
            <Sect title="Rencana tes">
              <dl className="kv">
                {plans.map((testPlan, index) => <Item key={index} label={`Rencana tes ${index + 1}`} value={formatAdmissionTestPlan(testPlan)} isWide />)}
              </dl>
            </Sect>
          )}
          <Sect title="Kelas & fasilitas">
            <dl className="kv">
              <Item label="Nama Kelas" value={studentRecord.nama_kelas} />
              <Item label="Fasilitas" isWide>
                <span className={'pill' + (studentRecord.sudah_fasilitas ? ' ok' : '')}>{studentRecord.sudah_fasilitas ? '✓ Sudah mendapatkan fasilitas' : 'Belum mendapatkan fasilitas'}</span>
              </Item>
            </dl>
          </Sect>
          <Sect title="Rincian biaya">
            <table className="bill">
              <tbody>
                {displayedFeeCategories.map(([key, label]) => (
                  <tr key={key}>
                    <td>{label}{feeDetails[key].keterangan ? <small>{feeDetails[key].keterangan}</small> : null}</td>
                    <td>{formatIndonesianCurrency(feeDetails[key].jumlah)}</td>
                  </tr>
                ))}
                <tr className="t"><td>Total</td><td>{formatIndonesianCurrency(feeDetails.total)}</td></tr>
              </tbody>
            </table>
          </Sect>
        </div>
        <footer className="dfoot">
          <button type="button" className="btn ghost del" onClick={deleteStudentRecord}><Icon name="trash" size={16} />Hapus</button>
          <button type="button" className="btn" onClick={onEdit}><Icon name="edit" size={16} />Edit</button>
        </footer>
      </div>
    </Dialog>
  );
}
