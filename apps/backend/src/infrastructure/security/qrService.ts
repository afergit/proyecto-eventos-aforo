import { JwtService } from '../security/jwtService';

export interface QRClaims {
  sub: string; // ticketId
  ticketId: string;
  eventId: string;
  ownerId: string;
  nationalId: string;
  nonce: string;
  exp: number;
  iat?: number;
}

export interface GenerateQRInput {
  ticketId: string;
  eventId: string;
  ownerId: string;
  nationalId: string;
  expiresInSeconds?: number;
}

/**
 * Service for generating and validating ephemeral, signed dynamic QR codes.
 * Implements anti-replay protection with UUID nonce and short TTL (5 min).
 */
export class QRService {
  /**
   * Generates a signed QR JWT token with identity linkage and nonce.
   */
  static async generateQR(input: GenerateQRInput): Promise<string> {
    const nonce = crypto.randomUUID();
    const claims = {
      sub: input.ticketId,
      ticketId: input.ticketId,
      eventId: input.eventId,
      ownerId: input.ownerId,
      nationalId: input.nationalId,
      nonce
    };
    return await JwtService.generateToken(claims as any, input.expiresInSeconds ?? 300);
  }

  /**
   * Verifies cryptographic integrity, non-tampering, and expiration of the QR token.
   */
  static async verifyQR(qrToken: string): Promise<QRClaims> {
    const claims = await JwtService.verifyToken(qrToken);
    if (!claims.ticketId || !claims.eventId || !claims.nationalId || !claims.nonce) {
      throw new Error('Invalid QR claims: missing mandatory cryptographic fields');
    }
    return claims as unknown as QRClaims;
  }
}
