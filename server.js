const express = require('express');
const cors = require('cors');
const app = express();
app.use(cors());

app.post('/api/chat', async (req, res) => {
  try {
    const apiKey = process.env.GROQ_API_KEY;
    if (!apiKey) {
      console.error("تحذير: مفتاح GROQ_API_KEY غير مضبوط في بيئة السيرفر.");
      return res.status(500).json({ 
        reply: "مفتاح الربط غير مضبوط في السيرفر." 
      });
    }

    res.status(200).json({ reply: "الرد من السيرفر" });

  } catch (error) {
    console.error("خطأ أثناء معالجة طلب الشات:", error);
    res.status(500).json({ 
      reply: "حدث خطأ في السيرفر، جرب تاني بعد شوية." 
    });
  }
});

app.listen(3000, () => {
  console.log("السيرفر يعمل على المنفذ 3000");
});
