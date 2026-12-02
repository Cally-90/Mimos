import { describe, expect, it } from 'vitest';
import { calculatePlatformFee, calculateRefundNet } from '@/lib/money';

describe('cálculos monetários', () => {
  it('calcula comissão com arredondamento ao cêntimo', () => {
    expect(calculatePlatformFee(10_000, 10)).toBe(1_000);
    expect(calculatePlatformFee(999, 10)).toBe(100);
    expect(calculatePlatformFee(100, 0)).toBe(0);
    expect(calculatePlatformFee(100, 100)).toBe(100);
  });

  it('rejeita valores não inteiros ou comissões inválidas', () => {
    expect(() => calculatePlatformFee(10.5, 10)).toThrow('invalid_gross_amount');
    expect(() => calculatePlatformFee(100, -1)).toThrow('invalid_commission');
    expect(() => calculatePlatformFee(100, 101)).toThrow('invalid_commission');
  });

  it('calcula o débito líquido proporcional em reembolsos parciais', () => {
    expect(calculateRefundNet(2_500, 10_000, 1_000)).toBe(2_250);
    expect(calculateRefundNet(10_000, 10_000, 1_000)).toBe(9_000);
    expect(calculateRefundNet(0, 10_000, 1_000)).toBe(0);
  });
});
