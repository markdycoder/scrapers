import { readFile } from "fs/promises";
import Config from "../config/config.js";
import Logger from "../core/logger.js";
import B2Storage from "./b2-storage.js";

async function main() {
  const filesArg = process.argv[2];
  if (!filesArg) {
    return;
  }

  const files = JSON.parse(filesArg);
  const config = new Config();
  const logger = new Logger("b2-upload.log");
  const b2Storage = new B2Storage(config, logger);

  if (!b2Storage.isEnabled() || files.length === 0) {
    return;
  }

  await Promise.allSettled(
    files.map(async ({ path, contentType }) => {
      const content = await readFile(path);
      return b2Storage.upload(path, content, contentType);
    }),
  );
}

main().catch(async (error) => {
  const logger = new Logger("b2-upload.log");
  await logger.warn(`B2 upload worker failed: ${error.message}`);
  process.exit(1);
});
