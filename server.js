const express = require('express');
const cors = require('cors');

const app = express();
app.use(cors());
app.use(express.json({ limit: '10mb' }));

app.post('/api/chat', async (req, res) => {
  try {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return res.status(500).json({
        reply: "يرجى إضافة GEMINI_API_KEY في متغيرات البيئة."
      });
    }

    const userMessage =
      typeof req.body?.message === 'string'
        ? req.body.message.trim()
        : Array.isArray(req.body?.messages)
          ? req.body.messages
              .filter(m => m && m.role === 'user')
              .map(m => (typeof m.content === 'string' ? m.content : ''))
              .filter(Boolean)
              .pop() || ''
          : '';

    if (!userMessage) {
      return res.status(400).json({
        reply: "اكتب رسالة أولاً."
      });
    }

    const modelName = process.env.GEMINI_MODEL || 'gemini-2.5-flash';
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${modelName}:generateContent`;

    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey
      },
      body: JSON.stringify({
        contents: [
          {
            role: 'user',
            parts: [{ text: userMessage }]
          }
        ]
      })
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      return res.status(response.status).json({
        reply: data?.error?.message || "تعذر الحصول على رد من النموذج."
      });
    }

    const reply =
      (data.candidates?.[0]?.content?.parts || [])
        .map(part => part.text || '')
        .join('')
        .trim() || "وصل رد فارغ من النموذج.";

    return res.status(200).json({ reply });
  } catch (error) {
    console.error("خطأ أثناء معالجة طلب الشات:", error);
    return res.status(500).json({
      reply: "حدث خطأ في السيرفر، جرب تاني بعد شوية."
    });
  }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`السيرفر يعمل على المنفذ ${PORT}`);
});
