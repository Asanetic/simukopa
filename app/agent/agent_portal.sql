-- Agent portal database changes. Run once in phpMyAdmin (select the database, then the SQL tab).
-- Back up the database first. Safe on MySQL 5.6+ and MariaDB.
-- "Duplicate column name" means that change is already there.

CREATE TABLE IF NOT EXISTS `agents` (
  `primkey` int(255) NOT NULL AUTO_INCREMENT,
  `record_id` varchar(500) NOT NULL,
  `name` varchar(500) NOT NULL,
  `email` varchar(500) NOT NULL,
  `tel` varchar(500) NOT NULL,
  `login_password` varchar(500) NOT NULL,
  `ref_id` varchar(500) NOT NULL,
  `regdate` datetime NOT NULL,
  `user_no` varchar(500) NOT NULL,
  `user_pic` varchar(500) NOT NULL,
  `user_gender` varchar(500) NOT NULL,
  `last_seen` varchar(500) NOT NULL,
  `about` longtext NOT NULL,
  `hive_site_id` varchar(500) NOT NULL,
  `hive_site_name` varchar(500) NOT NULL,
  `auth_token` varchar(500) NOT NULL,
  `token_status` varchar(500) NOT NULL,
  `token_expiring_in` varchar(500) NOT NULL,
  `project_id` varchar(500) NOT NULL,
  `project_name` varchar(500) NOT NULL,
  `user_role` varchar(500) NOT NULL,
  `account_status` varchar(500) NOT NULL,
  `company_id` varchar(500) NOT NULL,
  `company_name` varchar(500) NOT NULL,
  `clusters` longtext NOT NULL,
  `regions` longtext NOT NULL,
  `payment_account` varchar(50) DEFAULT NULL,
  PRIMARY KEY (`primkey`)
) ENGINE=InnoDB DEFAULT CHARSET=latin1;

ALTER TABLE `devices_allocations`
  ADD COLUMN `allocated_by` varchar(100) NULL,
  ADD COLUMN `box_photo` varchar(500) NULL,
  ADD COLUMN `customer_photo` varchar(500) NULL;

ALTER TABLE `clients`
  ADD COLUMN `id_front` varchar(500) NULL,
  ADD COLUMN `id_back` varchar(500) NULL;

ALTER TABLE `devices_allocations`
  ADD COLUMN `next_expiration_date` date NULL;

ALTER TABLE `devices_allocations`
  ADD COLUMN `review_status` varchar(20) NULL,
  ADD COLUMN `review_remark` text NULL,
  ADD COLUMN `reviewed_by` varchar(255) NULL,
  ADD COLUMN `reviewed_at` datetime NULL;

UPDATE `devices_allocations` SET `review_status` = 'Pending' WHERE COALESCE(`allocated_by`, '') <> '';
