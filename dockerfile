# syntax=docker/dockerfile:1

FROM node:20-alpine

# Install dependencies: openssl (for Prisma), dumb-init (for process management)
RUN apk add --no-cache openssl dumb-init

ENV NODE_ENV=production
WORKDIR /app

# Add non-root user (optional but recommended)
RUN addgroup -g 1001 -S nodejs && adduser -S nodejs -u 1001
USER nodejs

# Copy package files and install deps
COPY --chown=nodejs:nodejs package*.json ./
RUN npm ci --omit=dev

# Copy Prisma schema and generate client
COPY --chown=nodejs:nodejs prisma ./prisma
RUN npx prisma generate

# Copy app source
COPY --chown=nodejs:nodejs . .

# Expose port (Render will override with PORT env var)
ENV PORT=8080
EXPOSE 8080

# Use dumb-init to handle signals properly
ENTRYPOINT ["/usr/bin/dumb-init", "--"]

# Run migrations then start the app
CMD ["sh", "-c", "npx prisma migrate deploy && node src/server.js"]
