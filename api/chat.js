export default async function handler(req,res){
  try{
    const key=process.env.GEMINI_KEY;
    let b=req.body||{};
    let msg=b.messages?.[0]||{};
    let q=msg.content||"ما هذا؟";
    let img=b.image||"";
    let parts=[{text:"You are KHANKY AI. Answer in Egyptian Arabic: "+q}];
    if(img){
      let base64=img.includes(',')?img.split(',')[1]:img;
      parts.push({inlineData:{mimeType:"image/jpeg",data:[STRIPPED]
    }
    let r=await fetch('https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key='+key,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({contents:[{parts}]})});
    let j=await r.json();
    let ans=j.candidates?.[0]?.content?.parts?.map(p=>p.text).join("")||"مش عارف أرد";
    return res.json({reply:ans});
  }catch(e){ return res.json({reply:"في مشكلة"}); }
}
