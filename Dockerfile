# Auto Hub - one command to run it anywhere.
#
#   docker build -t autohub .
#   docker run -p 3000:3000 -v autohub-data:/data autohub
#
# The app has no dependencies: Node 22 ships SQLite (node:sqlite), so there is
# no npm install step and nothing to compile.
FROM node:22-alpine

ENV NODE_ENV=production \
    PORT=3000 \
    HOST=0.0.0.0 \
    AUTOHUB_DB=/data/autohub.db

WORKDIR /app

# Only what the server needs at run time; the screenshots and the data folder
# stay out of the image (see .dockerignore).
COPY package.json server.js ./
COPY src ./src
COPY db ./db
COPY public ./public
COPY scripts ./scripts
COPY docs ./docs
COPY postman ./postman
COPY tests ./tests
COPY README.md WALKTHROUGH.md ./

# Run as a normal user, and keep the database on a volume so a new container
# still sees the showroom it left behind.
RUN mkdir -p /data \
 && addgroup -S app \
 && adduser -S app -G app \
 && chown -R app:app /app /data

USER app

EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||3000)+'/').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["node", "server.js"]
