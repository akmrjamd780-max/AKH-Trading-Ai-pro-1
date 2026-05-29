import { useMemo, useRef, useState } from "react";
import { View, Text, PanResponder, type GestureResponderEvent, type PanResponderGestureState } from "react-native";
import Svg, { G, Line, Rect, Path, Text as SvgText, Circle, Defs, LinearGradient, Stop } from "react-native-svg";

import { useColors } from "@/contexts/ThemeContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { formatPrice, formatTime } from "@/lib/format";
import { symbolMeta } from "@/lib/symbols";
import type { FVGZone, MarketSymbol, OrderBlock, StructurePoint, SupportResistance } from "@/lib/types";
import type { ChartLayers } from "./IndicatorPanel";

interface FibOverlay {
  high?: number;
  low?: number;
  swingHigh?: number;
  swingLow?: number;
  levels: { ratio: number; price: number; label?: string }[];
}

interface ChartProps {
  analysis: import("@/lib/analysisEngine").DeepAnalysis;
  symbol: MarketSymbol;
  width: number;
  height: number;
  layers: ChartLayers;
  setup?: { entry: number; sl: number; tp1: number; tp2: number; tp3: number; direction: "BUY" | "SELL" } | null;
  showHeader?: boolean;
  fib?: FibOverlay | null;
  livePrice?: number;
}

const PRICE_AXIS_W = 66;
const TIME_AXIS_H = 24;
const VOLUME_RATIO = 0.16;
const RSI_RATIO = 0.13;

export function CandleChart({
  analysis, symbol, width, height, layers, setup, showHeader = true, fib, livePrice,
}: ChartProps) {
  const c = useColors();
  const { t } = useLanguage();
  const meta = symbolMeta(symbol);
  const candles = analysis.candles;

  const [visible, setVisible] = useState({ start: Math.max(0, candles.length - 80), count: 80 });
  const pinchRef = useRef<{ startCount: number; startDist: number; centerStart: number } | null>(null);
  const [crosshair, setCrosshair] = useState<{ x: number; y: number } | null>(null);
  const dragRef = useRef<{ startStart: number; startX: number } | null>(null);

  const headerH = showHeader ? 56 : 0;
  const chartTotalH = Math.max(160, height - headerH);
  const volH = layers.volume ? chartTotalH * VOLUME_RATIO : 0;
  const rsiH = layers.rsi ? chartTotalH * RSI_RATIO : 0;
  const priceH = chartTotalH - volH - rsiH - TIME_AXIS_H;
  const plotW = width - PRICE_AXIS_W;

  const visibleCandles = candles.slice(visible.start, visible.start + visible.count);
  const candleW = plotW / Math.max(visibleCandles.length, 1);
  const bodyW = Math.max(1.5, candleW * 0.7);

  const { yMin, yMax, priceToY, yToPrice } = useMemo(() => {
    let lo = Infinity, hi = -Infinity;
    for (const cd of visibleCandles) { lo = Math.min(lo, cd.low); hi = Math.max(hi, cd.high); }
    if (layers.bb) {
      const sIdx = visible.start, eIdx = visible.start + visibleCandles.length;
      analysis.indicators.bb.upper.slice(sIdx, eIdx).forEach((v) => (hi = Math.max(hi, v)));
      analysis.indicators.bb.lower.slice(sIdx, eIdx).forEach((v) => (lo = Math.min(lo, v)));
    }
    if (setup) {
      lo = Math.min(lo, setup.sl, setup.tp1, setup.entry);
      hi = Math.max(hi, setup.tp3, setup.entry);
    }
    if (livePrice) { lo = Math.min(lo, livePrice); hi = Math.max(hi, livePrice); }
    // Include OBs in view range
    for (const ob of analysis.orderBlocks) {
      if (!ob.mitigated) { lo = Math.min(lo, ob.bottom); hi = Math.max(hi, ob.top); }
    }
    const pad = (hi - lo) * 0.09 || hi * 0.001;
    const yMin = lo - pad, yMax = hi + pad;
    const range = Math.max(yMax - yMin, 1e-9);
    const priceToY = (p: number) => ((yMax - p) / range) * priceH;
    const yToPrice = (y: number) => yMax - (y / priceH) * range;
    return { yMin, yMax, priceToY, yToPrice };
  }, [visibleCandles, layers.bb, analysis.indicators.bb, analysis.orderBlocks, setup, livePrice, priceH, visible.start]);

  const volMax = useMemo(() => {
    let m = 0;
    for (const cd of visibleCandles) m = Math.max(m, cd.volume);
    return m || 1;
  }, [visibleCandles]);

  const gridLines = useMemo(() => {
    const lines: number[] = [];
    const range = yMax - yMin;
    const niceStep = niceNumber(range / 5);
    let p = Math.ceil(yMin / niceStep) * niceStep;
    while (p <= yMax) { lines.push(p); p += niceStep; }
    return lines;
  }, [yMin, yMax]);

  const pan = useMemo(() =>
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderGrant: (e: GestureResponderEvent) => {
        const touches = e.nativeEvent.touches;
        if (touches && touches.length >= 2) {
          const dx = touches[0]!.pageX - touches[1]!.pageX;
          const dy = touches[0]!.pageY - touches[1]!.pageY;
          const dist = Math.sqrt(dx * dx + dy * dy);
          pinchRef.current = { startCount: visible.count, startDist: Math.max(1, dist), centerStart: visible.start };
          dragRef.current = null; setCrosshair(null); return;
        }
        const { locationX, locationY } = e.nativeEvent;
        if (locationX < plotW && locationY < priceH) setCrosshair({ x: locationX, y: locationY });
        dragRef.current = { startStart: visible.start, startX: locationX };
      },
      onPanResponderMove: (e, g: PanResponderGestureState) => {
        const touches = e.nativeEvent.touches;
        if (touches && touches.length >= 2 && pinchRef.current) {
          const dx = touches[0]!.pageX - touches[1]!.pageX;
          const dy = touches[0]!.pageY - touches[1]!.pageY;
          const dist = Math.sqrt(dx * dx + dy * dy);
          const ratio = Math.max(1, dist) / pinchRef.current.startDist;
          const newCount = clamp(Math.round(pinchRef.current.startCount / ratio), 20, candles.length);
          const center = pinchRef.current.centerStart + pinchRef.current.startCount / 2;
          const newStart = clamp(Math.round(center - newCount / 2), 0, Math.max(0, candles.length - newCount));
          if (newCount !== visible.count || newStart !== visible.start) setVisible({ start: newStart, count: newCount });
          return;
        }
        const { locationX, locationY } = e.nativeEvent;
        if (locationX < plotW && locationY < priceH) setCrosshair({ x: locationX, y: locationY });
        if (dragRef.current) {
          const dxBars = Math.round(-g.dx / candleW);
          const newStart = clamp(dragRef.current.startStart + dxBars, 0, candles.length - visible.count);
          if (newStart !== visible.start) setVisible({ ...visible, start: newStart });
        }
      },
      onPanResponderRelease: () => {
        dragRef.current = null; pinchRef.current = null;
        setTimeout(() => setCrosshair(null), 1200);
      },
    }),
  [visible, candleW, plotW, priceH, candles.length]);

  const last = candles[candles.length - 1]!;
  const prev = candles[candles.length - 25] ?? candles[0]!;
  const displayClose = livePrice ?? last.close;
  const changePct = ((displayClose - prev.close) / prev.close) * 100;
  const isUp = displayClose >= last.open;

  const hoveredIdx = crosshair ? Math.floor(crosshair.x / candleW) : -1;
  const hoveredCandle = hoveredIdx >= 0 && hoveredIdx < visibleCandles.length ? visibleCandles[hoveredIdx] : null;
  const emaColors = [c.primary, c.accent, c.bullish, c.bearish];

  // Visible time range for OB/zone filtering
  const visStart = visibleCandles[0]?.time ?? 0;

  return (
    <View style={{ width, height }}>
      {showHeader && (
        <View style={{
          height: headerH, paddingHorizontal: 14,
          flexDirection: "row", alignItems: "center", justifyContent: "space-between",
          borderBottomWidth: 1, borderBottomColor: c.border,
        }}>
          <View>
            <Text style={{ color: c.foreground, fontFamily: "Inter_700Bold", fontSize: 16 }}>{symbol}</Text>
            <Text style={{ color: c.mutedForeground, fontSize: 11, marginTop: 1 }}>{meta.display}</Text>
          </View>
          <View style={{ alignItems: "flex-end" }}>
            <Text style={{ color: isUp ? c.bullish : c.bearish, fontFamily: "Inter_700Bold", fontSize: 16 }}>
              {formatPrice(displayClose, meta.decimals)}
            </Text>
            <Text style={{ color: isUp ? c.bullish : c.bearish, fontSize: 11 }}>
              {changePct >= 0 ? "+" : ""}{changePct.toFixed(2)}%
            </Text>
          </View>
        </View>
      )}

      <View {...pan.panHandlers}>
        <Svg width={width} height={chartTotalH}>
          <Defs>
            <LinearGradient id="bbFill" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor={c.accent} stopOpacity={0.07} />
              <Stop offset="1" stopColor={c.accent} stopOpacity={0.02} />
            </LinearGradient>
            <LinearGradient id="premiumFill" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor={c.bearish} stopOpacity={0.06} />
              <Stop offset="1" stopColor={c.bearish} stopOpacity={0.01} />
            </LinearGradient>
            <LinearGradient id="discountFill" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor={c.bullish} stopOpacity={0.01} />
              <Stop offset="1" stopColor={c.bullish} stopOpacity={0.06} />
            </LinearGradient>
          </Defs>

          {/* Background */}
          <Rect x={0} y={0} width={width} height={chartTotalH} fill={c.card} />

          {/* Premium / Discount zones */}
          {analysis.premiumDiscount && (() => {
            const pd = analysis.premiumDiscount!;
            const yEq = priceToY(pd.eq);
            const yTop = priceToY(pd.swingHigh);
            const yBottom = priceToY(pd.swingLow);
            if (yTop < 0 && yBottom > priceH) return null;
            return (
              <G>
                {/* Premium zone (top half) */}
                <Rect x={0} y={Math.max(0, yTop)} width={plotW} height={Math.min(priceH, yEq) - Math.max(0, yTop)}
                  fill="url(#premiumFill)" />
                {/* Discount zone (bottom half) */}
                <Rect x={0} y={Math.max(0, yEq)} width={plotW} height={Math.min(priceH, yBottom) - Math.max(0, yEq)}
                  fill="url(#discountFill)" />
                {/* EQ line */}
                <Line x1={0} x2={plotW} y1={yEq} y2={yEq} stroke={c.primary} strokeWidth={0.8} strokeDasharray="6,4" opacity={0.5} />
                <SvgText x={4} y={yEq - 3} fontSize={8} fill={c.primary} opacity={0.7}>EQ</SvgText>
              </G>
            );
          })()}

          {/* Kill Zone boxes */}
          {analysis.killZones.filter((kz) => kz.high !== kz.low).map((kz, i) => {
            const yTop = priceToY(kz.high);
            const yBot = priceToY(kz.low);
            if (yTop > priceH || yBot < 0) return null;
            return (
              <G key={`kz${i}`}>
                <Rect x={0} y={Math.max(0, yTop)} width={plotW}
                  height={Math.min(priceH, yBot) - Math.max(0, yTop)}
                  fill={kz.color} opacity={kz.active ? 0.07 : 0.03} />
                {kz.active && (
                  <Line x1={0} x2={plotW} y1={yTop} y2={yTop} stroke={kz.color} strokeWidth={0.6} strokeDasharray="3,4" opacity={0.5} />
                )}
              </G>
            );
          })}

          {/* Grid */}
          {gridLines.map((p, i) => {
            const y = priceToY(p);
            return (
              <G key={`g${i}`}>
                <Line x1={0} x2={plotW} y1={y} y2={y} stroke={c.border} strokeWidth={0.5} strokeDasharray="2,3" />
                <SvgText x={plotW + 6} y={y + 3} fontSize={9} fill={c.mutedForeground} fontFamily="Inter_500Medium">
                  {formatPrice(p, meta.decimals)}
                </SvgText>
              </G>
            );
          })}

          {/* Time grid */}
          {timeGridIndices(visibleCandles).map((idx) => {
            const x = idx * candleW + candleW / 2;
            return (
              <G key={`tg${idx}`}>
                <Line x1={x} x2={x} y1={0} y2={priceH + volH + rsiH} stroke={c.border} strokeWidth={0.4} strokeDasharray="2,4" />
                <SvgText x={x} y={priceH + volH + rsiH + 14} fontSize={9} fill={c.mutedForeground} textAnchor="middle">
                  {formatTime(visibleCandles[idx]!.time)}
                </SvgText>
              </G>
            );
          })}

          {/* Order Blocks */}
          {analysis.orderBlocks.filter((ob) => ob.startTime >= visStart - 1).map((ob, i) => {
            const yTop = priceToY(ob.top);
            const yBot = priceToY(ob.bottom);
            if (yTop > priceH || yBot < 0) return null;
            const obColor = ob.type === "bull" ? c.bullish : c.bearish;
            const opacity = ob.mitigated ? 0.04 : ob.sweepOB ? 0.25 : 0.15;
            const borderOpacity = ob.mitigated ? 0.2 : ob.sweepOB ? 0.9 : 0.7;
            const startIdx = visibleCandles.findIndex((cv) => cv.time >= ob.startTime);
            const xStart = startIdx >= 0 ? startIdx * candleW : 0;
            return (
              <G key={`ob${i}`}>
                <Rect x={xStart} y={Math.max(0, yTop)} width={plotW - xStart}
                  height={Math.max(2, Math.min(priceH, yBot) - Math.max(0, yTop))}
                  fill={obColor} opacity={opacity} />
                <Line x1={xStart} x2={plotW} y1={yTop} y2={yTop} stroke={obColor} strokeWidth={ob.sweepOB ? 1.2 : 0.7} opacity={borderOpacity} />
                <Line x1={xStart} x2={plotW} y1={yBot} y2={yBot} stroke={obColor} strokeWidth={ob.sweepOB ? 1.2 : 0.7} opacity={borderOpacity} />
                {!ob.mitigated && (
                  <G>
                    <Rect x={plotW - 46} y={priceToY(ob.mid) - 7} width={44} height={13} rx={3}
                      fill={obColor} opacity={0.88} />
                    <SvgText x={plotW - 24} y={priceToY(ob.mid) + 3} fontSize={8} fill="#fff" textAnchor="middle" fontFamily="Inter_700Bold">
                      {ob.type === "bull" ? "OB+" : "OB-"}{ob.sweepOB ? "*" : ""}
                    </SvgText>
                  </G>
                )}
              </G>
            );
          })}

          {/* Bollinger Bands */}
          {layers.bb && (() => {
            const sIdx = visible.start;
            const upper = analysis.indicators.bb.upper.slice(sIdx, sIdx + visibleCandles.length);
            const lower = analysis.indicators.bb.lower.slice(sIdx, sIdx + visibleCandles.length);
            const middle = analysis.indicators.bb.middle.slice(sIdx, sIdx + visibleCandles.length);
            let pUp = "", pDn = "";
            upper.forEach((v, i) => (pUp += `${i === 0 ? "M" : "L"}${i * candleW + candleW / 2},${priceToY(v)} `));
            for (let i = lower.length - 1; i >= 0; i--) pDn += `L${i * candleW + candleW / 2},${priceToY(lower[i]!)} `;
            let pMid = "";
            middle.forEach((v, i) => (pMid += `${i === 0 ? "M" : "L"}${i * candleW + candleW / 2},${priceToY(v)} `));
            return (
              <G>
                <Path d={`${pUp} ${pDn} Z`} fill="url(#bbFill)" />
                <Path d={pUp} stroke={c.accent} strokeWidth={1} fill="none" opacity={0.6} />
                <Path d={pMid} stroke={c.accent} strokeWidth={0.8} fill="none" opacity={0.6} strokeDasharray="3,3" />
              </G>
            );
          })()}

          {/* FVG zones */}
          {layers.fvg && analysis.fvgs.map((z, i) => renderFVG(z, i, visibleCandles, candleW, priceToY, c))}

          {/* S/R levels */}
          {layers.sr && [...analysis.zones.support, ...analysis.zones.resistance].map((z, i) => (
            <G key={`sr${i}`}>
              <Line x1={0} x2={plotW} y1={priceToY(z.price)} y2={priceToY(z.price)}
                stroke={z.type === "support" ? c.bullish : c.bearish} strokeWidth={0.8} strokeDasharray="4,3" opacity={0.6} />
              <Rect x={plotW - 38} y={priceToY(z.price) - 8} width={36} height={14} rx={3}
                fill={z.type === "support" ? c.bullish : c.bearish} opacity={0.85} />
              <SvgText x={plotW - 20} y={priceToY(z.price) + 2} fontSize={9} fill="#fff" textAnchor="middle" fontFamily="Inter_700Bold">
                {z.type === "support" ? "S" : "R"}{z.strength}
              </SvgText>
            </G>
          ))}

          {/* VWAP */}
          {layers.vwap && (() => {
            const sIdx = visible.start;
            const v = analysis.indicators.vwap.slice(sIdx, sIdx + visibleCandles.length);
            let p = "";
            v.forEach((val, i) => (p += `${i === 0 ? "M" : "L"}${i * candleW + candleW / 2},${priceToY(val)} `));
            return <Path d={p} stroke={c.primary} strokeWidth={1.4} fill="none" opacity={0.85} />;
          })()}

          {/* EMA lines */}
          {layers.ema && analysis.indicators.ema.map((line, idx) => {
            const sIdx = visible.start;
            const slice = line.values.slice(sIdx, sIdx + visibleCandles.length);
            let p = "";
            slice.forEach((v, i) => (p += `${i === 0 ? "M" : "L"}${i * candleW + candleW / 2},${priceToY(v)} `));
            return <Path key={`ema${line.period}`} d={p} stroke={emaColors[idx % emaColors.length]!} strokeWidth={1.2} fill="none" opacity={0.85} />;
          })}

          {/* Fibonacci levels */}
          {layers.fib && fib && fib.levels.map((lv, idx) => {
            const y = priceToY(lv.price);
            if (y < 0 || y > priceH) return null;
            return (
              <G key={`fib${idx}`}>
                <Line x1={0} x2={plotW} y1={y} y2={y} stroke={c.primary} strokeWidth={0.6} strokeDasharray="3,4" opacity={0.5} />
                <Rect x={2} y={y - 6} width={36} height={11} rx={2} fill={c.primary} opacity={0.85} />
                <SvgText x={4} y={y + 2} fontSize={8} fill={c.primaryForeground} fontFamily="Inter_700Bold">
                  {(lv.ratio * 100).toFixed(1)}%
                </SvgText>
              </G>
            );
          })}

          {/* Candles */}
          {visibleCandles.map((cd, i) => {
            const x = i * candleW + candleW / 2;
            const up = cd.close >= cd.open;
            const col = up ? c.bullish : c.bearish;
            const yO = priceToY(cd.open), yC = priceToY(cd.close);
            const yH = priceToY(cd.high), yL = priceToY(cd.low);
            return (
              <G key={`cd${i}`}>
                <Line x1={x} x2={x} y1={yH} y2={yL} stroke={col} strokeWidth={1} />
                <Rect x={x - bodyW / 2} y={Math.min(yO, yC)} width={bodyW} height={Math.max(1, Math.abs(yO - yC))} fill={col} rx={0.5} />
              </G>
            );
          })}

          {/* Structure markers */}
          {layers.structure && analysis.structure.map((s, i) =>
            renderStructure(s, i, visibleCandles, candleW, priceToY, c)
          )}

          {/* Setup lines */}
          {setup && (() => {
            const labels = [
              { y: priceToY(setup.entry), color: c.foreground, text: `Entry ${formatPrice(setup.entry, meta.decimals)}` },
              { y: priceToY(setup.sl), color: c.bearish, text: `SL ${formatPrice(setup.sl, meta.decimals)}` },
              { y: priceToY(setup.tp1), color: c.bullish, text: `TP1 ${formatPrice(setup.tp1, meta.decimals)}` },
              { y: priceToY(setup.tp2), color: c.bullish, text: `TP2 ${formatPrice(setup.tp2, meta.decimals)}` },
              { y: priceToY(setup.tp3), color: c.bullish, text: `TP3 ${formatPrice(setup.tp3, meta.decimals)}` },
            ];
            return (
              <G>
                {labels.map((l, i) => (
                  <G key={`stp${i}`}>
                    <Line x1={0} x2={plotW} y1={l.y} y2={l.y} stroke={l.color} strokeWidth={1} strokeDasharray="2,2" opacity={0.7} />
                    <Rect x={2} y={l.y - 7} width={64} height={13} rx={2} fill={l.color} opacity={0.92} />
                    <SvgText x={4} y={l.y + 3} fontSize={9} fill="#fff" fontFamily="Inter_700Bold">{l.text}</SvgText>
                  </G>
                ))}
              </G>
            );
          })()}

          {/* Live price line */}
          {livePrice && (() => {
            const y = priceToY(livePrice);
            if (y < 0 || y > priceH) return null;
            const livePriceUp = livePrice >= last.open;
            return (
              <G>
                <Line x1={0} x2={plotW} y1={y} y2={y} stroke={livePriceUp ? c.bullish : c.bearish} strokeWidth={1.2} strokeDasharray="1,2" opacity={0.9} />
                <Rect x={plotW + 1} y={y - 9} width={64} height={17} rx={3} fill={livePriceUp ? c.bullish : c.bearish} />
                <SvgText x={plotW + 5} y={y + 5} fontSize={10} fill="#fff" fontFamily="Inter_700Bold">
                  {formatPrice(livePrice, meta.decimals)}
                </SvgText>
              </G>
            );
          })()}

          {/* Last candle close (fallback) */}
          {!livePrice && (() => {
            const y = priceToY(last.close);
            return (
              <G>
                <Line x1={0} x2={plotW} y1={y} y2={y} stroke={isUp ? c.bullish : c.bearish} strokeWidth={0.8} strokeDasharray="3,3" opacity={0.6} />
                <Rect x={plotW + 1} y={y - 8} width={64} height={16} rx={3} fill={isUp ? c.bullish : c.bearish} />
                <SvgText x={plotW + 5} y={y + 4} fontSize={10} fill="#fff" fontFamily="Inter_700Bold">
                  {formatPrice(last.close, meta.decimals)}
                </SvgText>
              </G>
            );
          })()}

          {/* Volume */}
          {layers.volume && (
            <G y={priceH}>
              <Rect x={0} y={0} width={plotW} height={volH} fill={c.background} opacity={0.5} />
              {visibleCandles.map((cd, i) => {
                const x = i * candleW + candleW / 2;
                const h = (cd.volume / volMax) * (volH - 4);
                return (
                  <Rect key={`v${i}`} x={x - bodyW / 2} y={volH - h - 2} width={bodyW} height={h}
                    fill={cd.close >= cd.open ? c.bullish : c.bearish} opacity={0.55} />
                );
              })}
            </G>
          )}

          {/* RSI subplot */}
          {layers.rsi && (
            <G y={priceH + volH}>
              <Rect x={0} y={0} width={plotW} height={rsiH} fill={c.background} opacity={0.5} />
              <Line x1={0} x2={plotW} y1={rsiH * 0.3} y2={rsiH * 0.3} stroke={c.bearish} strokeWidth={0.4} strokeDasharray="2,3" opacity={0.5} />
              <Line x1={0} x2={plotW} y1={rsiH * 0.7} y2={rsiH * 0.7} stroke={c.bullish} strokeWidth={0.4} strokeDasharray="2,3" opacity={0.5} />
              {(() => {
                const sIdx = visible.start;
                const v = analysis.indicators.rsi.slice(sIdx, sIdx + visibleCandles.length);
                let p = "";
                v.forEach((val, i) => { const y = rsiH - (val / 100) * rsiH; p += `${i === 0 ? "M" : "L"}${i * candleW + candleW / 2},${y} `; });
                return <Path d={p} stroke={c.primary} strokeWidth={1.2} fill="none" />;
              })()}
              <SvgText x={4} y={11} fontSize={9} fill={c.mutedForeground} fontFamily="Inter_500Medium">
                RSI {Math.round(analysis.indicators.rsi[analysis.indicators.rsi.length - 1] || 0)}
              </SvgText>
            </G>
          )}

          {/* Crosshair */}
          {crosshair && (
            <G>
              <Line x1={crosshair.x} x2={crosshair.x} y1={0} y2={priceH + volH + rsiH} stroke={c.foreground} strokeWidth={0.5} strokeDasharray="3,3" opacity={0.7} />
              <Line x1={0} x2={plotW} y1={crosshair.y} y2={crosshair.y} stroke={c.foreground} strokeWidth={0.5} strokeDasharray="3,3" opacity={0.7} />
              <Circle cx={crosshair.x} cy={crosshair.y} r={3} fill={c.primary} />
              <Rect x={plotW + 1} y={crosshair.y - 8} width={64} height={16} rx={3} fill={c.foreground} />
              <SvgText x={plotW + 5} y={crosshair.y + 4} fontSize={10} fill={c.background} fontFamily="Inter_700Bold">
                {formatPrice(yToPrice(crosshair.y), meta.decimals)}
              </SvgText>
              {hoveredCandle && (
                <G>
                  <Rect x={crosshair.x - 36} y={priceH + volH + rsiH + 1} width={72} height={14} rx={2} fill={c.foreground} />
                  <SvgText x={crosshair.x} y={priceH + volH + rsiH + 11} fontSize={9} fill={c.background} textAnchor="middle" fontFamily="Inter_600SemiBold">
                    {formatTime(hoveredCandle.time, true)}
                  </SvgText>
                </G>
              )}
            </G>
          )}
        </Svg>

        {/* OHLC tooltip */}
        {hoveredCandle && (
          <View style={{
            position: "absolute", top: 6, left: 8,
            backgroundColor: c.card, borderColor: c.border,
            borderWidth: 1, borderRadius: 8,
            paddingHorizontal: 8, paddingVertical: 6,
            flexDirection: "row", gap: 10,
          }}>
            {(["open", "high", "low", "close"] as const).map((k) => (
              <View key={k}>
                <Text style={{ color: c.mutedForeground, fontSize: 9 }}>{k.toUpperCase()}</Text>
                <Text style={{ color: c.foreground, fontFamily: "Inter_700Bold", fontSize: 11 }}>
                  {formatPrice(hoveredCandle[k], meta.decimals)}
                </Text>
              </View>
            ))}
          </View>
        )}
      </View>
    </View>
  );
}

// ===== helpers =====
function clamp(v: number, lo: number, hi: number) { return Math.max(lo, Math.min(hi, v)); }

function niceNumber(range: number): number {
  if (range <= 0) return 1;
  const exp = Math.floor(Math.log10(range));
  const f = range / Math.pow(10, exp);
  const nf = f < 1.5 ? 1 : f < 3 ? 2 : f < 7 ? 5 : 10;
  return nf * Math.pow(10, exp);
}

function timeGridIndices(visible: { time: number }[]): number[] {
  if (visible.length < 6) return [];
  const step = Math.floor(visible.length / 5);
  const arr: number[] = [];
  for (let i = step; i < visible.length - 2; i += step) arr.push(i);
  return arr;
}

function renderFVG(z: FVGZone, i: number, visible: { time: number }[], candleW: number, priceToY: (p: number) => number, c: any) {
  const startIdx = visible.findIndex((v) => v.time >= z.startTime);
  if (startIdx < 0) return null;
  const x = startIdx * candleW;
  const y = priceToY(z.top);
  const h = priceToY(z.bottom) - y;
  const w = (visible.length - startIdx) * candleW;
  return <Rect key={`fvg${i}`} x={x} y={y} width={w} height={h} fill={z.type === "bull" ? c.bullish : c.bearish} opacity={0.1} />;
}

function renderStructure(s: StructurePoint, i: number, visible: { time: number }[], candleW: number, priceToY: (p: number) => number, c: any) {
  const idx = visible.findIndex((v) => v.time === s.time);
  if (idx < 0) return null;
  const x = idx * candleW + candleW / 2;
  const y = priceToY(s.price);
  const isUp = s.kind === "bos_up" || s.kind === "choch_up";
  const isChoch = s.kind === "choch_up" || s.kind === "choch_down";
  const label = (isChoch ? "CH" : "BOS") + (isUp ? "↑" : "↓");
  return (
    <G key={`st${i}`}>
      <Line x1={x - 4} x2={x + 4} y1={y} y2={y} stroke={isUp ? c.bullish : c.bearish} strokeWidth={1.5} />
      <Rect x={x - 18} y={isUp ? y + 4 : y - 18} width={36} height={14} rx={2} fill={isUp ? c.bullish : c.bearish} opacity={0.95} />
      <SvgText x={x} y={isUp ? y + 14 : y - 8} fontSize={8} fill="#fff" textAnchor="middle" fontFamily="Inter_700Bold">{label}</SvgText>
    </G>
  );
}

export type { ChartLayers };
