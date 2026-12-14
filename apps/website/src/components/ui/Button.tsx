import type React from 'react';
import { cn } from '../../lib/utils';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'outline' | 'ghost' | 'inverse' | 'glow';
  size?: 'sm' | 'md' | 'lg';
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
}

export function Button({
  className,
  variant = 'primary',
  size = 'md',
  leftIcon,
  rightIcon,
  children,
  ...props
}: ButtonProps) {
  const variantStyles = {
    primary: 'bg-zinc-950 hover:bg-zinc-800 text-white font-semibold shadow-sm active:scale-[0.99]',
    secondary: 'bg-zinc-100 hover:bg-zinc-200/80 text-zinc-900 font-medium border border-zinc-200 active:scale-[0.99]',
    outline:
      'bg-white hover:bg-zinc-50 text-zinc-900 font-medium border border-zinc-300 hover:border-zinc-400 shadow-[0_1px_2px_rgba(9,9,11,0.04)] active:scale-[0.99]',
    ghost: 'bg-transparent hover:bg-zinc-100 text-zinc-600 hover:text-zinc-950 font-medium',
    inverse: 'bg-white hover:bg-zinc-100 text-zinc-950 font-semibold shadow-sm active:scale-[0.99]',
    glow: 'bg-blue-600 hover:bg-blue-700 text-white font-semibold shadow-sm active:scale-[0.99]',
  };

  const sizeStyles = {
    sm: 'text-xs px-3 py-1.5 rounded-lg gap-1.5',
    md: 'text-sm px-4 py-2.5 rounded-xl gap-2',
    lg: 'text-sm sm:text-base px-5 py-3 rounded-xl gap-2',
  };

  return (
    <button
      className={cn(
        'inline-flex items-center justify-center cursor-pointer transition-all duration-150 focus:outline-none focus:ring-2 focus:ring-blue-600/30 disabled:opacity-50 disabled:cursor-not-allowed',
        variantStyles[variant],
        sizeStyles[size],
        className,
      )}
      {...props}
    >
      {leftIcon && <span className="shrink-0">{leftIcon}</span>}
      {children}
      {rightIcon && <span className="shrink-0">{rightIcon}</span>}
    </button>
  );
}
