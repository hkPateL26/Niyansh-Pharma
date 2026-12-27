const { getPool } = require('./db');

let schemaPromise = null;
let schemaReady = false;

const TABLE_DDLS = [
  `CREATE TABLE IF NOT EXISTS \`products\` (
    \`_id\` VARCHAR(64) NOT NULL,
    \`name\` TEXT NULL,
    \`slug\` VARCHAR(255) NULL,
    \`company\` VARCHAR(255) NULL,
    \`brand\` VARCHAR(255) NULL,
    \`category\` VARCHAR(255) NULL,
    \`form\` VARCHAR(255) NULL,
    \`packing\` VARCHAR(255) NULL,
    \`price\` DOUBLE NULL,
    \`mrp\` DOUBLE NULL,
    \`inStock\` TINYINT(1) NULL,
    \`stockQuantity\` BIGINT NULL,
    \`sku\` VARCHAR(255) NULL,
    \`imageUrl\` LONGTEXT NULL,
    \`images\` LONGTEXT NULL,
    \`qualitySpecs\` LONGTEXT NULL,
    \`description\` LONGTEXT NULL,
    \`featured\` TINYINT(1) NULL,
    \`isActive\` TINYINT(1) NULL,
    \`isOurProduct\` TINYINT(1) NULL,
    \`verificationStatus\` VARCHAR(64) NULL,
    \`strength\` VARCHAR(128) NULL,
    \`therapeuticCategory\` VARCHAR(255) NULL,
    \`uses\` LONGTEXT NULL,
    \`keyFeatures\` LONGTEXT NULL,
    \`variants\` LONGTEXT NULL,
    \`packagingInfo\` TEXT NULL,
    \`storageInstructions\` TEXT NULL,
    \`warnings\` LONGTEXT NULL,
    \`prescriptionRequired\` TINYINT(1) NULL,
    \`scheduleCategory\` VARCHAR(64) NULL,
    \`seoTitle\` VARCHAR(255) NULL,
    \`seoDescription\` TEXT NULL,
    \`extractedOcrText\` LONGTEXT NULL,
    \`imageHashes\` LONGTEXT NULL,
    \`aiVerification\` LONGTEXT NULL,
    \`manufacturer\` VARCHAR(255) NULL,
    \`companyId\` VARCHAR(64) NULL,
    \`gstRate\` DOUBLE NULL,
    \`discount\` DOUBLE NULL,
    \`scheme\` VARCHAR(255) NULL,
    \`customFields\` LONGTEXT NULL,
    \`createdAt\` VARCHAR(64) NULL,
    \`updatedAt\` VARCHAR(64) NULL,
    PRIMARY KEY (\`_id\`),
    KEY \`idx_products_slug\` (\`slug\`(120)),
    KEY \`idx_products_sku\` (\`sku\`(120)),
    KEY \`idx_products_company\` (\`company\`(120)),
    KEY \`idx_products_category\` (\`category\`(120))
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS \`companies\` (
    \`_id\` VARCHAR(64) NOT NULL,
    \`name\` VARCHAR(255) NULL,
    \`slug\` VARCHAR(255) NULL,
    \`logoUrl\` LONGTEXT NULL,
    \`coverImageUrl\` LONGTEXT NULL,
    \`category\` VARCHAR(255) NULL,
    \`description\` LONGTEXT NULL,
    \`location\` VARCHAR(255) NULL,
    \`websiteUrl\` TEXT NULL,
    \`isVerified\` TINYINT(1) NULL,
    \`isPublished\` TINYINT(1) NULL,
    \`orderPriority\` BIGINT NULL,
    \`specialties\` LONGTEXT NULL,
    \`rawHeaders\` LONGTEXT NULL,
    \`createdAt\` VARCHAR(64) NULL,
    \`updatedAt\` VARCHAR(64) NULL,
    PRIMARY KEY (\`_id\`),
    KEY \`idx_companies_name\` (\`name\`(120)),
    KEY \`idx_companies_slug\` (\`slug\`(120))
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS \`users\` (
    \`_id\` VARCHAR(64) NOT NULL,
    \`name\` VARCHAR(255) NULL,
    \`email\` VARCHAR(255) NULL,
    \`password\` VARCHAR(255) NULL,
    \`plainPassword\` VARCHAR(255) NULL,
    \`companyName\` VARCHAR(255) NULL,
    \`shopName\` VARCHAR(255) NULL,
    \`role\` VARCHAR(64) NULL,
    \`phone\` VARCHAR(64) NULL,
    \`gstin\` VARCHAR(64) NULL,
    \`pan\` VARCHAR(64) NULL,
    \`drugLicense1\` VARCHAR(255) NULL,
    \`drugLicense2\` VARCHAR(255) NULL,
    \`dlNumber1\` VARCHAR(255) NULL,
    \`dlNumber2\` VARCHAR(255) NULL,
    \`address\` TEXT NULL,
    \`city\` VARCHAR(128) NULL,
    \`state\` VARCHAR(128) NULL,
    \`pincode\` VARCHAR(32) NULL,
    \`avatar\` LONGTEXT NULL,
    \`documents\` LONGTEXT NULL,
    \`isActive\` TINYINT(1) NULL,
    \`isApproved\` TINYINT(1) NULL,
    \`status\` VARCHAR(64) NULL,
    \`rejectionReason\` TEXT NULL,
    \`creditLimit\` DOUBLE NULL,
    \`billingHold\` TINYINT(1) NULL,
    \`billingHoldReason\` TEXT NULL,
    \`fcmTokens\` LONGTEXT NULL,
    \`permissions\` LONGTEXT NULL,
    \`resetOtp\` VARCHAR(32) NULL,
    \`resetOtpExpires\` VARCHAR(64) NULL,
    \`createdAt\` VARCHAR(64) NULL,
    \`updatedAt\` VARCHAR(64) NULL,
    PRIMARY KEY (\`_id\`),
    KEY \`idx_users_email\` (\`email\`(120)),
    KEY \`idx_users_phone\` (\`phone\`)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS \`orders\` (
    \`_id\` VARCHAR(64) NOT NULL,
    \`orderNumber\` VARCHAR(128) NULL,
    \`trackingId\` VARCHAR(128) NULL,
    \`userId\` VARCHAR(64) NULL,
    \`user\` VARCHAR(64) NULL,
    \`retailerMobile\` VARCHAR(64) NULL,
    \`shopName\` VARCHAR(255) NULL,
    \`email\` VARCHAR(255) NULL,
    \`gstin\` VARCHAR(64) NULL,
    \`phone\` VARCHAR(64) NULL,
    \`address\` TEXT NULL,
    \`items\` LONGTEXT NULL,
    \`totalAmount\` DOUBLE NULL,
    \`subTotal\` DOUBLE NULL,
    \`gstAmount\` DOUBLE NULL,
    \`discountAmount\` DOUBLE NULL,
    \`paymentMethod\` VARCHAR(64) NULL,
    \`paymentRef\` VARCHAR(128) NULL,
    \`paymentStatus\` VARCHAR(64) NULL,
    \`paymentVerificationStatus\` VARCHAR(64) NULL,
    \`utrNumber\` VARCHAR(128) NULL,
    \`paymentProofUrl\` LONGTEXT NULL,
    \`chequeDetails\` LONGTEXT NULL,
    \`status\` VARCHAR(64) NULL,
    \`notes\` TEXT NULL,
    \`dispatchDetails\` LONGTEXT NULL,
    \`courierName\` VARCHAR(255) NULL,
    \`lrNumber\` VARCHAR(255) NULL,
    \`estimatedDelivery\` VARCHAR(64) NULL,
    \`dispatchedAt\` VARCHAR(64) NULL,
    \`deliveredAt\` VARCHAR(64) NULL,
    \`cancelledBy\` VARCHAR(64) NULL,
    \`cancelledByName\` VARCHAR(255) NULL,
    \`cancelledAt\` VARCHAR(64) NULL,
    \`cancellationReason\` TEXT NULL,
    \`createdAt\` VARCHAR(64) NULL,
    \`updatedAt\` VARCHAR(64) NULL,
    PRIMARY KEY (\`_id\`),
    KEY \`idx_orders_mobile\` (\`retailerMobile\`),
    KEY \`idx_orders_status\` (\`status\`)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS \`ledgers\` (
    \`_id\` VARCHAR(64) NOT NULL,
    \`retailerMobile\` VARCHAR(64) NULL,
    \`shopName\` VARCHAR(255) NULL,
    \`email\` VARCHAR(255) NULL,
    \`gstin\` VARCHAR(64) NULL,
    \`userId\` VARCHAR(64) NULL,
    \`totalBilled\` DOUBLE NULL,
    \`totalPaid\` DOUBLE NULL,
    \`outstandingBalance\` DOUBLE NULL,
    \`creditLimit\` DOUBLE NULL,
    \`billingHold\` TINYINT(1) NULL,
    \`billingHoldReason\` TEXT NULL,
    \`invoices\` LONGTEXT NULL,
    \`payments\` LONGTEXT NULL,
    \`pendingPayments\` LONGTEXT NULL,
    \`createdAt\` VARCHAR(64) NULL,
    \`updatedAt\` VARCHAR(64) NULL,
    PRIMARY KEY (\`_id\`),
    KEY \`idx_ledgers_mobile\` (\`retailerMobile\`)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS \`newsupdates\` (
    \`_id\` VARCHAR(64) NOT NULL,
    \`title\` TEXT NULL,
    \`content\` LONGTEXT NULL,
    \`category\` VARCHAR(128) NULL,
    \`company\` VARCHAR(255) NULL,
    \`imageUrl\` LONGTEXT NULL,
    \`isTickerActive\` TINYINT(1) NULL,
    \`priority\` BIGINT NULL,
    \`expiryDate\` VARCHAR(64) NULL,
    \`createdAt\` VARCHAR(64) NULL,
    \`updatedAt\` VARCHAR(64) NULL,
    PRIMARY KEY (\`_id\`)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS \`enquiries\` (
    \`_id\` VARCHAR(64) NOT NULL,
    \`name\` VARCHAR(255) NULL,
    \`companyName\` VARCHAR(255) NULL,
    \`email\` VARCHAR(255) NULL,
    \`phone\` VARCHAR(64) NULL,
    \`subject\` VARCHAR(255) NULL,
    \`message\` LONGTEXT NULL,
    \`type\` VARCHAR(64) NULL,
    \`status\` VARCHAR(64) NULL,
    \`notes\` LONGTEXT NULL,
    \`reply\` LONGTEXT NULL,
    \`createdAt\` VARCHAR(64) NULL,
    \`updatedAt\` VARCHAR(64) NULL,
    PRIMARY KEY (\`_id\`)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS \`careers\` (
    \`_id\` VARCHAR(64) NOT NULL,
    \`name\` VARCHAR(255) NULL,
    \`email\` VARCHAR(255) NULL,
    \`phone\` VARCHAR(64) NULL,
    \`position\` VARCHAR(255) NULL,
    \`experience\` VARCHAR(255) NULL,
    \`coverLetter\` LONGTEXT NULL,
    \`resumePath\` LONGTEXT NULL,
    \`status\` VARCHAR(64) NULL,
    \`notes\` LONGTEXT NULL,
    \`createdAt\` VARCHAR(64) NULL,
    \`updatedAt\` VARCHAR(64) NULL,
    PRIMARY KEY (\`_id\`)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS \`sitesettings\` (
    \`_id\` VARCHAR(64) NOT NULL,
    \`key\` VARCHAR(128) NULL,
    \`value\` LONGTEXT NULL,
    \`data\` LONGTEXT NULL,
    \`updatedBy\` VARCHAR(255) NULL,
    \`createdAt\` VARCHAR(64) NULL,
    \`updatedAt\` VARCHAR(64) NULL,
    PRIMARY KEY (\`_id\`),
    KEY \`idx_sitesettings_key\` (\`key\`)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS \`customfielddefs\` (
    \`_id\` VARCHAR(64) NOT NULL,
    \`name\` VARCHAR(255) NULL,
    \`key\` VARCHAR(128) NULL,
    \`fieldKey\` VARCHAR(128) NULL,
    \`label\` VARCHAR(255) NULL,
    \`type\` VARCHAR(64) NULL,
    \`options\` LONGTEXT NULL,
    \`required\` TINYINT(1) NULL,
    \`isActive\` TINYINT(1) NULL,
    \`order\` BIGINT NULL,
    \`orderPriority\` BIGINT NULL,
    \`createdAt\` VARCHAR(64) NULL,
    \`updatedAt\` VARCHAR(64) NULL,
    PRIMARY KEY (\`_id\`)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS \`auditlogs\` (
    \`_id\` VARCHAR(64) NOT NULL,
    \`action\` VARCHAR(255) NULL,
    \`category\` VARCHAR(128) NULL,
    \`entity\` VARCHAR(128) NULL,
    \`entityId\` VARCHAR(128) NULL,
    \`userId\` VARCHAR(64) NULL,
    \`userEmail\` VARCHAR(255) NULL,
    \`userName\` VARCHAR(255) NULL,
    \`userRole\` VARCHAR(64) NULL,
    \`details\` LONGTEXT NULL,
    \`metadata\` LONGTEXT NULL,
    \`ipAddress\` VARCHAR(128) NULL,
    \`device\` VARCHAR(255) NULL,
    \`timestamp\` VARCHAR(64) NULL,
    \`createdAt\` VARCHAR(64) NULL,
    \`updatedAt\` VARCHAR(64) NULL,
    PRIMARY KEY (\`_id\`)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS \`chatsessions\` (
    \`_id\` VARCHAR(64) NOT NULL,
    \`sessionId\` VARCHAR(128) NULL,
    \`userId\` VARCHAR(64) NULL,
    \`language\` VARCHAR(32) NULL,
    \`messages\` LONGTEXT NULL,
    \`metadata\` LONGTEXT NULL,
    \`lastActiveAt\` VARCHAR(64) NULL,
    \`createdAt\` VARCHAR(64) NULL,
    \`updatedAt\` VARCHAR(64) NULL,
    PRIMARY KEY (\`_id\`)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS \`visitorlogs\` (
    \`_id\` VARCHAR(64) NOT NULL,
    \`ip\` VARCHAR(128) NULL,
    \`userAgent\` TEXT NULL,
    \`path\` VARCHAR(512) NULL,
    \`referrer\` TEXT NULL,
    \`country\` VARCHAR(64) NULL,
    \`city\` VARCHAR(128) NULL,
    \`userId\` VARCHAR(64) NULL,
    \`sessionId\` VARCHAR(128) NULL,
    \`timestamp\` VARCHAR(64) NULL,
    \`createdAt\` VARCHAR(64) NULL,
    \`updatedAt\` VARCHAR(64) NULL,
    PRIMARY KEY (\`_id\`)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS \`synclogs\` (
    \`_id\` VARCHAR(64) NOT NULL,
    \`data\` LONGTEXT NULL,
    PRIMARY KEY (\`_id\`)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS \`aiquerylogs\` (
    \`_id\` VARCHAR(64) NOT NULL,
    \`query\` VARCHAR(512) NULL,
    \`detectedLanguage\` VARCHAR(32) NULL,
    \`isPharma\` TINYINT(1) NULL,
    \`matchedCount\` BIGINT NULL,
    \`usedFallback\` TINYINT(1) NULL,
    \`userId\` VARCHAR(64) NULL,
    \`createdAt\` VARCHAR(64) NULL,
    \`updatedAt\` VARCHAR(64) NULL,
    PRIMARY KEY (\`_id\`),
    KEY \`idx_aiquerylogs_created\` (\`createdAt\`)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`
];

async function ensureSchema() {
  if (schemaReady) return;
  if (schemaPromise) return schemaPromise;

  schemaPromise = (async () => {
    try {
      const pool = getPool();
      for (const ddl of TABLE_DDLS) {
        await pool.query(ddl);
      }
      // Safe column & index migration for existing products table
      try {
        const [slugCols] = await pool.query("SHOW COLUMNS FROM `products` LIKE 'slug'");
        if (!slugCols || slugCols.length === 0) {
          await pool.query('ALTER TABLE `products` ADD COLUMN `slug` VARCHAR(255) NULL AFTER `name`');
        }
        const [slugIdx] = await pool.query("SHOW INDEX FROM `products` WHERE Key_name = 'idx_products_slug'");
        if (!slugIdx || slugIdx.length === 0) {
          await pool.query('ALTER TABLE `products` ADD KEY `idx_products_slug` (`slug`(120))');
        }
      } catch (migErr) {
        console.warn('Products slug migration notice:', migErr.message);
      }
      // Safe idempotent column migration for FCM push tokens on existing users table
      try {
        const [fcmCols] = await pool.query("SHOW COLUMNS FROM `users` LIKE 'fcmTokens'");
        if (!fcmCols || fcmCols.length === 0) {
          await pool.query('ALTER TABLE `users` ADD COLUMN `fcmTokens` LONGTEXT NULL AFTER `billingHoldReason`');
        }
      } catch (fcmMigErr) {
        console.warn('Users fcmTokens migration notice:', fcmMigErr.message);
      }
      schemaReady = true;
    } catch (err) {
      schemaPromise = null;
      throw err;
    }
  })();

  return schemaPromise;
}

module.exports = { ensureSchema };
