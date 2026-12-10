export const divideRoundingHalfUp = (numerator: number, denominator: number) =>
  Math.round(numerator / denominator);

export const percentageOf = (amountMinor: number, percentage: number) =>
  divideRoundingHalfUp(amountMinor * percentage, 100);
