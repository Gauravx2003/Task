# AI Quizzer Backend — Day 1 Scaffold

This repo is your Day 1 baseline: Node.js + Express + Prisma (Postgres), JWT mock auth, Swagger docs, and stub quiz routes.

## 0) Prereqs
- Node.js 20+
- Git
- A Postgres database URL (Neon/Railway/Render/Heroku/etc.)
- (Optional) VS Code REST Client or Postman

## 1) Install
```bash
cp .env.example .env
# Fill DATABASE_URL and JWT_SECRET in .env

npm install
npx prisma generate
npx prisma migrate dev --name init

npm run dev
# Server: http://localhost:8080
# Swagger: http://localhost:8080/docs
```

## 2) Try it
### Login (gets JWT)
```bash
curl -X POST http://localhost:8080/auth/login   -H "Content-Type: application/json"   -d '{"username":"gaurav","password":"any"}'
```
Copy the `token` value from the response.

### Generate quiz (stub + stores quiz row)
```bash
TOKEN=PASTE_JWT_TOKEN_HERE
curl -X POST http://localhost:8080/quizzes/generate   -H "Authorization: Bearer $TOKEN"   -H "Content-Type: application/json"   -d '{"grade":"6","subject":"science","count":10}'
```

## 3) What’s next (Day 2)
- Implement AI-powered question generation, hints, and evaluation.
- Persist questions/attempts/answers to DB.
- History filters and retry endpoint.

## Project structure
```
.
├─ prisma/
│  └─ schema.prisma
├─ src/
│  ├─ middleware/auth.js
│  ├─ routes/
│  │  ├─ auth.js
│  │  └─ quizzes.js
│  └─ server.js
├─ swagger/
│  └─ openapi.yaml
├─ .env.example
├─ package.json
└─ README.md
```
