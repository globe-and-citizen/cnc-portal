import { z } from 'zod';
import { teamIdSchema } from './common';
import { journalEntryIdSchema } from './journalAccountAssignment';

/** Longest memo a member can attach to a transaction or a spending approval. */
export const MEMO_MAX_LENGTH = 500;

export const transactionMemoTextSchema = z
  .string({ message: 'memo is required' })
  .trim()
  .min(1, 'Memo cannot be empty')
  .max(MEMO_MAX_LENGTH, `Memo cannot exceed ${MEMO_MAX_LENGTH} characters`);

/** An optional memo: blank text means no memo. */
export const optionalMemoTextSchema = z
  .string()
  .trim()
  .max(MEMO_MAX_LENGTH, `Memo cannot exceed ${MEMO_MAX_LENGTH} characters`)
  .transform((memo) => memo || undefined)
  .optional();

export const upsertTransactionMemoBodySchema = z.object({
  teamId: teamIdSchema,
  txHash: journalEntryIdSchema,
  memo: transactionMemoTextSchema,
});

export const getTransactionMemosQuerySchema = z.object({
  teamId: teamIdSchema,
});

export const deleteTransactionMemoQuerySchema = z.object({
  teamId: teamIdSchema,
  txHash: journalEntryIdSchema,
});
