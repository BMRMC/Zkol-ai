export async function onRequestPost(context) {
  const { request } = context;
  let body = {};
  try {
    body = await request.json();
  } catch {
    return new Response(JSON.stringify({ error: "Invalid JSON body" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  const { messages, userApiKey, mode, model } = body || {};
  const cleanKey = String(userApiKey || "").trim();
  if (!cleanKey) {
    return new Response(JSON.stringify({ error: "API key is required" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  const candidates = [
    model || "gemini-3.5-flash-lite",
    "gemini-3.5-flash-lite",
    "gemini-3.5-flash",
    "gemini-2.5-flash",
  ].filter((v, i, a) => a.indexOf(v) === i);

  const sys =
    mode === "coding"
      ? "أنت مهندس برمجة داخل zkol ai. اكتب كوداً نظيفاً ومباشراً، وعند طلب واجهة أو صفحة ويب ضعها داخل كتلة ```html ... ```."
      : "أنت مساعد ذكي داخل zkol ai بأسلوب واضح ومنظم ومختصر.";

  const contents = Array.isArray(messages)
    ? messages.map((m) => ({
        role: m.role === "model" ? "model" : "user",
        parts: Array.isArray(m.parts) ? m.parts : [{ text: String(m.text || "") }],
      }))
    : [];

  const isAuthKey = cleanKey.startsWith("AQ.");

  async function callModel(targetModel) {
    const url = isAuthKey
      ? `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(targetModel)}:generateContent`
      : `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(targetModel)}:generateContent?key=${encodeURIComponent(cleanKey)}`;

    const headers = { "Content-Type": "application/json" };
    if (isAuthKey) {
      headers["x-goog-api-key"] = cleanKey;
      headers["Authorization"] = `Bearer ${cleanKey}`;
    }

    const r = await fetch(url, {
      method: "POST",
      headers,
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: sys }] },
        contents,
      }),
    });
    const data = await r.json().catch(() => ({}));
    return { ok: r.ok, status: r.status, data };
  }

  try {
    let lastErr = { status: 400, message: "Gemini API error" };
    for (const m of candidates) {
      const result = await callModel(m);
      if (result.ok) {
        const reply =
          result.data?.candidates?.[0]?.content?.parts?.map((p) => p.text || "").join("") || "";
        return new Response(JSON.stringify({ reply, modelUsed: m }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }
      const msg = result.data?.error?.message || "Gemini API error";
      lastErr = { status: result.status, message: msg };
      const isUnavailable =
        msg.toLowerCase().includes("no longer available") ||
        msg.toLowerCase().includes("not found") ||
        result.status === 404;
      if (!isUnavailable) break;
    }
    return new Response(JSON.stringify({ error: lastErr.message }), {
      status: lastErr.status,
      headers: { "Content-Type": "application/json" },
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: err?.message || "Network error" }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }
}
