'use client';
import * as React from 'react';
import * as S from '@radix-ui/react-slider';
import { cn } from '@/lib/utils';

export const Slider = React.forwardRef<React.ElementRef<typeof S.Root>, React.ComponentPropsWithoutRef<typeof S.Root>>(({ className, ...p }, ref) => (
  <S.Root ref={ref} className={cn('relative flex h-5 w-full touch-none select-none items-center', className)} {...p}>
    <S.Track className="relative h-1.5 w-full grow overflow-hidden rounded-full bg-muted"><S.Range className="absolute h-full bg-primary" /></S.Track>
    <S.Thumb className="block h-4 w-4 rounded-full border-2 border-primary bg-background shadow focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" />
  </S.Root>
));
Slider.displayName = 'Slider';
