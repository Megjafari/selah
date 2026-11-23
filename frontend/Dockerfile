# syntax=docker/dockerfile:1
FROM node:22-alpine AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .

# The API URL is compiled into the bundle, so it is a build arg (public value).
ARG API_URL
RUN if [ -n "$API_URL" ]; then \
      printf "export const environment = {\n  apiUrl: '%s',\n};\n" "$API_URL" > src/environments/environment.ts; \
    fi
RUN npm run build

FROM nginxinc/nginx-unprivileged:1.27-alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist/biblestudy-frontend/browser /usr/share/nginx/html
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s \
    CMD wget -qO- http://127.0.0.1:8080/healthz || exit 1
