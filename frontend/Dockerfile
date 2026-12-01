# syntax=docker/dockerfile:1
FROM node:22-alpine AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .

# The API URL and the Google client id are compiled into the bundle, so they
# are build args. Both are public values; the Google client id is not a secret.
ARG API_URL
ARG GOOGLE_CLIENT_ID=""
RUN if [ -n "$API_URL" ]; then \
      printf "export const environment = {\n  apiUrl: '%s',\n  googleClientId: '%s',\n};\n" \
        "$API_URL" "$GOOGLE_CLIENT_ID" > src/environments/environment.ts; \
    fi
RUN npm run build

FROM nginxinc/nginx-unprivileged:1.27-alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist/biblestudy-frontend/browser /usr/share/nginx/html
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s \
    CMD wget -qO- http://127.0.0.1:8080/healthz || exit 1
