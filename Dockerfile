# Build frontend
FROM node:20-alpine AS frontend-build
WORKDIR /app/frontend
COPY frontend/package*.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

# Backend + serve frontend
FROM node:20-alpine
WORKDIR /app
COPY backend/package*.json ./
RUN npm ci --omit=dev
COPY backend/ ./
COPY --from=frontend-build /app/frontend/dist ./../frontend/dist

ENV NODE_ENV=production
ENV PORT=5000
EXPOSE 5000

# DB is created and seeded on first start (see server.js) or when using volume at /app/data
CMD ["node", "server.js"]
