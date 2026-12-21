-- One free-text memo per team transaction, keyed by the lowercase transaction hash.
CREATE TABLE "TransactionMemo" (
  "id" SERIAL NOT NULL,
  "teamId" INTEGER NOT NULL,
  "txHash" TEXT NOT NULL,
  "memo" TEXT NOT NULL,
  "authorAddress" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "TransactionMemo_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "TransactionMemo_teamId_txHash_key"
  ON "TransactionMemo"("teamId", "txHash");

ALTER TABLE "TransactionMemo"
  ADD CONSTRAINT "TransactionMemo_teamId_fkey"
  FOREIGN KEY ("teamId") REFERENCES "Team"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "TransactionMemo"
  ADD CONSTRAINT "TransactionMemo_authorAddress_fkey"
  FOREIGN KEY ("authorAddress") REFERENCES "User"("address") ON DELETE SET NULL ON UPDATE CASCADE;

-- An optional memo explaining why a spending approval was granted.
ALTER TABLE "Expense" ADD COLUMN "memo" TEXT;
