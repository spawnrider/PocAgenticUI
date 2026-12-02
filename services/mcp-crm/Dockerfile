FROM node:22-alpine
WORKDIR /app
COPY package.json ./
RUN npm install
COPY src ./src
CMD ["npx","tsx","--import","./src/otel.ts","src/server.ts"]
