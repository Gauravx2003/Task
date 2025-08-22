# syntax=docker/dockerfile:1

FROM node:20-bullseye-slim

# Install system dependencies
RUN apt-get update && apt-get install -y ca-certificates tini && rm -rf /var/lib/apt/lists/*

ENV NODE_ENV=production
WORKDIR /app

# Copy only package files first (better caching)
COPY package*.json ./
RUN npm ci

# Copy prisma schema and generate client
COPY prisma ./prisma
RUN npx prisma generate

# Copy rest of the app
COPY . .

# Render will inject PORT; default to 8080 for local dev
ENV PORT=8080
EXPOSE 8080

# tini cleans up zombie processes; run migrations then start app
ENTRYPOINT ["/usr/bin/tini", "--"]
CMD ["sh", "-c", "npx prisma migrate deploy && node src/index.js"]
