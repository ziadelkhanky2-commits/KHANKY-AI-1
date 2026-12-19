export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "POST,OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");

  if (req.method === "OPTIONS") return res.status(200).end();
  if (req.method !== "POST") {
    return res.status(405).json({ reply: "Method not allowed" });
  }

  try {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return res.status(500).json({
        reply: "يرجى إضافة GEMINI_API_KEY في إعدادات Vercel."
      });
    }

    let body = {};
    if (typeof req.body === "string") {
      body = req.body.trim() ? JSON.parse(req.body) : {};
    } else if (Buffer.isBuffer(req.body)) {
      const raw = req.body.toString("utf8");
      body = raw.trim() ? JSON.parse(raw) : {};
    } else if (req.body && typeof req.body === "object") {
      body = req.body;
    }

    const incoming = Array.isArray(body.messages) ? body.messages : [];
    const systemMessage = incoming.find(m => m && m.role === "system");
    const systemText = systemMessage
      ? extractText(systemMessage.content)
      : "أنت KHANKY AI. أجب بالعربية المصرية. حلل الصور المرفقة فعليا وأجب عن الأسئلة المتعلقة بها. لا تخمن هوية الأشخاص.";

    const contents = [];
    let totalImagesFound = 0;

    for (const message of incoming) {
      if (!message || message.role === "system") continue;
      const role = message.role === "assistant" ? "model" : "user";
      const parts = [];

      const textVal = extractText(message.content).trim();
      if (textVal) parts.push({ text: textVal });

      const imgs = [];
      if (Array.isArray(message.images)) imgs.push(...message.images);
      else if (Array.isArray(message.imgs)) imgs.push(...message.imgs);
      else if (message.image) imgs.push(message.image);

      for (const im of imgs) {
        const parsed = parseImage(im, body.mimeType);
        if (parsed) {
          parts.push({ inlineData: parsed });
          totalImagesFound++;
        }
      }

      if (parts.length) contents.push({ role, parts });
    }

    if (totalImagesFound === 0) {
      const extraList = [];
      if (body.image) extraList.push(body.image);
      if (Array.isArray(body.images)) extraList.push(...body.images);

      const parsedList = extraList
        .map(x => parseImage(x, body.mimeType))
        .filter(Boolean);

      if (parsedList.length) {
        let lastUser = [...contents].reverse().find(x => x.role === "user");
        if (!lastUser) {
          lastUser = { role: "user", parts: [] };
          contents.push(lastUser);
        }
        for (const p of parsedList) {
          lastUser.parts.push({ inlineData: p });
          totalImagesFound++;
        }
      }
    }

    if (!contents.length && typeof body.prompt === "string" && body.prompt.trim()) {
      contents.push({
        role: "user",
        parts: [{ text: body.prompt.trim() }]
      });
    }

    if (!contents.length) {
      return res.status(400).json({
        reply: "اكتب رسالة أو أرفق صورة أولا."
      });
    }

    const modelName = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";
    const endpoint =
      `https://generativelanguage.googleapis.com/v1beta/models/${modelName}:generateContent`;

    const geminiResponse = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey
      },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemText }] },
        contents,
        generationConfig: { temperature: 0.7, maxOutputTokens: 4096 }
      })
    });

    const rawText = await geminiResponse.text();
    let result = {};
    try {
      result = rawText ? JSON.parse(rawText) : {};
    } catch (_) {
      result = {};
    }

    if (!geminiResponse.ok) {
      const detail = result?.error?.message || rawText || "تعذر الاتصال بنموذج Gemini.";
      return res.status(geminiResponse.status).json({
        reply: `خطأ من Gemini (${geminiResponse.status}): ${detail}`
      });
    }

    const modelReply = (result.candidates?.[0]?.content?.parts || [])
      .map(part => part.text || "")
      .join("")
      .trim();

    const debugPrefix = `[صور وصلت للسيرفر: ${totalImagesFound}]\n`;
    const reply = debugPrefix + (modelReply || "وصل رد فارغ من Gemini.");

    return res.status(200).json({ reply, text: reply });
  } catch (error) {
    console.error("KHANKY AI chat error:", error);
    return res.status(500).json({
      reply: "حدث خطأ داخل الخادم: " + (error?.message || "راجع Runtime Logs")
    });
  }
}

function extractText(value) {
  if (!value) return "";
  if (typeof value === "string") return value;
  if (Array.isArray(value)) return value.map(extractText).filter(Boolean).join("\n");
  if (typeof value === "object") {
    if (typeof value.text === "string") return value.text;
    if (value.content) return extractText(value.content);
  }
  return "";
}

function parseImage(value, fallbackMime) {
  if (!value) return null;
  if (typeof value === "object") {
    const candidate = value.data || value.url || value.src || "";
    const mime = value.mimeType || value.type || fallbackMime;
    return parseImage(candidate, mime);
  }
  if (typeof value !== "string") return null;

  let mimeType = (fallbackMime || "image/jpeg").toLowerCase();
  let data = value.trim();

  const match = data.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,([\s\S]+)$/i);
  if (match) {
    mimeType = match[1].toLowerCase();
    data = match[2];
  }

  if (mimeType === "image/jpg") mimeType = "image/jpeg";
  if (!/^image\/(jpeg|png|webp|gif)$/.test(mimeType)) mimeType = "image/jpeg";

  data = data.replace(/\s+/g, "");
  if (!data || data.length < 20) return null;

  return { mimeType, data };
}
