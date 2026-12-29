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

  const targetModel = model || "gemini-2.5-flash";
  const sys =
    mode === "coding"
      ? "أنت مساعد برمجة داخل zkol ai. اكتب كوداً نظيفاً ومباشراً، وعند طلب صفحة ويب ضعها داخل كتلة ```html ... ```."
      : "أنت مساعد ذكي داخل zkol ai بأسلوب واضح ومنظم ومختصر.";

  const contents = Array.isArray(messages)
    ? messages.map((m) => ({
        role: m.role === "model" ? "model" : "user",
        parts: Array.isArray(m.parts) ? m.parts : [{ text: String(m.text || "") }],
      }))
    : [];

  try {
    const isAuthKey = cleanKey.startsWith("AQ.");
    const url = isAuthKey
      ? `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(targetModel)}:generateContent`
      : `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(targetModel)}:generateContent?key=${encodeURIComponent(cleanKey)}`;

    const headers = { "Content-Type": "application/json" };
    if (isAuthKey) {
      headers["x-goog-api-key"] = cleanKey;
    }

    const r = await fetch(url, {
      method: "POST",
      headers,
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: sys }] },
        contents,
      }),
    });
    const data = await r.json();
    if (!r.ok) {
      return new Response(
        JSON.stringify({ error: data?.error?.message || "Gemini API error" }),
        { status: r.status, headers: { "Content-Type": "application/json" } }
      );
    }
    const reply =
      data?.candidates?.[0]?.content?.parts?.map((p) => p.text || "").join("") || "";
    return new Response(JSON.stringify({ reply }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  } catch (err) {
    return new Response(
      JSON.stringify({ error: err?.message || "Network error" }),
      { status: 500, headers: { "Content-Type": "application/json" } }
    );
  }
}
