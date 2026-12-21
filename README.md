# render-raw-landing

BetterCart short-term raw-data landing zone on Render (workspace **BetterCart Analytics**, region `oregon`).

- **Service:** `bettercart-raw-landing` - MinIO (S3-compatible object store), Docker web service, `starter` plan, port `9000`, health check `/minio/health/live`.
- **Persistent disk:** `raw-landing-data`, 100 GB, mounted at `/data`.
- **Image:** built from official upstream MinIO source, `RELEASE.2025-10-15T17-29-55Z` (commit `9e49d5e7`), because MinIO community edition is now distributed as source only.
- **Bucket:** `raw-landing` with a 14-day lifecycle expiry rule.
- **Scoped users:**
  - `bc-worker-writer`: write-only (`s3:PutObject`, `s3:AbortMultipartUpload`, `s3:ListMultipartUploadParts` on `raw-landing/*`).
  - `bc-prefect-consumer`: list/read/delete (`s3:ListBucket` on the bucket, `s3:GetObject`, `s3:DeleteObject` on `raw-landing/*`).

This repository contains **no secrets**. Root and scoped credentials live in 1Password; the Prefect consumer credentials are also in the Prefect Secret block `render-landing-s3`.

## Flow

1. Crawl workers upload gzipped raw files to `raw-landing` (Render workers reach it over the private network).
2. Prefect pulls new raw files, stores them on the Synology NAS, parses them, loads product/price observations, stores the parsed file, then deletes the processed raw object.
3. The 14-day lifecycle rule is a safety net so the disk cannot silently fill.
