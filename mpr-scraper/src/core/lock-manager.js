import { writeFile, unlink, readFile } from "fs/promises";
import { existsSync } from "fs";

/**
 * Lock Manager - Prevents multiple scrapers from re-authenticating simultaneously
 * Uses file-based locking to coordinate authentication across processes
 */
class LockManager {
  constructor(logger, lockFile = ".auth-lock") {
    this.logger = logger;
    this.lockFile = lockFile;
    this.maxLockAge = 60000; // 60 seconds - prevent stale locks
    this.maxWaitTime = 90000; // 90 seconds - max time to wait for lock
  }

  /**
   * Try to acquire authentication lock
   * Returns true if lock acquired, false if another process has it
   */
  async acquireLock(processId) {
    try {
      // Check if lock file exists
      if (existsSync(this.lockFile)) {
        const lockData = await this.readLockFile();

        // Check if lock is stale
        const lockAge = Date.now() - lockData.timestamp;
        if (lockAge > this.maxLockAge) {
          await this.logger.warn(
            `🔓 Stale lock detected (${Math.floor(
              lockAge / 1000
            )}s old), removing...`
          );
          await this.releaseLock(lockData.processId);
        } else {
          // Lock is held by another process
          await this.logger.log(
            `🔒 Authentication lock held by ${lockData.processId}, waiting...`
          );
          return false;
        }
      }

      // Create lock file
      const lockData = {
        processId,
        timestamp: Date.now(),
        scraperName: processId,
      };

      await writeFile(this.lockFile, JSON.stringify(lockData, null, 2));
      await this.logger.log(`✓ Authentication lock acquired by ${processId}`);
      return true;
    } catch (error) {
      await this.logger.warn(`Failed to acquire lock: ${error.message}`);
      return false;
    }
  }

  /**
   * Wait for authentication lock with timeout
   */
  async waitForLock(processId) {
    const startTime = Date.now();
    const checkInterval = 2000; // Check every 2 seconds

    while (Date.now() - startTime < this.maxWaitTime) {
      if (await this.acquireLock(processId)) {
        return true;
      }

      // Wait before checking again
      await new Promise((resolve) => setTimeout(resolve, checkInterval));

      // Check if lock file still exists
      if (!existsSync(this.lockFile)) {
        // Lock was released, try to acquire it
        if (await this.acquireLock(processId)) {
          return true;
        }
      }
    }

    // Timeout - force acquire lock
    await this.logger.warn(
      `⚠️  Lock wait timeout after ${
        this.maxWaitTime / 1000
      }s, force acquiring...`
    );
    await this.forceAcquireLock(processId);
    return true;
  }

  /**
   * Force acquire lock (remove stale lock)
   */
  async forceAcquireLock(processId) {
    try {
      if (existsSync(this.lockFile)) {
        await unlink(this.lockFile);
      }

      const lockData = {
        processId,
        timestamp: Date.now(),
        scraperName: processId,
        forced: true,
      };

      await writeFile(this.lockFile, JSON.stringify(lockData, null, 2));
      await this.logger.log(`✓ Lock force acquired by ${processId}`);
    } catch (error) {
      await this.logger.error(`Failed to force acquire lock: ${error.message}`);
    }
  }

  /**
   * Release authentication lock
   */
  async releaseLock(processId) {
    try {
      if (existsSync(this.lockFile)) {
        const lockData = await this.readLockFile();

        // Only release if we own the lock
        if (lockData.processId === processId) {
          await unlink(this.lockFile);
          await this.logger.log(
            `✓ Authentication lock released by ${processId}`
          );
          return true;
        } else {
          await this.logger.warn(
            `Cannot release lock owned by ${lockData.processId}`
          );
          return false;
        }
      }
    } catch (error) {
      await this.logger.warn(`Failed to release lock: ${error.message}`);
      return false;
    }
    return false;
  }

  /**
   * Read lock file data
   */
  async readLockFile() {
    try {
      const data = await readFile(this.lockFile, "utf-8");
      return JSON.parse(data);
    } catch (error) {
      return null;
    }
  }

  /**
   * Check if lock is currently held
   */
  async isLocked() {
    if (!existsSync(this.lockFile)) {
      return false;
    }

    const lockData = await this.readLockFile();
    if (!lockData) {
      return false;
    }

    // Check if lock is stale
    const lockAge = Date.now() - lockData.timestamp;
    return lockAge <= this.maxLockAge;
  }
}

export default LockManager;
