'use client';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { Autocomplete } from '@/components/ui/Autocomplete';
import { Icon } from '@/components/ui/Icon';
import { Dialog } from '@/components/ui/Dialog';
import { supabaseClient } from '@/lib/shared/supabase';
import { STUDENT_DRAFT_STORAGE_KEY, GRADE_LEVELS, STUDENT_TABLE } from '@/lib/shared/constants';
import { formatNumericAmount, formatPhoneNumber, getStudentGradeLevel, parseNumericAmount, formatIndonesianCurrency, ensurePhoneNumberLeadingZero } from '@/lib/shared/format';
import { STUDENT_FEE_CATEGORIES, STUDENT_OPTIONS, ADMISSION_TESTS } from '@/lib/students/config';
import { getAdmissionTestsForGradeLevel, buildStudentDatabasePayload, normalizeAdmissionTestPlans, createEmptyAdmissionTestPlan, normalizeInstagramHandle, getStudentTestPlans, getProgramsForGradeLevel, getStudentSchemaErrorMessage } from '@/lib/students/helpers';
import { showToast } from '@/lib/shared/feedback';

const STUDENT_FORM_TABS = [['siswa', 'Pelajar'], ['ortu', 'Orang tua'], ['program', 'Program & biaya'], ['kelas', 'Kelas & fasilitas']];
const STUDENT_PHONE_FIELDS = ['nomor_ponsel', 'nomor_ponsel_ayah', 'nomor_ponsel_ibu'];

const getCurrentLocalDateTime = () => new Date(Date.now() - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 16);

const createEmptyStudentFormValues = () => ({
  nama_lengkap: '', nama_panggilan: '', jenis_kelamin: '', agama: '', tempat_lahir: '', tanggal_lahir: '', tinggi_badan: '', berat_badan: '',
  asal_sekolah: '', nomor_ponsel: '', instagram: '', rekomendasi: '', alamat_siswa: '',
  nama_ayah: '', pekerjaan_ayah: '', nomor_ponsel_ayah: '', pendidikan_terakhir_ayah: '',
  nama_ibu: '', pekerjaan_ibu: '', nomor_ponsel_ibu: '', pendidikan_terakhir_ibu: '',
  alamat_orangtua: '',
  no_registrasi: '', tanggal_pendaftaran: '', tingkat_kelas: '', pilihan_program_bimbel: '', program_bimbel_lainnya: '',
  ...Object.fromEntries(STUDENT_FEE_CATEGORIES.flatMap(([k]) => [['biaya_' + k, ''], ['ket_biaya_' + k, '']])),
  keterangan_program_bimbel: '', nama_kelas: '', sudah_fasilitas: false,
});

/* Clear select values that are no longer available, matching the original form behavior. */
function normalizeStudentFormSelections(formValues) {
  const keepAvailableOption = (value, options) => (options.includes(value) ? value : '');
  formValues.jenis_kelamin = keepAvailableOption(formValues.jenis_kelamin, STUDENT_OPTIONS.genderOptions);
  formValues.agama = keepAvailableOption(formValues.agama, STUDENT_OPTIONS.religionOptions);
  formValues.pendidikan_terakhir_ayah = keepAvailableOption(formValues.pendidikan_terakhir_ayah, STUDENT_OPTIONS.educationOptions);
  formValues.pendidikan_terakhir_ibu = keepAvailableOption(formValues.pendidikan_terakhir_ibu, STUDENT_OPTIONS.educationOptions);
  formValues.tingkat_kelas = keepAvailableOption(formValues.tingkat_kelas, GRADE_LEVELS);
  return formValues;
}
/* Clear a test target when it is no longer valid for its selected test type. */
const normalizeAdmissionTestPlanForForm = testPlan => {
  const normalizedPlan = {
    ...createEmptyAdmissionTestPlan(),
    ...Object.fromEntries(Object.keys(createEmptyAdmissionTestPlan()).map(fieldName => [fieldName, testPlan?.[fieldName] || ''])),
  };
  if (!(ADMISSION_TESTS[normalizedPlan.jenis]?.[1] || []).includes(normalizedPlan.target)) normalizedPlan.target = '';
  return normalizedPlan;
};
/* Preserve an existing program as an extra option when it is no longer in the configured list. */
function getLegacyProgramOption(formValues) {
  const selectedProgram = formValues.pilihan_program_bimbel;
  return selectedProgram && !getProgramsForGradeLevel(formValues.tingkat_kelas).includes(selectedProgram) && !selectedProgram.startsWith('LAINNYA:')
    ? selectedProgram
    : '';
}
function normalizeProgramField(formValues) {
  const selectedProgram = formValues.pilihan_program_bimbel;
  if (selectedProgram.startsWith('LAINNYA:')) {
    formValues.program_bimbel_lainnya = selectedProgram.slice(8).trim();
    formValues.pilihan_program_bimbel = 'LAINNYA';
  }
  return formValues;
}

function createFormStateFromStudent(studentRecord) {
  const formValues = createEmptyStudentFormValues();
  for (const fieldName of Object.keys(formValues)) {
    if (fieldName !== 'sudah_fasilitas' && studentRecord[fieldName] != null) formValues[fieldName] = String(studentRecord[fieldName]);
  }
  formValues.sudah_fasilitas = !!studentRecord.sudah_fasilitas;
  formValues.tingkat_kelas = getStudentGradeLevel(studentRecord);
  formValues.tanggal_pendaftaran = String(studentRecord.tanggal_pendaftaran || '').slice(0, 16);
  formValues.tanggal_lahir = String(studentRecord.tanggal_lahir || '').slice(0, 10);
  STUDENT_PHONE_FIELDS.forEach(phoneField => (formValues[phoneField] = formatPhoneNumber(ensurePhoneNumberLeadingZero(studentRecord[phoneField]))));
  formValues.pilihan_program_bimbel = studentRecord.pilihan_program_bimbel || '';
  normalizeStudentFormSelections(formValues);
  normalizeProgramField(formValues);
  STUDENT_FEE_CATEGORIES.forEach(([k]) => {
    const feeDetails = studentRecord.rincian_biaya?.[k];
    formValues['biaya_' + k] = formatNumericAmount(feeDetails?.jumlah);
    formValues['ket_biaya_' + k] = feeDetails?.keterangan || '';
  });
  return {
    formValues,
    plans: getStudentTestPlans(studentRecord).map(normalizeAdmissionTestPlanForForm),
    legacy: getLegacyProgramOption(formValues),
  };
}

function createFormStateFromDraft(draftValues, defaultRegistrationDate) {
  const formValues = createEmptyStudentFormValues();
  formValues.tanggal_pendaftaran = defaultRegistrationDate;
  for (const fieldName of Object.keys(formValues)) {
    if (fieldName in draftValues) {
      formValues[fieldName] = fieldName === 'sudah_fasilitas' ? !!draftValues[fieldName] : String(draftValues[fieldName] ?? '');
    }
  }
  normalizeStudentFormSelections(formValues);
  normalizeProgramField(formValues);
  return {
    formValues,
    plans: (draftValues.__plans || []).map(normalizeAdmissionTestPlanForForm),
    legacy: getLegacyProgramOption(formValues),
  };
}

const readStudentDraft = () => {
  try {
    return JSON.parse(localStorage.getItem(STUDENT_DRAFT_STORAGE_KEY));
  } catch {
    return null;
  }
};

/* Format the amount as the user types while preserving the caret position. */
function CurrencyAmountInput({ value, onChange, ...rest }) {
  const inputRef = useRef(null);
  const caretPositionRef = useRef(null);
  useLayoutEffect(() => {
    if (caretPositionRef.current != null && inputRef.current && document.activeElement === inputRef.current) {
      inputRef.current.setSelectionRange(caretPositionRef.current, caretPositionRef.current);
    }
    caretPositionRef.current = null;
  });
  return (
    <input
      {...rest}
      ref={inputRef}
      type="text"
      inputMode="numeric"
      autoComplete="off"
      placeholder="Rp 0"
      value={value}
      onChange={event => {
        const inputElement = event.target;
        const digitsBeforeCaret = inputElement.value.slice(0, inputElement.selectionStart).replace(/\D/g, '').length;
        const formattedAmount = formatNumericAmount(inputElement.value.replace(/\D/g, '').slice(0, 12));
        let nextCaretPosition = 0;
        let digitsCountedBeforeCaret = 0;
        for (; nextCaretPosition < formattedAmount.length && digitsCountedBeforeCaret < digitsBeforeCaret; nextCaretPosition++) {
          if (/\d/.test(formattedAmount[nextCaretPosition])) digitsCountedBeforeCaret++;
        }
        caretPositionRef.current = nextCaretPosition;
        onChange(formattedAmount);
      }}
    />
  );
}

/* A missing student record creates a new form with autosaved drafts; an existing record is edited. */
export default function StudentForm({ student, schools, classNameSuggestions, onClose, onSaved, onDraftChange }) {
  const isNew = !student;
  const studentId = student?.id ?? null;
  const [autoDate] = useState(getCurrentLocalDateTime);
  const [initializedFormState] = useState(() => {
    if (student) return createFormStateFromStudent(student);
    const savedDraft = readStudentDraft();
    return savedDraft
      ? { ...createFormStateFromDraft(savedDraft, autoDate), restored: true }
      : { formValues: { ...createEmptyStudentFormValues(), tanggal_pendaftaran: autoDate }, plans: [], legacy: '' };
  });
  const [formValues, setFormValues] = useState(initializedFormState.formValues);
  const [plans, setPlans] = useState(initializedFormState.plans);
  const [legacy, setLegacy] = useState(initializedFormState.legacy);
  const [tab, setTab] = useState('siswa');
  const [saving, setSaving] = useState(false);
  const nameRef = useRef(null);

  useEffect(() => {
    if (initializedFormState.restored) showToast('Draf sebelumnya dipulihkan');
    if (isNew) nameRef.current?.focus();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  /* Autosave new-student drafts on every change so they survive closing the drawer,
     reloading the page, or navigating away. Only canceling or saving successfully removes a draft. */
  useEffect(() => {
    if (!isNew) return;
    const draftValues = { ...formValues };
    const normalizedPlans = normalizeAdmissionTestPlans(plans);
    if (normalizedPlans.length) draftValues.__plans = normalizedPlans;
    if (draftValues.tanggal_pendaftaran === autoDate) delete draftValues.tanggal_pendaftaran;
    const hasFormContent = Object.values(draftValues).some(value => value !== '' && value !== false);
    try {
      hasFormContent
        ? localStorage.setItem(STUDENT_DRAFT_STORAGE_KEY, JSON.stringify(draftValues))
        : localStorage.removeItem(STUDENT_DRAFT_STORAGE_KEY);
    } catch {
      /* Keep the form usable when browser storage is full or unavailable. */
    }
    onDraftChange?.();
  }, [formValues, plans]); // eslint-disable-line react-hooks/exhaustive-deps

  const clearDraft = () => {
    try {
      localStorage.removeItem(STUDENT_DRAFT_STORAGE_KEY);
    } catch {}
    onDraftChange?.();
  };

  const updateFormField = (name, value) => setFormValues(previousFormValues => ({ ...previousFormValues, [name]: value }));
  const createFieldChangeHandler = fieldName => event => updateFormField(fieldName, event.target.value);
  const createPhoneChangeHandler = fieldName => event => updateFormField(fieldName, formatPhoneNumber(event.target.value));

  const gradeLevel = formValues.tingkat_kelas;
  const availableAdmissionTests = getAdmissionTestsForGradeLevel(gradeLevel);
  const availablePrograms = getProgramsForGradeLevel(gradeLevel);
  const usedAdmissionTestTypes = plans.map(admissionTestPlan => admissionTestPlan.jenis).filter(Boolean);
  const canAddPlan = availableAdmissionTests.some(admissionTestType => !usedAdmissionTestTypes.includes(admissionTestType));
  const total = STUDENT_FEE_CATEGORIES.reduce((sum, [feeCategory]) => sum + parseNumericAmount(formValues['biaya_' + feeCategory]), 0);

  /* When the grade changes, retain only compatible programs and admission test plans. */
  function handleGradeLevelChange(nextGradeLevel) {
    const normalizedPlans = normalizeAdmissionTestPlans(plans);
    const compatiblePlans = normalizedPlans
      .filter(admissionTestPlan => getAdmissionTestsForGradeLevel(nextGradeLevel).includes(admissionTestPlan.jenis))
      .map(normalizeAdmissionTestPlanForForm);
    const selectedProgram = formValues.pilihan_program_bimbel;
    setFormValues(previousFormValues => ({
      ...previousFormValues,
      tingkat_kelas: nextGradeLevel,
      pilihan_program_bimbel: getProgramsForGradeLevel(nextGradeLevel).includes(selectedProgram) ? selectedProgram : '',
    }));
    setLegacy('');
    setPlans(compatiblePlans);
    if (compatiblePlans.length < normalizedPlans.length) showToast('Rencana tes yang tidak sesuai tingkat kelas dihapus');
  }
  const updateAdmissionTestPlan = (planIndex, planChanges) =>
    setPlans(previousPlans =>
      previousPlans.map((admissionTestPlan, index) =>
        index === planIndex ? { ...admissionTestPlan, ...planChanges } : admissionTestPlan,
      ),
    );

  async function submit(e) {
    e.preventDefault();
    setSaving(true);
    try {
      const databasePayload = buildStudentDatabasePayload(formValues, plans);
      const { error } = await (studentId != null
        ? supabaseClient.from(STUDENT_TABLE).update(databasePayload).eq('id', studentId)
        : supabaseClient.from(STUDENT_TABLE).insert(databasePayload));
      if (error) throw error;
      if (isNew) clearDraft();
      showToast(studentId != null ? 'Perubahan disimpan' : 'Pelajar ditambahkan');
      await onSaved(studentId);
    } catch (err) {
      showToast(getStudentSchemaErrorMessage(err), 'err');
      setSaving(false);
    }
  }

  const cancel = () => {
    if (isNew) clearDraft();
    onClose();
  };

  /* ---- Form field renderers ---- */
  const renderTextField = (fieldName, fieldLabel, fieldOptions = {}) => (
    <label className={fieldOptions.full ? 'full' : undefined}>
      {fieldLabel}{fieldOptions.req ? ' *' : ''}
      <input
        ref={fieldName === 'nama_lengkap' ? nameRef : undefined}
        name={fieldName}
        type={fieldOptions.type || 'text'}
        value={formValues[fieldName]}
        onChange={fieldOptions.type === 'tel' ? createPhoneChangeHandler(fieldName) : createFieldChangeHandler(fieldName)}
        required={fieldOptions.req}
        placeholder={fieldOptions.ph}
        min={fieldOptions.min}
        step={fieldOptions.step}
        inputMode={fieldOptions.type === 'tel' ? 'tel' : undefined}
      />
    </label>
  );
  const renderSelectField = (fieldName, fieldLabel, options, onChange) => (
    <label>
      {fieldLabel}
      <select name={fieldName} value={formValues[fieldName]} onChange={onChange || createFieldChangeHandler(fieldName)}>
        <option value="">Pilih</option>
        {options.map(option => <option key={option} value={option}>{option}</option>)}
      </select>
    </label>
  );
  const renderTextArea = (fieldName, fieldLabel) => (
    <label className="full">
      {fieldLabel}
      <textarea name={fieldName} rows={2} value={formValues[fieldName]} onChange={createFieldChangeHandler(fieldName)} />
    </label>
  );
  const renderParentFields = (parentRole, parentRoleLabel) => (
    <>
      {renderTextField(`nama_${parentRole}`, `Nama ${parentRoleLabel}`)}
      {renderTextField(`pekerjaan_${parentRole}`, `Pekerjaan ${parentRoleLabel}`)}
      {renderTextField(`nomor_ponsel_${parentRole}`, `Nomor ponsel ${parentRoleLabel}`, { type: 'tel', ph: '0812-3456-7890' })}
      {renderSelectField(`pendidikan_terakhir_${parentRole}`, `Pendidikan terakhir ${parentRoleLabel}`, STUDENT_OPTIONS.educationOptions)}
    </>
  );

  return (
    <Dialog className="drawer" onClose={onClose}>
      <form
        className="df"
        onSubmit={submit}
        onInvalid={event => {
          // Show the tab containing the invalid field before the browser moves focus to it.
          const invalidFieldTab = event.target.closest('[data-tab]')?.dataset.tab;
          if (invalidFieldTab) flushSync(() => setTab(invalidFieldTab));
        }}
      >
        <header className="dh">
          <h2>{isNew ? 'Tambah pelajar' : 'Edit pelajar'}</h2>
          <button type="button" className="icon-btn" aria-label="Tutup" onClick={onClose}><Icon name="x" /></button>
        </header>
        <div className="tabs">
          {STUDENT_FORM_TABS.map(([tabId, tabLabel]) => (
            <button key={tabId} type="button" className={'tab' + (tab === tabId ? ' on' : '')} onClick={() => setTab(tabId)}>{tabLabel}</button>
          ))}
        </div>
        <div className="db">
          <div data-tab="siswa" hidden={tab !== 'siswa'}>
            <div className="fg">
              {renderTextField('nama_lengkap', 'Nama lengkap', { req: true, full: true })}
              {renderTextField('nama_panggilan', 'Nama panggilan')}
              {renderSelectField('jenis_kelamin', 'Jenis kelamin', STUDENT_OPTIONS.genderOptions)}
              {renderSelectField('agama', 'Agama', STUDENT_OPTIONS.religionOptions)}
              {renderTextField('tempat_lahir', 'Tempat lahir')}
              {renderTextField('tanggal_lahir', 'Tanggal lahir', { type: 'date' })}
              {renderTextField('tinggi_badan', 'Tinggi (cm)', { type: 'number', min: 1, step: 0.1 })}
              {renderTextField('berat_badan', 'Berat (kg)', { type: 'number', min: 1, step: 0.1 })}
              <label>
                Asal sekolah
                <Autocomplete name="asal_sekolah" value={formValues.asal_sekolah} onChange={schoolName => updateFormField('asal_sekolah', schoolName)} getList={() => schools} />
              </label>
              {renderTextField('nomor_ponsel', 'Nomor ponsel', { type: 'tel', ph: '0812-3456-7890' })}
              <label>
                Instagram
                <input
                  name="instagram"
                  value={formValues.instagram}
                  placeholder="@username"
                  onChange={createFieldChangeHandler('instagram')}
                  onBlur={event => {
                    try {
                      updateFormField('instagram', normalizeInstagramHandle(event.target.value));
                    } catch (err) {
                      showToast(err.message, 'err');
                    }
                  }}
                />
              </label>
              {renderTextField('rekomendasi', 'Rekomendasi')}
              {renderTextArea('alamat_siswa', 'Alamat')}
            </div>
          </div>

          <div data-tab="ortu" hidden={tab !== 'ortu'}>
            <div className="fg">
              {renderParentFields('ayah', 'ayah')}
              {renderParentFields('ibu', 'ibu')}
              {renderTextArea('alamat_orangtua', 'Alamat orang tua')}
            </div>
          </div>

          <div data-tab="program" hidden={tab !== 'program'}>
            <div className="fg">
              {renderTextField('no_registrasi', 'No. Registrasi')}
              {renderTextField('tanggal_pendaftaran', 'Tanggal pendaftaran', { type: 'datetime-local' })}
              {renderSelectField('tingkat_kelas', 'Tingkat Kelas', GRADE_LEVELS, event => handleGradeLevelChange(event.target.value))}
              <label>
                Program
                <select name="pilihan_program_bimbel" value={formValues.pilihan_program_bimbel} onChange={createFieldChangeHandler('pilihan_program_bimbel')}>
                  <option value="">Pilih</option>
                  {availablePrograms.map(programOption => <option key={programOption} value={programOption}>{programOption}</option>)}
                  {legacy && <option value={legacy}>{legacy} (di luar daftar)</option>}
                </select>
              </label>
              <label hidden={formValues.pilihan_program_bimbel !== 'LAINNYA'}>
                Nama program lainnya
                <input name="program_bimbel_lainnya" value={formValues.program_bimbel_lainnya} onChange={createFieldChangeHandler('program_bimbel_lainnya')} />
              </label>

              <div className="full sect" hidden={!availableAdmissionTests.length}>
                <h4>Rencana tes</h4>
                <div>
                  {plans.map((testPlan, planIndex) => {
                    const availableTests = testPlan.jenis && !availableAdmissionTests.includes(testPlan.jenis)
                      ? [...availableAdmissionTests, testPlan.jenis]
                      : availableAdmissionTests;
                    return (
                      <div className="plan" key={planIndex}>
                        <div className="plan-h">
                          <span>Rencana tes {planIndex + 1}</span>
                          <button type="button" className="icon-btn danger" title="Hapus rencana tes" aria-label="Hapus rencana tes" onClick={() => setPlans(previousPlans => previousPlans.filter((_, index) => index !== planIndex))}>
                            <Icon name="trash" size={16} />
                          </button>
                        </div>
                        <div className="fg">
                          <label>
                            Jenis tes
                            <select value={testPlan.jenis} onChange={event => updateAdmissionTestPlan(planIndex, { jenis: event.target.value, target: '' })}>
                              <option value="">Pilih jenis tes</option>
                              {availableTests.map(admissionTestType => (
                                <option key={admissionTestType} value={admissionTestType} disabled={admissionTestType !== testPlan.jenis && usedAdmissionTestTypes.includes(admissionTestType)}>{ADMISSION_TESTS[admissionTestType]?.[0] || admissionTestType}</option>
                              ))}
                            </select>
                          </label>
                          <label hidden={!testPlan.jenis || testPlan.jenis === 'PTN'}>
                            Tujuan
                            <select value={testPlan.target} onChange={event => updateAdmissionTestPlan(planIndex, { target: event.target.value })}>
                              <option value="">Pilih tujuan</option>
                              {(ADMISSION_TESTS[testPlan.jenis]?.[1] || []).map(testTarget => <option key={testTarget} value={testTarget}>{testTarget}</option>)}
                            </select>
                          </label>
                          <label hidden={!(testPlan.jenis && testPlan.jenis !== 'PTN' && testPlan.target === 'LAINNYA')}>
                            Lainnya (sebutkan)
                            <input value={testPlan.lainnya} onChange={event => updateAdmissionTestPlan(planIndex, { lainnya: event.target.value })} />
                          </label>
                          <label hidden={testPlan.jenis !== 'PTN'}>
                            PTN pilihan 1
                            <input value={testPlan.pilihan1} onChange={event => updateAdmissionTestPlan(planIndex, { pilihan1: event.target.value })} />
                          </label>
                          <label hidden={testPlan.jenis !== 'PTN'}>
                            PTN pilihan 2
                            <input value={testPlan.pilihan2} onChange={event => updateAdmissionTestPlan(planIndex, { pilihan2: event.target.value })} />
                          </label>
                        </div>
                      </div>
                    );
                  })}
                </div>
                <button type="button" className="btn ghost" hidden={!canAddPlan} onClick={() => setPlans(previousPlans => [...previousPlans, createEmptyAdmissionTestPlan()])}>
                  <Icon name="plus" size={16} />Tambah rencana tes
                </button>
              </div>

              <div className="full sect">
                <h4>Rincian biaya</h4>
                {STUDENT_FEE_CATEGORIES.map(([feeCategory, feeLabel]) => (
                  <div className="fee" key={feeCategory}>
                    <span>{feeLabel}</span>
                    <CurrencyAmountInput name={'biaya_' + feeCategory} value={formValues['biaya_' + feeCategory]} onChange={feeAmount => updateFormField('biaya_' + feeCategory, feeAmount)} />
                    <input name={'ket_biaya_' + feeCategory} placeholder="Keterangan" value={formValues['ket_biaya_' + feeCategory]} onChange={createFieldChangeHandler('ket_biaya_' + feeCategory)} />
                  </div>
                ))}
                <div className="fee total">
                  <span>Total</span>
                  <output>{formatIndonesianCurrency(total)}</output>
                </div>
              </div>
              {renderTextArea('keterangan_program_bimbel', 'Keterangan program & fasilitas')}
            </div>
          </div>

          <div data-tab="kelas" hidden={tab !== 'kelas'}>
            <div className="fg">
              <label className="full">
                Nama Kelas
                <Autocomplete name="nama_kelas" value={formValues.nama_kelas} onChange={className => updateFormField('nama_kelas', className)} getList={() => classNameSuggestions} />
              </label>
              <label className="chk full">
                <input name="sudah_fasilitas" type="checkbox" checked={formValues.sudah_fasilitas} onChange={event => updateFormField('sudah_fasilitas', event.target.checked)} />
                Sudah Mendapatkan Fasilitas
              </label>
            </div>
          </div>
        </div>
        <footer className="dfoot">
          <small className="hint" hidden={!isNew}>Draf tersimpan otomatis</small>
          <button type="button" className="btn ghost" onClick={cancel}>Batal</button>
          <button className="btn" disabled={saving}>Simpan</button>
        </footer>
      </form>
    </Dialog>
  );
}
