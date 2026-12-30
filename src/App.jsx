import { useEffect, useMemo, useRef, useState } from "react";
import { onAuthStateChanged } from "firebase/auth";
import { auth, loginWithGoogle, logoutUser } from "./firebase";
import "./styles.css";

const MONTHLY_REQUEST_QUOTA = 1500;

function Icon({ name, size = 18 }) {
  const p = { width: size, height: size, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round" };
  if (name === "menu") return <svg {...p}><line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="12" x2="21" y2="12"/><line x1="3" y1="18" x2="21" y2="18"/></svg>;
  if (name === "plus") return <svg {...p}><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>;
  if (name === "chat") return <svg {...p}><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>;
  if (name === "code") return <svg {...p}><polyline points="16 18 22 12 16 6"/><polyline points="8 6 2 12 8 18"/></svg>;
  if (name === "eye") return <svg {...p}><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>;
  if (name === "copy") return <svg {...p}><rect x="9" y="9" width="13" height="13" rx="3"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>;
  if (name === "check") return <svg {...p}><polyline points="20 6 9 17 4 12"/></svg>;
  if (name === "trash") return <svg {...p}><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14H6L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/></svg>;
  if (name === "key") return <svg {...p}><circle cx="7.5" cy="15.5" r="5.5"/><path d="m21 2-9.6 9.6"/><path d="m15.5 7.5 3 3L22 7l-3-3"/></svg>;
  if (name === "logout") return <svg {...p}><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>;
  if (name === "expand") return <svg {...p}><polyline points="15 3 21 3 21 9"/><polyline points="9 21 3 21 3 15"/><line x1="21" y1="3" x2="14" y2="10"/><line x1="3" y1="21" x2="10" y2="14"/></svg>;
  if (name === "attach") return <svg {...p}><path d="m21.44 11.05-9.19 9.19a6 6 0 0 1-8.49-8.49l8.57-8.57A4 4 0 1 1 18 8.84l-8.59 8.57a2 2 0 0 1-2.83-2.83l8.49-8.48"/></svg>;
  if (name === "mic") return <svg {...p}><path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><line x1="12" y1="19" x2="12" y2="23"/><line x1="8" y1="23" x2="16" y2="23"/></svg>;
  if (name === "stop") return <svg {...p}><rect x="6" y="6" width="12" height="12" rx="3"/></svg>;
  if (name === "speaker") return <svg {...p}><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/></svg>;
  if (name === "download") return <svg {...p}><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>;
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

function parseMessageBlocks(text) {
  const regex = /```([a-zA-Z0-9_-]*)\n?([\s\S]*?)```/g;
  const blocks = [];
  let lastIndex = 0;
  let match;
  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIndex) blocks.push({ type: "text", content: text.slice(lastIndex, match.index) });
    blocks.push({ type: "code", lang: (match[1] || "code").trim(), content: match[2].trim() });
    lastIndex = match.index + match[0].length;
  }
  if (lastIndex < text.length) {
    const tail = text.slice(lastIndex);
    if (!blocks.length && /(<!doctype html|<html|function\s+\w+\(|const\s+\w+\s*=|def\s+\w+\()/i.test(tail) && tail.length > 80) {
      blocks.push({ type: "code", lang: "code", content: tail.trim() });
    } else {
      blocks.push({ type: "text", content: tail });
    }
  }
  return blocks;
}

function renderTextWithLinks(text) {
  const parts = text.split(/(https?:\/\/[^\s]+)/g);
  return parts.map((part, i) => {
    if (/^https?:\/\/[^\s]+$/.test(part)) {
      return (
        <a key={i} href={part} target="_blank" rel="noreferrer" className="msg-link">
          {part}
        </a>
      );
    }
    return <span key={i}>{part}</span>;
  });
}

export default function App() {
  const [user, setUser] = useState(null);
  const [loadingAuth, setLoadingAuth] = useState(true);
  const [apiKey, setApiKey] = useState("");
  const [draftKey, setDraftKey] = useState("");
  const [keyError, setKeyError] = useState("");
  const [testingKey, setTestingKey] = useState(false);

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [mode, setMode] = useState("chat");
  const [persona, setPersona] = useState("default");
  const [model, setModel] = useState("gemini-3.5-flash-lite");
  const [threads, setThreads] = useState([{ id: "t1", title: "New chat", messages: [] }]);
  const [activeId, setActiveId] = useState("t1");
  const [prompt, setPrompt] = useState("");
  const [attachment, setAttachment] = useState(null);
  const [busy, setBusy] = useState(false);
  const [listening, setListening] = useState(false);
  const [copiedKey, setCopiedKey] = useState("");
  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewFull, setPreviewFull] = useState(false);
  const [usage, setUsage] = useState({ requests: 0, tokens: 0 });

  const abortRef = useRef(null);
  const fileInputRef = useRef(null);

  useEffect(() => {
    return onAuthStateChanged(auth, (u) => {
      setUser(u);
      setLoadingAuth(false);
      if (u) {
        const savedKey = localStorage.getItem(`zkol_key_${u.uid}`) || "";
        setApiKey(savedKey);
        setDraftKey(savedKey);
        const savedUsage = localStorage.getItem(`zkol_usage_${u.uid}`);
        if (savedUsage) {
          try { setUsage(JSON.parse(savedUsage)); } catch {}
        }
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

  function trackUsage(chars) {
    if (!user) return;
    const estTokens = Math.max(1, Math.round(chars / 4));
    setUsage((prev) => {
      const next = { requests: (prev.requests || 0) + 1, tokens: (prev.tokens || 0) + estTokens };
      localStorage.setItem(`zkol_usage_${user.uid}`, JSON.stringify(next));
      return next;
    });
  }

  const activeThread = useMemo(() => threads.find((t) => t.id === activeId) || threads[0], [threads, activeId]);
  const filteredThreads = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return threads;
    return threads.filter((t) => t.title.toLowerCase().includes(q));
  }, [threads, searchQuery]);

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

  const usagePercent = Math.min(100, Math.round(((usage.requests || 0) / MONTHLY_REQUEST_QUOTA) * 100));

  async function saveAndVerifyKey() {
    const clean = draftKey.trim();
    if (!clean) return setKeyError("Enter your API key first.");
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
          persona,
          messages: [{ role: "user", parts: [{ text: "ok" }] }],
        }),
      });
      const txt = await res.text();
      let data = {};
      try { data = JSON.parse(txt); } catch {}
      if (!res.ok) return setKeyError(data?.error || `HTTP ${res.status}: ${txt.slice(0, 180) || "Failed to verify key"}`);
      localStorage.setItem(`zkol_key_${user.uid}`, clean);
      setApiKey(clean);
    } catch {
      setKeyError("Could not reach /api/chat.");
    } finally {
      setTestingKey(false);
    }
  }

  function handleFileChange(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    const blobUrl = URL.createObjectURL(file);
    if (file.type.startsWith("image/")) {
      const reader = new FileReader();
      reader.onload = () => {
        const dataUrl = String(reader.result || "");
        const base64 = dataUrl.split(",")[1] || "";
        setAttachment({ name: file.name, kind: "image", mimeType: file.type, base64, previewUrl: dataUrl, openUrl: blobUrl });
      };
      reader.readAsDataURL(file);
    } else if (file.type.startsWith("video/")) {
      setAttachment({ name: file.name, kind: "video", mimeType: file.type, openUrl: blobUrl });
    } else {
      const reader = new FileReader();
      reader.onload = () => {
        setAttachment({ name: file.name, kind: "file", mimeType: file.type || "text/plain", textContent: String(reader.result || "").slice(0, 8000), openUrl: blobUrl });
      };
      reader.readAsText(file);
    }
    e.target.value = "";
  }

  function startVoiceInput() {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) return;
    const rec = new SR();
    rec.lang = "en-US";
    rec.onstart = () => setListening(true);
    rec.onend = () => setListening(false);
    rec.onerror = () => setListening(false);
    rec.onresult = (ev) => {
      const transcript = ev.results?.[0]?.[0]?.transcript || "";
      if (transcript) setPrompt((p) => (p ? `${p} ${transcript}` : transcript));
    };
    rec.start();
  }

  function speakText(text) {
    if (!("speechSynthesis" in window)) return;
    window.speechSynthesis.cancel();
    const clean = text.replace(/```[\s\S]*?```/g, "Code block omitted.").slice(0, 600);
    window.speechSynthesis.speak(new SpeechSynthesisUtterance(clean));
  }

  function exportThread() {
    const lines = [`# ${activeThread.title}\n`];
    for (const m of activeThread.messages || []) {
      const role = m.role === "user" ? "You" : "zkol ai";
      const txt = m.parts?.map((p) => p.text || "").join("\n") || "";
      lines.push(`## ${role}\n${txt}\n`);
    }
    const blob = new Blob([lines.join("\n")], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${activeThread.title.replace(/\s+/g, "-").toLowerCase() || "chat"}.md`;
    a.click();
    URL.revokeObjectURL(url);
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

  function stopGeneration() {
    abortRef.current?.abort();
    setBusy(false);
  }

  async function sendPrompt(textOverride) {
    const text = (textOverride ?? prompt).trim();
    if ((!text && !attachment) || busy) return;

    const parts = [];
    if (text) parts.push({ text });
    if (attachment?.kind === "image" && attachment?.base64) {
      parts.push({ inlineData: { mimeType: attachment.mimeType, data: attachment.base64 } });
    }
    if (attachment?.kind === "video") {
      parts.push({ text: `[Attached video: ${attachment.name}]` });
    }
    if (attachment?.textContent) {
      parts.push({ text: `\n[Attached file: ${attachment.name}]\n${attachment.textContent}` });
    }

    const baseMsgs = activeThread?.messages || [];
    const nextMsgs = [
      ...baseMsgs,
      {
        role: "user",
        parts,
        metaName: attachment?.name,
        metaKind: attachment?.kind,
        metaPreview: attachment?.previewUrl,
        metaOpenUrl: attachment?.openUrl,
      },
    ];
    const nextTitle = activeThread.title === "New chat" ? (text || attachment?.name || "New chat").slice(0, 28) : activeThread.title;

    setThreads((prev) => prev.map((t) => (t.id === activeThread.id ? { ...t, title: nextTitle, messages: nextMsgs } : t)));
    if (!textOverride) setPrompt("");
    setAttachment(null);
    setBusy(true);
    trackUsage(text.length + (attachment?.textContent?.length || 0));

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const apiMsgs = nextMsgs.map((m) => ({
        role: m.role,
        parts: m.parts.map((p) => (p.inlineData ? { inlineData: p.inlineData } : { text: p.text || "" })),
      }));

      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({ messages: apiMsgs, userApiKey: apiKey, mode, persona, model }),
      });
      const data = await res.json().catch(() => ({}));
      const replyText = res.ok ? data.reply : `Error (${res.status}): ${data?.error || "Request failed"}`;
      trackUsage(replyText.length);

      const targetId = activeThread.id;
      setThreads((prev) =>
        prev.map((t) => (t.id === targetId ? { ...t, messages: [...nextMsgs, { role: "model", parts: [{ text: "" }] }] } : t))
      );

      let i = 0;
      const step = Math.max(10, Math.ceil(replyText.length / 40));
      const timer = setInterval(() => {
        i += step;
        const slice = replyText.slice(0, i);
        setThreads((prev) =>
          prev.map((t) => {
            if (t.id !== targetId) return t;
            const copy = [...t.messages];
            copy[copy.length - 1] = { role: "model", parts: [{ text: slice }] };
            return { ...t, messages: copy };
          })
        );
        if (i >= replyText.length) {
          clearInterval(timer);
          if (extractHtmlPreview(replyText)) setPreviewOpen(true);
        }
      }, 16);
    } catch (err) {
      if (err?.name === "AbortError") return;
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

  function copyValue(text, key) {
    navigator.clipboard?.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(""), 1500);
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
              <li>Open <a href="[https://aistudio.google.com/apikey](https://aistudio.google.com/apikey)" target="_blank" rel="noreferrer">Google AI Studio</a>.</li>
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

  const showPreviewPanel = previewOpen && Boolean(lastPreview);

  return (
    <div className="shell">
      <header className="topbar">
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <button className="icon-btn round" onClick={() => setDrawerOpen(true)} aria-label="Menu"><Icon name="menu" /></button>
          <ZkolLogo className="logo-svg" />
          <strong>zkol ai</strong>
        </div>
        <div style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap" }}>
          <button className={`icon-btn ${mode === "chat" ? "active" : ""}`} onClick={() => setMode("chat")}><Icon name="chat" size={15} /> Chat</button>
          <button className={`icon-btn ${mode === "coding" ? "active" : ""}`} onClick={() => setMode("coding")}><Icon name="code" size={15} /> Code</button>
          <button className={`icon-btn ${previewOpen ? "active" : ""}`} onClick={() => setPreviewOpen((v) => !v)} disabled={!lastPreview}>
            <Icon name="eye" size={15} /> Preview
          </button>
          <select className="icon-btn" value={persona} onChange={(e) => setPersona(e.target.value)} aria-label="Persona">
            <option value="default">Assistant</option>
            <option value="coder">Coder</option>
            <option value="teacher">Tutor</option>
            <option value="reviewer">Reviewer</option>
          </select>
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
            <div className="usage-card">
              <div className="usage-row">
                <span>Usage</span>
                <strong>{usagePercent}%</strong>
              </div>
              <div className="usage-bar">
                <div className="usage-fill" style={{ width: `${usagePercent}%` }} />
              </div>
              <div className="usage-meta">
                {usage.requests || 0} / {MONTHLY_REQUEST_QUOTA} req · ~{(usage.tokens || 0).toLocaleString()} tok
              </div>
            </div>
            <input className="input" style={{ height: 38, fontSize: "0.84rem" }} value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} placeholder="Search chats..." />
            {filteredThreads.map((t) => (
              <div key={t.id} className="thread-row">
                <button className={`thread-item ${t.id === activeThread.id ? "active" : ""}`} onClick={() => { setActiveId(t.id); setDrawerOpen(false); }}>
                  {t.title}
                </button>
                <button className="icon-btn round" onClick={() => deleteThread(t.id)} aria-label="Delete"><Icon name="trash" size={15} /></button>
              </div>
            ))}
            <div style={{ marginTop: "auto", display: "flex", flexDirection: "column", gap: 8 }}>
              <button className="icon-btn" style={{ height: 42 }} onClick={exportThread}>
                <Icon name="download" size={16} /> Export Markdown
              </button>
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

      <main className={`main-area ${showPreviewPanel ? "split-grid has-preview" : ""}`}>
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          {(activeThread?.messages || []).length === 0 ? (
            <section className="hero">
              <ZkolLogo className="logo-svg" />
              <h2>Hello, {user.displayName?.split(" ")[0] || "Omar"}</h2>
              <p className="subtitle">Active model: <code>{model}</code> · Mode: <code>{persona}</code></p>
              <div className="chips">
                <button className="chip" onClick={() => { setMode("coding"); sendPrompt("Build a playable Flappy Bird game in a single HTML file inside ```html```"); }}>
                  <Icon name="code" size={16} /> Flappy Bird HTML
                </button>
                <button className="chip" onClick={() => sendPrompt("List 5 practical ways to reduce React memory usage")}>
                  <Icon name="chat" size={16} /> Optimize React
                </button>
                <button className="chip" onClick={() => sendPrompt("Explain REST vs WebSockets in short bullet points")}>
                  <Icon name="chat" size={16} /> REST vs WebSockets
                </button>
              </div>
            </section>
          ) : (
            activeThread.messages.map((m, i) => {
              const text = m.parts?.filter((p) => p.text).map((p) => p.text).join("\n") || "";
              const blocks = m.role === "model" ? parseMessageBlocks(text) : [{ type: "text", content: text }];
              const hasCode = blocks.some((b) => b.type === "code");
              return (
                <div key={i} className={`bubble ${m.role}`}>
                  {m.metaKind === "image" && m.metaPreview && (
                    <div className="media-wrap">
                      <img src={m.metaPreview} alt={m.metaName || "image"} className="msg-img" />
                      {m.metaOpenUrl && <a href={m.metaOpenUrl} target="_blank" rel="noreferrer" className="icon-btn">Open image</a>}
                    </div>
                  )}
                  {m.metaKind === "video" && m.metaOpenUrl && (
                    <div className="media-wrap">
                      <video src={m.metaOpenUrl} controls className="msg-video" />
                      <a href={m.metaOpenUrl} target="_blank" rel="noreferrer" className="icon-btn">Open video</a>
                    </div>
                  )}
                  {m.metaKind === "file" && (
                    <div className="file-pill">
                      <span>{m.metaName}</span>
                      {m.metaOpenUrl && <a href={m.metaOpenUrl} target="_blank" rel="noreferrer" className="msg-link">Open</a>}
                    </div>
                  )}
                  {blocks.map((b, bi) => {
                    if (b.type === "text") return b.content ? <div key={bi}>{renderTextWithLinks(b.content)}</div> : null;
                    const codeKey = `code_${i}_${bi}`;
                    return (
                      <div key={bi} className="code-block">
                        <div className="code-head">
                          <span>{b.lang}</span>
                          <button className="code-copy-corner" aria-label="Copy code" onClick={() => copyValue(b.content, codeKey)}>
                            <Icon name={copiedKey === codeKey ? "check" : "copy"} size={14} />
                          </button>
                        </div>
                        <pre><code>{b.content}</code></pre>
                      </div>
                    );
                  })}
                  {m.role === "model" && text && (
                    <div className="bubble-actions">
                      {!hasCode && (
                        <button className="icon-btn" onClick={() => copyValue(text, `msg_${i}`)}>
                          <Icon name={copiedKey === `msg_${i}` ? "check" : "copy"} size={14} />
                          {copiedKey === `msg_${i}` ? "Copied" : "Copy"}
                        </button>
                      )}
                      <button className="icon-btn" onClick={() => speakText(text)}>
                        <Icon name="speaker" size={14} /> Read
                      </button>
                    </div>
                  )}
                </div>
              );
            })
          )}
          {busy && <div className="bubble model">Thinking...</div>}
        </div>

        {showPreviewPanel && (
          <section className={`preview-card ${previewFull ? "fullscreen" : ""}`}>
            <div className="preview-head">
              <span>Live Preview</span>
              <div style={{ display: "flex", gap: 6 }}>
                <button className="icon-btn round" onClick={() => setPreviewFull((v) => !v)} aria-label="Fullscreen"><Icon name="expand" size={15} /></button>
                <button className="icon-btn" onClick={() => { setPreviewFull(false); setPreviewOpen(false); }}>Close</button>
              </div>
            </div>
            <iframe title="Live Preview" srcDoc={lastPreview} sandbox="allow-scripts" />
          </section>
        )}
      </main>

      <div className="dock">
        {attachment && (
          <div className="attach-bar">
            <span>{attachment.name}</span>
            <div style={{ display: "flex", gap: 6 }}>
              {attachment.openUrl && <a href={attachment.openUrl} target="_blank" rel="noreferrer" className="icon-btn" style={{ height: 28 }}>Open</a>}
              <button className="icon-btn" style={{ height: 28 }} onClick={() => setAttachment(null)}>Remove</button>
            </div>
          </div>
        )}
        <form className="dock-inner" onSubmit={(e) => { e.preventDefault(); sendPrompt(); }}>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*,video/*,.pdf,.txt,.md,.js,.py,.html,.css,.json,.csv"
            style={{ display: "none" }}
            onChange={handleFileChange}
          />
          <button type="button" className="icon-btn round" onClick={() => fileInputRef.current?.click()} aria-label="Attach"><Icon name="attach" size={16} /></button>
          <button type="button" className={`icon-btn round ${listening ? "active" : ""}`} onClick={startVoiceInput} aria-label="Voice"><Icon name="mic" size={16} /></button>
          <textarea rows={1} value={prompt} onChange={(e) => setPrompt(e.target.value)} placeholder={mode === "coding" ? "Ask for code or a game..." : "Ask zkol ai..."} />
          {busy ? (
            <button type="button" className="send-btn" onClick={stopGeneration} aria-label="Stop"><Icon name="stop" size={18} /></button>
          ) : (
            <button className="send-btn" aria-label="Send"><Icon name="send" size={18} /></button>
          )}
        </form>
      </div>
    </div>
  );
}
