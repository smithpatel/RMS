import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { mkdir, readdir } from "node:fs/promises";
import path from "node:path";

const require = createRequire(import.meta.url);
const playwrightCli = require.resolve("@playwright/test/cli");
const testResult = spawnSync(process.execPath, [playwrightCli, "test"], {
  stdio: "inherit",
});

const resultsDirectory = path.resolve("test-results");
const mp4Directory = path.join(resultsDirectory, "mp4");

async function findWebmFiles(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const files = await Promise.all(
    entries.map(async (entry) => {
      const entryPath = path.join(directory, entry.name);
      if (entry.isDirectory()) return findWebmFiles(entryPath);
      return entry.isFile() && entry.name.toLowerCase().endsWith(".webm")
        ? [entryPath]
        : [];
    }),
  );
  return files.flat();
}

let conversionFailed = false;
try {
  const videoFiles = await findWebmFiles(resultsDirectory);
  if (videoFiles.length === 0) {
    console.error(`No Playwright WebM recordings were found in ${resultsDirectory}.`);
    conversionFailed = true;
  } else {
    await mkdir(mp4Directory, { recursive: true });
    const ffmpeg = process.env.FFMPEG_PATH || "ffmpeg";
    for (const inputPath of videoFiles) {
      const relativePath = path.relative(resultsDirectory, inputPath);
      const outputPath = path.join(
        mp4Directory,
        relativePath.replace(/\.webm$/i, ".mp4"),
      );
      await mkdir(path.dirname(outputPath), { recursive: true });
      const conversion = spawnSync(
        ffmpeg,
        [
          "-hide_banner",
          "-loglevel",
          "error",
          "-y",
          "-i",
          inputPath,
          "-c:v",
          "libx264",
          "-preset",
          "slow",
          "-crf",
          "18",
          "-profile:v",
          "high",
          "-pix_fmt",
          "yuv420p",
          "-c:a",
          "aac",
          "-b:a",
          "192k",
          "-movflags",
          "+faststart",
          outputPath,
        ],
        { stdio: "inherit" },
      );
      if (conversion.error) {
        console.error(
          `Unable to run FFmpeg. Install it or set FFMPEG_PATH. ${conversion.error.message}`,
        );
        conversionFailed = true;
        break;
      }
      if (conversion.status !== 0) {
        console.error(`FFmpeg failed to convert ${inputPath}.`);
        conversionFailed = true;
        break;
      }
      console.log(`Created ${outputPath}`);
    }
  }
} catch (error) {
  console.error(
    error instanceof Error ? error.message : "Unable to convert Playwright videos.",
  );
  conversionFailed = true;
}

process.exitCode =
  testResult.status && testResult.status !== 0
    ? testResult.status
    : testResult.error || conversionFailed
      ? 1
      : 0;
