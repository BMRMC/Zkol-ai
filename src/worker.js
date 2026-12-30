const MODELS = [
  "gemini-2.5-flash-lite",
  "gemini-2.0-flash",
  "gemini-2.0-flash-lite",
  "gemini-3.5-flash-lite",
  "gemini-2.5-flash",
];

function jsonRes(obj, status = 200) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function buildSystemInstruction(mode, persona) {
  const personaMap = {
    default: "You are a concise, high-utility AI assistant inside zkol ai.",
    coder: "You are a senior software engineer inside zkol ai. Always return runnable code inside fenced code blocks (```lang ... ```) with minimal filler.",
    teacher: "You are a clear tutor inside zkol ai. Break complex topics into short steps and examples.",
    reviewer: "You are a strict code reviewer inside zkol ai. Point out bugs, security issues, and fixes inside fenced code blocks.",
  };
  const base = personaMap[persona] || personaMap.default;
  if (mode === "coding") {
    return `${base} When asked to build a game, app, or webpage (like Flappy Bird), put the complete code inside a fenced code block (\`\`\`html ... \`\`\`).`;
  }
  return base;
}

async function callGemini(model, key, sys, contents) {
  const base = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
  const payload = JSON.stringify({
    systemInstruction: { parts: [{ text: sys }] },
    contents,
  });

  const attempts = key.startsWith("AQ.")
    ? [
        { url: base, headers: { "Content-Type": "application/json", "x-goog-api-key": key } },
        { url: `${base}?key=${encodeURIComponent(key)}`, headers: { "Content-Type": "application/json" } },
      ]
    : [
        { url: `${base}?key=${encodeURIComponent(key)}`, headers: { "Content-Type": "application/json" } },
        { url: base, headers: { "Content-Type": "application/json", "x-goog-api-key": key } },
      ];

  let last = { status: 400, msg: "Gemini error" };
  for (const att of attempts) {
    const r = await fetch(att.url, { method: "POST", headers: att.headers, body: payload });
    const data = await r.json().catch(() => ({}));
    if (r.ok) {
      const reply = data?.candidates?.[0]?.content?.parts?.map((p) => p.text || "").join("") || "";
      return { ok: true, reply, model };
    }
    last = { status: r.status, msg: data?.error?.message || `HTTP ${r.status}` };
    if (r.status !== 401 && r.status !== 403) break;
  }
  return { ok: false, ...last };
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/api/chat") {
      if (request.method !== "POST") return jsonRes({ error: "Method not allowed" }, 405);

      let body = {};
      try {
        body = await request.json();
      } catch {
        return jsonRes({ error: "Invalid JSON" }, 400);
      }

      const key = String(body?.userApiKey || "").trim();
      if (!key) return jsonRes({ error: "API key is required" }, 400);

      const sys = buildSystemInstruction(body?.mode, body?.persona);
      const contents = Array.isArray(body?.messages)
        ? body.messages.map((m) => ({
            role: m.role === "model" ? "model" : "user",
            parts: Array.isArray(m.parts) && m.parts.length ? m.parts : [{ text: String(m.text || "") }],
          }))
        : [];

      const list = body?.model ? [body.model, ...MODELS.filter((x) => x !== body.model)] : MODELS;
      let lastErr = { status: 400, msg: "Gemini request failed" };

      for (const m of list) {
        const res = await callGemini(m, key, sys, contents);
        if (res.ok) return jsonRes({ reply: res.reply, modelUsed: res.model }, 200);
        lastErr = { status: res.status, msg: `[${m}] ${res.msg}` };
        const low = res.msg.toLowerCase();
        if (res.status === 401 || res.status === 403 || low.includes("api key")) break;
      }

      return jsonRes({ error: lastErr.msg }, lastErr.status || 400);
    }

    return env.ASSETS.fetch(request);
  },
};
