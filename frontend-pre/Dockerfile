# Build stage
FROM node:22-alpine AS builder

WORKDIR /app

# Copy package files
COPY package*.json ./

# Install dependencies reproducibly from lockfile
RUN npm config set registry https://registry.npmjs.org/ && npm ci --no-audit --no-fund

# Copy source code
COPY . .

# Build the app
RUN npm run build

# Production stage
FROM nginx:1.27-alpine

ENV BACKEND_UPSTREAM=trainee-backend:8080
ENV NGINX_ENVSUBST_FILTER=^BACKEND_UPSTREAM$

# Copy custom nginx template (envsubst only replaces BACKEND_UPSTREAM)
RUN rm -f /etc/nginx/conf.d/default.conf
COPY nginx.conf /etc/nginx/templates/default.conf.template

# Copy built assets from builder
COPY --from=builder /app/dist /usr/share/nginx/html

EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
