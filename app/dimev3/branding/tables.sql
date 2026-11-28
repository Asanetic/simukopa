-- Business profile (one row per site) and the log of outgoing calls (Dime, SMS).
CREATE TABLE IF NOT EXISTS `companies` (
  `primkey` int(11) NOT NULL AUTO_INCREMENT PRIMARY KEY,
  `company_id` varchar(100) NOT NULL,
  `company_name` varchar(255), `phone` varchar(50), `email` varchar(255), `address` varchar(500),
  `logo` mediumtext,
  `primary_color` varchar(10), `secondary_color` varchar(10),
  `hive_site_id` varchar(100) NOT NULL, `hive_site_name` varchar(255),
  `updated_at` datetime DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY `companies_site` (`hive_site_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS `system_logs` (
  `primkey` int(11) NOT NULL AUTO_INCREMENT PRIMARY KEY,
  `log_id` varchar(100) NOT NULL,
  `created_at` datetime NOT NULL,
  `category` varchar(20), `action` varchar(60), `status` varchar(20),
  `http` int(11), `url` varchar(500), `payload` text, `response` text,
  `trace` varchar(100), `user_name` varchar(255),
  `hive_site_id` varchar(100), `hive_site_name` varchar(255),
  KEY `system_logs_site` (`hive_site_id`, `primkey`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
