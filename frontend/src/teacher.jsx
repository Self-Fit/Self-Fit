import { PasswordState, StudentPasswords } from './student-passwords.jsx';
import React, { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import {
  api,
  AppFrame,
  decodeSegment,
  ErrorNotice,
  Icon,
  Loading,
  Modal,
  navigate,
  useLocation,
  useResource,
} from './shared.jsx';
import Participation from './participation.jsx';
import { FITNESS_GRADES, fitnessGradeLabel } from './fitness-grades.js';
import { FitnessGradeChip, FitnessHistory } from './fitness-grades.jsx';
import ChallengesApp, { challengeRoute } from './challenges/ChallengesApp.jsx';
import {
  ChallengeSelector,
  TeacherChallengeProvider,
  useTeacherChallenge,
} from './challenges/scope.jsx';
import { restAfter } from './challenges/program.js';
import { DumbbellDetails, DumbbellComparison } from './dumbbell.jsx';
import {
  isDumbbell,
  dumbbellSummary,
  dumbbellValueLabel,
  dumbbellValueText,
} from './dumbbell-values.js';
import { dailyAchieved, shiftDate } from './student-utils.js';

const bands = [
  '0–1,999보',
  '2,000–3,999보',
  '4,000–5,999보',
  '6,000–7,999보',
  '8,000–9,999보',
  '10,000보 이상',
];
const dayNames = ['일', '월', '화', '수', '목', '금', '토'];
const fmt = value => {
  const number = Number(value ?? 0);
  return number !== 0 && Math.abs(number) < 1e-6
    ? String(number)
    : new Intl.NumberFormat('ko-KR', { maximumSignificantDigits: 21 }).format(number);
};
const shortDate = date => (date ? `${Number(date.slice(5, 7))}/${Number(date.slice(8, 10))}` : '—');
const time = date =>
  date
    ? new Date(date).toLocaleString('ko-KR', {
        timeZone: 'Asia/Seoul',
        month: 'numeric',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      })
    : '—';
const datesFor = week => {
  const result = [];
  for (
    let date = new Date(`${week.startDate}T00:00:00Z`);
    date.toISOString().slice(0, 10) <= week.endDate;
    date.setUTCDate(date.getUTCDate() + 1)
  )
    result.push(date.toISOString().slice(0, 10));
  return result;
};
const hasValue = record => record && record.value !== null && record.value !== undefined;
function valueLabel(week, value) {
  if (value === null || value === undefined) return '미입력';
  if (isDumbbell(week)) return dumbbellValueLabel(week, value);
  if (week?.inputType === 'walking') return bands[value] ?? '구간 확인 필요';
  if (typeof value === 'boolean')
    return [2, 11].includes(week?.week)
      ? value
        ? '했음'
        : '안 했음'
      : value
        ? '기준 충족'
        : '미충족';
  if (week?.deferred) return '세부 기준 확정 대기';
  return `${fmt(value)}${week?.unit || ''}`;
}
function Goal({ week }) {
  return (
    <>
      {week.deferred
        ? '세부 기준 확정 대기'
        : isDumbbell(week)
          ? `${week.exercises.length}종목 각 ${week.exercises[0].repetitions}회 × ${week.exercises[0].targetSets}세트 · 주간 ${week.weeklyTarget}일`
          : week.inputType === 'walking'
            ? '하루 10,000보 이상'
            : week.inputType === 'check'
              ? week.description || `주간 ${fmt(week.weeklyTarget)}일 수행`
              : `${week.dailyTarget ? `하루 ${fmt(week.dailyTarget)}${week.dailyUnit || week.unit} · ` : ''}주간 ${fmt(week.weeklyTarget)}${week.unit}`}
    </>
  );
}
function StateChip({ summary }) {
  return (
    <span
      className={`chip ${summary?.complete === true ? 'g' : summary?.complete === null ? 'warn' : ''}`}
    >
      {summary?.complete === true ? '완료' : summary?.complete === null ? '판정 보류' : '미완료'}
    </span>
  );
}
function TargetChip({ student }) {
  return (
    <span
      className={`chip ${student.targetType === 'required' ? 'g' : student.participating ? 'blue' : ''}`}
    >
      {student.targetType === 'required' ? '필수' : '선택'}
    </span>
  );
}
function Empty({ title = '조건에 맞는 학생이 없어요.', children }) {
  return (
    <div className="empty">
      <div className="art">
        <Icon name="search" size={44} />
      </div>
      <b>{title}</b>
      <p>{children || '검색어나 필터를 바꿔 보세요.'}</p>
    </div>
  );
}
function Field({ label, children }) {
  return (
    <label className="field">
      <span className="fw7 fs14">{label}</span>
      {children}
    </label>
  );
}
function Pick({ label, value, onChange, options }) {
  const [open, setOpen] = useState(false);
  const ref = useRef();
  useEffect(() => {
    if (!open) return;
    const close = e => {
      if (!ref.current?.contains(e.target)) setOpen(false);
    };
    document.addEventListener('pointerdown', close);
    return () => document.removeEventListener('pointerdown', close);
  }, [open]);
  return (
    <div ref={ref} style={{ position: 'relative' }}>
      <button className="select" type="button" aria-expanded={open} onClick={() => setOpen(!open)}>
        {options.find(x => String(x.value) === String(value))?.label || label}
        <Icon name="chevron" size={16} style={{ transform: 'rotate(90deg)' }} />
      </button>
      {open && (
        <div
          className="list"
          role="listbox"
          style={{
            position: 'absolute',
            top: 'calc(100% + 4px)',
            left: 0,
            minWidth: '100%',
            zIndex: 15,
            boxShadow: 'var(--shadow-2)',
            // 짧은 목록(체력등급 7개 등)은 창 높이와 관계없이 모두 보이게 하고, 반 목록처럼 긴 경우에만 스크롤한다.
            maxHeight: 440,
            overflowY: 'auto',
          }}
        >
          {options.map(option => (
            <button
              type="button"
              role="option"
              aria-selected={String(option.value) === String(value)}
              className="li"
              style={{ width: '100%', whiteSpace: 'nowrap' }}
              key={option.value}
              onClick={() => {
                onChange(option.value);
                setOpen(false);
              }}
            >
              {option.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
function FilterBar({ filters, setFilters, students = [], roster = false, mode, children }) {
  const grades = [...new Set(students.map(s => s.grade))].sort((a, b) => a - b);
  const classes = [
    ...new Set(
      students
        .filter(s => !filters.grade || String(s.grade) === String(filters.grade))
        .map(s => s.classNumber),
    ),
  ].sort((a, b) => a - b);
  const set = (key, value) =>
    setFilters(old => ({ ...old, [key]: value, ...(key === 'grade' ? { classNumber: '' } : {}) }));
  const fitnessOptions = [
    { value: '', label: '체력등급 전체' },
    ...FITNESS_GRADES.map(value => ({ value: String(value), label: `${value}등급` })),
    { value: 'unmeasured', label: '미등록' },
  ];
  if (mode === 'mobile' && roster) {
    return (
      <>
        <label className="search mt16" style={{ width: '100%' }}>
          <Icon name="search" size={18} />
          <input
            aria-label="이름 또는 학번 검색"
            placeholder="이름 또는 학번"
            value={filters.search || ''}
            onChange={e => set('search', e.target.value)}
          />
        </label>
        <div className="filters mt12">
          <Pick
            label="전 학년"
            value={filters.grade || ''}
            options={[
              { value: '', label: '전 학년' },
              ...grades.map(value => ({ value, label: `${value}학년` })),
            ]}
            onChange={value => set('grade', value)}
          />
          <Pick
            label="전체 반"
            value={filters.classNumber || ''}
            options={[
              { value: '', label: '전체 반' },
              ...classes.map(value => ({ value, label: `${value}반` })),
            ]}
            onChange={value => set('classNumber', value)}
          />
          <Pick
            label="참여 전체"
            value={filters.participating || ''}
            options={[
              { value: '', label: '참여 전체' },
              { value: 'true', label: '참여' },
              { value: 'false', label: '미참여' },
            ]}
            onChange={value => set('participating', value)}
          />
        </div>
        <div className="pills mt12" role="group" aria-label="체력등급" style={{ flexWrap: 'wrap' }}>
          {fitnessOptions.map(({ value, label }) => (
            <button
              key={value}
              className={String(filters.fitnessGrade || '') === value ? 'on' : ''}
              aria-pressed={String(filters.fitnessGrade || '') === value}
              onClick={() => set('fitnessGrade', value)}
            >
              {value ? label : '전체'}
            </button>
          ))}
        </div>
      </>
    );
  }
  return (
    <div className="filters mt20">
      <label className="search">
        <Icon name="search" size={18} />
        <input
          aria-label="이름 또는 학번 검색"
          placeholder="이름 또는 학번 검색"
          value={filters.search || ''}
          onChange={e => set('search', e.target.value)}
        />
      </label>
      <Pick
        label="전 학년"
        value={filters.grade || ''}
        options={[
          { value: '', label: '전 학년' },
          ...grades.map(value => ({ value, label: `${value}학년` })),
        ]}
        onChange={value => set('grade', value)}
      />
      <Pick
        label="전체 반"
        value={filters.classNumber || ''}
        options={[
          { value: '', label: '전체 반' },
          ...classes.map(value => ({ value, label: `${value}반` })),
        ]}
        onChange={value => set('classNumber', value)}
      />
      {roster ? (
        <Pick
          label="체력등급 전체"
          value={filters.fitnessGrade || ''}
          options={fitnessOptions}
          onChange={value => set('fitnessGrade', value)}
        />
      ) : (
        <div className="seg">
          {[
            ['', '전체'],
            ['required', '필수'],
            ['optional', '선택'],
          ].map(([value, label]) => (
            <button
              key={value}
              className={filters.targetType === value ? 'on' : ''}
              onClick={() => set('targetType', value)}
            >
              {label}
            </button>
          ))}
        </div>
      )}
      {roster ? (
        <Pick
          label="참여 전체"
          value={filters.participating || ''}
          options={[
            { value: '', label: '참여 전체' },
            { value: 'true', label: '참여' },
            { value: 'false', label: '미참여' },
          ]}
          onChange={value => set('participating', value)}
        />
      ) : (
        <Pick
          label="달성 상태 전체"
          value={filters.achievement || ''}
          options={[
            { value: '', label: '달성 상태 전체' },
            { value: 'complete', label: '전체 완료' },
            { value: 'incomplete', label: '미완료' },
          ]}
          onChange={value => set('achievement', value)}
        />
      )}{' '}
      {children}
    </div>
  );
}
function MobileFilters({ filters, setFilters, students, onClose }) {
  const [draft, setDraft] = useState(filters);
  const panel = useRef();
  useEffect(() => {
    const old = document.activeElement;
    panel.current?.focus();
    const key = e => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'Tab') {
        const items = [...panel.current.querySelectorAll('button')].filter(x => !x.disabled),
          first = items[0],
          last = items.at(-1);
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener('keydown', key);
    return () => {
      document.removeEventListener('keydown', key);
      old?.focus();
    };
  }, []);
  const set = (key, value) =>
    setDraft(old => ({ ...old, [key]: value, ...(key === 'grade' ? { classNumber: '' } : {}) }));
  const grades = [...new Set(students.map(s => s.grade))].sort((a, b) => a - b),
    classes = [
      ...new Set(
        students
          .filter(s => !draft.grade || String(s.grade) === String(draft.grade))
          .map(s => s.classNumber),
      ),
    ].sort((a, b) => a - b);
  const group = (key, values, kind = 'pills') => (
    <div className={`${kind} ${kind === 'seg' ? 'block ' : ''}mt8`}>
      {values.map(([value, label]) => (
        <button
          key={value}
          className={String(draft[key] || '') === String(value) ? 'on' : ''}
          onClick={() => set(key, value)}
        >
          {label}
        </button>
      ))}
    </div>
  );
  return (
    <div
      className="dim app-modal-backdrop"
      onClick={e => e.target === e.currentTarget && onClose()}
    >
      <section
        className="sheet"
        role="dialog"
        aria-modal="true"
        aria-label="필터"
        tabIndex={-1}
        ref={panel}
        style={{
          position: 'fixed',
          left: '50%',
          right: 'auto',
          width: 370,
          transform: 'translateX(-50%)',
          maxHeight: '90vh',
          overflowY: 'auto',
        }}
      >
        <div className="grab" />
        <div className="row">
          <h3 className="grow">필터</h3>
          <button
            className="btn ghost sm"
            onClick={() =>
              setDraft({
                search: filters.search,
                grade: '',
                classNumber: '',
                targetType: '',
                achievement: '',
              })
            }
          >
            초기화
          </button>
        </div>
        <div className="fs13 fw7 mt20">학년</div>
        {group('grade', [['', '전체'], ...grades.map(n => [n, `${n}학년`])])}
        <div className="fs13 fw7 mt20">반</div>
        {group('classNumber', [['', '전체'], ...classes.map(n => [n, `${n}반`])])}
        <div className="fs13 fw7 mt20">참여 구분</div>
        {group(
          'targetType',
          [
            ['', '전체'],
            ['required', '필수'],
            ['optional', '선택'],
          ],
          'seg',
        )}
        <div className="fs13 fw7 mt20">달성 상태</div>
        {group('achievement', [
          ['', '전체'],
          ['incomplete', '미완료'],
          ['complete', '완료'],
        ])}
        <button
          className="btn primary lg block mt24"
          onClick={() => {
            setFilters(draft);
            onClose();
          }}
        >
          적용하기
        </button>
      </section>
    </div>
  );
}
const queryFor = filters =>
  new URLSearchParams(
    Object.entries(filters)
      .map(([key, value]) => [key, typeof value === 'string' ? value.trim() : value])
      .filter(([, value]) => value !== '' && value !== null && value !== undefined),
  ).toString();
async function download(path, fallback) {
  const response = await fetch(`/api${path}`, { credentials: 'include' });
  if (!response.ok) {
    let body;
    try {
      body = await response.json();
    } catch {}
    throw new Error(body?.error?.message || '다운로드에 실패했어요.');
  }
  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fallback;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function Credentials({ items, onClose, error }) {
  const [saved, setSaved] = useState(false);
  useEffect(() => {
    const warn = e => {
      if (!saved) {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [saved]);
  function save() {
    const safe = (value, identity = false) => {
      let text = String(value ?? '');
      if (identity || /^[\s]*[=+\-@]|^[\t\r\n]/.test(text)) text = "'" + text;
      return '"' + text.replaceAll('"', '""') + '"';
    };
    const csv =
      '\uFEFF학번,이름,임시 비밀번호\r\n' +
      items
        .map(x => [safe(x.studentNumber, true), safe(x.name), safe(x.temporaryPassword)].join(','))
        .join('\r\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'self-fit-temporary-passwords.csv';
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setSaved(true);
  }
  return (
    <Modal
      title="임시 비밀번호 발급"
      footer={
        <>
          <button className="btn secondary" onClick={save}>
            <Icon name="download" size={18} />
            파일로 저장
          </button>
          <button className="btn primary" onClick={onClose}>
            확인
          </button>
        </>
      }
    >
      <div className="banner warn mt16">
        학생에게 임시 비밀번호를 전달해 주세요. 학생이 변경하기 전까지 비밀번호 관리에서 다시 확인할
        수 있어요.
      </div>
      {error && <ErrorNotice error={error} />}
      <div className="list mt16">
        {items.map(item => (
          <div className="li" key={item.studentNumber}>
            <div className="grow">
              <b>{item.name}</b>
              <div className="sub">{item.studentNumber}</div>
            </div>
            <code style={{ userSelect: 'all', overflowWrap: 'anywhere', minWidth: 0 }}>
              {item.temporaryPassword}
            </code>
          </div>
        ))}
      </div>
    </Modal>
  );
}
function StudentForm({ student, onClose, onSaved, onDeleted }) {
  const [form, setForm] = useState({
    studentNumber: student?.studentNumber || '',
    name: student?.name || '',
    grade: student?.grade || '',
    classNumber: student?.classNumber || '',
    targetType: student?.targetType || 'optional',
  });
  const [error, setError] = useState(null),
    [busy, setBusy] = useState(false),
    [confirming, setConfirming] = useState(false);
  const lock = useRef(false);
  async function remove() {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError(null);
    try {
      await api(`/teacher/students/${encodeURIComponent(student.id)}`, { method: 'DELETE' });
      onDeleted(student);
    } catch (err) {
      setError(err);
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  function cancelDelete() {
    setConfirming(false);
    setError(null);
  }
  if (confirming)
    return (
      <Modal
        title="학생을 삭제할까요?"
        onClose={busy ? undefined : cancelDelete}
        footer={
          <>
            <button className="btn secondary" disabled={busy} onClick={cancelDelete}>
              취소
            </button>
            <button className="btn danger" disabled={busy} onClick={remove}>
              {busy ? '삭제 중…' : '삭제'}
            </button>
          </>
        }
      >
        <p className="fs14 t2 mt12">
          <b>{student.name}</b> ({student.studentNumber}) 학생의 계정과 챌린지 참여 정보가 삭제되고
          되돌릴 수 없어요.
        </p>
        <p className="fs13 muted mt8">
          운동 기록이나 가져온 원본 자료가 있는 학생은 기록 보존을 위해 삭제할 수 없어요.
        </p>
        {error && <ErrorNotice error={error} />}
      </Modal>
    );
  const change = (key, value) => setForm(old => ({ ...old, [key]: value }));
  async function submit(e) {
    e.preventDefault();
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError(null);
    try {
      const data = await api(student ? `/teacher/students/${student.id}` : '/teacher/students', {
        method: student ? 'PATCH' : 'POST',
        body: {
          ...form,
          name: form.name.trim(),
          studentNumber: form.studentNumber.trim(),
          grade: Number(form.grade),
          classNumber: Number(form.classNumber),
        },
      });
      onSaved(data);
    } catch (err) {
      setError(err);
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  return (
    <Modal
      title={student ? '학생 정보 수정' : '학생 개별 등록'}
      onClose={busy ? undefined : onClose}
    >
      <form onSubmit={submit} className="stack gap16 mt16">
        <Field label="이름">
          <div className="input">
            <input
              required
              disabled={busy}
              autoComplete="off"
              value={form.name}
              onChange={e => change('name', e.target.value)}
            />
          </div>
        </Field>
        <Field label="학번">
          <div className="input">
            <input
              required
              disabled={busy}
              autoComplete="off"
              value={form.studentNumber}
              onChange={e => change('studentNumber', e.target.value)}
            />
          </div>
        </Field>
        <div className="row gap12">
          <Field label="학년">
            <div className="input">
              <input
                required
                disabled={busy}
                type="number"
                min="1"
                step="1"
                value={form.grade}
                onChange={e => change('grade', e.target.value)}
              />
            </div>
          </Field>
          <Field label="반">
            <div className="input">
              <input
                required
                disabled={busy}
                type="number"
                min="1"
                step="1"
                value={form.classNumber}
                onChange={e => change('classNumber', e.target.value)}
              />
            </div>
          </Field>
        </div>
        <Field label="대상 구분">
          <div className="seg block">
            <button
              disabled={busy}
              type="button"
              className={form.targetType === 'required' ? 'on' : ''}
              onClick={() => change('targetType', 'required')}
            >
              필수
            </button>
            <button
              disabled={busy}
              type="button"
              className={form.targetType === 'optional' ? 'on' : ''}
              onClick={() => change('targetType', 'optional')}
            >
              선택
            </button>
          </div>
        </Field>
        <div className="help">
          명단에 등록해도 챌린지에 바로 참여하지는 않아요. 챌린지의 참여자 화면에서 등록하거나
          초대해요.
        </div>
        {error && <ErrorNotice error={error} />}
        <div className="row gap8">
          <button type="button" className="btn secondary grow" disabled={busy} onClick={onClose}>
            취소
          </button>
          <button
            className="btn primary grow"
            disabled={busy || !form.name.trim() || !form.studentNumber.trim()}
          >
            {busy ? '저장 중…' : student ? '저장' : '등록'}
          </button>
        </div>
        {student && onDeleted && (
          <button
            type="button"
            className="btn ghost sm"
            style={{ alignSelf: 'center', color: 'var(--red)' }}
            disabled={busy}
            onClick={() => {
              setError(null);
              setConfirming(true);
            }}
          >
            학생 삭제
          </button>
        )}
      </form>
    </Modal>
  );
}
function ImportRoster({ onClose, onSaved }) {
  const [result, setResult] = useState(null),
    [error, setError] = useState(null),
    [busy, setBusy] = useState(false);
  const input = useRef(),
    lock = useRef(false);
  async function validate(file) {
    if (!file || lock.current) return;
    lock.current = true;
    setBusy(true);
    setError(null);
    setResult(null);
    try {
      const data = new FormData();
      data.append('file', file);
      setResult(await api('/teacher/roster/validate', { method: 'POST', body: data }));
    } catch (err) {
      setError(err);
    } finally {
      lock.current = false;
      setBusy(false);
      if (input.current) input.current.value = '';
    }
  }
  async function commit() {
    if (lock.current || !result) return;
    lock.current = true;
    setBusy(true);
    setError(null);
    try {
      onSaved(
        await api('/teacher/roster/commit', {
          method: 'POST',
          body: { importId: result.importId },
        }),
      );
    } catch (err) {
      setError(err);
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  return (
    <Modal
      title="엑셀 일괄 등록"
      onClose={busy ? undefined : onClose}
      footer={
        <>
          <button className="btn secondary" disabled={busy} onClick={onClose}>
            취소
          </button>
          <button
            className="btn primary"
            disabled={busy || !result || !!result.errors?.length || !result.rows?.length}
            onClick={commit}
          >
            {busy ? '처리 중…' : `${result?.rows?.length || 0}명 등록`}
          </button>
        </>
      }
    >
      <p className="fs13 muted mt8">학번·이름·학년·반·대상 구분을 확인한 뒤 등록해요.</p>
      <button
        className="btn secondary sm mt16"
        disabled={busy}
        onClick={() => download('/teacher/roster/template', 'self-fit-roster.xlsx').catch(setError)}
      >
        <Icon name="download" size={16} />
        명단 양식 다운로드
      </button>
      <input
        ref={input}
        type="file"
        accept=".xlsx"
        hidden
        onChange={e => validate(e.target.files[0])}
      />
      <button
        className="card pad mt16 block"
        style={{ width: '100%', borderStyle: 'dashed', textAlign: 'center' }}
        onClick={() => input.current.click()}
        disabled={busy}
      >
        <Icon name="upload" size={28} />
        <b className="fs15">엑셀 파일 선택</b>
        <p className="fs13 muted">.xlsx · 최대 5MB</p>
      </button>
      {error && <ErrorNotice error={error} />}{' '}
      {result && (
        <>
          <div className={`banner ${result.errors?.length ? 'red' : 'g'} mt16`}>
            {result.errors?.length
              ? `${result.errors.length}개 오류를 수정하고 다시 업로드하세요.`
              : `${result.rows.length}명 등록 준비가 완료됐어요.`}
          </div>
          <div style={{ maxHeight: 240, overflow: 'auto' }} className="mt12">
            {result.errors?.map((item, i) => (
              <p className="rtext fs13" key={i}>
                {item.row}행 · {item.message}
              </p>
            ))}
            <table className="tbl">
              <thead>
                <tr>
                  <th>학번</th>
                  <th>이름</th>
                  <th>학년·반</th>
                  <th>구분</th>
                </tr>
              </thead>
              <tbody>
                {result.rows?.map((item, i) => (
                  <tr key={i}>
                    <td>{item.studentNumber}</td>
                    <td>{item.name}</td>
                    <td>
                      {item.grade}학년 {item.classNumber}반
                    </td>
                    <td>{item.targetType === 'required' ? '필수' : '선택'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </Modal>
  );
}
function ExportDialog({ filters, students, selected = [], onClose }) {
  const challenge = useTeacherChallenge(),
    weekCount = challenge.program?.weeks.length || 0;
  const [scope, setScope] = useState(selected.length ? 'selected' : 'filtered'),
    [week, setWeek] = useState(''),
    [error, setError] = useState(null),
    [busy, setBusy] = useState(false);
  const lock = useRef(false);
  async function run() {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError(null);
    try {
      const params = {
        ...(scope === 'filtered' ? filters : {}),
        ...(scope === 'selected' ? { studentIds: selected.join(',') } : {}),
        week,
        challengeId: challenge.id,
      };
      await download(
        `/teacher/export?${queryFor(params)}`,
        `self-fit-${challenge.program?.year || 'challenge'}.xlsx`,
      );
      onClose();
    } catch (e) {
      setError(e);
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  return (
    <Modal
      title="엑셀 내보내기"
      onClose={busy ? undefined : onClose}
      footer={
        <>
          <button className="btn secondary" disabled={busy} onClick={onClose}>
            취소
          </button>
          <button
            className="btn primary"
            disabled={busy || (scope === 'selected' && !selected.length)}
            onClick={run}
          >
            <Icon name="download" size={18} />
            {busy ? '내보내는 중…' : '엑셀 다운로드'}
          </button>
        </>
      }
    >
      <div className="stack gap16 mt16">
        <Field label="내보낼 학생">
          <Pick
            value={scope}
            options={[
              { value: 'filtered', label: `현재 필터 결과 (${students.length}명)` },
              { value: 'all', label: '전체 학생' },
              ...(selected.length
                ? [{ value: 'selected', label: `선택한 학생 (${selected.length}명)` }]
                : []),
            ]}
            onChange={setScope}
          />
        </Field>
        <Field label="주차">
          <Pick
            value={week}
            options={[
              { value: '', label: `전체 ${weekCount}주` },
              ...Array.from({ length: weekCount }, (_, i) => ({
                value: String(i + 1),
                label: `${i + 1}주차`,
              })),
            ]}
            onChange={setWeek}
          />
        </Field>
        <div className="banner line">
          참여자 요약, 주차별 현황, 날짜별 기록, 덤벨 상세와 적용 필터를 포함해요. 첨부 원본은
          포함하지 않아요.
        </div>
        {error && <ErrorNotice error={error} />}
      </div>
    </Modal>
  );
}
function Roster({ mode }) {
  const challengeScope = useTeacherChallenge();
  const [passwordStudent, setPasswordStudent] = useState(null);
  const [filters, setFilters] = useState({
      search: '',
      grade: '',
      classNumber: '',
      fitnessGrade: '',
      participating: '',
    }),
    [revision, setRevision] = useState(0),
    [selected, setSelected] = useState([]),
    [dialog, setDialog] = useState(null),
    [credentials, setCredentials] = useState(null),
    [error, setError] = useState(null),
    [busy, setBusy] = useState(false);
  const resetLock = useRef(false);
  const all = useResource('/teacher/students?' + challengeScope.query, revision);
  const result = useResource(
    `/teacher/students?${queryFor({ ...filters, challengeId: challengeScope.id })}`,
    revision,
  );
  const students = result.data?.students || [];
  useEffect(
    () => setSelected(old => old.filter(id => students.some(s => s.id === id))),
    [result.data],
  );
  useEffect(() => setSelected([]), [queryFor(filters)]);
  const toggle = id =>
    setSelected(old => (old.includes(id) ? old.filter(x => x !== id) : [...old, id]));
  function saved(data) {
    setDialog(null);
    setRevision(v => v + 1);
    if (data.temporaryPassword)
      setCredentials([{ ...data.user, temporaryPassword: data.temporaryPassword }]);
    if (data.credentials) setCredentials(data.credentials);
  }
  async function reset() {
    if (resetLock.current) return;
    resetLock.current = true;
    setBusy(true);
    setError(null);
    const values = [],
      done = [];
    const targets = [...selected];
    try {
      for (const id of targets) {
        const data = await api(`/teacher/students/${id}/reset-password`, {
          method: 'POST',
          body: {},
        });
        values.push({
          ...students.find(s => s.id === id),
          temporaryPassword: data.temporaryPassword,
        });
        done.push(id);
      }
    } catch (err) {
      setError(
        new Error(
          `${values.length}명 발급 완료. 나머지 학생은 초기화되지 않았어요. ${err.message}`,
        ),
      );
    } finally {
      setDialog(null);
      setSelected(old => old.filter(id => !done.includes(id)));
      if (values.length) {
        setCredentials(values);
        setRevision(v => v + 1);
      }
      resetLock.current = false;
      setBusy(false);
    }
  }
  return (
    <>
      <div className={mode === 'web' ? 'w-title' : 'row'}>
        <div className="grow">
          <h1 className={mode === 'mobile' ? 'page-title' : ''}>
            {mode === 'web' ? '명단 관리' : '명단'}
          </h1>
          {mode === 'web' && (
            <p>
              계정 생성과 챌린지 참여 등록은 따로예요. 참여 여부는 위에서 고른 챌린지 기준이에요.
            </p>
          )}
        </div>
        <div className="row gap8">
          {mode === 'web' && (
            <button className="btn secondary" onClick={() => setDialog('import')}>
              <Icon name="upload" size={18} />
              엑셀 일괄 등록
            </button>
          )}
          <button
            className={`btn primary ${mode === 'mobile' ? 'sm' : ''}`}
            onClick={() => setDialog('add')}
          >
            <Icon name="plus" size={18} />
            {mode === 'web' ? '학생 추가' : '추가'}
          </button>
        </div>
      </div>
      <FilterBar {...{ filters, setFilters, mode }} students={all.data?.students || []} roster />
      {selected.length > 0 && (
        <div className="banner line mt16" style={{ padding: '10px 16px' }}>
          <Icon name="check" />
          <b>{selected.length}명 선택됨</b>
          <button
            className="btn secondary sm"
            style={{ marginLeft: 'auto' }}
            onClick={() => setDialog('export')}
          >
            <Icon name="download" size={16} />
            엑셀 내보내기
          </button>
          <button className="btn secondary sm" onClick={() => setDialog('reset')}>
            <Icon name="lock" size={16} />
            비밀번호 초기화
          </button>
        </div>
      )}
      {error && <ErrorNotice error={error} />}{' '}
      {result.loading ? (
        <Loading />
      ) : result.error ? (
        <ErrorNotice error={result.error} retry={result.refresh} />
      ) : !students.length ? (
        <div className="card mt16">
          <Empty
            title={
              all.data?.students.length ? '조건에 맞는 학생이 없어요.' : '등록된 학생이 없어요.'
            }
          >
            {all.data?.students.length
              ? '검색어나 필터를 바꿔 보세요.'
              : '학생 추가 또는 엑셀 일괄 등록으로 명단을 준비하세요.'}
          </Empty>
        </div>
      ) : mode === 'web' ? (
        <div className="tbl-wrap mt12">
          <table className="tbl">
            <thead>
              <tr>
                <th style={{ width: 40 }}>
                  <button
                    aria-label="현재 명단 전체 선택"
                    className={`cbx ${selected.length === students.length ? 'on' : ''}`}
                    onClick={() =>
                      setSelected(
                        selected.length === students.length ? [] : students.map(s => s.id),
                      )
                    }
                  >
                    {selected.length === students.length && <Icon name="check" />}
                  </button>
                </th>
                <th>이름</th>
                <th>학번</th>
                <th>학년 · 반</th>
                <th>체력등급</th>
                <th>참여</th>
                <th>비밀번호</th>
                <th>최근 로그인</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {students.map(student => (
                <tr key={student.id} className={selected.includes(student.id) ? 'sel' : ''}>
                  <td>
                    <button
                      className={`cbx ${selected.includes(student.id) ? 'on' : ''}`}
                      aria-label={`${student.name} 선택`}
                      onClick={() => toggle(student.id)}
                    >
                      {selected.includes(student.id) && <Icon name="check" />}
                    </button>
                  </td>
                  <td className="who">
                    <button onClick={() => navigate(`/${mode}/admin/students/${student.id}`)}>
                      <b>{student.name}</b>
                    </button>
                  </td>
                  <td className="num-font">{student.studentNumber}</td>
                  <td>
                    {student.grade}학년 {student.classNumber}반
                  </td>
                  <td>
                    <FitnessGradeChip student={student} />
                  </td>
                  <td>
                    <span className={`chip ${student.participating ? 'g' : ''}`}>
                      {student.participating ? '참여' : '미참여'}
                    </span>
                  </td>
                  <td>
                    <div className="stack gap8">
                      <PasswordState student={student} />
                      <button
                        className="btn ghost sm"
                        aria-label={`${student.name} 비밀번호 관리`}
                        onClick={() => setPasswordStudent(student)}
                      >
                        비밀번호 관리
                      </button>
                    </div>
                  </td>
                  <td className="muted fs13">{time(student.lastLoginAt)}</td>
                  <td className="r">
                    <button
                      className="btn ghost sm"
                      aria-label={`${student.name} 정보 수정`}
                      onClick={() => setDialog(student)}
                    >
                      <Icon name="more" size={18} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="pager">
            <span>{students.length}명</span>
          </div>
        </div>
      ) : (
        <div className="list mt16">
          {students.map(student => (
            <button
              className="li link"
              style={{ width: '100%', textAlign: 'left' }}
              key={student.id}
              onClick={() => navigate(`/${mode}/admin/students/${student.id}`)}
            >
              <div className="avatar gray" style={{ width: 40, height: 40 }}>
                {student.name[0]}
              </div>
              <div className="grow">
                <div className="k fs15">{student.name}</div>
                <div className="sub">
                  {student.studentNumber} · {student.grade}학년 {student.classNumber}반
                </div>
                <div className="mt4">
                  <PasswordState student={student} />
                </div>
              </div>
              <FitnessGradeChip student={student} />
              <Icon name="chevron" size={18} />
            </button>
          ))}
        </div>
      )}
      {mode === 'mobile' && (
        <div className="help mt16" style={{ justifyContent: 'center' }}>
          엑셀 일괄 등록은 PC에서 할 수 있어요.
        </div>
      )}
      {(dialog === 'add' || (typeof dialog === 'object' && dialog)) && (
        <StudentForm
          student={dialog === 'add' ? null : dialog}
          onClose={() => setDialog(null)}
          onSaved={saved}
          onDeleted={removed => {
            setDialog(null);
            setSelected(old => old.filter(id => id !== removed.id));
            setRevision(v => v + 1);
          }}
        />
      )}{' '}
      {dialog === 'import' && <ImportRoster onClose={() => setDialog(null)} onSaved={saved} />}{' '}
      {dialog === 'export' && (
        <ExportDialog {...{ filters, students, selected }} onClose={() => setDialog(null)} />
      )}{' '}
      {dialog === 'reset' && (
        <Modal
          title="비밀번호를 초기화할까요?"
          onClose={busy ? undefined : () => setDialog(null)}
          footer={
            <>
              <button className="btn secondary" disabled={busy} onClick={() => setDialog(null)}>
                취소
              </button>
              <button className="btn primary" disabled={busy} onClick={reset}>
                {busy ? '발급 중…' : '임시 비밀번호 발급'}
              </button>
            </>
          }
        >
          <p className="fs14 t2 mt12">
            선택한 {selected.length}명의 기존 비밀번호를 사용할 수 없게 되고, 로그인된 세션이
            종료돼요.
          </p>
        </Modal>
      )}
      {credentials && (
        <Credentials items={credentials} error={error} onClose={() => setCredentials(null)} />
      )}{' '}
      {passwordStudent && (
        <StudentPasswords
          key={passwordStudent.id}
          student={passwordStudent}
          onClose={() => {
            setPasswordStudent(null);
            setRevision(v => v + 1);
          }}
        />
      )}
    </>
  );
}
function Grass({ students, program, onRecord, mode, selected, corrections = [] }) {
  const weeks = program.weeks,
    mobile = mode === 'mobile';
  const fixed = mobile ? { minWidth: 112, maxWidth: 112 } : {};
  function cell(record, week, date) {
    let cls = '';
    let style = {};
    if (week.deferred) cls = 'plan';
    else if (date > program.today) cls = 'plan';
    else if (!hasValue(record) || (isDumbbell(week) && !dumbbellSummary(week, record.value).hasAny))
      cls = 'empty';
    else if (
      (isDumbbell(week) && dumbbellSummary(week, record.value).zero) ||
      record.value === false ||
      (record.value === 0 && week.inputType !== 'walking')
    )
      cls = 'zero';
    else {
      const ratio = isDumbbell(week)
        ? dumbbellSummary(week, record.value).progress
        : typeof record.value === 'boolean'
          ? 1
          : week.inputType === 'walking'
            ? (record.value + 1) / 6
            : Math.min(1, record.value / (week.dailyTarget || week.weeklyTarget / 5));
      style.background = `color-mix(in oklab, ${week.color} ${Math.round(20 + 80 * ratio)}%, white)`;
    }
    return { cls, style };
  }
  return (
    <div
      className={`grass-card ${mobile ? '' : 'mt16'}`}
      style={mobile ? { borderRadius: 20 } : undefined}
    >
      <div className="grass-scroll">
        <table className="grass">
          <thead>
            <tr>
              <th
                className="stick"
                rowSpan="2"
                style={{
                  textAlign: 'left',
                  padding: '0 16px',
                  fontSize: 12,
                  color: 'var(--t3)',
                  borderBottom: '1px solid var(--line)',
                  fontWeight: 700,
                  ...fixed,
                }}
              >
                학생 {students.length}명
              </th>
              {weeks.map(week => (
                <Fragment key={week.week}>
                  <th className="wk-th" colSpan={datesFor(week).length + 1}>
                    <div className="wn">
                      <i style={{ background: week.color }} />
                      {week.week}주차
                    </div>
                    <div className="wx">{week.title}</div>
                  </th>
                  {restAfter(weeks, weeks.indexOf(week)) && (
                    <th className="rest-th" rowSpan="2">
                      쉬는 기간
                    </th>
                  )}
                </Fragment>
              ))}
              {!mobile && (
                <th className="score-c" rowSpan="2">
                  완료
                </th>
              )}
            </tr>
            <tr>
              {weeks.map(week => (
                <Fragment key={week.week}>
                  {datesFor(week).map((date, i) => (
                    <th
                      key={date}
                      className={`d-th ${i === 0 ? 'first' : ''} ${i >= 5 ? 'we' : ''} ${date === program.today ? 'today' : ''}`}
                    >
                      <span>
                        {i === 0 || date === program.today
                          ? shortDate(date)
                          : dayNames[new Date(`${date}T00:00:00Z`).getUTCDay()]}
                      </span>
                    </th>
                  ))}
                  <th className="d-th wd">주</th>
                </Fragment>
              ))}
            </tr>
          </thead>
          <tbody>
            {students.map(student => (
              <tr key={student.id} className={selected?.student.id === student.id ? 'on' : ''}>
                <td className="stick" style={fixed}>
                  <button
                    className="who-c"
                    style={{ width: '100%', ...(mobile ? { padding: '0 12px' } : {}) }}
                    onClick={() => navigate(`/${mode}/admin/students/${student.id}`)}
                  >
                    <b>{student.name}</b>
                    <span>{student.studentNumber}</span>
                    {!mobile && <TargetChip student={student} />}
                  </button>
                </td>
                {weeks.map(week => (
                  <Fragment key={week.week}>
                    {datesFor(week).map((date, i) => {
                      const record = student.records.find(r => r.date === date);
                      const { cls, style } = cell(record, week, date);
                      const text = `${date} · ${week.title} · ${week.deferred ? '판정 보류' : date > program.today ? '예정' : isDumbbell(week) ? dumbbellValueText(week, record?.value).replaceAll('\n', ' · ') : valueLabel(week, record?.value)}`;
                      const active = selected?.student.id === student.id && selected.date === date;
                      const pending = corrections.some(
                        c => (c.student?.id || c.user?.id) === student.id && c.date === date,
                      );
                      return (
                        <td className={`cell ${i === 0 ? 'first' : ''}`} key={date}>
                          <button
                            className={`sq ${cls} ${active ? 'sel' : ''} ${pending ? 'fix' : ''}`}
                            style={{ ...style, padding: 0, display: 'block' }}
                            aria-pressed={active}
                            title={text}
                            aria-label={`${student.name} ${text}`}
                            onClick={() => onRecord({ student, week, date, record })}
                          />
                        </td>
                      );
                    })}
                    <td className="wk-c">
                      {student.summary.weeks.find(s => s.week === week.week)?.complete === true ? (
                        <span className="ok">
                          <Icon name="check" />
                        </span>
                      ) : !week.deferred && week.endDate < program.today ? (
                        <span className="no" style={{ display: 'block' }} />
                      ) : null}
                    </td>
                    {restAfter(weeks, weeks.indexOf(week)) && <td className="rest-td" />}
                  </Fragment>
                ))}
                {!mobile && (
                  <td className="score-c">
                    {student.summary.completedWeeks}
                    <small> / {weeks.length}</small>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="grass-foot">
        {!mobile && (
          <span className="lg">
            <span className="ramp">
              {[30, 51, 71, 92, 100].map(n => (
                <i key={n} style={{ background: `color-mix(in oklab, #D9486A ${n}%, white)` }} />
              ))}
            </span>
            기록량 · 달성 정도
          </span>
        )}
        <span className="lg">
          <i className="sq empty" style={{ padding: 0, display: 'block' }} />
          미입력
        </span>
        <span className="lg">
          <i className="sq zero" />0 · 미충족
        </span>
        <span className="lg">
          <i className="sq plan" />
          예정 · 판정 보류
        </span>
        <span className="lg">
          <Icon name="check" size={14} />
          주간 완료
        </span>
        <span className="lg">
          <i className="sq empty fix" style={{ padding: 0, display: 'block' }} />
          정정 대기
        </span>
        {!mobile && (
          <span className="muted" style={{ marginLeft: 'auto' }}>
            주차마다 기본색이 달라요 · 진하기는 같은 주 안에서만 비교해요
          </span>
        )}
      </div>
    </div>
  );
}
function RecordDetail({ selected, onClose }) {
  // The cell belongs to the challenge selected when it was opened: read that challenge only, and close on a switch.
  const scope = useTeacherChallenge(),
    opened = useRef({ id: scope.id, query: scope.query }).current;
  useEffect(() => {
    if (scope.id !== opened.id) onClose();
  }, [scope.id, opened, onClose]);
  const { student, week, date } = selected;
  const result = useResource(`/teacher/students/${encodeURIComponent(student.id)}?${opened.query}`);
  const record = result.data?.records.find(r => r.date === date) ?? selected.record;
  return (
    <Modal
      title={`${shortDate(date)} ${dayNames[new Date(`${date}T00:00:00Z`).getUTCDay()]} · ${week.week}주차 ${week.title}`}
      onClose={onClose}
    >
      {result.error && <ErrorNotice error={result.error} retry={result.refresh} />}
      <div className="row gap8 mt12">
        <b>{student.name}</b>
        <span className="muted fs13">{student.studentNumber}</span>
        <TargetChip student={student} />
      </div>
      <div className="kv mt16">
        <div>
          <span>실제 기록</span>
          <b>{week.deferred ? '판정 보류' : valueLabel(week, record?.value)}</b>
        </div>
        <div>
          <span>기록한 날짜</span>
          <b>{date}</b>
        </div>
        <div>
          <span>마지막 수정</span>
          <b>{time(record?.updatedAt)}</b>
        </div>
      </div>
      {isDumbbell(week) && (
        <div className="mt20">
          <DumbbellDetails week={week} value={record?.value} />
        </div>
      )}
      <div className="mt20">
        <b className="fs14">첨부 {record?.attachments?.length || 0}</b>
        <div className="row gap8 mt12" style={{ flexWrap: 'wrap' }}>
          {record?.attachments?.map(file =>
            file.kind === 'video' ? (
              <video
                key={file.id}
                src={file.url}
                controls
                preload="metadata"
                style={{ width: '100%', maxHeight: 250, borderRadius: 14 }}
              />
            ) : (
              <a key={file.id} href={file.url} target="_blank" rel="noreferrer">
                <img
                  src={file.url}
                  alt={file.name}
                  style={{ width: 96, height: 96, objectFit: 'cover', borderRadius: 14 }}
                />
              </a>
            ),
          )}
        </div>
        {!record?.attachments?.length && (
          <p className="fs13 muted mt8">첨부한 사진·영상이 없어요.</p>
        )}
      </div>
      {record?.history?.length > 0 && (
        <div className="mt20">
          <b className="fs14">수정 이력</b>
          {record.history.map((h, i) => (
            <div className="li" key={h.id || i}>
              <div className="grow">
                {isDumbbell(week) ? (
                  <div className="row gap8" style={{ alignItems: 'flex-start' }}>
                    <span className="dumbbell-value-detail muted">
                      {dumbbellValueText(week, h.beforeValue)}
                    </span>
                    <Icon name="chevron" size={16} />
                    <span className="dumbbell-value-detail">
                      {dumbbellValueText(week, h.afterValue)}
                    </span>
                  </div>
                ) : (
                  <span>
                    {valueLabel(week, h.beforeValue)} → {valueLabel(week, h.afterValue)}
                  </span>
                )}
                <p className="sub">
                  {time(h.createdAt)} ·{' '}
                  {h.reason || (h.source === 'correction' ? '정정 승인' : '기록 수정')}
                </p>
              </div>
            </div>
          ))}
        </div>
      )}
    </Modal>
  );
}
function Overview({ mode }) {
  const [filters, setFilters] = useState({
      search: '',
      grade: '',
      classNumber: '',
      targetType: '',
      achievement: '',
    }),
    [table, setTable] = useState(false),
    [selected, setSelected] = useState(null),
    [exporting, setExporting] = useState(false),
    [filterOpen, setFilterOpen] = useState(false);
  const scope = useTeacherChallenge();
  const result = useResource(
      '/teacher/overview?' + queryFor({ ...filters, challengeId: scope.id }),
    ),
    all = useResource('/teacher/students'),
    corrections = useResource('/teacher/corrections?status=pending&' + scope.query);
  const students = result.data?.students || [],
    program = result.data?.program,
    participants = students.filter(s => s.participating),
    current = program?.weeks.find(w => program.today >= w.startDate && program.today <= w.endDate),
    required = participants.filter(s => s.targetType === 'required').length;
  const pendingVerdict = current
      ? current.deferred
      : participants.some(s => s.summary.complete === null),
    completed = pendingVerdict
      ? '—'
      : participants.filter(s =>
          current
            ? s.summary.weeks.find(w => w.week === current.week)?.complete === true
            : s.summary.complete === true,
        ).length;
  const missing =
    current && !current.deferred
      ? participants.filter(s => !s.records.some(r => r.date === program.today && hasValue(r)))
          .length
      : '—';
  const mobile = mode === 'mobile',
    statusLabel =
      program?.status === 'ended'
        ? '챌린지 종료'
        : current
          ? current.week + '주차 · ' + current.title
          : program?.status === 'rest'
            ? '쉬는 기간'
            : '시작 전';
  const content = result.loading ? (
    <Loading />
  ) : result.error ? (
    <ErrorNotice error={result.error} retry={result.refresh} />
  ) : !participants.length ? (
    <div className="card mt16">
      <Empty title="표시할 참여 학생이 없어요.">
        학생 명단과 참여 여부, 검색 조건을 확인하세요.
      </Empty>
    </div>
  ) : table ? (
    <div className="tbl-wrap mt16" style={{ overflowX: 'auto' }}>
      <table className="tbl">
        <thead>
          <tr>
            <th>학생</th>
            {program.weeks.map(w => (
              <th key={w.week}>{w.week}주차</th>
            ))}
            <th>완료</th>
          </tr>
        </thead>
        <tbody>
          {participants.map(s => (
            <tr key={s.id}>
              <td>
                <button onClick={() => navigate('/' + mode + '/admin/students/' + s.id)}>
                  {s.name}
                  <p className="muted fs12">{s.studentNumber}</p>
                </button>
              </td>
              {s.summary.weeks.map(w => (
                <td key={w.week}>
                  <StateChip summary={w} />
                </td>
              ))}
              <td>
                {s.summary.completedWeeks}/{program.weeks.length}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  ) : (
    <Grass
      students={participants}
      {...{ program, mode, selected }}
      corrections={corrections.data?.corrections || []}
      onRecord={setSelected}
    />
  );
  return (
    <>
      {mobile ? (
        <>
          <div className="page" style={{ paddingBottom: 16 }}>
            <div className="row">
              <div className="page-title grow">참여 현황</div>
              <span className="chip g lg">{statusLabel}</span>
            </div>
            <div className="row gap8 mt16" style={{ overflowX: 'auto', scrollbarWidth: 'none' }}>
              {[
                ['참여자', participants.length, '명'],
                [current ? '주간 완료' : '전체 완료', completed, ''],
                ['오늘 미입력', missing, ''],
              ].map(([label, value, unit], i) => (
                <div
                  className="card"
                  key={label}
                  style={{ padding: '12px 14px', flex: 1, minWidth: 96 }}
                >
                  <div className="fs12 muted fw7">{label}</div>
                  <div className={'fw8 fs18 num-font ' + (i === 1 ? 'gtext' : '')}>
                    {value}
                    <span className="fs12 muted">{unit}</span>
                  </div>
                </div>
              ))}
            </div>
            <div className="row gap8 mt16">
              <label className="search" style={{ width: 'auto', flex: 1, minWidth: 0 }}>
                <Icon name="search" size={18} />
                <input
                  aria-label="이름 또는 학번 검색"
                  placeholder="이름 또는 학번"
                  value={filters.search}
                  onChange={e => setFilters(old => ({ ...old, search: e.target.value }))}
                />
              </label>
              <button
                className="icon-btn bd"
                style={{ width: 44, height: 44 }}
                aria-label="필터"
                onClick={() => setFilterOpen(true)}
              >
                <svg
                  className="i s22"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                >
                  <path d="M4 7h16M7 12h10M10 17h4" />
                </svg>
              </button>
            </div>
          </div>
          <div style={{ padding: '0 16px 24px' }}>{content}</div>
        </>
      ) : (
        <>
          <div className="w-title">
            <div>
              <h1>참여 현황</h1>
              <p>
                칸을 누르면 그날의 실제 기록과 첨부를 볼 수 있어요.{' '}
                {program?.status === 'ended' ? '챌린지 종료.' : ''}
              </p>
            </div>
            <button className="btn secondary" onClick={() => setExporting(true)}>
              <Icon name="download" size={18} />
              엑셀 내보내기
            </button>
          </div>
          {program && (
            <div className="mt24">
              <div className="stats">
                <div className="stat">
                  <div className="l">참여자</div>
                  <div className="v">
                    {participants.length}
                    <small>명</small>
                  </div>
                  <div className="d">
                    필수 {required} · 선택 {participants.length - required}
                  </div>
                </div>
                <div className="stat">
                  <div className="l">{current ? current.week + '주차 완료' : '전체 완료'}</div>
                  <div className="v g">
                    {completed}
                    <small>/ {participants.length}</small>
                  </div>
                  <div className="d">
                    {pendingVerdict
                      ? '완료 기준 확정 대기'
                      : participants.length
                        ? ((completed / participants.length) * 100).toFixed(1) + '%'
                        : '참여 학생 기준'}
                  </div>
                </div>
                <div className="stat">
                  <div className="l">오늘 미입력</div>
                  <div className="v">{missing}</div>
                  <div className="d">
                    {current ? shortDate(program.today) + ' 기준' : '오늘은 활동일이 아니에요'}
                  </div>
                </div>
                <div className="stat">
                  <div className="l">정정 대기</div>
                  <div className="v rtext">
                    {corrections.data?.corrections.length ?? '—'}
                    <small>건</small>
                  </div>
                </div>
              </div>
            </div>
          )}
          <FilterBar {...{ filters, setFilters, mode }} students={all.data?.students || []}>
            <div className="grow" />
            <div className="seg">
              <button className={!table ? 'on' : ''} onClick={() => setTable(false)}>
                <Icon name="grid" size={16} />
                잔디
              </button>
              <button className={table ? 'on' : ''} onClick={() => setTable(true)}>
                <svg
                  className="i s16"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                >
                  <path d="M9 7h11M9 12h11M9 17h11" />
                  <circle cx="4.8" cy="7" r=".9" />
                  <circle cx="4.8" cy="12" r=".9" />
                  <circle cx="4.8" cy="17" r=".9" />
                </svg>
                주차 표
              </button>
            </div>
          </FilterBar>
          {content}
        </>
      )}
      {all.error && <ErrorNotice error={all.error} retry={all.refresh} />}{' '}
      {corrections.error && <ErrorNotice error={corrections.error} retry={corrections.refresh} />}
      {selected && <RecordDetail selected={selected} onClose={() => setSelected(null)} />}{' '}
      {exporting && (
        <ExportDialog
          filters={{ ...filters, participating: 'true' }}
          students={participants}
          onClose={() => setExporting(false)}
        />
      )}
      {filterOpen && (
        <MobileFilters
          {...{ filters, setFilters }}
          students={all.data?.students || []}
          onClose={() => setFilterOpen(false)}
        />
      )}
    </>
  );
}
function StudentDetail({ mode, id }) {
  const [revision, setRevision] = useState(0),
    [weekNumber, setWeekNumber] = useState(1),
    [dialog, setDialog] = useState(null),
    [credentials, setCredentials] = useState(null),
    [selected, setSelected] = useState(null),
    [error, setError] = useState(null),
    [busy, setBusy] = useState(false);
  const scope = useTeacherChallenge(),
    program = { data: scope.program, loading: false, error: null, refresh: scope.refresh };
  const result = useResource(
      '/teacher/students/' + encodeURIComponent(id) + '?' + scope.query,
      revision,
    ),
    resetLock = useRef(false),
    location = useLocation(),
    requestedDate = new URLSearchParams(location.split('?')[1] || '').get('date'),
    mobile = mode === 'mobile';
  useEffect(() => {
    if (!requestedDate || !result.data || !program.data) return;
    const week = program.data.weeks.find(
      w => requestedDate >= w.startDate && requestedDate <= w.endDate,
    );
    if (!week || !datesFor(week).includes(requestedDate)) return;
    setWeekNumber(week.week);
    setSelected({
      student: result.data.user,
      week,
      date: requestedDate,
      record: result.data.records.find(r => r.date === requestedDate),
    });
  }, [requestedDate, result.data, program.data]);
  if (result.loading || program.loading) return <Loading />;
  if (result.error || program.error)
    return (
      <ErrorNotice
        error={result.error || program.error}
        retry={() => {
          result.refresh();
          program.refresh();
        }}
      />
    );
  const { user: student, records, summary, corrections = [], fitnessHistory = [] } = result.data,
    weeks = program.data.weeks,
    week = weeks.find(w => w.week === weekNumber),
    weekSummary = summary.weeks.find(w => w.week === weekNumber);
  const recorded = records.filter(hasValue).length,
    elapsed = program.data.activityDates.filter(d => d <= program.data.today).length,
    makeup = summary.weeks.reduce((sum, w) => sum + (w.makeupDays || 0), 0);
  async function reset() {
    if (resetLock.current) return;
    resetLock.current = true;
    setBusy(true);
    setError(null);
    try {
      const data = await api('/teacher/students/' + encodeURIComponent(id) + '/reset-password', {
        method: 'POST',
        body: {},
      });
      setCredentials([{ ...student, temporaryPassword: data.temporaryPassword }]);
      setDialog(null);
    } catch (e) {
      setError(e);
    } finally {
      resetLock.current = false;
      setBusy(false);
    }
  }
  const pickDate = date => {
    setDialog(null);
    setSelected({ student, week, date, record: records.find(r => r.date === date) });
  };
  const weekLabel = w => {
    const s = summary.weeks.find(x => x.week === w.week);
    if (w.deferred) return '세부 기준 확정 대기';
    if (w.startDate > program.data.today) return shortDate(w.startDate) + '부터';
    if (isDumbbell(w)) return '완료 ' + fmt(s.total) + ' / ' + fmt(w.weeklyTarget) + '일';
    return s.makeupDays !== null
      ? '평일 ' + s.weekdayAchieved + '일 + 보충 ' + s.makeupDays + '일'
      : fmt(s.total) + ' / ' + fmt(w.weeklyTarget) + w.unit;
  };
  const days = (
    <div className="card pad mt12">
      <div className="days">
        {datesFor(week).map((date, i) => {
          const r = records.find(r => r.date === date),
            cls =
              week.deferred || date > program.data.today
                ? 'future'
                : hasValue(r)
                  ? dailyAchieved(week, r.value)
                    ? 'done'
                    : 'miss'
                  : i >= 5
                    ? 'we'
                    : 'none';
          return (
            <div className={'day ' + (i >= 5 ? 'we-l' : '')} key={date}>
              <button className={'c ' + cls} onClick={() => pickDate(date)}>
                {Number(date.slice(-2))}
              </button>
              {dayNames[new Date(date + 'T00:00:00Z').getUTCDay()]}
            </div>
          );
        })}
      </div>
      <div className="list mt16" style={{ border: 0 }}>
        {datesFor(week).map(date => {
          const record = records.find(r => r.date === date),
            pending = corrections.some(c => c.date === date && c.status === 'pending');
          return (
            <button
              key={date}
              className="li"
              style={{ padding: '12px 0', width: '100%', textAlign: 'left' }}
              onClick={() => pickDate(date)}
            >
              <div className="k fs14 grow">
                {shortDate(date)} {dayNames[new Date(date + 'T00:00:00Z').getUTCDay()]}
              </div>
              {pending && <span className="chip warn">정정 대기</span>}
              {week.deferred ? (
                <span className="chip warn">판정 보류</span>
              ) : date > program.data.today ? (
                <span className="chip line">예정</span>
              ) : hasValue(record) ? (
                <b className="num-font">{valueLabel(week, record.value)}</b>
              ) : (
                <span className="chip">미입력</span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
  return (
    <>
      {!mobile && (
        <button className="row gap8 fs13 fw7 muted" onClick={() => navigate('/' + mode + '/admin')}>
          <Icon name="back" size={16} />
          참여 현황
        </button>
      )}
      <div
        className={mobile ? 'card pad' : 'card pad-lg mt16'}
        style={{ display: 'flex', gap: mobile ? 14 : 18, alignItems: 'center' }}
      >
        <div className="avatar lg">{student.name[0]}</div>
        <div className="grow">
          <div className="fw8" style={{ fontSize: mobile ? 20 : 24, letterSpacing: '-0.03em' }}>
            {student.name}
            {!mobile && <span className="fs15 muted fw7"> {student.studentNumber}</span>}
          </div>
          <div className={mobile ? 'fs13 muted mt4' : 'fs14 muted mt4'}>
            {mobile && student.studentNumber + ' · '}
            {student.grade}학년 {student.classNumber}반
            {!mobile && ' · 체력 ' + fitnessGradeLabel(student.fitnessGrade)}
            {!mobile && student.createdAt && ' · 계정 생성 ' + shortDate(student.createdAt)}
          </div>
        </div>
        {mobile ? (
          <FitnessGradeChip student={student} />
        ) : (
          <>
            <button className="btn secondary" onClick={() => setDialog('password')}>
              <Icon name="lock" size={18} />
              비밀번호 관리
            </button>
            <button className="btn secondary" onClick={() => setDialog('edit')}>
              <Icon name="edit" size={18} />
              정보 수정
            </button>
          </>
        )}
      </div>
      <div className="row gap8 mt12">
        <span className="fs13 muted">비밀번호</span>
        <PasswordState student={student} />
      </div>
      <FitnessHistory student={student} history={fitnessHistory} />
      {mobile ? (
        <div className="card pad mt12">
          <div className="row">
            {[
              ['완료', summary.completedWeeks, ` / ${weeks.length}주`],
              ['기록한 날', recorded, ' / ' + elapsed + '일'],
              ['주말 보충', makeup, '일'],
            ].map(([label, value, unit], i) => (
              <div className="grow" key={label}>
                <div className="fs12 muted fw7">{label}</div>
                <div
                  className={'fw8 num-font ' + (i === 0 ? 'gtext' : '')}
                  style={{ fontSize: 30 }}
                >
                  {value}
                  <span className="fs14 muted fw7">{unit}</span>
                </div>
              </div>
            ))}
          </div>
          <div className="wkbar">
            {summary.weeks.map(w => (
              <i
                key={w.week}
                className={
                  w.complete === true
                    ? 'd'
                    : weeks[w.week - 1].endDate < program.data.today && !weeks[w.week - 1].deferred
                      ? 'x'
                      : ''
                }
              />
            ))}
          </div>
        </div>
      ) : (
        <div className="mt16">
          <div className="stats">
            <div className="stat">
              <div className="l">완료</div>
              <div className="v g">
                {summary.completedWeeks}
                <small>/ {weeks.length}주</small>
              </div>
            </div>
            <div className="stat">
              <div className="l">기록한 날</div>
              <div className="v">
                {recorded}
                <small>/ {elapsed}일</small>
              </div>
            </div>
            <div className="stat">
              <div className="l">주말 보충</div>
              <div className="v">
                {makeup}
                <small>일</small>
              </div>
            </div>
            <div className="stat">
              <div className="l">정정</div>
              <div className="v">
                대기 {corrections.filter(c => c.status === 'pending').length} · 승인{' '}
                {corrections.filter(c => c.status === 'approved').length}
              </div>
              <div className="d">
                반려 {corrections.filter(c => c.status === 'rejected').length}
              </div>
            </div>
          </div>
        </div>
      )}
      {error && <ErrorNotice error={error} />}
      <div
        className={mobile ? 'mt24' : 'w-grid mt24'}
        style={mobile ? undefined : { gridTemplateColumns: 'minmax(0,1fr) 380px' }}
      >
        <div>
          <div className="sec-t">{mobile ? '주차별' : '주차별 현황'}</div>
          {mobile ? (
            <div className="list mt12">
              {weeks.map(w => {
                const s = summary.weeks.find(x => x.week === w.week);
                return (
                  <button
                    className="li link"
                    style={{ width: '100%', textAlign: 'left' }}
                    key={w.week}
                    onClick={() => {
                      setWeekNumber(w.week);
                      setDialog('week');
                    }}
                  >
                    <div
                      className={'ico-wrap ' + (s.complete === true ? 'g' : '')}
                      style={{ width: 36, height: 36, borderRadius: 12 }}
                    >
                      <Icon name={s.complete === true ? 'check' : 'calendar'} />
                    </div>
                    <div className="grow">
                      <div className="k fs14">
                        {w.week}주차 · {w.title}
                      </div>
                      <div className="sub">{weekLabel(w)}</div>
                    </div>
                    {w.startDate > program.data.today ? (
                      <span className="chip line">예정</span>
                    ) : (
                      <StateChip summary={s} />
                    )}
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="tbl-wrap mt12">
              <table className="tbl">
                <thead>
                  <tr>
                    <th>주차</th>
                    <th>목표</th>
                    <th>평일</th>
                    <th>주말</th>
                    <th>합계</th>
                    <th>결과</th>
                  </tr>
                </thead>
                <tbody>
                  {weeks.map(w => {
                    const s = summary.weeks.find(x => x.week === w.week),
                      future = w.startDate > program.data.today;
                    return (
                      <tr
                        key={w.week}
                        className={weekNumber === w.week ? 'sel' : ''}
                        tabIndex={0}
                        onClick={() => setWeekNumber(w.week)}
                        onKeyDown={e => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            setWeekNumber(w.week);
                          }
                        }}
                        style={{ cursor: 'pointer' }}
                      >
                        <td>
                          <div className="row gap8">
                            <i
                              style={{
                                width: 9,
                                height: 9,
                                borderRadius: 3,
                                background: w.color,
                                display: 'inline-block',
                              }}
                            />
                            <b className={future ? 'muted' : ''}>
                              {w.week}주차 · {w.title}
                            </b>
                          </div>
                        </td>
                        <td className="muted">
                          <Goal week={w} />
                        </td>
                        <td className="num-font">
                          {s.weekdayTotal === null || future ? '—' : fmt(s.weekdayTotal) + w.unit}
                        </td>
                        <td className="num-font">
                          {s.weekendTotal === null || future
                            ? '—'
                            : s.makeupDays !== null
                              ? '보충 ' + s.makeupDays + '일'
                              : fmt(s.weekendTotal) + w.unit}
                        </td>
                        <td className="num-font fw7">
                          {s.total === null || future
                            ? '—'
                            : fmt(s.total) + ' / ' + fmt(w.weeklyTarget) + w.unit}
                        </td>
                        <td>
                          {future ? (
                            <span className="chip line">예정</span>
                          ) : (
                            <StateChip summary={s} />
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
        {!mobile && (
          <div className="sticky">
            <div className="sec-t">{weekNumber}주차 날짜별</div>
            {days}
          </div>
        )}
      </div>
      {mobile && (
        <div className="row gap8 mt16">
          <button className="btn secondary grow" onClick={() => setDialog('edit')}>
            정보 수정
          </button>
          <button className="btn secondary grow" onClick={() => setDialog('password')}>
            비밀번호 관리
          </button>
        </div>
      )}
      {dialog === 'password' && (
        <StudentPasswords
          key={student.id}
          student={student}
          onClose={() => {
            setDialog(null);
            setRevision(v => v + 1);
          }}
        />
      )}
      {dialog === 'week' && (
        <Modal title={weekNumber + '주차 · ' + week.title} onClose={() => setDialog(null)}>
          {days}
        </Modal>
      )}
      {dialog === 'edit' && (
        <StudentForm
          student={student}
          onClose={() => setDialog(null)}
          onSaved={() => {
            setDialog(null);
            setRevision(v => v + 1);
          }}
          onDeleted={() => navigate('/' + mode + '/admin/students')}
        />
      )}
      {dialog === 'reset' && (
        <Modal
          title="비밀번호를 초기화할까요?"
          onClose={busy ? undefined : () => setDialog(null)}
          footer={
            <>
              <button className="btn secondary" disabled={busy} onClick={() => setDialog(null)}>
                취소
              </button>
              <button className="btn primary" disabled={busy} onClick={reset}>
                {busy ? '발급 중…' : '임시 비밀번호 발급'}
              </button>
            </>
          }
        >
          <p className="fs14 t2 mt12">
            {student.name} 학생에게 새 임시 비밀번호를 발급해요. 기존 로그인은 종료돼요.
          </p>
          {error && <ErrorNotice error={error} />}
        </Modal>
      )}
      {credentials && <Credentials items={credentials} onClose={() => setCredentials(null)} />}{' '}
      {selected && <RecordDetail selected={selected} onClose={() => setSelected(null)} />}
    </>
  );
}
function CorrectionPanel({ item, week, mode, busy, archived, onApprove, onReject }) {
  const student = item.student || item.user || {},
    mobile = mode === 'mobile',
    preview = item.preview;
  return (
    <div className={mobile ? '' : 'card pad-lg'}>
      <div className="row gap8">
        <span
          className={
            'chip lg ' +
            (item.status === 'pending' ? 'warn' : item.status === 'approved' ? 'g' : 'red')
          }
        >
          {item.status === 'pending' ? '대기 중' : item.status === 'approved' ? '승인' : '반려'}
        </span>
        <span className="fs13 muted">{time(item.createdAt)} 요청</span>
      </div>
      <div className="fw8 mt16" style={{ fontSize: mobile ? 22 : 24, letterSpacing: '-0.03em' }}>
        {student.name}{' '}
        <span className="fs15 muted fw7">
          {student.studentNumber} · {student.grade}학년 {student.classNumber}반
        </span>
      </div>
      <div className="fs14 t2 mt4">
        {week?.week}주차 {week?.title} · {item.date}
      </div>
      <div className="diff mt20">
        <div className="bf">
          <small>기존</small>
          <b>{valueLabel(week, item.beforeValue)}</b>
        </div>
        <Icon name="chevron" />
        <div className="af">
          <small>요청</small>
          <b>{valueLabel(week, item.requestedValue)}</b>
        </div>
      </div>
      {isDumbbell(week) && (
        <DumbbellComparison week={week} before={item.beforeValue} after={item.requestedValue} />
      )}
      <div className={mobile ? 'stack gap12 mt12' : 'w-grid even mt16'} style={{ gap: 12 }}>
        <div className={mobile ? 'card pad' : 'kv'}>
          <div>
            <span className={mobile ? 'fs13 fw7 muted' : ''}>사유</span>
            <b
              style={{
                fontWeight: 500,
                textAlign: 'left',
                whiteSpace: 'pre-wrap',
                display: mobile ? 'block' : undefined,
              }}
            >
              {item.reason}
            </b>
          </div>
        </div>
        <div className={mobile ? 'card pad' : 'kv'}>
          <div>
            <span>승인하면 주간 합계</span>
            <b>
              {preview
                ? fmt(preview.before.total) + ' → ' + fmt(preview.after.total) + (week?.unit || '')
                : '—'}
            </b>
          </div>
          <div>
            <span>주간 완료</span>
            <b>
              {preview
                ? preview.after.complete === true
                  ? preview.before.complete === true
                    ? '완료 유지'
                    : '완료'
                  : preview.after.complete === null
                    ? '판정 보류'
                    : '미완료'
                : '승인 시 다시 계산'}
            </b>
          </div>
        </div>
      </div>
      <div
        className={mobile ? 'stack gap16 mt20' : 'row gap16 mt20'}
        style={{ alignItems: 'flex-start' }}
      >
        <div>
          <b className="fs14">이날 첨부</b>
          <div className="row gap8 mt8" style={{ flexWrap: 'wrap' }}>
            {item.record?.attachments?.map(file =>
              file.kind === 'video' ? (
                <video
                  key={file.id}
                  src={file.url}
                  controls
                  preload="metadata"
                  style={{ width: 240, maxWidth: '100%', borderRadius: 14 }}
                />
              ) : (
                <a key={file.id} href={file.url} target="_blank" rel="noreferrer">
                  <img
                    src={file.url}
                    alt={file.name}
                    style={{ width: 88, height: 88, objectFit: 'cover', borderRadius: 14 }}
                  />
                </a>
              ),
            )}
          </div>
          {!item.record?.attachments?.length && (
            <p className="fs13 muted mt8">첨부한 사진·영상이 없어요.</p>
          )}
        </div>
        <div className="grow">
          <b className="fs14">이력</b>
          <div className="tl mt12">
            {item.decidedAt && (
              <div className="ev">
                <b>{item.status === 'approved' ? '정정 승인' : '정정 반려'}</b>
                <span>
                  {time(item.decidedAt)} · {item.decider?.name || '교사'}
                </span>
              </div>
            )}
            <div className="ev warn">
              <b>정정 요청</b>
              <span>{time(item.createdAt)} · 학생</span>
            </div>
            {item.record?.history?.map(h => (
              <div className="ev" key={h.id}>
                <b>
                  {valueLabel(week, h.afterValue)}{' '}
                  {h.source === 'correction' ? '정정 승인' : '저장'}
                </b>
                <span>{time(h.createdAt)}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
      {item.decisionReason && <div className="banner red mt16">{item.decisionReason}</div>}
      {item.status === 'pending' && (
        <>
          <div className="divider mt24" />
          {archived && (
            <p className="fs13 muted mt16" style={{ textAlign: 'right' }}>
              보관된 챌린지의 기록은 바꿀 수 없어서 반려만 할 수 있어요.
            </p>
          )}
          <div className="row gap8 mt20" style={{ justifyContent: 'flex-end' }}>
            <button className="btn danger lg" disabled={busy} onClick={() => onReject(item)}>
              반려
            </button>
            <button
              className="btn primary lg"
              style={{ minWidth: 160 }}
              disabled={busy || archived}
              onClick={() => onApprove(item)}
            >
              {busy ? '처리 중…' : '승인'}
            </button>
          </div>
        </>
      )}
    </div>
  );
}
function Corrections({ mode }) {
  const [status, setStatus] = useState('pending'),
    [search, setSearch] = useState(''),
    [selectedId, setSelectedId] = useState(null),
    [reject, setReject] = useState(null),
    [reason, setReason] = useState(''),
    [error, setError] = useState(null),
    [busy, setBusy] = useState(false),
    [historyFilter, setHistoryFilter] = useState('');
  const actionLock = useRef(false),
    location = useLocation(),
    viewId = location.split('?')[0].match(/\/corrections\/([^/]+)$/)?.[1];
  const scope = useTeacherChallenge(),
    program = { data: scope.program, loading: false, error: null, refresh: scope.refresh };
  const result = useResource('/teacher/corrections?status=all&' + scope.query),
    all = result.data?.corrections || [],
    mobile = mode === 'mobile';
  const list = all.filter(
    c =>
      (status === 'pending' ? c.status === 'pending' : c.status !== 'pending') &&
      (!historyFilter || status === 'pending' || c.status === historyFilter) &&
      (
        String(c.student?.name || c.user?.name || '') +
        ' ' +
        String(c.student?.studentNumber || c.user?.studentNumber || '')
      ).includes(search.trim()),
  );
  const selected = viewId
    ? all.find(c => c.id === viewId)
    : list.find(c => c.id === selectedId) || list[0];
  const weekFor = c =>
    program.data?.weeks.find(w => c?.date >= w.startDate && c?.date <= w.endDate);
  async function decide(action, item) {
    if (actionLock.current || !item) return;
    actionLock.current = true;
    setBusy(true);
    setError(null);
    try {
      await api('/teacher/corrections/' + item.id + '/' + action, {
        method: 'POST',
        body: action === 'reject' ? { reason: reason.trim() } : {},
      });
      setReject(null);
      setReason('');
      setSelectedId(null);
      result.refresh();
      if (viewId) navigate('/' + mode + '/admin/corrections');
    } catch (e) {
      setError(e);
      if (e.status === 409) result.refresh();
    } finally {
      actionLock.current = false;
      setBusy(false);
    }
  }
  const rejectDialog = reject && (
    <Modal
      title="반려 사유"
      onClose={busy ? undefined : () => setReject(null)}
      footer={
        <>
          <button className="btn secondary" disabled={busy} onClick={() => setReject(null)}>
            취소
          </button>
          <button
            className="btn danger"
            disabled={busy || !reason.trim()}
            onClick={() => decide('reject', reject)}
          >
            반려하기
          </button>
        </>
      }
    >
      <p className="fs13 muted mt8">
        {(reject.student || reject.user)?.name} 학생에게 전달할 사유를 입력해 주세요.
      </p>
      <textarea
        className="textarea mt16"
        disabled={busy}
        style={{ width: '100%', minHeight: 120 }}
        value={reason}
        onChange={e => setReason(e.target.value)}
        placeholder="반려 사유를 입력하세요."
      />
      {error && <ErrorNotice error={error} />}
    </Modal>
  );
  const askReject = item => {
    setReject(item);
    setReason('');
    setError(null);
  };
  if (result.loading || program.loading) return <Loading />;
  if (result.error || program.error)
    return (
      <ErrorNotice
        error={result.error || program.error}
        retry={() => {
          result.refresh();
          program.refresh();
        }}
      />
    );
  if (mobile && viewId)
    return selected ? (
      <>
        {error && <ErrorNotice error={error} />}
        <CorrectionPanel
          {...{ mode, busy }}
          item={selected}
          week={weekFor(selected)}
          archived={!!program.data?.archived}
          onApprove={item => decide('approve', item)}
          onReject={askReject}
        />
        {rejectDialog}
      </>
    ) : (
      <Empty title="정정 요청을 찾을 수 없어요." />
    );
  return (
    <>
      <div className={mobile ? '' : 'w-title'}>
        <div>
          <h1 className={mobile ? 'page-title' : ''}>{mobile ? '정정 요청' : '정정 요청함'}</h1>
          <p className={mobile ? 'page-sub' : ''}>
            {mobile
              ? '승인하면 합계와 완료 상태가 다시 계산돼요.'
              : '승인하면 관련 합계·주간 완료·엑셀 결과가 다시 계산돼요.'}
          </p>
        </div>
        {!mobile && status === 'history' && (
          <button
            className="btn secondary"
            disabled={busy}
            onClick={() =>
              download(
                '/teacher/corrections/export?' + scope.query,
                'self-fit-correction-history.xlsx',
              ).catch(setError)
            }
          >
            <Icon name="download" size={18} />
            이력 내보내기
          </button>
        )}
      </div>
      <div className={mobile ? '' : 'row mt24'}>
        <div className={mobile ? 'seg block mt20' : 'seg'}>
          <button
            disabled={busy}
            className={status === 'pending' ? 'on' : ''}
            onClick={() => {
              setStatus('pending');
              setSelectedId(null);
            }}
          >
            대기 {all.filter(c => c.status === 'pending').length}
          </button>
          <button
            disabled={busy}
            className={status === 'history' ? 'on' : ''}
            onClick={() => {
              setStatus('history');
              setSelectedId(null);
            }}
          >
            처리 완료 {all.filter(c => c.status !== 'pending').length}
          </button>
        </div>
        {!mobile && (
          <>
            <div className="grow" />
            {status === 'history' ? (
              <Pick
                value={historyFilter}
                options={[
                  { value: '', label: '결과 전체' },
                  { value: 'approved', label: '승인' },
                  { value: 'rejected', label: '반려' },
                ]}
                onChange={setHistoryFilter}
              />
            ) : (
              <label className="search">
                <Icon name="search" size={18} />
                <input
                  disabled={busy}
                  placeholder="이름 또는 학번"
                  value={search}
                  onChange={e => setSearch(e.target.value)}
                />
              </label>
            )}
          </>
        )}
      </div>
      {error && !reject && <ErrorNotice error={error} />}
      {!list.length ? (
        <div className="card mt16">
          <Empty
            title={
              status === 'pending' ? '대기 중인 정정 요청이 없어요.' : '처리한 정정 요청이 없어요.'
            }
          >
            정정 요청이 도착하면 여기서 확인할 수 있어요.
          </Empty>
        </div>
      ) : mobile ? (
        <div className="stack gap12 mt16">
          {list.map(c => {
            const student = c.student || c.user || {},
              week = weekFor(c);
            return (
              <div className="card pad" key={c.id}>
                <button
                  className="row gap8"
                  style={{ width: '100%', textAlign: 'left' }}
                  onClick={() => navigate('/' + mode + '/admin/corrections/' + c.id)}
                >
                  <b className="fs15">{student.name}</b>
                  <span className="fs13 muted">{student.studentNumber}</span>
                  <span className="fs12 muted" style={{ marginLeft: 'auto' }}>
                    {time(c.createdAt)}
                  </span>
                </button>
                <div className="fs13 t2 mt4">
                  {week?.week}주차 {week?.title} · {shortDate(c.date)}
                </div>
                <button
                  className="diff mt12"
                  style={{ padding: 12, width: '100%' }}
                  onClick={() => navigate('/' + mode + '/admin/corrections/' + c.id)}
                >
                  <div className="bf">
                    <small>기존</small>
                    <b style={{ fontSize: week?.inputType === 'walking' ? 14 : 17 }}>
                      {valueLabel(week, c.beforeValue)}
                    </b>
                  </div>
                  <Icon name="chevron" />
                  <div className="af">
                    <small>요청</small>
                    <b style={{ fontSize: week?.inputType === 'walking' ? 14 : 17 }}>
                      {valueLabel(week, c.requestedValue)}
                    </b>
                  </div>
                </button>
                <div className="row gap8 mt12">
                  <div className="fs13 t2 grow" style={{ whiteSpace: 'pre-wrap' }}>
                    {c.reason}
                  </div>
                  {!!c.record?.attachments?.length && (
                    <span className="row gap4 fs12 muted">
                      <Icon name="image" size={14} />
                      {c.record.attachments.length}
                    </span>
                  )}
                </div>
                {c.status === 'pending' ? (
                  <div className="row gap8 mt12">
                    <button
                      className="btn secondary block"
                      disabled={busy}
                      onClick={() => askReject(c)}
                    >
                      반려
                    </button>
                    <button
                      className="btn primary block"
                      disabled={busy}
                      onClick={() => decide('approve', c)}
                    >
                      승인
                    </button>
                  </div>
                ) : (
                  <div className="mt12">
                    <span className={'chip ' + (c.status === 'approved' ? 'g' : 'red')}>
                      {c.status === 'approved' ? '승인' : '반려'}
                    </span>
                    <span className="fs12 muted"> {time(c.decidedAt)}</span>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      ) : status === 'history' ? (
        <div className="tbl-wrap mt16">
          <table className="tbl">
            <thead>
              <tr>
                <th>결과</th>
                <th>학생</th>
                <th>날짜 · 운동</th>
                <th>변경</th>
                <th>사유</th>
                <th>요청</th>
                <th>처리</th>
              </tr>
            </thead>
            <tbody>
              {list.map(c => {
                const student = c.student || c.user || {},
                  week = weekFor(c);
                return (
                  <tr key={c.id}>
                    <td>
                      <span className={'chip ' + (c.status === 'approved' ? 'g' : 'red')}>
                        {c.status === 'approved' ? '승인' : '반려'}
                      </span>
                    </td>
                    <td className="who">
                      <b>{student.name}</b>
                      <span>{student.studentNumber}</span>
                    </td>
                    <td>
                      {shortDate(c.date)} {week?.title}
                    </td>
                    <td>
                      <s className="muted">{valueLabel(week, c.beforeValue)}</s> →{' '}
                      <b>{valueLabel(week, c.requestedValue)}</b>
                    </td>
                    <td className="t2" style={{ maxWidth: 280, whiteSpace: 'pre-wrap' }}>
                      {c.reason}
                      {c.decisionReason && <p className="fs12 rtext mt4">{c.decisionReason}</p>}
                    </td>
                    <td className="muted fs13">{time(c.createdAt)}</td>
                    <td className="muted fs13">
                      {time(c.decidedAt)}
                      <br />
                      {c.decider?.name || '교사'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <div className="pager">
            <span>{list.length}건</span>
          </div>
        </div>
      ) : (
        <div className="w-grid mt16" style={{ gridTemplateColumns: '400px minmax(0,1fr)' }}>
          <div className="list">
            {list.map(c => {
              const student = c.student || c.user || {},
                week = weekFor(c);
              return (
                <button
                  className="li link"
                  key={c.id}
                  disabled={busy}
                  style={{
                    width: '100%',
                    textAlign: 'left',
                    alignItems: 'flex-start',
                    padding: '16px 20px',
                    background: c.id === selected?.id ? '#F3FAF6' : undefined,
                  }}
                  onClick={() => setSelectedId(c.id)}
                >
                  <div className="grow">
                    <div className="row gap8">
                      <b className="fs15">{student.name}</b>
                      <span className="fs13 muted">{student.studentNumber}</span>
                      <span className="fs12 muted" style={{ marginLeft: 'auto' }}>
                        {time(c.createdAt)}
                      </span>
                    </div>
                    <div className="fs13 t2 mt4">
                      {week?.week}주차 {week?.title} · {shortDate(c.date)}
                    </div>
                    <div className="row gap8 mt8 fs14">
                      <s className="muted">{valueLabel(week, c.beforeValue)}</s>
                      <Icon name="chevron" size={16} />
                      <b>{valueLabel(week, c.requestedValue)}</b>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
          {selected && (
            <CorrectionPanel
              {...{ mode, busy }}
              item={selected}
              week={weekFor(selected)}
              archived={!!program.data?.archived}
              onApprove={item => decide('approve', item)}
              onReject={askReject}
            />
          )}
        </div>
      )}
      {rejectDialog}
    </>
  );
}
function Schedule({ mode }) {
  const scope = useTeacherChallenge(),
    result = { data: scope.program, loading: false, error: null, refresh: scope.refresh },
    [selected, setSelected] = useState(null);
  if (result.loading) return <Loading />;
  if (result.error) return <ErrorNotice error={result.error} retry={result.refresh} />;
  return (
    <>
      <div className="w-title">
        <div>
          <h1 className={mode === 'mobile' ? 'page-title' : ''}>운영 일정</h1>
          <p>
            {result.data.title} · {result.data.weeks.length}개 활동 주차 ·{' '}
            {shortDate(result.data.startDate)}–{shortDate(result.data.endDate)}
          </p>
        </div>
        <span className="chip">
          {
            { upcoming: '시작 전', active: '진행 중', rest: '쉬는 기간', ended: '종료' }[
              result.data.status
            ]
          }
        </span>
      </div>
      <div className="banner line mt24">
        {(() => {
          const weeks = result.data.weeks,
            rests = weeks
              .map((w, i) =>
                restAfter(weeks, i)
                  ? `${shortDate(shiftDate(w.endDate, 1))}–${shortDate(shiftDate(weeks[i + 1].startDate, -1))}`
                  : null,
              )
              .filter(Boolean);
          return `${rests.length ? `쉬는 기간 ${rests.join(' · ')}은 활동에서 제외돼요. ` : ''}마지막 활동일은 ${shortDate(result.data.endDate)}예요.`;
        })()}
      </div>
      {mode === 'web' ? (
        <div className="tbl-wrap mt16">
          <table className="tbl">
            <thead>
              <tr>
                <th>주차</th>
                <th>활동 기간</th>
                <th>운동</th>
                <th>목표</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {result.data.weeks.map(w => (
                <tr key={w.week}>
                  <td>{w.week}주차</td>
                  <td>
                    {shortDate(w.startDate)}–{shortDate(w.endDate)}
                  </td>
                  <td>
                    <div className="row gap8">
                      <i style={{ width: 9, height: 9, borderRadius: 3, background: w.color }} />
                      <b>{w.title}</b>
                    </div>
                  </td>
                  <td>
                    <Goal week={w} />
                  </td>
                  <td>
                    <button className="btn ghost sm" onClick={() => setSelected(w)}>
                      상세
                      <Icon name="chevron" size={16} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="list mt16">
          {result.data.weeks.map(w => (
            <button
              className="li"
              key={w.week}
              style={{ width: '100%', textAlign: 'left' }}
              onClick={() => setSelected(w)}
            >
              <div className="grow">
                <b>
                  {w.week}주차 · {w.title}
                </b>
                <div className="sub">
                  {shortDate(w.startDate)}–{shortDate(w.endDate)}
                </div>
              </div>
              <Icon name="chevron" size={18} />
            </button>
          ))}
        </div>
      )}
      {selected && (
        <Modal title={`${selected.week}주차 · ${selected.title}`} onClose={() => setSelected(null)}>
          <div className="chip mt12">
            {selected.startDate}–{selected.endDate}
          </div>
          <p className="fs16 fw7 mt20">
            <Goal week={selected} />
          </p>
          <p className="fs14 t2 mt12">{selected.description}</p>
          {selected.deferred && (
            <div className="banner warn mt16">
              날짜별 동작·목표 세트·완료 조건은 확정 대기 중이에요.
            </div>
          )}
        </Modal>
      )}
    </>
  );
}
function More({ mode, user, onLogout }) {
  const scope = useTeacherChallenge(),
    program = { data: scope.program, loading: false, error: null, refresh: scope.refresh },
    students = useResource('/teacher/students');
  const [exporting, setExporting] = useState(false),
    [error, setError] = useState(null),
    [busy, setBusy] = useState(false);
  const current = program.data?.weeks.find(
    w => program.data.today >= w.startDate && program.data.today <= w.endDate,
  );
  const label =
    program.data?.status === 'ended'
      ? '챌린지 종료'
      : current
        ? current.week + '주차 진행 중'
        : program.data?.status === 'rest'
          ? '쉬는 기간'
          : '시작 전';
  async function logout() {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await onLogout();
    } catch (e) {
      setError(e);
      setBusy(false);
    }
  }
  return (
    <>
      <div className="page-title">더보기</div>
      <div className="card pad mt20" style={{ display: 'flex', gap: 14, alignItems: 'center' }}>
        <div className="avatar lg">{user.name.slice(0, 1)}</div>
        <div className="grow">
          <div className="fw8 fs18">{user.name}</div>
          <div className="fs13 muted mt4">{user.studentNumber} · 총괄 교사</div>
        </div>
      </div>
      <div className="list mt16">
        <button
          className="li link"
          style={{ width: '100%', textAlign: 'left' }}
          onClick={() => navigate('/' + mode + '/admin/challenges')}
        >
          <div className="ico-wrap">
            <Icon name="flag" />
          </div>
          <div className="k">챌린지</div>
          <Icon name="chevron" size={18} className="chev" />
        </button>
        <button
          className="li link"
          style={{ width: '100%', textAlign: 'left' }}
          onClick={() => navigate('/' + mode + '/admin/participation')}
        >
          <div className="ico-wrap">
            <Icon name="chart" />
          </div>
          <div className="k">참여율</div>
          <Icon name="chevron" size={18} className="chev" />
        </button>
        <button
          className="li link"
          style={{ width: '100%', textAlign: 'left' }}
          onClick={() => navigate('/' + mode + '/admin/schedule')}
        >
          <div className="ico-wrap">
            <Icon name="calendar" />
          </div>
          <div className="k">운영 일정</div>
          <span className="v">{program.loading ? '' : label}</span>
          <Icon name="chevron" size={18} className="chev" />
        </button>
        <button
          className="li link"
          style={{ width: '100%', textAlign: 'left' }}
          onClick={() => setExporting(true)}
        >
          <div className="ico-wrap">
            <Icon name="download" />
          </div>
          <div className="k">엑셀 내보내기</div>
          <Icon name="chevron" size={18} className="chev" />
        </button>
        <button
          className="li link"
          style={{ width: '100%', textAlign: 'left' }}
          onClick={() => navigate('/' + mode + '/password')}
        >
          <div className="ico-wrap">
            <Icon name="lock" />
          </div>
          <div className="k">비밀번호 변경</div>
          <Icon name="chevron" size={18} className="chev" />
        </button>
      </div>
      <div className="list mt16">
        <button
          className="li link"
          style={{ width: '100%', textAlign: 'left' }}
          disabled={busy}
          onClick={logout}
        >
          <div className="ico-wrap">
            <Icon name="logout" />
          </div>
          <div className="k">로그아웃</div>
        </button>
      </div>
      {error && <ErrorNotice error={error} />}{' '}
      {program.error && <ErrorNotice error={program.error} retry={program.refresh} />}{' '}
      {exporting && (
        <ExportDialog
          filters={{}}
          students={students.data?.students || []}
          onClose={() => setExporting(false)}
        />
      )}
    </>
  );
}
function NoChallenge({ mode }) {
  return (
    <div className="card mt16">
      <Empty title="게시된 챌린지가 없어요.">
        챌린지를 만들어 게시하면 참여 현황과 기록을 볼 수 있어요.
      </Empty>
      <div className="center" style={{ paddingBottom: 24 }}>
        <button className="btn primary" onClick={() => navigate('/' + mode + '/admin/challenges')}>
          <Icon name="flag" size={18} />
          챌린지로 가기
        </button>
      </div>
    </div>
  );
}
export default function TeacherApp(props) {
  const location = useLocation(),
    path = location.split('?')[0].replace('/' + props.mode + '/admin', '');
  // Everything except the challenge management screens is scoped to one challenge.
  return (
    <TeacherChallengeProvider scoped={!challengeRoute(path)}>
      <TeacherShell {...props} />
    </TeacherChallengeProvider>
  );
}
function TeacherShell({ mode, user, onLogout }) {
  const location = useLocation(),
    path = location.split('?')[0].replace('/' + mode + '/admin', ''),
    detail = path.match(/^\/students\/([^/]+)$/),
    isOverview = path === '' || path === '/';
  const challenge = challengeRoute(path),
    scope = useTeacherChallenge(),
    scoped = !challenge;
  const gate = !scoped ? null : scope.error ? (
    <div className="mt16">
      <ErrorNotice error={scope.error} retry={scope.refresh} />
    </div>
  ) : !scope.ready ? (
    <Loading />
  ) : !scope.id ? (
    <NoChallenge mode={mode} />
  ) : null;
  const screen =
    gate ||
    (detail ? (
      <StudentDetail key={detail[1]} mode={mode} id={decodeSegment(detail[1])} />
    ) : challenge ? (
      <ChallengesApp {...{ mode, path }} />
    ) : path === '/students' ? (
      <Roster mode={mode} />
    ) : path.startsWith('/corrections') ? (
      <Corrections mode={mode} />
    ) : path === '/more' ? (
      <More {...{ mode, user, onLogout }} />
    ) : path === '/schedule' ? (
      <Schedule mode={mode} />
    ) : path === '/participation' ? (
      <Participation mode={mode} />
    ) : (
      <Overview mode={mode} />
    ));
  const correctionDetail = path.match(/^\/corrections\/[^/]+$/),
    isParticipation = path === '/participation',
    sub =
      mode === 'mobile' &&
      (!!detail || path === '/schedule' || isParticipation || !!correctionDetail || !!challenge);
  const selector =
    scoped && mode === 'mobile' && scope.options.length > 0 ? (
      <div className="ch-scope-bar">
        <ChallengeSelector mode={mode} />
      </div>
    ) : null;
  return (
    <AppFrame
      {...{ mode, user, onLogout }}
      role="teacher"
      extra={scoped && mode === 'web' ? <ChallengeSelector mode={mode} /> : null}
      title={
        sub
          ? detail
            ? '학생 상세'
            : correctionDetail
              ? '정정 요청 처리'
              : isParticipation
                ? '참여율'
                : challenge
                  ? challenge.id
                    ? '챌린지 상세'
                    : '챌린지'
                  : '운영 일정'
          : undefined
      }
      back={
        sub
          ? () =>
              navigate(
                scope.withChallenge(
                  '/' +
                    mode +
                    '/admin/' +
                    (detail
                      ? 'students'
                      : correctionDetail
                        ? 'corrections'
                        : challenge?.id
                          ? 'challenges'
                          : 'more'),
                  scope.selectedId,
                ),
              )
          : undefined
      }
      tabs={!sub}
    >
      <div
        className={
          mode === 'web' ? 'w-main ' + (isOverview || isParticipation ? 'wide' : '') : 'scroll'
        }
      >
        {mode === 'mobile' && !isOverview ? (
          <main className="page" style={detail ? { paddingTop: 20 } : undefined}>
            {selector}
            {screen}
          </main>
        ) : (
          <>
            {selector}
            {screen}
          </>
        )}
      </div>
    </AppFrame>
  );
}
