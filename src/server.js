require("dotenv").config();
const express = require("express");
const cors = require("cors");
const pino = require("pino-http")();
const { PrismaClient } = require("@prisma/client");
const swaggerUi = require("swagger-ui-express");
const fs = require("fs");
const yaml = require("js-yaml");

const authRoutes = require("./routes/auth");
const quizzesRoutes = require("./routes/quizzes");
const usersRoutes = require("./routes/users");
const searchRoutes = require("./routes/search");
const analyticsRoutes = require("./routes/analytics");
const auth = require("./middleware/auth");

const app = express();
app.use(cors());
app.use(express.json({ limit: "1mb" }));
app.use(pino);

const prisma = new PrismaClient();
app.set("prisma", prisma);

// Swagger: serve /docs
let openapiDoc;
try {
  openapiDoc = yaml.load(fs.readFileSync("swagger/openapi.yaml", "utf8"));
} catch (e) {
  console.warn(
    "OpenAPI file not found or invalid, /docs will not load until fixed."
  );
}
if (openapiDoc) {
  app.use("/docs", swaggerUi.serve, swaggerUi.setup(openapiDoc));
}

app.get("/health", (req, res) => res.json({ ok: true }));
app.get("/", (req, res) => {
  console.log("Hello MF!!!");
});

app.use("/auth", authRoutes);
app.use("/quizzes", auth, quizzesRoutes);
app.use("/users", auth, usersRoutes);
app.use("/search", auth, searchRoutes);
app.use("/analytics", auth, analyticsRoutes);

const PORT = process.env.PORT || 8080;
app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
  console.log(`Swagger UI: http://localhost:${PORT}/docs`);
});
