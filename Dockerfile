# BetterCart short-term raw-data landing zone: MinIO (S3-compatible) built from
# official upstream source. MinIO community edition is now source-only and the
# upstream repo is archived; last upstream release RELEASE.2025-10-15T17-29-55Z.
FROM golang:1.24-bookworm AS build
ARG MINIO_COMMIT=9e49d5e7a648f00e26f2246f4dc28e6b07f8c84a
WORKDIR /src
RUN git clone --quiet https://github.com/minio/minio.git . \
 && git checkout --quiet "${MINIO_COMMIT}" \
 && CGO_ENABLED=0 go build -trimpath -o /out/minio .

FROM debian:bookworm-slim
RUN apt-get update \
 && apt-get install -y --no-install-recommends ca-certificates curl \
 && rm -rf /var/lib/apt/lists/* \
 && mkdir -p /data
COPY --from=build /out/minio /usr/local/bin/minio
# S3 API on $PORT (Render sets PORT=9000 via the Blueprint).
EXPOSE 9000
CMD ["sh", "-c", "exec minio server /data --address :${PORT:-9000}"]
