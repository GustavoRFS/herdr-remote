import { TextInput, type TextInputProps } from 'react-native';

import { cn } from '@/lib/utils';

export function Input({ className, placeholderTextColor, ...props }: TextInputProps) {
  return (
    <TextInput
      placeholderTextColor={placeholderTextColor ?? '#80869a'}
      className={cn('min-h-12 rounded-xl border border-border bg-background px-4 py-3 text-foreground', className)}
      {...props}
    />
  );
}
