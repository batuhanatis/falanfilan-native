import { t as translateUI } from "../i18n/core";
import React from "react";
import { View, Text, Image, StyleSheet } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { FONTS } from "../theme/fonts";

// Rastgele düello davet kartı (9:16, Instagram Story). Düello ve Günün Düellosu kartlarıyla aynı aile:
// koyu zemin, üstte altın spot, Big Shoulders puan, DM Mono künye. Kartta yapım, paylaşanın puanı ve
// doğru sayısı var; sorular ve rakip yok. Link Instagram'ın Bağlantı çıkartmasıyla ekleniyor
// (ShareCardModal panoya kopyalıyor): açan arkadaş aynı 8 soruyu paylaşanın yarışına karşı cevaplıyor.
// 360x640 çiziliyor, 3x yakalanınca 1080x1920.
export const RD_CARD_WIDTH = 360;
export const RD_CARD_HEIGHT = 640;

const CREAM = "#f3ead8";
const DIM = "#8c8579";
const GOLD = "#c9a44c";

export default function RandomDuelShareCard({ title = null, score = 0, correct = 0 }) {
  return (
    <View style={styles.card}>
      <LinearGradient colors={["rgba(201,164,76,0.28)", "rgba(201,164,76,0)"]} style={styles.spot} />
      <Text allowFontScaling={false} style={styles.kicker}>{translateUI("PELLIX · FİLM & DİZİ DÜELLOSU")}</Text>
      <Text allowFontScaling={false} style={styles.headline}>{translateUI("Benimle düello yap")}</Text>
      {title?.poster ? <Image source={{ uri: title.poster }} style={styles.poster} /> : <View style={styles.noPoster} />}
      <Text allowFontScaling={false} style={[styles.title, !title?.poster && styles.titleBig]} numberOfLines={2}>{title?.title || ""}</Text>
      <Text allowFontScaling={false} style={styles.score}>{score}</Text>
      <Text allowFontScaling={false} style={styles.scoreLabel}>{translateUI("PUAN · 8 SORUDAN {0} DOĞRU", { 0: correct })}</Text>
      <View style={styles.foot}>
        <Text allowFontScaling={false} style={styles.footBig}>{translateUI("Sen kaç yaparsın?")}</Text>
        <Text allowFontScaling={false} style={styles.footSmall}>{translateUI("LİNKE DOKUN, AYNI 8 SORUYU CEVAPLA")}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { width: RD_CARD_WIDTH, height: RD_CARD_HEIGHT, backgroundColor: "#100e10", paddingHorizontal: 24, paddingTop: 84, overflow: "hidden", alignItems: "center" },
  spot: { position: "absolute", left: 0, right: 0, top: 0, height: 340 },
  kicker: { color: GOLD, fontFamily: FONTS.monoMedium, fontSize: 10.5, letterSpacing: 2.2, textAlign: "center" },
  headline: { color: CREAM, fontFamily: FONTS.marquee, fontSize: 40, lineHeight: 44, textAlign: "center", marginTop: 6 },
  poster: { width: 110, height: 165, borderRadius: 12, marginTop: 18, borderWidth: 1, borderColor: "rgba(201,164,76,0.55)", backgroundColor: "#1c1a24" },
  noPoster: { height: 40 },
  title: { color: CREAM, fontSize: 16, fontWeight: "900", textAlign: "center", marginTop: 10 },
  titleBig: { fontFamily: FONTS.marquee, fontWeight: undefined, fontSize: 34, lineHeight: 38 },
  score: { color: GOLD, fontFamily: FONTS.marquee, fontSize: 72, lineHeight: 76, textAlign: "center", marginTop: 6 },
  scoreLabel: { color: CREAM, fontFamily: FONTS.monoMedium, fontSize: 9.5, letterSpacing: 1.6, marginTop: -2 },
  foot: { position: "absolute", left: 0, right: 0, bottom: 86, alignItems: "center" },
  footBig: { color: CREAM, fontFamily: FONTS.marquee, fontSize: 28 },
  footSmall: { color: DIM, fontFamily: FONTS.monoMedium, fontSize: 9, letterSpacing: 1.4, marginTop: 4 },
});
