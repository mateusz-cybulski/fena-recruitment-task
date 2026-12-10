import type {
  ChargeRequest,
  ChargeResult,
} from '@src/payments/payment-gateway.js';
import { SimulatedPaymentGateway } from '@src/payments/simulated-payment-gateway.js';

export class ControlledPaymentGateway extends SimulatedPaymentGateway {
  charges: ChargeRequest[] = [];
  cancelled: string[] = [];
  beforeCharge: (() => Promise<void>) | undefined;

  override async charge(chargeRequest: ChargeRequest): Promise<ChargeResult> {
    this.charges.push(chargeRequest);
    await this.beforeCharge?.();
    return super.charge(chargeRequest);
  }

  override cancel(providerReference: string): Promise<void> {
    this.cancelled.push(providerReference);
    return Promise.resolve();
  }

  holdNextCharge() {
    let release = () => {};
    const released = new Promise<void>((resolve) => {
      release = resolve;
    });
    let started = () => {};
    const charging = new Promise<void>((resolve) => {
      started = resolve;
    });
    this.beforeCharge = () => {
      started();
      return released;
    };
    return { charging, release };
  }

  reset() {
    this.charges = [];
    this.cancelled = [];
    this.beforeCharge = undefined;
  }
}
