// Steps of 8. 4 is only for a tight gap on one line. Use these instead of ad-hoc margin/padding numbers.
export const spacing = {
  xs: 4,
  sm: 8,
  lg: 16,
  xl: 24,
  xxl: 32,
  xxxl: 48,
} as const;

export type SpacingToken = keyof typeof spacing;
