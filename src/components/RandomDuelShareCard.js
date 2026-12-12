import { t as translateUI } from "../i18n/core";
import React from "react";
import { View, Text, Image, StyleSheet } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { FONTS } from "../theme/fonts";

// Rastgele düello davet kartı (9:16, Instagram Story). Düello ve Günün Düellosu kartlarıyla aynı aile:
// koyu zemin, üstte altın spot, Big Shoulders başlık, DM Mono künye. Kartta paylaşanın 8 seçimi küçük
// afişler halinde; rakibin kimliği ve seçimleri yok. Link Instagram'ın Bağlantı çıkartmasıyla
// ekleniyor (ShareCardModal panoya kopyalıyor). 360x640 çiziliyor, 3x yakalanınca 1080x1920.
export const RD_CARD_WIDTH = 360;
export const RD_CARD_HEIGHT = 640;

const CREAM = "#f3ead8";
const DIM = "#8c8579";
const GOLD = "#c9a44c";

export default function RandomDuelShareCard({ picks = [], percent = null }) {
  const posters = picks.slice(0, 8);
  return (
    <View style={styles.card}>
      <LinearGradient colors={["rgba(201,164,76,0.28)", "rgba(201,164,76,0)"]} style={styles.spot} />
      <Text allowFontScaling={false} style={styles.kicker}>{translateUI("PELLIX · HANGİSİNİ SEÇERSİN?")}</Text>
      <Text allowFontScaling={false} style={styles.headline}>{translateUI("Benimle düello yap")}</Text>
      <Text allowFontScaling={false} style={styles.sub}>{translateUI("8 KART · AYNI SORULAR · UYUM YÜZDESİ")}</Text>

      {posters.length > 0 && (
        <View style={styles.grid}>
          {posters.map((m, i) => (
            <View key={`${m?.id || i}`} style={styles.tile}>
              {m?.poster ? <Image source={{ uri: m.poster }} style={styles.poster} /> : <View style={[styles.poster, styles.posterEmpty]} />}
            </View>
          ))}
        </View>
      )}
      <Text allowFontScaling={false} style={styles.gridLabel}>{translateUI("BENİM SEÇİMLERİM")}</Text>

      {percent != null && (
        <View style={styles.chip}>
          <Text allowFontScaling={false} style={styles.chipText}>{translateUI("Rastgele rakibimle %{0} uyum çıktı", { 0: percent })}</Text>
        </View>
      )}

      <View style={styles.foot}>
        <Text allowFontScaling={false} style={styles.footBig}>{translateUI("Sen hangisini seçerdin?")}</Text>
        <Text allowFontScaling={false} style={styles.footSmall}>{translateUI("LİNKE DOKUN, AYNI 8 KARTI OYNA")}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { width: RD_CARD_WIDTH, height: RD_CARD_HEIGHT, backgroundColor: "#100e10", paddingHorizontal: 24, paddingTop: 84, overflow: "hidden", alignItems: "center" },
  spot: { position: "absolute", left: 0, right: 0, top: 0, height: 340 },
  kicker: { color: GOLD, fontFamily: FONTS.monoMedium, fontSize: 10.5, letterSpacing: 2.2, textAlign: "center" },
  headline: { color: CREAM, fontFamily: FONTS.marquee, fontSize: 40, lineHeight: 44, textAlign: "center", marginTop: 6 },
  sub: { color: DIM, fontFamily: FONTS.monoMedium, fontSize: 9, letterSpacing: 1.4, textAlign: "center", marginTop: 4 },
  grid: { flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: 8, marginTop: 22, width: 4 * 66 + 3 * 8 },
  tile: { width: 66, borderRadius: 8, overflow: "hidden", borderWidth: 1, borderColor: "rgba(201,164,76,0.45)" },
  poster: { width: 66, height: 99, backgroundColor: "#1c1a24" },
  posterEmpty: { backgroundColor: "rgba(243,234,216,0.06)" },
  gridLabel: { color: DIM, fontFamily: FONTS.monoMedium, fontSize: 8.5, letterSpacing: 1.4, marginTop: 9 },
  chip: { marginTop: 14, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6, borderWidth: 1, borderColor: "rgba(201,164,76,0.45)" },
  chipText: { color: CREAM, fontSize: 11, fontWeight: "800" },
  foot: { position: "absolute", left: 0, right: 0, bottom: 86, alignItems: "center" },
  footBig: { color: CREAM, fontFamily: FONTS.marquee, fontSize: 28 },
  footSmall: { color: DIM, fontFamily: FONTS.monoMedium, fontSize: 9, letterSpacing: 1.4, marginTop: 4 },
});
