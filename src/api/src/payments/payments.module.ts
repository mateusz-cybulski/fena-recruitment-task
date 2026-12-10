import { Module } from '@nestjs/common';
import { PaymentGateway } from './payment-gateway.js';
import { PaymentsController } from './payments.controller.js';
import { PaymentsService } from './payments.service.js';
import { SimulatedPaymentGateway } from './simulated-payment-gateway.js';

@Module({
  controllers: [PaymentsController],
  providers: [
    PaymentsService,
    { provide: PaymentGateway, useClass: SimulatedPaymentGateway },
  ],
})
export class PaymentsModule {}
