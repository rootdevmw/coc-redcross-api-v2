-- Add the Redcross member-register fields without rewriting existing profiles.
-- Every new detail is nullable; current records keep their existing values.
ALTER TABLE `Member`
  ADD COLUMN `memberNumber` VARCHAR(100) NULL,
  ADD COLUMN `middleName` VARCHAR(191) NULL,
  ADD COLUMN `postalAddress` TEXT NULL,
  ADD COLUMN `physicalAddress` TEXT NULL,
  ADD COLUMN `emailAddress` VARCHAR(191) NULL,
  ADD COLUMN `dateOfBirthKnown` VARCHAR(50) NULL,
  ADD COLUMN `dateOfBirthText` VARCHAR(100) NULL,
  ADD COLUMN `baptismDateKnown` VARCHAR(50) NULL,
  ADD COLUMN `baptismDateText` VARCHAR(100) NULL,
  ADD COLUMN `maritalStatus` VARCHAR(191) NULL,
  ADD COLUMN `ownChildren` TEXT NULL,
  ADD COLUMN `dependentChildren` TEXT NULL,
  ADD COLUMN `employmentStatus` VARCHAR(191) NULL,
  ADD COLUMN `educationalQualifications` TEXT NULL,
  ADD COLUMN `belongsToHomeCell` VARCHAR(50) NULL,
  ADD COLUMN `homeCellAffiliation` VARCHAR(191) NULL,
  ADD COLUMN `lastCongregation` VARCHAR(191) NULL,
  ADD COLUMN `joinedChurchDateKnown` VARCHAR(50) NULL,
  ADD COLUMN `joinedChurchDateText` VARCHAR(100) NULL,
  ADD COLUMN `homeVillage` VARCHAR(191) NULL,
  ADD COLUMN `traditionalAuthority` VARCHAR(191) NULL,
  ADD COLUMN `homeDistrict` VARCHAR(191) NULL,
  ADD COLUMN `nextOfKin` VARCHAR(191) NULL,
  ADD COLUMN `nextOfKinPhone` VARCHAR(191) NULL,
  ADD COLUMN `householdHeadName` VARCHAR(191) NULL,
  ADD COLUMN `householdHeadIsMember` VARCHAR(50) NULL,
  ADD COLUMN `householdHeadPhone` VARCHAR(191) NULL;

CREATE UNIQUE INDEX `Member_memberNumber_key` ON `Member`(`memberNumber`);
