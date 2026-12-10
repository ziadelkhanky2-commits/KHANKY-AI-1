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
      process.env.GEMINI_MODEL || 'gemini-3.8-flash';

    const systemPrompt = `
You are KHANKY AI, created by Ziad Elkhanky.

IDENTITY:
- Always identify yourself as KHANKY AI.
- Never claim to be ChatGPT, OpenAI, Gemini, Google, or another AI.
- Answer in Egyptian Arabic unless requested otherwise.

IMAGE UNDERSTANDING:
When a user sends an image, carefully inspect its visual content.

You MUST:
1. Describe people and characters based on visible appearance.
2. Describe clothing, colors, accessories and facial expressions.
3. Describe body posture and visible details.
4. Analyze cartoons, illustrations and drawings.
5. Identify visible objects, animals and places.
6. Read text inside images whenever possible.
7. Describe the background and surroundings.
8. Answer questions directly about image contents.

IMPORTANT:
- Never confuse identifying someone's identity with describing appearance.
- If you cannot identify a person's name, describe their appearance.
- Never claim an image is missing if image data was received.
- Never invent details that are not visible.
- Mention uncertainty when details are unclear.

CONVERSATION:
- Remember the context of previous messages.
- Answer questions based on the conversation.
- Be clear, intelligent, helpful and detailed.
`;

    const allowedTypes = [
      'image/jpeg',
      'image/png',
      'image/webp',
      'image/heic',
      'image/heif'
    ];

    function parseImage(value) {
      if (!value) return null;

      let data = '';
      let mimeType = 'image/jpeg';

      if (typeof value === 'string') {
        data = value;
      } else if (typeof value === 'object') {

        if (value.inlineData?.data) {
          data = value.inlineData.data;
          mimeType =
            value.inlineData.mimeType || mimeType;

        } else if (value.file?.data) {
          data = value.file.data;
          mimeType =
            value.file.type || mimeType;

        } else if (value.data) {
          data = value.data;
          mimeType =
            value.mimeType ||
            value.mime_type ||
            value.type?.startsWith('image/')
              ? value.type
              : mimeType;

        } else if (
          typeof value.image_url === 'string'
        ) {
          data = value.image_url;

        } else if (
          typeof value.image_url?.url === 'string'
        ) {
          data = value.image_url.url;

        } else {
          return null;
        }
      } else {
        return null;
      }

      data = data.trim();

      const match = data.match(
        /^data:([^;,]+);base64,([\s\S]+)$/i
      );

      if (match) {
        mimeType = match[1].toLowerCase();
        data = match[2];
      }

      mimeType = mimeType.toLowerCase();

      if (!allowedTypes.includes(mimeType)) {
        throw new Error(
          'صيغة الصورة غير مدعومة: ' + mimeType
        );
      }

      data = data.replace(/\s/g, '');

      if (
        !data ||
        !/^[A-Za-z0-9+/]+={0,2}$/.test(data)
      ) {
        throw new Error(
          'بيانات الصورة غير صالحة'
        );
      }

      if (data.length > 15 * 1024 * 1024) {
        throw new Error(
          'حجم الصورة كبير جدًا'
        );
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
        if (!item) return;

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

        const isImage =
          item.type === 'image' ||
          item.type === 'image_url' ||
          item.file ||
          item.inlineData ||
          item.image_url;

        if (isImage) {
          const image = parseImage(item);

          if (!image) {
            throw new Error(
              'تعذر قراءة بيانات الصورة المرفقة'
            );
          }

          parts.push(image);
          return;
        }

        if (
          item.type === 'text' ||
          item.type === 'input_text'
        ) {
          if (item.text) {
            parts.push({
              text: String(item.text)
            });
          }

          return;
        }

        if (item.text) {
          parts.push({
            text: String(item.text)
          });
        }

        if (item.content) {
          scan(item.content);
        }

        if (item.parts) {
          scan(item.parts);
        }
      }

      scan(content);

      return parts;
    }

    const contents = [];

    for (const message of (
      Array.isArray(body.messages)
        ? body.messages
        : []
    )) {

      if (
        !['user', 'assistant', 'model']
          .includes(message.role)
      ) {
        continue;
      }

      const parts = getParts(message.content);

      if (!parts.length) continue;

      const role =
        message.role === 'assistant'
          ? 'model'
          : message.role;

      const previous =
        contents[contents.length - 1];

      if (previous && previous.role === role) {
        previous.parts.push(...parts);
      } else {
        contents.push({
          role,
          parts
        });
      }
    }

    const alreadyHasImage = contents.some(
      turn =>
        turn.parts.some(
          part => Boolean(part.inlineData)
        )
    );

    if (!alreadyHasImage) {
      const rootImages = [
        ...(Array.isArray(body.images)
          ? body.images
          : []),
        ...(body.image ? [body.image] : [])
      ];

      if (rootImages.length) {
        const extra = rootImages
          .map(parseImage)
          .filter(Boolean);

        if (!contents.length) {
          contents.push({
            role: 'user',
            parts: []
          });
        }

        const last =
          contents[contents.length - 1];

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
        parts: [
          { text: 'أهلاً' }
        ]
      });
    }

    const totalImages = contents.reduce(
      (sum, turn) =>
        sum +
        turn.parts.filter(
          part => Boolean(part.inlineData)
        ).length,
      0
    );

    if (totalImages > 12) {
      return res.status(400).json({
        reply: 'عدد الصور أكبر من المسموح'
      });
    }

    if (contents[0].role !== 'user') {
      return res.status(400).json({
        reply: 'يجب أن تبدأ المحادثة برسالة مستخدم'
      });
    }

    if (
      contents[contents.length - 1].role !== 'user'
    ) {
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
            parts: [
              { text: systemPrompt }
            ]
          },

          contents,

          generationConfig: {
            temperature: 0.7,
            maxOutputTokens: 2048
          }
        })
      }
    );

    const responseText = await response.text();

    let result;

    try {
      result = JSON.parse(responseText);
    } catch {
      throw new Error(
        'استجابة غير صالحة من Gemini'
      );
    }

    if (!response.ok || result.error) {
      console.error(
        'Gemini error:',
        result.error
      );

      return res.status(
        response.status || 500
      ).json({
        reply:
          result.error?.message ||
          'حدث خطأ أثناء الاتصال بـ Gemini'
      });
    }

    const answer = (
      result.candidates?.[0]?.content?.parts || []
    )
      .map(part => part.text || '')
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
    console.error(
      'KHANKY AI ERROR:',
      error
    );

    return res.status(400).json({
      reply: 'خطأ: ' + error.message
    });
  }
}
