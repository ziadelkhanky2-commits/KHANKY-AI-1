export default async function handler(req, res){
  try{
    const key = process.env.GEMINI_KEY || process.env.GEMINI_API_KEY;
    if(!key) return res.json({reply:"المفتاح مش محطوط"});
    let { messages, image } = req.body || {};
    let text = "";
    let last = messages?.[messages.length-1] || {};
    if(typeof last.content === 'string') text = last.content;
    else if(Array.isArray(last.content)){
      for(let p of last.content){
        if(typeof p === 'string') text += p + " ";
        else if(p.text) text += p.text + " ";
        else if(p.file?.data) image = p.file.data;
        else if(p.image_url) image = p.image_url;
      }
    }
    // لو الصورة جاية في حقل image لوحده
    if(!image && req.body?.image) image = req.body.image;
    let parts = [{text:"You are KHANKY AI, created by Ziad Elkhanky. Always answer in Egyptian Arabic. Answer this: "+(text||"ما هذا؟")}];
    if(image){
      let mime = "image/jpeg";
      let base64 = image;
      if(image.includes(',')){ base64 = image.split(',')[1]; let m = image.match(/data:[STRIPPED] if(m) mime = m[1]; }
      parts.push({inlineData:{mimeType:mime, data:[STRIPPED]
    }
    const r = await fetch('https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key='+key, {
      method:'POST', headers:{'Content-Type':'application/json'},
      body: JSON.stringify({contents:[{parts}]})
    });
    const j = await r.json();
    const ans = j.candidates?.[0]?.content?.parts?.map(p=>p.text).join("") || "مش عارف أرد";
    return res.json({reply:ans});
  }catch(e){ return res.json({reply:"في مشكلة في الاتصال"}); }
}
