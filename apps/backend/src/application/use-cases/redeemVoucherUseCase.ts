import type { TicketRepository } from '../../domain/repositories/ticketRepository';
import type { VoucherEntity } from '../../domain/repositories/eventRepository';
import { Logger } from '../../infrastructure/logging/logger';

export interface RedeemVoucherInput {
  voucherId: string;
  userId?: string;
}

export class VoucherRedemptionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'VoucherRedemptionError';
  }
}

/**
 * Use Case: Internal Voucher Single-Use Redemption
 * Guarantees perks (drinks, snacks, merch) cannot be double-claimed.
 */
export class RedeemVoucherUseCase {
  constructor(private ticketRepository: TicketRepository) {}

  async execute(input: RedeemVoucherInput): Promise<VoucherEntity> {
    const voucher = await this.ticketRepository.findVoucherById(input.voucherId);

    if (!voucher) {
      throw new VoucherRedemptionError(`Voucher ${input.voucherId} does not exist.`);
    }

    if (voucher.status === 'REDEEMED') {
      throw new VoucherRedemptionError(`Voucher ${input.voucherId} has already been redeemed.`);
    }

    if (voucher.status === 'CANCELLED') {
      throw new VoucherRedemptionError(`Voucher ${input.voucherId} has been revoked/cancelled.`);
    }

    const redeemed = await this.ticketRepository.redeemVoucher(input.voucherId);

    Logger.info(`Voucher successfully redeemed: ${input.voucherId} (${redeemed.type})`, {
      voucherId: input.voucherId,
      redeemedAt: redeemed.redeemedAt
    });

    return redeemed;
  }
}
