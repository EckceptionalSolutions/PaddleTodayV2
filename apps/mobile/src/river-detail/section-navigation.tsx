import { useReducedMotion } from '../hooks/use-reduced-motion';
import { useLayoutEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { foregroundRipple } from '../theme/tokens';
import { useThemedStyles } from '../theme/theme-provider';
import { createStyles } from './styles';

const DETAIL_SECTIONS = ['Today', 'Access', 'Reports', 'Outlook'] as const;
export type DetailSection = (typeof DETAIL_SECTIONS)[number];

export function useSectionNavigation() {
  const reducedMotion = useReducedMotion();
  const scrollRef = useRef<ScrollView | null>(null);
  const cameraViewportCheck = useRef<(() => void) | null>(null);
  const gaugeContextViewportCheck = useRef<(() => void) | null>(null);
  const overviewHeight = useRef(0);
  const titleHeight = useRef(0);
  const [compact, setCompact] = useState(false);
  const pendingSectionScrollRef = useRef<DetailSection | null>(null);
  const [activeSection, setActiveSection] = useState<DetailSection>('Today');

  // Align once when the new section commits. A delayed scroll can undo the
  // reader's next gesture, especially when moving to a short Reports section.
  useLayoutEffect(() => {
    if (pendingSectionScrollRef.current !== activeSection) return;
    pendingSectionScrollRef.current = null;
    scrollRef.current?.scrollTo({ y: overviewHeight.current, animated: !reducedMotion });
  }, [activeSection, reducedMotion]);

  function handleDetailScroll(event: { nativeEvent: { contentOffset: { y: number } } }) {
    cameraViewportCheck.current?.();
    gaugeContextViewportCheck.current?.();
    setCompact(titleHeight.current > 0 && event.nativeEvent.contentOffset.y >= titleHeight.current);
  }

  function showSection(section: DetailSection) {
    if (section === activeSection) {
      scrollRef.current?.scrollTo({ y: overviewHeight.current, animated: !reducedMotion });
      return;
    }
    pendingSectionScrollRef.current = section;
    setActiveSection(section);
  }

  return {
    activeSection, setActiveSection, compact, showSection, scrollRef,
    cameraViewportCheck, gaugeContextViewportCheck, overviewHeight, titleHeight, handleDetailScroll,
  };
}

export function DetailSectionTabs({
  activeSection,
  onSelect,
}: {
  activeSection: DetailSection;
  onSelect: (section: DetailSection) => void;
}) {
  const styles = useThemedStyles(createStyles);
  return (
    <View style={styles.sectionTabs}>
      {DETAIL_SECTIONS.map((section) => {
        const selected = activeSection === section;
        return (
          <Pressable
            key={section}
            style={styles.sectionTab}
            pressRetentionOffset={8}
            android_ripple={foregroundRipple}
            accessibilityRole="button"
            accessibilityLabel={`Show ${section} section`}
            accessibilityState={{ selected }}
            aria-pressed={selected}
            onPress={() => onSelect(section)}
          >
            <Text style={[styles.sectionTabText, selected ? styles.sectionTabTextSelected : null]}>{section}</Text>
            {selected ? <View style={styles.sectionTabSelected} /> : null}
          </Pressable>
        );
      })}
    </View>
  );
}
