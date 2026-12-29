export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });
  const { messages, userApiKey, mode, model } = req.body || {};
  const cleanKey = String(userApiKey || "").trim();
  if (!cleanKey) return res.status(400).json({ error: "API key is required" });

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
    const r = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(targetModel)}:generateContent?key=${encodeURIComponent(cleanKey)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: sys }] },
          contents,
        }),
      }
    );
    const data = await r.json();
    if (!r.ok) {
      return res.status(r.status).json({ error: data?.error?.message || "Gemini API error" });
    }
    const reply =
      data?.candidates?.[0]?.content?.parts?.map((p) => p.text || "").join("") || "";
    return res.status(200).json({ reply });
  } catch (err) {
    return res.status(500).json({ error: err?.message || "Network error" });
  }
}
