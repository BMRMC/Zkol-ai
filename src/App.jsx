import { useEffect, useMemo, useState } from "react";
import { onAuthStateChanged } from "firebase/auth";
import { auth, loginWithGoogle, logoutUser } from "./firebase";
import "./styles.css";

function Icon({ name, size = 18 }) {
  const p = { width: size, height: size, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round" };
  if (name === "menu") return <svg {...p}><line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="12" x2="21" y2="12"/><line x1="3" y1="18" x2="21" y2="18"/></svg>;
  if (name === "plus") return <svg {...p}><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>;
  if (name === "chat") return <svg {...p}><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>;
  if (name === "code") return <svg {...p}><polyline points="16 18 22 12 16 6"/><polyline points="8 6 2 12 8 18"/></svg>;
  if (name === "copy") return <svg {...p}><rect x="9" y="9" width="13" height="13" rx="3"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>;
  if (name === "check") return <svg {...p}><polyline points="20 6 9 17 4 12"/></svg>;
  if (name === "trash") return <svg {...p}><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14H6L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/></svg>;
  if (name === "key") return <svg {...p}><circle cx="7.5" cy="15.5" r="5.5"/><path d="m21 2-9.6 9.6"/><path d="m15.5 7.5 3 3L22 7l-3-3"/></svg>;
  if (name === "logout") return <svg {...p}><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>;
  if (name === "expand") return <svg {...p}><polyline points="15 3 21 3 21 9"/><polyline points="9 21 3 21 3 15"/><line x1="21" y1="3" x2="14" y2="10"/><line x1="3" y1="21" x2="10" y2="14"/></svg>;
  return <svg {...p}><line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/></svg>;
}

function ZkolLogo({ className = "logo-svg" }) {
  return (
    <svg className={className} viewBox="0 0 64 64" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id="zkolGrad" x1="0" y1="0" x2="64" y2="64">
          <stop offset="0%" stopColor="#ff1b42" />
          <stop offset="100%" stopColor="#ff6a3d" />
        </linearGradient>
      </defs>
      <circle cx="32" cy="32" r="28" fill="url(#zkolGrad)" fillOpacity="0.2" stroke="url(#zkolGrad)" strokeWidth="2.8" />
      <path d="M20 22H44L22 42H44" stroke="url(#zkolGrad)" strokeWidth="4.8" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="48" cy="18" r="4" fill="#ff6a3d" />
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
  const [model, setModel] = useState("gemini-3.5-flash-lite");
  const [threads, setThreads] = useState([{ id: "t1", title: "New chat", messages: [] }]);
  const [activeId, setActiveId] = useState("t1");
  const [prompt, setPrompt] = useState("");
  const [busy, setBusy] = useState(false);
  const [copiedIdx, setCopiedIdx] = useState(null);
  const [previewFull, setPreviewFull] = useState(false);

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
    if (user) localStorage.setItem(`zkol_threads_${user.uid}`, JSON.stringify(threads));
  }, [threads, user]);

  const activeThread = useMemo(() => threads.find((t) => t.id === activeId) || threads[0], [threads, activeId]);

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
    if (!clean) {
      setKeyError("Enter your API key first.");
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
          messages: [{ role: "user", parts: [{ text: "ok" }] }],
        }),
      });
      const txt = await res.text();
      let data = {};
      try { data = JSON.parse(txt); } catch {}
      if (!res.ok) {
        setKeyError(data?.error || `HTTP ${res.status}: ${txt.slice(0, 180) || "Failed to verify key"}`);
        return;
      }
      localStorage.setItem(`zkol_key_${user.uid}`, clean);
      setApiKey(clean);
    } catch {
      setKeyError("Could not reach /api/chat.");
    } finally {
      setTestingKey(false);
    }
  }

  function newThread() {
    const id = `t_${Date.now()}`;
    setThreads((prev) => [{ id, title: "New chat", messages: [] }, ...prev]);
    setActiveId(id);
    setDrawerOpen(false);
  }

  function deleteThread(id) {
    setThreads((prev) => {
      const next = prev.filter((t) => t.id !== id);
      if (!next.length) {
        const fresh = [{ id: `t_${Date.now()}`, title: "New chat", messages: [] }];
        setActiveId(fresh[0].id);
        return fresh;
      }
      if (activeId === id) setActiveId(next[0].id);
      return next;
    });
  }

  async function sendPrompt(textOverride) {
    const text = (textOverride ?? prompt).trim();
    if (!text || busy) return;
    const baseMsgs = activeThread?.messages || [];
    const nextMsgs = [...baseMsgs, { role: "user", parts: [{ text }] }];
    const nextTitle = activeThread.title === "New chat" ? text.slice(0, 28) : activeThread.title;

    setThreads((prev) => prev.map((t) => (t.id === activeThread.id ? { ...t, title: nextTitle, messages: nextMsgs } : t)));
    if (!textOverride) setPrompt("");
    setBusy(true);

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: nextMsgs, userApiKey: apiKey, mode, model }),
      });
      const data = await res.json().catch(() => ({}));
      const replyText = res.ok ? data.reply : `Error (${res.status}): ${data?.error || "Request failed"}`;
      setThreads((prev) =>
        prev.map((t) => (t.id === activeThread.id ? { ...t, messages: [...nextMsgs, { role: "model", parts: [{ text: replyText }] }] } : t))
      );
    } catch (err) {
      setThreads((prev) =>
        prev.map((t) =>
          t.id === activeThread.id
            ? { ...t, messages: [...nextMsgs, { role: "model", parts: [{ text: `Network error: ${err?.message || "Unreachable"}` }] }] }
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
          <p className="subtitle">Checking session...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="gate-screen">
        <div className="gate-card">
          <div className="logo-row"><ZkolLogo /><h1 className="title">zkol ai</h1></div>
          <p className="subtitle">AI assistant and coding workspace with a dark red mobile UI.</p>
          <button className="btn-primary" style={{ width: "100%" }} onClick={loginWithGoogle}>
            Sign in with Google
          </button>
        </div>
      </div>
    );
  }

  if (!apiKey) {
    return (
      <div className="gate-screen">
        <div className="gate-card">
          <div className="logo-row"><ZkolLogo /><h1 className="title">Gemini API Gate</h1></div>
          <p className="subtitle">Account: {user.email} — Supports <code>AQ.</code> and <code>AIza</code> keys.</p>
          <div className="guide-box">
            <strong>How to get your key:</strong>
            <ol>
              <li>Open <a href="https://aistudio.google.com/apikey" target="_blank" rel="noreferrer">Google AI Studio</a>.</li>
              <li>Click <strong>Create API key</strong> and select a project.</li>
              <li>Copy the key and paste it below.</li>
            </ol>
          </div>
          <input className="input" type="password" value={draftKey} onChange={(e) => setDraftKey(e.target.value)} placeholder="AQ... or AIza..." />
          {keyError && <div className="error-text">{keyError}</div>}
          <div style={{ display: "flex", gap: 8, marginTop: 14, flexWrap: "wrap" }}>
            <button className="btn-primary" style={{ flex: 1 }} disabled={testingKey} onClick={saveAndVerifyKey}>
              <Icon name="key" /> {testingKey ? "Verifying..." : "Verify & Save"}
            </button>
            <button className="icon-btn" style={{ height: 44 }} onClick={() => { const c = draftKey.trim(); if (!c) return setKeyError("Enter your API key first."); localStorage.setItem(`zkol_key_${user.uid}`, c); setApiKey(c); }}>
              Save
            </button>
            <button className="icon-btn" style={{ height: 44 }} onClick={logoutUser}>
              <Icon name="logout" /> Sign out
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="shell">
      <header className="topbar">
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <button className="icon-btn round" onClick={() => setDrawerOpen(true)} aria-label="Menu"><Icon name="menu" /></button>
          <ZkolLogo className="logo-svg" />
          <strong>zkol ai</strong>
        </div>
        <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
          <button className={`icon-btn ${mode === "chat" ? "active" : ""}`} onClick={() => setMode("chat")}><Icon name="chat" size={15} /> Chat</button>
          <button className={`icon-btn ${mode === "coding" ? "active" : ""}`} onClick={() => setMode("coding")}><Icon name="code" size={15} /> Code</button>
          <select className="icon-btn" value={model} onChange={(e) => setModel(e.target.value)} aria-label="Model">
            <option value="gemini-3.5-flash-lite">3.5 Lite</option>
            <option value="gemini-3.5-flash">3.5 Flash</option>
            <option value="gemini-2.5-flash">2.5 Flash</option>
          </select>
        </div>
      </header>

      {drawerOpen && (
        <>
          <div className="drawer-backdrop" onClick={() => setDrawerOpen(false)} />
          <aside className="drawer">
            <button className="btn-primary" onClick={newThread}><Icon name="plus" /> New chat</button>
            {threads.map((t) => (
              <div key={t.id} className="thread-row">
                <button className={`thread-item ${t.id === activeThread.id ? "active" : ""}`} onClick={() => { setActiveId(t.id); setDrawerOpen(false); }}>
                  {t.title}
                </button>
                <button className="icon-btn round" onClick={() => deleteThread(t.id)} aria-label="Delete"><Icon name="trash" size={15} /></button>
              </div>
            ))}
            <div style={{ marginTop: "auto", display: "flex", flexDirection: "column", gap: 8 }}>
              <button className="icon-btn" style={{ height: 42 }} onClick={() => { localStorage.removeItem(`zkol_key_${user.uid}`); setApiKey(""); setDrawerOpen(false); }}>
                <Icon name="key" size={16} /> Change API Key
              </button>
              <button className="icon-btn" style={{ height: 42 }} onClick={logoutUser}>
                <Icon name="logout" size={16} /> Sign out
              </button>
            </div>
          </aside>
        </>
      )}

      <main className={`main-area ${mode === "coding" && lastPreview ? "split-grid has-preview" : ""}`}>
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          {(activeThread?.messages || []).length === 0 ? (
            <section className="hero">
              <ZkolLogo className="logo-svg" />
              <h2>Hello, {user.displayName?.split(" ")[0] || "Omar"}</h2>
              <p className="subtitle">Active model: <code>{model}</code> — Pick a quick prompt or start typing.</p>
              <div className="chips">
                <button className="chip" onClick={() => sendPrompt("List 5 practical ways to reduce React memory usage")}>
                  <Icon name="chat" size={16} /> Optimize React performance
                </button>
                <button className="chip" onClick={() => { setMode("coding"); sendPrompt("Build a modern dark red HTML landing page inside ```html```"); }}>
                  <Icon name="code" size={16} /> Live HTML preview
                </button>
                <button className="chip" onClick={() => sendPrompt("Explain REST vs WebSockets in short bullet points")}>
                  <Icon name="chat" size={16} /> REST vs WebSockets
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
                      <button className="icon-btn" onClick={() => copyReply(text, i)}>
                        <Icon name={copiedIdx === i ? "check" : "copy"} size={14} />
                        {copiedIdx === i ? "Copied" : "Copy"}
                      </button>
                    </div>
                  )}
                </div>
              );
            })
          )}
          {busy && <div className="bubble model">Thinking...</div>}
        </div>

        {mode === "coding" && lastPreview && (
          <section className={`preview-card ${previewFull ? "fullscreen" : ""}`}>
            <div className="preview-head">
              <span>Live Preview</span>
              <div style={{ display: "flex", gap: 6 }}>
                <button className="icon-btn round" onClick={() => setPreviewFull((v) => !v)} aria-label="Fullscreen"><Icon name="expand" size={15} /></button>
                <button className="icon-btn" onClick={() => { setPreviewFull(false); setMode("chat"); }}>Close</button>
              </div>
            </div>
            <iframe title="Live Preview" srcDoc={lastPreview} sandbox="allow-scripts" />
          </section>
        )}
      </main>

      <div className="dock">
        <form className="dock-inner" onSubmit={(e) => { e.preventDefault(); sendPrompt(); }}>
          <textarea rows={1} value={prompt} onChange={(e) => setPrompt(e.target.value)} placeholder={mode === "coding" ? "Ask for code or UI..." : "Ask zkol ai..."} />
          <button className="send-btn" disabled={busy}><Icon name="send" size={18} /></button>
        </form>
      </div>
    </div>
  );
}
