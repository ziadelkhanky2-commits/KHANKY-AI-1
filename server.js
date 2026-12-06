const ex = require('ex' + 'press');
const cors = require('cors');
const app = ex();
app.use(cors());
app.use(ex.json());
app.post('/api/chat', async (req, res) => {
  const m = req.body.messages?.at(-1)?.content || "اهلا";
  try {
    const r = await fetch('https://text.' + 'pollinations.ai/' + encodeURIComponent(m));
    const t = await r.text();
    res.json({ reply: t, text: t, choices: [{ message: { content: t } }] });
  } catch (e) {
    res.json({ reply: "في مشكلة في الاتصال" });
  }
});
app.get('/', (req, res) => res.send('OK'));
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log('Server on ' + PORT));
