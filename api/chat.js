
export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "POST,OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");

  if (req.method === "OPTIONS") {
    return res.status(200).end();
  }

  if (req.method !== "POST") {
    return res.status(405).json({
      reply: "Method not allowed"
    });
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

    // =====================================
    // وضع تعديل الصور
    // =====================================

    if (
      body.mode === "edit_image" ||
      body.action === "edit_image"
    ) {
      return await handleImageEdit(body, apiKey, res);
    }

    // =====================================
    // إعداد تعليمات المساعد
    // =====================================

    const incoming = Array.isArray(body.messages)
      ? body.messages
      : [];

    const systemMessage = incoming.find(
      m => m && m.role === "system"
    );

    const systemText = systemMessage
      ? extractText(systemMessage.content)
      : `
أنت KHANKY AI، مساعد ذكاء اصطناعي ذكي.

تحدث بالعربية المصرية الواضحة ما لم يطلب المستخدم لغة أخرى.

قواعد مهمة:
- افهم المحادثة السابقة قبل الإجابة.
- اربط الأسئلة الجديدة بالرسائل السابقة.
- إذا سأل المستخدم عن صورة أو سؤال سابق، ارجع إلى محتوى المحادثة المرسل إليك.
- لا تدّعِ أنك شاهدت صورة أو ملفًا لم يصلك.
- لا تخترع معلومات أو مصادر.
- اشرح المسائل خطوة بخطوة عند الحاجة.
- لا تخمن هوية الأشخاص في الصور.
- كن واضحًا إذا لم تكن متأكدًا من الإجابة.
      `.trim();

    // =====================================
    // تجهيز سجل المحادثة
    // =====================================

    const conversation = incoming
      .filter(m =>
        m &&
        ["user", "assistant", "model"].includes(m.role)
      )
      .slice(-30);

    const contents = [];
    let mediaReceived = 0;

    for (const message of conversation) {
      const role =
        message.role === "user" ? "user" : "model";

      const parts = [];

      const textValue = extractText(
        message.content
      ).trim();

      if (textValue) {
        parts.push({ text: textValue });
      }

      const attachments = getAttachments(message);

      for (const attachment of attachments) {
        const parsed = parseMedia(
          attachment,
          message.mimeType || body.mimeType
        );

        if (!parsed) continue;

        parts.push({
          inlineData: parsed
        });

        mediaReceived++;
      }

      if (!parts.length) continue;

      const previous = contents[contents.length - 1];

      if (previous && previous.role === role) {
        previous.parts.push(...parts);
      } else {
        contents.push({
          role,
          parts
        });
      }
    }

    // =====================================
    // إرفاق الملفات الجديدة
    // =====================================

    if (mediaReceived === 0) {
      const extra = [];

      if (body.image) extra.push(body.image);
      if (body.pdf) extra.push(body.pdf);

      if (Array.isArray(body.images)) {
        extra.push(...body.images);
      }

      if (Array.isArray(body.files)) {
        extra.push(...body.files);
      }

      let lastUser = [...contents]
        .reverse()
        .find(item => item.role === "user");

      for (const file of extra) {
        const parsed = parseMedia(
          file,
          body.mimeType
        );

        if (!parsed) continue;

        if (!lastUser) {
          lastUser = {
            role: "user",
            parts: []
          };

          contents.push(lastUser);
        }

        lastUser.parts.push({
          inlineData: parsed
        });

        mediaReceived++;
      }
    }

    if (!contents.length) {
      return res.status(400).json({
        reply: "اكتب رسالة أو أرفق صورة أو ملف PDF أولًا."
      });
    }

    // =====================================
    // إعداد الوضع التعليمي
    // =====================================

    const isEducation =
      body.mode === "education" ||
      body.mode === "study" ||
      body.education === true;

    let finalSystemText = systemText;

    if (isEducation) {
      finalSystemText += `

أنت الآن KHANKY AI Education.

مهمتك:
- شرح الدروس والمناهج.
- حل الأسئلة خطوة بخطوة.
- إنشاء أسئلة تدريبية عند الطلب.
- تصحيح إجابات الطالب وتوضيح الأخطاء.
- مراعاة الصف الدراسي والمادة والمنهج المحدد.
- عدم اختراع صفحات أو نصوص من الكتب.
- توضيح أي معلومة غير مؤكدة.
      `;
    }

    // =====================================
    // إعداد البحث على الإنترنت
    // =====================================

    const searchEnabled =
      body.searchWeb === true ||
      body.enableWebSearch === true ||
      body.mode === "education";

    const model =
      process.env.GEMINI_MODEL ||
      "gemini-2.5-flash";

    const requestBody = {
      systemInstruction: {
        parts: [{ text: finalSystemText }]
      },
      contents,
      generationConfig: {
        temperature: 0.7,
        maxOutputTokens: 4096
      }
    };

    if (searchEnabled) {
      requestBody.tools = [
        {
          google_search: {}
        }
      ];
    }

    // =====================================
    // الاتصال بـ Gemini
    // =====================================

    const endpoint =
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;

    const response = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey
      },
      body: JSON.stringify(requestBody)
    });

    const result = await response.json();

    if (!response.ok) {
      const detail =
        result?.error?.message ||
        "تعذر الاتصال بنموذج Gemini.";

      return res.status(response.status).json({
        reply: `خطأ من Gemini (${response.status}): ${detail}`
      });
    }

    const responseParts =
      result.candidates?.[0]?.content?.parts || [];

    const reply = responseParts
      .map(part => part.text || "")
      .filter(Boolean)
      .join("\n")
      .trim();

    // =====================================
    // استخراج المصادر
    // =====================================

    const grounding =
      result.candidates?.[0]?.groundingMetadata;

    const sources = [];

    for (const item of grounding?.groundingChunks || []) {
      if (item.web?.uri) {
        sources.push({
          title: item.web.title || item.web.uri,
          url: item.web.uri
        });
      }
    }

    const uniqueSources = [
      ...new Map(
        sources.map(s => [s.url, s])
      ).values()
    ];

    return res.status(200).json({
      reply: reply || "وصل رد فارغ من Gemini.",
      text: reply || "وصل رد فارغ من Gemini.",
      sources: uniqueSources,
      mediaReceived,
      searchUsed: searchEnabled
    });

  } catch (error) {
    console.error("KHANKY AI error:", error);

    return res.status(500).json({
      reply:
        "حدث خطأ داخل الخادم: " +
        (error?.message || "راجع Vercel Runtime Logs.")
    });
  }
}

// =========================================
// استخراج النص
// =========================================

function extractText(value) {
  if (!value) return "";

  if (typeof value === "string") {
    return value;
  }

  if (Array.isArray(value)) {
    return value
      .map(extractText)
      .filter(Boolean)
      .join("\n");
  }

  if (typeof value === "object") {
    if (typeof value.text === "string") {
      return value.text;
    }

    if (value.content) {
      return extractText(value.content);
    }
  }

  return "";
}

// =========================================
// استخراج المرفقات
// =========================================

function getAttachments(message) {
  const files = [];

  if (Array.isArray(message.images)) {
    files.push(...message.images);
  }

  if (Array.isArray(message.imgs)) {
    files.push(...message.imgs);
  }

  if (Array.isArray(message.files)) {
    files.push(...message.files);
  }

  if (message.image) files.push(message.image);
  if (message.pdf) files.push(message.pdf);

  return files;
}

// =========================================
// قراءة الصور وملفات PDF
// =========================================

function parseMedia(value, fallbackMime) {
  if (!value) return null;

  if (typeof value === "object") {
    const data =
      value.data ||
      value.base64 ||
      value.url ||
      value.src ||
      "";

    const mime =
      value.mimeType ||
      value.mime_type ||
      value.type ||
      fallbackMime;

    return parseMedia(data, mime);
  }

  if (typeof value !== "string") return null;

  let mimeType = (
    fallbackMime || "image/jpeg"
  ).toLowerCase();

  let data = value.trim();

  const match = data.match(
    /^data:([^;,]+);base64,([\s\S]+)$/i
  );

  if (match) {
    mimeType = match[1].toLowerCase();
    data = match[2];
  }

  if (mimeType === "image/jpg") {
    mimeType = "image/jpeg";
  }

  const allowedTypes = [
    "image/jpeg",
    "image/png",
    "image/webp",
    "image/gif",
    "application/pdf"
  ];

  if (!allowedTypes.includes(mimeType)) {
    return null;
  }

  data = data.replace(/\s+/g, "");

  if (!data || data.length < 20) {
    return null;
  }

  if (data.length > 4_000_000) {
    throw new Error(
      "حجم الملف كبير جدًا. جرّب ملفًا أصغر."
    );
  }

  return {
    mimeType,
    data
  };
}

// =========================================
// تعديل الصور
// =========================================

async function handleImageEdit(body, apiKey, res) {
  const prompt = String(
    body.prompt || body.instruction || ""
  ).trim();

  if (!prompt) {
    return res.status(400).json({
      reply: "اكتب وصف التعديل المطلوب."
    });
  }

  const image = parseMedia(
    body.image ||
    (Array.isArray(body.images) ? body.images[0] : null),
    body.mimeType
  );

  if (!image || !image.mimeType.startsWith("image/")) {
    return res.status(400).json({
      reply: "أرفق صورة صالحة لتعديلها."
    });
  }

  const imageModel =
    process.env.GEMINI_IMAGE_MODEL ||
    "gemini-2.5-flash-image";

  const endpoint =
    `https://generativelanguage.googleapis.com/v1beta/models/${imageModel}:generateContent`;

  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-goog-api-key": apiKey
    },
    body: JSON.stringify({
      contents: [
        {
          role: "user",
          parts: [
            {
              text:
                "Edit this image according to the following instructions. " +
                "Preserve the original subject unless requested otherwise. " +
                "Instructions: " + prompt
            },
            {
              inlineData: image
            }
          ]
        }
      ],
      generationConfig: {
        responseModalities: ["TEXT", "IMAGE"]
      }
    })
  });

  const result = await response.json();

  if (!response.ok) {
    return res.status(response.status).json({
      reply:
        "تعذر تعديل الصورة: " +
        (result?.error?.message || "خطأ من نموذج الصور.")
    });
  }

  const parts =
    result.candidates?.[0]?.content?.parts || [];

  const images = [];
  let textReply = "";

  for (const part of parts) {
    if (part.text) {
      textReply += part.text + "\n";
    }

    const inline = part.inlineData || part.inline_data;

    if (inline?.data) {
      images.push({
        mimeType: inline.mimeType || inline.mime_type || "image/png",
        data: inline.data
      });
    }
  }

  if (!images.length) {
    return res.status(502).json({
      reply:
        textReply.trim() ||
        "لم يرجع نموذج الصور صورة معدلة."
    });
  }

  return res.status(200).json({
    reply: textReply.trim() || "تم تجهيز الصورة المعدلة.",
    text: textReply.trim() || "تم تجهيز الصورة المعدلة.",
    images
  });
}
