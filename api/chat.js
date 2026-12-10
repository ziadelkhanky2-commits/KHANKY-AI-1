export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  if (req.method !== 'POST') {
    return res.status(405).json({
      reply: 'Method not allowed'
    });
  }

  try {
    const body = typeof req.body === 'string'
      ? JSON.parse(req.body)
      : (req.body || {});

    const key =
      process.env.GEMINI_KEY ||
      process.env.GEMINI_API_KEY;

    if (!key) {
      return res.status(500).json({
        reply: 'مفتاح Gemini غير موجود في Vercel'
      });
    }

    const model =
      process.env.GEMINI_MODEL ||
      'gemini-3-flash-preview';

    const systemPrompt = `
You are KHANKY AI, created by Ziad Elkhanky.
Always identify yourself as KHANKY AI.
Answer in Egyptian Arabic unless requested otherwise.
Analyze every attached image carefully.
Never claim an image is missing when image data is present.
Never answer in Persian, Farsi, Chinese, or Korean.
Be helpful, accurate, and clear.
`;

    const allowedTypes = new Set([
      'image/jpeg',
      'image/png',
      'image/webp',
      'image/gif'
    ]);

    function parseImage(value) {
      if (!value) return null;

      let data = '';
      let mimeType = 'image/jpeg';

      if (typeof value === 'string') {
        data = value;
      } else if (typeof value === 'object') {
        if (value.type === 'image' && value.data) {
          data = value.data;
          mimeType = value.mimeType || mimeType;
        } else if (value.file?.data) {
          data = value.file.data;
          mimeType = value.file.type || mimeType;
        } else if (value.inlineData?.data) {
          data = value.inlineData.data;
          mimeType = value.inlineData.mimeType || mimeType;
        } else if (value.data) {
          data = value.data;
          mimeType = value.mimeType || value.mime_type || mimeType;
        } else if (typeof value.image_url === 'string') {
          data = value.image_url;
        } else {
          return null;
        }
      } else {
        return null;
      }

      const match = data.match(
        /^data:(image\/[a-zA-Z0-9.+-]+);base64,([\s\S]+)$/
      );

      if (match) {
        mimeType = match[1];
        data = match[2];
      }

      if (!allowedTypes.has(mimeType)) {
        throw new Error('صيغة الصورة غير مدعومة');
      }

      data = data.replace(/\s/g, '');

      if (!data || !/^[A-Za-z0-9+/]+={0,2}$/.test(data)) {
        throw new Error('بيانات الصورة غير صالحة');
      }

      return {
        inlineData: {
          mimeType,
          data
        }
      };
    }

    function getParts(content) {
      const parts = [];

      function scan(item) {
        if (item == null) return;

        if (typeof item === 'string') {
          const clean = item
            .replace(/\[مرفق:[^\]]+\]/g, '')
            .trim();

          if (clean) {
            parts.push({ text: clean });
          }
          return;
        }

        if (Array.isArray(item)) {
          item.forEach(scan);
          return;
        }

        if (typeof item !== 'object') return;

        if (
          item.type === 'image' ||
          item.file ||
          item.inlineData ||
          item.image_url ||
          (typeof item.data === 'string' &&
            item.data.startsWith('data:image/'))
        ) {
          const image = parseImage(item);
          if (image) parts.push(image);
          return;
        }

        if (item.type === 'text' || item.type === 'input_text') {
          if (item.text) {
            parts.push({ text: String(item.text) });
          }
          return;
        }

        if (item.text) {
          parts.push({ text: String(item.text) });
        }

        if (item.content) {
          scan(item.content);
        }
      }

      scan(content);
      return parts;
    }

    const incoming = Array.isArray(body.messages)
      ? body.messages
      : [];

    const contents = [];

    for (const message of incoming) {
      if (
        !message ||
        !['user', 'assistant', 'model'].includes(message.role)
      ) continue;

      const parts = getParts(message.content);

      if (!parts.length) continue;

      const role =
        message.role === 'assistant' ? 'model' : message.role;

      const previous = contents[contents.length - 1];

      if (previous && previous.role === role) {
        previous.parts.push(...parts);
      } else {
        contents.push({ role, parts });
      }
    }

    // دعم الصور المرسلة خارج messages
    const rootImages = [
      ...(Array.isArray(body.images) ? body.images : []),
      ...(body.image ? [body.image] : [])
    ];

    if (rootImages.length) {
      const extra = rootImages
        .map(parseImage)
        .filter(Boolean);

      if (extra.length) {
        if (!contents.length) {
          contents.push({ role: 'user', parts: [] });
        }

        const last = contents[contents.length - 1];

        if (last.role === 'user') {
          last.parts.push(...extra);
        } else {
          contents.push({
            role: 'user',
            parts: extra
          });
        }
      }
    }

    if (!contents.length) {
      contents.push({
        role: 'user',
        parts: [{ text: 'أهلاً' }]
      });
    }

    const totalImages = contents.reduce(
      (sum, turn) =>
        sum + turn.parts.filter(p => p.inlineData).length,
      0
    );

    if (totalImages > 12) {
      return res.status(400).json({
        reply: 'عدد الصور أكبر من المسموح'
      });
    }

    if (contents[contents.length - 1].role !== 'user') {
      return res.status(400).json({
        reply: 'يجب أن تنتهي المحادثة برسالة مستخدم'
      });
    }

    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': key
        },
        body: JSON.stringify({
          systemInstruction: {
            parts: [{ text: systemPrompt }]
          },
          contents,
          generationConfig: {
            temperature: 0.7,
            maxOutputTokens: 2048
          }
        })
      }
    );

    const result = await response.json();

    if (!response.ok || result.error) {
      console.error('Gemini error:', result.error);

      return res.status(response.status || 500).json({
        reply:
          result.error?.message ||
          'حدث خطأ في Gemini'
      });
    }

    const answer = (
      result.candidates?.[0]?.content?.parts || []
    )
      .map(p => p.text || '')
      .join('')
      .trim();

    if (!answer) {
      return res.status(502).json({
        reply: 'لم يصل رد من النموذج'
      });
    }

    return res.status(200).json({
      reply: answer,
      text: answer
    });

  } catch (error) {
    console.error('KHANKY AI Error:', error);

    return res.status(400).json({
      reply: 'خطأ: ' + error.message
    });
  }
}
