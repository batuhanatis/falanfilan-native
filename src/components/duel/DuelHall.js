import { t as translateUI } from "../../i18n/core";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { View, Text, TouchableOpacity, Pressable, StyleSheet, Animated, Easing, AccessibilityInfo } from "react-native";
import { ChevronDown, ChevronRight } from "lucide-react-native";
import { FONTS } from "../../theme/fonts";
import { GoldWash, SALON } from "../salon/SalonKit";
import { hapticSelection } from "../../utils/haptics";

// Gişe: Pellix Play'deki bütün düello oyunları tek kartta. Kapalıyken kartın sağında dört düello
// bileti elde tutulan kartlar gibi üst üste duruyor; dokununca biletler yelpaze gibi açılıyor ve kart
// aşağı doğru uzayıp dört seçeneği (bilet satırları) sırayla gösteriyor. Tekrar dokununca kapanıyor.
// Yükseklik içerik ölçülerek açılıyor (her platformda aynı); "hareketi azalt" açıksa animasyonsuz.
//
// options: [{ key, icon, eyebrow, title, sub, badge, hot, onPress }]
// summary: kapalı kartın altındaki rozet ({ text, hot }).
export default function DuelHall({ c, options, summary, title, eyebrow, sub, defaultOpen = false }) {
  const s = useMemo(() => makeStyles(c), [c]);
  const [open, setOpen] = useState(defaultOpen);
  const [contentH, setContentH] = useState(0);
  const [reduce, setReduce] = useState(false);
  const height = useRef(new Animated.Value(defaultOpen ? 1 : 0)).current; // JS sürücüsü (yükseklik)
  const fan = useRef(new Animated.Value(defaultOpen ? 1 : 0)).current; // yerel sürücü (biletler)
  const rows = useRef(options.map(() => new Animated.Value(defaultOpen ? 1 : 0))).current;
  while (rows.length < options.length) rows.push(new Animated.Value(open ? 1 : 0));

  useEffect(() => { AccessibilityInfo.isReduceMotionEnabled().then(setReduce).catch(() => {}); }, []);

  function toggle() {
    const next = !open;
    setOpen(next);
    hapticSelection();
    const to = next ? 1 : 0;
    if (reduce) {
      height.setValue(to); fan.setValue(to); rows.forEach((r) => r.setValue(to));
      return;
    }
    Animated.timing(height, { toValue: to, duration: next ? 380 : 260, easing: next ? Easing.out(Easing.cubic) : Easing.in(Easing.cubic), useNativeDriver: false }).start();
    Animated.spring(fan, { toValue: to, useNativeDriver: true, damping: 12, stiffness: 170 }).start();
    if (next) {
      rows.forEach((r) => r.setValue(0));
      Animated.stagger(60, rows.map((r) => Animated.timing(r, { toValue: 1, duration: 260, delay: 90, easing: Easing.out(Easing.cubic), useNativeDriver: true }))).start();
    } else {
      rows.forEach((r) => Animated.timing(r, { toValue: 0, duration: 140, useNativeDriver: true }).start());
    }
  }

  const chevron = fan.interpolate({ inputRange: [0, 1], outputRange: ["0deg", "180deg"] });
  const panelHeight = height.interpolate({ inputRange: [0, 1], outputRange: [0, contentH] });
  const stack = options.slice(0, 4);
  const spread = (i) => {
    const mid = (stack.length - 1) / 2;
    const k = i - mid;
    return {
      transform: [
        { translateX: fan.interpolate({ inputRange: [0, 1], outputRange: [k * 11, k * 23] }) },
        { translateY: fan.interpolate({ inputRange: [0, 1], outputRange: [Math.abs(k) * 3, Math.abs(k) * 5 - 6] }) },
        { rotate: fan.interpolate({ inputRange: [0, 1], outputRange: [`${k * 7}deg`, `${k * 13}deg`] }) },
      ],
    };
  };

  return (
    <View style={[s.card, open && s.cardOpen]}>
      <GoldWash height={170} />
      <Pressable onPress={toggle} style={({ pressed }) => [s.head, pressed && s.pressed]} accessibilityRole="button" accessibilityState={{ expanded: open }} accessibilityLabel={title} accessibilityHint={translateUI(open ? "Seçenekleri gizler" : "Düello seçeneklerini açar")}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={s.eyebrow}>{eyebrow}</Text>
          <Text style={s.title}>{title}</Text>
          <Text style={s.sub}>{sub}</Text>
        </View>
        <View style={s.fan} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          {stack.map((o, i) => {
            const Icon = o.icon;
            return (
              <Animated.View key={o.key} style={[s.mini, o.hot && s.miniHot, { zIndex: i }, spread(i)]}>
                <Text style={s.miniNo}>{`0${i + 1}`}</Text>
                <View style={s.miniPerf} />
                <Icon size={15} color={c.accent} />
              </Animated.View>
            );
          })}
        </View>
      </Pressable>
      <Pressable onPress={toggle} style={s.footRow} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        {!!summary && <View style={[s.pill, summary.hot && s.pillHot]}><Text style={[s.pillText, summary.hot && s.pillTextHot]}>{summary.text}</Text></View>}
        <View style={{ flex: 1 }} />
        <Text style={s.toggleText}>{translateUI(open ? "Gizle" : "Seçenekleri gör")}</Text>
        <Animated.View style={{ transform: [{ rotate: chevron }] }}><ChevronDown size={16} color={c.accent} /></Animated.View>
      </Pressable>

      <Animated.View style={{ height: panelHeight, overflow: "hidden" }} accessibilityElementsHidden={!open} importantForAccessibility={open ? "auto" : "no-hide-descendants"}>
        <View style={s.panel} onLayout={(e) => setContentH(e.nativeEvent.layout.height)}>
          {options.map((o, i) => {
            const Icon = o.icon;
            const r = rows[i];
            return (
              <Animated.View key={o.key} style={{ opacity: r, transform: [{ translateY: r.interpolate({ inputRange: [0, 1], outputRange: [12, 0] }) }] }}>
                <TouchableOpacity style={[s.ticket, o.hot && s.ticketHot]} onPress={o.onPress} activeOpacity={0.86} disabled={!open} accessibilityRole="button" accessibilityLabel={o.title}>
                  <View style={s.stub}>
                    <View style={s.stubIcon}><Icon size={18} color={c.accent} /></View>
                    <Text style={s.stubNo}>{`0${i + 1}`}</Text>
                  </View>
                  <View style={s.perf} />
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={s.tEyebrow} numberOfLines={1}>{o.eyebrow}</Text>
                    <Text style={s.tTitle} numberOfLines={1}>{o.title}</Text>
                    {!!o.sub && <Text style={s.tSub} numberOfLines={2}>{o.sub}</Text>}
                    {!!o.badge && <View style={[s.tBadge, o.hot && s.tBadgeHot]}><Text style={[s.tBadgeText, o.hot && s.tBadgeTextHot]}>{o.badge}</Text></View>}
                  </View>
                  <ChevronRight size={17} color={o.hot ? c.accent : c.dim} />
                </TouchableOpacity>
              </Animated.View>
            );
          })}
        </View>
      </Animated.View>
    </View>
  );
}

function makeStyles(c) {
  return StyleSheet.create({
    card: { borderRadius: 18, backgroundColor: c.surface, borderWidth: 1, borderColor: SALON.goldLine, overflow: "hidden", marginBottom: 12 },
    cardOpen: { borderColor: c.accent },
    head: { flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 18, paddingTop: 18, paddingBottom: 4 },
    eyebrow: { color: c.accent, fontFamily: FONTS.monoMedium, fontSize: 9.5, letterSpacing: 1.2 },
    title: { color: c.text, fontFamily: FONTS.marquee, fontSize: 32, lineHeight: 35, marginTop: 3 },
    sub: { color: c.dim, fontSize: 12, lineHeight: 17, marginTop: 4 },
    fan: { width: 112, height: 96, alignItems: "center", justifyContent: "center" },
    // Mini bilet: üstte numara, delikli çizgi, altta oyunun simgesi. İçerik sola yaslı; yelpazede
    // biletler üst üste bindiği için her biletin görünen kısmı sol yarısı.
    mini: { position: "absolute", width: 44, height: 62, borderRadius: 7, backgroundColor: c.surface2, borderWidth: 1, borderColor: SALON.goldLine, paddingTop: 7, paddingLeft: 6, alignItems: "flex-start", shadowColor: "#000", shadowOpacity: 0.35, shadowRadius: 6, shadowOffset: { width: 0, height: 3 }, elevation: 3 },
    miniHot: { borderColor: c.accent },
    miniNo: { color: c.dim, fontFamily: FONTS.monoMedium, fontSize: 8, letterSpacing: 0.6 },
    miniPerf: { alignSelf: "stretch", height: 0, borderTopWidth: 1, borderStyle: "dashed", borderColor: SALON.goldLine, marginTop: 6, marginBottom: 8, marginRight: 6 },
    pressed: { opacity: 0.88 },
    footRow: { flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 18, paddingTop: 8, paddingBottom: 16 },
    pill: { borderRadius: 999, paddingHorizontal: 9, paddingVertical: 4, borderWidth: 1, borderColor: SALON.goldLine },
    pillHot: { backgroundColor: c.accent, borderColor: c.accent },
    pillText: { color: c.accent, fontFamily: FONTS.monoMedium, fontSize: 8.5, letterSpacing: 0.7 },
    pillTextHot: { color: SALON.onGold },
    toggleText: { color: c.accent, fontSize: 11.5, fontWeight: "800" },
    panel: { paddingHorizontal: 12, paddingBottom: 12, gap: 8 },
    ticket: { flexDirection: "row", alignItems: "center", gap: 11, backgroundColor: c.bg, borderRadius: 14, borderWidth: 1, borderColor: c.border, paddingVertical: 11, paddingHorizontal: 10 },
    ticketHot: { borderColor: c.accent },
    stub: { width: 44, alignItems: "center", gap: 5 },
    stubIcon: { width: 38, height: 38, borderRadius: 19, borderWidth: 1.5, borderColor: c.accent, alignItems: "center", justifyContent: "center", backgroundColor: c.surface },
    stubNo: { color: c.dim, fontFamily: FONTS.monoMedium, fontSize: 8.5, letterSpacing: 0.8 },
    perf: { width: 0, alignSelf: "stretch", borderLeftWidth: 1.5, borderStyle: "dashed", borderColor: c.border, marginVertical: 2 },
    tEyebrow: { color: c.accent, fontFamily: FONTS.monoMedium, fontSize: 8.5, letterSpacing: 0.9 },
    tTitle: { color: c.text, fontFamily: FONTS.marquee, fontSize: 21, lineHeight: 24, marginTop: 2 },
    tSub: { color: c.dim, fontSize: 11.5, lineHeight: 16, marginTop: 2 },
    tBadge: { alignSelf: "flex-start", marginTop: 6, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 3, borderWidth: 1, borderColor: SALON.goldLine },
    tBadgeHot: { backgroundColor: c.accent, borderColor: c.accent },
    tBadgeText: { color: c.accent, fontFamily: FONTS.monoMedium, fontSize: 8.5, letterSpacing: 0.6 },
    tBadgeTextHot: { color: SALON.onGold },
  });
}
