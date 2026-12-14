# Team Knowledge — API + веб-панель в одном контейнере
FROM node:22-bookworm-slim

WORKDIR /app

# Зависимости сервера и клиента (кэш слоёв)
COPY package.json package-lock.json ./
COPY client/package.json client/package-lock.json ./client/
RUN npm ci && npm ci --prefix client

# Исходники
COPY . .

# Сборка React-панели (Express отдаёт client/dist)
RUN npm run build --prefix client

ENV NODE_ENV=production
ENV PORT=3001
ENV SEED_ON_START=true

EXPOSE 3001

# SQLite лежит в /app/data — монтируйте volume для сохранения
VOLUME ["/app/data"]

# SEED_ON_START=true — загрузка tests_data и прогон 7+3 при старте
CMD ["sh", "-c", "mkdir -p /app/data && if [ \"${SEED_ON_START}\" = \"true\" ]; then npm run seed; fi && npm start"]
