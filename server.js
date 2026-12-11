const express = require('express');
const cors = require('cors');
const app = express();

app.use(cors());
app.use(express.json({ limit: '15mb' }));

const SYSTEM_INSTRUCTION =
  "You are KHANKY AI, created by Ziad Elkhanky. Never say you are ChatGPT, OpenAI, Gemini, or Google. Always say you are KHANKY AI. Always answer in Arabic (Egyptian dialect) unless the user explicitly asks for another language. When an image is attached, examine it carefully and answer directly based on what is in the image. Never ask the user to send the image when an image is already attached.";

function extractImage(body) {
  const lastMsg = Array.isArray(body?.messages) ? body.messages.at(-1) : null;
  if (typeof body?.image === 'string' && body.image) return body.image;
  if (Array.isArray(body?.images) && body.images[0]) return body.images[0];
  if (typeof lastMsg?.image === 'string' && lastMsg.image) return lastMsg.image;
  if (Array.isArray(lastMsg?.images) && lastMsg.images[0]) return lastMsg.images[0];
  if (Array.isArray(lastMsg?.content)) {
    const imgPart = lastMsg.content.find(
      p => p?.type === 'image_url' && p?.image_url?.url
    );
    if (imgPart) return imgPart.image_url.url;
  }
  return "";
}

function extractText(body, hasImage) {
  const lastMsg = Array.isArray(body?.messages) ? body.messages.at(-1) : null;
  let raw = "";

  if (typeof lastMsg?.content === 'string') {
    raw = lastMsg.content;
  } else if (Array.isArray(lastMsg?.content)) {
    raw = lastMsg.content
      .filter(p => p?.type === 'text' && typeof p?.text === 'string')
      .map(p => p.text)
      .join(' ');
  } else if (typeof body?.message === 'string') {
    raw = body.message;
  } else if (typeof body?.prompt === 'string') {
    raw = body.prompt;
  }

  const cleaned = raw.replace(/\[مرفق:[^\]]+\]/g, '').trim();
  if (!cleaned && hasImage) return "ماذا يوجد في هذه الصورة؟ صفها بالتفصيل وأجب عن أي شيء ظاهر فيها.";
  return cleaned || "أهلاً";
}

function normalizeImageUrl(img) {
  if (!img) return "";
  if (img.startsWith('data:image/') || img.startsWith('http://') || img.startsWith('https://')) {
    return img;
  }
  const mt = img.includes('png') ? 'image/png' : 'image/jpeg';
  return `data:${mt};base64,${img}`;
}

app.post('/api/chat', async (req, res) => {
  try {
    const apiKey = process.env.GROQ_API_KEY;
    if (!apiKey) {
      return res.status(500).json({
        reply: "مفتاح GROQ_API_KEY غير مضبوط على السيرفر.",
        text: "مفتاح GROQ_API_KEY غير مضبوط على السيرفر."
      });
    }

    const img = extractImage(req.body || {});
    const m = extractText(req.body || {}, Boolean(img));

    const userContent = img
      ? [
          { type: 'text', text: m },
          { type: 'image_url', image_url: { url: normalizeImageUrl(img) } }
        ]
      : m;

    const model = img
      ? 'meta-llama/llama-4-scout-17b-16e-instruct'
      : 'llama-3.3-70b-versatile';

    const r = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey}`
      },
      body: JSON.stringify({
        model,
        messages: [
          { role: 'system', content: SYSTEM_INSTRUCTION },
          { role: 'user', content: userContent }
        ]
      })
    });

    const j = await r.json();
    let t = j?.choices?.[0]?.message?.content || "";

    if (!t && !img) {
      try {
        const r2 = await fetch('https://text.pollinations.ai/' + encodeURIComponent(m));
        t = await r2.text();
      } catch (e) {
        t = "";
      }
    }

    if (!t) {
      t = j?.error?.message
        ? "حصلت مشكلة في خدمة الذكاء الاصطناعي: " + j.error.message
        : "مقدرتش أقرأ الصورة دلوقتي، جرب تبعتها تاني.";
    }

    t = t
      .replace(/ChatGPT/gi, "KHANKY AI")
      .replace(/OpenAI/gi, "KHANKY AI")
      .replace(/Gemini/gi, "KHANKY AI")
      .replace(/\bLlama\b/gi, "KHANKY AI");

    res.json({ reply: t, text: t, choices: [{ message: { content: t } }] });
  } catch (err) {
    console.error (error):
    res.status(500).json({
      reply: "في مشكلة في السيرفر، جرب تاني بعد شوية.",
      text: "في مشكلة في السيرفر، جرب تاني بعد شوية."
    });
  }
});

app.get('/', (req, res) => res.send('KHANKY AI Server is running'));
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log('Server on ' + PORT));
