#!/usr/bin/env node
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const projectRoot = join(__dirname, "..");
const csvPath = join(projectRoot, "public", "data", "sample-reviews.csv");
const jsonPath = join(projectRoot, "src", "data", "sample-reviews.json");

const BRANDS = ["Sample Brand A", "Sample Brand B", "Sample Brand C"];
const LANGUAGES = ["en", "hi", "hinglish"];
const PRODUCTS = ["roasted makhana", "millet bites", "roasted chana"];
const SOURCE = "SYNTHETIC_SAMPLE";
const REVIEWS_PER_BRAND_LANGUAGE = 20;
const SENTIMENTS = [
  "praise",
  "complaint",
  "wish",
  "question",
  "mixed",
  "praise",
  "complaint",
  "question",
  "wish",
  "mixed",
];
const HEADERS = [
  "review_id",
  "brand",
  "product",
  "review_text",
  "rating",
  "date",
  "source",
  "language",
];

const BRAND_PROFILES = {
  "Sample Brand A": {
    praiseAspects: ["freshness", "nutrition", "ingredients", "taste"],
    complaintAspects: ["price", "packaging", "quantity", "availability"],
    wishAspects: ["price", "packaging", "availability", "nutrition"],
    questionAspects: ["ingredients", "nutrition", "freshness", "availability"],
  },
  "Sample Brand B": {
    praiseAspects: ["price", "quantity", "taste", "packaging"],
    complaintAspects: ["taste", "freshness", "availability", "packaging"],
    wishAspects: ["quantity", "price", "packaging", "taste"],
    questionAspects: ["availability", "ingredients", "nutrition", "price"],
  },
  "Sample Brand C": {
    praiseAspects: ["taste", "freshness", "ingredients", "price"],
    complaintAspects: ["quantity", "availability", "packaging", "ingredients"],
    wishAspects: ["availability", "freshness", "quantity", "ingredients"],
    questionAspects: ["taste", "price", "quantity", "ingredients"],
  },
};

const CONTENT = {
  en: {
    praise: [
      { aspect: "taste", text: "The roasted makhana tastes light and crisp, not oily." },
      { aspect: "taste", text: "The millet bites have a clean, nutty finish that I enjoyed." },
      { aspect: "taste", text: "The roasted chana is crunchy and well seasoned without being harsh." },
      { aspect: "price", text: "The price feels fair for the quantity in the pack." },
      { aspect: "price", text: "For a healthy snack, the value pack is genuinely reasonable." },
      { aspect: "quantity", text: "The quantity is generous enough for sharing." },
      { aspect: "quantity", text: "The pack lasted me through several tea breaks." },
      { aspect: "packaging", text: "The resealable pouch kept the snack crisp after opening." },
      { aspect: "packaging", text: "The packaging is neat and the portion is easy to store." },
      { aspect: "freshness", text: "The batch tasted fresh and the crunch was still there." },
      { aspect: "freshness", text: "Everything in the pack was crisp, with no stale pieces." },
      { aspect: "nutrition", text: "I like that it is baked and not deep fried." },
      { aspect: "nutrition", text: "The protein and fibre numbers make it a useful snack." },
      { aspect: "ingredients", text: "The ingredient list is short and easy to understand." },
      { aspect: "ingredients", text: "I appreciate that the flavour comes without too many additives." },
      { aspect: "availability", text: "It was easy to find on the shelf this time." },
      { aspect: "availability", text: "The pack was in stock at my local store, which made me try it." },
    ],
    complaint: [
      { aspect: "taste", text: "The seasoning was uneven and a few pieces tasted bland." },
      { aspect: "taste", text: "The batch tasted a little stale around the edges." },
      { aspect: "price", text: "The price is too high for such a small pack." },
      { aspect: "price", text: "I feel the pack is overpriced for an everyday snack." },
      { aspect: "quantity", text: "The pack is mostly air and the actual quantity feels low." },
      { aspect: "quantity", text: "For the price, the portion is not enough for a family." },
      { aspect: "packaging", text: "The zip lock failed after the first opening." },
      { aspect: "packaging", text: "The pack was crushed and several pieces were broken." },
      { aspect: "freshness", text: "A few pieces were soft and clearly not fresh." },
      { aspect: "freshness", text: "The snack lost its crunch within a day of opening." },
      { aspect: "nutrition", text: "The salt level is higher than I expected for a healthy snack." },
      { aspect: "nutrition", text: "The nutrition label is not clear about added sugar." },
      { aspect: "ingredients", text: "The ingredient list is confusing and needs a simpler explanation." },
      { aspect: "ingredients", text: "I could not tell whether the flavouring is natural." },
      { aspect: "availability", text: "It is often out of stock at my nearby store." },
      { aspect: "availability", text: "I had to check three shops before finding it." },
    ],
    wish: [
      { aspect: "taste", text: "I wish there was a spicier variant with the same light base." },
      { aspect: "taste", text: "A tangy flavour option would make this more exciting." },
      { aspect: "price", text: "A smaller trial pack at a lower price would help first-time buyers." },
      { aspect: "price", text: "I wish the multipack had a better per-pack price." },
      { aspect: "quantity", text: "A family-size pack would be useful for sharing." },
      { aspect: "quantity", text: "I wish there was a portion-controlled mini pack for travel." },
      { aspect: "packaging", text: "A sturdier resealable pouch would help keep the crunch." },
      { aspect: "packaging", text: "I wish the pack had a clear freshness window." },
      { aspect: "freshness", text: "I wish the pack showed the packing date more clearly." },
      { aspect: "freshness", text: "A freshness indicator would make the purchase easier." },
      { aspect: "nutrition", text: "A higher-protein version would be worth paying for." },
      { aspect: "nutrition", text: "I wish the salt could be reduced without losing flavour." },
      { aspect: "ingredients", text: "I wish the ingredient source was explained on the pack." },
      { aspect: "ingredients", text: "A clean-label version with fewer additives would be great." },
      { aspect: "availability", text: "I wish this was stocked in more neighbourhood stores." },
      { aspect: "availability", text: "Please make the variety pack available online more often." },
    ],
    question: [
      { aspect: "taste", text: "Is the seasoning adjustable, or does it come in only one flavour level?" },
      { aspect: "taste", text: "How spicy is the millet bite compared with regular namkeen?" },
      { aspect: "price", text: "Is there a bulk price for offices or small events?" },
      { aspect: "price", text: "Why is the pack priced higher than similar snacks?" },
      { aspect: "quantity", text: "How many servings are actually in one pack?" },
      { aspect: "quantity", text: "Is the listed weight the net weight after packaging?" },
      { aspect: "packaging", text: "Is the pouch fully resealable after opening?" },
      { aspect: "packaging", text: "Can the pack be recycled locally?" },
      { aspect: "freshness", text: "What is the typical shelf life after opening?" },
      { aspect: "freshness", text: "How do you keep the product crisp without preservatives?" },
      { aspect: "nutrition", text: "How much added salt is in one serving?" },
      { aspect: "nutrition", text: "Is the product suitable for a low-sugar diet?" },
      { aspect: "ingredients", text: "Could you share the full ingredient list?" },
      { aspect: "ingredients", text: "Does the seasoning contain any artificial colours?" },
      { aspect: "availability", text: "Which stores in Pune usually stock this?" },
      { aspect: "availability", text: "Will the roasted chana be back in stock soon?" },
    ],
    closers: {
      praise: [
        "I would buy this again.",
        "This has become a repeat snack for me.",
        "Happy with this purchase.",
        "The pack disappeared quickly at home.",
        "A solid option for tea-time.",
      ],
      complaint: [
        "Please fix this in the next batch.",
        "I hope the quality improves.",
        "Not worth repeating unless this changes.",
        "This was disappointing for the price.",
        "I expected better consistency.",
      ],
      wish: [
        "Please consider this for the next range.",
        "That would make repeat purchase easier.",
        "A small change like this would help.",
        "I would switch back for this.",
        "Worth testing with regular buyers.",
      ],
      question: [
        "Please share the details.",
        "Would like a clear answer before buying again.",
        "Can you confirm this on the pack?",
        "This information would help.",
        "Please clarify for regular customers.",
      ],
      mixed: [
        "The idea is right, but the execution needs work.",
        "I want to like it, so consistency matters.",
        "A few fixes would make this a repeat purchase.",
        "Good potential, but not reliable yet.",
        "Close, but the batch quality needs to improve.",
      ],
    },
  },

  hi: {
    praise: [
      { aspect: "taste", text: "रोस्टेड मखाना हल्का और कुरकुरा है, तेल जैसा भारीपन नहीं लगता।" },
      { aspect: "taste", text: "मिलेट बाइट्स का स्वाद साफ और हल्का मीठा-सा है, मुझे अच्छा लगा।" },
      { aspect: "taste", text: "रोस्टेड चना अच्छी तरह भुना है और मसाला तेज नहीं है।" },
      { aspect: "price", text: "पैक की मात्रा के हिसाब से कीमत ठीक लगती है।" },
      { aspect: "price", text: "हेल्दी स्नैक के लिए वैल्यू पैक की कीमत वाजिब है।" },
      { aspect: "quantity", text: "मात्रा इतनी है कि घर में बांटकर खाई जा सकती है।" },
      { aspect: "quantity", text: "पैक कई बार चाय के साथ चला।" },
      { aspect: "packaging", text: "रीसील पाउच की वजह से खोलने के बाद भी कुरकुरापन बना रहा।" },
      { aspect: "packaging", text: "पैकेजिंग साफ-सुथरी है और रखना आसान है।" },
      { aspect: "freshness", text: "बैच ताजा लगा और कुरकुरापन भी अच्छा था।" },
      { aspect: "freshness", text: "पैक में कोई सॉफ्ट या बासी टुकड़ा नहीं मिला।" },
      { aspect: "nutrition", text: "यह बेक किया हुआ है, डीप फ्राई नहीं, यह अच्छी बात है।" },
      { aspect: "nutrition", text: "प्रोटीन और फाइबर की मात्रा इसे अच्छा स्नैक बनाती है।" },
      { aspect: "ingredients", text: "सामग्री की सूची छोटी और समझने में आसान है।" },
      { aspect: "ingredients", text: "स्वाद के लिए बहुत ज्यादा एडिटिव्स नहीं डाले गए हैं।" },
      { aspect: "availability", text: "इस बार दुकान पर आसानी से मिल गया।" },
      { aspect: "availability", text: "लोकल स्टोर पर स्टॉक था, इसलिए ट्रायल किया।" },
    ],
    complaint: [
      { aspect: "taste", text: "मसाला एक जैसा नहीं था, कुछ टुकड़े बिल्कुल फीके लगे।" },
      { aspect: "taste", text: "बैच किनारों से थोड़ा बासी लगा।" },
      { aspect: "price", text: "इतने छोटे पैक के लिए कीमत ज्यादा है।" },
      { aspect: "price", text: "रोज के स्नैक के हिसाब से यह महंगा लगता है।" },
      { aspect: "quantity", text: "पैक में ज्यादातर हवा है, असली मात्रा कम लगती है।" },
      { aspect: "quantity", text: "इस कीमत पर परिवार के लिए मात्रा कम है।" },
      { aspect: "packaging", text: "पहली बार खोलने के बाद जिप लॉक काम नहीं किया।" },
      { aspect: "packaging", text: "पैक दबा हुआ आया और कई टुकड़े टूट गए।" },
      { aspect: "freshness", text: "कुछ टुकड़े सॉफ्ट थे और साफ पता चल रहा था कि ताजे नहीं हैं।" },
      { aspect: "freshness", text: "खोलने के एक दिन में ही कुरकुरापन चला गया।" },
      { aspect: "nutrition", text: "हेल्दी स्नैक के नाम पर नमक ज्यादा लगा।" },
      { aspect: "nutrition", text: "न्यूट्रिशन लेबल पर शुगर की जानकारी साफ नहीं है।" },
      { aspect: "ingredients", text: "सामग्री की सूची उलझी हुई है, आसान भाषा में बतानी चाहिए।" },
      { aspect: "ingredients", text: "समझ नहीं आया कि फ्लेवर नेचुरल है या नहीं।" },
      { aspect: "availability", text: "पास की दुकान पर अक्सर स्टॉक खत्म रहता है।" },
      { aspect: "availability", text: "ढूंढने के लिए तीन दुकानों में जाना पड़ा।" },
    ],
    wish: [
      { aspect: "taste", text: "उसी हल्के बेस पर तीखा वेरिएंट हो तो अच्छा रहेगा।" },
      { aspect: "taste", text: "थोड़ा चटपटा स्वाद इसको और मजेदार बना देगा।" },
      { aspect: "price", text: "नए ग्राहकों के लिए कम कीमत वाला छोटा ट्रायल पैक होना चाहिए।" },
      { aspect: "price", text: "मल्टीपैक का पर-पैक दाम थोड़ा कम हो तो रिपीट करना आसान होगा।" },
      { aspect: "quantity", text: "शेयर करने के लिए फैमिली साइज पैक उपयोगी होगा।" },
      { aspect: "quantity", text: "ट्रैवल के लिए छोटा पोर्शन कंट्रोल पैक होना चाहिए।" },
      { aspect: "packaging", text: "मजबूत रीसील पाउच हो तो कुरकुरापन बेहतर बना रहेगा।" },
      { aspect: "packaging", text: "पैक पर ताजगी की साफ विंडो होनी चाहिए।" },
      { aspect: "freshness", text: "पैकिंग डेट और साफ दिखे तो खरीदने में भरोसा रहेगा।" },
      { aspect: "freshness", text: "फ्रेशनेस इंडिकेटर होना चाहिए।" },
      { aspect: "nutrition", text: "ज्यादा प्रोटीन वाला वर्जन हो तो कीमत देना उचित लगेगा।" },
      { aspect: "nutrition", text: "स्वाद बिगाड़े बिना नमक कम करने की कोशिश करें।" },
      { aspect: "ingredients", text: "पैक पर सामग्री का स्रोत बताया जाए तो अच्छा रहेगा।" },
      { aspect: "ingredients", text: "कम एडिटिव्स वाला क्लीन-लेबल वर्जन आना चाहिए।" },
      { aspect: "availability", text: "इसे और आसपास की दुकानों में रखा जाए।" },
      { aspect: "availability", text: "वेरायटी पैक ऑनलाइन ज्यादा बार उपलब्ध हो।" },
    ],
    question: [
      { aspect: "taste", text: "क्या मसाला अलग-अलग लेवल में आता है या सिर्फ एक ही स्वाद है?" },
      { aspect: "taste", text: "मिलेट बाइट सामान्य नमकीन से कितना तीखा है?" },
      { aspect: "price", text: "ऑफिस या छोटे इवेंट के लिए बल्क प्राइस है क्या?" },
      { aspect: "price", text: "यह पैक दूसरे स्नैक्स से महंगा क्यों है?" },
      { aspect: "quantity", text: "एक पैक में असल में कितने सर्विंग हैं?" },
      { aspect: "quantity", text: "जो वजन लिखा है वह पैकेजिंग के बाद का नेट वजन है?" },
      { aspect: "packaging", text: "खोलने के बाद पाउच पूरी तरह रीसील होता है क्या?" },
      { aspect: "packaging", text: "पैक लोकल में रीसायकल हो सकता है?" },
      { aspect: "freshness", text: "खोलने के बाद सामान्य शेल्फ लाइफ कितनी है?" },
      { aspect: "freshness", text: "बिना प्रिजर्वेटिव के कुरकुरापन कैसे बनाए रखते हैं?" },
      { aspect: "nutrition", text: "एक सर्विंग में कितना अतिरिक्त नमक है?" },
      { aspect: "nutrition", text: "क्या यह प्रोडक्ट लो-शुगर डाइट के लिए ठीक है?" },
      { aspect: "ingredients", text: "पूरी सामग्री की सूची साझा कर सकते हैं?" },
      { aspect: "ingredients", text: "मसाले में कोई आर्टिफिशियल रंग है क्या?" },
      { aspect: "availability", text: "पुणे में किन दुकानों पर यह आमतौर पर मिलता है?" },
      { aspect: "availability", text: "रोस्टेड चना फिर से स्टॉक में कब आएगा?" },
    ],
    closers: {
      praise: [
        "दोबारा खरीदने का मन है।",
        "घर पर पैक जल्दी खत्म हो गया।",
        "चाय के साथ अच्छा लगा।",
        "कुल मिलाकर अच्छा अनुभव रहा।",
        "ऐसे स्नैक की तलाश थी।",
      ],
      complaint: [
        "अगली बैच में सुधार होना चाहिए।",
        "कीमत के हिसाब से यह ठीक नहीं लगा।",
        "उम्मीद से कम अच्छा रहा।",
        "क्वालिटी में निरंतरता चाहिए।",
        "दोबारा लेने का मन नहीं है।",
      ],
      wish: [
        "अगली रेंज में इसे जरूर सोचें।",
        "ऐसा विकल्प हो तो दोबारा लेना आसान होगा।",
        "छोटा बदलाव बड़ा फर्क लाएगा।",
        "नियमित ग्राहक इसकी कदर करेंगे।",
        "एक बार ट्रायल पैक में देखना चाहिए।",
      ],
      question: [
        "कृपया जानकारी साझा करें।",
        "खरीदने से पहले साफ जवाब चाहिए।",
        "क्या पैक पर यह जानकारी मिल सकती है?",
        "इसकी पुष्टि हो जाए तो अच्छा रहेगा।",
        "नियमित ग्राहकों के लिए यह स्पष्ट होना चाहिए।",
      ],
      mixed: [
        "विचार अच्छा है, पर अमल में सुधार चाहिए।",
        "मन तो करता है, पर निरंतरता जरूरी है।",
        "थोड़ी मरम्मत से यह दोबारा खरीदने लायक बनेगा।",
        "संभावना अच्छी है, भरोसा अभी नहीं।",
        "करीब है, पर बैच क्वालिटी बेहतर होनी चाहिए।",
      ],
    },
  },

  hinglish: {
    praise: [
      { aspect: "taste", text: "Roasted makhana light aur crispy hai, oily feeling nahi aati." },
      { aspect: "taste", text: "Millet bites ka taste clean aur halka nutty hai, mujhe accha laga." },
      { aspect: "taste", text: "Roasted chana achha bhuna hai aur masala zyada tez nahi hai." },
      { aspect: "price", text: "Pack ki quantity ke hisaab se price theek lagti hai." },
      { aspect: "price", text: "Healthy snack ke liye value pack genuinely reasonable hai." },
      { aspect: "quantity", text: "Quantity itni hai ki ghar mein share kar sakte hain." },
      { aspect: "quantity", text: "Pack kai baar chai ke saath chala." },
      { aspect: "packaging", text: "Reseal pouch ki wajah se kholne ke baad bhi crunch bana raha." },
      { aspect: "packaging", text: "Packaging neat hai aur store karna easy hai." },
      { aspect: "freshness", text: "Batch fresh laga aur crunch bhi achha tha." },
      { aspect: "freshness", text: "Pack mein koi soft ya stale piece nahi mila." },
      { aspect: "nutrition", text: "Baked hai, deep fried nahi, ye achhi baat hai." },
      { aspect: "nutrition", text: "Protein aur fibre ki value isko useful snack banati hai." },
      { aspect: "ingredients", text: "Ingredient list chhoti aur samajhne mein easy hai." },
      { aspect: "ingredients", text: "Flavour ke liye zyada additives nahi lagte." },
      { aspect: "availability", text: "Is baar shelf par easily mil gaya." },
      { aspect: "availability", text: "Local store par stock tha, isliye try kiya." },
    ],
    complaint: [
      { aspect: "taste", text: "Masala even nahi tha, kuch pieces bilkul bland lage." },
      { aspect: "taste", text: "Batch edges se thoda stale lag raha tha." },
      { aspect: "price", text: "Itne chhote pack ke liye price zyada hai." },
      { aspect: "price", text: "Everyday snack ke hisaab se ye mehnga lagta hai." },
      { aspect: "quantity", text: "Pack mein zyada hawa hai, actual quantity kam lagti hai." },
      { aspect: "quantity", text: "Is price par family ke liye portion kam hai." },
      { aspect: "packaging", text: "Pehli baar kholne ke baad zip lock fail ho gaya." },
      { aspect: "packaging", text: "Pack dab kar aaya aur kai pieces toot gaye." },
      { aspect: "freshness", text: "Kuch pieces soft the aur clearly fresh nahi lag rahe the." },
      { aspect: "freshness", text: "Kholne ke ek din mein hi crunch chala gaya." },
      { aspect: "nutrition", text: "Healthy snack ke naam par salt zyada laga." },
      { aspect: "nutrition", text: "Nutrition label par added sugar clear nahi hai." },
      { aspect: "ingredients", text: "Ingredient list confusing hai, simple explanation chahiye." },
      { aspect: "ingredients", text: "Samajh nahi aaya flavouring natural hai ya nahi." },
      { aspect: "availability", text: "Paas ki dukaan par often out of stock rehta hai." },
      { aspect: "availability", text: "Dhoondhne ke liye teen shops mein jaana pada." },
    ],
    wish: [
      { aspect: "taste", text: "Same light base par spicy variant ho to maza aayega." },
      { aspect: "taste", text: "Thoda tangy flavour isko aur interesting bana dega." },
      { aspect: "price", text: "New buyers ke liye lower price ka chhota trial pack hona chahiye." },
      { aspect: "price", text: "Multipack ka per-pack price thoda kam ho to repeat easy hoga." },
      { aspect: "quantity", text: "Sharing ke liye family-size pack useful hoga." },
      { aspect: "quantity", text: "Travel ke liye portion-controlled mini pack aana chahiye." },
      { aspect: "packaging", text: "Sturdier resealable pouch ho to crunch better rahega." },
      { aspect: "packaging", text: "Pack par clear freshness window honi chahiye." },
      { aspect: "freshness", text: "Packing date clearly dikhe to buying decision easy hoga." },
      { aspect: "freshness", text: "Freshness indicator hona chahiye." },
      { aspect: "nutrition", text: "Higher-protein version ho to pay karna worth lagega." },
      { aspect: "nutrition", text: "Flavour bigaade bina salt kam karne ki koshish karein." },
      { aspect: "ingredients", text: "Pack par ingredient source explain kiya jaye to accha hoga." },
      { aspect: "ingredients", text: "Clean-label version with fewer additives aana chahiye." },
      { aspect: "availability", text: "Isko aur neighbourhood stores mein stock karein." },
      { aspect: "availability", text: "Variety pack online zyada often available ho." },
    ],
    question: [
      { aspect: "taste", text: "Seasoning adjustable hai ya sirf ek hi flavour level aata hai?" },
      { aspect: "taste", text: "Millet bite regular namkeen se kitna spicy hai?" },
      { aspect: "price", text: "Office ya small event ke liye bulk price hai kya?" },
      { aspect: "price", text: "Ye pack similar snacks se mehnga kyun hai?" },
      { aspect: "quantity", text: "Ek pack mein actually kitni servings hain?" },
      { aspect: "quantity", text: "Jo weight likha hai wo net weight hai na?" },
      { aspect: "packaging", text: "Kholne ke baad pouch fully resealable hai kya?" },
      { aspect: "packaging", text: "Pack locally recycle ho sakta hai?" },
      { aspect: "freshness", text: "Kholne ke baad typical shelf life kitni hai?" },
      { aspect: "freshness", text: "Preservatives ke bina crunch kaise maintain karte hain?" },
      { aspect: "nutrition", text: "Ek serving mein added salt kitna hai?" },
      { aspect: "nutrition", text: "Ye low-sugar diet ke liye suitable hai?" },
      { aspect: "ingredients", text: "Full ingredient list share kar sakte hain?" },
      { aspect: "ingredients", text: "Seasoning mein artificial colours hain kya?" },
      { aspect: "availability", text: "Pune mein kaunse stores par usually stock hota hai?" },
      { aspect: "availability", text: "Roasted chana dobara stock mein kab aayega?" },
    ],
    closers: {
      praise: [
        "Dobara lunga.",
        "Ghar par pack jaldi khatam ho gaya.",
        "Chai ke saath mast laga.",
        "Overall paisa vasool laga.",
        "Aise snack ki hi talash thi.",
      ],
      complaint: [
        "Next batch mein improve karna chahiye.",
        "Price ke hisaab se theek nahi laga.",
        "Expectation se kam raha.",
        "Quality consistent honi chahiye.",
        "Dobara lene ka mann nahi hai.",
      ],
      wish: [
        "Next range mein ye option zaroor sochein.",
        "Aisa pack ho to repeat karna easy hoga.",
        "Chhota change bada difference layega.",
        "Regular buyers isko pasand karenge.",
        "Trial pack mein try karna chahiye.",
      ],
      question: [
        "Please details share karein.",
        "Buy karne se pehle clear answer chahiye.",
        "Pack par ye info mil sakti hai kya?",
        "Confirm ho jaye to better rahega.",
        "Regular customers ke liye clear hona chahiye.",
      ],
      mixed: [
        "Idea sahi hai, par execution sudharna chahiye.",
        "Mann to karta hai, par consistency zaroori hai.",
        "Thoda fix karein to repeat purchase ban jayega.",
        "Potential achha hai, bharosa abhi nahi.",
        "Close hai, par batch quality better honi chahiye.",
      ],
    },
  },
};

function pick(values, seed) {
  return values[Math.abs(seed) % values.length];
}

function entriesFor(language, sentiment, aspect) {
  const entries = CONTENT[language][sentiment].filter((entry) => entry.aspect === aspect);
  if (entries.length === 0) {
    throw new Error(`Missing content fragment for ${language}/${sentiment}/${aspect}`);
  }
  return entries;
}

function normalizeReviewText(text) {
  return text.toLowerCase().replace(/[\p{P}\p{S}\s]+/gu, " ").trim();
}

function buildReviewText({ brand, language, sentiment, index, attempt }) {
  const profile = BRAND_PROFILES[brand];
  const content = CONTENT[language];

  if (sentiment === "mixed") {
    const complaintAspect = pick(profile.complaintAspects, index + attempt);
    const praiseAspect = pick(profile.praiseAspects, index + attempt + 1);
    const complaintText = pick(
      entriesFor(language, "complaint", complaintAspect),
      index + attempt + 2,
    ).text;
    const praiseText = pick(
      entriesFor(language, "praise", praiseAspect),
      index + attempt + 3,
    ).text;
    return [
      complaintText,
      praiseText,
      pick(content.closers.mixed, index + attempt + 4),
    ].join(" ");
  }

  const aspectList = profile[`${sentiment}Aspects`];
  if (!aspectList) {
    throw new Error(`Missing aspect list for ${brand}/${sentiment}`);
  }

  const aspect = pick(aspectList, index + attempt);
  const mainText = pick(
    entriesFor(language, sentiment, aspect),
    index + attempt + 5,
  ).text;

  return [mainText, pick(content.closers[sentiment], index + attempt + 6)].join(" ");
}

function ratingFor(sentiment, seed) {
  if (sentiment === "praise") return seed % 3 === 0 ? 5 : 4;
  if (sentiment === "complaint") return seed % 2 === 0 ? 1 : 2;
  if (sentiment === "mixed") return seed % 2 === 0 ? 3 : 4;
  return 3;
}

function dateFor(index) {
  const start = Date.UTC(2025, 0, 1);
  const date = new Date(start + index * 24 * 60 * 60 * 1000);
  return date.toISOString().slice(0, 10);
}

function csvEscape(value) {
  const stringValue = String(value);
  if (/[",\n\r]/.test(stringValue)) {
    return `"${stringValue.replace(/"/g, '""')}"`;
  }
  return stringValue;
}

function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];

    if (inQuotes) {
      if (char === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += char;
      }
      continue;
    }

    if (char === '"') {
      inQuotes = true;
    } else if (char === ",") {
      row.push(field);
      field = "";
    } else if (char === "\n") {
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else if (char !== "\r") {
      field += char;
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }

  if (rows.length > 0 && rows[rows.length - 1].length === 1 && rows[rows.length - 1][0] === "") {
    rows.pop();
  }

  return rows;
}

function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

async function main() {
  const reviews = [];
  const seenByBrand = new Map(BRANDS.map((brand) => [brand, new Set()]));
  let sequence = 0;

  for (let brandIndex = 0; brandIndex < BRANDS.length; brandIndex += 1) {
    const brand = BRANDS[brandIndex];

    for (let languageIndex = 0; languageIndex < LANGUAGES.length; languageIndex += 1) {
      const language = LANGUAGES[languageIndex];

      for (let i = 0; i < REVIEWS_PER_BRAND_LANGUAGE; i += 1) {
        const product = PRODUCTS[(i + brandIndex + languageIndex) % PRODUCTS.length];
        const sentiment = SENTIMENTS[i % SENTIMENTS.length];

        let attempt = 0;
        let reviewText = "";
        let normalized = "";

        do {
          reviewText = buildReviewText({
            brand,
            language,
            sentiment,
            index: i,
            attempt,
          });
          normalized = normalizeReviewText(reviewText);
          attempt += 1;

          if (attempt > 500) {
            throw new Error(`Could not create a unique review for ${brand}/${language}/${i}`);
          }
        } while (seenByBrand.get(brand).has(normalized));

        seenByBrand.get(brand).add(normalized);
        sequence += 1;

        reviews.push({
          review_id: `GR-${String(sequence).padStart(3, "0")}`,
          brand,
          product,
          review_text: reviewText,
          rating: ratingFor(sentiment, i + attempt),
          date: dateFor(sequence - 1),
          source: SOURCE,
          language,
        });
      }
    }
  }

  const csv = [
    HEADERS.join(","),
    ...reviews.map((review) =>
      HEADERS.map((header) => csvEscape(review[header])).join(","),
    ),
  ].join("\n") + "\n";

  const json = `${JSON.stringify(reviews, null, 2)}\n`;

  await mkdir(dirname(csvPath), { recursive: true });
  await mkdir(dirname(jsonPath), { recursive: true });
  await writeFile(csvPath, csv, "utf8");
  await writeFile(jsonPath, json, "utf8");

  const csvFromDisk = await readFile(csvPath, "utf8");
  const jsonFromDisk = JSON.parse(await readFile(jsonPath, "utf8"));
  const csvRows = parseCsv(csvFromDisk);
  const csvHeader = csvRows[0];
  const csvRecords = csvRows.slice(1).map((row) => {
    const record = {};
    csvHeader.forEach((header, index) => {
      record[header] = row[index];
    });
    record.rating = Number(record.rating);
    return record;
  });

  assert(jsonFromDisk.length === 180, "Expected exactly 180 reviews in JSON");
  assert(csvRecords.length === 180, "Expected exactly 180 data rows in CSV");
  assert(JSON.stringify(csvHeader) === JSON.stringify(HEADERS), "CSV header mismatch");
  assert(
    new Set(jsonFromDisk.map((review) => review.review_id)).size === 180,
    "Duplicate review IDs found",
  );
  assert(
    jsonFromDisk.every((review) => review.source === SOURCE),
    "Unexpected source value",
  );
  assert(
    jsonFromDisk.every((review) => LANGUAGES.includes(review.language)),
    "Unexpected language value",
  );
  assert(
    jsonFromDisk.every((review) => PRODUCTS.includes(review.product)),
    "Unexpected product value",
  );
  assert(
    jsonFromDisk.every(
      (review) =>
        Number.isInteger(review.rating) && review.rating >= 1 && review.rating <= 5,
    ),
    "Rating must be an integer from 1 to 5",
  );
  assert(
    jsonFromDisk.every((review) => /^\d{4}-\d{2}-\d{2}$/.test(review.date)),
    "Invalid date format",
  );

  for (const brand of BRANDS) {
    const brandReviews = jsonFromDisk.filter((review) => review.brand === brand);
    assert(brandReviews.length === 60, `Expected 60 reviews for ${brand}`);

    const normalizedTexts = brandReviews.map((review) =>
      normalizeReviewText(review.review_text),
    );
    assert(
      new Set(normalizedTexts).size === normalizedTexts.length,
      `Duplicate normalized review text within ${brand}`,
    );
  }

  for (const language of LANGUAGES) {
    const languageReviews = jsonFromDisk.filter(
      (review) => review.language === language,
    );
    assert(
      languageReviews.length === 60,
      `Expected 60 reviews for language ${language}`,
    );
  }

  for (const brand of BRANDS) {
    for (const language of LANGUAGES) {
      const count = jsonFromDisk.filter(
        (review) => review.brand === brand && review.language === language,
      ).length;
      assert(
        count === 20,
        `Expected 20 reviews for ${brand}/${language}, received ${count}`,
      );
    }
  }

  assert(
    JSON.stringify(csvRecords) === JSON.stringify(jsonFromDisk),
    "CSV and JSON records are not consistent",
  );

  console.log("Generated 180 synthetic reviews.");
  console.log(`CSV: ${csvPath}`);
  console.log(`JSON: ${jsonPath}`);
  console.log(
    "All checks passed: counts, distributions, IDs, duplicates, ratings, CSV/JSON consistency.",
  );
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
