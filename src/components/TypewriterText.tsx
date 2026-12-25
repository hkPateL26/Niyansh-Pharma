import React, { useEffect, useState } from 'react';
import { StyleProp, Text, TextStyle } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';

interface TypewriterTextProps {
  text: string;
  speedMs?: number;
  style?: StyleProp<TextStyle>;
  numberOfLines?: number;
  allowFontScaling?: boolean;
}

/**
 * Smooth progressive typewriter-style reveal for search & AI summary snippets.
 * Respects system reduced-motion and cleans up its interval on unmount.
 */
export function TypewriterText({
  text,
  speedMs = 16,
  style,
  numberOfLines,
  allowFontScaling = false,
}: TypewriterTextProps) {
  const reducedMotion = useReducedMotion();
  const [displayed, setDisplayed] = useState(reducedMotion ? text : '');

  useEffect(() => {
    if (reducedMotion || !text) {
      setDisplayed(text || '');
      return;
    }
    setDisplayed('');
    const step = text.length > 90 ? 3 : text.length > 45 ? 2 : 1;
    let idx = 0;
    const timer = setInterval(() => {
      idx = Math.min(text.length, idx + step);
      setDisplayed(text.slice(0, idx));
      if (idx >= text.length) {
        clearInterval(timer);
      }
    }, speedMs);
    return () => clearInterval(timer);
  }, [text, speedMs, reducedMotion]);

  return (
    <Text allowFontScaling={allowFontScaling} numberOfLines={numberOfLines} style={style}>
      {displayed}
    </Text>
  );
}
