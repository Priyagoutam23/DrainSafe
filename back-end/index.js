const express = require("express");
const cors = require("cors");
const reportRoutes = require("./routes/reportRoutes");
const assetRoutes = require("./routes/assetRoutes");
const maintenanceRoutes = require("./routes/maintenanceRoutes");

// app humara Express application hai. Isse hum routes define karenge aur server start karenge.
const app = express();
const PORT = process.env.PORT || 5000;

app.use(
  cors({
    origin: process.env.FRONTEND_URL || "http://localhost:5173",
  }),
);

// Allow the server to read JSON request bodies
app.use(express.json());

// Health-check API
app.get("/api/health", (req, res) => {
  res.json({
    success: true,
    message: "DrainSafe backend is running",
  });
});

//Ye router ko /api/reports base path deta hai.
// require() — doosri file se router import karta hai.
// app.use() — us router ko URL path se connect karta hai.
app.use("/api/reports", reportRoutes);
app.use("/api/assets", assetRoutes);
app.use("/api/maintenance", maintenanceRoutes);

// Start the server
app.listen(PORT, () => {
  console.log(`DrainSafe backend running at http://localhost:${PORT}`);
});
