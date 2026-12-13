import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { Platform, View } from 'react-native';
import { spacing } from '../theme/tokens';

// Android can wrap Tab inside a scrolling list before reaching a sibling
// toolbar. Move the actions into the focused row, keeping a single copy.
export function useComparisonActions(buttons: ReactNode) {
  const [owner, setOwner] = useState<string | null>(null);
  return { toolbar: owner === null ? buttons : null, buttons, owner, setOwner };
}

export type ComparisonActions = ReturnType<typeof useComparisonActions>;

export function ComparisonChoice({ children, actions }: { children: ReactNode; actions: ComparisonActions }) {
  const { owner, setOwner, buttons } = actions;
  const id = useId();
  const blur = useRef<number | null>(null);
  function cancelBlur() {
    if (blur.current !== null) cancelAnimationFrame(blur.current);
    blur.current = null;
  }

  useEffect(() => () => {
    cancelBlur();
    // A filter or list virtualization may unmount the row without a blur.
    if (owner === id) setOwner(current => current === id ? null : current);
  }, [id, owner, setOwner]);

  if (Platform.OS !== 'android') return <>{children}</>;
  return <View style={{ gap: spacing.sm }} onFocus={() => {
    cancelBlur();
    setOwner(id);
  }} onBlur={() => {
    // Moving between buttons in this group also fires blur.
    cancelBlur();
    blur.current = requestAnimationFrame(() => setOwner(current => current === id ? null : current));
  }}>
    {children}
    {owner === id ? buttons : null}
  </View>;
}
