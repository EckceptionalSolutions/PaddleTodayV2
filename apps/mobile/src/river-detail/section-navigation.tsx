import { useReducedMotion } from '../hooks/use-reduced-motion';
import { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { foregroundRipple, spacing } from '../theme/tokens';
import { useThemedStyles } from '../theme/theme-provider';
import { createStyles } from './styles';

const DETAIL_SECTIONS = ['Today', 'Access', 'Reports', 'Outlook'] as const;
export type DetailSection = (typeof DETAIL_SECTIONS)[number];

export function useSectionNavigation() {
  const reducedMotion = useReducedMotion();
  const scrollRef = useRef<ScrollView | null>(null);
  const cameraViewportCheck = useRef<(() => void) | null>(null);
  const gaugeContextViewportCheck = useRef<(() => void) | null>(null);
  const sectionTabsYRef = useRef(0);
  const sectionTabsHeightRef = useRef(0);
  const sectionContentYRef = useRef(0);
  const pendingSectionScrollRef = useRef<DetailSection | null>(null);
  const [activeSection, setActiveSection] = useState<DetailSection>('Today');
  const [sectionTabsFloating, setSectionTabsFloating] = useState(false);
  useEffect(() => {
    if (pendingSectionScrollRef.current !== activeSection) {
      return;
    }

    const timeout = setTimeout(() => {
      scrollToSectionTop();
      pendingSectionScrollRef.current = null;
    }, 80);

    return () => clearTimeout(timeout);
  }, [activeSection]);

  function scrollToY(y: number) {
    requestAnimationFrame(() => {
      scrollRef.current?.scrollTo({
        y: Math.max(y - spacing.sm, 0),
        animated: !reducedMotion,
      });
    });
  }

  function handleDetailScroll(event: { nativeEvent: { contentOffset: { y: number } } }) {
    cameraViewportCheck.current?.();
    gaugeContextViewportCheck.current?.();
    const tabsTop = sectionTabsYRef.current;
    if (tabsTop <= 0) {
      return;
    }

    const nextFloating = event.nativeEvent.contentOffset.y >= tabsTop;
    setSectionTabsFloating((current) => (current === nextFloating ? current : nextFloating));
  }

  function scrollToSectionTop() {
    const sectionTop = sectionContentYRef.current || sectionTabsYRef.current;
    const stickyOffset = sectionTabsHeightRef.current + spacing.sm;
    scrollToY(Math.max(sectionTop - stickyOffset, 0));
  }

  function showSection(section: DetailSection) {
    pendingSectionScrollRef.current = section;
    if (section !== activeSection) {
      sectionContentYRef.current = 0;
    }
    setActiveSection(section);
    if (section === activeSection) {
      scrollToSectionTop();
      pendingSectionScrollRef.current = null;
    }
  }

  return {
    activeSection, setActiveSection, sectionTabsFloating, showSection, scrollRef,
    cameraViewportCheck, gaugeContextViewportCheck, sectionTabsYRef, sectionTabsHeightRef,
    sectionContentYRef, handleDetailScroll,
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
            style={[styles.sectionTab, selected ? styles.sectionTabSelected : null]}
            hitSlop={4}
            pressRetentionOffset={8}
            android_ripple={foregroundRipple}
            accessibilityRole="button"
            accessibilityLabel={`Show ${section} section`}
            accessibilityState={{ selected }}
            aria-pressed={selected}
            onPress={() => onSelect(section)}
          >
            <Text style={[styles.sectionTabText, selected ? styles.sectionTabTextSelected : null]}>{section}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}
