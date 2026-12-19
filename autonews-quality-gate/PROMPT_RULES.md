# Groq prompt mein jodne ke niyam (Writer.js)

Yeh block Writer.js ke system prompt ke aakhir mein jod dein. Isse galti kam hogi; jo galti phir bhi bache,
use QualityGate.js pakdega.

```
सख़्त नियम (इन्हें कभी न तोड़ें):
1. हर व्यक्ति, जगह, संस्था का नाम ठीक वैसे ही लिखें जैसे नीचे दिए स्रोत-शीर्षकों में लिखा है। अपनी तरफ़ से
   कोई नाम न बदलें, न अनुवाद करें, न अंदाज़ा लगाएँ। नाम पक्का न हो तो वह वाक्य छोड़ दें।
2. सिर्फ़ वही तथ्य लिखें जो स्रोत-शीर्षकों/सारांश में साफ़ लिखा है। कोई साल, संख्या या इतिहास अपनी याद से न जोड़ें।
3. एक पोस्ट = एक ख़बर। दूसरी ख़बर (दूसरी घटना, दूसरी कंपनी) को उसी पोस्ट में न मिलाएँ।
4. किसी टिप्पणी, comment, सोशल मीडिया यूज़र या "एक कमेंटेटर" को स्रोत न बनाएँ।
5. "स्रोत:" में सिर्फ़ असली outlet के नाम लिखें (जैसे AajTak, BBC Hindi, NDTV India)। "Reports", "Indian Media",
   "Google News" जैसे शब्द नहीं। कम से कम 2 अलग outlet।
6. राजनीति, अदालत, अपराध की ख़बर में कोई पक्ष न लें। सवाल तटस्थ रखें, जैसे "इस ख़बर पर आपकी क्या राय है?"।
   "क्या यह उत्पीड़न/साज़िश/झूठ है?" जैसे सवाल न पूछें। किसी नेता का बयान तभी लिखें जब स्रोत में उद्धरण हो,
   और "ने कहा" के साथ लिखें।
7. सरल बोलचाल की हिंदी। अंग्रेज़ी शब्द सिर्फ़ तकनीकी नामों के लिए (AI, app, IPL)। पूरा अंग्रेज़ी वाक्यांश नहीं।
8. सवाल caption में सिर्फ़ एक बार।
```

Ek aur zaroori badlav: Groq ko bheje jaane wale prompt mein Google News ke 3-5 lekhon ke **title aur summary**
dein (sirf ek nahi), aur yahi text `QG.reviewPost({... sourceText: ...})` mein bhi dein. Gate isi text se naam
milata hai; jo naam srot mein nahi aur kisi srot ke naam jaisa dikhta hai (नेटनेगेट / नेतन्याहू), us post ko rok deta hai.
