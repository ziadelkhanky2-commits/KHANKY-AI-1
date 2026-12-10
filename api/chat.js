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

    const body = typeof req.body === "string"
      ? JSON.parse(req.body)
      : (req.body || {});

    const incoming = Array.isArray(body.messages)
      ? body.messages
      : [];

    const systemMessage = incoming.find(
      m => m && m.role === "system"
    );

    const systemText = systemMessage
      ? extractText(systemMessage.content)
      : "أنت KHANKY AI. أجب بالعربية المصرية. حلل الصور المرفقة فعليا وأجب عن الأسئلة المتعلقة بها. لا تخمن هوية الأشخاص.";

    const contents = [];

    for (const message of incoming) {
      if (!message || message.role === "system") continue;

      const role = message.role === "assistant"
        ? "model"
        : "user";

      const parts = [];

      if (typeof message.content === "string") {
        if (message.content.trim()) {
          parts.push({ text: message.content });
        }
      } else if (Array.isArray(message.content)) {
        for (const item of message.content) {
          if (!item) continue;

          if (typeof item === "string") {
            if (item.trim()) parts.push({ text: item });
            continue;
          }

          const textValue = item.text || item.content;
          if (typeof textValue === "string" && textValue.trim()) {
            parts.push({ text: textValue });
          }

          const imageCandidate =
            item.file?.data ||
            item.image_url?.url ||
            (typeof item.image_url === "string" ? item.image_url : "") ||
            item.inlineData?.data ||
            (typeof item.data === "string" ? item.data : "");

          if (imageCandidate) {
            const parsed = parseImage(
              imageCandidate,
              item.file?.type || item.mimeType || item.inlineData?.mimeType
            );
            if (parsed) {
              parts.push({ inlineData: parsed });
            }
          }
        }
      } else if (message.content && typeof message.content === "object") {
        const parsedText = extractText(message.content);
        if (parsedText) parts.push({ text: parsedText });

        const imageCandidate =
          message.content.file?.data ||
          message.content.image_url?.url ||
          message.content.inlineData?.data ||
          message.content.data;

        if (imageCandidate) {
          const parsed = parseImage(
            imageCandidate,
            message.content.file?.type ||
            message.content.inlineData?.mimeType ||
            message.content.mimeType
          );
          if (parsed) {
            parts.push({ inlineData: parsed });
          }
        }
      }

      // دعم مصفوفة الصور المباشرة داخل الرسالة (مهم جدًا لتعدد الصور وسجل المحادثة)
      const messageImages = Array.isArray(message.images)
        ? message.images
        : [];

      for (const image of messageImages) {
        const candidate = typeof image === "string"
          ? image
          : (image?.data || image?.url || "");

        if (candidate) {
          const parsed = parseImage(
            candidate,
            image?.mimeType || image?.type || body.mimeType
          );
          if (parsed) {
            parts.push({ inlineData: parsed });
          }
        }
      }

      if (parts.length) {
        contents.push({ role, parts });
      }
    }

    // دعم مصفوفة صور على مستوى الطلب بالكامل إذا أُرسلت
    if (Array.isArray(body.images) && body.images.length) {
      const targetUser = [...contents].reverse().find(x => x.role === "user");
      const targetParts = targetUser ? targetUser.parts : [];

      for (const imgItem of body.images) {
        const candidate = typeof imgItem === "string"
          ? imgItem
          : (imgItem?.data || imgItem?.url || "");
        const parsed = parseImage(
          candidate,
          imgItem?.mimeType || imgItem?.type || body.mimeType
        );
        if (parsed) {
          targetParts.push({ inlineData: parsed });
        }
      }

      if (!targetUser && targetParts.length) {
        contents.push({ role: "user", parts: targetParts });
      }
    }

    // دعم صورة مفردة في body.image للتوافق الخلفي
    if (body.image) {
      const parsed = parseImage(body.image, body.mimeType);
      if (parsed) {
        const lastUser = [...contents]
          .reverse()
          .find(x => x.role === "user");

        if (lastUser) {
          lastUser.parts.push({ inlineData: parsed });
        } else {
          contents.push({
            role: "user",
            parts: [{ inlineData: parsed }]
          });
        }
      }
    }

    if (!contents.length) {
      return res.status(400).json({
        reply: "اكتب رسالة أو أرفق صورة أولا."
      });
    }

    const endpoint =
      "https://generativelanguage.googleapis.com/v1beta/models/gemini-3-flash-preview:generateContent";

    const geminiResponse = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey
      },
      body: JSON.stringify({
        systemInstruction: {
          parts: [{ text: systemText }]
        },
        contents,
        generationConfig: {
          temperature: 0.7,
          maxOutputTokens: 2048
        }
      })
    });

    const result = await geminiResponse.json();

    if (!geminiResponse.ok) {
      console.error("Gemini API error:", result);

      const detail = result?.error?.message ||
        "تعذر الاتصال بنموذج Gemini.";

      return res.status(geminiResponse.status).json({
        reply: "خطأ من Gemini: " + detail
      });
    }

    const reply = (
      result.candidates?.[0]?.content?.parts || []
    )
      .map(part => part.text || "")
      .join("")
      .trim();

    if (!reply) {
      return res.status(502).json({
        reply: "وصل رد فارغ من Gemini. حاول مرة أخرى."
      });
    }

    return res.status(200).json({
      reply,
      text: reply
    });

  } catch (error) {
    console.error("KHANKY AI chat error:", error);

    return res.status(500).json({
      reply: "حدث خطأ داخل الخادم. راجع Runtime Logs في Vercel."
    });
  }
}

function extractText(value) {
  if (typeof value === "string") return value;

  if (Array.isArray(value)) {
    return value.map(extractText).filter(Boolean).join("\n");
  }

  if (value && typeof value === "object") {
    if (typeof value.text === "string") return value.text;
    if (value.content) return extractText(value.content);
  }

  return "";
}

function parseImage(value, fallbackMime) {
  if (!value) return null;

  if (typeof value === "object" && (value.data || value.url)) {
    return parseImage(
      value.data || value.url,
      value.mimeType || value.type || fallbackMime
    );
  }

  if (typeof value !== "string") return null;

  let mimeType = fallbackMime || "image/jpeg";
  let data = value.trim();

  const match = data.match(
    /^data:(image\/[a-zA-Z0-9.+-]+);base64,([\s\S]+)$/i
  );

  if (match) {
    mimeType = match[1].toLowerCase();
    data = match[2];
  }

  if (mimeType === "image/jpg") {
    mimeType = "image/jpeg";
  }

  if (!/^image\/(jpeg|png|webp|gif)$/.test(mimeType)) {
    return null;
  }

  data = data.replace(/\s+/g, "");

  if (!data || data.length < 100) return null;

  return {
    mimeType,
    data
  };
}
