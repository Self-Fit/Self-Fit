import React, { useCallback, useEffect, useRef, useState } from 'react';
import originalIcons from './design-icons.json';
import {
  api,
  navigate,
  DesignTemplate,
  useResource,
  ErrorNotice,
  Loading,
  Modal,
  Icon,
  useSession,
} from './shared';
import { WeekModal, useChallengeCorrections } from './student-ui';
import { isDumbbell, dumbbellValueText } from './dumbbell-values.js';
import { enablePush, reconcilePush } from './push.js';
import {
  dateText,
  dateRange,
  dayIndex,
  formatNumber,
  summaryOf,
  weekLabel,
  programLabel,
  valueLabel,
  dailyAchieved,
} from './student-utils';
import {
  insertArchivedBanner,
  insertChallengeEntry,
  insertInvitationBanner,
} from './challenges/student.js';

const missionIconNames = [
  'walking',
  'stretch',
  'rope',
  'plank',
  'squat',
  'stairs',
  'dumbbell',
  'running',
  'exercise',
  'exercise',
  'exercise',
  'dumbbell',
];
function missionIcon(root, week) {
  const icon = root.querySelector('.ico-wrap svg');
  if (icon) icon.innerHTML = originalIcons[missionIconNames[week - 1]] || originalIcons.dumbbell;
}
const value = (root, selector, text) => {
  const element = root.querySelector(selector);
  if (element) element.textContent = text ?? '';
};
function correctionValue(root, selector, week, recordValue) {
  const element = root.querySelector(selector);
  if (!element) return;
  element.textContent = isDumbbell(week)
    ? dumbbellValueText(week, recordValue)
    : valueLabel(week, recordValue);
  element.classList.toggle('dumbbell-value-detail', isDumbbell(week));
}
function firstText(element, text) {
  if (!element) return;
  const node = [...element.childNodes].find(
    node => node.nodeType === Node.TEXT_NODE && node.textContent.trim(),
  );
  if (node) node.textContent = String(text);
  else element.prepend(document.createTextNode(String(text)));
}
function click(element, fn) {
  if (!element) return;
  element.style.cursor = 'pointer';
  element.setAttribute('tabindex', '0');
  if (element.tagName !== 'BUTTON' && element.tagName !== 'A')
    element.setAttribute('role', 'button');
  element.onclick = fn;
  element.onkeydown = event => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      fn(event);
    }
  };
}
function errorMessage(root, error) {
  let box = root.querySelector('[data-live-error]');
  if (!box) {
    box = document.createElement('div');
    box.className = 'banner red mt16';
    box.dataset.liveError = 'true';
    box.setAttribute('role', 'alert');
    (
      root.querySelector('main') ||
      root.querySelector('.page') ||
      root.querySelector('.scroll')
    ).prepend(box);
  }
  box.textContent = error.message;
}
export function bindStudentChrome(root, { mode, user, onLogout, unreadCount = 0 }) {
  root.querySelectorAll('.w-foot').forEach(e => (e.textContent = '서비스 문의 · 체육부'));
  root.querySelectorAll('.avatar').forEach(e => (e.textContent = user.name.slice(0, 1)));
  const userBlock = root.querySelector('.w-user');
  if (userBlock) {
    firstText(userBlock, user.name);
    click(userBlock, () => navigate(`/${mode}/me`));
  }
  const routes = ['', '/records', '/me'];
  root.querySelectorAll('.w-nav a').forEach((link, index) => {
    link.href = `/${mode}${routes[index] || ''}`;
    link.onclick = e => {
      e.preventDefault();
      navigate(link.getAttribute('href'));
    };
  });
  root
    .querySelectorAll('.tabbar button')
    .forEach(
      (button, index) => (button.onclick = () => navigate(`/${mode}${routes[index] || ''}`)),
    );
  click(root.querySelector('[aria-label="알림"]'), () => navigate(`/${mode}/notifications`));
  click(root.querySelector('[aria-label="뒤로"]'), () => navigate(`/${mode}`));
  root.querySelectorAll('.dot').forEach(e => {
    e.hidden = !unreadCount;
  });
}
function dailyClass(week, saved, date, today) {
  const achieved = saved && dailyAchieved(week, saved.value);
  return date === today
    ? 'today'
    : date > today
      ? 'future'
      : saved
        ? achieved
          ? 'done'
          : 'miss'
        : 'none';
}
function chip(week, score, today) {
  return week.deferred
    ? '확인 중'
    : score.complete
      ? '완료'
      : today < week.startDate
        ? '예정'
        : today <= week.endDate
          ? '진행 중'
          : '미완료';
}
function fillWeekResults(root, data, mode, onWeek) {
  const { program, summary } = data;
  const container = root.querySelector(mode === 'web' ? '.sched' : '.list.mt12');
  if (!container) return;
  const example = container.firstElementChild.cloneNode(true);
  container.replaceChildren();
  for (const week of program.weeks) {
    const score = summaryOf(summary, week.week);
    const row = example.cloneNode(true);
    missionIcon(row, week.week);
    if (mode === 'web') {
      firstText(row.querySelector('.no'), `${week.week}주차`);
      value(row, 'b', week.title);
      value(row, 'p', weekLabel(week, score, program.today));
      const dot = row.querySelector('.no i');
      if (dot) dot.style.background = week.color;
    } else {
      value(row, '.k', `${week.week}주차 · ${week.title}`);
      value(row, '.sub', weekLabel(week, score, program.today));
    }
    const badge = row.querySelector('.chip');
    if (badge) {
      badge.textContent = chip(week, score, program.today);
      badge.className = `chip ${score.complete ? 'g' : ''}`;
    }
    const icon = row.querySelector('.ico-wrap');
    if (icon) icon.classList.toggle('g', Boolean(score.complete));
    click(row, () => onWeek(week));
    container.append(row);
  }
}
function fillRoadmap(root, data, mode, onWeek) {
  const path = root.querySelector('.path');
  if (!path) return;
  root.querySelectorAll('.q').forEach(title => {
    if (!title.textContent.endsWith('로드맵')) return;
    title.textContent = `${data.program.weeks.length}주 로드맵`;
    const period = title.parentElement?.querySelector('span');
    if (period)
      period.textContent = `${dateText(data.program.startDate)} – ${dateText(data.program.endDate)}`;
  });
  const nodes = [...path.querySelectorAll('.nrow')].map(n => n.cloneNode(true));
  const weekCard = path.querySelector('.wk-card')?.cloneNode(true);
  const { program, summary } = data;
  path.replaceChildren();
  path.classList.add('live-roadmap');
  const offset = mode === 'web' ? 64 : 56;
  for (const [index, week] of program.weeks.entries()) {
    const row = nodes[index % nodes.length].cloneNode(true);
    const node = row.querySelector('.node');
    const score = summaryOf(summary, week.week);
    const state =
      week.deferred || program.today < week.startDate
        ? 'lock'
        : score.complete
          ? 'done'
          : program.today <= week.endDate
            ? 'cur'
            : 'miss';
    node.className = `node ${state}`;
    [...node.childNodes]
      .filter(n => n.nodeType !== Node.ELEMENT_NODE || !n.classList?.contains('cap'))
      .forEach(n => n.remove());
    if (state === 'done') {
      const check = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      check.setAttribute('viewBox', '0 0 24 24');
      check.setAttribute('class', 'i');
      check.setAttribute('fill', 'none');
      check.setAttribute('stroke', 'currentColor');
      check.setAttribute('stroke-width', '3');
      check.setAttribute('stroke-linecap', 'round');
      check.setAttribute('stroke-linejoin', 'round');
      check.innerHTML = originalIcons.check;
      node.prepend(check);
    } else node.prepend(document.createTextNode(week.week));
    const cap = node.querySelector('.cap');
    const title = document.createElement('span');
    title.className = 'roadmap-title';
    title.textContent = week.title;
    cap.replaceChildren(title, cap.querySelector('em'));
    node.setAttribute('aria-label', `${week.week}주차 · ${week.title}`);
    cap.title = week.title;
    value(cap, 'em', weekLabel(week, score, program.today));
    cap.querySelector('em').className = score.complete ? 'ok' : state === 'miss' ? 'no' : '';
    const x = [-offset, 0, offset, 0][index % 4];
    row.style.transform = `translateX(${x}px)`;
    row.style.setProperty('--roadmap-offset', `${Math.abs(x)}px`);
    cap.className = `cap ${x > 0 ? 'l' : 'r'}`;
    click(node, () => onWeek(week));
    if (index > 0 && dateRange(program.weeks[index - 1].endDate, week.startDate).length > 2) {
      const rest = document.createElement('div');
      rest.className = 'rest';
      rest.textContent = '쉬는 기간 · 쉬어요';
      path.append(rest);
    }
    path.append(row);
    if (
      weekCard &&
      ((program.status === 'upcoming' && index === 0) ||
        (week.startDate <= program.today && program.today <= week.endDate))
    ) {
      const card = weekCard.cloneNode(true);
      fillLiveWeekCard(card, week, score, program, data.records, mode, onWeek);
      path.append(card);
    }
  }
}
function fillSummaryStats(root, data) {
  const { program, summary, records } = data;
  const current = program.weeks.find(
    w => w.startDate <= program.today && w.endDate >= program.today,
  );
  const score = current && summaryOf(summary, current.week);
  const nextWeek = program.weeks.find(w => w.startDate > program.today);
  const until = nextWeek ? dateRange(program.today, nextWeek.startDate).length - 1 : 0;
  const makeup = (summary.weeks || []).reduce((sum, w) => sum + (w.makeupDays || 0), 0);
  const incomplete =
    program.weeks
      .filter(w => !w.deferred && program.today > w.endDate && !summaryOf(summary, w.week).complete)
      .map(w => w.week)
      .join(', ') || '없음';
  root.querySelectorAll('.stat').forEach(stat => {
    const label = stat.querySelector('.l')?.textContent;
    const display = stat.querySelector('.v');
    if (label === '완료한 주차') {
      firstText(display, summary.completedWeeks);
      value(display, 'small', `/ ${program.weeks.length}주`);
    }
    if (label === '기록한 날') {
      firstText(display, records.length);
      value(display, 'small', ` / ${program.activityDates.length}일`);
    }
    if (label === '주말 보충') firstText(display, makeup);
    if (label === '미완료') firstText(display, incomplete);
    if (label === '다음 주차') {
      firstText(display, nextWeek ? `${nextWeek.week}주차` : '—');
      value(stat, '.d', nextWeek ? `${dateText(nextWeek.startDate)} · ${nextWeek.title}` : '');
    }
    if (label === '시작까지') firstText(display, `D-${until}`);
    if (label === '이번 주') {
      firstText(
        display,
        current?.deferred
          ? '확인 중'
          : current
            ? formatNumber(score?.total)
            : programLabel(program),
      );
      value(
        display,
        'small',
        current && !current.deferred
          ? ` / ${formatNumber(current.weeklyTarget)}${current.unit}`
          : '',
      );
    }
  });
  firstText(
    root.querySelector('.summary .big'),
    program.status === 'upcoming' ? `D-${until}` : summary.completedWeeks,
  );
  value(root, '.summary .big small', ` / ${program.weeks.length}주`);
  value(
    root,
    '.summary .grow b',
    current
      ? `${current.week}주차 진행 중`
      : program.status === 'upcoming'
        ? `${dateText(program.startDate)} 시작`
        : programLabel(program),
  );
  value(
    root,
    '.summary .grow .fs12',
    `${data.user.targetType === 'required' ? '필수' : '선택'} 참여 · ${data.user.grade}학년 ${data.user.classNumber}반`,
  );
  root.querySelectorAll('.wkbar').forEach(bar => {
    const example = bar.firstElementChild?.cloneNode(true) || document.createElement('i');
    bar.replaceChildren(
      ...program.weeks.map(w => {
        const i = example.cloneNode(true);
        i.className = summaryOf(summary, w.week).complete
          ? 'd'
          : current?.week === w.week
            ? 'c'
            : program.today > w.endDate && !w.deferred
              ? 'x'
              : '';
        return i;
      }),
    );
  });
  return { current, score, makeup, incomplete };
}

function fillLiveWeekCard(card, week, score, program, records, mode, onWeek) {
  if (!card || !week) return;
  value(card, '.top b', `${week.week}주차 · ${week.title}`);
  value(card, '.top span', `${dateText(week.startDate)} – ${dateText(week.endDate)}`);
  value(card, '.q', `${week.week}주차 · ${week.title}`);
  value(card, '.fs13.muted', `${dateText(week.startDate)} – ${dateText(week.endDate)}`);
  value(card, '.fs13.t2,.fs14.t2', week.description);
  value(
    card,
    '.num-font',
    week.deferred
      ? '세부 조건 확인 중'
      : `${formatNumber(score?.total)} / ${formatNumber(week.weeklyTarget)}${week.unit}`,
  );
  const bar = card.querySelector('.bar i');
  if (bar) bar.style.width = `${Math.min(100, (score?.progress || 0) * 100)}%`;
  card.querySelectorAll('.legend span').forEach((element, index) => {
    if (index < 2)
      element.textContent = week.deferred
        ? '—'
        : `${index === 0 ? '평일' : '주말'} ${formatNumber(index === 0 ? score?.weekdayTotal : score?.weekendTotal)}${week.unit}`;
  });
  const days = card.querySelector('.days');
  if (days) {
    const sample = days.firstElementChild?.cloneNode(true);
    if (sample) {
      days.replaceChildren();
      for (const date of dateRange(week.startDate, week.endDate)) {
        const day = sample.cloneNode(true),
          saved = records.find(r => r.date === date);
        day.className = `day ${[0, 6].includes(dayIndex(date)) ? 'we-l' : ''}`;
        const circle = day.querySelector('.c');
        circle.textContent = Number(date.slice(-2));
        circle.className = `c ${dailyClass(week, saved, date, program.today)}`;
        [...day.childNodes].filter(n => n.nodeType === Node.TEXT_NODE).forEach(n => n.remove());
        day.append(
          document.createTextNode(['일', '월', '화', '수', '목', '금', '토'][dayIndex(date)]),
        );
        click(day, () => navigate(`/${mode}/records/${date}`));
        days.append(day);
      }
    }
  }
  const button = card.querySelector('.btn.primary');
  if (button) {
    if (week.deferred) button.textContent = '세부 조건 확인 중';
    button.disabled =
      program.today < week.startDate || program.today > week.endDate || week.deferred;
    button.onclick = () => navigate(`/${mode}/today`);
  }
  const preview = card.querySelector('.btn.secondary');
  if (preview) preview.onclick = () => onWeek(week);
}

export function HomeScreen({ mode, data, onLogout, invitations = 0, onLeaveArchive }) {
  const [selected, setSelected] = useState(null);
  const { program, summary, records } = data;
  const id =
    mode === 'web'
      ? program.status === 'ended'
        ? 'WS-06'
        : program.status === 'rest'
          ? 'WS-05'
          : 'WS-04'
      : program.status === 'rest'
        ? 'MS-10'
        : program.status === 'upcoming'
          ? 'MS-08'
          : 'MS-09';
  const setup = useCallback(
    root => {
      bindStudentChrome(root, { mode, user: data.user, onLogout, unreadCount: data.unreadCount });
      value(root, '.page-sub', `${program.weeks.length}주 동안 매주 하나의 운동을 완료해요.`);
      if (program.archived)
        insertArchivedBanner(root, { mode, title: program.title, onLeave: onLeaveArchive });
      else
        insertInvitationBanner(root, {
          mode,
          count: invitations,
          onOpen: () => navigate(`/${mode}/challenges`),
        });
      const { current, score, makeup, incomplete } = fillSummaryStats(root, data);
      if (program.status === 'ended') {
        if (mode === 'web') {
          value(root, '.w-title h1', `${summary.completedWeeks} / ${program.weeks.length}주 완료`);
          value(
            root,
            '.w-title p',
            `${dateText(program.startDate)}부터 ${dateText(program.endDate)}까지 ${records.length}일 기록했어요.`,
          );
          click(root.querySelector('.w-title .btn'), () => navigate(`/${mode}/records`));
          fillWeekResults(root, data, mode, setSelected);
        } else {
          value(root, '.page-sub', '챌린지가 종료됐어요. 주차를 눌러 기록을 확인해요.');
          fillRoadmap(root, data, mode, setSelected);
        }
      } else {
        value(root, '.w-title h1', `안녕하세요, ${data.user.name} 님`);
        value(
          root,
          '.w-title p',
          current
            ? `오늘은 ${current.week}주차예요. 이번 주 기록을 확인해요.`
            : program.status === 'upcoming'
              ? `${dateText(program.startDate)}에 챌린지가 시작돼요.`
              : '이번 주는 쉬는 주예요.',
        );
        fillRoadmap(root, data, mode, setSelected);
        const currentCard = root.querySelector('.sticky .card');
        const shownWeek = current || program.weeks.find(w => w.startDate > program.today);
        if (currentCard && shownWeek)
          fillLiveWeekCard(
            currentCard,
            shownWeek,
            summaryOf(summary, shownWeek.week),
            program,
            records,
            mode,
            setSelected,
          );
        if (program.status === 'rest') {
          const previous = program.weeks.filter(w => w.endDate < program.today).at(-1);
          const next = program.weeks.find(w => w.startDate > program.today);
          const restText =
            previous && next
              ? `${dateText(previous.endDate)} 이후 ${dateText(next.startDate)} 전까지 쉬는 기간이에요. 기록과 운동 알림이 없어요.`
              : '이번 주는 쉬는 기간이에요.';
          value(root, '.w-title h1', '이번 주는 쉬어요');
          value(root, '.w-title p', restText);
          value(root, '.card.pad.mt16 .fs13.t2', restText);
        }
        root.querySelectorAll('.btn.primary').forEach(button => {
          if (button.textContent.includes('오늘')) {
            button.disabled = !current || current.deferred;
            button.onclick = () => navigate(`/${mode}/today`);
          }
        });
        const recent = [...root.querySelectorAll('.q')].find(e => e.textContent === '최근 알림');
        if (recent) {
          const card = recent.closest('.card');
          const list = card.querySelector('.stack');
          if (list) {
            list.replaceChildren();
            const empty = document.createElement('p');
            empty.className = 'fs13 muted';
            empty.textContent = data.unreadCount
              ? `읽지 않은 알림 ${data.unreadCount}개`
              : '새로운 알림이 없어요.';
            list.append(empty);
          }
          click(card.querySelector('a'), () => navigate(`/${mode}/notifications`));
        }
      }
      if (program.week12Pending) {
        const place = root.querySelector(mode === 'web' ? '.banner.line div' : '.banner.line div');
        if (place) place.textContent += ' 12주차 조건 확인 전까지 전체 완료 판정은 보류돼요.';
      }
    },
    [mode, data, onLogout, invitations, onLeaveArchive],
  );
  if (selected && mode === 'mobile')
    return (
      <WeekModal
        week={selected}
        summary={summaryOf(summary, selected.week)}
        {...{ records, mode }}
        today={program.today}
        challengeId={program.challengeId}
        onClose={() => setSelected(null)}
      />
    );
  return (
    <>
      <DesignTemplate {...{ id, setup }} />
      {selected && (
        <WeekModal
          week={selected}
          summary={summaryOf(summary, selected.week)}
          {...{ records, mode }}
          today={program.today}
          challengeId={program.challengeId}
          onClose={() => setSelected(null)}
        />
      )}
    </>
  );
}

export function RecordsScreen({ mode, data, onLogout, onLeaveArchive }) {
  const [selected, setSelected] = useState(null),
    [filter, setFilter] = useState('all');
  const corrections = useChallengeCorrections(data, data.program.challengeId);
  const id = mode === 'web' ? 'WS-14' : 'MS-29';
  const setup = useCallback(
    root => {
      bindStudentChrome(root, { mode, user: data.user, onLogout, unreadCount: data.unreadCount });
      if (data.program.archived)
        insertArchivedBanner(root, { mode, title: data.program.title, onLeave: onLeaveArchive });
      const { program, summary } = data;
      const items = [...program.weeks]
        .filter(
          w =>
            filter === 'all' ||
            (filter === 'complete' && summaryOf(summary, w.week).complete) ||
            (filter === 'incomplete' &&
              !summaryOf(summary, w.week).complete &&
              !w.deferred &&
              program.today > w.endDate),
        )
        .reverse();
      const counts = [
        program.weeks.length,
        program.weeks.filter(w => summaryOf(summary, w.week).complete).length,
        program.weeks.filter(
          w => !w.deferred && program.today > w.endDate && !summaryOf(summary, w.week).complete,
        ).length,
      ];
      root.querySelectorAll('.pills button').forEach((button, index) => {
        value(button, '.n', counts[index]);
        button.classList.toggle('on', ['all', 'complete', 'incomplete'][index] === filter);
        button.onclick = () => setFilter(['all', 'complete', 'incomplete'][index]);
      });
      const list = mode === 'web' ? root.querySelector('tbody') : root.querySelector('.list.mt12');
      const example = list.firstElementChild.cloneNode(true);
      list.replaceChildren();
      for (const week of items) {
        const row = example.cloneNode(true),
          score = summaryOf(summary, week.week);
        missionIcon(row, week.week);
        const requests = (corrections.data?.corrections || []).filter(
          c => week.startDate <= c.date && week.endDate >= c.date,
        );
        if (mode === 'web') {
          const cells = row.querySelectorAll('td');
          value(cells[0], 'b', `${week.week}주차 · ${week.title}`);
          value(cells[0], '.fs12', `${dateText(week.startDate)} – ${dateText(week.endDate)}`);
          cells[1].textContent = week.deferred ? '조건 확인 중' : week.description;
          cells[2].textContent = week.deferred
            ? '—'
            : `${formatNumber(score.weekdayTotal)}${week.unit}`;
          cells[3].textContent = week.deferred
            ? '—'
            : `${formatNumber(score.weekendTotal)}${week.unit}`;
          cells[4].textContent = week.deferred
            ? '—'
            : `${formatNumber(score.total)} / ${formatNumber(week.weeklyTarget)}${week.unit}`;
          cells[5].textContent = requests.some(r => r.status === 'pending')
            ? '처리 중'
            : requests.length
              ? `${requests.length}건`
              : '';
          value(cells[6], '.chip', chip(week, score, program.today));
          cells[6].querySelector('.chip').className =
            `chip ${score.complete ? 'g' : week.startDate <= program.today && program.today <= week.endDate ? 'blue' : ''}`;
        } else {
          value(row, '.k', `${week.week}주차 · ${week.title}`);
          value(
            row,
            '.sub',
            `${dateText(week.startDate)} – ${dateText(week.endDate)} · ${weekLabel(week, score, program.today)}`,
          );
          value(row, '.chip', chip(week, score, program.today));
          row.querySelector('.chip').className = `chip ${score.complete ? 'g' : ''}`;
        }
        const icon = row.querySelector('.ico-wrap');
        if (icon) icon.className = `ico-wrap ${score.complete ? 'g' : ''}`;
        click(row, () => setSelected(week));
        list.append(row);
      }
      if (!items.length) {
        const empty = document.createElement(mode === 'web' ? 'tr' : 'div');
        if (mode === 'web') {
          const cell = document.createElement('td');
          cell.colSpan = 8;
          cell.className = 'empty';
          cell.textContent = '해당하는 주차가 없어요.';
          empty.append(cell);
        } else {
          empty.className = 'empty';
          empty.textContent = '해당하는 주차가 없어요.';
        }
        list.append(empty);
      }
      const pending = (corrections.data?.corrections || []).filter(
        c => c.status === 'pending',
      ).length;
      if (mode === 'web') {
        value(root, '.w-title .chip', pending);
        click(root.querySelector('.w-title .btn'), () => navigate(`/${mode}/corrections`));
      } else {
        const request = root.querySelector('.list.mt20');
        value(
          request,
          '.sub',
          `처리 중 ${pending}건 · 전체 ${corrections.data?.corrections?.length || 0}건`,
        );
        click(request.querySelector('.li'), () => navigate(`/${mode}/corrections`));
      }
    },
    [mode, data, onLogout, filter, corrections.data, onLeaveArchive],
  );
  if (selected && mode === 'mobile')
    return (
      <WeekModal
        week={selected}
        summary={summaryOf(data.summary, selected.week)}
        records={data.records}
        today={data.program.today}
        challengeId={data.program.challengeId}
        mode={mode}
        onClose={() => setSelected(null)}
      />
    );
  return (
    <>
      <DesignTemplate {...{ id, setup }} />
      {selected && (
        <WeekModal
          week={selected}
          summary={summaryOf(data.summary, selected.week)}
          records={data.records}
          today={data.program.today}
          challengeId={data.program.challengeId}
          mode={mode}
          onClose={() => setSelected(null)}
        />
      )}
    </>
  );
}

function profile(root, user) {
  root.querySelectorAll('.avatar').forEach(e => (e.textContent = user.name.slice(0, 1)));
  const card = root.querySelector('.card[style*="align-items:center"]');
  if (card) {
    value(card, '.grow .fw8', user.name);
    value(card, '.grow .muted', `${user.studentNumber} · ${user.grade}학년 ${user.classNumber}반`);
    const badge = card.querySelector('.chip');
    if (badge)
      badge.textContent = `${user.targetType === 'required' ? '필수' : '선택'} · ${user.participating ? '참여 중' : '미참여'}`;
  }
}
export function SettingsScreen({
  mode,
  data,
  onLogout,
  settingsOnly = false,
  install = false,
  logout = false,
  mine = null,
  onSwitchChallenge,
}) {
  const passwordValues = useRef(['', '', '']);
  const [message, setMessage] = useState('');
  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(() => setMessage(''), 6000);
    return () => clearTimeout(timer);
  }, [message]);
  const resource = useResource(mode === 'web' || settingsOnly ? '/student/settings' : null);
  const { setUser } = useSession();
  const id = install
    ? 'MS-04'
    : logout
      ? 'MS-39'
      : mode === 'web'
        ? 'WS-17'
        : settingsOnly
          ? 'MS-38'
          : 'MS-36';
  const setup = useCallback(
    root => {
      bindStudentChrome(root, { mode, user: data.user, onLogout, unreadCount: data.unreadCount });
      profile(root, data.user);
      const go = path => navigate(`/${mode}${path}`);
      if (settingsOnly || install || logout)
        click(root.querySelector('[aria-label="뒤로"]'), () => go('/me'));
      if (logout) {
        const buttons = root.querySelectorAll('.dialog .btn');
        buttons[0].onclick = () => go('/me');
        buttons[1].onclick = () => onLogout().catch(error => errorMessage(root, error));
        return;
      }
      if (install) {
        root.querySelectorAll('button').forEach(button => {
          if (button.textContent.includes('다음') || button.textContent.includes('나중'))
            button.onclick = () => go('/me');
          if (button.textContent.includes('알림 켜기')) button.onclick = () => go('/settings');
        });
        return;
      }
      if (mode === 'web' || !settingsOnly)
        insertChallengeEntry(root, {
          mode,
          mine,
          onOpen: () => go('/challenges'),
          onSwitch: onSwitchChallenge,
        });
      if (mode === 'mobile' && !settingsOnly) {
        root.querySelectorAll('.li.link').forEach(item => {
          const text = item.querySelector('.k')?.textContent;
          if (text === '비밀번호 변경') click(item, () => go('/password'));
          if (text === '알림 설정') click(item, () => go('/settings'));
          if (text === '홈 화면에 추가하기') click(item, () => go('/install'));
          if (text === '로그아웃') click(item, () => go('/logout'));
        });
        return;
      }
      if (mode === 'web') {
        const logoutButton = [...root.querySelectorAll('button')].find(b =>
          b.textContent.includes('로그아웃'),
        );
        click(logoutButton, () => onLogout().catch(error => errorMessage(root, error)));
        const inputs = [...root.querySelectorAll('input[type="password"]')];
        inputs.forEach((input, index) => {
          input.value = passwordValues.current[index];
          input.id = `profile-password-${index}`;
          input.autocomplete = index === 0 ? 'current-password' : 'new-password';
          input.closest('.field').querySelector('label').htmlFor = input.id;
        });
        const submit = [...root.querySelectorAll('button')].find(b =>
          b.textContent.includes('변경하기'),
        );
        if (message) {
          const notice = document.createElement('div');
          notice.className = 'banner g mt16';
          notice.setAttribute('role', 'status');
          notice.textContent = message;
          submit.after(notice);
        }
        let busy = false;
        const refresh = () => {
          const current = inputs[0].value,
            password = inputs[1].value,
            confirm = inputs[2].value;
          submit.disabled =
            busy ||
            !current ||
            password.length < 8 ||
            !/[A-Za-z]/.test(password) ||
            !/[0-9]/.test(password) ||
            password === data.user.studentNumber ||
            password !== confirm;
          submit.classList.toggle('disabled', submit.disabled);
        };
        inputs.forEach(
          input =>
            (input.oninput = () => {
              passwordValues.current = inputs.map(field => field.value);
              refresh();
            }),
        );
        refresh();
        submit.onclick = async () => {
          if (submit.disabled) return;
          busy = true;
          refresh();
          try {
            const result = await api('/auth/change-password', {
              method: 'POST',
              body: { currentPassword: inputs[0].value, newPassword: inputs[1].value },
            });
            passwordValues.current = ['', '', ''];
            inputs.forEach(input => (input.value = ''));
            setMessage('비밀번호를 변경했어요.');
            setUser(result.user);
          } catch (error) {
            errorMessage(root, error);
          } finally {
            busy = false;
            refresh();
          }
        };
      }
      const settings = resource.data;
      if (!settings) {
        if (resource.error) errorMessage(root, resource.error);
        return;
      }
      const toggles = [...root.querySelectorAll('.toggle')];
      toggles.forEach((toggle, index) => {
        if (index === 1) return;
        toggle.setAttribute('aria-disabled', 'true');
        toggle.title = '항상 켜져 있어요';
        toggle.style.pointerEvents = 'none';
      });
      const weekend = toggles[1];
      if (weekend) {
        weekend.classList.toggle('on', settings.weekendReminder);
        weekend.setAttribute('role', 'switch');
        weekend.setAttribute('aria-checked', settings.weekendReminder);
        weekend.setAttribute('aria-label', '주말 보충 알림');
        click(weekend, async () => {
          try {
            await api('/student/settings', {
              method: 'PATCH',
              body: { weekendReminder: !settings.weekendReminder },
            });
            resource.refresh();
          } catch (error) {
            errorMessage(root, error);
          }
        });
      }
      const enable = root.querySelector('.banner .act'),
        banner = enable?.closest('.banner');
      let active = true,
        busy = false,
        version = 0;
      const showEnabled = registered => {
        if (!active || !root.isConnected) return;
        if (registered) {
          banner?.classList.remove('warn');
          banner?.classList.add('g');
          const text = banner?.querySelector('div');
          if (text) text.textContent = '이 브라우저의 알림이 켜져 있어요.';
        }
        if (enable) enable.hidden = registered;
      };
      if (enable)
        click(enable, async () => {
          if (busy || enable.disabled) return;
          busy = true;
          const attempt = ++version;
          enable.disabled = true;
          root.querySelector('[data-live-error]')?.remove();
          try {
            const registered = await enablePush(api, settings, { isCurrent: () => active });
            if (active && attempt === version) showEnabled(registered);
          } catch (error) {
            if (active && attempt === version) errorMessage(root, error);
          } finally {
            busy = false;
            if (active && attempt === version) enable.disabled = false;
          }
        });
      const checking = ++version;
      if (enable) enable.disabled = true;
      reconcilePush(api, data.user, { isCurrent: () => active })
        .then(registered => {
          if (active && checking === version) showEnabled(registered);
        })
        .catch(error => {
          if (active && checking === version) errorMessage(root, error);
        })
        .finally(() => {
          if (active && checking === version && enable) enable.disabled = false;
        });
      return () => {
        active = false;
      };
    },
    [
      mode,
      data,
      onLogout,
      settingsOnly,
      install,
      logout,
      resource.data,
      resource.error,
      setUser,
      message,
      mine,
      onSwitchChallenge,
    ],
  );
  return <DesignTemplate {...{ id, setup }} />;
}

export function NotificationsScreen({ mode, data, onLogout }) {
  const resource = useResource('/student/notifications', data.unreadCount);
  const empty = resource.data?.notifications?.length === 0;
  const id = mode === 'web' ? 'WS-16' : empty ? 'MS-35' : 'MS-34';
  const setup = useCallback(
    root => {
      bindStudentChrome(root, {
        mode,
        user: data.user,
        onLogout,
        unreadCount: resource.data?.unreadCount || 0,
      });
      const load = resource.data?.notifications || [];
      let container;
      if (mode === 'web') {
        value(root, '.w-title h1', `안녕하세요, ${data.user.name} 님`);
        value(root, '.w-title p', programLabel(data.program));
        if (data.program) fillSummaryStats(root, data);
        else root.querySelectorAll('.stats').forEach(stats => stats.remove());
        container = [...root.querySelectorAll('.view>div')].find(
          el => el.style.position === 'absolute',
        );
      } else container = root.querySelector('.scroll');
      if (!container) return;
      const sample = container.querySelector('.noti')?.cloneNode(true);
      if (!empty) {
        container.querySelectorAll('.noti,.glabel').forEach(el => el.remove());
        for (const notification of load) {
          const row = sample?.cloneNode(true);
          if (!row) continue;
          row.classList.toggle('unread', !notification.readAt);
          value(row, '.tx b', notification.title);
          value(row, '.tx p', notification.body);
          value(
            row,
            '.tx span',
            new Date(notification.createdAt).toLocaleString('ko-KR', { timeZone: 'Asia/Seoul' }),
          );
          const dot = row.querySelector('.ud');
          if (dot) dot.hidden = Boolean(notification.readAt);
          click(row, async () => {
            try {
              await api(`/student/notifications/${notification.id}/read`, {
                method: 'POST',
                body: {},
              });
              resource.refresh();
            } catch (error) {
              errorMessage(root, error);
            }
            if (notification.type === 'invitation' || notification.type === 'enrollment')
              navigate(`/${mode}/challenges`);
          });
          container.append(row);
        }
      }
      if (empty && mode === 'web') {
        container.querySelectorAll('.noti,.glabel').forEach(el => el.remove());
        const box = document.createElement('div');
        box.className = 'empty';
        const title = document.createElement('b');
        title.textContent = '아직 알림이 없어요';
        box.append(title);
        container.append(box);
      }
      if (resource.error) {
        container.querySelectorAll('.noti,.glabel').forEach(el => el.remove());
        errorMessage(root, resource.error);
      }
      root.querySelectorAll('button').forEach(button => {
        if (button.textContent.includes('모두 읽음'))
          button.onclick = async () => {
            try {
              await api('/student/notifications/read-all', { method: 'POST', body: {} });
              resource.refresh();
            } catch (error) {
              errorMessage(root, error);
            }
          };
      });
    },
    [mode, data, onLogout, resource.data, resource.error, empty],
  );
  return <DesignTemplate {...{ id, setup }} />;
}

export function CorrectionsScreen({ mode, data, onLogout }) {
  const resource = useChallengeCorrections(data, data.program.challengeId);
  const [filter, setFilter] = useState('all'),
    [selected, setSelected] = useState(null);
  const id = mode === 'web' ? 'WS-15' : selected ? 'MS-32' : 'MS-31';
  const setup = useCallback(
    root => {
      bindStudentChrome(root, { mode, user: data.user, onLogout, unreadCount: data.unreadCount });
      const requests = resource.data?.corrections || [];
      const label = status =>
        ({ pending: '처리 중', approved: '승인', rejected: '반려' })[status] || status;
      const tone = status => ({ pending: 'warn', approved: 'g', rejected: 'red' })[status] || '';
      const timestamp = stamp =>
        stamp ? new Date(stamp).toLocaleString('ko-KR', { timeZone: 'Asia/Seoul' }) : '—';
      if (selected && mode === 'mobile') {
        const week =
          data.program.weeks.find(
            w => w.startDate <= selected.date && w.endDate >= selected.date,
          ) || {};
        const badge = root.querySelector('.page>.row .chip');
        badge.textContent = label(selected.status);
        badge.className = `chip lg ${tone(selected.status)}`;
        value(
          root,
          '.page>.row .muted',
          selected.decidedAt ? `${timestamp(selected.decidedAt)} 처리` : '처리 대기 중',
        );
        value(root, '.page>.fw8', `${week.week}주차 · ${dateText(selected.date)} ${week.title}`);
        correctionValue(root, '.diff .bf b', week, selected.beforeValue);
        correctionValue(root, '.diff .af b', week, selected.requestedValue);
        const banner = root.querySelector('.banner');
        banner.className = `banner ${tone(selected.status)} mt16`;
        value(
          banner,
          'div',
          selected.status === 'rejected'
            ? `반려 사유: ${selected.decisionReason}`
            : selected.status === 'approved'
              ? '승인되어 기록과 집계에 반영됐어요.'
              : '승인 전까지 원래 기록이 유지돼요.',
        );
        const events = root.querySelectorAll('.tl .ev');
        events[0].className = `ev ${tone(selected.status)}`;
        value(events[0], 'b', label(selected.status));
        value(
          events[0],
          'span',
          selected.decidedAt
            ? `${timestamp(selected.decidedAt)} · 체육 담당 선생님`
            : '담당 선생님의 확인을 기다리고 있어요.',
        );
        value(events[1], 'span', `${timestamp(selected.createdAt)} · ${data.user.name}`);
        value(events[1], 'p', selected.reason);
        events[2].remove();
        click(root.querySelector('[aria-label="뒤로"]'), () => setSelected(null));
        return;
      }
      const counts = [
        requests.length,
        requests.filter(r => r.status === 'pending').length,
        requests.filter(r => r.status !== 'pending').length,
      ];
      root.querySelectorAll('.seg button').forEach((button, index) => {
        button.textContent = `${['전체', '처리 중', '완료'][index]} ${counts[index]}`;
        button.classList.toggle('on', ['all', 'pending', 'done'][index] === filter);
        button.onclick = () => setFilter(['all', 'pending', 'done'][index]);
      });
      const list = root.querySelector(mode === 'web' ? 'tbody' : '.stack.gap12');
      const sample = list.firstElementChild.cloneNode(true);
      list.replaceChildren();
      const items = requests.filter(
        r =>
          filter === 'all' ||
          (filter === 'pending' && r.status === 'pending') ||
          (filter === 'done' && r.status !== 'pending'),
      );
      for (const item of items) {
        const week =
          data.program.weeks.find(w => w.startDate <= item.date && w.endDate >= item.date) || {};
        const row = sample.cloneNode(true);
        const badge = row.querySelector('.chip');
        badge.textContent = label(item.status);
        badge.className = `chip ${tone(item.status)}`;
        if (mode === 'web') {
          const cells = row.querySelectorAll('td');
          cells[1].textContent = `${dateText(item.date, true)} · ${week.title}`;
          correctionValue(cells[2], 's', week, item.beforeValue);
          cells[3].textContent = isDumbbell(week)
            ? dumbbellValueText(week, item.requestedValue)
            : valueLabel(week, item.requestedValue);
          cells[3].classList.toggle('dumbbell-value-detail', isDumbbell(week));
          cells[4].textContent = item.reason;
          if (item.decisionReason) {
            const reason = document.createElement('div');
            reason.className = 'fs12 rtext mt4';
            reason.textContent = `반려 사유: ${item.decisionReason}`;
            cells[4].append(reason);
          }
          cells[5].textContent = timestamp(item.createdAt);
          cells[6].textContent = timestamp(item.decidedAt);
        } else {
          value(row, '.row .muted', timestamp(item.createdAt));
          value(row, 'b.fs15', `${week.week}주차 · ${dateText(item.date)} ${week.title}`);
          correctionValue(row, '.bf b', week, item.beforeValue);
          correctionValue(row, '.af b', week, item.requestedValue);
          click(row, () => setSelected(item));
        }
        list.append(row);
      }
      if (!items.length) {
        const box = document.createElement(mode === 'web' ? 'tr' : 'div');
        const empty = mode === 'web' ? document.createElement('td') : box;
        if (mode === 'web') {
          empty.colSpan = 7;
          box.append(empty);
        }
        empty.className = 'empty';
        empty.textContent = resource.loading ? '불러오는 중이에요.' : '정정 요청이 없어요.';
        list.append(box);
      }
      if (resource.error) errorMessage(root, resource.error);
    },
    [mode, data, onLogout, resource.data, resource.error, filter, selected],
  );
  return <DesignTemplate {...{ id, setup }} />;
}
