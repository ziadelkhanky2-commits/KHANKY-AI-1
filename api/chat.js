export default async function handler(req,res){
  try{
    const key=process.env.GEMINI_KEY;
    let b=req.body||{};
    let msg=b.messages?.[b.messages.length-1]||{};
let q=""; let img="";
if(typeof msg.content==='string') q=msg.content;
else if(Array.isArray(msg.content)){ for(let p of msg.content){ if(p.text) q+=p.text+" "; if(p.file?.data) img=p.file.data; if(p.image_url?.url) img=p.image_url.url; } }
if(!q) q="ما هذا؟";
if(typeof b.image==='string') img=b.image;
else if(b.image && b.image.data) img=b.image.data;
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
