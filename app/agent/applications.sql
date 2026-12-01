-- Device applications get their own table. Back up, then run once, after agent_portal.sql.
CREATE TABLE `device_applications` LIKE `devices_allocations`;

-- move applications still awaiting a decision out of Issued Devices
INSERT INTO `device_applications` SELECT * FROM `devices_allocations` WHERE `review_status` IN ('Pending', 'Rejected');
DELETE FROM `devices_allocations` WHERE `review_status` IN ('Pending', 'Rejected');
