const B2 = require("backblaze-b2");
const fs = require("fs");
const path = require("path");

/**
 * Initialize and authorize B2 client
 * @param {Object} config - B2 configuration object
 * @param {string} config.applicationKeyId - B2 application key ID
 * @param {string} config.applicationKey - B2 application key
 * @returns {Promise<B2>} Authorized B2 client
 */
async function initializeB2Client(config) {
  try {
    const b2 = new B2({
      applicationKeyId: config.applicationKeyId,
      applicationKey: config.applicationKey,
    });

    console.log("🔐 Authorizing with Backblaze B2...");
    await b2.authorize();
    console.log("✅ B2 authorization successful");

    return b2;
  } catch (error) {
    console.error("❌ Failed to authorize B2:", error.message);
    throw error;
  }
}

/**
 * Upload a single file to B2 bucket
 * @param {B2} b2 - Authorized B2 client
 * @param {string} bucketId - B2 bucket ID
 * @param {string} filePath - Local file path
 * @param {string} b2FileName - Destination filename in B2 (with path)
 * @returns {Promise<Object>} Upload response
 */
async function uploadFileToB2(b2, bucketId, filePath, b2FileName) {
  try {
    const fileData = fs.readFileSync(filePath);
    const fileSize = fs.statSync(filePath).size;

    console.log(`   📤 Uploading: ${b2FileName} (${formatBytes(fileSize)})`);

    // Get upload URL
    const uploadUrlResponse = await b2.getUploadUrl({
      bucketId: bucketId,
    });

    // Upload the file
    const response = await b2.uploadFile({
      uploadUrl: uploadUrlResponse.data.uploadUrl,
      uploadAuthToken: uploadUrlResponse.data.authorizationToken,
      fileName: b2FileName,
      data: fileData,
    });

    console.log(`   ✅ Uploaded successfully`);
    return response.data;
  } catch (error) {
    console.error(`   ❌ Failed to upload ${b2FileName}:`, error.message);
    throw error;
  }
}

/**
 * Get all files in a folder recursively
 * @param {string} folderPath - Path to folder
 * @returns {Array<string>} Array of file paths
 */
function getAllFilesInFolder(folderPath) {
  const files = [];

  function traverse(currentPath) {
    const items = fs.readdirSync(currentPath);

    for (const item of items) {
      const itemPath = path.join(currentPath, item);
      const stat = fs.statSync(itemPath);

      if (stat.isDirectory()) {
        traverse(itemPath);
      } else {
        files.push(itemPath);
      }
    }
  }

  traverse(folderPath);
  return files;
}

/**
 * Upload an entire folder to B2 bucket
 * @param {Object} config - B2 configuration object
 * @param {string} config.applicationKeyId - B2 application key ID
 * @param {string} config.applicationKey - B2 application key
 * @param {string} config.bucketId - B2 bucket ID
 * @param {string} config.bucketName - B2 bucket name (for display)
 * @param {string} localFolderPath - Local folder path to upload
 * @param {string} b2FolderPrefix - Prefix for files in B2 (e.g., "2025/11/02/1m/summary/")
 * @returns {Promise<Object>} Upload summary
 */
async function uploadFolderToB2(config, localFolderPath, b2FolderPrefix = "") {
  console.log("\n📦 Starting B2 upload process...");
  console.log(`   Local folder: ${localFolderPath}`);
  console.log(`   B2 bucket: ${config.bucketName}`);
  console.log(`   B2 prefix: ${b2FolderPrefix || "(root)"}`);

  try {
    // Check if folder exists
    if (!fs.existsSync(localFolderPath)) {
      throw new Error(`Folder not found: ${localFolderPath}`);
    }

    // Initialize B2 client
    const b2 = await initializeB2Client(config);

    // Get all files in the folder
    const files = getAllFilesInFolder(localFolderPath);
    console.log(`\n📁 Found ${files.length} file(s) to upload`);

    if (files.length === 0) {
      console.log("⚠️  No files to upload");
      return { success: true, uploadedFiles: 0, files: [] };
    }

    // Upload each file
    const uploadedFiles = [];
    let successCount = 0;
    let failCount = 0;

    for (const filePath of files) {
      try {
        // Get the filename from the path
        const fileName = path.basename(filePath);
        const fileExt = path.extname(fileName).toLowerCase();

        // Determine subfolder based on file extension
        let subfolder = "";
        if (fileExt === ".json") {
          subfolder = "json/";
        } else if (fileExt === ".pdf") {
          subfolder = "pdf/";
        } else if (fileExt === ".html" || fileExt === ".htm") {
          subfolder = "html/";
        }

        // Construct B2 path: prefix + subfolder + filename
        const b2FileName = b2FolderPrefix + subfolder + fileName;

        const result = await uploadFileToB2(
          b2,
          config.bucketId,
          filePath,
          b2FileName
        );

        uploadedFiles.push({
          localPath: filePath,
          b2Path: b2FileName,
          fileId: result.fileId,
          size: result.contentLength,
        });

        successCount++;
      } catch (error) {
        failCount++;
        console.error(`   ⚠️  Skipping file due to error`);
      }
    }

    // Print summary
    console.log("\n" + "=".repeat(50));
    console.log("📊 Upload Summary:");
    console.log(`   ✅ Successful: ${successCount}`);
    if (failCount > 0) {
      console.log(`   ❌ Failed: ${failCount}`);
    }
    console.log(`   📦 Total: ${files.length}`);
    console.log("=".repeat(50) + "\n");

    return {
      success: true,
      uploadedFiles: successCount,
      failedFiles: failCount,
      total: files.length,
      files: uploadedFiles,
    };
  } catch (error) {
    console.error("\n❌ B2 upload failed:", error.message);
    return {
      success: false,
      error: error.message,
      uploadedFiles: 0,
      failedFiles: 0,
      total: 0,
      files: [],
    };
  }
}

/**
 * Format bytes to human-readable string
 * @param {number} bytes - Number of bytes
 * @returns {string} Formatted string (e.g., "1.23 MB")
 */
function formatBytes(bytes) {
  if (bytes === 0) return "0 Bytes";

  const k = 1024;
  const sizes = ["Bytes", "KB", "MB", "GB"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));

  return Math.round((bytes / Math.pow(k, i)) * 100) / 100 + " " + sizes[i];
}

module.exports = {
  initializeB2Client,
  uploadFileToB2,
  uploadFolderToB2,
  getAllFilesInFolder,
};
