export const buttonVariants = ['primary', 'accent', 'secondary', 'ghost', 'danger'] as const;
export type ButtonVariant = (typeof buttonVariants)[number];

export const buttonSizes = ['sm', 'md', 'lg'] as const;
export type ButtonSize = (typeof buttonSizes)[number];

export function buttonClass(variant: ButtonVariant = 'primary', size: ButtonSize = 'md'): string {
  const sizeClass = size === 'md' ? '' : ` dk-btn-${size}`;
  return `dk-btn dk-btn-${variant}${sizeClass}`;
}
