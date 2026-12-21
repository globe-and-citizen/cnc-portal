import { NextFunction, Request, Response } from 'express';
import { type Hex, TransactionNotFoundError } from 'viem';
import { errorResponse, prisma } from '../utils';
import publicClient from '../utils/viem.config';

interface TeamTransaction {
  teamId: number;
  txHash: Hex;
}

type TeamTransactionLocation = 'body' | 'query';

const sameAddress = (a: string | null | undefined, b: string | undefined): boolean =>
  !!a && !!b && a.toLowerCase() === b.toLowerCase();

const teamTransactionAt = (
  req: Request,
  res: Response,
  location: TeamTransactionLocation
): TeamTransaction =>
  (location === 'body' ? req.body : res.locals.validatedQuery) as TeamTransaction;

/** The address that sent a transaction, or undefined when the chain does not know it. */
const transactionSender = async (hash: Hex): Promise<string | undefined> => {
  try {
    const transaction = await publicClient.getTransaction({ hash });
    return transaction.from;
  } catch (error) {
    if (error instanceof TransactionNotFoundError) return undefined;
    throw error;
  }
};

/**
 * Let a request through only for the team owner or the wallet that sent the
 * transaction named by `teamId` and `txHash`, already validated at `location`.
 */
export const requireTransactionSenderOrOwner =
  (location: TeamTransactionLocation) =>
  async (req: Request, res: Response, next: NextFunction) => {
    const callerAddress = req.address;
    const { teamId, txHash } = teamTransactionAt(req, res, location);

    try {
      const team = await prisma.team.findUnique({
        where: { id: teamId },
        select: { ownerAddress: true },
      });
      if (!team) return errorResponse(404, 'Team not found', res);
      if (sameAddress(team.ownerAddress, callerAddress)) return next();

      const sender = await transactionSender(txHash);
      if (!sender) return errorResponse(404, 'Transaction not found', res);
      if (!sameAddress(sender, callerAddress)) {
        return errorResponse(
          403,
          'Only the transaction sender or the team owner can change its memo',
          res
        );
      }
      return next();
    } catch (error) {
      return errorResponse(500, error, res);
    }
  };
