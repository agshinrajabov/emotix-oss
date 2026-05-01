-- Fix FK constraints on task_delivery_packages to allow agent deletion
-- Run this in psql or your DB client
-- Updated: Handles orphan data before adding constraints

-- 1. First, clean up orphan references (packages pointing to deleted agents)
UPDATE task_delivery_packages 
SET "deliveredById" = NULL 
WHERE "deliveredById" IS NOT NULL 
  AND "deliveredById" NOT IN (SELECT id FROM agents);

UPDATE task_delivery_packages 
SET "reviewedById" = NULL 
WHERE "reviewedById" IS NOT NULL 
  AND "reviewedById" NOT IN (SELECT id FROM agents);

-- 2. Drop the old constraint (deliveredById)
ALTER TABLE task_delivery_packages 
DROP CONSTRAINT IF EXISTS "FK_fab3c77c18b0e6501fdc00f6692";

-- 3. Make column nullable (if not already)
ALTER TABLE task_delivery_packages 
ALTER COLUMN "deliveredById" DROP NOT NULL;

-- 4. Add new constraint with ON DELETE SET NULL
ALTER TABLE task_delivery_packages 
ADD CONSTRAINT "FK_fab3c77c18b0e6501fdc00f6692" 
FOREIGN KEY ("deliveredById") REFERENCES agents(id) ON DELETE SET NULL;

-- 5. Also fix reviewedById (already nullable, just need ON DELETE SET NULL)
ALTER TABLE task_delivery_packages 
DROP CONSTRAINT IF EXISTS "FK_task_delivery_packages_reviewedById";

ALTER TABLE task_delivery_packages 
ADD CONSTRAINT "FK_task_delivery_packages_reviewedById" 
FOREIGN KEY ("reviewedById") REFERENCES agents(id) ON DELETE SET NULL;

-- Done! Agents can now be deleted without FK errors.
-- Orphan packages will have NULL deliveredById/reviewedById instead of failing.
