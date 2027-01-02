// RN 0.81 Android Fabric can reuse cached measurements from a different
// system font scale. Include the effective sizes in the measured style.
export function boardTextSize(style: { fontSize?: number; lineHeight?: number }, scale: number) {
  return {
    fontSize: (style.fontSize ?? 14) * scale,
    ...(style.lineHeight === undefined ? {} : { lineHeight: style.lineHeight * scale }),
  };
}
