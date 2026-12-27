"use client";
import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { useRouter } from "next/navigation";
import { CheckCircle, MessageCircle, Link, ArrowRight, Share2, Trash2 } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { apiClient } from "@/lib/apiClient";
import { getMultilingualReminder, normalizeLangCode } from "@/lib/languages";
import { useT } from "@/lib/i18n";

const successTranslations = {
  en: {
    creditAdded: "Credit Added Successfully",
    expenseRecorded: "Expense Recorded",
    salesRecorded: "Sales Recorded",
    paymentRecorded: "Payment Recorded",
    successCreditMsg: "Successfully recorded ₹{amount} for {customer} in the business ledger.",
    successCashbookMsg: "Successfully recorded ₹{amount} for {customer} in the business Cashbook.",
    transactionCode: "Transaction Code",
    categoryNote: "Category / Note",
    customer: "Customer",
    amount: "Amount",
    type: "Type",
    dueDate: "Due Date",
    recordedOn: "Recorded On",
    note: "Note",
    typeCredit: "Give Credit",
    typePayment: "Get Payment",
    typeExpense: "Cash Out (Expense)",
    typeSales: "Cash In (Sales)",
    recordMore: "Record More Entries",
    goToDashboard: "Go to Dashboard",
    whatsappReminder: "WhatsApp reminder format",
    whatsappReceipt: "WhatsApp receipt format",
    paymentLink: "Payment link",
    copy: "Copy",
    copied: "Copied ✓",
    shareReceipt: "Share Receipt on WhatsApp",
    whatsappReminderTemplate: "*Srutik Reminder*\n\n{customer}! 🙏 Your pending credit of ₹{amount} has been successfully recorded.\nNote: {note}\nDue Date: {dueDate}\n\nPay here: {link}\n\n*{shopName}*\nSupported by Srutik",
    whatsappReceiptTemplate: "*Payment Confirmation*\n\nHello! You have successfully paid ₹{amount} to {shopName}.\nDate: {date}\n\nThank you! 🙏\n\n*{shopName}*\nSupported by Srutik",
    whatsappReminderPreview: "\"{customer}! 🙏 Your pending credit of ₹{amount} has been recorded. Due date: {dueDate}.\"",
    whatsappReceiptPreview: "\"*Payment Confirmation* You have paid ₹{amount} to {shopName}. Date: {date}. Thank you! 🙏\"",
    cancelTransaction: "Cancel / Delete Transaction",
    cancelling: "Cancelling..."
  },
  hi: {
    creditAdded: "उधार सफलतापूर्वक जोड़ा गया",
    expenseRecorded: "खर्च सफलतापूर्वक दर्ज किया गया",
    salesRecorded: "बिक्री सफलतापूर्वक दर्ज की गई",
    paymentRecorded: "भुगतान सफलतापूर्वक दर्ज किया गया",
    successCreditMsg: "सफलतापूर्वक व्यापार लेजर में {customer} के लिए ₹{amount} दर्ज किया गया।",
    successCashbookMsg: "सफलतापूर्वक व्यापार कैशबुक में {customer} के लिए ₹{amount} दर्ज किया गया।",
    transactionCode: "लेन-देन कोड",
    categoryNote: "कैशबुक विवरण / श्रेणी",
    customer: "ग्राहक का नाम",
    amount: "राशि",
    type: "प्रकार",
    dueDate: "देय तिथि",
    recordedOn: "दर्ज किया गया",
    note: "टिप्पणी",
    typeCredit: "उधार दिया (Credit)",
    typePayment: "भुगतान लिया (Debit)",
    typeExpense: "खर्च (Cash Out)",
    typeSales: "कमाई (Cash In)",
    recordMore: "और एंट्री करो",
    goToDashboard: "डैशबोर्ड पर जाओ",
    whatsappReminder: "व्हाट्सएप रिमाइंडर प्रारूप",
    whatsappReceipt: "व्हाट्सएप रसीद प्रारूप",
    paymentLink: "भुगतान लिंक",
    copy: "कॉपी करें",
    copied: "कॉपी किया गया ✓",
    shareReceipt: "व्हाट्सएप पर रसीद साझा करें",
    whatsappReminderTemplate: "*Srutik Reminder*\n\n{customer} जी! 🙏 आपका ₹{amount} का लंबित उधार सफलतापूर्वक दर्ज कर लिया गया है।\nविवरण: {note}\nदेय तिथि: {dueDate}\n\nयहाँ भुगतान करें: {link}\n\n*{shopName}*\nSrutik द्वारा समर्थित",
    whatsappReceiptTemplate: "*भुगतान पुष्टि*\n\nआपने {shopName} को ₹{amount} का भुगतान सफलतापूर्वक किया है।\nदिनांक: {date}\n\nधन्यवाद! 🙏\n\n*{shopName}*\nSrutik द्वारा समर्थित",
    whatsappReminderPreview: "\"{customer} जी! 🙏 आपका ₹{amount} का लंबित उधार दर्ज हो गया है। देय तिथि: {dueDate}।\"",
    whatsappReceiptPreview: "\"*भुगतान पुष्टि* आपने {shopName} को ₹{amount} का भुगतान किया है। दिनांक: {date}। धन्यवाद! 🙏\"",
    cancelTransaction: "लेन-देन रद्द / हटाएं",
    cancelling: "रद्द किया जा रहा है..."
  },
  ta: {
    creditAdded: "கடன் வெற்றிகரமாக சேர்க்கப்பட்டது",
    expenseRecorded: "செலவு பதிவு செய்யப்பட்டது",
    salesRecorded: "விற்பனை பதிவு செய்யப்பட்டது",
    paymentRecorded: "கட்டணம் பதிவு செய்யப்பட்டது",
    successCreditMsg: "வணிகப் பேரேட்டில் {customer} க்கு ₹{amount} வெற்றிகரமாகப் பதிவு செய்யப்பட்டது.",
    successCashbookMsg: "வணிகப் பணப்புத்தகத்தில் {customer} க்கு ₹{amount} வெற்றிகரமாகப் பதிவு செய்யப்பட்டது.",
    transactionCode: "பரிவர்த்தனை குறியீடு",
    categoryNote: "குறிப்பு / வகை",
    customer: "வாடிக்கையாளர் பெயர்",
    amount: "தொகை",
    type: "வகை",
    dueDate: "தேதி வரம்பு",
    recordedOn: "பதிவு செய்யப்பட்டது",
    note: "குறிப்புகள்",
    typeCredit: "கடனளி (Credit)",
    typePayment: "பணம் வாங்கு (Debit)",
    typeExpense: "செலவு (Cash Out)",
    typeSales: "வரவு (Cash In)",
    recordMore: "மேலும் பதிவுசெய்",
    goToDashboard: "டாஷ்போர்டுக்குச் செல்",
    whatsappReminder: "வாட்ஸ்அப் நினைவூட்டல் வடிவம்",
    whatsappReceipt: "வாட்ஸ்அப் ரசீது வடிவம்",
    paymentLink: "கட்டண இணைப்பு",
    copy: "நகலெடு",
    copied: "நகலெடுக்கப்பட்டது ✓",
    shareReceipt: "வாட்ஸ்அப்பில் ரசீதைப் பகிரவும்",
    whatsappReminderTemplate: "*Srutik நினைவூட்டல்*\n\n{customer} அவர்களே! 🙏 உங்கள் ₹{amount} நிலுவையில் உள்ள கடன் வெற்றிகரமாகப் பதிவு செய்யப்பட்டது.\nகுறிப்பு: {note}\nதேதி வரம்பு: {dueDate}\n\nஇங்கே செலுத்தவும்: {link}\n\n*{shopName}*\nSrutik உதவியுடன்",
    whatsappReceiptTemplate: "*பணம் செலுத்தியதற்கான உறுதிப்படுத்தல்*\n\n{shopName} க்கு நீங்கள் வெற்றிகரமாக ₹{amount} செலுத்தியுள்ளீர்கள்.\nதேதி: {date}\n\nநன்றி! 🙏\n\n*{shopName}*\nSrutik உதவியுடன்",
    whatsappReminderPreview: "\"{customer} அவர்களே! 🙏 உங்கள் ₹{amount} நிலுவைக் கடன் பதிவு செய்யப்பட்டது. தேதி: {dueDate}.\"",
    whatsappReceiptPreview: "\"*பணம் உறுதிப்படுத்தல்* {shopName} க்கு நீங்கள் ₹{amount} செலுத்தியுள்ளீர்கள். தேதி: {date}. நன்றி! 🙏\""
  },
  mr: {
    creditAdded: "उधार यशस्वीरित्या जोडले गेले",
    expenseRecorded: "खर्च नोंदवला गेला",
    salesRecorded: "विक्री नोंदवली गेली",
    paymentRecorded: "पेमेंट यशस्वीरित्या नोंदवले गेले",
    successCreditMsg: "व्यवसाय लेजरमध्ये {customer} साठी ₹{amount} यशस्वीरित्या नोंदवले गेले.",
    successCashbookMsg: "व्यवसाय कॅशबुकमध्ये {customer} साठी ₹{amount} यशस्वीरित्या नोंदवले गेले.",
    transactionCode: "व्यवहार कोड",
    categoryNote: "कॅशबुक नोंद / श्रेणी",
    customer: "ग्राहकाचे नाव",
    amount: "रक्कम",
    type: "प्रकार",
    dueDate: "देय तारीख",
    recordedOn: "नोंदणी तारीख",
    note: "टीप",
    typeCredit: "उधार दिला (Credit)",
    typePayment: "पेमेंट घेतला (Debit)",
    typeExpense: "खर्च (Cash Out)",
    typeSales: "जमा (Cash In)",
    recordMore: "आणखी नोंद करा",
    goToDashboard: "डॅशबोर्डवर जा",
    whatsappReminder: "व्हॉट्सॲप स्मरणपत्र",
    whatsappReceipt: "व्हॉट्सॲप रसीद",
    paymentLink: "पेमेंट लिंक",
    copy: "कॉपी करा",
    copied: "कॉपी केले ✓",
    shareReceipt: "व्हॉट्सॲपवर रसीद शेअर करा",
    whatsappReminderTemplate: "*Srutik स्मरणपत्र*\n\n{customer} जी! 🙏 आपले ₹{amount} चे प्रलंबित उधार यशस्वीरित्या नोंदवले गेले आहे.\nटीप: {note}\nदेय तारीख: {dueDate}\n\nयेथे पेमेंट करा: {link}\n\n*{shopName}*\nSrutik द्वारे समर्थित",
    whatsappReceiptTemplate: "*पेमेंट पावती*\n\nआपण {shopName} ला ₹{amount} चे पेमेंट यशस्वीरित्या केले आहे.\nतारीख: {date}\n\nधन्यवाद! 🙏\n\n*{shopName}*\nSrutik द्वारे समर्थित",
    whatsappReminderPreview: "\"{customer} जी! 🙏 आपले ₹{amount} चे प्रलंबित उधार नोंदवले गेले आहे. देय तारीख: {dueDate}.\"",
    whatsappReceiptPreview: "\"*पेमेंट पावती* आपण {shopName} ला ₹{amount} पेमेंट केले आहे. तारीख: {date}. धन्यवाद! 🙏\""
  },
  gu: {
    creditAdded: "ઉધાર સફળતાપૂર્વક ઉમેરવામાં આવ્યું",
    expenseRecorded: "ખર્ચ નોંધવામાં આવ્યો",
    salesRecorded: "વેચાણ નોંધવામાં આવ્યો",
    paymentRecorded: "ચુકવણી સફળતાપૂર્વક નોંધવામાં આવી",
    successCreditMsg: "ધંધાકીય ખાતાવહીમાં {customer} માટે ₹{amount} સફળતાપૂર્વક નોંધવામાં આવ્યા.",
    successCashbookMsg: "ધંધાકીય કેશબુકમાં {customer} માટે ₹{amount} સફળતાપૂર્વક નોંધવામાં આવ્યા.",
    transactionCode: "વ્યવહાર કોડ",
    categoryNote: "કેશબુક નોંધ / શ્રેણી",
    customer: "ગ્રાહકનું નામ",
    amount: "રકમ",
    type: "પ્રકાર",
    dueDate: "દેય તારીખ",
    recordedOn: "નોંધાયેલ",
    note: "નોંધ",
    typeCredit: "ઉધાર આપો (Credit)",
    typePayment: "ચુકવણી લો (Debit)",
    typeExpense: "ખર્ચ (Cash Out)",
    typeSales: "આવક (Cash In)",
    recordMore: "વધુ એન્ટ્રી કરો",
    goToDashboard: "ડેશબોર્ડ પર જાઓ",
    whatsappReminder: "વોટ્સએપ રીમાઇન્ડર ફોર્મેટ",
    whatsappReceipt: "વોટ્સએપ રસીદ ફોર્મેટ",
    paymentLink: "ચુકવણી લિંક",
    copy: "કોપી કરો",
    copied: "કોપી થયેલ ✓",
    shareReceipt: "વોટ્સએપ પર રસીદ શેર કરો",
    whatsappReminderTemplate: "*Srutik રીમાઇન્ડર*\n\n{customer} જી! 🙏 તમારું ₹{amount} નું બાકી ઉધાર સફળતાપૂર્વક નોંધવામાં આવ્યું છે.\nનોંધ: {note}\nદેય તારીખ: {dueDate}\n\nઅહીં ચુકવણી કરો: {link}\n\n*{shopName}*\nSrutik દ્વારા સમર્થિત",
    whatsappReceiptTemplate: "*ચુકવણી પુષ્ટિકરણ*\n\nતમે {shopName} ને ₹{amount} ની ચુકવણી સફળતાપૂર્વક કરી છે.\nતારીખ: {date}\n\nઆભાર! 🙏\n\n*{shopName}*\nSrutik દ્વારા સમર્થિત",
    whatsappReminderPreview: "\"{customer} જી! 🙏 તમારું ₹{amount} નું બાકી ઉધાર નોંધવામાં આવ્યું છે. દેય તારીખ: {dueDate}.\"",
    whatsappReceiptPreview: "\"*ચુકવણી પુષ્ટિ* તમે {shopName} ને ₹{amount} ચૂકવ્યા છે. તારીખ: {date}. આભાર! 🙏\""
  },
  bho: {
    creditAdded: "उधार सफलतापूर्वक जोड़ल गइल",
    expenseRecorded: "खर्च सफलतापूर्वक दर्ज भइल",
    salesRecorded: "कमाई सफलतापूर्वक दर्ज भइल",
    paymentRecorded: "भुगतान सफलतापूर्वक दर्ज भइल",
    successCreditMsg: "लेजर में {customer} खातिर ₹{amount} सफलतापूर्वक दर्ज भइल बा।",
    successCashbookMsg: "कैशबुक में {customer} खातिर ₹{amount} सफलतापूर्वक दर्ज भइल बा।",
    transactionCode: "लेन-देने कोड",
    categoryNote: "कैशबुक विवरण / श्रेणी",
    customer: "ग्राहक का नाम",
    amount: "राशि",
    type: "प्रकार",
    dueDate: "देय तिथि",
    recordedOn: "दर्ज तिथि",
    note: "टिप्पणी",
    typeCredit: "उधार देहनी (Credit)",
    typePayment: "भुगतान लेहनी (Debit)",
    typeExpense: "खर्च (Cash Out)",
    typeSales: "कमाई (Cash In)",
    recordMore: "अउरी एंट्री करीं",
    goToDashboard: "डैशबोर्ड पर जाईं",
    whatsappReminder: "व्हाट्सएप रिमाइंडर फॉर्मेट",
    whatsappReceipt: "व्हाट्सएप रसीद फॉर्मेट",
    paymentLink: "भुगतान लिंक",
    copy: "कॉपी करीं",
    copied: "कॉपी भइल ✓",
    shareReceipt: "व्हाट्सएप पर रसीद साझा करीं",
    whatsappReminderTemplate: "*Srutik रिमाइंडर*\n\n{customer} जी! 🙏 रउआ ₹{amount} के उधार सफलतापूर्वक दर्ज कइल गइल बा।\nविवरण: {note}\nदेय तिथि: {dueDate}\n\nइहाँ भुगतान करीं: {link}\n\n*{shopName}*\nSrutik द्वारा समर्थित",
    whatsappReceiptTemplate: "*भुगतान पुष्टि*\n\nरउआ {shopName} के ₹{amount} के भुगतान सफलतापूर्वक कइले बानी।\nतारीख: {date}\n\nधन्यवाद! 🙏\n\n*{shopName}*\nSrutik द्वारा समर्थित",
    whatsappReminderPreview: "\"{customer} जी! 🙏 रउआ ₹{amount} के लंबित उधार दर्ज हो गइल बा। देय तिथि: {dueDate}।\"",
    whatsappReceiptPreview: "\"*भुगतान पुष्टि* रउआ {shopName} के ₹{amount} के भुगतान कइले बानी। तारीख: {date}। धन्यवाद! 🙏\""
  },
  or: {
    creditAdded: "ଉଧାର ସଫଳତାର ସହ ଯୋଡ଼ାଗଲା",
    expenseRecorded: "ଖର୍ଚ୍ଚ ସଫଳତାର ସହ ଲେଖାଗଲା",
    salesRecorded: "ଆୟ ସଫଳତାର ସହ ଲେଖାଗଲା",
    paymentRecorded: "ପେମେଣ୍ଟ ସଫଳତାର ସହ ଲେଖାଗଲା",
    successCreditMsg: "ଖାତାରେ {customer} ଙ୍କ ପାଇଁ ₹{amount} ସଫଳତାର ସହ ଲେଖାଗଲା।",
    successCashbookMsg: "କ୍ୟାଶବୁକରେ {customer} ଙ୍କ ପାଇଁ ₹{amount} ସଫଳତାର ସହ ଲେଖାଗଲା।",
    transactionCode: "ଲେଣଦେଣ କୋଡ୍",
    categoryNote: "କ୍ୟାଶବୁକ୍ ବିବରଣୀ / ବର୍ଗ",
    customer: "ଗ୍ରାହକଙ୍କ ନାମ",
    amount: "ରାଶି",
    type: "ପ୍ରକାର",
    dueDate: "ଦେୟ ତାରିଖ",
    recordedOn: "ଲେଖା ତାରିଖ",
    note: "ନୋଟ୍",
    typeCredit: "ଉଧାର ଦିଆଗଲା (Credit)",
    typePayment: "ଟଙ୍କା ମିଳିଲା (Debit)",
    typeExpense: "ଖର୍ଚ୍ଚ (Cash Out)",
    typeSales: "ଆୟ (Cash In)",
    recordMore: "ଆଉ ଏଣ୍ଟ୍ରି କରନ୍ତୁ",
    goToDashboard: "ଡ୍ୟାଶବୋର୍ଡକୁ ଯାଆନ୍ତୁ",
    whatsappReminder: "WhatsApp ରିମାଇଣ୍ଡର ଫର୍ମାଟ୍",
    whatsappReceipt: "WhatsApp ରସିଦ ଫର୍ମାଟ୍",
    paymentLink: "ପେମେଣ୍ଟ ଲିଙ୍କ୍",
    copy: "କପି କରନ୍ତୁ",
    copied: "କପି ହେଲା ✓",
    shareReceipt: "WhatsApp ରେ ରସିଦ ସେୟାର କରନ୍ତୁ",
    whatsappReminderTemplate: "*Srutik ରିମାଇଣ୍ଡର*\n\n{customer} ଜୀ! 🙏 ଆପଣଙ୍କ ₹{amount} ଉଧାର ସଫଳତାର ସହ ଲେଖାଗଲା।\nବିବରଣୀ: {note}\nଦେୟ ତାରିଖ: {dueDate}\n\nଏଠାରେ ପେମେଣ୍ଟ କରନ୍ତୁ: {link}\n\n*{shopName}*\nSrutik ଦ୍ୱାରା ସମର୍ଥିତ",
    whatsappReceiptTemplate: "*ପେମେଣ୍ଟ ନିଶ୍ଚିତକରଣ*\n\nଆପଣ {shopName} କୁ ₹{amount} ସଫଳତାର ସହ ପୈଠ କରିଛନ୍ତି।\nତାରିଖ: {date}\n\nଧନ୍ୟବାଦ! 🙏\n\n*{shopName}*\nSrutik ଦ୍ୱାରା ସମର୍ଥିତ",
    whatsappReminderPreview: "\"{customer} ଜୀ! 🙏 ଆପଣଙ୍କ ₹{amount} ବାକି ଉଧାର ଲେଖାଗଲା। ଦେୟ ତାରିଖ: {dueDate}।\"",
    whatsappReceiptPreview: "\"*ପେମେଣ୍ଟ ନିଶ୍ଚିତ* ଆପଣ {shopName} କୁ ₹{amount} ଦେଇଛନ୍ତି। ତାରିଖ: {date}। ଧନ୍ୟବାଦ! 🙏\"",
    cancelTransaction: "ଲେଣଦେଣ ବାତିଲ୍ / ଡିଲିଟ୍ କରନ୍ତୁ",
    cancelling: "ବାତିଲ୍ ହେଉଛି..."
  },
  bn: {
    creditAdded: "বাকি সফলভাবে যোগ হয়েছে",
    expenseRecorded: "খরচ নথিভুক্ত হয়েছে",
    salesRecorded: "বিক্রি নথিভুক্ত হয়েছে",
    paymentRecorded: "পেমেন্ট সফলভাবে নথিভুক্ত হয়েছে",
    successCreditMsg: "ব্যবসায়িক খাতায় {customer}-এর জন্য ₹{amount} সফলভাবে লেখা হয়েছে।",
    successCashbookMsg: "ক্যাশবুকে {customer}-এর জন্য ₹{amount} সফলভাবে লেখা হয়েছে।",
    transactionCode: "লেনদেন কোড",
    categoryNote: "ক্যাশবুক বিবরণ / বিভাগ",
    customer: "ক্রেতার নাম",
    amount: "টাকা",
    type: "ধরন",
    dueDate: "দেয় তারিখ",
    recordedOn: "নথিভুক্ত তারিখ",
    note: "নোট",
    typeCredit: "বাকি দেওয়া হয়েছে",
    typePayment: "পেমেন্ট পাওয়া গেছে",
    typeExpense: "খরচ (Cash Out)",
    typeSales: "নগদ আয় (Cash In)",
    recordMore: "আরও এন্ট্রি করুন",
    goToDashboard: "ড্যাশবোর্ডে যান",
    whatsappReminder: "হোয়াটসঅ্যাপ রিমাইন্ডার",
    whatsappReceipt: "হোয়াটসঅ্যাপ রসিদ",
    paymentLink: "পেমেন্ট লিঙ্ক",
    copy: "কপি",
    copied: "কপি হয়েছে ✓",
    shareReceipt: "হোয়াটসঅ্যাপে রসিদ পাঠান",
    whatsappReminderTemplate: "*Srutik রিমাইন্ডার*\n\n{customer}! 🙏 আপনার ₹{amount} বাকি খাতায় লেখা হয়েছে।\nনোট: {note}\nদেয় তারিখ: {dueDate}\n\nএখানে পেমেন্ট করুন: {link}\n\n*{shopName}*",
    whatsappReceiptTemplate: "*পেমেন্ট নিশ্চিতকরণ*\n\nআপনি {shopName}-কে ₹{amount} সফলভাবে দিয়েছেন।\nতারিখ: {date}\n\nধন্যবাদ! 🙏\n\n*{shopName}*",
    whatsappReminderPreview: "\"{customer}! 🙏 আপনার ₹{amount} বাকি লেখা হয়েছে। তারিখ: {dueDate}।\"",
    whatsappReceiptPreview: "\"*পেমেন্ট নিশ্চিত* আপনি {shopName}-কে ₹{amount} দিয়েছেন। তারিখ: {date}। ধন্যবাদ! 🙏\"",
    cancelTransaction: "লেনদেন বাতিল / মুছুন",
    cancelling: "বাতিল হচ্ছে..."
  },
  te: {
    creditAdded: "అప్పు విజయవంతంగా నమోదైంది",
    expenseRecorded: "ఖర్చు నమోదు చేయబడింది",
    salesRecorded: "అమ్మకం నమోదు చేయబడింది",
    paymentRecorded: "చెల్లింపు నమోదు చేయబడింది",
    successCreditMsg: "ఖాతాలో {customer} కోసం ₹{amount} విజయవంతంగా నమోదైంది.",
    successCashbookMsg: "క్యాష్‌బుక్‌లో {customer} కోసం ₹{amount} విజయవంతంగా నమోదైంది.",
    transactionCode: "లావాదేవీ కోడ్",
    categoryNote: "క్యాష్‌బుక్ విభాగం / నోట్",
    customer: "కస్టమర్ పేరు",
    amount: "మొత్తం",
    type: "రకం",
    dueDate: "చెల్లింపు తేదీ",
    recordedOn: "నమోదు తేదీ",
    note: "నోట్",
    typeCredit: "అప్పు ఇచ్చాము",
    typePayment: "డబ్బు తీసుకున్నాము",
    typeExpense: "ఖర్చు (Cash Out)",
    typeSales: "నగదు ఆదాయం (Cash In)",
    recordMore: "మరిన్ని ఎంట్రీలు చేయండి",
    goToDashboard: "డ్యాష్‌బోర్డ్‌కు వెళ్ళండి",
    whatsappReminder: "వాట్సాప్ రిమైండర్",
    whatsappReceipt: "వాట్సాప్ రసీదు",
    paymentLink: "చెల్లింపు లింక్",
    copy: "కాపీ",
    copied: "కాపీ అయింది ✓",
    shareReceipt: "వాట్సాప్‌లో రసీదు పంపండి",
    whatsappReminderTemplate: "*Srutik రిమైండర్*\n\n{customer} గారు! 🙏 మీ ₹{amount} బాకీ నమోదు చేయబడింది.\nనోట్: {note}\nచెల్లింపు తేదీ: {dueDate}\n\nఇక్కడ చెల్లించండి: {link}\n\n*{shopName}*",
    whatsappReceiptTemplate: "*చెల్లింపు రసీదు*\n\nమీరు {shopName}కు ₹{amount} చెల్లించారు.\nతేదీ: {date}\n\nధన్యవాదాలు! 🙏\n\n*{shopName}*",
    whatsappReminderPreview: "\"{customer} గారు! 🙏 మీ ₹{amount} బాకీ నమోదైంది. తేదీ: {dueDate}.\"",
    whatsappReceiptPreview: "\"*చెల్లింపు రసీదు* మీరు {shopName}కు ₹{amount} చెల్లించారు. తేదీ: {date}. ధన్యవాదాలు! 🙏\"",
    cancelTransaction: "లావాదేవీ రద్దు / తొలగించు",
    cancelling: "రద్దు అవుతోంది..."
  },
  kn: {
    creditAdded: "ಸಾಲ ಯಶಸ್ವಿಯಾಗಿ ಸೇರಿಸಲಾಗಿದೆ",
    expenseRecorded: "ಖರ್ಚು ದಾಖಲಾಗಿದೆ",
    salesRecorded: "ಮಾರಾಟ ದಾಖಲಾಗಿದೆ",
    paymentRecorded: "ಪಾವತಿ ದಾಖಲಾಗಿದೆ",
    successCreditMsg: "ಖಾತೆಯಲ್ಲಿ {customer} ಅವರಿಗೆ ₹{amount} ಯಶಸ್ವಿಯಾಗಿ ದಾಖಲಾಗಿದೆ.",
    successCashbookMsg: "ಕ್ಯಾಶ್‌ಬುಕ್‌ನಲ್ಲಿ {customer} ಅವರಿಗೆ ₹{amount} ಯಶಸ್ವಿಯಾಗಿ ದಾಖಲಾಗಿದೆ.",
    transactionCode: "ವಹಿವಾಟು ಕೋಡ್",
    categoryNote: "ಕ್ಯಾಶ್‌ಬುಕ್ ವಿವರ / ವಿಭಾಗ",
    customer: "ಗ್ರಾಹಕರ ಹೆಸರು",
    amount: "ಮೊತ್ತ",
    type: "ಪ್ರಕಾರ",
    dueDate: "ಕೊನೆಯ ದಿನಾಂಕ",
    recordedOn: "ದಾಖಲಾದ ದಿನಾಂಕ",
    note: "ಟಿಪ್ಪಣಿ",
    typeCredit: "ಸಾಲ ಕೊಡಲಾಗಿದೆ",
    typePayment: "ಹಣ ಪಡೆಯಲಾಗಿದೆ",
    typeExpense: "ಖರ್ಚು (Cash Out)",
    typeSales: "ನಗದು ಆದಾಯ (Cash In)",
    recordMore: "ಇನ್ನಷ್ಟು ನಮೂದು ಮಾಡಿ",
    goToDashboard: "ಡ್ಯಾಶ್‌ಬೋರ್ಡ್‌ಗೆ ಹೋಗಿ",
    whatsappReminder: "ವಾಟ್ಸಾಪ್ ಜ್ಞಾಪನೆ",
    whatsappReceipt: "ವಾಟ್ಸಾಪ್ ರಶೀದಿ",
    paymentLink: "ಪಾವತಿ ಲಿಂಕ್",
    copy: "ಕಾಪಿ",
    copied: "ಕಾಪಿ ಆಗಿದೆ ✓",
    shareReceipt: "ವಾಟ್ಸಾಪ್‌ನಲ್ಲಿ ರಶೀದಿ ಹಂಚಿ",
    whatsappReminderTemplate: "*Srutik ಜ್ಞಾಪನೆ*\n\n{customer} ಅವರೇ! 🙏 ನಿಮ್ಮ ₹{amount} ಬಾಕಿ ದಾಖಲಾಗಿದೆ.\nಟಿಪ್ಪಣಿ: {note}\nದಿನಾಂಕ: {dueDate}\n\nಇಲ್ಲಿ ಪಾವತಿಸಿ: {link}\n\n*{shopName}*",
    whatsappReceiptTemplate: "*ಪಾವತಿ ದೃಢೀಕರಣ*\n\nನೀವು {shopName} ಗೆ ₹{amount} ಪಾವತಿಸಿದ್ದೀರಿ.\nದಿನಾಂಕ: {date}\n\nಧನ್ಯವಾದಗಳು! 🙏\n\n*{shopName}*",
    whatsappReminderPreview: "\"{customer} ಅವರೇ! 🙏 ನಿಮ್ಮ ₹{amount} ಬಾಕಿ ದಾಖಲಾಗಿದೆ. ದಿನಾಂಕ: {dueDate}.\"",
    whatsappReceiptPreview: "\"*ಪಾವತಿ ದೃಢೀಕರಣ* ನೀವು {shopName} ಗೆ ₹{amount} ಪಾವತಿಸಿದ್ದೀರಿ. ದಿನಾಂಕ: {date}. ಧನ್ಯವಾದಗಳು! 🙏\"",
    cancelTransaction: "ವಹಿವಾಟು ರದ್ದು / ಅಳಿಸಿ",
    cancelling: "ರದ್ದು ಮಾಡಲಾಗುತ್ತಿದೆ..."
  },
  pa: {
    creditAdded: "ਉਧਾਰ ਸਫਲਤਾਪੂਰਵਕ ਦਰਜ ਹੋ ਗਿਆ",
    expenseRecorded: "ਖਰਚ ਦਰਜ ਹੋ ਗਿਆ",
    salesRecorded: "ਵਿਕਰੀ ਦਰਜ ਹੋ ਗਈ",
    paymentRecorded: "ਭੁਗਤਾਨ ਦਰਜ ਹੋ ਗਿਆ",
    successCreditMsg: "ਖਾਤੇ ਵਿੱਚ {customer} ਲਈ ₹{amount} ਸਫਲਤਾਪੂਰਵਕ ਦਰਜ ਕੀਤੇ ਗਏ।",
    successCashbookMsg: "ਕੈਸ਼ਬੁੱਕ ਵਿੱਚ {customer} ਲਈ ₹{amount} ਸਫਲਤਾਪੂਰਵਕ ਦਰਜ ਕੀਤੇ ਗਏ।",
    transactionCode: "ਲੇਣ-ਦੇਣ ਕੋਡ",
    categoryNote: "ਕੈਸ਼ਬੁੱਕ ਵੇਰਵਾ / ਸ਼੍ਰੇਣੀ",
    customer: "ਗਾਹਕ ਦਾ ਨਾਮ",
    amount: "ਰਕਮ",
    type: "ਕਿਸਮ",
    dueDate: "ਬਕਾਇਆ ਮਿਤੀ",
    recordedOn: "ਦਰਜ ਮਿਤੀ",
    note: "ਨੋਟ",
    typeCredit: "ਉਧਾਰ ਦਿੱਤਾ",
    typePayment: "ਭੁਗਤਾਨ ਲਿਆ",
    typeExpense: "ਖਰਚ (Cash Out)",
    typeSales: "ਨਕਦ ਆਮਦਨ (Cash In)",
    recordMore: "ਹੋਰ ਐਂਟਰੀ ਕਰੋ",
    goToDashboard: "ਡੈਸ਼ਬੋਰਡ ਤੇ ਜਾਓ",
    whatsappReminder: "ਵਟਸਐਪ ਰੀਮਾਈਂਡਰ",
    whatsappReceipt: "ਵਟਸਐਪ ਰਸੀਦ",
    paymentLink: "ਭੁਗਤਾਨ ਲਿੰਕ",
    copy: "ਕਾਪੀ",
    copied: "ਕਾਪੀ ਹੋਇਆ ✓",
    shareReceipt: "ਵਟਸਐਪ ਤੇ ਰਸੀਦ ਸਾਂਝੀ ਕਰੋ",
    whatsappReminderTemplate: "*Srutik ਰੀਮਾਈਂਡਰ*\n\n{customer} ਜੀ! 🙏 ਤੁਹਾਡਾ ₹{amount} ਬਕਾਇਆ ਦਰਜ ਹੋ ਗਿਆ ਹੈ।\nਨੋਟ: {note}\nਮਿਤੀ: {dueDate}\n\nਇੱਥੇ ਭੁਗਤਾਨ ਕਰੋ: {link}\n\n*{shopName}*",
    whatsappReceiptTemplate: "*ਭੁਗਤਾਨ ਰਸੀਦ*\n\nਤੁਸੀਂ {shopName} ਨੂੰ ₹{amount} ਅਦਾ ਕੀਤੇ ਹਨ।\nਮਿਤੀ: {date}\n\nਧੰਨਵਾਦ! 🙏\n\n*{shopName}*",
    whatsappReminderPreview: "\"{customer} ਜੀ! 🙏 ਤੁਹਾਡਾ ₹{amount} ਬਕਾਇਆ ਦਰਜ ਹੋ ਗਿਆ ਹੈ। ਮਿਤੀ: {dueDate}।\"",
    whatsappReceiptPreview: "\"*ਭੁਗਤਾਨ ਰਸੀਦ* ਤੁਸੀਂ {shopName} ਨੂੰ ₹{amount} ਅਦਾ ਕੀਤੇ ਹਨ। ਮਿਤੀ: {date}। ਧੰਨਵਾਦ! 🙏\"",
    cancelTransaction: "ਐਂਟਰੀ ਰੱਦ / ਮਿਟਾਓ",
    cancelling: "ਰੱਦ ਹੋ ਰਿਹਾ ਹੈ..."
  },
  ml: {
    creditAdded: "കടം വിജയകരമായി ചേർത്തു",
    expenseRecorded: "ചെലവ് രേഖപ്പെടുത്തി",
    salesRecorded: "വിൽപ്പന രേഖപ്പെടുത്തി",
    paymentRecorded: "പേയ്‌മെന്റ് രേഖപ്പെടുത്തി",
    successCreditMsg: "ഖാതയിൽ {customer}-നായി ₹{amount} വിജയകരമായി രേഖപ്പെടുത്തി.",
    successCashbookMsg: "ക്യാഷ്ബുക്കിൽ {customer}-നായി ₹{amount} വിജയകരമായി രേഖപ്പെടുത്തി.",
    transactionCode: "ഇടപാട് കോഡ്",
    categoryNote: "ക്യാഷ്ബുക്ക് കുറിപ്പ് / വിഭാഗം",
    customer: "ഉപഭോക്താവിന്റെ പേര്",
    amount: "തുക",
    type: "തരം",
    dueDate: "അവസാന തീയതി",
    recordedOn: "രേഖപ്പെടുത്തിയ തീയതി",
    note: "കുറിപ്പ്",
    typeCredit: "കടം നൽകി",
    typePayment: "പണം ലഭിച്ചു",
    typeExpense: "ചെലവ് (Cash Out)",
    typeSales: "പണവരവ് (Cash In)",
    recordMore: "കൂടുതൽ എൻട്രികൾ ചേർക്കുക",
    goToDashboard: "ഡാഷ്ബോർഡിലേക്ക് പോകുക",
    whatsappReminder: "വാട്ട്‌സ്ആപ്പ് ഓർമ്മപ്പെടുത്തൽ",
    whatsappReceipt: "വാട്ട്‌സ്ആപ്പ് രസീത്",
    paymentLink: "പേയ്‌മെന്റ് ലിങ്ക്",
    copy: "പകർത്തുക",
    copied: "പകർത്തി ✓",
    shareReceipt: "വാട്ട്‌സ്ആപ്പിൽ രസീത് അയക്കുക",
    whatsappReminderTemplate: "*Srutik ഓർമ്മപ്പെടുത്തൽ*\n\n{customer}! 🙏 നിങ്ങളുടെ ₹{amount} കടം രേഖപ്പെടുത്തിയിട്ടുണ്ട്.\nകുറിപ്പ്: {note}\nതീയതി: {dueDate}\n\nഇവിടെ പണമടയ്ക്കുക: {link}\n\n*{shopName}*",
    whatsappReceiptTemplate: "*പേയ്‌മെന്റ് രസീത്*\n\nനിങ്ങൾ {shopName}-ലേക്ക് ₹{amount} നൽകി.\nതീയതി: {date}\n\nനന്ദി! 🙏\n\n*{shopName}*",
    whatsappReminderPreview: "\"{customer}! 🙏 നിങ്ങളുടെ ₹{amount} കടം രേഖപ്പെടുത്തി. തീയതി: {dueDate}.\"",
    whatsappReceiptPreview: "\"*പേയ്‌മെന്റ് രസീത്* നിങ്ങൾ {shopName}-ലേക്ക് ₹{amount} നൽകി. തീയതി: {date}. നന്ദി! 🙏\"",
    cancelTransaction: "ഇടപാട് റദ്ദാക്കുക / നീക്കം ചെയ്യുക",
    cancelling: "റദ്ദാക്കുന്നു..."
  }
};

export default function SuccessPage() {
  const router = useRouter();
  const { user } = useAuth();
  const { t: uiT } = useT();
  const [txData, setTxData] = useState({
    customer: "",
    amount: 0,
    type: "credit",
    dueDate: "None",
    note: "",
    raw: "",
    queuedOffline: false,
  });
  const [copied, setCopied] = useState(false);
  const [isCancelling, setIsCancelling] = useState(false);
  const [cancelError, setCancelError] = useState("");

  // Load language settings dynamically from merchant configuration
  const userLang = normalizeLangCode(user?.language || "en");
  const t = successTranslations[userLang] || successTranslations.en;

  useEffect(() => {
    // Read actual created entry details from localStorage
    const savedTx = localStorage.getItem('recent_transaction');
    if (savedTx) {
      try {
        setTxData(JSON.parse(savedTx));
      } catch (err) {
        console.error("Could not parse recent transaction payload");
      }
    }
  }, []);

  const handleCancel = async () => {
    if (!txData.id) return;
    setIsCancelling(true);
    setCancelError("");

    try {
      await apiClient.deleteEntry(txData.id);
      localStorage.removeItem("recent_transaction");
      router.push("/dashboard");
    } catch (err) {
      console.error("Failed to cancel transaction:", err);
      setCancelError(
        `${uiT("errorLoading", "Could not complete request")}: ${err.message}`
      );
    } finally {
      setIsCancelling(false);
    }
  };

  const handleCopy = () => {
    if (!user?.upiId) return;
    const upiId = user.upiId;
    const shopName = user?.shopName || "Srutik Store";
    const amountStr = txData.amount ? `&am=${txData.amount}` : "";
    const linkText = `upi://pay?pa=${encodeURIComponent(upiId)}&pn=${encodeURIComponent(shopName)}${amountStr}&cu=INR`;
    navigator.clipboard.writeText(linkText);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleShareWhatsApp = () => {
    let whatsappMsg = "";
    let shopName = user?.shopName || "Srutik Store";

    if (typeof window !== 'undefined' && !user?.shopName) {
      const saved = localStorage.getItem('merchant_profile');
      if (saved) {
        try {
          const parsed = JSON.parse(saved);
          if (parsed.shopName) shopName = parsed.shopName;
        } catch {
          // ignore
        }
      }
    }

    const formattedAmount = Number(txData.amount || 0).toLocaleString("en-IN");
    const linkText = user?.upiId
      ? `upi://pay?pa=${encodeURIComponent(user.upiId)}&pn=${encodeURIComponent(shopName)}&am=${Number(txData.amount || 0)}&cu=INR`
      : (txData.receiptId ? `Ref: ${txData.receiptId}` : "Contact shop to settle");
    const dateText = txData.dueDate || new Date().toLocaleDateString('en-IN', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'Asia/Kolkata' });
    const noteText = txData.note || "None";

    if (txData.type === 'credit') {
      if (!successTranslations[userLang]) {
        whatsappMsg = getMultilingualReminder(userLang, txData.customer, txData.amount, shopName, "polite");
      } else {
        whatsappMsg = formatText(t.whatsappReminderTemplate, {
          customer: txData.customer,
          amount: formattedAmount,
          note: noteText,
          dueDate: txData.dueDate || 'None',
          link: linkText,
          shopName: shopName
        });
      }
    } else {
      whatsappMsg = formatText(t.whatsappReceiptTemplate, {
        amount: formattedAmount,
        shopName: shopName,
        date: dateText
      });
    }

    const url = `https://api.whatsapp.com/send?text=${encodeURIComponent(whatsappMsg)}`;
    window.open(url, "_blank", "noopener,noreferrer");
  };

  const isCredit = txData.type === 'credit';
  const isCashbookOut = txData.type === 'cashbook_out';
  const isCashbookIn = txData.type === 'cashbook_in';
  const isCashbook = isCashbookOut || isCashbookIn;

  let themeColorClass = "text-[#1D4ED8] dark:text-blue-400 bg-blue-50 dark:bg-blue-950/30 border-blue-200 dark:border-blue-900/40";
  if (isCashbookOut) {
    themeColorClass = "text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/30 border-rose-200 dark:border-rose-900/40";
  } else if (isCashbookIn || txData.type === 'payment') {
    themeColorClass = "text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-900/40";
  }

  const formatText = (template = "", vars = {}) => {
    return template.replace(/\{(\w+)\}/g, (_, key) => vars[key] ?? `{${key}}`);
  };

  return (
    <div className="min-h-screen bg-[#F6F8FB] dark:bg-[#0D1117] flex flex-col items-center justify-between px-5 pt-14 pb-12 relative overflow-hidden transition-colors duration-200">
      <div className="flex-1 flex flex-col items-center justify-center text-center w-full max-w-sm">
        <motion.div
          initial={{ scale: 0.95, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ type: "spring", duration: 0.6 }}
          className="relative mb-6"
        >
          <div className={`w-20 h-20 rounded-2xl flex items-center justify-center border ${themeColorClass} shadow-sm`}>
            <CheckCircle size={36} />
          </div>
        </motion.div>

        <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }} className="w-full min-w-0">
          <h1 className="text-xl font-bold text-slate-900 dark:text-white tracking-tight font-display mb-1.5">
            {isCredit ? t.creditAdded : isCashbookOut ? t.expenseRecorded : isCashbookIn ? t.salesRecorded : t.paymentRecorded}
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed px-4 break-words [overflow-wrap:anywhere]">
            {isCashbook 
              ? formatText(t.successCashbookMsg, { amount: txData.amount.toLocaleString("en-IN"), customer: txData.customer })
              : formatText(t.successCreditMsg, { amount: txData.amount.toLocaleString("en-IN"), customer: txData.customer })}
          </p>
        </motion.div>

        {/* Ledger Receipt Box */}
        <motion.div 
          initial={{ opacity: 0, y: 12 }} 
          animate={{ opacity: 1, y: 0 }} 
          transition={{ delay: 0.15 }}
          className="w-full min-w-0 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 mt-6 text-left"
        >
          <div className="flex items-center justify-between gap-2 mb-4 border-b border-slate-100 dark:border-slate-800 pb-3">
            <div className="min-w-0">
              <p className="text-[10px] font-bold text-slate-400 tracking-normal">{t.transactionCode}</p>
              <p className="text-xs font-bold text-slate-700 dark:text-slate-300 mt-0.5 break-all">{txData.receiptId || (txData.id ? `REF-${String(txData.id).slice(-6).toUpperCase()}` : (txData.queuedOffline ? "OFFLINE" : "N/A"))}</p>
            </div>
            <div className={`w-7 h-7 shrink-0 ${isCredit ? "bg-blue-50 text-[#1D4ED8]" : isCashbookOut ? "bg-rose-50 text-rose-500" : "bg-emerald-50 text-emerald-700"} rounded-lg flex items-center justify-center border border-slate-200 dark:border-slate-800`}>
              <CheckCircle size={14} />
            </div>
          </div>
          
          {[
            [isCashbook ? t.categoryNote : t.customer, txData.customer],
            [t.amount, `₹${Number(txData.amount || 0).toLocaleString("en-IN")}`],
            [t.type, isCredit ? t.typeCredit : isCashbookOut ? t.typeExpense : isCashbookIn ? t.typeSales : t.typePayment],
            [isCredit ? t.dueDate : t.recordedOn, txData.dueDate || 'None'],
            [t.note, txData.note || 'None']
          ].map(([k, v]) => (
            <div key={k} className="flex justify-between items-start gap-4 py-2 border-b border-slate-100 dark:border-slate-800 last:border-0 min-w-0">
              <span className="text-[10px] font-semibold text-slate-500 tracking-normal shrink-0">{k}</span>
              <span className="text-xs font-bold text-slate-800 dark:text-slate-200 text-right min-w-0 break-words [overflow-wrap:anywhere]">{v}</span>
            </div>
          ))}
        </motion.div>

        {!isCashbook && (
          <motion.div 
            initial={{ opacity: 0 }} 
            animate={{ opacity: 1 }} 
            transition={{ delay: 0.2 }}
            className="w-full min-w-0 mt-4"
          >
            <div className={`border rounded-2xl p-4 text-left ${isCredit ? "bg-blue-50/70 border-blue-200 dark:bg-blue-950/20 dark:border-blue-900/40" : "bg-emerald-50/70 border-emerald-200 dark:bg-emerald-950/20 dark:border-emerald-900/40"}`}>
              <div className="flex items-center gap-2 mb-2">
                <MessageCircle size={13} className={isCredit ? "text-[#1D4ED8] dark:text-blue-400" : "text-emerald-700 dark:text-emerald-400"} />
                <span className={`text-[10px] font-bold tracking-normal ${isCredit ? "text-[#1D4ED8] dark:text-blue-300" : "text-emerald-700 dark:text-emerald-300"}`}>
                  {isCredit ? t.whatsappReminder : t.whatsappReceipt}
                </span>
              </div>
              <p className={`text-xs leading-relaxed font-semibold break-words [overflow-wrap:anywhere] ${isCredit ? "text-blue-800 dark:text-blue-200" : "text-emerald-800 dark:text-emerald-200"}`}>
                {isCredit
                  ? formatText(t.whatsappReminderPreview, { customer: txData.customer, amount: Number(txData.amount || 0).toLocaleString("en-IN"), dueDate: txData.dueDate || 'None' })
                  : formatText(t.whatsappReceiptPreview, { amount: Number(txData.amount || 0).toLocaleString("en-IN"), shopName: user?.shopName || 'Store', date: txData.dueDate || new Date().toLocaleDateString('en-IN') })
                }
              </p>
            </div>
          </motion.div>
        )}

        {!isCashbook && (
          <motion.div 
            initial={{ opacity: 0 }} 
            animate={{ opacity: 1 }} 
            transition={{ delay: 0.25 }}
            className="w-full mt-4 flex flex-col gap-2.5"
          >
            {isCredit && (
              <div className="flex items-center gap-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3">
                <Link size={14} className="text-slate-400 flex-shrink-0" />
                <div className="flex-1 min-w-0 text-left">
                  <p className="text-[10px] font-bold text-slate-400 tracking-normal">{uiT("upiPayLabel", "UPI Payment Link")}</p>
                  {user?.upiId ? (
                    <p className="text-xs font-bold text-[#1D4ED8] dark:text-blue-400 truncate mt-0.5">{user.upiId}</p>
                  ) : (
                    <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 mt-0.5">{uiT("noUpiConfigured", "Add your UPI ID in Settings to share payment links.")}</p>
                  )}
                </div>
                {user?.upiId && (
                  <button
                    onClick={handleCopy}
                    className="text-[11px] bg-[#F6F8FB] hover:bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-white px-3 py-1.5 rounded-lg font-bold transition-colors cursor-pointer"
                  >
                    {copied ? t.copied : t.copy}
                  </button>
                )}
              </div>
            )}

            <button 
              onClick={handleShareWhatsApp} 
              className="w-full py-3 bg-[#25D366] hover:bg-[#20ba5a] text-white font-bold text-xs rounded-xl shadow-sm flex items-center justify-center gap-1.5 transition-all cursor-pointer"
            >
              <Share2 size={14} /> {t.shareReceipt}
            </button>
          </motion.div>
        )}
      </div>

      {/* Bottom Controls */}
      <motion.div 
        initial={{ opacity: 0, y: 10 }} 
        animate={{ opacity: 1, y: 0 }} 
        transition={{ delay: 0.3 }} 
        className="w-full max-w-sm space-y-3 mt-6"
      >
        <button 
          onClick={() => router.push("/voice")}
          className="w-full py-3.5 bg-[#1D4ED8] hover:bg-[#1E40AF] text-white font-bold text-xs rounded-xl shadow-sm flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
        >
          {t.recordMore} <ArrowRight size={14} />
        </button>
        <button 
          onClick={() => router.push("/dashboard")}
          className="w-full py-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 font-bold text-xs rounded-xl cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800 transition-all"
        >
          {t.goToDashboard}
        </button>

        {cancelError && (
          <div className="bg-rose-50 border border-rose-200 text-rose-600 text-xs font-bold p-2.5 rounded-xl text-center">
            {cancelError}
          </div>
        )}

        {txData.id && (
          <button 
            onClick={handleCancel}
            disabled={isCancelling}
            className="w-full py-3 bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/20 dark:hover:bg-rose-950/30 border border-rose-200 dark:border-rose-950/40 text-rose-600 font-bold text-xs rounded-xl flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
          >
            {isCancelling ? (
              <motion.div animate={{ rotate: 360 }} transition={{ repeat: Infinity, duration: 1, ease: "linear" }} className="w-3.5 h-3.5 border-2 border-rose-500/20 border-t-rose-500 rounded-full" />
            ) : (
              <><Trash2 size={13} /> {t.cancelTransaction || uiT("delete", "Delete")}</>
            )}
          </button>
        )}
      </motion.div>
    </div>
  );
}
