import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { PaymentProgress } from '@/components/payment-progress';

describe('PaymentProgress', () => {
  it('expõe role progressbar e valores acessíveis', () => {
    render(<PaymentProgress volume={250_000} metaVolume={1_000_000} />);
    const progress = screen.getByRole('progressbar');
    expect(progress).toHaveAttribute('aria-valuemin', '0');
    expect(progress).toHaveAttribute('aria-valuemax', '1000000');
    expect(progress).toHaveAttribute('aria-valuenow', '250000');
    expect(screen.getByText('25.0%')).toBeInTheDocument();
    expect(screen.getByText(/Faltam/)).toBeInTheDocument();
  });

  it('mostra o estado de meta atingida', () => {
    render(<PaymentProgress volume={1_200_000} metaVolume={1_000_000} />);
    expect(screen.getByText('Meta atingida — parabéns!')).toBeInTheDocument();
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '1000000');
  });
});
