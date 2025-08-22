# AI Quizzer Backend — Day 1 Scaffold

This repo is your Day 1 baseline: Node.js + Express + Prisma (Postgres), JWT mock auth, Swagger docs, and stub quiz routes.

## 0) Prereqs
- Node.js 20+
- Git
- A Postgres database URL (Neon/Railway/Render/Heroku/etc.)
- (Optional) VS Code REST Client or Postman

## 1) Install

### Option A: Local Development
```bash
# Create .env file with required variables:
# DATABASE_URL="postgresql://username:password@localhost:5432/quizzer"
# JWT_SECRET="your-super-secret-jwt-key-here"
# EMAIL_SERVICE="gmail"
# EMAIL_USER="your-email@gmail.com"
# EMAIL_PASSWORD="your-app-specific-password"

npm install
npx prisma generate
npx prisma migrate dev --name init

npm run dev
# Server: http://localhost:8080
# Swagger: http://localhost:8080/docs
```

### Option B: Docker (Recommended)
```bash
# Build and run with Docker Compose
docker-compose up --build

# Or run individual containers
docker build -t ai-quizzer .
docker run -p 8080:8080 --env-file .env ai-quizzer
```

## 2) Try it
### Register (creates new user and gets JWT)
```bash
curl -X POST http://localhost:8080/auth/register   -H "Content-Type: application/json"   -d '{"username":"gaurav","password":"any","email":"user@example.com"}'
```
Copy the `token` value from the response.

### Login (existing users)
```bash
curl -X POST http://localhost:8080/auth/login   -H "Content-Type: application/json"   -d '{"username":"gaurav","password":"any"}'
```

### Email Setup (Optional)
To enable email notifications:
1. Add email variables to your `.env` file
2. For Gmail: Use an app-specific password (not your regular password)
3. Include email in login request to register it
4. Quiz results will be automatically emailed after submission

### Generate quiz (stub + stores quiz row)
```bash
TOKEN=PASTE_JWT_TOKEN_HERE
curl -X POST http://localhost:8080/quizzes/generate   -H "Authorization: Bearer $TOKEN"   -H "Content-Type: application/json"   -d '{"grade":"6","subject":"science","count":10}'
```

### Get Leaderboard
```bash
# Get top 10 scores for Grade 6 Science
curl -X GET "http://localhost:8080/quizzes/leaderboard?grade=6&subject=science" \
  -H "Authorization: Bearer $TOKEN"

# Get top 5 scores with statistics
curl -X GET "http://localhost:8080/quizzes/leaderboard?grade=6&subject=science&limit=5&includeStats=true" \
  -H "Authorization: Bearer $TOKEN"

# Get this week's top scores
curl -X GET "http://localhost:8080/quizzes/leaderboard?grade=6&subject=science&period=week" \
  -H "Authorization: Bearer $TOKEN"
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
│  ├─ services/
│  │  ├─ ai.js
│  │  ├─ adaptive.js
│  │  ├─ email.js
│  │  ├─ scoring.js
│  │  └─ validators.js
│  └─ server.js
├─ swagger/
│  └─ openapi.yaml
├─ Dockerfile
├─ docker-compose.yml
├─ .dockerignore
├─ .gitignore
├─ package.json
└─ README.md
```
