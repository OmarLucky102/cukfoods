/*M!999999\- enable the sandbox mode */ 
-- MariaDB dump 10.20-13.1.2-MariaDB, for Linux (x86_64)
--
-- Host: localhost    Database: cukfoods
-- ------------------------------------------------------
-- Server version	13.1.2-MariaDB

SET @OLD_CHARACTER_SET_CLIENT=@@CHARACTER_SET_CLIENT;
SET @OLD_CHARACTER_SET_RESULTS=@@CHARACTER_SET_RESULTS;
SET @OLD_COLLATION_CONNECTION=@@COLLATION_CONNECTION;
SET NAMES utf8mb4;
SET @OLD_TIME_ZONE=@@TIME_ZONE;
SET TIME_ZONE='+00:00';
SET @OLD_UNIQUE_CHECKS=@@UNIQUE_CHECKS, UNIQUE_CHECKS=0;
SET @OLD_FOREIGN_KEY_CHECKS=@@FOREIGN_KEY_CHECKS, FOREIGN_KEY_CHECKS=0;
SET @OLD_SQL_MODE=@@SQL_MODE, SQL_MODE='NO_AUTO_VALUE_ON_ZERO';
/*M!100616 SET @OLD_NOTE_VERBOSITY=@@NOTE_VERBOSITY, NOTE_VERBOSITY=0 */;

--
-- Table structure for table `order_items`
--

DROP TABLE IF EXISTS `order_items`;
SET @saved_cs_client     = @@character_set_client;
SET character_set_client = utf8mb4;
CREATE TABLE `order_items` (
  `id` char(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  `order_id` char(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  `product_id` varchar(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  `product_name` varchar(160) NOT NULL,
  `unit_price_minor` int(10) unsigned NOT NULL,
  `quantity` smallint(5) unsigned NOT NULL,
  `line_total_minor` int(10) unsigned NOT NULL,
  `currency` char(3) CHARACTER SET ascii COLLATE ascii_bin NOT NULL DEFAULT 'EGP',
  `created_at` datetime(3) NOT NULL DEFAULT current_timestamp(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_order_items_order_product` (`order_id`,`product_id`),
  KEY `idx_order_items_product_id` (`product_id`),
  CONSTRAINT `fk_order_items_order` FOREIGN KEY (`order_id`) REFERENCES `orders` (`id`) ON DELETE CASCADE,
  CONSTRAINT `chk_order_items_currency` CHECK (`currency` = 'EGP'),
  CONSTRAINT `chk_order_items_quantity` CHECK (`quantity` between 1 and 99),
  CONSTRAINT `chk_order_items_totals` CHECK (`unit_price_minor` > 0 and `line_total_minor` = `unit_price_minor` * `quantity`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
SET character_set_client = @saved_cs_client;

--
-- Dumping data for table `order_items`
--

SET @OLD_AUTOCOMMIT=@@AUTOCOMMIT, @@AUTOCOMMIT=0;
LOCK TABLES `order_items` WRITE;
ALTER TABLE `order_items` DISABLE KEYS;
INSERT INTO `order_items` VALUES
('05ab295e-64a1-4552-a77c-099219fd9dea','3d88e314-6482-4884-8b7b-6ceb8c499cf7','chicken-wings','أجنحة دجاج',22500,1,22500,'EGP','2026-12-27 01:47:00.311'),
('09f1ea5f-8848-46b7-97ea-2853d408cdf4','d4ed17c4-c2ee-41b1-b0b7-12c2995db888','spicy-pane','بانيه حار',26500,1,26500,'EGP','2026-12-27 20:11:42.782'),
('11c838c1-e879-4032-a77d-0bad8e5ba73a','0ac02cd0-8724-4872-b925-9a1adf673dd6','spicy-strips','استربس حار',24500,2,49000,'EGP','2026-12-26 01:13:18.478'),
('11ee0cc8-624e-4048-b0e7-4118f6806211','0b9dea03-502f-43e5-9b9e-91ca6cb288ef','chicken-pane','بانيه دجاج',24500,1,24500,'EGP','2026-12-27 01:44:39.628'),
('1620201a-d813-435a-8014-577748ccc327','08524484-12eb-4940-9169-46a56a4c4591','spicy-strips','استربس حار',24500,2,49000,'EGP','2026-12-27 01:59:56.872'),
('17010de2-a52c-41c3-ae4a-cbeb4a360961','287a9ee6-4736-42f2-9d5f-17dbaecf1cea','chicken-strips','استربس دجاج',22500,3,67500,'EGP','2026-12-27 01:58:29.031'),
('1ec73d2c-90b8-4a96-bb40-86afdbcc9d6e','f13cb43a-1afa-4ddd-9f0e-2aadc3d7fe0c','chicken-strips','استربس دجاج',22500,3,67500,'EGP','2026-12-27 01:56:04.944'),
('2de6ec04-a4a7-4849-abaa-1e996af726e6','dca8f202-9a74-43c6-a898-36496498437c','spicy-strips','استربس حار',24500,1,24500,'EGP','2026-12-27 01:41:37.346'),
('2e8ee5bf-08aa-4a68-87c0-4891f85a444a','a47d647e-a7c4-4ee0-a4b5-a061d9e3df14','spicy-pane','بانيه حار',26500,1,26500,'EGP','2026-12-27 01:24:52.400'),
('44a3cfe5-e07b-49b1-986b-31835b45bb24','7457b142-f248-472d-b5a3-2e453e00e5b2','chicken-pane','بانيه دجاج',24500,3,73500,'EGP','2026-12-27 18:14:26.707'),
('44d014f1-ea68-4d2f-8c73-da1d43dc0804','0ac02cd0-8724-4872-b925-9a1adf673dd6','chicken-pane','بانيه دجاج',24500,2,49000,'EGP','2026-12-26 01:13:18.477'),
('4ca41527-1f4f-482e-9f40-500c02a4b27e','0b9dea03-502f-43e5-9b9e-91ca6cb288ef','spicy-pane','بانيه حار',26500,1,26500,'EGP','2026-12-27 01:44:39.627'),
('4fb6a602-a19f-41c2-812e-b9d1d06f0061','dca8f202-9a74-43c6-a898-36496498437c','spicy-pane','بانيه حار',26500,1,26500,'EGP','2026-12-27 01:41:37.345'),
('50fdba4e-182a-482a-a3f9-74f989b4fe0e','ea91214e-9c98-4625-a9f8-81b81ac70330','chicken-pane','بانيه دجاج',24500,1,24500,'EGP','2026-12-27 01:23:29.506'),
('515f555a-40cd-4f34-ab83-9d90788aa6bb','54705ef6-de69-4570-b2dd-30432787846f','spicy-strips','استربس حار',24500,1,24500,'EGP','2026-12-27 01:41:06.033'),
('528e304d-82fa-4525-bd44-2c8c7957671b','11fff145-1ca0-48d2-82ec-28b5db3db72b','spicy-strips','استربس حار',24500,1,24500,'EGP','2026-12-27 00:48:48.409'),
('55204441-341b-4ee3-9b02-ce279d443d55','d6e70527-bfa5-43ad-be98-b0a0b745bd25','spicy-strips','استربس حار',24500,2,49000,'EGP','2026-12-27 17:52:17.055'),
('57bd62b2-db18-4ad6-a996-f14531014ce4','51873966-3572-42b8-a3fc-09a0e1394a08','spicy-strips','استربس حار',24500,2,49000,'EGP','2026-12-27 15:39:50.541'),
('6e944b31-33de-4f2a-9d4a-825c75f4df7e','ddffe2f9-9069-42ee-acc2-38492f1fe845','spicy-pane','بانيه حار',26500,1,26500,'EGP','2026-12-27 01:36:50.693'),
('70d870ec-d637-49d7-8b81-ea111b3f340e','7c4981ed-b5a1-4cc1-8246-93cc8cbecbea','chicken-strips','استربس دجاج',22500,3,67500,'EGP','2026-12-27 01:58:17.055'),
('75ddcaab-7b17-4d02-abe3-bafb26692859','11fff145-1ca0-48d2-82ec-28b5db3db72b','spicy-pane','بانيه حار',26500,1,26500,'EGP','2026-12-27 00:48:48.407'),
('7802e1fd-5503-4120-a37e-b7438c0529bd','dcd07039-3cbd-4e1b-9a95-6139733c922c','chicken-pane','Chicken Pane',24500,1,24500,'EGP','2026-12-27 01:13:26.982'),
('84b52a19-ff3f-467e-ab83-b0540c80f379','9a903c9c-c319-4b1f-bb5c-1887532c54e8','chicken-pane','بانيه دجاج',24500,1,24500,'EGP','2026-12-26 01:10:44.279'),
('911f45ce-1ee1-4a57-8fd7-8f6082c7a3b0','3360d7db-8a65-4278-bdc7-3a33ba26c3bf','spicy-pane','بانيه حار',26500,1,26500,'EGP','2026-12-27 19:49:11.731'),
('93e4fbb6-b436-48fa-9188-63ee22d0f42e','dca8f202-9a74-43c6-a898-36496498437c','chicken-pane','بانيه دجاج',24500,1,24500,'EGP','2026-12-27 01:41:37.346'),
('95641e0d-fded-4145-9662-36e2ee3d4920','0b9dea03-502f-43e5-9b9e-91ca6cb288ef','spicy-strips','استربس حار',24500,1,24500,'EGP','2026-12-27 01:44:39.629'),
('a1b29865-7483-43e8-b1ad-cdc9d168466a','11fff145-1ca0-48d2-82ec-28b5db3db72b','chicken-pane','بانيه دجاج',24500,1,24500,'EGP','2026-12-27 00:48:48.408'),
('a8b76ef2-647f-42f1-92cf-68397b3769a4','c79b7035-3c25-445b-8513-0eac8eb0ee83','spicy-pane','بانيه حار',26500,1,26500,'EGP','2026-12-27 18:34:27.596'),
('b811b20b-fb20-4401-b493-6df57e626ca5','ea91214e-9c98-4625-a9f8-81b81ac70330','spicy-pane','بانيه حار',26500,1,26500,'EGP','2026-12-27 01:23:29.505'),
('b864d69f-743a-4dbc-948b-8a3b5f03852d','bbba5b5f-b73c-4147-8585-8204f832077d','spicy-pane','بانيه حار',26500,1,26500,'EGP','2026-12-27 01:32:57.776'),
('bced3954-9313-4808-b84d-d09d2d37db90','36898be0-97fd-41e0-8fad-38451da08e69','chicken-pane','بانيه دجاج',24500,1,24500,'EGP','2026-12-27 19:24:01.906'),
('d85ca97f-ea17-4a5c-8bf9-64dac3149b14','54705ef6-de69-4570-b2dd-30432787846f','spicy-pane','بانيه حار',26500,1,26500,'EGP','2026-12-27 01:41:06.032'),
('dc2c1aee-ab3c-4b3d-96c7-113af271e0df','d71dbe8a-9bd9-4ca7-9a6b-00bd090ccc37','spicy-pane','بانيه حار',26500,1,26500,'EGP','2026-12-27 01:36:12.789'),
('f2d2a8c6-a9d3-46b3-aa8b-b2e95438326f','c37ab85f-aac6-4350-820d-feb82bec4840','spicy-strips','استربس حار',24500,2,49000,'EGP','2026-12-27 17:39:00.528'),
('f6a26320-51f8-49e7-ad59-d1ecf7ed3865','9a903c9c-c319-4b1f-bb5c-1887532c54e8','chicken-strips','استربس دجاج',22500,4,90000,'EGP','2026-12-26 01:10:44.278'),
('f73f7310-9105-4838-b9f5-011895ee1b2e','ea91214e-9c98-4625-a9f8-81b81ac70330','spicy-strips','استربس حار',24500,1,24500,'EGP','2026-12-27 01:23:29.507'),
('f80c77d3-184f-4e25-8a1e-0b6fca83923d','3094ef89-ff2a-45c0-9540-f94d58c49a91','chicken-pane','بانيه دجاج',24500,2,49000,'EGP','2026-12-27 20:57:31.874'),
('ff0eddba-bc4d-41a2-84dc-6720ceea4757','54705ef6-de69-4570-b2dd-30432787846f','chicken-pane','بانيه دجاج',24500,1,24500,'EGP','2026-12-27 01:41:06.033');
ALTER TABLE `order_items` ENABLE KEYS;
UNLOCK TABLES;
COMMIT;
SET AUTOCOMMIT=@OLD_AUTOCOMMIT;

--
-- Table structure for table `orders`
--

DROP TABLE IF EXISTS `orders`;
SET @saved_cs_client     = @@character_set_client;
SET character_set_client = utf8mb4;
CREATE TABLE `orders` (
  `id` char(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  `order_number` varchar(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  `idempotency_key` varchar(100) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  `status` enum('pending_payment','paid','cancelled','expired','refunded') NOT NULL DEFAULT 'pending_payment',
  `fulfillment_status` enum('new','confirmed','preparing','out_for_delivery','delivered','cancelled') NOT NULL DEFAULT 'new',
  `customer_name` varchar(160) NOT NULL,
  `phone_e164` varchar(20) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  `email` varchar(254) DEFAULT NULL,
  `locale` enum('ar','en') NOT NULL DEFAULT 'ar',
  `country_code` char(2) CHARACTER SET ascii COLLATE ascii_bin NOT NULL DEFAULT 'EG',
  `governorate` varchar(100) NOT NULL,
  `city` varchar(100) NOT NULL,
  `address_line1` varchar(255) NOT NULL,
  `address_line2` varchar(255) DEFAULT NULL,
  `building` varchar(50) DEFAULT NULL,
  `floor` varchar(20) DEFAULT NULL,
  `apartment` varchar(30) DEFAULT NULL,
  `landmark` varchar(255) DEFAULT NULL,
  `delivery_notes` varchar(500) DEFAULT NULL,
  `subtotal_minor` int(10) unsigned NOT NULL,
  `delivery_fee_minor` int(10) unsigned NOT NULL DEFAULT 0,
  `discount_minor` int(10) unsigned NOT NULL DEFAULT 0,
  `total_minor` int(10) unsigned NOT NULL,
  `currency` char(3) CHARACTER SET ascii COLLATE ascii_bin NOT NULL DEFAULT 'EGP',
  `expires_at` datetime(3) DEFAULT NULL,
  `paid_at` datetime(3) DEFAULT NULL,
  `cancelled_at` datetime(3) DEFAULT NULL,
  `created_at` datetime(3) NOT NULL DEFAULT current_timestamp(3),
  `updated_at` datetime(3) NOT NULL DEFAULT current_timestamp(3) ON UPDATE current_timestamp(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_orders_order_number` (`order_number`),
  UNIQUE KEY `uq_orders_idempotency_key` (`idempotency_key`),
  KEY `idx_orders_status_created_at` (`status`,`created_at`),
  KEY `idx_orders_created_at` (`created_at`),
  KEY `idx_orders_status_expires_at` (`status`,`expires_at`),
  CONSTRAINT `chk_orders_currency` CHECK (`currency` = 'EGP'),
  CONSTRAINT `chk_orders_totals` CHECK (`total_minor` > 0 and `total_minor` + `discount_minor` = `subtotal_minor` + `delivery_fee_minor`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
SET character_set_client = @saved_cs_client;

--
-- Dumping data for table `orders`
--

SET @OLD_AUTOCOMMIT=@@AUTOCOMMIT, @@AUTOCOMMIT=0;
LOCK TABLES `orders` WRITE;
ALTER TABLE `orders` DISABLE KEYS;
INSERT INTO `orders` VALUES
('08524484-12eb-4940-9169-46a56a4c4591','CUK-20261226-DD77B4F563','7154a88f-8965-43ad-a2c2-453afff38c19','pending_payment','new','qsAS','+201122332233',NULL,'ar','EG','SADASDAS','DASDASDA','ASDASDAS',NULL,NULL,NULL,NULL,NULL,NULL,49000,0,0,49000,'EGP',NULL,NULL,NULL,'2026-12-27 01:59:56.870','2026-12-27 01:59:56.870'),
('0ac02cd0-8724-4872-b925-9a1adf673dd6','CUK-20261225-FCC86719D3','4a3c7f00-d042-444b-a1f7-b32c26b073f9','pending_payment','new','asdasdsa','+201099478329','asdasd@asdfa.asdfas','ar','EG','asdasdsad','asdasdasd','asdasd',NULL,NULL,NULL,NULL,NULL,NULL,98000,0,0,98000,'EGP',NULL,NULL,NULL,'2026-12-26 01:13:18.473','2026-12-26 01:13:18.473'),
('0b9dea03-502f-43e5-9b9e-91ca6cb288ef','CUK-20261226-FEA2C60F34','54131e00-2c6b-4b07-96e5-241ecd052134','pending_payment','new','asdasd','+201099888888',NULL,'ar','EG','SDFSDF','FSDFSDF','FSDF',NULL,NULL,NULL,NULL,NULL,NULL,75500,0,0,75500,'EGP',NULL,NULL,NULL,'2026-12-27 01:44:39.619','2026-12-27 01:44:39.619'),
('11fff145-1ca0-48d2-82ec-28b5db3db72b','CUK-20261226-6BF27D9C74','6b000e8d-c150-4d77-98f5-c63b02fa4834','pending_payment','new','sdasdasd','+201099234123','qwaedas@asdfs.asd','ar','EG','asdasd','sadasd','sdfsdf',NULL,NULL,NULL,NULL,NULL,NULL,75500,0,0,75500,'EGP',NULL,NULL,NULL,'2026-12-27 00:48:48.404','2026-12-27 00:48:48.404'),
('287a9ee6-4736-42f2-9d5f-17dbaecf1cea','CUK-20261226-D0DCAED9C7','a717d8e2-498b-4bf5-9cb8-f3789ea214df','pending_payment','new','asdasdasd','+201099898888',NULL,'ar','EG','dasdas','asdasd','asdasdas',NULL,NULL,NULL,NULL,NULL,NULL,67500,0,0,67500,'EGP',NULL,NULL,NULL,'2026-12-27 01:58:29.030','2026-12-27 01:58:29.030'),
('3094ef89-ff2a-45c0-9540-f94d58c49a91','CUK-20261227-46EEFBF359','24af0a8d-b844-43d9-b505-9bb2d7ba7473','pending_payment','new','moaz','+201099794130',NULL,'ar','EG','klhjlkjk','lkjklj','kljlkj',NULL,NULL,NULL,NULL,NULL,NULL,49000,0,0,49000,'EGP',NULL,NULL,NULL,'2026-12-27 20:57:31.864','2026-12-27 20:57:31.864'),
('3360d7db-8a65-4278-bdc7-3a33ba26c3bf','CUK-20261227-73668D1713','b7afe6c8-f019-4be7-9efb-9ab6d974fa0c','pending_payment','new','سيبلسيبسي','+201099887766',NULL,'ar','EG','سيشسي','شسيشسيشسي','شسيشسي',NULL,NULL,NULL,NULL,NULL,NULL,26500,0,0,26500,'EGP',NULL,NULL,NULL,'2026-12-27 19:49:11.730','2026-12-27 19:49:11.730'),
('36898be0-97fd-41e0-8fad-38451da08e69','CUK-20261227-C8D29DD1A2','999244e8-bba9-4876-b352-0b5d87452f77','pending_payment','new','zoux','+201099897867',NULL,'ar','EG','sdadasd','asdasdasd','asdasd',NULL,NULL,NULL,NULL,NULL,NULL,24500,0,0,24500,'EGP',NULL,NULL,NULL,'2026-12-27 19:24:01.896','2026-12-27 19:24:01.896'),
('3d88e314-6482-4884-8b7b-6ceb8c499cf7','CUK-20261226-B02E506420','595534cd-197f-46a1-9e11-44499de14bdc','pending_payment','new','xcvbcxfvb','+201122332233',NULL,'ar','EG','sdfsd','sdfgsdf','sdfsdf',NULL,NULL,NULL,NULL,NULL,NULL,22500,0,0,22500,'EGP',NULL,NULL,NULL,'2026-12-27 01:47:00.309','2026-12-27 01:47:00.309'),
('51873966-3572-42b8-a3fc-09a0e1394a08','CUK-20261227-DA96518292','8f5e9971-93bb-48f8-a83e-b25929c4145f','pending_payment','new','fdghdfgdf','+201099898989',NULL,'ar','EG','sdfasdas','dasdas','dkjfhnksdjh',NULL,NULL,NULL,NULL,NULL,NULL,49000,0,0,49000,'EGP',NULL,NULL,NULL,'2026-12-27 15:39:50.538','2026-12-27 15:39:50.538'),
('54705ef6-de69-4570-b2dd-30432787846f','CUK-20261226-F6A1FD27B0','d16681d3-1a65-43a1-9c4a-ac24d652887f','pending_payment','new','dadasd','+201088181716',NULL,'ar','EG','sdsd','asdasdasd','dasdas',NULL,NULL,NULL,NULL,NULL,NULL,75500,0,0,75500,'EGP',NULL,NULL,NULL,'2026-12-27 01:41:06.031','2026-12-27 01:41:06.031'),
('7457b142-f248-472d-b5a3-2e453e00e5b2','CUK-20261227-B3A857C5C0','0b15153b-65fa-4952-a7a5-7385a5dd6d7d','pending_payment','new','سقيبسيبسي','+201099887766',NULL,'ar','EG','شسيشسيشس','يشسيشسي','شسيشسيشس',NULL,NULL,NULL,NULL,NULL,NULL,73500,0,0,73500,'EGP',NULL,NULL,NULL,'2026-12-27 18:14:26.706','2026-12-27 18:14:26.706'),
('7c4981ed-b5a1-4cc1-8246-93cc8cbecbea','CUK-20261226-0E35004E3B','886afe53-38d0-4b36-98c0-7f78cdd80751','pending_payment','new','sdasdasd','+201099999999',NULL,'ar','EG','asdasdas','d','dasdas',NULL,NULL,NULL,NULL,NULL,NULL,67500,0,0,67500,'EGP',NULL,NULL,NULL,'2026-12-27 01:58:17.025','2026-12-27 01:58:17.025'),
('9a903c9c-c319-4b1f-bb5c-1887532c54e8','CUK-20261225-76A91790AD','796ba207-0de2-447d-9ace-cabb049ed38d','pending_payment','new','معاذ محمد علي','+201099794130','itszoux@gmail.com','ar','EG','الشرقية','ابوحماد','كفرحافظ',NULL,NULL,NULL,NULL,NULL,NULL,114500,0,0,114500,'EGP',NULL,NULL,NULL,'2026-12-26 01:10:44.277','2026-12-26 01:10:44.277'),
('a47d647e-a7c4-4ee0-a4b5-a061d9e3df14','CUK-20261226-F69E6F2163','317affbd-c9e5-4d85-af54-11fe6ed0e48f','pending_payment','new','zoux','+201099794130','itszoux@gmail.com','ar','EG','cairo','cairo','cairo',NULL,NULL,NULL,NULL,NULL,NULL,26500,0,0,26500,'EGP',NULL,NULL,NULL,'2026-12-27 01:24:52.394','2026-12-27 01:24:52.394'),
('bbba5b5f-b73c-4147-8585-8204f832077d','CUK-20261226-5075CD104C','57be8ef9-2f51-45a5-ae6f-42221171fc48','pending_payment','new','dfsdfsdf','+201099794130',NULL,'ar','EG','asdasd','sdasd','asdasd',NULL,NULL,NULL,NULL,NULL,NULL,26500,0,0,26500,'EGP',NULL,NULL,NULL,'2026-12-27 01:32:57.773','2026-12-27 01:32:57.773'),
('c37ab85f-aac6-4350-820d-feb82bec4840','CUK-20261227-2E5015BD36','050486a4-6019-4edf-82eb-608d50cc35b4','pending_payment','new','سيشسيشسي','+201022882288',NULL,'ar','EG','شسيشسي','شسيشسيشس','يشسيشس',NULL,NULL,NULL,NULL,NULL,NULL,49000,0,0,49000,'EGP',NULL,NULL,NULL,'2026-12-27 17:39:00.523','2026-12-27 17:39:00.523'),
('c79b7035-3c25-445b-8513-0eac8eb0ee83','CUK-20261227-0198AB343F','67d4113a-6ad4-445e-a268-124df23bf462','pending_payment','new','dfgdfg','+201099898777',NULL,'ar','EG','cxvcxv','cvxcv','sdasdasd',NULL,NULL,NULL,NULL,NULL,NULL,26500,0,0,26500,'EGP',NULL,NULL,NULL,'2026-12-27 18:34:27.595','2026-12-27 18:34:27.595'),
('d4ed17c4-c2ee-41b1-b0b7-12c2995db888','CUK-20261227-3AAB2C0C73','500a9e79-c373-4c21-b59b-d20bfcac103a','paid','new','moaz','+201099887766',NULL,'ar','EG','sdfsdf','dfsdf','sdfsdf',NULL,NULL,NULL,NULL,NULL,NULL,26500,0,0,26500,'EGP',NULL,'2026-12-27 18:12:25.732',NULL,'2026-12-27 20:11:42.778','2026-12-27 20:12:25.732'),
('d6e70527-bfa5-43ad-be98-b0a0b745bd25','CUK-20261227-4C13F85587','78b419b5-36e0-45f9-a82f-e646e392e783','pending_payment','new','asdasdas','+201099898989',NULL,'ar','EG','asdasd','asdadsa','asdasd',NULL,NULL,NULL,NULL,NULL,NULL,49000,0,0,49000,'EGP',NULL,NULL,NULL,'2026-12-27 17:52:17.053','2026-12-27 17:52:17.053'),
('d71dbe8a-9bd9-4ca7-9a6b-00bd090ccc37','CUK-20261226-E8D9C8BB3A','10cf475b-4483-457f-a37d-20d22cef6f73','pending_payment','new','dasdas','+201099794130',NULL,'ar','EG','asdasdadas','dasdasdas','dadasdasdas',NULL,NULL,NULL,NULL,NULL,NULL,26500,0,0,26500,'EGP',NULL,NULL,NULL,'2026-12-27 01:36:12.788','2026-12-27 01:36:12.788'),
('dca8f202-9a74-43c6-a898-36496498437c','CUK-20261226-AB738239C2','4708e82c-0697-4007-927d-ade87278eaed','pending_payment','new','dasdasda','+201099898767',NULL,'ar','EG','dasd','asdasd','sdasd',NULL,NULL,NULL,NULL,NULL,NULL,75500,0,0,75500,'EGP',NULL,NULL,NULL,'2026-12-27 01:41:37.345','2026-12-27 01:41:37.345'),
('dcd07039-3cbd-4e1b-9a95-6139733c922c','CUK-20261226-58677A7C86','probe-env-001','paid','new','Test Customer','+201012345678','test@example.com','en','EG','Cairo','Nasr City','1 Test Street',NULL,NULL,NULL,NULL,NULL,NULL,24500,0,0,24500,'EGP',NULL,'2026-12-26 23:24:53.165',NULL,'2026-12-27 01:13:26.978','2026-12-27 01:24:53.165'),
('ddffe2f9-9069-42ee-acc2-38492f1fe845','CUK-20261226-F402836DD0','db53bac2-95d1-4bf2-8579-47b728175b97','pending_payment','new','asdasd','+201099898989','dasdasda@asdfasd.asdasd','ar','EG','sdasdas','dasdasd','asdasd',NULL,NULL,NULL,NULL,NULL,NULL,26500,0,0,26500,'EGP',NULL,NULL,NULL,'2026-12-27 01:36:50.692','2026-12-27 01:36:50.692'),
('ea91214e-9c98-4625-a9f8-81b81ac70330','CUK-20261226-BDD3AE22FD','681fbfe0-8319-4dc1-a4ab-61b663224c18','pending_payment','new','gfbnfhf','+201099897867','asdas@asdf.fghj','ar','EG','dfgdfgdf','gdfgdfgdf','gdfgdfg',NULL,NULL,NULL,NULL,NULL,NULL,75500,0,0,75500,'EGP',NULL,NULL,NULL,'2026-12-27 01:23:29.498','2026-12-27 01:23:29.498'),
('f13cb43a-1afa-4ddd-9f0e-2aadc3d7fe0c','CUK-20261226-FE3F68F8E8','7640b554-7e55-4f13-8066-3361bca55f4d','pending_payment','new','FSDFSDFSDFSD','+201099898989',NULL,'ar','EG','ASDASDAS','DASDASD','ASDASD',NULL,NULL,NULL,NULL,NULL,NULL,67500,0,0,67500,'EGP',NULL,NULL,NULL,'2026-12-27 01:56:04.942','2026-12-27 01:56:04.942');
ALTER TABLE `orders` ENABLE KEYS;
UNLOCK TABLES;
COMMIT;
SET AUTOCOMMIT=@OLD_AUTOCOMMIT;

--
-- Table structure for table `payment_events`
--

DROP TABLE IF EXISTS `payment_events`;
SET @saved_cs_client     = @@character_set_client;
SET character_set_client = utf8mb4;
CREATE TABLE `payment_events` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `payment_id` char(36) CHARACTER SET ascii COLLATE ascii_bin DEFAULT NULL,
  `provider` varchar(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL DEFAULT 'paymob',
  `provider_event_key` varchar(191) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  `event_type` varchar(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  `provider_transaction_id` varchar(100) CHARACTER SET ascii COLLATE ascii_bin DEFAULT NULL,
  `payload` longtext CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL CHECK (json_valid(`payload`)),
  `hmac_valid` tinyint(1) NOT NULL DEFAULT 0,
  `processing_status` enum('received','processed','ignored','failed','review_required') NOT NULL DEFAULT 'received',
  `error_message` varchar(255) DEFAULT NULL,
  `received_at` datetime(3) NOT NULL DEFAULT current_timestamp(3),
  `processed_at` datetime(3) DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_payment_events_provider_event_key` (`provider_event_key`),
  KEY `idx_payment_events_payment_id` (`payment_id`),
  KEY `idx_payment_events_provider_transaction_id` (`provider_transaction_id`),
  KEY `idx_payment_events_status_received_at` (`processing_status`,`received_at`),
  CONSTRAINT `fk_payment_events_payment` FOREIGN KEY (`payment_id`) REFERENCES `payments` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB AUTO_INCREMENT=7 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
SET character_set_client = @saved_cs_client;

--
-- Dumping data for table `payment_events`
--

SET @OLD_AUTOCOMMIT=@@AUTOCOMMIT, @@AUTOCOMMIT=0;
LOCK TABLES `payment_events` WRITE;
ALTER TABLE `payment_events` DISABLE KEYS;
INSERT INTO `payment_events` VALUES
(1,'e341cf69-adfe-4d7a-af3b-7858cf3abc1a','paymob','paymob:transaction:603234983:succeeded','TRANSACTION_PROCESSED','603234983','{\"provider\":\"paymob\",\"type\":\"TRANSACTION\",\"transaction\":{\"id\":\"603234983\",\"orderId\":\"686713650\",\"merchantReference\":\"CUKPAY-2b917f5282c14779b730b21aa8813fbe\",\"amountMinor\":24500,\"currency\":\"EGP\",\"integrationId\":6125322,\"success\":true,\"pending\":false,\"isRefunded\":false,\"isVoided\":false,\"result\":\"succeeded\"}}',1,'processed',NULL,'2026-12-27 01:24:53.157','2026-12-26 23:24:53.166'),
(2,'7bf3d783-aa6c-4229-8993-09c651f8532a','paymob','paymob:rejected:attempt:7bf3d783-aa6c-4229-8993-09c651f8532a:http_406','RECONCILIATION',NULL,'{\"provider\":\"paymob\",\"type\":\"REJECTION_EVIDENCE\",\"httpStatus\":406,\"source\":\"server-log\",\"failureCode\":\"PAYMOB_REJECTED_406\"}',0,'processed',NULL,'2026-12-27 18:41:49.600','2026-12-27 16:41:49.600'),
(3,'fdc417aa-5807-49cf-9336-235228b48d82','paymob','paymob:rejected:attempt:fdc417aa-5807-49cf-9336-235228b48d82:http_406','RECONCILIATION',NULL,'{\"provider\":\"paymob\",\"type\":\"REJECTION_EVIDENCE\",\"httpStatus\":406,\"source\":\"server-log\",\"failureCode\":\"PAYMOB_REJECTED_406\"}',0,'processed',NULL,'2026-12-27 18:41:49.874','2026-12-27 16:41:49.874'),
(4,'fcc6d999-dee3-4040-8fc4-c1bdbcd4b31b','kashier','kashier:transaction:TX-5615957702:success','KASHIER_PAY','TX-5615957702','{\"provider\":\"kashier\",\"event\":\"pay\",\"transaction\":{\"id\":\"TX-5615957702\",\"merchantOrderId\":\"CUKPAY-d62fd595449845ea81ef868927f5a4b4\",\"kashierOrderId\":\"b4abe440-fbdc-4ae6-aeca-6d54cdecfcf6\",\"orderReference\":\"TEST-ORD-193594322\",\"status\":\"SUCCESS\",\"amountMinor\":26500,\"currency\":\"EGP\",\"method\":\"wallet\",\"responseCode\":\"00\"}}',1,'processed',NULL,'2026-12-27 20:12:25.729','2026-12-27 18:12:25.736'),
(5,'fcc6d999-dee3-4040-8fc4-c1bdbcd4b31b','kashier','kashier:transaction:TX-5615957703:success','KASHIER_REFUND','TX-5615957703','{\"provider\":\"kashier\",\"event\":\"refund\",\"transaction\":{\"id\":\"TX-5615957703\",\"merchantOrderId\":\"CUKPAY-d62fd595449845ea81ef868927f5a4b4\",\"kashierOrderId\":\"b4abe440-fbdc-4ae6-aeca-6d54cdecfcf6\",\"orderReference\":\"TEST-ORD-193594322\",\"status\":\"SUCCESS\",\"amountMinor\":26500,\"currency\":\"EGP\",\"method\":\"wallet\",\"responseCode\":\"00\"}}',1,'ignored','PAYMENT_REFUNDED','2026-12-27 20:23:05.169','2026-12-27 18:23:05.170'),
(6,'4f44039e-2bd9-4142-85ca-0ca8015f93ec','kashier','kashier:transaction:TX-5615957704:failure','KASHIER_PAY','TX-5615957704','{\"provider\":\"kashier\",\"event\":\"pay\",\"transaction\":{\"id\":\"TX-5615957704\",\"merchantOrderId\":\"CUKPAY-bcfde6760ba5432f9430500deb95eed4\",\"kashierOrderId\":\"3d794aeb-25b0-403e-82b6-b9a404c9eafb\",\"orderReference\":\"TEST-ORD-193594343\",\"status\":\"FAILURE\",\"amountMinor\":49000,\"currency\":\"EGP\",\"method\":\"card\",\"responseCode\":\"05\"}}',1,'processed',NULL,'2026-12-27 20:58:37.444','2026-12-27 18:58:37.451');
ALTER TABLE `payment_events` ENABLE KEYS;
UNLOCK TABLES;
COMMIT;
SET AUTOCOMMIT=@OLD_AUTOCOMMIT;

--
-- Table structure for table `payments`
--

DROP TABLE IF EXISTS `payments`;
SET @saved_cs_client     = @@character_set_client;
SET character_set_client = utf8mb4;
CREATE TABLE `payments` (
  `id` char(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  `order_id` char(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  `attempt_no` smallint(5) unsigned NOT NULL DEFAULT 1,
  `provider` varchar(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL DEFAULT 'paymob',
  `method` varchar(32) CHARACTER SET ascii COLLATE ascii_bin DEFAULT NULL,
  `status` enum('initiated','pending','succeeded','failed','expired','cancelled','refunded') NOT NULL DEFAULT 'initiated',
  `merchant_reference` varchar(100) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  `provider_intention_id` varchar(100) CHARACTER SET ascii COLLATE ascii_bin DEFAULT NULL,
  `provider_order_id` varchar(100) CHARACTER SET ascii COLLATE ascii_bin DEFAULT NULL,
  `provider_client_secret` varchar(255) CHARACTER SET ascii COLLATE ascii_bin DEFAULT NULL,
  `provider_transaction_id` varchar(100) CHARACTER SET ascii COLLATE ascii_bin DEFAULT NULL,
  `integration_id` bigint(20) unsigned DEFAULT NULL,
  `amount_minor` int(10) unsigned NOT NULL,
  `currency` char(3) CHARACTER SET ascii COLLATE ascii_bin NOT NULL DEFAULT 'EGP',
  `failure_code` varchar(64) CHARACTER SET ascii COLLATE ascii_bin DEFAULT NULL,
  `failure_message` varchar(255) DEFAULT NULL,
  `processed_at` datetime(3) DEFAULT NULL,
  `created_at` datetime(3) NOT NULL DEFAULT current_timestamp(3),
  `updated_at` datetime(3) NOT NULL DEFAULT current_timestamp(3) ON UPDATE current_timestamp(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_payments_order_attempt` (`order_id`,`attempt_no`),
  UNIQUE KEY `uq_payments_merchant_reference` (`merchant_reference`),
  UNIQUE KEY `uq_payments_provider_intention_id` (`provider_intention_id`),
  UNIQUE KEY `uq_payments_provider_order_id` (`provider_order_id`),
  UNIQUE KEY `uq_payments_provider_transaction_id` (`provider_transaction_id`),
  KEY `idx_payments_order_status` (`order_id`,`status`),
  KEY `idx_payments_status_created_at` (`status`,`created_at`),
  CONSTRAINT `fk_payments_order` FOREIGN KEY (`order_id`) REFERENCES `orders` (`id`),
  CONSTRAINT `chk_payments_currency` CHECK (`currency` = 'EGP'),
  CONSTRAINT `chk_payments_amount` CHECK (`amount_minor` > 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
SET character_set_client = @saved_cs_client;

--
-- Dumping data for table `payments`
--

SET @OLD_AUTOCOMMIT=@@AUTOCOMMIT, @@AUTOCOMMIT=0;
LOCK TABLES `payments` WRITE;
ALTER TABLE `payments` DISABLE KEYS;
INSERT INTO `payments` VALUES
('0443f5ce-d54a-41d1-a8f3-cfe25e00f64b','3360d7db-8a65-4278-bdc7-3a33ba26c3bf',1,'kashier',NULL,'failed','CUKPAY-a6ef331f1f9940feb14bf4e5eb2d069f',NULL,NULL,NULL,NULL,NULL,26500,'EGP','KASHIER_REJECTED_400','Payment provider rejected the session request: \"merchantRedirect\" must be a valid URL','2026-12-27 17:49:18.954','2026-12-27 19:49:18.630','2026-12-27 19:49:18.954'),
('0f6a6c1f-e958-44de-b6cc-32f29f6b635c','d71dbe8a-9bd9-4ca7-9a6b-00bd090ccc37',1,'paymob','unified_checkout','pending','CUKPAY-1a1754d060f04bb5bd19e165e47c1fd2','pi_test_fb9c5fe6999548f690fa7f27e1360d04','686720911','egy_csk_test_ecb5e67bf153674e34a69ca83b5cf83d',NULL,6125322,26500,'EGP',NULL,NULL,NULL,'2026-12-27 01:36:13.950','2026-12-27 01:36:14.899'),
('195ff2e4-f420-4ac1-9a6d-93f59254faa8','0b9dea03-502f-43e5-9b9e-91ca6cb288ef',1,'paymob','unified_checkout','pending','CUKPAY-c3ce70348ecc4d6f874fa0443a6a0601','pi_test_872ff19f27094df3bca7b3eb759dee33','686723476','egy_csk_test_d20f9e484e2a335dc0f8717732232c1f',NULL,6125322,75500,'EGP',NULL,NULL,NULL,'2026-12-27 01:44:42.020','2026-12-27 01:44:43.017'),
('1aa9d8c8-98af-4096-90fa-9a96776ba921','bbba5b5f-b73c-4147-8585-8204f832077d',1,'paymob','unified_checkout','pending','CUKPAY-2ad6876ffa1c4a7e87515b413bee011c','pi_test_24c36c5800634beca1a02a124125b16a','686719871','egy_csk_test_215437718ae99f4ee29bf3c7d4819062',NULL,6125322,26500,'EGP',NULL,NULL,NULL,'2026-12-27 01:32:59.883','2026-12-27 01:33:00.833'),
('1d808106-a748-484d-ae2d-31e3c9d55df9','287a9ee6-4736-42f2-9d5f-17dbaecf1cea',1,'paymob',NULL,'pending','CUKPAY-ddbbedc929f14a11b01a2de2055adf39',NULL,NULL,NULL,NULL,NULL,67500,'EGP',NULL,NULL,NULL,'2026-12-27 01:58:30.342','2026-12-27 01:58:30.348'),
('2284dea6-ef31-469c-aa83-6ffc6ab3ca9a','36898be0-97fd-41e0-8fad-38451da08e69',3,'kashier',NULL,'failed','CUKPAY-550a89ed02d1458d9afb675ef9eef72e',NULL,NULL,NULL,NULL,NULL,24500,'EGP','KASHIER_REJECTED_400','Payment provider rejected the session request: \"merchantRedirect\" must be a valid URL','2026-12-27 17:25:32.082','2026-12-27 19:25:31.224','2026-12-27 19:25:32.082'),
('3d41975d-8055-49ce-8421-3b0b01196c45','f13cb43a-1afa-4ddd-9f0e-2aadc3d7fe0c',3,'paymob',NULL,'pending','CUKPAY-3476a0e00e3d48a782fc8f10c4166875',NULL,NULL,NULL,NULL,NULL,67500,'EGP',NULL,NULL,NULL,'2026-12-27 01:57:44.968','2026-12-27 01:57:44.978'),
('4f44039e-2bd9-4142-85ca-0ca8015f93ec','3094ef89-ff2a-45c0-9540-f94d58c49a91',1,'kashier','hosted_checkout','failed','CUKPAY-bcfde6760ba5432f9430500deb95eed4','c0c9d976-145c-446d-98b7-0bffdd82ec22','3d794aeb-25b0-403e-82b6-b9a404c9eafb','kcs_test_v2r16U9jj70OMycDM_UfJPGcrr2UrmPoryMqr5yChcA','TX-5615957704',NULL,49000,'EGP','KASHIER_05','Payment was not completed by the payment provider','2026-12-27 18:58:37.446','2026-12-27 20:57:36.294','2026-12-27 20:58:37.446'),
('62b1c717-4133-43ad-a8f2-e0c30bbc5c3f','f13cb43a-1afa-4ddd-9f0e-2aadc3d7fe0c',2,'paymob',NULL,'failed','CUKPAY-b8b6c6578b7f47c290af5a254b0113b5',NULL,NULL,NULL,NULL,NULL,67500,'EGP','PAYMOB_REJECTED_404','Payment provider rejected the intention request','2026-12-26 23:56:16.807','2026-12-27 01:56:16.015','2026-12-27 01:56:16.807'),
('6fb4e7ab-76b1-489a-8f10-bef6503f4b11','c79b7035-3c25-445b-8513-0eac8eb0ee83',1,'paymob','unified_checkout','pending','CUKPAY-31e75ad9994643cbb547ca2e797b0d2c','pi_test_0de0e810a28e4abab6da80923ed805ab','687162332','egy_csk_test_23c610379a55c1cfa0af43893ec5e953',NULL,6125322,26500,'EGP',NULL,NULL,NULL,'2026-12-27 18:34:30.501','2026-12-27 18:34:31.749'),
('712fd81a-9d60-45fa-a0d2-3d0f5ba65c61','dca8f202-9a74-43c6-a898-36496498437c',1,'paymob','unified_checkout','pending','CUKPAY-1148f971a56e4ea79f139782fd69f82e','pi_test_6641c2817398478b91e75a98c3b33a1d','686722605','egy_csk_test_214cfc933a3737fc64d901882101c3df',NULL,6125322,75500,'EGP',NULL,NULL,NULL,'2026-12-27 01:41:50.468','2026-12-27 01:41:51.407'),
('797360a9-b5f0-4581-90dc-b0eaec713031','36898be0-97fd-41e0-8fad-38451da08e69',4,'kashier',NULL,'failed','CUKPAY-45cfedf407e843c79e6c1278c5576595',NULL,NULL,NULL,NULL,NULL,24500,'EGP','KASHIER_REJECTED_400','Payment provider rejected the session request: \"merchantRedirect\" must be a valid URL','2026-12-27 17:48:55.306','2026-12-27 19:48:54.455','2026-12-27 19:48:55.306'),
('7ad95372-46c7-4004-9776-7e5371905e01','08524484-12eb-4940-9169-46a56a4c4591',1,'paymob',NULL,'pending','CUKPAY-1572872b01bb4a18a8f1623b298706c2',NULL,NULL,NULL,NULL,NULL,49000,'EGP',NULL,NULL,NULL,'2026-12-27 02:00:01.769','2026-12-27 02:00:01.779'),
('7bf3d783-aa6c-4229-8993-09c651f8532a','d6e70527-bfa5-43ad-be98-b0a0b745bd25',1,'paymob',NULL,'failed','CUKPAY-c30172947a5a415d9f2ec3453192b4e8',NULL,NULL,NULL,NULL,NULL,49000,'EGP','PAYMOB_REJECTED_406','Payment provider rejected the intention request (HTTP 406)','2026-12-27 16:41:49.598','2026-12-27 17:52:27.000','2026-12-27 18:41:49.598'),
('827a9d52-3fe0-4fb5-bcf9-bdd48d7876e6','36898be0-97fd-41e0-8fad-38451da08e69',1,'kashier',NULL,'failed','CUKPAY-717ee9c293f2401f87a718d24aae055d',NULL,NULL,NULL,NULL,NULL,24500,'EGP','KASHIER_REJECTED_400','Payment provider rejected the session request: \"merchantRedirect\" must be a valid URL','2026-12-27 17:24:05.210','2026-12-27 19:24:04.342','2026-12-27 19:24:05.210'),
('a30733c4-bfb1-4bf2-bfcd-f3fb901a39e2','3d88e314-6482-4884-8b7b-6ceb8c499cf7',1,'paymob','unified_checkout','pending','CUKPAY-59ebbe01db9d40f7a8b619e9474c5d5a','pi_test_9573000cd1854335b728b7703d573ad5','686724185','egy_csk_test_37bf6bc05bcaf4e138f52e3d767c2f78',NULL,6125322,22500,'EGP',NULL,NULL,NULL,'2026-12-27 01:47:02.165','2026-12-27 01:47:03.095'),
('b995a480-e8e6-495c-8e62-fb5cfe093c5c','ea91214e-9c98-4625-a9f8-81b81ac70330',1,'paymob','unified_checkout','pending','CUKPAY-a260f8c300fb4878a8461e1b5549b173','pi_test_cff3806e0590476ca322bf382283d6b3','686716947','egy_csk_test_3be481d1bbd603515eceb787a6775ed0',NULL,6125322,75500,'EGP',NULL,NULL,NULL,'2026-12-27 01:23:33.271','2026-12-27 01:23:34.256'),
('d0fbb2b7-bd6d-46e5-9698-813af31d9c68','ddffe2f9-9069-42ee-acc2-38492f1fe845',1,'paymob','unified_checkout','pending','CUKPAY-cb093d234b5f4269ae8a2ea7dc6b79b1','pi_test_0f3b7b2032a64de6874912ae44af9034','686721116','egy_csk_test_74ec0cef9b7048fd7f8c01fcf37e7646',NULL,6125322,26500,'EGP',NULL,NULL,NULL,'2026-12-27 01:36:52.741','2026-12-27 01:36:53.678'),
('d517b08a-4198-4818-9397-079fc6ff8537','a47d647e-a7c4-4ee0-a4b5-a061d9e3df14',1,'paymob','unified_checkout','pending','CUKPAY-23195d47314e4c918855c16dff72a572','pi_test_779d09b9fbd145df92aca068cbdcfee1','686717627','egy_csk_test_3bb82b80096b77677770e3f08a1e8c63',NULL,6125322,26500,'EGP',NULL,NULL,NULL,'2026-12-27 01:25:44.326','2026-12-27 01:25:45.320'),
('db997e45-5a09-4d54-b955-b94a84737b6f','36898be0-97fd-41e0-8fad-38451da08e69',2,'kashier',NULL,'failed','CUKPAY-3374310e6b504a9fbecdff598653ec69',NULL,NULL,NULL,NULL,NULL,24500,'EGP','KASHIER_REJECTED_400','Payment provider rejected the session request: \"merchantRedirect\" must be a valid URL','2026-12-27 17:24:10.886','2026-12-27 19:24:10.568','2026-12-27 19:24:10.886'),
('e341cf69-adfe-4d7a-af3b-7858cf3abc1a','dcd07039-3cbd-4e1b-9a95-6139733c922c',1,'paymob','unified_checkout','succeeded','CUKPAY-2b917f5282c14779b730b21aa8813fbe','pi_test_f3fca93eb0fc44d38cda90ea6575e070','686713650','egy_csk_test_fe0c9b5c02b17a8055db2c1d864bbe2a','603234983',6125322,24500,'EGP',NULL,NULL,'2026-12-26 23:24:53.164','2026-12-27 01:13:35.767','2026-12-27 01:24:53.164'),
('e851399f-2474-4a8a-9b5e-a7c5f0d01a17','f13cb43a-1afa-4ddd-9f0e-2aadc3d7fe0c',1,'paymob',NULL,'failed','CUKPAY-49a48d656276498db76f8597c747e7dc',NULL,NULL,NULL,NULL,NULL,67500,'EGP','PAYMOB_REJECTED_404','Payment provider rejected the intention request','2026-12-26 23:56:07.289','2026-12-27 01:56:06.482','2026-12-27 01:56:07.289'),
('f8cf36d0-d2db-4617-a0a4-5f67e9fca539','54705ef6-de69-4570-b2dd-30432787846f',1,'paymob','unified_checkout','pending','CUKPAY-d3dda7f2ebcb4497ab5cc730b311c682','pi_test_bcbbdb6eddcf41959d89ff11593d0a87','686722388','egy_csk_test_a6a379793910957788a29b2f0d54cb4d',NULL,6125322,75500,'EGP',NULL,NULL,NULL,'2026-12-27 01:41:07.618','2026-12-27 01:41:08.915'),
('fcc6d999-dee3-4040-8fc4-c1bdbcd4b31b','d4ed17c4-c2ee-41b1-b0b7-12c2995db888',1,'kashier','hosted_checkout','succeeded','CUKPAY-d62fd595449845ea81ef868927f5a4b4','629e537b-7255-460b-9f09-2a112949381b','b4abe440-fbdc-4ae6-aeca-6d54cdecfcf6','kcs_test_AQTaRl0mOX_K-Sw_JwHZvvvnFFTxey-lkpD4z6_0Lu8','TX-5615957702',NULL,26500,'EGP',NULL,NULL,'2026-12-27 18:12:25.731','2026-12-27 20:11:48.620','2026-12-27 20:12:25.731'),
('fdc417aa-5807-49cf-9336-235228b48d82','7457b142-f248-472d-b5a3-2e453e00e5b2',1,'paymob',NULL,'failed','CUKPAY-e5c92bf4c4954e28b3928e6440b78948',NULL,NULL,NULL,NULL,NULL,73500,'EGP','PAYMOB_REJECTED_406','Payment provider rejected the intention request (HTTP 406)','2026-12-27 16:41:49.868','2026-12-27 18:14:31.227','2026-12-27 18:41:49.868');
ALTER TABLE `payments` ENABLE KEYS;
UNLOCK TABLES;
COMMIT;
SET AUTOCOMMIT=@OLD_AUTOCOMMIT;
SET TIME_ZONE=@OLD_TIME_ZONE;

SET SQL_MODE=@OLD_SQL_MODE;
SET FOREIGN_KEY_CHECKS=@OLD_FOREIGN_KEY_CHECKS;
SET UNIQUE_CHECKS=@OLD_UNIQUE_CHECKS;
SET CHARACTER_SET_CLIENT=@OLD_CHARACTER_SET_CLIENT;
SET CHARACTER_SET_RESULTS=@OLD_CHARACTER_SET_RESULTS;
SET COLLATION_CONNECTION=@OLD_COLLATION_CONNECTION;
/*M!100616 SET NOTE_VERBOSITY=@OLD_NOTE_VERBOSITY */;

-- Dump completed on 2026-12-27 21:38:18
