'use client';

import { useEffect, useMemo, useState } from 'react';
import { Check, Trophy } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { cn, formatCurrency } from '@/lib/utils';

export interface PaymentProgressProps {
  volume: number;
  currency?: string;
  metaVolume?: number;
  className?: string;
}

export function PaymentProgress({ volume, currency = 'eur', metaVolume = 1_000_000, className }: PaymentProgressProps) {
  const target = Math.max(0, Math.min(100, (volume / metaVolume) * 100));
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setProgress(target);
      return;
    }
    let frame = 0;
    const start = performance.now();
    const duration = 900;
    const tick = (now: number) => {
      const elapsed = Math.min(1, (now - start) / duration);
      setProgress(target * (1 - Math.pow(1 - elapsed, 3)));
      if (elapsed < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [target]);

  const milestones = useMemo(() => [0.1, 0.25, 0.5, 0.75, 1].map((ratio) => ({
    ratio,
    value: Math.round(metaVolume * ratio),
    reached: volume >= metaVolume * ratio
  })), [metaVolume, volume]);

  const reachedGoal = volume >= metaVolume;
  const missing = Math.max(0, metaVolume - volume);
  const color = progress >= 100 ? 'bg-emerald-500' : progress >= 75 ? 'bg-lime-500'
    : progress >= 50 ? 'bg-sky-500' : progress >= 25 ? 'bg-violet-500' : 'bg-fuchsia-500';

  return (
    <Card className={className}>
      <CardHeader className="pb-3">
        <div className="flex items-start justify-between gap-3">
          <div>
            <CardTitle>Progresso de pagamentos</CardTitle>
            <CardDescription>Volume acumulado de vendas pagas, líquido de reembolsos.</CardDescription>
          </div>
          {reachedGoal ? <Trophy className="h-6 w-6 text-amber-500" aria-label="Meta atingida" /> : null}
        </div>
      </CardHeader>
      <CardContent>
        <div className="mb-2 flex flex-wrap items-end justify-between gap-2">
          <div>
            <span className="text-2xl font-bold">{formatCurrency(volume, currency)}</span>
            <span className="ml-2 text-sm text-muted-foreground">de {formatCurrency(metaVolume, currency)}</span>
          </div>
          <span className="text-sm font-semibold">{target.toFixed(1)}%</span>
        </div>
        <div
          role="progressbar"
          aria-label="Progresso até à meta de volume"
          aria-valuemin={0}
          aria-valuemax={metaVolume}
          aria-valuenow={Math.min(volume, metaVolume)}
          aria-valuetext={`${target.toFixed(1)} por cento`}
          className="relative h-4 w-full overflow-hidden rounded-full bg-secondary"
        >
          <div className={cn('h-full rounded-full transition-[width] duration-150', color)}
            style={{ width: `${progress}%` }} />
        </div>
        <div className="relative mt-3 h-12" aria-hidden="true">
          {milestones.map((milestone) => (
            <div key={milestone.ratio} className="absolute -translate-x-1/2 text-center"
              style={{ left: `${milestone.ratio * 100}%` }}>
              <span className={cn(
                'mx-auto flex h-5 w-5 items-center justify-center rounded-full border text-[10px]',
                milestone.reached ? 'border-primary bg-primary text-primary-foreground' : 'bg-background text-muted-foreground'
              )}>
                {milestone.reached ? <Check className="h-3 w-3" /> : null}
              </span>
              <span className="mt-1 block whitespace-nowrap text-[10px] text-muted-foreground sm:text-xs">
                {formatCurrency(milestone.value, currency)}
              </span>
            </div>
          ))}
        </div>
        <p className={cn('mt-1 text-sm', reachedGoal ? 'font-medium text-emerald-600 dark:text-emerald-400' : 'text-muted-foreground')} aria-live="polite">
          {reachedGoal ? 'Meta atingida — parabéns!' : `Faltam ${formatCurrency(missing, currency)} para atingir a meta.`}
        </p>
      </CardContent>
    </Card>
  );
}
