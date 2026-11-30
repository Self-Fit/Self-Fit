import React, { useEffect, useRef, useState } from 'react';
import {
  api,
  navigate,
  useResource,
  Icon,
  ErrorNotice,
  Loading,
  EmptyState,
  Modal,
  TemplateSlots,
  DesignTemplate,
  AppFrame,
} from './shared';
import { bindStudentChrome } from './student-screens';
import { StudentPage, WeekSummary } from './student-ui';
import {
  dateText,
  formatNumber,
  summaryOf,
  valueLabel,
  statusLabel,
  dailyAchieved,
} from './student-utils';
import { DumbbellInput, DumbbellDetails } from './dumbbell.jsx';
import {
  isDumbbell,
  normalizeDumbbellValue,
  validateDumbbellValue,
  dumbbellValueText,
} from './dumbbell-values.js';

const walkingLabels = [
  '0–1,999보',
  '2,000–3,999보',
  '4,000–5,999보',
  '6,000–7,999보',
  '8,000–9,999보',
  '10,000보 이상',
];
function validateValue(week, value) {
  if (isDumbbell(week)) return validateDumbbellValue(week, value);
  if (value === null || value === undefined || value === '')
    return '오늘의 운동 기록을 입력해 주세요.';
  if (week.inputType === 'check')
    return typeof value === 'boolean' ? null : '했어요 또는 안 했어요를 선택해 주세요.';
  const number = Number(value);
  if (!Number.isFinite(number) || number < 0) return '0 이상의 숫자를 입력해 주세요.';
  if (week.inputType !== 'distance' && !Number.isSafeInteger(number))
    return '정확하게 표현할 수 있는 정수로 입력해 주세요.';
  return null;
}
function normalizedValue(week, value) {
  return isDumbbell(week)
    ? normalizeDumbbellValue(week, value)
    : week.inputType === 'check'
      ? value
      : Number(value);
}
function ValueInput({
  week,
  value,
  onChange,
  disabled = false,
  savedValue = null,
  controlOnly = false,
}) {
  if (isDumbbell(week))
    return <DumbbellInput {...{ week, value, onChange, disabled, controlOnly }} />;
  if (week.inputType === 'walking')
    return (
      <>
        {!controlOnly && (
          <>
            <div className="q">오늘 몇 보 걸었나요?</div>
            <div className="q-sub">가장 가까운 구간을 골라 주세요.</div>
          </>
        )}
        <div className="bands">
          {[5, 4, 3, 2, 1, 0].map(index => (
            <button
              key={index}
              type="button"
              disabled={disabled}
              className={`band ${value === index ? 'on' : ''}`}
              style={
                value === index
                  ? {
                      borderColor: `var(--band-${index})`,
                      color: `var(--band-${index})`,
                      background: `color-mix(in oklab,var(--band-${index}) 8%,white)`,
                    }
                  : undefined
              }
              onClick={() => onChange(index)}
              aria-pressed={value === index}
            >
              <span className="sw" style={{ background: `var(--band-${index})` }} />
              <span style={{ color: 'var(--t1)' }}>{walkingLabels[index].replace('–', ' – ')}</span>
              <span className="tag">{index === 5 ? '목표 달성' : ''}</span>
              <span className="rd">{value === index && <Icon name="check" size={12} />}</span>
            </button>
          ))}
        </div>
      </>
    );
  if (week.inputType === 'check')
    return (
      <>
        {!controlOnly && (
          <div className="q">
            오늘 {week.dailyTarget}
            {week.dailyUnit} {week.title} 했나요?
          </div>
        )}
        <div className="choice">
          <button
            type="button"
            className={value === true ? 'on yes' : ''}
            disabled={disabled}
            onClick={() => onChange(true)}
            aria-pressed={value === true}
          >
            <span className="cc">
              <Icon name="check" size={24} />
            </span>
            했어요
          </button>
          <button
            type="button"
            className={value === false ? 'on no' : ''}
            disabled={disabled}
            onClick={() => onChange(false)}
            aria-pressed={value === false}
          >
            <span className="cc">
              <Icon name="close" size={24} />
            </span>
            안 했어요
          </button>
        </div>
      </>
    );
  const distance = week.inputType === 'distance';
  const increment = distance ? 0.5 : 10;
  const amount = Number(value || 0);
  const add = number => onChange(String(Math.max(0, amount + number)));
  return (
    <>
      {!controlOnly && (
        <>
          <div className="q">
            {distance ? '오늘 총 몇 km 이동했나요?' : '오늘 총 몇 회 했나요?'}
          </div>
          <div className="q-sub">추가로 했다면 오늘의 새 합계로 바꿔 주세요.</div>
        </>
      )}
      <div className="stepper" style={controlOnly ? { marginTop: 0 } : undefined}>
        <button className="sb" type="button" disabled={disabled} onClick={() => add(-increment)}>
          −{increment}
        </button>
        <div className="numbox">
          <input
            className="v num-font"
            style={{ width: `${Math.max(1, String(value ?? 0).length)}ch` }}
            type="number"
            inputMode={distance ? 'decimal' : 'numeric'}
            min="0"
            step={distance ? 'any' : '1'}
            placeholder="0"
            value={value ?? ''}
            disabled={disabled}
            onChange={e => onChange(e.target.value)}
            aria-label={distance ? '오늘 이동 거리' : '오늘 운동 횟수'}
          />
          <span className="u">{week.unit}</span>
        </div>
        <button className="sb" type="button" disabled={disabled} onClick={() => add(increment)}>
          +{increment}
        </button>
      </div>
      {!controlOnly &&
        (distance || week.dailyTarget ? (
          <div className="quick">
            {(distance ? [1, 3, 5] : [50, 100, 200]).map(number => (
              <button
                key={number}
                type="button"
                disabled={disabled}
                onClick={() => (distance ? onChange(String(number)) : add(number))}
              >
                {distance ? `${number}km` : `+${number}`}
              </button>
            ))}
          </div>
        ) : (
          <div className="help mt12">
            <Icon name="history" size={16} />
            저장된 오늘 기록{' '}
            <b style={{ color: 'var(--t2)' }}>
              {savedValue === null ? '미입력' : valueLabel(week, savedValue)}
            </b>{' '}
            → 저장하면 새 합계로 바뀌어요
          </div>
        ))}
    </>
  );
}
function fillMission(root, week, date) {
  const mission = root.querySelector('.mission');
  if (!mission) return;
  mission.querySelector('h2').textContent = week.title;
  const chips = mission.querySelectorAll('.chip');
  chips[0].textContent = `${week.week}주차`;
  chips[1].textContent = dateText(date, true);
  const goal = mission.querySelector('.goal');
  goal.replaceChildren();
  if (week.deferred) goal.textContent = '세부 조건 확인 중';
  else {
    const bold = text => {
      const b = document.createElement('b');
      b.textContent = text;
      return b;
    };
    if (week.dailyTarget)
      goal.append(
        document.createTextNode('하루 '),
        bold(`${formatNumber(week.dailyTarget)}${week.dailyUnit}`),
        document.createTextNode(' · '),
      );
    goal.append(
      document.createTextNode('주간 '),
      bold(`${formatNumber(week.weeklyTarget)}${week.unit}`),
    );
  }
  mission.querySelector('.how').textContent = week.description;
}

async function validateAttachment(file, kind) {
  if (kind === 'image' && !file.type.startsWith('image/'))
    throw new Error('사진 파일을 선택해 주세요.');
  if (kind === 'video' && !file.type.startsWith('video/'))
    throw new Error('영상 파일을 선택해 주세요.');
  if (file.size > (kind === 'image' ? 10 : 100) * 1024 * 1024)
    throw new Error(
      kind === 'image'
        ? '사진은 10MB 이하만 첨부할 수 있어요.'
        : '영상은 100MB 이하만 첨부할 수 있어요.',
    );
  if (kind === 'video')
    await new Promise((resolve, reject) => {
      const video = document.createElement('video');
      const url = URL.createObjectURL(file);
      const cleanup = () => {
        URL.revokeObjectURL(url);
        video.removeAttribute('src');
        video.load();
      };
      video.preload = 'metadata';
      video.onloadedmetadata = () => {
        const duration = video.duration;
        cleanup();
        Number.isFinite(duration) && duration <= 60
          ? resolve()
          : reject(new Error('영상은 1분 이하만 첨부할 수 있어요.'));
      };
      video.onerror = () => {
        cleanup();
        reject(new Error('영상 길이를 확인할 수 없어요. 다른 파일을 선택해 주세요.'));
      };
      video.src = url;
    });
}
function AttachmentList({ attachments, editable, onDelete }) {
  return (
    attachments?.length > 0 && (
      <div className="attach">
        {attachments.map(file => (
          <div key={file.id} className="ph" style={{ background: 'var(--sunken)' }}>
            {file.kind === 'image' ? (
              <a href={file.url} target="_blank" rel="noreferrer" aria-label={`${file.name} 보기`}>
                <img className="record-photo" src={file.url} alt={file.name} />
              </a>
            ) : (
              <a href={file.url} target="_blank" rel="noreferrer" aria-label={`${file.name} 보기`}>
                <Icon name="video" size={28} />
                <span className="dur">영상</span>
              </a>
            )}
            {editable && (
              <button
                className="rm"
                type="button"
                aria-label={`${file.name} 삭제`}
                onClick={() => onDelete(file)}
              >
                <Icon name="close" size={12} />
              </button>
            )}
          </div>
        ))}
      </div>
    )
  );
}

function RecordResult({ week, summary, value, onClose }) {
  const score = summaryOf(summary, week.week);
  const complete = score.complete === true;
  return (
    <div className="dim">
      <section
        className="sheet"
        role="dialog"
        aria-modal="true"
        aria-label={complete ? '주간 완료' : '저장 결과'}
      >
        <div className="grab" />
        <div className="result">
          <div className={`badge ${complete ? '' : 'part'}`}>
            <Icon name="check" size={40} />
          </div>
          <h3>{complete ? `${week.week}주차를 완료했어요` : '오늘 기록을 저장했어요'}</h3>
          <p>
            {complete
              ? `이번 주 ${formatNumber(score.total)} / ${formatNumber(week.weeklyTarget)}${week.unit}`
              : `오늘 ${valueLabel(week, value)}`}
          </p>
        </div>
        {complete ? (
          <>
            <div className="kv mt24">
              <div>
                <span>평일</span>
                <b>
                  {formatNumber(score.weekdayTotal)}
                  {week.unit}
                </b>
              </div>
              <div>
                <span>주말 보충</span>
                <b className="muted">
                  {formatNumber(week.unit === '일' ? score.makeupDays : score.weekendTotal)}
                  {week.unit}
                </b>
              </div>
              <div>
                <span>완료한 주차</span>
                <b className="gtext">
                  {summary.completedWeeks} / {summary.totalWeeks ?? summary.weeks?.length}주
                </b>
              </div>
            </div>
            <div className="help mt12" style={{ justifyContent: 'center' }}>
              더 한 기록도 날짜별로 그대로 남아요.
            </div>
          </>
        ) : (
          <>
            <div className="mt24 card pad" style={{ background: 'var(--bg)', border: 0 }}>
              <div className="row fs14">
                <span className="grow t2">이번 주</span>
                <b className="num-font">
                  {formatNumber(score.total)} / {formatNumber(week.weeklyTarget)}
                  {week.unit}
                </b>
              </div>
              <div className="bar mt8">
                <i style={{ width: `${Math.min(100, (score.progress || 0) * 100)}%` }} />
              </div>
            </div>
            <div className="help mt12">
              이번 주 목표까지 {formatNumber(score.remaining)}
              {week.unit} 남았어요.
            </div>
          </>
        )}
        <button className="btn primary lg block mt20" onClick={onClose}>
          확인
        </button>
      </section>
    </div>
  );
}

function HistoricalRecord({
  mode,
  date,
  week,
  dashboard,
  record,
  summary,
  data,
  correction,
  setCorrection,
  value,
  setValue,
  reason,
  setReason,
  busy,
  error,
  submitCorrection,
  message,
}) {
  const future = date > dashboard.program.today;
  const pending = data?.corrections?.some(item => item.status === 'pending');
  const id =
    mode === 'web' ? 'WS-13' : correction ? 'MS-28' : future ? 'MS-27' : record ? 'MS-25' : 'MS-26';
  const setup = root => {
    bindStudentChrome(root, { mode, user: dashboard.user, unreadCount: dashboard.unreadCount });
    fillMission(root, week, date);
    const text = (selector, content) => {
      const element = root.querySelector(selector);
      if (element) element.textContent = content;
    };
    text('.m-hd .t', correction ? '정정 요청' : dateText(date, true));
    if (id === 'MS-26') return;
    if (id === 'MS-27') {
      text(
        '.ico-wrap + div b',
        `${dateText(date, true).split(' ').slice(0, 2).join(' ')} 0시에 열려요`,
      );
      const remaining = root.querySelector('.fw8.num-font');
      if (remaining) {
        const unit = document.createElement('span');
        unit.className = 'fs14 muted fw7';
        unit.textContent = week.unit;
        remaining.replaceChildren(document.createTextNode(formatNumber(summary.remaining)), unit);
      }
      text(
        '.help',
        `오늘까지 ${formatNumber(summary.total)} / ${formatNumber(week.weeklyTarget)}${week.unit}`,
      );
      const button = root.querySelector('.bottom-bar .btn');
      if (button) button.disabled = true;
      return;
    }
    root
      .querySelectorAll('.dim,.modal')
      .forEach(modal => (modal.style.display = correction ? '' : 'none'));
    if (id !== 'MS-28') {
      const amount = root.querySelector('.fw8.num-font');
      if (amount) {
        const numeric = ['count', 'distance'].includes(week.inputType);
        amount.replaceChildren(
          document.createTextNode(
            record
              ? numeric
                ? formatNumber(record.value)
                : valueLabel(week, record.value)
              : '미입력',
          ),
        );
        if (record && numeric) {
          const unit = document.createElement('span');
          unit.className = 'fs18 muted fw7';
          unit.textContent = week.unit;
          amount.append(unit);
        }
      }
      text('.q.grow + .chip', record ? '기록 있음' : '미입력');
      const savedAt = root.querySelector('.fs12.muted.mt4');
      if (savedAt) {
        savedAt.textContent = record?.updatedAt
          ? `${new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(record.updatedAt))} 저장`
          : '';
      }
      const request = [...root.querySelectorAll('.btn.secondary')].find(button =>
        button.textContent.includes('정정 요청'),
      );
      if (request) {
        const archived = dashboard.program.archived;
        request.disabled = !record || pending || archived;
        request.textContent = archived
          ? '보관된 챌린지는 정정할 수 없어요'
          : pending
            ? '정정 요청 처리 대기 중'
            : '정정 요청하기';
        request.onclick = () => {
          setValue(record.value);
          setReason('');
          setCorrection(true);
        };
      }
      const notice = root.querySelector('.banner.line > div');
      const latest = data?.corrections?.[0];
      if (notice)
        notice.textContent = pending
          ? '정정 요청을 보냈어요. 선생님의 확인을 기다리고 있어요.'
          : latest?.status === 'rejected'
            ? `최근 정정 요청이 반려됐어요: ${latest.decisionReason || ''}`
            : latest?.status === 'approved'
              ? '정정 요청이 승인되어 현재 기록에 반영됐어요.'
              : '기록에 오류가 있나요? 정정을 요청할 수 있어요.';
      if (!record) {
        const sticky = root.querySelector('.sticky');
        if (sticky) sticky.hidden = true;
      }
    }
    if (id === 'MS-28') {
      const chips = root.querySelectorAll('.page > .card .chip');
      chips[0].textContent = `${week.week}주차`;
      chips[1].textContent = dateText(date, true);
      text('.page > .card > b', `${week.title} · 현재 기록 ${valueLabel(week, record?.value)}`);
      const back = root.querySelector('.m-hd .icon-btn');
      const cancel = () => {
        if (!busy) setCorrection(false);
      };
      back.onclick = cancel;
      back.onkeydown = event => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          cancel();
        }
      };
    }
    const correctionRoot = id === 'MS-28' ? root : root.querySelector('.modal');
    if (!correctionRoot) return;
    if (mode === 'web')
      correctionRoot.classList.toggle('dumbbell-correction-modal', isDumbbell(week));
    const set = (selector, content) => {
      const e = correctionRoot.querySelector(selector);
      if (e) e.textContent = content;
    };
    set('.mh p', `${week.week}주차 ${week.title} · ${dateText(date, true)}`);
    set('.diff .bf b', valueLabel(week, record?.value));
    set(
      '.diff .af b',
      value === null || value === '' ? '미입력' : valueLabel(week, normalizedValue(week, value)),
    );
    set('.banner b', valueLabel(week, record?.value));
    const textarea = correctionRoot.querySelector('textarea');
    if (textarea) {
      textarea.value = reason;
      textarea.placeholder = '기록을 바꾸려는 이유를 알려 주세요.';
      textarea.maxLength = 200;
      textarea.disabled = busy;
      textarea.oninput = event => setReason(event.target.value);
    }
    const count = textarea?.closest('.field')?.querySelector('.help');
    if (count) count.textContent = `${reason.length} / 200`;
    if (isDumbbell(week)) {
      set('.diff .bf b', dumbbellValueText(week, record?.value));
      set('.diff .af b', dumbbellValueText(week, value));
      correctionRoot
        .querySelectorAll('.diff b')
        .forEach(element => element.classList.add('dumbbell-value-detail'));
    }
    const submit =
      correctionRoot.querySelector('.mf .btn.primary') ||
      root.querySelector('.bottom-bar .btn.primary');
    if (submit) {
      submit.disabled = busy || Boolean(validateValue(week, value)) || !reason.trim();
      submit.textContent = busy ? '요청 중…' : '요청 보내기';
      submit.onclick = () => submitCorrection({ preventDefault() {} });
    }
    correctionRoot.querySelectorAll('.mh .icon-btn,.mf .btn.secondary').forEach(button => {
      button.disabled = busy;
      button.onclick = () => setCorrection(false);
    });
  };
  const valueField = (
    <>
      <label>바꿀 값</label>
      <ValueInput week={week} value={value} onChange={setValue} disabled={busy} controlOnly />
      {error && (
        <div className="mt16">
          <ErrorNotice error={error} />
        </div>
      )}
    </>
  );
  const slots = {
    historyDetails: {
      selector: root => {
        if (!isDumbbell(week) || id === 'MS-28') return null;
        const card = [...root.querySelectorAll('.q')]
          .find(q => q.textContent.trim() === '이날 기록')
          ?.closest('.card');
        if (!card) return null;
        card.classList.add('dumbbell-history-record');
        const details = document.createElement('div');
        details.className = 'mt16';
        card.append(details);
        return details;
      },
      children: <DumbbellDetails week={week} value={record?.value} showSummary={false} />,
    },
    attachments: {
      selector: root => root.querySelector('.attach')?.closest('.card'),
      children: (
        <>
          <div className="row">
            <div className="q grow">사진·영상</div>
            <span className="fs13 muted fw6">선택</span>
          </div>
          <AttachmentList attachments={record?.attachments} />
          <div className="help mt12">
            {record?.attachments?.length
              ? '첨부 추가·교체는 해당 날짜에만 할 수 있어요.'
              : '첨부된 사진·영상이 없어요.'}
          </div>
        </>
      ),
    },
    correctionValue: {
      selector: root =>
        id === 'MS-28'
          ? root.querySelector('.stack.gap20 > .field')
          : root.querySelector('.modal .field'),
      children: valueField,
    },
  };
  return (
    <>
      {['MS-26', 'MS-27'].includes(id) ? (
        <DesignTemplate id={id} setup={setup} />
      ) : (
        <TemplateSlots key={id} id={id} setup={setup} slots={slots} />
      )}
      {message && (
        <div className="runtime-feedback" role="status">
          {message}
        </div>
      )}
    </>
  );
}

export default function RecordPage({ mode, date, dashboard, onChange }) {
  const week = dashboard.program.weeks.find(week => week.startDate <= date && week.endDate >= date);
  const resource = useResource(
    week ? `${dashboard.recordsPath}/${date}` : null,
    dashboard.records.find(record => record.date === date)?.version,
  );
  const [value, setValue] = useState(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(null),
    [pending, setPending] = useState([]),
    [message, setMessage] = useState(''),
    [result, setResult] = useState(null),
    [correction, setCorrection] = useState(false),
    [confirm, setConfirm] = useState(false);
  const [reason, setReason] = useState('');
  const imageInput = useRef(null),
    videoInput = useRef(null);
  useEffect(() => {
    setValue(resource.data?.record?.value ?? null);
    setReason('');
    setCorrection(false);
  }, [date, resource.data?.record?.id, resource.data?.record?.version]);
  useEffect(() => {
    setPending([]);
    setError(null);
  }, [date]);
  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(() => setMessage(''), 5000);
    return () => clearTimeout(timer);
  }, [message]);
  if (!week)
    return (
      <AppFrame mode={mode} user={dashboard.user}>
        <StudentPage mode={mode} title="운동 기록">
          <div className="card">
            <EmptyState title="운동을 기록하는 날짜가 아니에요">
              운영 일정의 활동일을 선택해 주세요.
            </EmptyState>
            <button className="btn secondary block" onClick={() => navigate(`/${mode}/records`)}>
              내 기록 보기
            </button>
          </div>
        </StudentPage>
      </AppFrame>
    );
  if (resource.loading && !resource.data)
    return (
      <AppFrame mode={mode} user={dashboard.user}>
        <StudentPage mode={mode}>
          <Loading />
        </StudentPage>
      </AppFrame>
    );
  if (resource.error)
    return (
      <AppFrame mode={mode} user={dashboard.user}>
        <StudentPage mode={mode}>
          <ErrorNotice error={resource.error} retry={resource.refresh} />
        </StudentPage>
      </AppFrame>
    );
  const data = resource.data;
  const record = data?.record;
  const editable = Boolean(data?.editable) && !week.deferred;
  const today = dashboard.program.today;
  const past = date < today;
  const pendingCorrection = data?.corrections?.some(c => c.status === 'pending');
  const canCorrect =
    past && record && !pendingCorrection && !week.deferred && !dashboard.program.archived;
  async function selectFiles(event, kind) {
    const files = [...event.target.files];
    event.target.value = '';
    setError(null);
    try {
      const existing =
        (record?.attachments || []).filter(f => f.kind === kind).length +
        pending.filter(p => p.kind === kind).length;
      if (existing + files.length > (kind === 'image' ? 3 : 1))
        throw new Error(
          kind === 'image'
            ? '사진은 최대 3장까지 첨부할 수 있어요.'
            : '영상은 최대 1개까지 첨부할 수 있어요.',
        );
      for (const file of files) await validateAttachment(file, kind);
      setPending(items => [...items, ...files.map(file => ({ file, kind }))]);
    } catch (error) {
      setError(error);
    }
  }
  async function save(skipConfirm = false) {
    const invalid = validateValue(week, value);
    if (invalid) {
      setError(new Error(invalid));
      return;
    }
    setBusy(true);
    setError(null);
    setConfirm(false);
    try {
      const saved = await api(`${dashboard.recordsPath}/${date}`, {
        method: 'PUT',
        body: {
          value: normalizedValue(week, value),
          ...(record ? { version: record.version } : {}),
        },
      });
      const failed = [];
      for (const upload of pending) {
        try {
          const form = new FormData();
          form.append('file', upload.file);
          await api(`${dashboard.recordsPath}/${date}/attachments`, { method: 'POST', body: form });
        } catch (error) {
          failed.push({ upload, error });
        }
      }
      setPending(failed.map(item => item.upload));
      onChange?.();
      resource.refresh();
      if (failed.length)
        setError(
          new Error(
            `운동 기록은 저장됐어요. 첨부 ${failed.length}개를 저장하지 못했어요: ${failed[0].error.message}`,
          ),
        );
      else setResult(saved.summary);
    } catch (error) {
      setError(error);
    } finally {
      setBusy(false);
    }
  }
  async function removeAttachment(file) {
    setError(null);
    try {
      await api(`${dashboard.recordsPath}/${date}/attachments/${file.id}`, { method: 'DELETE' });
      resource.refresh();
    } catch (error) {
      setError(error);
    }
  }
  async function submitCorrection(event) {
    event.preventDefault();
    const invalid = validateValue(week, value);
    if (invalid) {
      setError(new Error(invalid));
      return;
    }
    if (!reason.trim()) {
      setError(new Error('정정 사유를 입력해 주세요.'));
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await api(`${dashboard.recordsPath}/${date}/corrections`, {
        method: 'POST',
        body: {
          value: normalizedValue(week, value),
          reason: reason.trim(),
          version: record.version,
        },
      });
      setCorrection(false);
      resource.refresh();
      setMessage('정정 요청을 보냈어요. 승인 전까지 원래 기록이 유지돼요.');
    } catch (error) {
      setError(error);
    } finally {
      setBusy(false);
    }
  }
  const mission = (
    <section className="mission">
      <div className="row gap6">
        <span className="chip g">{week.week}주차</span>
        <span className="chip">{dateText(date, true)}</span>
        {!editable && <span className="chip">{date > today ? '예정' : '읽기 전용'}</span>}
      </div>
      <h2>{week.title}</h2>
      <div className="goal">
        {week.dailyTarget !== null && week.dailyTarget !== undefined && (
          <>
            하루{' '}
            <b>
              {formatNumber(week.dailyTarget)}
              {week.dailyUnit}
            </b>{' '}
            ·{' '}
          </>
        )}
        주간 <b>{week.deferred ? '확인 중' : `${formatNumber(week.weeklyTarget)}${week.unit}`}</b>
      </div>
      <div className="how">{week.description}</div>
    </section>
  );
  const input = week.deferred ? (
    <div className="card pad">
      <div className="banner warn">
        <Icon name="info" />
        <span>
          담당 교사의 세부 운동과 완료 조건 확인을 기다리고 있어요. 현재 기록 입력과 완료 판정은
          보류돼요.
        </span>
      </div>
    </div>
  ) : (
    <div className="card pad">
      {editable ? (
        <ValueInput
          week={week}
          value={value}
          onChange={setValue}
          disabled={busy}
          savedValue={record?.value ?? null}
        />
      ) : (
        <>
          <div className="row">
            <div className="q grow">{date > today ? '예정된 운동' : '저장된 기록'}</div>
            <span className={`chip ${data?.dailyStatus === 'achieved' ? 'g' : ''}`}>
              {statusLabel(data?.dailyStatus)}
            </span>
          </div>
          <div className="num-font fw8 mt16" style={{ fontSize: 30 }}>
            {date > today ? '아직 입력할 수 없어요' : valueLabel(week, record?.value)}
          </div>
          <div className="q-sub mt8">
            {date > today
              ? '해당 날짜에 운동하고 기록해 주세요.'
              : record
                ? '지난 기록은 직접 수정할 수 없어요. 정정 요청을 이용해 주세요.'
                : '지난 날짜에는 새로운 기록을 입력할 수 없어요.'}
          </div>
          {canCorrect && (
            <button
              className="btn secondary block mt16"
              onClick={() => {
                setValue(record.value);
                setCorrection(true);
                setError(null);
              }}
            >
              정정 요청하기
            </button>
          )}
          {pendingCorrection && (
            <div className="banner warn mt16">정정 요청이 처리 대기 중이에요.</div>
          )}
        </>
      )}
    </div>
  );
  const attachments = (
    <div className="card pad">
      <div className="row">
        <div className="q grow">사진·영상</div>
        <span className="fs13 muted fw6">선택</span>
      </div>
      <AttachmentList
        attachments={record?.attachments}
        editable={editable && !busy}
        onDelete={removeAttachment}
      />
      {editable && (
        <>
          <input
            type="file"
            accept="image/*"
            multiple
            ref={imageInput}
            className="app-file-input"
            onChange={e => selectFiles(e, 'image')}
          />
          <input
            type="file"
            accept="video/*"
            ref={videoInput}
            className="app-file-input"
            onChange={e => selectFiles(e, 'video')}
          />
          <div className="attach">
            <button
              className="add"
              type="button"
              disabled={busy}
              onClick={() => imageInput.current.click()}
            >
              <Icon name="image" />
              사진{' '}
              {(record?.attachments || []).filter(f => f.kind === 'image').length +
                pending.filter(f => f.kind === 'image').length}
              /3
            </button>
            <button
              className="add"
              type="button"
              disabled={busy}
              onClick={() => videoInput.current.click()}
            >
              <Icon name="video" />
              영상{' '}
              {(record?.attachments || []).filter(f => f.kind === 'video').length +
                pending.filter(f => f.kind === 'video').length}
              /1
            </button>
          </div>
          {pending.map((upload, index) => (
            <div className="row gap8 mt8 fs13" key={`${upload.file.name}-${index}`}>
              <Icon name={upload.kind === 'image' ? 'image' : 'video'} size={16} />
              <span className="grow">{upload.file.name}</span>
              <button
                type="button"
                className="icon-btn"
                aria-label={`${upload.file.name} 첨부 취소`}
                onClick={() => setPending(items => items.filter((_, i) => i !== index))}
              >
                <Icon name="close" size={16} />
              </button>
            </div>
          ))}
        </>
      )}
      <div className="help mt12">
        {editable
          ? '첨부는 달성 판정에 영향을 주지 않아요. 사진 10MB · 영상 1분, 100MB 이하'
          : record?.attachments?.length
            ? '첨부는 달성 판정에 영향을 주지 않아요.'
            : '첨부된 사진·영상이 없어요.'}
      </div>
    </div>
  );
  const submit = editable && (
    <div className={mode === 'web' ? 'card pad' : 'bottom-bar'}>
      <button
        className="btn primary lg block"
        type="button"
        disabled={busy || value === null || value === ''}
        onClick={() => save()}
      >
        {busy ? '저장 중…' : '저장하기'}
      </button>
      {mode === 'web' && (
        <div className="help mt12" style={{ justifyContent: 'center' }}>
          오늘 {dateText(today)} 23:59까지 수정할 수 있어요.
        </div>
      )}
    </div>
  );
  const summary = summaryOf(dashboard.summary, week.week);
  if (!week.deferred && date !== today && (mode === 'mobile' || past))
    return (
      <HistoricalRecord
        mode={mode}
        date={date}
        week={week}
        dashboard={dashboard}
        record={record}
        summary={summary}
        data={data}
        correction={correction}
        setCorrection={setCorrection}
        value={value}
        setValue={setValue}
        reason={reason}
        setReason={setReason}
        busy={busy}
        error={error}
        submitCorrection={submitCorrection}
        message={message}
      />
    );
  const kind =
    week.inputType === 'walking'
      ? 0
      : week.inputType === 'check'
        ? 1
        : week.inputType === 'count' && week.dailyTarget
          ? 2
          : week.inputType === 'count'
            ? 3
            : week.inputType === 'distance'
              ? 4
              : 5;
  const templateId = (
    mode === 'web'
      ? ['WS-07', 'WS-08', 'WS-09', 'WS-10', 'WS-11', 'WS-12']
      : ['MS-13', 'MS-14', 'MS-16', 'MS-17', 'MS-18', 'MS-19']
  )[kind];
  const findInput = root =>
    root.querySelector('.bands,.choice,.stepper,.set-row')?.closest('.card');
  const setup = root => {
    bindStudentChrome(root, { mode, user: dashboard.user, unreadCount: dashboard.unreadCount });
    const text = (selector, content) => {
      const element = root.querySelector(selector);
      if (element) element.textContent = content;
    };
    fillMission(root, week, date);
    const bottom =
      root.querySelector('.bottom-bar .btn.primary') ||
      [...root.querySelectorAll('.btn.primary')].find(button =>
        button.textContent.includes('저장'),
      );
    if (bottom) {
      bottom.disabled = busy || !editable || Boolean(validateValue(week, value));
      bottom.textContent = busy
        ? '저장 중…'
        : editable
          ? '저장하기'
          : week.deferred
            ? '조건 확인 중'
            : date > today
              ? '예정된 기록'
              : '지난 기록';
      bottom.onclick = () => save();
    }
    if (week.deferred) {
      root.querySelectorAll('.q').forEach(q => {
        if (['오늘', '12주차'].includes(q.textContent.trim())) {
          const card = q.closest('.card');
          if (card) {
            card.replaceChildren();
            const title = document.createElement('div');
            title.className = 'q';
            title.textContent = '12주차 · 확인 중';
            const note = document.createElement('div');
            note.className = 'q-sub mt8';
            note.textContent = '세부 운동과 완료 조건이 확정되면 기록을 시작할 수 있어요.';
            card.append(title, note);
          }
        }
      });
    }
    const weekly = [...root.querySelectorAll('.q')]
      .find(
        q =>
          q.textContent === '이번 주' || (isDumbbell(week) && q.textContent === `${week.week}주차`),
      )
      ?.closest('.card');
    if (weekly) {
      weekly
        .querySelectorAll('.bar i')
        .forEach(bar => (bar.style.width = `${Math.min(100, (summary.progress || 0) * 100)}%`));
      const amount = weekly.querySelector('.fw8.num-font');
      if (amount) {
        amount.replaceChildren(document.createTextNode(formatNumber(summary.total)));
        const span = document.createElement('span');
        span.className = 'fs14 muted fw7';
        span.textContent = ` / ${formatNumber(week.weeklyTarget)}${week.unit}`;
        amount.append(span);
      }
      const dayTotal = weekly.querySelector('.fw8.mt8:not(.num-font)');
      if (dayTotal && isDumbbell(week)) {
        dayTotal.textContent = `평일 ${formatNumber(summary.weekdayTotal)}일 완료`;
        const help = weekly.querySelector('.help.mt4');
        if (help)
          help.textContent = `세 종목의 목표 세트를 모두 채운 날이 ${week.weeklyTarget}일이면 이번 주 완료예요.`;
      } else if (dayTotal) {
        const plus = document.createElement('span');
        plus.className = 'muted fw7';
        plus.textContent = '+';
        dayTotal.replaceChildren(
          document.createTextNode(`평일 ${formatNumber(summary.weekdayTotal)}일 `),
          plus,
          document.createTextNode(` 주말 보충 ${formatNumber(summary.makeupDays)}일`),
        );
      }
      const chip = weekly.querySelector('.row>.chip');
      if (chip)
        chip.textContent = `${formatNumber(summary.total)} / ${formatNumber(week.weeklyTarget)}${week.unit}`;
      weekly.querySelectorAll('.legend span').forEach((element, index) => {
        const dot = element.querySelector('i')?.cloneNode(true);
        let label;
        if (index === 0) label = `평일 ${formatNumber(summary.weekdayTotal)}${week.unit}`;
        else if (index === 1) label = `주말 ${formatNumber(summary.weekendTotal)}${week.unit}`;
        else if (element.textContent.includes('남은'))
          label = `남은 ${formatNumber(summary.remaining)}${week.unit}`;
        else if (element.textContent.includes('미달'))
          label = week.dailyTarget
            ? `하루 ${formatNumber(week.dailyTarget)}${week.dailyUnit} 미달`
            : '';
        if (label !== undefined) {
          element.replaceChildren(...(dot ? [dot] : []), document.createTextNode(label));
          element.hidden = !label;
        }
      });
      const cols = weekly.querySelectorAll('.mini .col');
      const dates = [];
      for (
        let day = new Date(`${week.startDate}T00:00:00Z`);
        day.toISOString().slice(0, 10) <= week.endDate;
        day.setUTCDate(day.getUTCDate() + 1)
      )
        dates.push(day.toISOString().slice(0, 10));
      const max = Math.max(
        week.dailyTarget || 0,
        ...dashboard.records
          .filter(record => dates.includes(record.date))
          .map(record =>
            isDumbbell(week) ? Number(dailyAchieved(week, record.value)) : Number(record.value),
          ),
        1,
      );
      cols.forEach((col, index) => {
        if (!dates[index]) {
          col.hidden = true;
          return;
        }
        const saved = dashboard.records.find(record => record.date === dates[index]);
        const metric = saved
          ? isDumbbell(week)
            ? Number(dailyAchieved(week, saved.value))
            : Number(saved.value)
          : 0;
        col.querySelector('.n').textContent = saved
          ? isDumbbell(week)
            ? dailyAchieved(week, saved.value)
              ? '✓'
              : '0'
            : typeof saved.value === 'boolean'
              ? saved.value
                ? '✓'
                : '0'
              : formatNumber(saved.value)
          : '';
        const bar = col.querySelector('.b');
        const weekend = [0, 6].includes(new Date(`${dates[index]}T00:00:00Z`).getUTCDay());
        const missed = saved && week.dailyTarget && !dailyAchieved(week, saved.value);
        bar.className = `b ${!saved ? 'none' : missed ? 'goal-miss' : dates[index] === today ? 'today' : weekend ? 'we' : ''}`;
        bar.style.height = `${saved ? Math.max(6, (metric / max) * 64) : 6}px`;
        col.style.cursor = 'pointer';
        col.onclick = () => navigate(`/${mode}/records/${dates[index]}`);
      });
    }
    root.querySelectorAll('.help').forEach(help => {
      if (help.textContent.includes('23:59'))
        help.textContent = editable
          ? `오늘 ${dateText(today)} 23:59까지 수정할 수 있어요.`
          : '지난 날짜에는 직접 수정할 수 없어요. 정정 요청을 이용해 주세요.';
    });
    const header = root.querySelector('.m-hd.sub .t');
    if (header)
      header.textContent = editable ? '오늘 기록' : date > today ? '다가올 기록' : '지난 기록';
    const days = root.querySelector('.days');
    if (days) {
      const elements = [...days.children];
      for (const [index, day] of elements.entries()) {
        const d = new Date(`${week.startDate}T00:00:00Z`);
        d.setUTCDate(d.getUTCDate() + index);
        const key = d.toISOString().slice(0, 10);
        if (key > week.endDate) {
          day.hidden = true;
          continue;
        }
        const circle = day.querySelector('.c');
        if (circle) {
          circle.textContent = d.getUTCDate();
          const saved = dashboard.records.find(r => r.date === key);
          const achieved = saved && dailyAchieved(week, saved.value);
          circle.className = `c ${key === today ? 'today' : key > today ? 'future' : saved ? (achieved ? 'done' : 'miss') : 'none'}`;
        }
        day.onclick = () => navigate(`/${mode}/records/${key}`);
      }
    }
  };
  const resultClose = () => {
    setResult(null);
    navigate(`/${mode}`);
  };
  const slots = {
    dailyDumbbell: {
      selector: root =>
        isDumbbell(week)
          ? [...root.querySelectorAll('.q')]
              .find(q => q.textContent.trim() === '오늘')
              ?.closest('.card')
          : null,
      children: <DumbbellDetails week={week} value={value} title="오늘" />,
    },
    overlay: {
      selector: root => {
        if (mode !== 'mobile') return null;
        const layer = document.createElement('div');
        root.querySelector('.screen').append(layer);
        return layer;
      },
      children: result && (
        <RecordResult
          week={week}
          summary={result}
          value={normalizedValue(week, value)}
          onClose={resultClose}
        />
      ),
    },
    input: {
      selector: findInput,
      children: (
        <>
          {input.props.children}
          {error && (
            <div className="mt16">
              <ErrorNotice error={error} />
            </div>
          )}
        </>
      ),
    },
    attachments: {
      selector: root => {
        const existing = root.querySelector('.attach')?.closest('.card');
        if (existing) return existing;
        const anchor = findInput(root);
        if (!anchor) return null;
        const card = document.createElement('div');
        card.className = 'card pad';
        anchor.after(card);
        return card;
      },
      children: attachments.props.children,
    },
  };
  return (
    <>
      <TemplateSlots id={templateId} setup={setup} slots={slots} />
      {confirm && (
        <Modal
          title="입력한 수치를 확인해 주세요"
          onClose={() => setConfirm(false)}
          footer={
            <>
              <button className="btn secondary" onClick={() => setConfirm(false)}>
                다시 입력
              </button>
              <button className="btn primary" onClick={() => save(true)}>
                그대로 저장
              </button>
            </>
          }
        >
          <p className="fs14 t2">
            오늘 총 {valueLabel(week, normalizedValue(week, value))}를 입력했어요. 맞나요?
          </p>
        </Modal>
      )}
      {result && mode === 'web' && (
        <Modal
          title="기록을 저장했어요"
          onClose={() => setResult(null)}
          footer={
            <button
              className="btn primary block"
              onClick={() => {
                setResult(null);
                navigate(`/${mode}`);
              }}
            >
              확인
            </button>
          }
        >
          <div className="result">
            <div className={`badge ${summaryOf(result, week.week).complete ? '' : 'part'}`}>
              <Icon name="check" size={40} />
            </div>
            <h3>{summaryOf(result, week.week).complete ? '이번 주 완료!' : '오늘도 기록했어요'}</h3>
            <p>
              {valueLabel(week, normalizedValue(week, value))}
              <br />
              {summaryOf(result, week.week).complete
                ? '이번 주 목표를 채웠어요.'
                : '조금씩 꾸준히 이어가요.'}
            </p>
          </div>
        </Modal>
      )}
      {correction && (
        <Modal title="정정 요청하기" onClose={() => !busy && setCorrection(false)}>
          <form onSubmit={submitCorrection}>
            <div className="banner warn">승인되기 전까지 현재 기록과 집계는 바뀌지 않아요.</div>
            <div className="mt20">
              <ValueInput
                week={week}
                value={value}
                onChange={setValue}
                disabled={busy}
                savedValue={record?.value ?? null}
              />
            </div>
            <div className="field mt20">
              <label htmlFor="correction-reason">정정 사유</label>
              <div className="input" style={{ height: 'auto', padding: 12 }}>
                <textarea
                  id="correction-reason"
                  rows={3}
                  value={reason}
                  onChange={e => setReason(e.target.value)}
                  required
                  placeholder="기록을 바꾸려는 이유를 알려 주세요."
                />
              </div>
            </div>
            {error && (
              <div className="mt16">
                <ErrorNotice error={error} />
              </div>
            )}
            <button className="btn primary block mt20" disabled={busy}>
              {busy ? '요청 중…' : '정정 요청 보내기'}
            </button>
          </form>
        </Modal>
      )}
      {message && (
        <div className="runtime-feedback" role="status">
          {message}
        </div>
      )}
    </>
  );
}
