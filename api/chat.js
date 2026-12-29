export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });
  const { messages, userApiKey, mode } = req.body || {};
  if (!userApiKey) return res.status(400).json({ error: "API key is required" });
  const sys = mode === "coding"
    ? "أنت مساعد برمجة داخل zkol ai. اكتب كوداً نظيفاً ومباشراً."
    : "أنت مساعد ذكي داخل zkol ai. أجب بوضوح واختصار.";
  const r = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(userApiKey)}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ systemInstruction: { parts: [{ text: sys }] }, contents: messages || [] }),
    }
  );
  const data = await r.json();
  if (!r.ok) return res.status(r.status).json({ error: data?.error?.message || "Gemini error" });
  return res.status(200).json({ reply: data?.candidates?.[0]?.content?.parts?.[0]?.text || "" });
}
