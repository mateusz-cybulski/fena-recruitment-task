import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import type { CustomerDto } from './customer.dto.js';
import { toCustomerDto } from './customer.mapper.js';
import { Customer } from './customer.entity.js';

@Injectable()
export class CustomersService {
  constructor(
    @InjectRepository(Customer)
    private readonly customers: Repository<Customer>,
  ) {}

  async findByEmail(email: string): Promise<CustomerDto> {
    const customer = await this.customers.findOne({
      where: { email },
      relations: { discountCoupons: true },
      order: { discountCoupons: { code: 'ASC' } },
    });
    if (!customer) {
      throw new NotFoundException('No customer has this email');
    }
    return toCustomerDto(customer);
  }
}
