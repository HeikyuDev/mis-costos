import { useState } from 'react';
import { Pressable, View } from 'react-native';
import Svg, { Circle, Line as SvgLine, Path } from 'react-native-svg';
import { Txt } from './components';
import { space } from './theme';
import { usePalette } from './theme-context';

export interface Bar {
  key: string;
  label: string;
  value: number;
  text: string;
  detail?: string;
}

/** Ranked bars. Every value is written out, so colour carries no meaning alone. */
export function BarList({ bars, max }: { bars: readonly Bar[]; max?: number }) {
  const palette = usePalette();
  const top = max ?? Math.max(...bars.map((bar) => bar.value), 0);
  return (
    <View style={{ gap: space.m }}>
      {bars.map((bar) => (
        <View key={bar.key} accessible accessibilityLabel={`${bar.label}: ${bar.text}${bar.detail ? `, ${bar.detail}` : ''}`} style={{ gap: space.xs }}>
          <View style={{ flexDirection: 'row', gap: space.m, alignItems: 'baseline' }}>
            <Txt style={{ flex: 1 }} numberOfLines={1}>{bar.label}</Txt>
            <Txt variant="strong" numeric>{bar.text}</Txt>
          </View>
          <View style={{ height: 8, borderRadius: 4, backgroundColor: palette.chartTrack }}>
            <View
              style={{
                height: 8, borderTopRightRadius: 4, borderBottomRightRadius: 4, backgroundColor: palette.chart,
                width: `${top > 0 ? Math.max(1, (bar.value / top) * 100) : 0}%`,
              }}
            />
          </View>
          {bar.detail && <Txt variant="small" tone="textMuted">{bar.detail}</Txt>}
        </View>
      ))}
    </View>
  );
}

const HEIGHT = 140;
const PAD = 10;

export function LineChart({ points, format, date }: {
  points: readonly { value: number; recordedAt: number }[];
  format(value: number): string;
  date(at: number): string;
}) {
  const palette = usePalette();
  const [width, setWidth] = useState(0);
  const [chosen, setChosen] = useState<number | null>(null);
  const selected = Math.min(chosen ?? points.length - 1, points.length - 1);

  const values = points.map((point) => point.value);
  const low = Math.min(...values);
  const high = Math.max(...values);
  const start = points[0]!.recordedAt;
  const span = points.at(-1)!.recordedAt - start;
  const xs = points.map((point, index) => {
    // Changes made moments apart would overlap on a real time scale.
    const ratio = span > 86_400_000 ? (point.recordedAt - start) / span : index / Math.max(1, points.length - 1);
    return PAD + ratio * (width - PAD * 2);
  });
  const ys = values.map((value) => (high === low ? HEIGHT / 2 : HEIGHT - PAD - ((value - low) / (high - low)) * (HEIGHT - PAD * 2)));
  // Steps, because a price holds until the next change.
  const path = xs.map((x, index) => (index ? `H${x.toFixed(1)}V${ys[index]!.toFixed(1)}` : `M${x.toFixed(1)} ${ys[0]!.toFixed(1)}`)).join('');
  const current = points[selected]!;

  function choose(x: number, y: number) {
    const distance = (index: number) => Math.hypot(xs[index]! - x, ys[index]! - y);
    setChosen(points.reduce((best, _, index) => (distance(index) < distance(best) ? index : best), 0));
  }

  return (
    <View style={{ gap: space.s }}>
      <View accessibilityLiveRegion="polite">
        <Txt variant="title" numeric>{format(current.value)}</Txt>
        <Txt variant="small" tone="textMuted">{date(current.recordedAt)}</Txt>
      </View>
      <Pressable
        accessibilityRole="image"
        accessibilityLabel={`Evolución de ${format(values[0]!)} a ${format(values.at(-1)!)}. Toque el gráfico para ver cada cambio.`}
        onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
        onPress={(event) => choose(event.nativeEvent.locationX, event.nativeEvent.locationY)}
        style={{ height: HEIGHT }}>
        {width > 0 && (
          <Svg width={width} height={HEIGHT} pointerEvents="none">
            <SvgLine x1={0} x2={width} y1={HEIGHT - 1} y2={HEIGHT - 1} stroke={palette.border} strokeWidth={1} />
            <SvgLine x1={xs[selected]} x2={xs[selected]} y1={0} y2={HEIGHT} stroke={palette.border} strokeWidth={1} />
            <Path d={path} stroke={palette.chart} strokeWidth={2} strokeLinejoin="round" fill="none" />
            {xs.map((x, index) => (
              <Circle
                key={index}
                cx={x}
                cy={ys[index]}
                r={index === selected ? 6 : 4}
                fill={index === selected ? palette.primary : palette.chart}
                stroke={palette.surface}
                strokeWidth={2}
              />
            ))}
          </Svg>
        )}
      </Pressable>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <Txt variant="small" tone="textMuted">{date(start)}</Txt>
        <Txt variant="small" tone="textMuted">{date(points.at(-1)!.recordedAt)}</Txt>
      </View>
    </View>
  );
}
