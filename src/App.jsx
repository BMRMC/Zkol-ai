import { useEffect, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { auth, loginWithGoogle, logoutUser } from './firebase';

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

  if (loadingAuth) return <div style={{ padding: 24 }}>جاري التحقق من الحساب...</div>;

  if (!user) {
    return (
      <div style={{ padding: 24, fontFamily: 'sans-serif' }}>
        <h1>zkol ai</h1>
        <button onClick={loginWithGoogle}>تسجيل الدخول باستخدام Google</button>
      </div>
    );
  }

  if (!apiKey) {
    return (
      <div style={{ padding: 24, fontFamily: 'sans-serif' }}>
        <h2>إضافة مفتاح Gemini API مطلوبة</h2>
        <input
          type="password"
          value={draftKey}
          onChange={(e) => setDraftKey(e.target.value)}
          placeholder="AIza..."
        />
        <button
          onClick={() => {
            const clean = draftKey.trim();
            if (!clean) return;
            localStorage.setItem(`zkol_key_${user.uid}`, clean);
            setApiKey(clean);
          }}
        >
          حفظ والدخول
        </button>
        <button onClick={logoutUser}>تسجيل خروج</button>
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
    <div style={{ padding: 16, fontFamily: 'sans-serif' }}>
      <header style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 16 }}>
        <strong>zkol ai</strong>
        <span>{user.email}</span>
        <button onClick={() => setMode('chat')}>محادثة</button>
        <button onClick={() => setMode('coding')}>Coding</button>
        <button onClick={() => { localStorage.removeItem(`zkol_key_${user.uid}`); setApiKey(''); }}>
          تغيير API
        </button>
        <button onClick={logoutUser}>خروج</button>
      </header>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 16 }}>
        {messages.map((m, i) => (
          <div key={i} style={{ padding: 10, border: '1px solid #444', borderRadius: 8 }}>
            <strong>{m.role === 'user' ? 'أنت' : 'zkol ai'}:</strong> {m.parts?.[0]?.text}
          </div>
        ))}
      </div>
      <form onSubmit={sendMessage} style={{ display: 'flex', gap: 8 }}>
        <input
          style={{ flex: 1, padding: 8 }}
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          placeholder={mode === 'coding' ? 'اطلب كوداً...' : 'اكتب رسالتك...'}
        />
        <button disabled={busy}>{busy ? '...' : 'إرسال'}</button>
      </form>
    </div>
  );
}
