import React, { useCallback, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import {
  SessionProvider,
  useSession,
  useLocation,
  useViewportMode,
  navigate,
  api,
  Loading,
  ErrorNotice,
  DesignTemplate,
  templates,
} from './shared';
import { Login, PasswordChange } from './auth';
import StudentApp from './student';
import TeacherApp from './teacher';
import { logoutWithPush, reconcilePush } from './push.js';
import './design.css';
import './app.css';

function DesignPreview({ id }) {
  const originalLogo = new URLSearchParams(window.location.search).has('original');
  const setup = useCallback(
    root => {
      const scroller = root.querySelector('#gs');
      if (scroller) {
        if (id.startsWith('MT')) scroller.scrollLeft = 120;
        if (id === 'WT-03') {
          const selected = scroller.querySelector('.sq.sel');
          if (selected) {
            const fixed = scroller.querySelector('.stick').offsetWidth;
            const score = scroller.querySelector('.score-c').offsetWidth;
            scroller.scrollLeft +=
              selected.getBoundingClientRect().left -
              scroller.getBoundingClientRect().left -
              fixed -
              (scroller.clientWidth - fixed - score) / 2;
          }
        }
      }
    },
    [id],
  );
  return (
    <>
      <div className="preview-controls">
        <b>디자인 검수용 · 예시 데이터</b>
        <select
          aria-label="디자인 화면"
          value={id}
          onChange={e => navigate(`/design/${e.target.value}${originalLogo ? '?original' : ''}`)}
        >
          {Object.values(templates).map(t => (
            <option key={t.id} value={t.id}>
              {t.id} {t.title}
            </option>
          ))}
        </select>
        <a
          href={originalLogo ? `/design/${id}` : `/design/${id}?original`}
          onClick={e => {
            e.preventDefault();
            navigate(e.currentTarget.getAttribute('href'));
          }}
        >
          {originalLogo ? '새 로고 보기' : '원본 로고 비교'}
        </a>
        <a
          href="/"
          onClick={e => {
            e.preventDefault();
            navigate('/');
          }}
        >
          실제 서비스
        </a>
      </div>
      <div className="design-preview">
        <DesignTemplate {...{ id, setup, originalLogo }} />
      </div>
    </>
  );
}
function App() {
  const location = useLocation();
  const viewport = useViewportMode();
  const { user, loading, error } = useSession();
  const pathname = location.split('?')[0];
  const match = pathname.match(/^\/(web|mobile)(\/.*)?$/);
  const design = pathname.match(/^\/design\/([MW][ST]-\d{2})$/);
  const mode = match?.[1];
  const path = match?.[2] || '/';
  // The screen width picks the template set: an address without a prefix, or with the other one, moves over keeping the rest.
  const redirect =
    design || pathname === '/design' || mode === viewport
      ? null
      : `/${viewport}${(mode ? match[2] : pathname.replace(/^\/$/, '')) || ''}${location.slice(pathname.length)}`;
  useEffect(() => {
    if (redirect) navigate(redirect, true);
  }, [redirect]);
  const role = user?.role;
  const [pushError, setPushError] = useState(null);
  // Keep the identity stable: template-driven screens rebuild their DOM whenever this prop changes.
  const logout = useCallback(async () => {
    await logoutWithPush(api);
    window.location.assign(`/${mode}${role === 'teacher' ? '/admin' : ''}/login`);
  }, [mode, role]);
  useEffect(() => {
    let active = true;
    setPushError(null);
    if (user)
      reconcilePush(api, user, { isCurrent: () => active }).catch(() => {
        if (active)
          setPushError(
            new Error('브라우저 알림을 확인하지 못했어요. 알림 설정에서 다시 시도해 주세요.'),
          );
      });
    return () => {
      active = false;
    };
  }, [user?.id, role, user?.mustChangePassword]);
  useEffect(() => {
    document.title = design ? `${design[1]} · Self Fit 디자인 검수` : 'Self Fit 챌린지';
  }, [pathname]);
  if (design) return <DesignPreview id={design[1]} />;
  if (pathname === '/design') return <DesignPreview id="MS-09" />;
  if (redirect) return null;
  if (loading) return <Loading />;
  if (error)
    return (
      <div className="mode-picker">
        <ErrorNotice error={error} retry={() => window.location.reload()} />
      </div>
    );
  if (!user) return <Login mode={mode} teacher={path.startsWith('/admin')} />;
  if (user.mustChangePassword || path === '/password/setup' || path === '/password')
    return <PasswordChange mode={mode} first={user.mustChangePassword} />;
  if (user.role === 'teacher')
    return (
      <>
        {pushError && <ErrorNotice error={pushError} />}
        <TeacherApp {...{ mode, user }} onLogout={logout} />
      </>
    );
  return (
    <>
      {pushError && <ErrorNotice error={pushError} />}
      <StudentApp {...{ mode, user, path }} onLogout={logout} />
    </>
  );
}
createRoot(document.getElementById('root')).render(
  <SessionProvider>
    <App />
  </SessionProvider>,
);
