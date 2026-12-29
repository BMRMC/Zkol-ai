import { useEffect, useMemo, useState } from "react";
import { onAuthStateChanged } from "firebase/auth";
import { auth, loginWithGoogle, logoutUser } from "./firebase";
import "./styles.css";

function ZkolLogo({ className = "logo-svg" }) {
  return (
    <svg className={className} viewBox="0 0 64 64" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id="zkolGrad" x1="0" y1="0" x2="64" y2="64" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#ff2a4b" />
          <stop offset="100%" stopColor="#ff7a45" />
        </linearGradient>
      </defs>
      <rect x="4" y="4" width="56" height="56" rx="18" fill="url(#zkolGrad)" fillOpacity="0.18" stroke="url(#zkolGrad)" strokeWidth="2.5" />
      <path d="M20 22H44L22 42H44" stroke="url(#zkolGrad)" strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="48" cy="18" r="4" fill="#ff7a45" />
    </svg>
  );
}

function extractHtmlPreview(text) {
  const m = text.match(/```html([\s\S]*?)```/i) || text.match(/<!doctype html[\s\S]*<\/html>/i);
  if (!m) return "";
  return m[1] ? m[1].trim() : m[0].trim();
}

export default function App() {
  const [user, setUser] = useState(null);
  const [loadingAuth, setLoadingAuth] = useState(true);
  const [apiKey, setApiKey] = useState("");
  const [draftKey, setDraftKey] = useState("");
  const [keyError, setKeyError] = useState("");
  const [testingKey, setTestingKey] = useState(false);

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [mode, setMode] = useState("chat");
  const [model, setModel] = useState("gemini-2.5-flash");
  const [threads, setThreads] = useState([{ id: "t1", title: "محادثة جديدة", messages: [] }]);
  const [activeId, setActiveId] = useState("t1");
  const [prompt, setPrompt] = useState("");
  const [busy, setBusy] = useState(false);
  const [copiedIdx, setCopiedIdx] = useState(null);

  useEffect(() => {
    return onAuthStateChanged(auth, (u) => {
      setUser(u);
      setLoadingAuth(false);
      if (u) {
        const savedKey = localStorage.getItem(`zkol_key_${u.uid}`) || "";
        setApiKey(savedKey);
        setDraftKey(savedKey);
        const savedThreads = localStorage.getItem(`zkol_threads_${u.uid}`);
        if (savedThreads) {
          try {
            const parsed = JSON.parse(savedThreads);
            if (Array.isArray(parsed) && parsed.length) {
              setThreads(parsed);
              setActiveId(parsed[0].id);
            }
          } catch {}
        }
      } else {
        setApiKey("");
        setDraftKey("");
      }
    });
  }, []);

  useEffect(() => {
    if (user) {
      localStorage.setItem(`zkol_threads_${user.uid}`, JSON.stringify(threads));
    }
  }, [threads, user]);

  const activeThread = useMemo(
    () => threads.find((t) => t.id === activeId) || threads[0],
    [threads, activeId]
  );

  const lastPreview = useMemo(() => {
    const msgs = activeThread?.messages || [];
    for (let i = msgs.length - 1; i >= 0; i--) {
      if (msgs[i].role === "model") {
        const html = extractHtmlPreview(msgs[i].parts?.[0]?.text || "");
        if (html) return html;
      }
    }
    return "";
  }, [activeThread]);

  async function saveAndVerifyKey() {
    const clean = draftKey.trim();
    if (!clean.startsWith("AIza")) {
      setKeyError("تأكد من أن المفتاح يبدأ بـ AIza");
      return;
    }
    setKeyError("");
    setTestingKey(true);
    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userApiKey: clean,
          model,
          mode: "chat",
          messages: [{ role: "user", parts: [{ text: "قل مرحبا بكلمة واحدة" }] }],
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setKeyError(data?.error || "المفتاح غير صالح أو عليه قيود.");
        return;
      }
      localStorage.setItem(`zkol_key_${user.uid}`, clean);
      setApiKey(clean);
    } catch {
      setKeyError("تعذر الاتصال بـ /api/chat — تأكد من نشر Vercel.");
    } finally {
      setTestingKey(false);
    }
  }

  function newThread() {
    const id = `t_${Date.now()}`;
    const next = [{ id, title: "محادثة جديدة", messages: [] }, ...threads];
    setThreads(next);
    setActiveId(id);
    setDrawerOpen(false);
  }

  async function sendPrompt(textOverride) {
    const text = (textOverride ?? prompt).trim();
    if (!text || busy) return;
    const baseMsgs = activeThread?.messages || [];
    const nextMsgs = [...baseMsgs, { role: "user", parts: [{ text }] }];
    const nextTitle =
      activeThread.title === "محادثة جديدة" ? text.slice(0, 28) : activeThread.title;

    setThreads((prev) =>
      prev.map((t) => (t.id === activeThread.id ? { ...t, title: nextTitle, messages: nextMsgs } : t))
    );
    if (!textOverride) setPrompt("");
    setBusy(true);

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: nextMsgs,
          userApiKey: apiKey,
          mode,
          model,
        }),
      });
      const data = await res.json();
      const replyText = res.ok ? data.reply : `خطأ (${res.status}): ${data?.error || "فشل الطلب"}`;
      setThreads((prev) =>
        prev.map((t) =>
          t.id === activeThread.id
            ? { ...t, messages: [...nextMsgs, { role: "model", parts: [{ text: replyText }] }] }
            : t
        )
      );
    } catch (err) {
      setThreads((prev) =>
        prev.map((t) =>
          t.id === activeThread.id
            ? {
                ...t,
                messages: [
                  ...nextMsgs,
                  { role: "model", parts: [{ text: `خطأ شبكة: ${err?.message || "تعذر الوصول"}` }] },
                ],
              }
            : t
        )
      );
    } finally {
      setBusy(false);
    }
  }

  function copyReply(text, idx) {
    navigator.clipboard?.writeText(text);
    setCopiedIdx(idx);
    setTimeout(() => setCopiedIdx(null), 1500);
  }

  if (loadingAuth) {
    return (
      <div className="gate-screen">
        <div className="gate-card">
          <div className="logo-row"><ZkolLogo /><h1 className="title">zkol ai</h1></div>
          <p className="subtitle">جاري التحقق من الجلسة...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="gate-screen">
        <div className="gate-card">
          <div className="logo-row"><ZkolLogo /><h1 className="title">zkol ai</h1></div>
          <p className="subtitle">مساعد ذكاء اصطناعي ومساحة برمجة بتصميم جوال داكن. سجّل دخولك للمتابعة.</p>
          <button className="btn btn-primary" style={{ width: "100%" }} onClick={loginWithGoogle}>
            تسجيل الدخول باستخدام Google
          </button>
        </div>
      </div>
    );
  }

  if (!apiKey) {
    return (
      <div className="gate-screen">
        <div className="gate-card">
          <div className="logo-row"><ZkolLogo /><h1 className="title">بوابة مفتاح Gemini</h1></div>
          <p className="subtitle">الحساب: {user.email}. يُحفظ المفتاح محلياً على جهازك فقط.</p>
          <div className="guide-box">
            <strong>كيف تجيب مفتاح API مجاناً؟</strong>
            <ol>
              <li>افتح <a href="https://aistudio.google.com/apikey" target="_blank" rel="noreferrer">Google AI Studio</a> وسجّل بحسابك.</li>
              <li>اضغط <strong>Create API key</strong> واختر مشروعاً.</li>
              <li>انسخ المفتاح الذي يبدأ بـ <code>AIza</code> والصقه هنا.</li>
            </ol>
          </div>
          <input
            className="input"
            type="password"
            value={draftKey}
            onChange={(e) => setDraftKey(e.target.value)}
            placeholder="AIzaSy..."
          />
          {keyError && <div className="error-text">{keyError}</div>}
          <div style={{ display: "flex", gap: 8, marginTop: 12 }}>
            <button className="btn btn-primary" style={{ flex: 1 }} disabled={testingKey} onClick={saveAndVerifyKey}>
              {testingKey ? "جاري التحقق..." : "تحقق وحفظ"}
            </button>
            <button className="btn" onClick={logoutUser}>خروج</button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="shell">
      <header className="topbar">
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <button className="btn" onClick={() => setDrawerOpen(true)}>☰</button>
          <ZkolLogo className="logo-svg" />
          <strong>zkol ai</strong>
        </div>
        <div style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap" }}>
          <button className={`btn ${mode === "chat" ? "active" : ""}`} onClick={() => setMode("chat")}>Chat</button>
          <button className={`btn ${mode === "coding" ? "active" : ""}`} onClick={() => setMode("coding")}>Code</button>
          <select
            className="btn"
            value={model}
            onChange={(e) => setModel(e.target.value)}
            aria-label="النموذج"
          >
            <option value="gemini-2.5-flash">2.5 Flash</option>
            <option value="gemini-2.5-pro">2.5 Pro</option>
          </select>
        </div>
      </header>

      {drawerOpen && (
        <>
          <div className="drawer-backdrop" onClick={() => setDrawerOpen(false)} />
          <aside className="drawer">
            <button className="btn btn-primary" onClick={newThread}>+ محادثة جديدة</button>
            {threads.map((t) => (
              <button
                key={t.id}
                className={`thread-item ${t.id === activeThread.id ? "active" : ""}`}
                onClick={() => {
                  setActiveId(t.id);
                  setDrawerOpen(false);
                }}
              >
                {t.title}
              </button>
            ))}
            <div style={{ marginTop: "auto", display: "flex", flexDirection: "column", gap: 8 }}>
              <button
                className="btn"
                onClick={() => {
                  localStorage.removeItem(`zkol_key_${user.uid}`);
                  setApiKey("");
                  setDrawerOpen(false);
                }}
              >
                تغيير مفتاح API
              </button>
              <button className="btn" onClick={logoutUser}>تسجيل خروج</button>
            </div>
          </aside>
        </>
      )}

      <main className={`main-area ${mode === "coding" && lastPreview ? "split-grid has-preview" : ""}`}>
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          {(activeThread?.messages || []).length === 0 ? (
            <section className="hero">
              <ZkolLogo className="logo-svg" />
              <h2>مرحباً، {user.displayName?.split(" ")[0] || "عمر"}</h2>
              <p className="subtitle">اختر إجراءً سريعاً أو اكتب سؤالك في الأسفل.</p>
              <div className="chips">
                <button className="chip" onClick={() => sendPrompt("لخّص لي أفضل 5 نصائح لتحسين أداء React")}>
                  ⚡ نصائح أداء React
                </button>
                <button
                  className="chip"
                  onClick={() => {
                    setMode("coding");
                    sendPrompt("اكتب صفحة HTML كاملة ببطاقة حمراء متوهجة داخل ```html```");
                  }}
                >
                  💻 معاينة صفحة HTML
                </button>
                <button className="chip" onClick={() => sendPrompt("اشرح لي الفرق بين REST و WebSockets باختصار")}>
                  🔌 REST مقابل WebSockets
                </button>
              </div>
            </section>
          ) : (
            activeThread.messages.map((m, i) => {
              const text = m.parts?.[0]?.text || "";
              return (
                <div key={i} className={`bubble ${m.role}`}>
                  <div>{text}</div>
                  {m.role === "model" && (
                    <div className="bubble-actions">
                      <button className="btn" onClick={() => copyReply(text, i)}>
                        {copiedIdx === i ? "تم النسخ" : "نسخ"}
                      </button>
                    </div>
                  )}
                </div>
              );
            })
          )}
          {busy && <div className="bubble model">جاري التفكير...</div>}
        </div>

        {mode === "coding" && lastPreview && (
          <section className="preview-card">
            <div className="preview-head">
              <span>معاينة حية</span>
              <button className="btn" onClick={() => setMode("chat")}>إغلاق</button>
            </div>
            <iframe title="Live Preview" srcDoc={lastPreview} sandbox="allow-scripts" />
          </section>
        )}
      </main>

      <div className="dock">
        <form
          className="dock-inner"
          onSubmit={(e) => {
            e.preventDefault();
            sendPrompt();
          }}
        >
          <textarea
            rows={1}
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder={mode === "coding" ? "اطلب كوداً أو واجهة..." : "اسأل zkol ai..."}
          />
          <button className="send-btn" disabled={busy}>
            {busy ? "…" : "↑"}
          </button>
        </form>
      </div>
    </div>
  );
}
