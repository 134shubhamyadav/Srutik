require('dotenv').config();
const mongoose = require('mongoose');
const { getDashboardSummaryData } = require('./services/dashboardService');

async function check() {
  await mongoose.connect(process.env.MONGO_URI || "mongodb://127.0.0.1:27017/srutik");
  
  try {
    const userId = process.env.TEST_USER_ID;
    if (!userId) throw new Error("Set TEST_USER_ID environment variable to inspect a user dashboard.");
    const data = await getDashboardSummaryData(userId);
    console.log("Dashboard Data:", data);
  } catch(e) {
    console.error("Error:", e);
  }
  
  process.exit(0);
}
check();
