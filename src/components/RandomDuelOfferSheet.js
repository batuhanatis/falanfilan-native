import { t as translateUI } from "../i18n/core";
import React, { useEffect, useRef } from "react";
import { Modal, View, Text, TouchableOpacity, StyleSheet, ActivityIndicator, TouchableWithoutFeedback, Animated, Easing, AccessibilityInfo } from "react-native";
import { MessageCircle, ShieldAlert, X } from "lucide-react-native";
import { useAppTheme } from "../context/ThemeContext";
import { FONTS } from "../theme/fonts";
import { GoldWash, SALON } from "./salon/SalonKit";
import DismissableSheet from "./DismissableSheet";

// Rastgele düello sohbet teklifi: bildirimden ya da sonuç ekranından açılıyor. Karşı taraf hâlâ anonim;
// kabul edersen ve o da kabul ettiyse sohbet açılıyor, isimler o zaman görünüyor. "Hayır" sessizce
// kapatıyor (karşı tarafa ret bildirimi gitmiyor, yalnızca sohbet açılmadı yazıyor).
// İki halka (sen ve o) açılışta birbirine yaklaşıyor, içlerinde iki skor (hareketi azalt açıksa sabit).
export default function RandomDuelOfferSheet({ match, busy, onAccept, onDecline, onReport, onClose }) {
  const { c } = useAppTheme();
  const styles = makeStyles(c);
  const you = match?.result?.you ?? 0;
  const them = match?.result?.them ?? 0;
  const title = match?.title?.title || "";
  const meet = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    let alive = true;
    AccessibilityInfo.isReduceMotionEnabled().then((reduce) => {
      if (!alive) return;
      if (reduce) { meet.setValue(1); return; }
      Animated.timing(meet, { toValue: 1, duration: 720, easing: Easing.bezier(0.34, 1.56, 0.64, 1), useNativeDriver: true }).start();
    }).catch(() => meet.setValue(1));
    return () => { alive = false; };
  }, [meet]);

  const left = meet.interpolate({ inputRange: [0, 1], outputRange: [-30, 0] });
  const right = meet.interpolate({ inputRange: [0, 1], outputRange: [30, 0] });

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <TouchableWithoutFeedback onPress={onClose}>
        <View style={styles.overlay}>
          <TouchableWithoutFeedback onPress={() => {}}>
            <DismissableSheet onClose={onClose} style={styles.sheet}>
              <GoldWash height={150} />
              <TouchableOpacity style={styles.close} onPress={onClose} accessibilityRole="button" accessibilityLabel={translateUI("Kapat")}>
                <X size={18} color={c.dim} />
              </TouchableOpacity>
              <View style={styles.rings} accessible accessibilityLabel={translateUI("Sen {0}, rakip {1}", { 0: you, 1: them })}>
                <Animated.View style={[styles.ring, styles.ringLeft, { transform: [{ translateX: left }] }]}>
                  <Text style={styles.ringScore}>{you}</Text><Text style={styles.ringWho}>{translateUI("SEN")}</Text>
                </Animated.View>
                <Animated.View style={[styles.ring, styles.ringRight, { transform: [{ translateX: right }] }]}>
                  <Text style={styles.ringScore}>{them}</Text><Text style={styles.ringWho}>{translateUI("RAKİP")}</Text>
                </Animated.View>
              </View>
              <Text style={styles.eyebrow}>{translateUI("RASTGELE DÜELLO")}</Text>
              <Text style={styles.title}>{translateUI("Biriyle {0} düellosu yaptınız", { 0: title })}</Text>
              <Text style={styles.sub}>{translateUI("Sohbet etmek ister misin? İkiniz de kabul ederseniz sohbet açılır; o zamana kadar adın ve profilin gizli kalır.")}</Text>

              <TouchableOpacity style={styles.primary} onPress={onAccept} disabled={busy} accessibilityRole="button">
                {busy ? <ActivityIndicator color={SALON.onGold} /> : <><MessageCircle size={16} color={SALON.onGold} /><Text style={styles.primaryText}>{translateUI("Kabul et")}</Text></>}
              </TouchableOpacity>
              <TouchableOpacity style={styles.secondary} onPress={onDecline} disabled={busy} accessibilityRole="button">
                <Text style={styles.secondaryText}>{translateUI("Hayır, teşekkürler")}</Text>
              </TouchableOpacity>
              {!!onReport && (
                <TouchableOpacity style={styles.report} onPress={onReport} disabled={busy} accessibilityRole="button">
                  <ShieldAlert size={13} color={c.dim} />
                  <Text style={styles.reportText}>{translateUI("Engelle ya da şikâyet et")}</Text>
                </TouchableOpacity>
              )}
            </DismissableSheet>
          </TouchableWithoutFeedback>
        </View>
      </TouchableWithoutFeedback>
    </Modal>
  );
}

function makeStyles(c) {
  return StyleSheet.create({
    overlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.55)", justifyContent: "flex-end" },
    sheet: { backgroundColor: c.surface, borderTopLeftRadius: 22, borderTopRightRadius: 22, borderWidth: 1, borderColor: SALON.goldLine, paddingHorizontal: 22, paddingTop: 18, paddingBottom: 34, overflow: "hidden", alignItems: "center" },
    close: { position: "absolute", right: 14, top: 14, padding: 6, zIndex: 3 },
    rings: { width: 190, height: 92, alignItems: "center", justifyContent: "center", marginTop: 6 },
    // İki halka (sen ve o) birbirine yaklaşıp kesişiyor; kesişim uyumu temsil ediyor.
    ring: { position: "absolute", top: 4, width: 84, height: 84, borderRadius: 42, borderWidth: 2, borderColor: c.accent, backgroundColor: SALON.goldTint, alignItems: "center", justifyContent: "center" },
    ringLeft: { left: 14 },
    ringRight: { right: 14 },
    ringScore: { color: c.text, fontFamily: FONTS.marquee, fontSize: 24, lineHeight: 26 },
    ringWho: { color: c.dim, fontFamily: FONTS.monoMedium, fontSize: 8, letterSpacing: 1 },
    eyebrow: { color: c.accent, fontFamily: FONTS.monoMedium, fontSize: 10, letterSpacing: 1.4, marginTop: 10 },
    title: { color: c.text, fontFamily: FONTS.marquee, fontSize: 28, lineHeight: 31, textAlign: "center", marginTop: 4 },
    sub: { color: c.dim, fontSize: 12.5, lineHeight: 18, textAlign: "center", marginTop: 6, paddingHorizontal: 6 },
    primary: { alignSelf: "stretch", minHeight: 48, marginTop: 18, borderRadius: 14, backgroundColor: c.accent, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 7 },
    primaryText: { color: SALON.onGold, fontSize: 13.5, fontWeight: "900" },
    secondary: { alignSelf: "stretch", minHeight: 46, marginTop: 9, borderRadius: 14, backgroundColor: c.surface2, borderWidth: 1, borderColor: c.border, alignItems: "center", justifyContent: "center" },
    secondaryText: { color: c.text, fontSize: 12.5, fontWeight: "800" },
    report: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 14, padding: 6 },
    reportText: { color: c.dim, fontSize: 11.5, fontWeight: "700" },
  });
}
