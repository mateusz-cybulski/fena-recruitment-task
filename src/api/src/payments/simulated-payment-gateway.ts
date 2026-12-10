import { Injectable, Logger } from '@nestjs/common';
import {
  PaymentGateway,
  type ChargeRequest,
  type ChargeResult,
} from './payment-gateway.js';

export const SIMULATED_PAYMENT_METHOD = {
  succeeding: 'simulated-card-succeeding',
  declined: 'simulated-card-declined',
} as const;

@Injectable()
export class SimulatedPaymentGateway extends PaymentGateway {
  private readonly logger = new Logger(SimulatedPaymentGateway.name);

  charge(request: ChargeRequest): Promise<ChargeResult> {
    if (request.paymentMethodToken === SIMULATED_PAYMENT_METHOD.declined) {
      return Promise.resolve({
        status: 'failed',
        failureReason: 'card_declined',
      });
    }
    return Promise.resolve({
      status: 'succeeded',
      providerReference: `simulated_${request.idempotencyKey}`,
    });
  }

  cancel(providerReference: string): Promise<void> {
    this.logger.log('Charge cancelled', { providerReference });
    return Promise.resolve();
  }
}
