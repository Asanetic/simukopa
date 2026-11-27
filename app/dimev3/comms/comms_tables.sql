-- Log tables used by api/dimev3/commscontrol (SMS and call history).
CREATE TABLE IF NOT EXISTS `smart_messages` (
  `primkey` int(11) NOT NULL AUTO_INCREMENT PRIMARY KEY,
  `record_id` varchar(100) NOT NULL,
  `message_number` varchar(500), `related_record_id` varchar(500), `recipient_name` varchar(500),
  `recipient_phone` varchar(50), `recipient_email` varchar(255), `message_channel` varchar(500),
  `message_subject` varchar(500), `message_content` longtext, `message_status` varchar(500),
  `delivery_status` varchar(500), `request_source` varchar(500), `request_id` varchar(500), `sent_by` varchar(500),
  `scheduled_for` datetime, `sent_on` datetime, `delivered_on` datetime, `read_on` datetime, `failed_on` datetime,
  `failure_reason` longtext, `created_on` datetime,
  `created_at` datetime DEFAULT CURRENT_TIMESTAMP, `updated_at` datetime DEFAULT CURRENT_TIMESTAMP,
  `hive_site_id` varchar(100), `hive_site_name` varchar(255)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS `smart_calls` (
  `primkey` int(11) NOT NULL AUTO_INCREMENT PRIMARY KEY,
  `record_id` varchar(100) NOT NULL,
  `call_number` varchar(100), `related_record_id` varchar(100), `recipient_name` varchar(255), `recipient_phone` varchar(50),
  `call_channel` varchar(20) DEFAULT 'phone', `call_status` varchar(20) DEFAULT 'initiated', `call_outcome` varchar(20),
  `call_notes` text, `duration_seconds` int(11) DEFAULT 0, `request_source` varchar(100), `initiated_by` varchar(255),
  `initiated_on` datetime, `completed_on` datetime, `created_on` date,
  `created_at` datetime DEFAULT CURRENT_TIMESTAMP, `updated_at` datetime DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `hive_site_id` varchar(100), `hive_site_name` varchar(255)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
