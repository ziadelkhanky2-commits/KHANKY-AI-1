export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ reply: 'method not allowed' });

  try {
    const b = typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {});
    const msgs = b.messages || [];
    let text = "";
    let image = b.image || "";
    let mime = b.mimeType || "image/jpeg";

    function scan(x) {
      if (!x) return;
      if (typeof x === 'string') {
        if (x.startsWith('data:image')) image = x;
        else if (x) text = x;
        return;
      }
      if (Array.isArray(x)) { x.forEach(scan); return; }
      if (typeof x === 'object') {
        if (x.text) text = x.text;
        if (x.file?.data) { image = x.file.data; if (x.file.type) mime = x.file.type; }
        if (x.image_url?.url) image = x.image_url.url;
        if (typeof x.image_url === 'string') image = x.image_url;
        if (x.inlineData?.data) {
          image = "data:" + (x.inlineData.mimeType || "image/jpeg") + ";base64," + x.inlineData.data;
          mime = x.inlineData.mimeType || mime;
        }
        if (x.content) scan(x.content);
      }
    }

    for (const m of msgs) { if (m.role === 'user') scan(m.content); }

    text = (text || "").replace(/\[مرفق:[^\]]+\]/g, "").trim();
    if (!text && image) text = "ما هذا؟ صِف الصورة دي بالتفصيل";
    if (!text) text = "أهلا";

    const hadImageBeforeStrip = Boolean(image);
    const rawLen = image ? image.length : 0;

    if (image.startsWith('data:')) {
      const mm = image.match(/^data:([^;]+);base64,(.+)$/);
      if (mm) {
        mime = mm[1];
        image = mm[2];
      }
    }

    // تشخيص سريع قبل إرسال الطلب لـ Gemini
    if (!image) {
      return res.status(200).json({
        reply: `تشخيص: الصورة لم تصل للـ API (hadImage=${hadImageBeforeStrip}, rawLen=${rawLen}, keys=${Object.keys(b).join(',')})`
      });
    }

    const key = process.env.GEMINI_KEY || process.env.GEMINI_API_KEY;
    if (!key) return res.status(200).json({ reply: 'المفتاح مش موجود في Vercel' });

    const systemPrompt = "You are KHANKY AI, created by Ziad Elkhanky. Never say you are ChatGPT, OpenAI, Gemini, Google. Always say you are KHANKY AI. Always answer in Arabic (Egyptian dialect). Never answer in Persian, Farsi, or any other language unless user explicitly asks. If user sends an image, you MUST look at the image and describe it and answer about it. Never say 'send the image' when an image was sent.";

    const parts = [
      { text },
      { inlineData: { mimeType: mime, data: image } }
    ];

    const r = await fetch(
      'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=' + key,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemPrompt }] },
          contents: [{ role: 'user', parts }]
        })
      }
    );

    const j = await r.json();
    if (j.error) {
      return res.status(200).json({ reply: `خطأ من Gemini: ${j.error.message || 'unknown'}` });
    }

    let out = j?.candidates?.[0]?.content?.parts?.map(p => p.text || "").join("") || "";
    if (!out) out = "مش عارف أرد، جرب تاني";
    out = out
      .replace(/ChatGPT/gi, 'KHANKY AI')
      .replace(/OpenAI/gi, 'KHANKY AI')
      .replace(/Gemini/gi, 'KHANKY AI')
      .replace(/Google/gi, 'KHANKY AI');

    return res.status(200).json({ reply: out, text: out });
  } catch (e) {
    return res.status(200).json({ reply: `خطأ في السيرفر: ${e.message || e}` });
  }
}
