import { cva, type VariantProps } from 'class-variance-authority';
import { Pressable, Text, type PressableProps } from 'react-native';
import type { ReactNode } from 'react';

import { cn } from '@/lib/utils';

const buttonStyles = cva('flex-row items-center justify-center rounded-xl active:opacity-80', {
  variants: {
    variant: {
      primary: 'bg-primary',
      secondary: 'bg-muted',
      outline: 'border border-border bg-background',
      ghost: 'bg-transparent',
      destructive: 'bg-destructive',
    },
    size: { default: 'min-h-12 px-5 py-3', sm: 'min-h-10 px-4 py-2', icon: 'h-11 w-11' },
  },
  defaultVariants: { variant: 'primary', size: 'default' },
});

type ButtonProps = PressableProps & VariantProps<typeof buttonStyles> & {
  label: string;
  leading?: ReactNode;
  className?: string;
  labelClassName?: string;
};

export function Button({ label, leading, variant, size, className, labelClassName, disabled, ...props }: ButtonProps) {
  const primary = variant === undefined || variant === 'primary';
  const destructive = variant === 'destructive';
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      className={cn(buttonStyles({ variant, size }), disabled && 'opacity-50', className)}
      {...props}
    >
      {leading}
      <Text className={cn('text-center text-base font-semibold', primary || destructive ? 'text-primary-foreground' : 'text-foreground', labelClassName)}>{label}</Text>
    </Pressable>
  );
}
