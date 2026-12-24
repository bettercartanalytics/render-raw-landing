# Bootstrap image for the isolated Render crawler experiment.
# Render's Git integration cannot fetch the private bettercart-parsing repo, so this
# public image holds no crawler code. At start, bootstrap.mjs downloads the experiment
# source tarball (branch cursor/render-crawler-s3-experiment-86ea, commit ae6aafda)
# from the bettercart-raw-landing MinIO bucket, builds it, and runs its entrypoint.
FROM node:22.23.4-bookworm-slim
WORKDIR /app
RUN apt-get update \
 && apt-get install -y --no-install-recommends ca-certificates tar gzip python3 python3-venv python3-pip \
 && rm -rf /var/lib/apt/lists/*
RUN npm install --ignore-scripts --no-audit --no-fund typescript@4.9.5 @types/node@22.20.5 ajv@8.17.1 \
 && npm install --ignore-scripts --no-audit --no-fund --omit=dev pg@8.13.1 cheerio@1.0.0 ws@8.22.2 request@2.88.2 ssh2@1.16.0
# Chrome-TLS sidecar, same as crawler/docker/Dockerfile.render-experiment.
RUN python3 -m venv /opt/tls-sidecar \
 && /opt/tls-sidecar/bin/pip install --no-cache-dir --upgrade pip \
 && /opt/tls-sidecar/bin/pip install --no-cache-dir curl_cffi \
 && rm -rf /root/.cache/pip
COPY bootstrap.mjs /bootstrap.mjs
RUN mkdir -p /app/ext /tmp/render-crawl
CMD ["node", "/bootstrap.mjs"]
