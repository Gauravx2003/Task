# AI Quizzer Backend — Day 1 Scaffold

This repo is your Day 1 baseline: Node.js + Express + Prisma (Postgres), JWT mock auth, Swagger docs, and stub quiz routes.

## Table of Contents
- [Prerequisites](#prerequisites)
- [Setup Instructions](#setup-instructions)
- [AI Integration](#ai-integration)
- [API Usage](#api-usage)
- [Project Structure](#project-structure)

## Prerequisites
- Node.js 20+
- Git
- A Postgres database URL (Neon/Railway/Render/Heroku/etc.)
- Groq API key for AI functionality
- (Optional) Gmail account for email notifications
- (Optional) VS Code REST Client or Postman

## Setup Instructions

### Environment Variables
Create a `.env` file in the root directory with the following variables:

```env
# Database Configuration
DATABASE_URL="postgresql://username:password@localhost:5432/quizzer"

# JWT Authentication
JWT_SECRET="your-super-secret-jwt-key-here"

# AI Integration (Required)
GROQ_API_KEY="your-groq-api-key-here"
AI_MODEL="llama-3.3-70b-versatile"

# Email Configuration (Optional)
EMAIL_SERVICE="gmail"
EMAIL_USER="your-email@gmail.com"
EMAIL_PASSWORD="your-app-specific-password"
```

### Getting Your Groq API Key
1. Visit [Groq Console](https://console.groq.com/)
2. Sign up for a free account
3. Navigate to API Keys section
4. Create a new API key
5. Copy the key to your `.env` file

### Local Development Setup

```bash
# Clone the repository
git clone <your-repo-url>
cd ai-quizzer-backend

# Install dependencies
npm install

# Generate Prisma client
npx prisma generate

# Run database migrations
npx prisma migrate dev --name init

# Start development server
npm run dev
```

The server will be available at:
- **API**: http://localhost:8080
- **Swagger Docs**: http://localhost:8080/docs
- **Health Check**: http://localhost:8080/health

### Docker Setup (Recommended for Production)

```bash
# Build and run with Docker Compose
docker-compose up --build

# Or run individual containers
docker build -t ai-quizzer .
docker run -p 8080:8080 --env-file .env ai-quizzer
```

### Database Setup Options

#### Option 1: Local PostgreSQL
```bash
# Install PostgreSQL locally
# Create database
createdb quizzer

# Update DATABASE_URL in .env
DATABASE_URL="postgresql://username:password@localhost:5432/quizzer"
```

#### Option 2: Cloud Database (Recommended)
- **Neon**: https://neon.tech/ (Free tier available)
- **Railway**: https://railway.app/
- **Render**: https://render.com/
- **Heroku Postgres**: https://www.heroku.com/postgres

## AI Integration

### AI Provider: Groq
This application uses **Groq** as the AI provider for fast, cost-effective language model inference.

#### Why Groq?
- **Fast inference**: Optimized hardware for LLM inference
- **Cost-effective**: Competitive pricing for API calls
- **OpenAI-compatible**: Easy integration with existing code
- **Multiple models**: Support for various Llama models

#### Supported Models
- `llama-3.3-70b-versatile` (Default - Best quality)
- `llama-3.1-70b-versatile` (High quality)
- `llama-3.1-8b-instant` (Faster, cheaper)

#### API Endpoints Used
- **Base URL**: `https://api.groq.com/openai/v1/chat/completions`
- **Authentication**: Bearer token (API key)
- **Format**: OpenAI-compatible chat completions

#### AI Functions in the Application

1. **Question Generation** (`/quizzes/generate`)
   - Generates diverse, grade-appropriate questions
   - Supports MCQ and short-answer formats
   - Adaptive difficulty based on user performance
   - Uses structured JSON output for consistency

2. **Answer Evaluation** (`/quizzes/{quizId}/submit`)
   - AI-powered grading for short answers
   - Considers synonyms and equivalent phrasing
   - Provides detailed feedback
   - Fallback to keyword matching if AI fails

3. **Hint Generation** (`/quizzes/{quizId}/questions/{questionId}/hint`)
   - Context-aware hints without revealing answers
   - Guides students toward correct thinking process
   - Considers student's current answer attempt

4. **Study Suggestions** (Post-quiz)
   - Personalized recommendations based on mistakes
   - Subject-specific study strategies
   - Performance-level appropriate advice

#### AI Service Configuration

```javascript
// Default settings
const AI_MODEL = 'llama-3.3-70b-versatile';
const GROQ_URL = 'https://api.groq.com/openai/v1/chat/completions';

// Temperature settings by function
- Question Generation: 0.9 (high creativity)
- Answer Grading: 0.0 (deterministic)
- Hint Generation: 0.5 (balanced)
- Suggestions: 0.4 (structured creativity)
```

#### Error Handling & Fallbacks
- **Network failures**: Graceful degradation with fallback responses
- **JSON parsing errors**: Retry with cleaned responses
- **Rate limiting**: Exponential backoff (implement if needed)
- **Invalid responses**: Fallback to rule-based systems

#### Cost Optimization
- **Token limits**: Configured per function (300-1600 tokens)
- **Caching**: Consider implementing for repeated questions
- **Model selection**: Use faster models for simple tasks
- **Batch processing**: Group similar requests when possible

## 0) Prereqs
- Node.js 20+
- Git
- A Postgres database URL (Neon/Railway/Render/Heroku/etc.)
- (Optional) VS Code REST Client or Postman

## API Usage

### 1. Authentication
```bash
# Login (gets JWT) - accepts any username/password
curl -X POST http://localhost:8080/auth/login   -H "Content-Type: application/json"   -d '{"username":"gaurav","password":"any","email":"user@example.com"}'
```
Copy the `token` value from the response.

### 2. Generate Quiz
```bash
TOKEN=PASTE_JWT_TOKEN_HERE
curl -X POST http://localhost:8080/quizzes/generate   -H "Authorization: Bearer $TOKEN"   -H "Content-Type: application/json"   -d '{"grade":"6","subject":"science","count":10}'
```

### 3. Submit Answers
```bash
curl -X POST http://localhost:8080/quizzes/{quizId}/submit \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "answers": [
      {"questionId": "uuid", "value": {"optionId": "A"}},
      {"questionId": "uuid", "value": {"text": "photosynthesis"}}
    ]
  }'
```

### 4. Get Leaderboard
```bash
# Get top 10 scores for Grade 6 Science
curl -X GET "http://localhost:8080/quizzes/leaderboard?grade=6&subject=science" \
  -H "Authorization: Bearer $TOKEN"
```

### Email Setup (Optional)
To enable email notifications:
1. Add email variables to your `.env` file
2. For Gmail: Use an app-specific password (not your regular password)
3. Include email in login request to register it
4. Quiz results will be automatically emailed after submission

## Development

### Available Scripts
- `npm run dev` - Start development server with nodemon
- `npm start` - Start production server
- `npm run prisma:generate` - Generate Prisma client
- `npm run prisma:migrate` - Run database migrations

### Testing the API
- Use the Swagger UI at `/docs` for interactive testing
- Import the OpenAPI spec into Postman
- Use the provided curl examples above

### Monitoring & Debugging
- Health check endpoint: `/health`
- Logs are output to console (structured with Pino)
- Database queries can be debugged with Prisma logging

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
