import { useEffect, useState } from 'react';
import { doc, getDoc, addDoc, collection, serverTimestamp } from 'firebase/firestore';
import { db } from './firebase.js';
import { QUESTIONS, SCALE, AGES, ATTENDS } from './questions.js';

function getCohortId() {
  return new URLSearchParams(window.location.search).get('c');
}

function isDone(c) {
  try {
    return !!c && localStorage.getItem('done_' + c) === '1';
  } catch (e) {
    return false;
  }
}

function Thanks() {
  return (
    <div className="survey">
      <div className="card center">
        <div className="big-emoji">🙏</div>
        <h2>응답해 주셔서 감사합니다</h2>
        <p>보내 주신 의견은 더 좋은 교육을 만드는 데 소중히 쓰겠습니다.</p>
      </div>
    </div>
  );
}

function NotFound() {
  return (
    <div className="survey">
      <div className="card center">
        <h2>설문을 찾을 수 없어요</h2>
        <p>받으신 링크가 맞는지 담당자에게 확인해 주세요.</p>
      </div>
    </div>
  );
}

export default function Survey() {
  const c = getCohortId();
  const [status, setStatus] = useState(isDone(c) ? 'done' : c ? 'loading' : 'notfound');
  const [cohort, setCohort] = useState(null);
  const [ans, setAns] = useState({});
  const [age, setAge] = useState('');
  const [attend, setAttend] = useState('');
  const [good, setGood] = useState('');
  const [wish, setWish] = useState('');
  const [error, setError] = useState('');
  const [sending, setSending] = useState(false);

  useEffect(() => {
    if (status !== 'loading') return;
    (async () => {
      try {
        const snap = await getDoc(doc(db, 'cohorts', c));
        if (snap.exists()) {
          setCohort(snap.data());
          setStatus('ready');
        } else {
          setStatus('notfound');
        }
      } catch (e) {
        setStatus('notfound');
      }
    })();
  }, []);

  if (status === 'done') return <Thanks />;
  if (status === 'notfound') return <NotFound />;
  if (status === 'loading') return <div className="survey"><p className="center">불러오는 중…</p></div>;

  async function submit() {
    const missing = QUESTIONS.some((q) => !ans[q.id]) || !age || !attend;
    if (missing) {
      setError('별표(*) 문항에 모두 답해 주세요.');
      return;
    }
    setError('');
    setSending(true);
    try {
      const data = { cohortId: c };
      QUESTIONS.forEach((q) => (data[q.id] = ans[q.id]));
      data.age = age;
      data.attend = attend;
      data.good = good.trim().slice(0, 200);
      data.wish = wish.trim().slice(0, 200);
      data.createdAt = serverTimestamp();
      await addDoc(collection(db, 'responses'), data);
      try {
        localStorage.setItem('done_' + c, '1');
      } catch (e) {}
      setStatus('done');
    } catch (e) {
      setError('보내지 못했어요. 잠시 뒤 다시 눌러 주세요.');
      setSending(false);
    }
  }

  return (
    <div className="survey">
      <div className="hero">
        <div className="hero-org">{cohort.org || '우리 기관'}</div>
        <h1>{cohort.course} 만족도 조사</h1>
        <div className="hero-sub">
          {cohort.round} · {cohort.start} ~ {cohort.end}
        </div>
      </div>

      <div className="notice">
        이름·전화번호는 묻지 않아요(익명). 응답은 교육을 좋게 만드는 데만 쓰고, 사업이 끝나면 1년 뒤 지웁니다. 1분이면 끝나요.
      </div>

      {QUESTIONS.map((q, i) => (
        <div className="card" key={q.id}>
          <div className="q-title">
            {i + 1}. {q.text} <span className="req">*</span>
          </div>
          <div className="scale">
            {SCALE.map((label, k) => (
              <button
                type="button"
                key={k}
                className={'scale-btn' + (ans[q.id] === k + 1 ? ' on' : '')}
                onClick={() => setAns({ ...ans, [q.id]: k + 1 })}
              >
                <span className="scale-num">{k + 1}</span>
                <span className="scale-txt">{label}</span>
              </button>
            ))}
          </div>
        </div>
      ))}

      <div className="card">
        <div className="q-title">
          7. 연령대를 골라 주세요. <span className="req">*</span>
        </div>
        <div className="chips">
          {AGES.map((a) => (
            <button type="button" key={a} className={'chip' + (age === a ? ' on' : '')} onClick={() => setAge(a)}>
              {a}
            </button>
          ))}
        </div>
      </div>

      <div className="card">
        <div className="q-title">
          8. 교육에 얼마나 참여하셨나요? <span className="req">*</span>
        </div>
        <div className="chips">
          {ATTENDS.map((a) => (
            <button type="button" key={a} className={'chip' + (attend === a ? ' on' : '')} onClick={() => setAttend(a)}>
              {a}
            </button>
          ))}
        </div>
      </div>

      <div className="card">
        <div className="q-title">9. 좋았던 점을 자유롭게 써 주세요.</div>
        <textarea className="textarea" maxLength={200} rows={4} placeholder="200자까지" value={good} onChange={(e) => setGood(e.target.value)} />
      </div>

      <div className="card">
        <div className="q-title">10. 바라는 점이나 아쉬웠던 점을 써 주세요.</div>
        <textarea className="textarea" maxLength={200} rows={4} placeholder="200자까지" value={wish} onChange={(e) => setWish(e.target.value)} />
      </div>

      {error && <div className="error">{error}</div>}

      <button type="button" className="btn big-btn" onClick={submit} disabled={sending}>
        {sending ? '보내는 중…' : '제출하기'}
      </button>
    </div>
  );
}
