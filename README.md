# Recruitment Management System

A multi-tenant recruitment SaaS with PostgreSQL row-level security, a NestJS API, and a React PWA.

## Repository layout

- `Release/Initial/Database Scripts`: reviewed schema, RLS, roles, and seed SQL.
- `Source/Shared`: shared TypeScript contracts, enums, permissions, and validation.
- `Source/Backend/recruitment-api`: NestJS API, workers, Prisma introspection, and tests.
- `Source/Frontend/recruitment-web`: recruiter dashboard PWA.
- `Infrastructure/terraform`: AWS baseline for PostgreSQL, S3, ECR, networking, and logs.
- `Deployment/docker-compose.yml`: local PostgreSQL, Mailpit, API, and web stack.

## Local development

Prerequisites: Node.js 20+ and npm 10+. Docker Desktop is only needed for the local PostgreSQL container; PostgreSQL client tools are needed to run release SQL.

```powershell
npm install
Copy-Item .env.example .env
npm run db:up
npm run db:release -- --data --dev-seed
npm run prisma:generate
npm run build
npm run dev:api
```

`npm run dev:api` starts only the API. If you use an existing remote database, configure its connection URLs in `.env` and skip `npm run db:up`. For the local database, run `npm run db:up` before applying release scripts.

Run the API and PWA together from the `Application` directory by opening PowerShell and running:

```powershell
$root = "C:\Project\SourceCode\RMS\Application"

Start-Process powershell -ArgumentList `
	"-NoExit", "-Command", "Set-Location '$root'; npm run dev:web"

Start-Process powershell -ArgumentList `
	"-NoExit", "-Command", "Set-Location '$root'; npm run dev:api"
```

The web app runs at `http://localhost:5173`. The API runs at `http://localhost:3000/api/v1`, with health checks at `http://localhost:3000/api/v1/health` and Swagger UI at `http://localhost:3000/docs`. Swagger is served by the API process and does not require a separate command. Mailpit is at `http://localhost:8025`.

## Switch file storage to Amazon S3

The API supports local storage and Amazon S3 through `AWS_ADAPTER_MODE`. Logos and interview recordings use the private S3 bucket; the database stores only file metadata and ownership.

Use this AWS region consistently:

```text
ap-southeast-2
```

### Step 1: Create the private S3 bucket

**Where:** AWS Console or AWS CLI.

In the AWS Console:

1. Open **S3 > Create bucket**.
2. Enter the configured bucket name `rms-s3-bucket-988492303230-ap-southeast-2-an`.
3. Select **Asia Pacific (Sydney) ap-southeast-2**.
4. Keep **Block all public access** enabled.
5. Enable **Bucket Versioning**.
6. Enable default encryption with SSE-S3 (`AES256`) or SSE-KMS.
7. Create the bucket.

The bucket must remain private. A logo or interview recording must not be accessible through a public object URL.

Using AWS CLI instead:

```powershell
aws s3api create-bucket `
  --bucket rms-s3-bucket-988492303230-ap-southeast-2-an `
  --region ap-southeast-2 `
  --create-bucket-configuration LocationConstraint=ap-southeast-2

aws s3api put-public-access-block `
  --bucket rms-s3-bucket-988492303230-ap-southeast-2-an `
  --public-access-block-configuration `
  BlockPublicAcls=true,IgnorePublicAcls=true,BlockPublicPolicy=true,RestrictPublicBuckets=true

aws s3api put-bucket-versioning `
  --bucket rms-s3-bucket-988492303230-ap-southeast-2-an `
  --versioning-configuration Status=Enabled
```

### Step 2: Configure bucket CORS

**Where:** AWS Console, under **S3 > your bucket > Permissions > Cross-origin resource sharing (CORS)**.

Use:

```json
[
  {
    "AllowedHeaders": ["Content-Type", "Content-Length", "Authorization", "X-Amz-*"],
    "AllowedMethods": ["GET", "PUT", "HEAD"],
    "AllowedOrigins": [
      "http://localhost:5173",
      "https://app.yourdomain.com"
    ],
    "ExposeHeaders": ["ETag", "x-amz-request-id"],
    "MaxAgeSeconds": 300
  }
]
```

Replace `https://app.yourdomain.com` with the real deployed web origin. Do not use `*` for `AllowedOrigins` in production.

### Step 3: Configure optional KMS encryption

**Where:** AWS Console, **KMS > Customer-managed keys**.

Create a symmetric key for the application if a customer-managed key is required:

1. Choose **Symmetric** and **Encrypt and decrypt**.
2. Add an alias such as `rms-private-storage`.
3. Add the ECS task role, EC2 role, or local administrator role to the key users.
4. Save the key ARN:

```text
arn:aws:kms:ap-southeast-2:<account-id>:key/<key-id>
```

Leave `S3_KMS_KEY_ID` empty to use SSE-S3 (`AES256`). Set it to the KMS key ARN only when using SSE-KMS.

### Step 4: Add backend IAM permissions

**Where:** AWS Console IAM, or the ECS/EC2 deployment configuration.

Attach this policy to the API runtime role:

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Sid": "RMSPrivateObjectOperations",
      "Effect": "Allow",
      "Action": [
        "s3:PutObject",
        "s3:GetObject",
        "s3:DeleteObject"
      ],
      "Resource": "arn:aws:s3:::rms-s3-bucket-988492303230-ap-southeast-2-an/*"
    },
    {
      "Sid": "RMSPrivateBucketOperations",
      "Effect": "Allow",
      "Action": ["s3:ListBucket"],
      "Resource": "arn:aws:s3:::rms-s3-bucket-988492303230-ap-southeast-2-an"
    }
  ]
}
```

If SSE-KMS is enabled, also add `kms:Encrypt`, `kms:Decrypt`, `kms:GenerateDataKey`, and `kms:DescribeKey` for the customer-managed key.

Do not create or commit AWS access keys. Prefer ECS task roles, EC2 instance roles, or an AWS profile in local development.

### Step 5: Configure the repository

**Where:** `Application/.env`

Update the AWS and S3 values:

```dotenv
AWS_REGION=ap-southeast-2
AWS_ADAPTER_MODE=aws
AWS_ENDPOINT_URL=

S3_BUCKET_PRIVATE=rms-s3-bucket-988492303230-ap-southeast-2-an
S3_BUCKET_PUBLIC_ASSETS=rms-s3-bucket-988492303230-ap-southeast-2-an
S3_KMS_KEY_ID=
S3_PRESIGN_UPLOAD_TTL_SEC=300
S3_PRESIGN_DOWNLOAD_TTL_SEC=120
```

Use the real bucket name for both values even though the application currently uploads logos and recordings to `S3_BUCKET_PRIVATE`. Do not commit real AWS credentials or secret values.

For local AWS testing, configure the AWS profile outside the repository:

```powershell
aws configure
aws sts get-caller-identity
```

The second command verifies that the local process can authenticate to AWS.

### Step 6: Restart the API and web app

**Where:** `Application` in PowerShell.

From the existing local setup, set `.env` first, then open the API and web app in separate windows:

```powershell
$root = "C:\Project\SourceCode\RMS\Application"

Start-Process powershell -ArgumentList `
  "-NoExit", "-Command", "Set-Location '$root'; npm run dev:api"

Start-Process powershell -ArgumentList `
  "-NoExit", "-Command", "Set-Location '$root'; npm run dev:web"
```

The API must be restarted after changing `AWS_ADAPTER_MODE` or any `S3_*` value.

### Step 7: Add bucket retention rules

**Where:** AWS Console, under **S3 > your bucket > Management > Lifecycle rules**.

Recommended baseline:

- Expire incomplete multipart uploads after 1 day.
- Move older recordings to Glacier or Glacier Deep Archive according to policy.
- Keep logo objects according to the product retention policy.
- Enable version expiry for superseded logo objects if bucket versioning is enabled.
- Add legal hold or object lock only when the organization requires immutable recordings.

### Step 8: Verify the complete upload flow

**Where:** browser and AWS Console.

1. Open `http://localhost:5173`.
2. Sign in and open **Company branding**.
3. Choose a PNG, JPEG, or WebP logo.
4. Click **Save logo**.
5. Confirm `POST /api/v1/files/uploads` returns `200` and a presigned S3 URL.
6. Confirm `PUT` to the presigned URL succeeds.
7. Confirm `POST /api/v1/files/{fileAssetId}/complete` returns `CONFIRMED`.
8. Confirm the object appears under the expected tenant/company path in S3.
9. Confirm the logo preview loads through the API-generated download URL.

If the upload returns `500`, verify in this order:

- `AWS_ADAPTER_MODE=aws`
- the API was restarted
- the bucket name exists
- the runtime IAM role can access the bucket
- CORS allows `http://localhost:5173`
- SSE-KMS key permissions match `S3_KMS_KEY_ID`

## Validation

```powershell
npm run test:unit --workspace @rms/api
npm run test:security --workspace @rms/api
npm run api -- run boot:check
npm run build
```

Security tests require the PostgreSQL container and applied release scripts. Never use a production database for local tests.

## Browser end-to-end tests

The Playwright hiring journey uses the local API and database, creates uniquely named test records, and launches the web app automatically. Start PostgreSQL and apply the development seed first, then run the API in a separate terminal:

```powershell
npm run db:up
npm run db:release -- --data --dev-seed
npm run prisma:generate
npm run dev:api
```

In another terminal, run:

```powershell
.\Source\Frontend\recruitment-web\tests\e2e\run-hiring-journey.ps1
```

The script checks API readiness, enables the configured 800 ms Playwright slow motion, installs the Playwright browser utilities, and runs the journey with MP4 export. It uses system Chrome/FFmpeg when available; if full FFmpeg is missing, it downloads a temporary copy through `winget`. The local API identity must be an active company admin with the required hiring permissions. Override `E2E_API_BASE_URL` or `PLAYWRIGHT_BASE_URL` when using non-default local URLs. Do not point these tests at production data.

The Playwright browser records the full recruiter-to-HR flow and the candidate interview under `Source/Frontend/recruitment-web/test-results` as WebM. Playwright's bundled FFmpeg utility is installed by the command above. To convert those recordings to MP4, also install full system FFmpeg (for example, `winget install Gyan.FFmpeg.Shared`), reopen the terminal, then run:

```powershell
npm run test:e2e:mp4 --workspace @rms/web
```

MP4 files are written to `Source/Frontend/recruitment-web/test-results/mp4`. Set `FFMPEG_PATH` if the full FFmpeg executable is not on `PATH`. The E2E browser uses a fake camera and microphone so video-response questions can be tested without physical devices.

To preview the scoped E2E soft-delete cleanup, open `Infrastructure/scripts/cleanup-playwright-test-data.sql` in your PostgreSQL SQL editor. Replace the example tenant UUID with the tenant UUID used by the local API identity and run the entire file as a SQL script. It defaults to preview-only:

After reviewing the printed counts, set `apply_cleanup` to `TRUE` in the script and run it again to apply the cleanup. It only targets records created with the Playwright E2E naming prefixes. It retires and soft-deletes those records; immutable interview answers, evaluation decisions, and audit history are retained. Run it only against a development/test database.

## Security model

Every tenant table has PostgreSQL RLS enabled and forced. Application transactions establish tenant context with `app.set_tenant_context`. Candidate interview tokens are opaque, hashed before persistence, and accepted only through the interview-token guard. Candidate projections are separate from reviewer projections and contain no answer keys or scores.

Salary fields are omitted unless the caller has both the relevant permission and the per-job salary access grant. Files use presigned storage uploads; the API stores metadata and never proxies large objects.

## Deployment

Use the Terraform files under `Infrastructure/terraform` with a remote state backend appropriate for the target AWS account. Supply secrets through CI or a secret manager, never through committed `.tfvars` files. Apply database release scripts with the migrator role before enabling the API service.
