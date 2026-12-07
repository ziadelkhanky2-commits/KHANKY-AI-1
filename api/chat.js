export default async function handler(req, res){
  const key = process.env.GEMINI_KEY || process.env.GEMINI_API_KEY;
  const { messages } = req.body || {};
  const last = messages?.[messages.length-1] || {};
  let text = typeof last.content === 'string' ? last.content : "أهلا";
  if(!key) return res.json({reply:"المفتاح مش محطوط في Vercel"});
  const r = await fetch('https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key='+key, {
    method:'POST', headers:{'Content-Type':'application/json'},
    body: JSON.stringify({contents:[{parts:[{text:"You are KHANKY AI, created by Ziad Elkhanky. Always answer in Egyptian Arabic. "+text}]}]})
  });
  const j = await r.json();
  const ans = j.candidates?.[0]?.content?.parts?.map(p=>p.text).join("") || "مش عارف أرد";
  res.json({reply:ans});
}
