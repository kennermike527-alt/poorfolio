# Poorfolio Motion System (v1)

## Why
Purposeful motion improves clarity, affordance, and perceived polish without adding noise.

## Principles
1. Clarity over decoration
2. Immediate feedback on user intent
3. Preserve context during transitions
4. Accessibility first (reduced motion)
5. Performance budgeted effects only

## Tokens

### Duration (ms)
- instant: `80`
- fast: `140`
- normal: `220`
- slow: `320`
- emphasis: `500`

### Easing
- standard: `cubic-bezier(0.2, 0, 0, 1)`
- enter: `cubic-bezier(0, 0, 0, 1)`
- exit: `cubic-bezier(0.4, 0, 1, 1)`

### Spring presets
- soft: `{ damping: 20, stiffness: 180 }`
- medium: `{ damping: 24, stiffness: 240 }`
- stiff: `{ damping: 30, stiffness: 320 }`

### Press scale
- pressed: `0.96`
- rest: `1.00`

## Reduced motion policy
- Disable confetti and non-essential flourish effects
- Prefer opacity over large transforms
- Cap durations to <= `120ms`
- Disable auto-looping decorative animations

## Celebration policy
- Only milestone events (first position, major PnL milestone)
- Max `3` celebrations per session
- Cooldown `60s` minimum

### Poorfolio confetti trigger (current implementation)
Confetti is intentionally one-time and only unlocks after:
1. User adds first portfolio position
2. User performs a manual refresh (tap Refresh or pull-to-refresh)

Then the app celebrates once and persists completion to local storage.

## Do / Don’t
### Do
- Animate user-triggered state changes
- Keep transitions short and consistent
- Pair key commit actions with subtle haptic feedback

### Don’t
- No strobing/flashing effects
- No persistent background particle motion
- No stacked concurrent animations on one element

---

## Reference snippets

### Web confetti (throttled)
```tsx
import confetti from "canvas-confetti";

let lastFire = 0;
const COOLDOWN_MS = 60_000;

export function fireCelebration() {
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const now = Date.now();
  if (reduce || now - lastFire < COOLDOWN_MS) return;

  lastFire = now;
  confetti({
    particleCount: 120,
    spread: 70,
    origin: { y: 0.7 },
    disableForReducedMotion: true,
  });
}
```

### Web swipe card (Motion)
```tsx
import { motion } from "motion/react";

export function SwipeCard() {
  return (
    <motion.div
      drag="x"
      dragConstraints={{ left: -120, right: 120 }}
      whileDrag={{ scale: 1.02 }}
      style={{ width: 280, padding: 16, borderRadius: 16, background: "white" }}
    >
      Swipe me
    </motion.div>
  );
}
```

### RN press animation (Reanimated)
```tsx
import { Pressable, Text } from "react-native";
import Animated, { useSharedValue, useAnimatedStyle, withSpring } from "react-native-reanimated";

export function PressableButton() {
  const s = useSharedValue(1);
  const style = useAnimatedStyle(() => ({ transform: [{ scale: s.value }] }));

  return (
    <Pressable onPressIn={() => (s.value = withSpring(0.96))} onPressOut={() => (s.value = withSpring(1))}>
      <Animated.View style={[{ padding: 12, borderRadius: 10, backgroundColor: "#eee" }, style]}>
        <Text>Tap me</Text>
      </Animated.View>
    </Pressable>
  );
}
```

### RN swipe row (Gesture Handler + Reanimated)
```tsx
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, { useSharedValue, useAnimatedStyle, withSpring } from "react-native-reanimated";

export function SwipeRow() {
  const x = useSharedValue(0);
  const pan = Gesture.Pan()
    .onUpdate((e) => { x.value = e.translationX; })
    .onEnd(() => { x.value = withSpring(0); });

  const style = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));

  return (
    <GestureDetector gesture={pan}>
      <Animated.View style={[{ padding: 16, borderRadius: 12, backgroundColor: "white" }, style]} />
    </GestureDetector>
  );
}
```

### Android Compose confetti (ConfettiKit)
```kotlin
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import io.github.vinceglb.confettikit.ConfettiKit
import io.github.vinceglb.confettikit.models.Emitter
import io.github.vinceglb.confettikit.models.Party
import kotlin.time.Duration.Companion.seconds

@Composable
fun ConfettiScreen() {
    ConfettiKit(
        modifier = Modifier.fillMaxSize(),
        parties = listOf(
            Party(emitter = Emitter(duration = 2.seconds).perSecond(80))
        )
    )
}
```

### Android Compose swipe (draggable + offset)
```kotlin
import androidx.compose.foundation.gestures.Orientation
import androidx.compose.foundation.gestures.draggable
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.offset
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.IntOffset
import kotlin.math.roundToInt

@Composable
fun SwipeBox() {
    var rawX by remember { mutableFloatStateOf(0f) }

    Box(
        modifier = Modifier
            .offset { IntOffset(rawX.roundToInt(), 0) }
            .draggable(
                orientation = Orientation.Horizontal,
                state = rememberDraggableState { delta -> rawX += delta },
                onDragStopped = { rawX = 0f }
            )
    )
}
```

### Android Compose press animation (animateFloatAsState)
```kotlin
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.spring
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.scale
import androidx.compose.foundation.clickable
import androidx.compose.material3.Text

@Composable
fun PressableTextButton(onClick: () -> Unit) {
    var pressed by remember { mutableStateOf(false) }
    val s by animateFloatAsState(
        targetValue = if (pressed) 0.96f else 1f,
        animationSpec = spring(),
        label = "press"
    )

    Text(
        text = "Tap",
        modifier = Modifier
            .scale(s)
            .clickable(
                onClick = onClick,
                onClickLabel = "Tap"
            )
    )
}
```

### Flutter confetti (burst)
```dart
import 'package:confetti/confetti.dart';
import 'package:flutter/material.dart';

class ConfettiDemo extends StatefulWidget {
  const ConfettiDemo({super.key});

  @override
  State<ConfettiDemo> createState() => _ConfettiDemoState();
}

class _ConfettiDemoState extends State<ConfettiDemo> {
  late final ConfettiController _controller =
      ConfettiController(duration: const Duration(milliseconds: 700));

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      body: Stack(
        alignment: Alignment.topCenter,
        children: [
          Center(
            child: ElevatedButton(
              onPressed: () => _controller.play(),
              child: const Text('Celebrate'),
            ),
          ),
          ConfettiWidget(
            confettiController: _controller,
            blastDirectionality: BlastDirectionality.explosive,
            numberOfParticles: 50,
            emissionFrequency: 0.0,
          ),
        ],
      ),
    );
  }
}
```
