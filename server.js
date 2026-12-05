const 【entity-express¦canonical_name=express】 = require('【entity-express¦canonical_name=express】');
const cors = require('cors');
const app = 【entity-express¦canonical_name=express】();
app.use(cors());
app.use(【entity-express¦canonical_name=express】.json());

app.post('/api/chat', async (req, res) => {
  const msg = req.body.messages?.at(-1)?.content || req.body.message || "اهلا";
  try {
    const r = await fetch('https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=' + process.env.GEMINI_KEY, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ contents: [{ parts: [{ text: msg }] }] })
    });
    const j = await r.json();
    const t = j.candidates?.[0]?.content?.parts?.[0]?.text || "مش عارف أرد دلوقتي";
    res.json({ reply: t, text: t, choices: [{ message: { content: t } }] });
  } catch (e) {
    res.json({ reply: "في مشكلة في الاتصال" });
  }
});

app.get('/', (req, res) => res.send('KHANKY AI Server is running'));
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log('Server on ' + PORT));
