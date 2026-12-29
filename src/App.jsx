import { useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { auth, loginWithGoogle, logoutUser } from './firebase';
import './styles.css';

function extractHtmlPreview(text) {
  const match = text.match(/```html([\s\S]*?)```/i) || text.match(/<!doctype html[\s\S]*<\/html>/i);
  if (!match) return '';
  return match[1] ? match[1].trim() : match[0].trim();
}

export default function App() {
  const [user, setUser] = useState(null);
  const [loadingAuth, setLoadingAuth] = useState(true);
  const [apiKey, setApiKey] = useState('');
  const [draftKey, setDraftKey] = useState('');
  const [mode, setMode] = useState('chat');
  const [prompt, setPrompt] = useState('');
  const [messages, setMessages] = useState([]);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    return onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      setLoadingAuth(false);
      if (currentUser) {
        const saved = localStorage.getItem(`zkol_key_${currentUser.uid}`) || '';
        setApiKey(saved);
        setDraftKey(saved);
      } else {
        setApiKey('');
        setDraftKey('');
      }
    });
  }, []);

  const lastPreview = useMemo(() => {
    for (let i = messages.length - 1; i >= 0; i--) {
      if (messages[i].role === 'model') {
        const html = extractHtmlPreview(messages[i].parts?.[0]?.text || '');
        if (html) return html;
      }
    }
    return '';
  }, [messages]);

  if (loadingAuth) {
    return (
      <div className="gate-wrap">
        <div className="gate-card">
          <div className="brand"><span className="brand-dot" /><h1>zkol ai</h1></div>
          <p className="muted">جاري التحقق من الحساب...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="gate-wrap">
        <div className="gate-card">
          <div className="brand"><span className="brand-dot" /><h1>zkol ai</h1></div>
          <p className="muted">سجّل دخولك بحساب Google للمتابعة إلى بوابة المفاتيح.</p>
          <button className="btn btn-red" style={{ width: '100%' }} onClick={loginWithGoogle}>
            تسجيل الدخول باستخدام Google
          </button>
        </div>
      </div>
    );
  }

  if (!apiKey) {
    return (
      <div className="gate-wrap">
        <div className="gate-card">
          <div className="brand"><span className="brand-dot" /><h1>zkol ai</h1></div>
          <p className="muted">إضافة مفتاح Gemini API مطلوبة لحسابك ({user.email}).</p>
          <input
            className="input"
            type="password"
            value={draftKey}
            onChange={(e) => setDraftKey(e.target.value)}
            placeholder="AIza..."
          />
          <div className="row">
            <button
              className="btn btn-red"
              onClick={() => {
                const clean = draftKey.trim();
                if (!clean) return;
                localStorage.setItem(`zkol_key_${user.uid}`, clean);
                setApiKey(clean);
              }}
            >
              حفظ والدخول
            </button>
            <button className="btn btn-ghost" onClick={logoutUser}>خروج</button>
          </div>
        </div>
      </div>
    );
  }

  async function sendMessage(e) {
    e.preventDefault();
    if (!prompt.trim() || busy) return;
    const nextHistory = [...messages, { role: 'user', parts: [{ text: prompt.trim() }] }];
    setMessages(nextHistory);
    setPrompt('');
    setBusy(true);
    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messages: nextHistory, userApiKey: apiKey, mode }),
      });
      const data = await res.json();
      const reply = res.ok ? data.reply : `خطأ: ${data.error || res.status}`;
      setMessages([...nextHistory, { role: 'model', parts: [{ text: reply }] }]);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand" style={{ margin: 0 }}>
          <span className="brand-dot" />
          <strong style={{ fontSize: '1.1rem' }}>zkol ai</strong>
          <span className="muted" style={{ margin: 0, fontSize: '0.82rem' }}>{user.email}</span>
        </div>
        <div className="row">
          <button className={`btn ${mode === 'chat' ? 'active' : ''}`} onClick={() => setMode('chat')}>محادثة</button>
          <button className={`btn ${mode === 'coding' ? 'active' : ''}`} onClick={() => setMode('coding')}>Coding</button>
          <button className="btn" onClick={() => { localStorage.removeItem(`zkol_key_${user.uid}`); setApiKey(''); }}>
            تغيير API
          </button>
          <button className="btn btn-ghost" onClick={logoutUser}>خروج</button>
        </div>
      </header>

      <div className={`workspace ${mode === 'coding' && lastPreview ? 'coding-split' : ''}`}>
        <div className="messages">
          {messages.length === 0 && (
            <div className="msg model">
              أهلاً بك في <strong>zkol ai</strong>. اختر وضع <strong>محادثة</strong> أو <strong>Coding</strong> وابدأ.
            </div>
          )}
          {messages.map((m, i) => (
            <div key={i} className={`msg ${m.role}`}>
              {m.parts?.[0]?.text}
            </div>
          ))}
        </div>

        {mode === 'coding' && lastPreview && (
          <div className="preview-box">
            <iframe title="preview" srcDoc={lastPreview} sandbox="allow-scripts" />
          </div>
        )}
      </div>

      <form className="composer" onSubmit={sendMessage}>
        <input
          className="input"
          style={{ margin: 0, flex: 1 }}
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          placeholder={mode === 'coding' ? 'اطلب كوداً أو صفحة HTML...' : 'اكتب رسالتك...'}
        />
        <button className="btn btn-red" style={{ flex: '0 0 auto' }} disabled={busy}>
          {busy ? '...' : 'إرسال'}
        </button>
      </form>
    </div>
  );
}
