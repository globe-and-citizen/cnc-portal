ALTER TABLE "WeeklyClaim" ADD COLUMN "signedAt" TIMESTAMP(3);

-- Signing is the last change made to a claim that is still signed, so its last
-- update is the best evidence of when it was signed. Claims already withdrawn or
-- disabled have lost that date and stay NULL.
UPDATE "WeeklyClaim" SET "signedAt" = "updatedAt" WHERE "status" = 'signed';
