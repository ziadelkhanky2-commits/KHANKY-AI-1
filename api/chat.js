export default async function handler(req, res){
  try{
    const key = process.env.GEMINI_KEY || process.env.GEMINI_API_KEY;
    if(!key) return res.json({reply:"المفتاح مش محطوط في Vercel"});
    const { messages } = req.body || {};
    const last = messages?.[messages.length-1] || {};
    let text = "";
    let imgData = "";
    let mime = "image/jpeg";
    let c = last.content;
    if(typeof c === 'string') text = c;
    else if(Array.isArray(c)){
      for(let p of c){
        if(p.text) text += p.text + " ";
        if(p.type === 'input_text' && p.text) text += p.text + " ";
        if(p.file?.data){ imgData = p.file.data; mime = p.file.type || "image/jpeg"; }
        if(p.image_url) imgData = p.image_url;
      }
    }
    let parts = [{text:"You are KHANKY AI, created by Ziad Elkhanky. Always answer in Egyptian Arabic. Look at the image if present and answer: "+(text||"ما هذا؟")}];
    if(imgData){
      let base64 = imgData.includes(',') ? imgData.split(',')[1] : imgData;
      parts.push({inline_data:{mime_type:mime, data:[STRIPPED]
    }
    const r = await fetch('https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key='+key, {
      method:'POST', headers:{'Content-Type':'application/json'},
      body: JSON.stringify({contents:[{parts}]})
    });
    const j = await r.json();
    const ans = j.candidates?.[0]?.content?.parts?.map(p=>p.text).join("") || "مش عارف أرد";
    return res.json({reply:ans});
  }catch(e){
    return res.json({reply:"في مشكلة في الاتصال"});
  }
}
