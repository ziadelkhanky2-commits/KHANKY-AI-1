const ex = require('ex' + 'press');
const cors = require('cors');
const app = ex();

app.use(cors());
app.use(ex.json({ limit: '15mb' }));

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

app.post('/api/chat', async (req, res) => {
  try {
    const img = extractImage(req.body || {});
    const m = extractText(req.body || {}, Boolean(img));

    const parts = [{ text: m }];
    if (img) {
      const hasPrefix = img.includes(',');
      const b64 = hasPrefix ? img.split(',')[1] : img;
      const mimeMatch = img.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,/);
      const mt = mimeMatch ? mimeMatch[1] : (img.includes('png') ? 'image/png' : 'image/jpeg');
      parts.push({ inlineData: { mimeType: mt, data: b64 } });
    }

    const endpoint =
      'https://generative' +
      'language.googleapis.com/v1beta/models/gem' +
      'ini-3.5-flash-lite:generateContent?key=' +
      process.env.GEMINI_KEY;

    const r = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: {
          parts: [{ text: SYSTEM_INSTRUCTION }]
        },
        contents: [{ role: 'user', parts }]
      })
    });

    const j = await r.json();
    let t = j?.candidates?.[0]?.content?.parts?.[0]?.text || "";

    if (!t && !img) {
      try {
        const r2 = await fetch('https://text.' + 'pollinations.ai/' + encodeURIComponent(m));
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

    t = t.replace(/ChatGPT/gi, "KHANKY AI").replace(/OpenAI/gi, "KHANKY AI");
    res.json({ reply: t, text: t, choices: [{ message: { content: t } }] });
  } catch (err) {
    res.status(500).json({
      reply: "في مشكلة في السيرفر، جرب تاني بعد شوية.",
      text: "في مشكلة في السيرفر، جرب تاني بعد شوية."
    });
  }
});

app.get('/', (req, res) => res.send('OK'));
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log('Server on ' + PORT));
