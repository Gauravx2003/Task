#!/bin/bash

# AI Quizzer Docker Deployment Script

set -e

echo "🚀 Starting AI Quizzer Docker deployment..."

# Check if Docker is running
if ! docker info > /dev/null 2>&1; then
    echo "❌ Docker is not running. Please start Docker and try again."
    exit 1
fi

# Check if .env file exists
if [ ! -f .env ]; then
    echo "⚠️  .env file not found. Creating from template..."
    cat > .env << EOF
# Database
DATABASE_URL="postgresql://quizzer:password@localhost:5432/quizzer"

# JWT Secret
JWT_SECRET="your-super-secret-jwt-key-here"

# Email Configuration (Optional)
EMAIL_SERVICE="gmail"
EMAIL_USER="your-email@gmail.com"
EMAIL_PASSWORD="your-app-specific-password"
EOF
    echo "📝 Created .env file. Please update it with your actual values."
fi

# Build and start services
echo "🔨 Building Docker images..."
docker-compose build

echo "📦 Starting services..."
docker-compose up -d

echo "⏳ Waiting for services to be ready..."
sleep 10

# Check if services are healthy
echo "🏥 Checking service health..."
if docker-compose ps | grep -q "healthy"; then
    echo "✅ All services are healthy!"
else
    echo "⚠️  Some services may still be starting up..."
fi

echo "🌐 Application is running at:"
echo "   - API: http://localhost:8080"
echo "   - Swagger Docs: http://localhost:8080/docs"
echo "   - Health Check: http://localhost:8080/health"

echo ""
echo "📋 Useful commands:"
echo "   - View logs: docker-compose logs -f"
echo "   - Stop services: docker-compose down"
echo "   - Restart: docker-compose restart"
echo "   - Update: docker-compose pull && docker-compose up -d"

echo ""
echo "🎉 Deployment complete!"
