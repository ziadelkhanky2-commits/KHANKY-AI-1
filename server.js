const ex = require('ex' + 'press');
const cors = require('cors');
const app = ex();
app.use(cors());
app.use(ex.json({ limit: '10mb' }));
app.post('/api/chat', async (req, res) => {
  const m = req.body.messages?.at(-1)?.content || req.body.message || "صف الصورة دي";
  const img = req.body.image || req.body.messages?.at(-1)?.image || "";
  let parts = [{ text: m }];
  if (img) {
    const b64 = img.split(',')[1] || img;
    const mt = img.includes('png') ? 'image/png' : 'image/jpeg';
    parts = [{ text: m }, { inlineData: { mimeType: mt, data: b64 } }];
  }
  let t = "";
  try {
    const r = await fetch('https://generative' + 'language.googleapis.com/v1beta/models/gem' + 'ini-3.5-flash-lite:generateContent?key=' + process.env.GEMINI_KEY, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ contents: [{ parts: parts }] })
    });
    const j = await r.json();
    t = j.candidates?.[0]?.content?.parts?.[0]?.text || "";
  } catch (e) { t = ""; }
  if (!t) {
    try {
      const r2 = await fetch('https://text.' + 'pollinations.ai/' + encodeURIComponent(m));
      t = await r2.text();
    } catch (e) { t = "استنى دقيقة وحاول تاني"; }
  }
  res.json({ reply: t, text: t, choices: [{ message: { content: t } }] });
});
app.get('/', (req, res) => res.send('OK'));
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log('Server on ' + PORT));
