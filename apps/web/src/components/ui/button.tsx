import { forwardRef, type ButtonHTMLAttributes } from 'react';
import { cn } from '@/lib/cn';

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'gold-outline';
type Size = 'sm' | 'md' | 'lg' | 'icon';

/** Executive Neo-Luxury Studio buttons: burnished warm amber-gold primary & frosted glass secondary. */
const variants: Record<Variant, string> = {
  primary:
    'bg-gradient-to-b from-[#F5C663] via-[#E5A736] to-[#C8881A] text-[#14110A] font-semibold shadow-[0_8px_20px_-6px_rgba(229,167,54,0.55),inset_0_1px_0_rgba(255,255,255,0.45)] hover:brightness-[1.06]',
  secondary:
    'border border-line/80 bg-surface/80 text-ink shadow-2xs hover:border-gold/40 hover:bg-surface dark:border-white/10 dark:bg-white/[0.06] dark:hover:bg-white/[0.11]',
  ghost: 'text-gold-strong hover:bg-gold/10 dark:text-gold',
  danger:
    'bg-gradient-to-b from-[#F45B69] to-[#D62839] text-white font-semibold shadow-[0_6px_18px_-6px_rgba(214,40,57,0.55)] hover:brightness-110',
  'gold-outline':
    'border border-gold/35 bg-gold/12 text-gold-strong font-semibold hover:bg-gold/22 dark:text-gold',
};

const sizes: Record<Size, string> = {
  sm: 'h-8 px-3.5 text-[13px] gap-1.5',
  md: 'h-10 px-[18px] text-sm gap-2',
  lg: 'h-12 px-6 text-[15px] gap-2.5',
  icon: 'h-10 w-10 p-0',
};

export const Button = forwardRef<
  HTMLButtonElement,
  ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: Size }
>(function Button({ className, variant = 'primary', size = 'md', disabled, ...props }, ref) {
  return (
    <button
      ref={ref}
      disabled={disabled}
      className={cn(
        'inline-flex select-none items-center justify-center rounded-full font-medium tracking-[-0.01em]',
        'transition-[transform,background-color,filter,box-shadow] duration-200 ease-spring',
        'active:scale-[0.97] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-gold/30',
        'disabled:pointer-events-none disabled:opacity-40',
        variants[variant],
        sizes[size],
        className,
      )}
      {...props}
    />
  );
});
