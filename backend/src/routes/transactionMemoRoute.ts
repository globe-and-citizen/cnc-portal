import express from 'express';
import {
  deleteTransactionMemo,
  getTransactionMemos,
  upsertTransactionMemo,
} from '../controllers/transactionMemoController';
import { rejectIfArchived, requireTeamMember } from '../middleware/teamAuthzMiddleware';
import { requireTransactionSenderOrOwner } from '../middleware/transactionSenderMiddleware';
import {
  deleteTransactionMemoQuerySchema,
  getTransactionMemosQuerySchema,
  upsertTransactionMemoBodySchema,
  validateBody,
  validateQuery,
} from '../validation';

const transactionMemoRoutes = express.Router();

/**
 * @openapi
 * /accounting/transaction-memo:
 *  get:
 *   summary: List a team's transaction memos
 *   tags: [Accounting]
 *   security:
 *     - bearerAuth: []
 *   parameters:
 *     - in: query
 *       name: teamId
 *       required: true
 *       schema:
 *         type: integer
 *   responses:
 *     200:
 *       description: Transaction memos retrieved successfully
 *     403:
 *       description: Caller is not a member of the team
 */
transactionMemoRoutes.get(
  '/',
  validateQuery(getTransactionMemosQuerySchema),
  requireTeamMember('query.teamId'),
  getTransactionMemos
);

/**
 * @openapi
 * /accounting/transaction-memo:
 *  put:
 *   summary: Write the memo of a team transaction
 *   description: Allowed for the wallet that sent the transaction and for the team owner.
 *   tags: [Accounting]
 *   security:
 *     - bearerAuth: []
 *   requestBody:
 *     required: true
 *     content:
 *       application/json:
 *         schema:
 *           type: object
 *           required: [teamId, txHash, memo]
 *           properties:
 *             teamId:
 *               type: integer
 *             txHash:
 *               type: string
 *               description: Transaction hash, stored in lowercase
 *             memo:
 *               type: string
 *               maxLength: 500
 *   responses:
 *     200:
 *       description: Transaction memo created or updated successfully
 *     403:
 *       description: Caller is neither a member who sent the transaction nor the owner
 *     404:
 *       description: Transaction not found on chain
 *     409:
 *       description: Team is archived and cannot be modified
 */
transactionMemoRoutes.put(
  '/',
  validateBody(upsertTransactionMemoBodySchema),
  requireTeamMember('body.teamId'),
  rejectIfArchived('body.teamId'),
  requireTransactionSenderOrOwner('body'),
  upsertTransactionMemo
);

/**
 * @openapi
 * /accounting/transaction-memo:
 *  delete:
 *   summary: Remove the memo of a team transaction
 *   description: Allowed for the wallet that sent the transaction and for the team owner.
 *   tags: [Accounting]
 *   security:
 *     - bearerAuth: []
 *   parameters:
 *     - in: query
 *       name: teamId
 *       required: true
 *       schema:
 *         type: integer
 *     - in: query
 *       name: txHash
 *       required: true
 *       schema:
 *         type: string
 *   responses:
 *     200:
 *       description: Transaction memo removed successfully
 *     403:
 *       description: Caller is neither a member who sent the transaction nor the owner
 *     404:
 *       description: Transaction or memo not found
 *     409:
 *       description: Team is archived and cannot be modified
 */
transactionMemoRoutes.delete(
  '/',
  validateQuery(deleteTransactionMemoQuerySchema),
  requireTeamMember('query.teamId'),
  rejectIfArchived('query.teamId'),
  requireTransactionSenderOrOwner('query'),
  deleteTransactionMemo
);

export default transactionMemoRoutes;
