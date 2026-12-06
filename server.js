const ex = require('ex' + 'press');
const cors = require('cors');
const app = ex();
app.use(cors());
app.use(ex.json());
app.post('/api/chat', async (req, res) => {
  const m = req.body.messages?.at(-1)?.content || "اهلا";
  try {
    const r = await fetch('https://generative' + 'language.googleapis.com/v1beta/models/gem' + 'ini-3.5-flash:generateContent?key=' + process.env.GEMINI_KEY, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ contents: [{ parts: [{ text: m }] }] })
    });
    const j = await r.json();
    const t = j.candidates?.[0]?.content?.parts?.[0]?.text || 'ERR:' + JSON.stringify(j).slice(0,200);
    res.json({ reply: t, text: t, choices: [{ message: { content: t } }] });
  } catch (e) {
    res.json({ reply: "في مشكلة في الاتصال" });
  }
});
app.get('/', (req, res) => res.send('OK'));
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log('Server on ' + PORT));
