# Review Tool

Local-first web tool for reviewing classification and split eval manifests.

## Quick Start

The manifests can live anywhere on disk; they do not need to be inside this repo.

```bash
bun install
bun run build

bun run --cwd apps/review-tool start /path/to/classification-manifest.json \
  --task classification \
  --reviewer alice \
  --s3-url 's3://docs-bucket/review-pdfs?region=us-east-1'

bun run --cwd apps/review-tool start /path/to/st_evals/splits/manifest.json \
  --task splits \
  --reviewer alice \
  --s3-url 's3://docs-bucket/review-pdfs?region=us-east-1'
```

Open `http://127.0.0.1:4001` (or the URL printed by the server).

## Run

```bash
bun run --cwd apps/review-tool start <manifest-path> \
  --task <classification|splits> \
  --reviewer <name> \
  [--host <host>] \
  [--port <port>] \
  [--cache-dir <path>] \
  [--labels <path>] \
  [--s3-url <s3://...>]
```

Required:

- `<manifest-path>`
- `--task <classification|splits>`
- `--reviewer <name>`

By default:

- classification uses `config/classification-labels.json`
- splits uses `config/split-labels.json`

## PDF Access

PDF preview for artifact-backed cases uses S3. Pass a single `s3://` URL via
`--s3-url` or `S3_URL`.

```bash
export S3_URL='s3://your-bucket/review-pdfs?region=us-east-1'
```

For S3-compatible endpoints:

```bash
export S3_URL='s3://your-bucket/review-pdfs?region=us-east-1&endpoint=https%3A%2F%2Fminio.example.com&forcePathStyle=true'
```

If `S3_URL` is omitted entirely, the tool still runs, but PDF requests for
artifact-backed cases will fail gracefully.

Credentials are read from standard AWS SDK environment variables.

## Development Checks

```bash
bun run format:check
bun run typecheck
bun run test
```
