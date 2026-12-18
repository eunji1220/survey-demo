import { useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, signInWithEmailAndPassword, signOut } from 'firebase/auth';
import { addDoc, collection, getDocs, query, where, serverTimestamp } from 'firebase/firestore';
import QRCode from 'qrcode';
import { auth, db } from './firebase.js';
import { QUESTIONS, AGES, ATTENDS } from './questions.js';

const mean = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : 0);
const ms = (t) => (t && t.toMillis ? t.toMillis() : Number.MAX_SAFE_INTEGER);
const pct = (x) => Math.round(x * 100);
const pad = (n) => String(n).padStart(2, '0');
const fmtTime = (t) => {
  const d = new Date(ms(t));
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

function calc(res, cohort) {
  const n = res.length;
  const cap = Number(cohort.capacity) || 0;
  const qAvg = QUESTIONS.map((q) => mean(res.map((r) => r[q.id])));
  const qHigh = QUESTIONS.map((q) => (n ? res.filter((r) => r[q.id] >= 4).length / n : 0));
  const dist = QUESTIONS.map((q) => [1, 2, 3, 4, 5].map((s) => res.filter((r) => r[q.id] === s).length));
  const overall = mean(res.map((r) => mean(QUESTIONS.map((q) => r[q.id]))));
  const ageStats = AGES.map((a) => {
    const g = res.filter((r) => r.age === a);
    return { age: a, n: g.length, avg: mean(g.map((r) => mean(QUESTIONS.map((q) => r[q.id])))) };
  }).filter((x) => x.n > 0);
  return { n, cap, rate: cap ? pct(n / cap) : null, qAvg, qHigh, dist, overall, ageStats };
}

function Bars({ items, max, h = 150 }) {
  return (
    <div className="bars">
      {items.map((it, i) => (
        <div className="bar-col" key={i}>
          <div className="bar-val">{it.text}</div>
          <div className="bar-track" style={{ height: h }}>
            <div className="bar" style={{ height: (it.value / max) * 100 + '%' }} />
          </div>
          <div className="bar-label">{it.label}</div>
        </div>
      ))}
    </div>
  );
}

function Login() {
  const [email, setEmail] = useState('');
  const [pw, setPw] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  async function go(e) {
    e.preventDefault();
    setBusy(true);
    setErr('');
    try {
      await signInWithEmailAndPassword(auth, email.trim(), pw);
    } catch (x) {
      setErr('이메일이나 비밀번호를 다시 확인해 주세요.');
      setBusy(false);
    }
  }

  return (
    <div className="login-wrap">
      <form className="card login" onSubmit={go}>
        <h2>만족도 조사 관리</h2>
        <p>담당자만 들어올 수 있어요.</p>
        <label className="field">
          <span>담당자 이메일</span>
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="username" />
        </label>
        <label className="field">
          <span>비밀번호</span>
          <input type="password" value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="current-password" />
        </label>
        {err && <div className="error">{err}</div>}
        <button type="submit" className="btn" disabled={busy}>
          로그인
        </button>
      </form>
    </div>
  );
}

function NewCohort({ onSaved, onCancel }) {
  const [f, setF] = useState({ org: '', course: '정리수납 교육', round: '', start: '', end: '', capacity: '' });
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  async function save() {
    if (!f.course.trim() || !f.round.trim() || !f.start || !f.end) {
      setErr('별표(*) 칸을 모두 채워 주세요.');
      return;
    }
    setBusy(true);
    setErr('');
    try {
      const ref = await addDoc(collection(db, 'cohorts'), {
        org: f.org.trim(),
        course: f.course.trim(),
        round: f.round.trim(),
        start: f.start,
        end: f.end,
        capacity: f.capacity === '' ? null : Number(f.capacity),
        createdAt: serverTimestamp(),
      });
      onSaved(ref.id);
    } catch (e) {
      setErr('저장하지 못했어요. 잠시 뒤 다시 눌러 주세요.');
      setBusy(false);
    }
  }

  return (
    <div className="card form">
      <label className="field">
        <span>기관 이름</span>
        <input value={f.org} onChange={set('org')} placeholder="예: 행복나눔복지관" />
      </label>
      <label className="field">
        <span>과정명 <b className="req">*</b></span>
        <input value={f.course} onChange={set('course')} />
      </label>
      <label className="field">
        <span>회차 <b className="req">*</b></span>
        <input value={f.round} onChange={set('round')} placeholder="예: 2026년 3기" />
      </label>
      <label className="field">
        <span>시작일 <b className="req">*</b></span>
        <input type="date" value={f.start} onChange={set('start')} />
      </label>
      <label className="field">
        <span>종료일 <b className="req">*</b></span>
        <input type="date" value={f.end} onChange={set('end')} />
      </label>
      <label className="field">
        <span>정원(명)</span>
        <input type="number" min="0" value={f.capacity} onChange={set('capacity')} />
        <small>응답률 계산에 써요</small>
      </label>
      {err && <div className="error">{err}</div>}
      <div className="row">
        <button type="button" className="btn" onClick={save} disabled={busy}>
          저장
        </button>
        <button type="button" className="btn ghost" onClick={onCancel}>
          취소
        </button>
      </div>
    </div>
  );
}

function copyText(text) {
  if (navigator.clipboard && navigator.clipboard.writeText) {
    return navigator.clipboard.writeText(text);
  }
  const t = document.createElement('textarea');
  t.value = text;
  document.body.appendChild(t);
  t.select();
  document.execCommand('copy');
  document.body.removeChild(t);
  return Promise.resolve();
}

function Detail({ id, cohort }) {
  const [tab, setTab] = useState(1);
  const [res, setRes] = useState(null);
  const [qr, setQr] = useState('');
  const [copied, setCopied] = useState('');
  const link = `${window.location.origin}/?c=${id}`;
  const org = cohort.org || '우리 기관';
  const kakao = `[${org}] ${cohort.course} 만족도 조사\n\n${cohort.round} 교육에 함께해 주셔서 감사합니다.\n더 좋은 교육을 위해 1분만 의견을 들려주세요.\n(이름·전화번호는 묻지 않아요)\n\n👉 ${link}`;

  useEffect(() => {
    setTab(1);
    setRes(null);
    (async () => {
      const snap = await getDocs(query(collection(db, 'responses'), where('cohortId', '==', id)));
      setRes(snap.docs.map((d) => d.data()));
    })();
    QRCode.toDataURL(link, { width: 600, margin: 2 }).then(setQr);
  }, [id]);

  const st = useMemo(() => (res ? calc(res, cohort) : null), [res, cohort]);

  function doCopy(key, text) {
    copyText(text).then(() => {
      setCopied(key);
      setTimeout(() => setCopied(''), 1500);
    });
  }

  function downloadCsv() {
    const esc = (v) => '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"';
    const head = ['응답일시', ...QUESTIONS.map((q) => q.short), '연령대', '참여 정도', '좋았던 점', '바라는 점'];
    const rows = [...res]
      .sort((a, b) => ms(a.createdAt) - ms(b.createdAt))
      .map((r) => [fmtTime(r.createdAt), ...QUESTIONS.map((q) => r[q.id]), r.age, r.attend, r.good, r.wish]);
    const csv = '\uFEFF' + [head, ...rows].map((row) => row.map(esc).join(',')).join('\r\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `${cohort.course}_${cohort.round}_응답.csv`.replace(/[\\/:*?"<>|]/g, '-');
    a.click();
    URL.revokeObjectURL(url);
  }

  const empty = res && res.length === 0;
  const Empty = () => <div className="card">아직 응답이 없어요. ① 탭에서 링크를 카톡으로 보내 보세요.</div>;
  const rateText = st && st.rate !== null ? st.rate + '%' : '-';
  const goods = res ? res.map((r) => r.good).filter((x) => x && x.trim()) : [];
  const wishes = res ? res.map((r) => r.wish).filter((x) => x && x.trim()) : [];
  const tabs = ['① 링크·QR·카톡', '② 통계', '③ 주관식', '④ 결과보고서'];

  return (
    <div>
      <h2 className="detail-title no-print">
        {cohort.course} {cohort.round} · {cohort.start} ~ {cohort.end}
      </h2>
      <div className="tabs no-print">
        {tabs.map((t, i) => (
          <button type="button" key={i} className={'tab' + (tab === i + 1 ? ' on' : '')} onClick={() => setTab(i + 1)}>
            {t}
          </button>
        ))}
      </div>

      {tab === 1 && (
        <div className="grid2">
          <div>
            <div className="card">
              <h3>설문 링크</h3>
              <div className="box">{link}</div>
              <button type="button" className="btn" onClick={() => doCopy('link', link)}>
                {copied === 'link' ? '복사했어요 ✔' : '링크 복사'}
              </button>
            </div>
            <div className="card">
              <h3>카톡으로 보낼 문구</h3>
              <div className="box pre">{kakao}</div>
              <button type="button" className="btn" onClick={() => doCopy('kakao', kakao)}>
                {copied === 'kakao' ? '복사했어요 ✔' : '카톡 문구 복사'}
              </button>
            </div>
          </div>
          <div className="card center">
            <h3>QR코드 (교육장에 붙이기)</h3>
            {qr && <img className="qr" src={qr} alt="QR코드" />}
            <div>
              <a className="btn" href={qr} download="QR코드.png">
                QR 그림 내려받기
              </a>
            </div>
            <p className="count">
              지금까지 응답 {st ? st.n : 0}명 · 응답률 {rateText}
            </p>
          </div>
        </div>
      )}

      {tab !== 1 && !res && <div className="card">불러오는 중…</div>}
      {tab !== 1 && empty && <Empty />}

      {tab === 2 && st && !empty && (
        <div>
          <div className="stats4">
            <div className="stat"><div className="stat-label">응답 수</div><div className="stat-num">{st.n}명</div></div>
            <div className="stat"><div className="stat-label">응답률</div><div className="stat-num">{rateText}</div></div>
            <div className="stat"><div className="stat-label">전체 만족도 평균</div><div className="stat-num">{st.overall.toFixed(1)}점</div><div className="stat-sub">5점 만점</div></div>
            <div className="stat"><div className="stat-label">교육 내용 만족(4~5점)</div><div className="stat-num">{pct(st.qHigh[0])}%</div></div>
          </div>
          <div className="card">
            <h3>문항별 평균 (5점 만점)</h3>
            <Bars max={5} items={QUESTIONS.map((q, i) => ({ label: q.short, value: st.qAvg[i], text: st.qAvg[i].toFixed(1) }))} />
          </div>
          <div className="grid3">
            {QUESTIONS.map((q, i) => (
              <div className="card" key={q.id}>
                <h4>{q.short} 평균 {st.qAvg[i].toFixed(1)}</h4>
                <Bars h={90} max={Math.max(...st.dist[i], 1)} items={st.dist[i].map((c, k) => ({ label: k + 1 + '점', value: c, text: c + '명' }))} />
              </div>
            ))}
          </div>
          <div className="card">
            <h3>연령대별 평균</h3>
            <Bars max={5} items={st.ageStats.map((a) => ({ label: `${a.age} (${a.n}명)`, value: a.avg, text: a.avg.toFixed(1) }))} />
          </div>
          <button type="button" className="btn" onClick={downloadCsv}>엑셀(CSV) 내려받기</button>
        </div>
      )}

      {tab === 3 && st && !empty && (
        <div className="grid2">
          <div className="card">
            <h3>좋았던 점</h3>
            {goods.map((t, i) => <p className="opinion" key={i}>{t}</p>)}
          </div>
          <div className="card">
            <h3>바라는 점</h3>
            {wishes.map((t, i) => <p className="opinion" key={i}>{t}</p>)}
          </div>
        </div>
      )}

      {tab === 4 && st && !empty && (
        <div>
          <div className="note no-print">
            <span>아래 두 칸에 의견을 쓰고 인쇄를 누른 뒤, 프린터를 PDF로 저장으로 고르면 보고서 파일이 만들어져요.</span>
            <button type="button" className="btn" onClick={() => window.print()}>인쇄 / PDF 저장</button>
          </div>
          <div className="paper">
            <h1>{cohort.course} 만족도 조사 결과보고</h1>
            <table className="rtable info">
              <tbody>
                <tr><th>사업명</th><td>{cohort.course} ({cohort.round})</td></tr>
                <tr><th>기관</th><td>{org}</td></tr>
                <tr><th>교육 기간</th><td>{cohort.start} ~ {cohort.end}</td></tr>
                <tr><th>조사 방법</th><td>온라인 설문(카카오톡 링크), 익명</td></tr>
                <tr><th>응답 수</th><td>{st.n}명{st.cap ? ` (정원 ${st.cap}명 · 응답률 ${st.rate}%)` : ''}</td></tr>
                <tr><th>전체 만족도</th><td>{st.overall.toFixed(1)}점 / 5점</td></tr>
              </tbody>
            </table>
            <h3>1. 문항별 결과</h3>
            <div className="rrow">
              <table className="rtable">
                <thead><tr><th>문항</th><th>평균</th><th>4~5점 비율</th></tr></thead>
                <tbody>
                  {QUESTIONS.map((q, i) => (
                    <tr key={q.id}><td>{q.short}</td><td>{st.qAvg[i].toFixed(1)}</td><td>{pct(st.qHigh[i])}%</td></tr>
                  ))}
                </tbody>
              </table>
              <Bars h={80} max={5} items={QUESTIONS.map((q, i) => ({ label: q.short, value: st.qAvg[i], text: st.qAvg[i].toFixed(1) }))} />
            </div>
            <h3>2. 이용자 의견</h3>
            <div className="rrow">
              <div>
                <b>좋았던 점</b>
                {goods.slice(0, 4).map((t, i) => <p className="ropinion" key={i}>· {t}</p>)}
              </div>
              <div>
                <b>바라는 점</b>
                {wishes.slice(0, 4).map((t, i) => <p className="ropinion" key={i}>· {t}</p>)}
              </div>
            </div>
            <h3>3. 담당자 의견</h3>
            <textarea className="report-box" placeholder="결과를 보고 느낀 점을 써 주세요." />
            <h3>4. 개선 계획</h3>
            <textarea className="report-box" placeholder="다음 회차에 바꿀 점을 써 주세요." />
            <div className="sign">작성일 {new Date().toLocaleDateString('ko-KR')} · 담당자 ____________ (인)</div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function Admin() {
  const [user, setUser] = useState(undefined);
  const [cohorts, setCohorts] = useState([]);
  const [sel, setSel] = useState(null);
  const [adding, setAdding] = useState(false);

  useEffect(() => onAuthStateChanged(auth, (u) => setUser(u || null)), []);

  async function load(selectId) {
    const snap = await getDocs(collection(db, 'cohorts'));
    const list = snap.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => ms(b.createdAt) - ms(a.createdAt));
    setCohorts(list);
    if (selectId) setSel(selectId);
    else if (list.length) setSel((cur) => cur || list[0].id);
  }

  useEffect(() => {
    if (user) load();
  }, [user]);

  if (user === undefined) return <div className="login-wrap"><p>불러오는 중…</p></div>;
  if (!user) return <Login />;

  const current = cohorts.find((c) => c.id === sel);

  return (
    <div className="admin">
      <div className="admin-bar no-print">
        <div className="admin-bar-title">정리수납 만족도 조사 관리</div>
        <div className="admin-bar-user">
          <span>{user.email}</span>
          <button type="button" className="btn light" onClick={() => signOut(auth)}>로그아웃</button>
        </div>
      </div>
      <div className="admin-main">
        <div className="side no-print">
          <button type="button" className="btn wide" onClick={() => setAdding(true)}>+ 새 회차 만들기</button>
          {adding && (
            <NewCohort
              onCancel={() => setAdding(false)}
              onSaved={(id) => {
                setAdding(false);
                load(id);
              }}
            />
          )}
          {cohorts.map((c) => (
            <button type="button" key={c.id} className={'cohort-card' + (c.id === sel ? ' on' : '')} onClick={() => setSel(c.id)}>
              <div className="cohort-course">{c.course}</div>
              <div className="cohort-sub">{c.round} · {c.start}</div>
            </button>
          ))}
        </div>
        <div className="content">{current && <Detail id={current.id} cohort={current} />}</div>
      </div>
    </div>
  );
}
