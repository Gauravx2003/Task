# AI Quizzer Backend — Docker Deployment

A complete AI-powered quiz generation and evaluation system built with **Node.js**, **Express**, **Prisma**, and **Groq AI** integration.

## Live Deployment

🌐 Hosted on Render: [https://task-5-e95m.onrender.com/docs/]

> You can directly access the APIs on the hosted URL, or run locally via Docker as described below.

## Table of Contents

- [Quick Start with Docker](#quick-start-with-docker)
- [Environment Configuration](#environment-configuration)
- [AI Integration](#ai-integration)
- [API Usage](#api-usage)
- [Features](#features)

## Quick Start with Docker

### Prerequisites

- Docker and Docker Compose installed
- A PostgreSQL database (cloud recommended)
- Groq API key for AI functionality
- (Optional) Gmail account for email notifications

### 1. Pull the Docker Image

```bash
docker pull your-image:tag
```

### 2. Create Environment File

Create a `.env` file with your configuration:

```env
# Database Configuration (Required)
DATABASE_URL="postgresql://username:password@host:5432/database"

# JWT Authentication (Required)
JWT_SECRET="your-super-secret-jwt-key-here"

# AI Integration (Required)
GROQ_API_KEY="your-groq-api-key-here"
AI_MODEL="llama-3.3-70b-versatile"

# Email Configuration (Optional)
EMAIL_SERVICE="gmail"
EMAIL_USER="your-email@gmail.com"
EMAIL_PASSWORD="your-app-specific-password"
```

### 3. Run with Docker

```bash
# Simple run
docker run -p 8080:8080 --env-file .env your-image:tag

# Or with Docker Compose (recommended)
```

### 4. Docker Compose Setup (Recommended)

Create a `docker-compose.yml` file:

```yaml
version: "3.8"

services:
  app:
    image: your-image:tag
    ports:
      - "8080:8080"
    environment:
      - NODE_ENV=production
      - DATABASE_URL=${DATABASE_URL}
      - JWT_SECRET=${JWT_SECRET}
      - GROQ_API_KEY=${GROQ_API_KEY}
      - AI_MODEL=${AI_MODEL}
      - EMAIL_SERVICE=${EMAIL_SERVICE}
      - EMAIL_USER=${EMAIL_USER}
      - EMAIL_PASSWORD=${EMAIL_PASSWORD}
    restart: unless-stopped
    healthcheck:
      test:
        [
          "CMD",
          "node",
          "-e",
          "require('http').get('http://localhost:8080/health', (res) => { process.exit(res.statusCode === 200 ? 0 : 1) })",
        ]
      interval: 30s
      timeout: 10s
      retries: 3
      start_period: 40s

  # Optional: Include PostgreSQL if you don't have a cloud database
  db:
    image: postgres:15-alpine
    environment:
      - POSTGRES_DB=quizzer
      - POSTGRES_USER=quizzer
      - POSTGRES_PASSWORD=password
    volumes:
      - postgres_data:/var/lib/postgresql/data
    ports:
      - "5432:5432"
    restart: unless-stopped

volumes:
  postgres_data:
```

Then run:

```bash
docker-compose up -d
```

### 5. Verify Deployment

The application will be available at:

- **API**: http://localhost:8080
- **Swagger Docs**: http://localhost:8080/docs
- **Health Check**: http://localhost:8080/health

## Environment Configuration

### Required Variables

#### Database Configuration

```env
DATABASE_URL="postgresql://username:password@host:5432/database"
```

**Cloud Database Providers (Recommended):**

- **Neon**: https://neon.tech/ (Free tier available)
- **Railway**: https://railway.app/
- **Render**: https://render.com/
- **Heroku Postgres**: https://www.heroku.com/postgres

#### JWT Authentication

```env
JWT_SECRET="your-super-secret-jwt-key-here"
```

Generate a secure random string (32+ characters recommended).

#### AI Integration

```env
GROQ_API_KEY="your-groq-api-key-here"
AI_MODEL="llama-3.3-70b-versatile"
```

**Getting Your Groq API Key:**

1. Visit [Groq Console](https://console.groq.com/)
2. Sign up for a free account
3. Navigate to API Keys section
4. Create a new API key
5. Copy the key to your `.env` file

### Optional Variables

#### Email Notifications

```env
EMAIL_SERVICE="gmail"
EMAIL_USER="your-email@gmail.com"
EMAIL_PASSWORD="your-app-specific-password"
```

**Gmail Setup:**

1. Enable 2-factor authentication on your Gmail account
2. Generate an app-specific password
3. Use the app password (not your regular Gmail password)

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

#### API Configuration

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

## API Usage

### 1. Authentication

```bash
# Login (gets JWT) - accepts any username/password
curl -X POST http://localhost:8080/auth/login \
  -H "Content-Type: application/json" \
  -d '{"username":"gaurav","password":"any","email":"user@example.com"}'
```

Copy the `token` value from the response.

### 2. Generate Quiz

```bash
TOKEN=PASTE_JWT_TOKEN_HERE
curl -X POST http://localhost:8080/quizzes/generate \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"grade":"6","subject":"science","count":10}'
```

### 3. Submit Answers

```bash
# use "value":{"optionId":"A"} for MCQs and "value":{"text":""} for textual/One-word answer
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

### 5. Get Quiz History

```bash
# Get user's quiz history
curl -X GET "http://localhost:8080/quizzes/history" \
  -H "Authorization: Bearer $TOKEN"
```

### 6. Get Hints

```bash
# Get a hint for a specific question
curl -X POST http://localhost:8080/quizzes/{quizId}/questions/{questionId}/hint \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"userAnswer": {"text": "I think it is photosynthesis"}}'
```

## Postman Collections

You can test the APIs using the provided Postman Collection:

🔗 [Postman Collection Link](https://www.postman.com/backend-api-4914/workspace/quizzer/collection/41261946-4a4b341a-3099-4704-a729-31e4521b0d34?action=share&creator=41261946&active-environment=41261946-3d2c043e-d004-4bd6-80d7-1c41b594ed4d)

### Environment Variables

Please set the following environment variables in Postman before testing:

- **`BASE_URL`** → The API base URL (e.g., `http://localhost:9090`)
- **`TOKEN`** → JWT token (obtained after successful authentication)
- **`MODE`** → Answer mode for submission (use `"RANDOM"`)

⚡️ _All other variables will be created automatically by the collection scripts, or you can create them as empty placeholders if needed._

## Features

### Core Functionality

- **AI-Powered Quiz Generation**: Creates diverse, grade-appropriate questions
- **Adaptive Difficulty**: Adjusts question difficulty based on user performance
- **Multiple Question Types**: Support for MCQ and short-answer questions
- **Intelligent Grading**: AI-powered evaluation with detailed feedback
- **Hint System**: Context-aware hints without revealing answers
- **Study Suggestions**: Personalized recommendations based on performance

### User Management

- **Mock Authentication**: Simple JWT-based authentication for development
- **User Profiles**: Automatic user creation and management
- **Quiz History**: Track all quiz attempts and scores
- **Email Notifications**: Optional email results after quiz completion

### Analytics & Competition

- **Leaderboards**: Grade and subject-specific rankings
- **Performance Tracking**: Detailed analytics on user performance
- **Retry System**: Allow users to retake quizzes
- **Statistics**: Comprehensive stats for leaderboards

### Technical Features

- **RESTful API**: Clean, well-documented API endpoints
- **Swagger Documentation**: Interactive API documentation at `/docs`
- **Health Monitoring**: Built-in health check endpoint
- **Docker Support**: Containerized deployment
- **Database Migrations**: Automated schema management
- **Error Handling**: Comprehensive error handling and logging

## Monitoring & Debugging

### Health Check

```bash
curl http://localhost:8080/health
```

### Docker Logs

```bash
# View application logs
docker logs <container-name>

# Follow logs in real-time
docker logs -f <container-name>

# With Docker Compose
docker-compose logs -f app
```

### Database Connection

The application will automatically run database migrations on startup. Ensure your `DATABASE_URL` is correctly configured and the database is accessible.

## Troubleshooting

### Common Issues

1. **Database Connection Failed**

   - Verify `DATABASE_URL` is correct
   - Ensure database server is running and accessible
   - Check firewall settings for cloud databases

2. **AI Generation Failed**

   - Verify `GROQ_API_KEY` is valid
   - Check Groq API status and rate limits
   - Ensure internet connectivity from container

3. **Email Notifications Not Working**

   - Verify email credentials are correct
   - For Gmail, use app-specific password
   - Check email service configuration

4. **Container Won't Start**
   - Check Docker logs for error messages
   - Verify all required environment variables are set
   - Ensure ports are not already in use

### Support

- Check the Swagger documentation at `/docs` for API details
- Monitor application logs for detailed error information
- Verify environment variables are properly configured

## Security Notes

- Change the default `JWT_SECRET` to a secure random string
- Use environment variables for all sensitive configuration
- Consider using Docker secrets for production deployments
- Regularly update the Docker image for security patches
- Use HTTPS in production environments
