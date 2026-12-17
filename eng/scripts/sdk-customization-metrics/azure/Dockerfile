# Site image for Azure Container Apps. The deploy workflow builds it from a folder holding
# server.mjs (npm run build) and site/ (cli.ts publish); nothing is installed at runtime.
FROM node:22-alpine
WORKDIR /app
COPY server.mjs ./
COPY site ./site
ENV NODE_ENV=production PORT=8080
EXPOSE 8080
USER node
CMD ["node", "server.mjs"]
