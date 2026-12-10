import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiTags,
} from '@nestjs/swagger';
import { z } from 'zod';
import { customerEmailSchema } from './customer-email.schema.js';
import { CustomerDto } from './customer.dto.js';
import { CustomersService } from './customers.service.js';

const customerLookupSchema = z.strictObject({ email: customerEmailSchema });
type CustomerLookup = z.infer<typeof customerLookupSchema>;

@ApiTags('customers')
@Controller('customers')
export class CustomersController {
  constructor(private readonly customers: CustomersService) {}

  // POST, not GET with ?email=: an email in the URL ends up in access logs and browser history.
  @Post('lookup')
  @HttpCode(HttpStatus.OK)
  @ApiOkResponse({ type: CustomerDto })
  @ApiBadRequestResponse({ description: 'The email is not valid' })
  @ApiNotFoundResponse({ description: 'No customer has this email' })
  lookup(
    @Body({ schema: customerLookupSchema }) body: CustomerLookup,
  ): Promise<CustomerDto> {
    return this.customers.findByEmail(body.email);
  }
}
