# Production Dockerfile for AutoReach Unified Fullstack Service
FROM node:20-alpine AS builder

WORKDIR /app

# Copy package definitions
COPY package.json ./
COPY backend/package*.json ./backend/
COPY backend/prisma ./backend/prisma/
COPY frontend/package*.json ./frontend/

# Install dependencies
RUN cd backend && npm install
RUN cd frontend && npm install

# Generate Prisma Client
RUN cd backend && npx prisma generate

# Copy application source code
COPY backend ./backend
COPY frontend ./frontend

# Build backend and frontend
RUN cd backend && npm run build
RUN cd frontend && npm run build

# Runner stage
FROM node:20-alpine AS runner

WORKDIR /app
ENV NODE_ENV=production
ENV PORT=5000

# Copy built artifacts and dependencies
COPY package.json ./
COPY backend/package*.json ./backend/
COPY --from=builder /app/backend/node_modules ./backend/node_modules
COPY --from=builder /app/backend/dist ./backend/dist
COPY --from=builder /app/backend/prisma ./backend/prisma
COPY --from=builder /app/backend/scripts ./backend/scripts
COPY --from=builder /app/frontend/dist ./frontend/dist

# Expose server port
EXPOSE 5000

# Configure Prisma provider for runtime DATABASE_URL (PostgreSQL or SQLite fallback), push schema & start server
CMD ["sh", "-c", "cd backend && node scripts/prepare-prisma.mjs && ./node_modules/.bin/prisma generate && ./node_modules/.bin/prisma db push && node dist/index.js"]
