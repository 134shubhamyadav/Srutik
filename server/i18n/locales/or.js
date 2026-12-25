/**
 * or.js, Odia (ଓଡ଼ିଆ)
 * Mirrors en.js key structure for server-side receipts, reminders, and voice hints.
 */

"use strict";

module.exports = {
  meta: {
    code:      "or",
    name:      "Odia",
    script:    "Odia",
    fallback:  "en",
    locale:    "or-IN",
  },

  receipt: {
    title:          "ପେମେଣ୍ଟ ରସିଦ",
    receiptNo:      "ରସିଦ ନମ୍ବର",
    shop:           "ଦୋକାନ",
    customer:       "ଗ୍ରାହକ",
    phone:          "ଫୋନ୍",
    date:           "ତାରିଖ",
    time:           "ସମୟ",
    totalAmount:    "ମୋଟ ରାଶି",
    amountPaid:     "ଦିଆଯାଇଥିବା ରାଶି",
    balance:        "ବାକି ରାଶି",
    status:         "ସ୍ଥିତି",
    poweredBy:      "Srutik ଦ୍ୱାରା ପରିଚାଳିତ",
    statusLabels: {
      paid:    "ପୈଠ",
      partial: "ଆଂଶିକ",
      pending: "ବାକି",
    },
    typeLabels: {
      credit:  "ଉଧାର",
      payment: "ପେମେଣ୍ଟ",
    },
  },

  reminders: {
    friendly: {
      normal:  "{name}, ଏକ ବିନମ୍ର ରିମାଇଣ୍ଡର: ଆପଣଙ୍କର ₹{amount} ବାକି ଅଛି{due}। ସୁବିଧା ଅନୁସାରେ ପୈଠ କରନ୍ତୁ। - {shop}",
      overdue: "{name}, ଆପଣଙ୍କର ₹{amount} ପେମେଣ୍ଟ{due} ଟିକିଏ ବିଳମ୍ବ ହୋଇଛି।{partial} କେବେ ପୈଠ କରିବେ? - {shop}",
    },
    normal: {
      normal:  "{name}, ₹{amount} ଏବେ ବି ବାକି ଅଛି{due}।{partial} ଦୟାକରି ପେମେଣ୍ଟ ବ୍ୟବସ୍ଥା କରନ୍ତୁ। - {shop}",
      overdue: "{name}, ଆପଣଙ୍କର ₹{amount} ପେମେଣ୍ଟ{due} ବାକି ଅଛି।{partial} ଦୟାକରି ଶୀଘ୍ର ପୈଠ କରନ୍ତୁ। - {shop}",
    },
    strict: {
      normal:  "{name}, ₹{amount} ଦେୟ ଅଛି{due}।{partial} ଦୟାକରି ତୁରନ୍ତ ପୈଠ କରନ୍ତୁ। - {shop}",
      overdue: "{name}, ସୂଚନା: ₹{amount} ବିଳମ୍ବିତ ବାକି ଅଛି{due}।{partial} ଦୟାକରି ଆଜି ହିଁ ପୈଠ କରନ୍ତୁ। - {shop}",
    },
    partialNote: " ଆପଣ ଆଂଶିକ ପେମେଣ୍ଟ କରିଛନ୍ତି; ₹{amount} ଏବେ ବି ବାକି ଅଛି।",
    dueOn:       " (ଦେୟ ତାରିଖ: {date})",
  },

  payment: {
    confirmed:    "{name} ଙ୍କଠାରୁ ₹{amount} ପେମେଣ୍ଟ ମିଳିଲା। ବାକି ରାଶି: ₹{remaining}।",
    fullyClear:   "ହିସାବ ପୂରା ହେଲା! {name} ₹{amount} ପୈଠ କଲେ। ବାକି: ₹0। ଧନ୍ୟବାଦ!",
    partialClear: "{name} ଙ୍କଠାରୁ ₹{amount} ଆଂଶିକ ପେମେଣ୍ଟ ମିଳିଲା। ବାକି: ₹{remaining}।",
  },

  voice: {
    placeholder:  "ଯେପରି: ରମେଶ ₹500 ଉଧାର ନେଲେ, କାଲି ଦେବେ",
    hint:         "କୁହନ୍ତୁ: [ନାମ] ₹[ଟଙ୍କା] ଉଧାର ନେଲେ, [କେବେ] ଦେବେ",
    creditWords:  ["ଉଧାର", "ବାକି", "ଧାର", "ନେଲେ"],
    paymentWords: ["ଜମା", "ମିଳିଲା", "ଦେଲେ", "ପୈଠ"],
    dueDateWords: {
      today:     ["ଆଜି", "ଏବେ"],
      tomorrow:  ["କାଲି", "ଆସନ୍ତାକାଲି"],
      week:      ["ଆସନ୍ତା ସପ୍ତାହ", "ଏକ ସପ୍ତାହ ପରେ"],
      month:     ["ଆସନ୍ତା ମାସ", "ଏକ ମାସ ପରେ"],
    },
  },

  onboarding: {
    languagePrompt: "ରସିଦ ଓ ରିମାଇଣ୍ଡର ପାଇଁ ଆପଣଙ୍କ ପସନ୍ଦର ଭାଷା ବାଛନ୍ତୁ:",
    languageSet:    "ବହୁତ ଭଲ! ଏବେ ସମସ୍ତ ତଥ୍ୟ ଓଡ଼ିଆରେ ତିଆରି ହେବ।",
  },
};
