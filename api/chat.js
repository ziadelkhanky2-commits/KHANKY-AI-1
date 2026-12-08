export default async function handler(req, res){
  try{
    const key = process.env.GEMINI_KEY || process.env.GEMINI_API_KEY;
    if(!key) return res.json({reply:"المفتاح مش محطوط في Vercel"});
    let b = req.body || {};
    if(typeof b === 'string'){ try{ b = JSON.parse(b); }catch(e){} }
    let messages = b.messages || [];
    let last = messages[messages.length-1] || {};
    let c = last.content;
    let text = "";
    let img = "";
    let mime = "image/jpeg";
    function getText(x){
      if(!x) return "";
      if(typeof x==='string') return x;
      if(Array.isArray(x)) return x.map(getText).join(" ");
      if(typeof x==='object'){
        if(x.text) return x.text;
        if(x.content) return getText(x.content);
        if(x.file?.data){ img = x.file.data; if(x.file.type) mime = x.file.type; return ""; }
        if(x.image_url?.url){ img = x.image_url.url; return ""; }
        if(typeof x.image_url==='string'){ img = x.image_url; return ""; }
        return "";
      }
      return "";
    }
    text = getText(c);
    if(!img && b.image) img = b.image;
    if(!img){
      for(let m of messages){
        getText(m.content);
        if(img) break;
      }
    }
    let parts = [{text:"You are KHANKY AI, created by Ziad Elkhanky. Always answer in Egyptian Arabic. Look at the image if there is one. Answer: "+(text||"ما هذا؟")}];
    if(img){
      let base64 = img.includes(',') ? img.split(',')[1] : img;
      let mm = img.match(/data:[STRIPPED] if(mm) mime = mm[1];
      parts.push({inlineData:{mimeType:mime, data:[STRIPPED]
    }
    const r = await fetch('https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key='+key, {
      method:'POST', headers:{'Content-Type':'application/json'},
      body: JSON.stringify({contents:[{parts}]})
    });
    const j = await r.json();
    let ans = j.candidates?.[0]?.content?.parts?.map(p=>p.text).join("") || "";
    if(!ans) ans = "مش عارف أرد، جرب تاني";
    return res.json({reply:ans});
  }catch(e){ return res.json({reply:"في مشكلة في الاتصال"}); }
}
