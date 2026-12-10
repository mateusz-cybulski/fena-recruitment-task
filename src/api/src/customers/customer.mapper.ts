import { couponStatus } from './coupon-status.js';
import type { CustomerDto } from './customer.dto.js';
import type { Customer } from './customer.entity.js';

export function toCustomerDto(customer: Customer): CustomerDto {
  if (!customer.discountCoupons) {
    throw new Error(`Coupons of customer ${customer.id} were not loaded`);
  }
  return {
    id: customer.id,
    name: customer.name,
    email: customer.email,
    deliveryCountry: customer.deliveryCountry,
    orderCurrency: customer.orderCurrency,
    coupons: customer.discountCoupons.map((coupon) => ({
      code: coupon.code,
      discountPercentage: coupon.discountPercentage,
      category: coupon.category,
      status: couponStatus(coupon),
    })),
  };
}
