import { t as translateUI } from "../i18n/core";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  View, Text, TouchableOpacity, StyleSheet, ScrollView, ActivityIndicator, Image, Animated, Easing,
  AccessibilityInfo, Alert, Modal, TouchableWithoutFeedback,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Shuffle, MessageCircle, Hourglass, Send, RotateCcw, MoreVertical, Flag, Ban, Check, Clock3, Lock, UserRound, ChevronRight } from "lucide-react-native";
import { useAppTheme } from "../context/ThemeContext";
import { useAuth } from "../context/AuthContext";
import { useWS } from "../context/WSContext";
import { randomDuelApi } from "../api/randomDuel";
import { FONTS } from "../theme/fonts";
import { GoldWash, GoldRing, SALON } from "../components/salon/SalonKit";
import ScreenHeader from "../components/ScreenHeader";
import DismissableSheet from "../components/DismissableSheet";
import ShareFan, { shareOptions } from "../components/salon/ShareFan";
import ShareCardModal from "../components/ShareCardModal";
import RandomDuelShareCard, { RD_CARD_HEIGHT } from "../components/RandomDuelShareCard";
import RandomDuelOfferSheet from "../components/RandomDuelOfferSheet";
import ReportUserModal from "../components/ReportUserModal";
import RetryImage from "../components/RetryImage";
import { avatarOr } from "../utils/avatar";
import { hapticLight, hapticSuccess, hapticSelection } from "../utils/haptics";

// Rastgele düello (eşzamansız): tanımadığın biriyle aynı 8 "hangisini seçersin" kartı. Rakip, aynı
// seti daha önce oynamış gerçek bir kullanıcının kayıtlı cevapları; ikinizin aynı anda çevrimiçi
// olması gerekmiyor, sonuç anında. Havuz boşsa cevapların havuza girer ve biri seninle eşleşince
// bildirim gelir. Sohbet ancak ikiniz de kabul ederseniz açılır; o zamana kadar kimlikler gizli.
//
// Parametreler: matchId (bildirimden), invite (open.pellix.app/u/rd/<kod> linkinden).
export default function RandomDuelScreen({ navigation, route }) {
  const { c } = useAppTheme();
  const { auth } = useAuth();
  const { subscribe } = useWS() || {};
  const insets = useSafeAreaInsets();
  const styles = useMemo(() => makeStyles(c, insets), [c, insets.bottom]);
  const [view, setView] = useState({ kind: "loading" });
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [offerOpen, setOfferOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [storyCard, setStoryCard] = useState(null);
  const [reduceMotion, setReduceMotion] = useState(false);
  const inviteCache = useRef({});
  const offerShownFor = useRef(null);
  const paramMatch = route?.params?.matchId ? String(route.params.matchId) : null;
  const paramInvite = route?.params?.invite ? String(route.params.invite) : null;

  useEffect(() => { AccessibilityInfo.isReduceMotionEnabled().then(setReduceMotion).catch(() => {}); }, []);

  const showMatch = useCallback((match) => {
    setView({ kind: "match", match });
    if (match?.chat?.state === "requested_by_them" && offerShownFor.current !== match.id) {
      offerShownFor.current = match.id;
      setOfferOpen(true);
    }
  }, []);

  const loadLobby = useCallback(async () => {
    try {
      const data = await randomDuelApi.overview(auth.token);
      setView({ kind: "lobby", data });
    } catch (e) {
      setView({ kind: "error", message: e.unavailable ? "Rastgele düello yakında burada." : e.message });
    }
  }, [auth.token]);

  const openMatch = useCallback(async (matchId) => {
    try {
      const { match } = await randomDuelApi.match(auth.token, matchId);
      showMatch(match);
    } catch (e) {
      setView({ kind: "error", message: e.message });
    }
  }, [auth.token, showMatch]);

  const openInvite = useCallback(async (code) => {
    try {
      const info = await randomDuelApi.inviteInfo(auth.token, code);
      if (info.matchId) return openMatch(info.matchId);
      setView({ kind: "invite", code, info });
    } catch (e) {
      setView({ kind: "error", message: e.message });
    }
  }, [auth.token, openMatch]);

  useEffect(() => {
    setView({ kind: "loading" });
    if (paramInvite) openInvite(paramInvite);
    else if (paramMatch) openMatch(paramMatch);
    else loadLobby();
  }, [paramInvite, paramMatch, openInvite, openMatch, loadLobby]);

  // Karşı taraf kabul edince / istek gönderince ekran kendiliğinden tazelensin.
  const viewRef = useRef(view);
  viewRef.current = view;
  useEffect(() => {
    if (!subscribe) return undefined;
    return subscribe((msg) => {
      if (msg?.type !== "random_duel_update") return;
      const v = viewRef.current;
      if (v.kind === "match" && String(v.match.id) === String(msg.matchId)) openMatch(v.match.id);
      else if (v.kind === "lobby") loadLobby();
    });
  }, [subscribe, openMatch, loadLobby]);

  async function start() {
    if (busy) return;
    setBusy(true);
    setNotice("");
    try {
      const { match } = await randomDuelApi.start(auth.token);
      hapticSelection();
      setView({ kind: "play", match, index: 0, answers: [] });
    } catch (e) {
      if (e.code === "hidden") setView((v) => (v.kind === "lobby" ? { ...v, data: { ...v.data, visible: false } } : v));
      setNotice(e.message);
    } finally {
      setBusy(false);
    }
  }

  async function startInvite(code) {
    if (busy) return;
    setBusy(true);
    try {
      const { match } = await randomDuelApi.inviteStart(auth.token, code);
      if (match.status === "playing") setView({ kind: "play", match, index: 0, answers: [] });
      else showMatch(match);
    } catch (e) {
      setNotice(e.message);
    } finally {
      setBusy(false);
    }
  }

  async function choose(movieId) {
    if (view.kind !== "play" || busy) return;
    hapticLight();
    const answers = [...view.answers];
    answers[view.index] = movieId;
    if (view.index < view.match.questions.length - 1) {
      setView({ ...view, answers, index: view.index + 1 });
      return;
    }
    setView({ ...view, answers });
    setBusy(true);
    try {
      const { match } = await randomDuelApi.submit(auth.token, view.match.id, answers);
      hapticSuccess();
      showMatch(match);
    } catch (e) {
      setNotice(e.message || "Seçimlerin gönderilemedi. Son karta tekrar dokun.");
    } finally {
      setBusy(false);
    }
  }

  async function chat(accept) {
    if (view.kind !== "match" || busy) return;
    setBusy(true);
    try {
      const { match } = await randomDuelApi.chat(auth.token, view.match.id, accept);
      if (accept) hapticSuccess();
      setOfferOpen(false);
      showMatch(match);
    } catch (e) {
      setOfferOpen(false);
      setNotice(e.message);
      openMatch(view.match.id);
    } finally {
      setBusy(false);
    }
  }

  function confirmBlock() {
    setMenuOpen(false);
    setOfferOpen(false);
    Alert.alert(
      translateUI("Engelle"),
      translateUI("Bu kişiyle bir daha eşleşmezsin, sohbet isteği de açılmaz. Emin misin?"),
      [
        { text: translateUI("Vazgeç"), style: "cancel" },
        {
          text: translateUI("Engelle"), style: "destructive",
          onPress: async () => {
            try {
              const { match } = await randomDuelApi.block(auth.token, view.match.id);
              setView({ kind: "match", match });
              setNotice(translateUI("Engellendi. Bu kişiyle bir daha eşleşmeyeceksin."));
            } catch (e) { setNotice(e.message); }
          },
        },
      ]
    );
  }

  async function inviteLink(matchId) {
    if (inviteCache.current[matchId]) return inviteCache.current[matchId];
    const data = await randomDuelApi.invite(auth.token, matchId);
    inviteCache.current[matchId] = data.url;
    return data.url;
  }

  function inviteOptions(match) {
    return shareOptions({
      prepare: async () => {
        const url = await inviteLink(match.id);
        return { message: translateUI("8 kartta \"hangisini seçersin?\" Benimle düello yap, uyumumuz kaç çıkacak?"), url };
      },
      card: async () => {
        try {
          const url = await inviteLink(match.id);
          setStoryCard({ url, picks: (match.pairs || []).map((p) => (p.mine === p.left?.id ? p.left : p.right)), percent: match.result?.percent ?? null });
        } catch (e) { setNotice(e.message); }
      },
      cardLabel: translateUI("Hikâye"),
    });
  }

  function goChat(match) {
    navigation.navigate("ProfileChat", {
      chatId: match.chat.chatId,
      friendId: match.other.id,
      friendName: match.other.name,
      friendAvatar: avatarOr(match.other.avatarUrl, match.other.id),
    });
  }

  const header = (right = null) => (
    <ScreenHeader title={translateUI("Rastgele Düello")} subtitle={translateUI("Tanımadığın biriyle")} onBack={() => navigation.goBack()} right={right} />
  );

  if (view.kind === "loading") {
    return <View style={[styles.root, styles.center]}><ActivityIndicator color={c.accent} /></View>;
  }

  if (view.kind === "error") {
    return (
      <View style={styles.root}>
        {header()}
        <View style={styles.centerContent}>
          <GoldRing icon={Shuffle} size={60} iconSize={26} style={{ marginBottom: 14 }} />
          <Text style={styles.emptyTitle}>{translateUI("Şu an açılamadı")}</Text>
          <Text style={styles.emptyText}>{translateUI(view.message || "Bir şeyler ters gitti.")}</Text>
          <TouchableOpacity style={styles.secondaryBtn} onPress={() => { setView({ kind: "loading" }); loadLobby(); }}>
            <RotateCcw size={15} color={c.text} /><Text style={styles.secondaryBtnText}>{translateUI("Tekrar dene")}</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  if (view.kind === "play") {
    return (
      <View style={styles.root}>
        {header()}
        <PlayView view={view} styles={styles} c={c} busy={busy} notice={notice} reduceMotion={reduceMotion} onChoose={choose} />
      </View>
    );
  }

  if (view.kind === "invite") {
    const { info, code } = view;
    return (
      <View style={styles.root}>
        {header()}
        <ScrollView contentContainerStyle={styles.content}>
          <View style={[styles.hero, { alignItems: "center" }]}>
            <GoldWash height={180} />
            <RetryImage source={{ uri: avatarOr(info.inviter?.avatarUrl, 0) }} style={styles.inviteAvatar} />
            <Text style={styles.heroEyebrow}>{translateUI("DÜELLO DAVETİ")}</Text>
            <Text style={[styles.heroTitle, { textAlign: "center" }]}>{info.own ? translateUI("Bu senin davet linkin") : translateUI("{0} seni düelloya çağırıyor", { 0: info.inviter?.name || translateUI("Arkadaşın") })}</Text>
            <Text style={[styles.heroSub, { textAlign: "center" }]}>
              {info.own
                ? translateUI("Linki bir arkadaşına gönder; aynı 8 kartı oynayınca uyumunuz çıkar.")
                : translateUI("8 kartta \"hangisini seçersin?\" Seçimlerin onun seçimleriyle karşılaştırılır, ortak ve farklı seçimleriniz çıkar.")}
            </Text>
          </View>
          {!!notice && <Text style={styles.notice}>{translateUI(notice)}</Text>}
          {!info.own && (
            <TouchableOpacity style={styles.primaryBtn} onPress={() => startInvite(code)} disabled={busy} accessibilityRole="button">
              {busy ? <ActivityIndicator color={SALON.onGold} /> : <><Shuffle size={16} color={SALON.onGold} /><Text style={styles.primaryBtnText}>{translateUI("Düelloyu oyna")}</Text></>}
            </TouchableOpacity>
          )}
          <TouchableOpacity style={styles.secondaryBtn} onPress={() => navigation.setParams({ invite: undefined, matchId: undefined })}>
            <Text style={styles.secondaryBtnText}>{translateUI("Rastgele düelloya geç")}</Text>
          </TouchableOpacity>
        </ScrollView>
      </View>
    );
  }

  if (view.kind === "match") {
    const m = view.match;
    const canModerate = m.hasOpponent && !m.blocked;
    return (
      <View style={styles.root}>
        {header(canModerate ? (
          <TouchableOpacity onPress={() => setMenuOpen(true)} style={{ padding: 4 }} accessibilityRole="button" accessibilityLabel={translateUI("Seçenekler")}>
            <MoreVertical size={18} color={c.text} />
          </TouchableOpacity>
        ) : null)}
        {m.status === "waiting"
          ? <WaitingView m={m} styles={styles} c={c} notice={notice} options={inviteOptions(m)} onAgain={start} onLobby={() => { setView({ kind: "loading" }); navigation.setParams({ matchId: undefined }); loadLobby(); }} busy={busy} />
          : <ResultView m={m} styles={styles} c={c} busy={busy} notice={notice} reduceMotion={reduceMotion} options={inviteOptions(m)}
              onRequest={() => chat(true)} onOpenOffer={() => setOfferOpen(true)} onChat={() => goChat(m)} onAgain={start} />}

        {offerOpen && m.chat.state === "requested_by_them" && (
          <RandomDuelOfferSheet match={m} busy={busy} onAccept={() => chat(true)} onDecline={() => chat(false)}
            onReport={() => { setOfferOpen(false); setMenuOpen(true); }} onClose={() => setOfferOpen(false)} />
        )}
        {menuOpen && (
          <ActionSheet styles={styles} c={c} onClose={() => setMenuOpen(false)} items={[
            { key: "report", icon: Flag, label: translateUI("Şikâyet et"), onPress: () => { setMenuOpen(false); setReportOpen(true); } },
            { key: "block", icon: Ban, label: translateUI("Engelle"), danger: true, onPress: confirmBlock },
          ]} />
        )}
        {reportOpen && (
          <ReportUserModal
            title={translateUI("Bu kişiyi şikâyet et")}
            onSubmit={(reason, details) => randomDuelApi.report(auth.token, m.id, reason, details)}
            onClose={() => setReportOpen(false)}
          />
        )}
        {storyCard && (
          <ShareCardModal onClose={() => setStoryCard(null)} shareMessage={translateUI("Benimle düello yap: {0}", { 0: storyCard.url })} shareUrl={storyCard.url}
            previewHeight={RD_CARD_HEIGHT} instagramStory={{ link: storyCard.url }}>
            <RandomDuelShareCard picks={storyCard.picks} percent={storyCard.percent} />
          </ShareCardModal>
        )}
      </View>
    );
  }

  // ---- lobi ----
  const data = view.data;
  return (
    <View style={styles.root}>
      {header()}
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.hero}>
          <GoldWash height={180} />
          <GoldRing icon={Shuffle} style={{ marginBottom: 14 }} />
          <Text style={styles.heroEyebrow}>{translateUI("EŞZAMANSIZ · TANIMADIĞIN BİRİYLE")}</Text>
          <Text style={styles.heroTitle}>{translateUI("Hangisini seçersin?")}</Text>
          <Text style={styles.heroSub}>{translateUI("8 kartta iki yapımdan birini seç. Seçimlerin, aynı kartları daha önce oynamış gerçek bir kullanıcının seçimleriyle karşılaştırılır; sonuç anında gelir.")}</Text>
          <View style={styles.ruleRow}><Lock size={13} color={c.accent} /><Text style={styles.ruleText}>{translateUI("İkiniz de kabul edene kadar adın ve profilin gizli kalır.")}</Text></View>
        </View>

        {!!notice && <Text style={styles.notice}>{translateUI(notice)}</Text>}

        {data.visible === false ? (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>{translateUI("Rakip havuzu sana kapalı")}</Text>
            <Text style={styles.cardSub}>{translateUI("Rastgele düello oynamak için seçimlerinin başka oyunculara anonim rakip olmasına izin vermelisin. İstediğin zaman Ayarlar'dan kapatabilirsin.")}</Text>
            <TouchableOpacity style={styles.primaryBtn} disabled={busy} onPress={async () => {
              setBusy(true);
              try { await randomDuelApi.setVisible(auth.token, true); setNotice(""); await loadLobby(); } catch (e) { setNotice(e.message); }
              setBusy(false);
            }}>
              <Check size={16} color={SALON.onGold} /><Text style={styles.primaryBtnText}>{translateUI("Havuza katıl")}</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <TouchableOpacity style={styles.primaryBtn} onPress={start} disabled={busy} accessibilityRole="button">
            {busy ? <ActivityIndicator color={SALON.onGold} /> : <><Shuffle size={16} color={SALON.onGold} /><Text style={styles.primaryBtnText}>{translateUI("Rastgele düello başlat")}</Text></>}
          </TouchableOpacity>
        )}
        {data.today && <Text style={styles.foot}>{translateUI("Bugün {0}/{1}", { 0: data.today.played, 1: data.today.limit })}</Text>}

        <Text style={styles.sectionLabel}>{translateUI("SON DÜELLOLARIN")}</Text>
        {data.matches.length === 0 ? (
          <View style={styles.emptyCard}>
            <Hourglass size={20} color={c.dim} />
            <Text style={styles.emptyText}>{translateUI("Henüz rastgele düello oynamadın. İlk kartları sen aç; biri aynı kartları oynayınca sonucunuz gelir.")}</Text>
          </View>
        ) : data.matches.map((m) => (
          <TouchableOpacity key={m.id} style={[styles.row, m.chat.state === "requested_by_them" && styles.rowHot]} onPress={() => { setView({ kind: "loading" }); openMatch(m.id); }} activeOpacity={0.82}>
            {m.other.anonymous
              ? <View style={styles.anonAvatar}><UserRound size={18} color={c.dim} /></View>
              : <RetryImage source={{ uri: avatarOr(m.other.avatarUrl, m.other.id) }} style={styles.avatar} />}
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={styles.rowTitle} numberOfLines={1}>{m.other.anonymous ? translateUI("Bir Pellix kullanıcısı") : m.other.name}</Text>
              <Text style={styles.rowSub} numberOfLines={1}>{rowStatus(m)}</Text>
            </View>
            {m.result ? <Text style={styles.pill}>{`%${m.result.percent}`}</Text> : <ChevronRight size={17} color={c.dim} />}
          </TouchableOpacity>
        ))}
      </ScrollView>
    </View>
  );
}

function rowStatus(m) {
  if (m.status === "waiting") return translateUI("Rakip bekleniyor · sonuç bildirimle gelecek");
  if (m.mode === "invite") return translateUI("Arkadaş daveti");
  switch (m.chat.state) {
    case "requested_by_them": return translateUI("Seninle sohbet etmek istiyor");
    case "requested_by_me": return translateUI("Sohbet isteğin gönderildi");
    case "open": return translateUI("Sohbet açık");
    case "closed": return translateUI("Sohbet açılmadı");
    case "expired": return translateUI("Sohbet isteğinin süresi doldu");
    default: return translateUI("Sonuç hazır");
  }
}

function hoursLeft(expiresAt) {
  if (!expiresAt) return null;
  return Math.max(0, Math.ceil((new Date(expiresAt).getTime() - Date.now()) / 3_600_000));
}

// ---- oyun: 8 kart ----
function PlayView({ view, styles, c, busy, notice, reduceMotion, onChoose }) {
  const q = view.match.questions[view.index];
  const total = view.match.questions.length;
  const enter = useRef(new Animated.Value(0)).current;
  const [picked, setPicked] = useState(null);
  const pickScale = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    setPicked(null);
    pickScale.setValue(1);
    if (reduceMotion) { enter.setValue(1); return; }
    enter.setValue(0);
    Animated.timing(enter, { toValue: 1, duration: 260, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [view.index, reduceMotion, enter, pickScale]);

  function press(movie) {
    if (busy || picked) return;
    setPicked(movie.id);
    if (reduceMotion) { onChoose(movie.id); return; }
    Animated.sequence([
      Animated.timing(pickScale, { toValue: 1.05, duration: 120, easing: Easing.out(Easing.quad), useNativeDriver: true }),
      Animated.timing(pickScale, { toValue: 1, duration: 120, easing: Easing.in(Easing.quad), useNativeDriver: true }),
    ]).start(() => onChoose(movie.id));
  }

  if (!q) return null;
  const slide = enter.interpolate({ inputRange: [0, 1], outputRange: [18, 0] });
  const card = (movie) => {
    const isPicked = picked === movie.id;
    const dimmed = picked && !isPicked;
    return (
      <Animated.View style={{ flex: 1, opacity: dimmed ? 0.35 : 1, transform: [{ scale: isPicked ? pickScale : 1 }] }}>
        <TouchableOpacity style={[styles.choice, isPicked && styles.choicePicked]} onPress={() => press(movie)} activeOpacity={0.9} disabled={busy || !!picked}
          accessibilityRole="button" accessibilityLabel={movie.title}>
          {movie.poster ? <Image source={{ uri: movie.poster }} style={styles.choicePoster} /> : <View style={styles.choicePoster} />}
          <Text style={styles.choiceTitle} numberOfLines={2}>{movie.title}</Text>
          <Text style={styles.choiceMeta}>{[movie.year, movie.type ? translateUI(movie.type) : null].filter(Boolean).join(" · ")}</Text>
        </TouchableOpacity>
      </Animated.View>
    );
  };

  return (
    <ScrollView contentContainerStyle={styles.playContent} showsVerticalScrollIndicator={false}>
      {!view.match.hasOpponent && view.index === 0 && (
        <View style={styles.banner}>
          <Hourglass size={14} color={c.accent} />
          <Text style={styles.bannerText}>{translateUI("Bu kartlarda şu an rakip yok. Oynarsan seçimlerin havuza girer; biri aynı kartları oynayınca sonucu bildirim olarak alırsın.")}</Text>
        </View>
      )}
      {view.match.mode === "invite" && view.index === 0 && (
        <View style={styles.banner}>
          <Send size={14} color={c.accent} />
          <Text style={styles.bannerText}>{translateUI("Seçimlerin {0} ile karşılaştırılacak.", { 0: view.match.other?.name || translateUI("arkadaşın") })}</Text>
        </View>
      )}
      <Text style={styles.progress}>{translateUI("{0} / {1}", { 0: view.index + 1, 1: total })}</Text>
      <View style={styles.progressTrack}>
        {view.match.questions.map((_, i) => <View key={i} style={[styles.progressDot, i < view.index && styles.progressDone, i === view.index && styles.progressNow]} />)}
      </View>
      <Animated.View style={{ opacity: enter, transform: [{ translateY: slide }] }}>
        <Text style={styles.question}>{translateUI("Hangisini seçersin?")}</Text>
        <Text style={styles.questionSub}>{translateUI("İlk içinden geleni seç. Doğru ya da yanlış yok.")}</Text>
        <View style={styles.choiceRow}>
          {card(q.left)}
          <View style={styles.vs} pointerEvents="none"><Text style={styles.vsText}>{translateUI("VS")}</Text></View>
          {card(q.right)}
        </View>
      </Animated.View>
      {busy && <ActivityIndicator style={{ marginTop: 18 }} color={c.accent} />}
      {!!notice && <Text style={styles.playError}>{translateUI(notice)}</Text>}
    </ScrollView>
  );
}

// ---- sonuç ----
function ResultView({ m, styles, c, busy, notice, reduceMotion, options, onRequest, onOpenOffer, onChat, onAgain }) {
  const pct = m.result?.percent ?? 0;
  const [shown, setShown] = useState(reduceMotion ? pct : 0);
  const count = useRef(new Animated.Value(0)).current;
  const same = (m.pairs || []).filter((p) => p.same);
  const diff = (m.pairs || []).filter((p) => p.same === false);
  const rows = useRef((m.pairs || []).map(() => new Animated.Value(reduceMotion ? 1 : 0))).current;

  useEffect(() => {
    if (reduceMotion) { setShown(pct); return undefined; }
    const id = count.addListener(({ value }) => setShown(Math.round(value)));
    Animated.timing(count, { toValue: pct, duration: 900, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start();
    Animated.stagger(70, rows.map((v) => Animated.timing(v, { toValue: 1, duration: 260, easing: Easing.out(Easing.cubic), useNativeDriver: true }))).start();
    return () => count.removeListener(id);
  }, [pct, reduceMotion, count, rows]);

  const verdict = pct >= 75 ? "Aynı rafın insanlarısınız" : pct >= 50 ? "Çoğu kartta buluştunuz" : pct >= 25 ? "Birkaç kartta buluştunuz" : "Bambaşka seçimler";
  const left = hoursLeft(m.chat.expiresAt);
  const fade = (i) => (rows[i] ? { opacity: rows[i], transform: [{ translateY: rows[i].interpolate({ inputRange: [0, 1], outputRange: [10, 0] }) }] } : null);
  const otherLabel = m.other.anonymous ? translateUI("Bir Pellix kullanıcısı") : m.other.name;

  return (
    <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
      <View style={[styles.hero, { alignItems: "center" }]}>
        <GoldWash height={190} />
        <Text style={styles.heroEyebrow}>{translateUI("UYUM")}</Text>
        <Text style={styles.resultPercent} accessibilityLabel={translateUI("%{0} uyum", { 0: pct })}>{`%${shown}`}</Text>
        <Text style={styles.resultLine}>{translateUI("{0} kartın {1} tanesinde aynı seçim", { 0: m.result?.total ?? 8, 1: m.result?.agreements ?? 0 })}</Text>
        <Text style={styles.resultVerdict}>{translateUI(verdict)}</Text>
        <View style={styles.otherChip}>
          {m.other.anonymous ? <Lock size={12} color={c.dim} /> : <RetryImage source={{ uri: avatarOr(m.other.avatarUrl, m.other.id) }} style={styles.otherAvatar} />}
          <Text style={styles.otherText}>{otherLabel}</Text>
        </View>
      </View>

      {!!notice && <Text style={styles.notice}>{translateUI(notice)}</Text>}

      {m.chat.state !== "unavailable" && (
        <View style={styles.card}>
          {m.chat.state === "none" && <>
            <Text style={styles.cardTitle}>{translateUI("Sohbet etmek ister misin?")}</Text>
            <Text style={styles.cardSub}>{translateUI("İsteğin karşı tarafa bildirim olarak gider. İkiniz de kabul ederseniz sohbet açılır; o zamana kadar ikinizin de kimliği gizli.")}</Text>
            <TouchableOpacity style={styles.primaryBtn} onPress={onRequest} disabled={busy} accessibilityRole="button">
              {busy ? <ActivityIndicator color={SALON.onGold} /> : <><MessageCircle size={16} color={SALON.onGold} /><Text style={styles.primaryBtnText}>{translateUI("Bu kişiyle sohbet isteği gönder")}</Text></>}
            </TouchableOpacity>
          </>}
          {m.chat.state === "requested_by_me" && <>
            <View style={styles.stateRow}><Clock3 size={15} color={c.accent} /><Text style={styles.cardTitle}>{translateUI("Sohbet isteğin gönderildi")}</Text></View>
            <Text style={styles.cardSub}>{left != null ? translateUI("{0} saat içinde kabul ederse sohbet açılır. Cevap gelmezse açılmaz.", { 0: left }) : translateUI("Kabul ederse sohbet açılır.")}</Text>
          </>}
          {m.chat.state === "requested_by_them" && <>
            <Text style={styles.cardTitle}>{translateUI("Seninle sohbet etmek istiyor")}</Text>
            <Text style={styles.cardSub}>{translateUI("Kabul edersen sohbet açılır ve isimleriniz görünür.")}</Text>
            <TouchableOpacity style={styles.primaryBtn} onPress={onOpenOffer} disabled={busy} accessibilityRole="button">
              <MessageCircle size={16} color={SALON.onGold} /><Text style={styles.primaryBtnText}>{translateUI("Cevap ver")}</Text>
            </TouchableOpacity>
          </>}
          {m.chat.state === "open" && <>
            <View style={styles.stateRow}><Check size={15} color={c.accent} /><Text style={styles.cardTitle}>{translateUI("İkiniz de kabul ettiniz")}</Text></View>
            <TouchableOpacity style={styles.primaryBtn} onPress={onChat} accessibilityRole="button">
              <MessageCircle size={16} color={SALON.onGold} /><Text style={styles.primaryBtnText}>{translateUI("{0} ile sohbete git", { 0: m.other.name })}</Text>
            </TouchableOpacity>
          </>}
          {(m.chat.state === "closed" || m.chat.state === "expired") && (
            <Text style={styles.cardSub}>{m.chat.state === "expired" ? translateUI("Sohbet isteğinin süresi doldu; sohbet açılmadı.") : translateUI("Sohbet açılmadı.")}</Text>
          )}
        </View>
      )}

      {same.length > 0 && <Text style={styles.sectionLabel}>{translateUI("ORTAK SEÇİMLER · {0}", { 0: same.length })}</Text>}
      {same.map((p) => {
        const movie = p.mine === p.left.id ? p.left : p.right;
        return (
          <Animated.View key={`s${p.index}`} style={[styles.pairRow, fade(p.index)]}>
            <Poster movie={movie} styles={styles} />
            <View style={{ flex: 1 }}>
              <Text style={styles.pairTitle} numberOfLines={2}>{movie.title}</Text>
              <Text style={styles.pairSub}>{translateUI("İkiniz de seçtiniz")}</Text>
            </View>
            <Check size={16} color={c.accent} />
          </Animated.View>
        );
      })}

      {diff.length > 0 && <Text style={styles.sectionLabel}>{translateUI("FARKLI SEÇİMLER · {0}", { 0: diff.length })}</Text>}
      {diff.map((p) => {
        const mine = p.mine === p.left.id ? p.left : p.right;
        const theirs = p.theirs === p.left.id ? p.left : p.right;
        return (
          <Animated.View key={`d${p.index}`} style={[styles.diffRow, fade(p.index)]}>
            <View style={styles.diffSide}>
              <Poster movie={mine} styles={styles} />
              <Text style={styles.diffWho}>{translateUI("SEN")}</Text>
              <Text style={styles.diffTitle} numberOfLines={2}>{mine.title}</Text>
            </View>
            <Text style={styles.diffVs}>{translateUI("VS")}</Text>
            <View style={styles.diffSide}>
              <Poster movie={theirs} styles={styles} />
              <Text style={styles.diffWho}>{m.other.anonymous ? translateUI("RAKİP") : String(m.other.name || "").toLocaleUpperCase("tr-TR")}</Text>
              <Text style={styles.diffTitle} numberOfLines={2}>{theirs.title}</Text>
            </View>
          </Animated.View>
        );
      })}

      <ShareFan style={styles.inviteBtn} options={options} accessibilityLabel={translateUI("Arkadaşını düelloya davet et")}>
        <Send size={15} color={c.text} /><Text style={styles.secondaryBtnText}>{translateUI("Arkadaşını düelloya davet et")}</Text>
      </ShareFan>
      <TouchableOpacity style={styles.secondaryBtn} onPress={onAgain} disabled={busy}>
        <Shuffle size={15} color={c.text} /><Text style={styles.secondaryBtnText}>{translateUI("Yeni rastgele düello")}</Text>
      </TouchableOpacity>
    </ScrollView>
  );
}

// ---- havuz boş: boş durum ----
function WaitingView({ m, styles, c, notice, options, onAgain, onLobby, busy }) {
  const picks = (m.pairs || []).map((p) => (p.mine === p.left.id ? p.left : p.right));
  return (
    <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
      <View style={[styles.hero, { alignItems: "center" }]}>
        <GoldWash height={180} />
        <GoldRing icon={Hourglass} size={60} iconSize={26} style={{ marginBottom: 14 }} />
        <Text style={styles.heroEyebrow}>{translateUI("SEÇİMLERİN KAYDEDİLDİ")}</Text>
        <Text style={[styles.heroTitle, { textAlign: "center" }]}>{translateUI("Rakip havuzu şimdilik boş")}</Text>
        <Text style={[styles.heroSub, { textAlign: "center" }]}>{translateUI("Bu kartları senden önce oynayan olmadı. Biri aynı kartları oynayıp seninle eşleştiğinde uyumunuzu bildirim olarak alacaksın.")}</Text>
      </View>
      {!!notice && <Text style={styles.notice}>{translateUI(notice)}</Text>}
      {picks.length > 0 && <>
        <Text style={styles.sectionLabel}>{translateUI("SENİN SEÇİMLERİN")}</Text>
        <View style={styles.pickGrid}>
          {picks.map((movie, i) => <Poster key={`${movie.id}-${i}`} movie={movie} styles={styles} big />)}
        </View>
      </>}
      <ShareFan style={styles.primaryBtn} options={options} accessibilityLabel={translateUI("Arkadaşını düelloya davet et")}>
        <Send size={16} color={SALON.onGold} /><Text style={styles.primaryBtnText}>{translateUI("Arkadaşını düelloya davet et")}</Text>
      </ShareFan>
      <Text style={styles.foot}>{translateUI("Davet linkini açan arkadaşın aynı 8 kartı oynar, sonuç ikinize de gelir.")}</Text>
      <TouchableOpacity style={styles.secondaryBtn} onPress={onAgain} disabled={busy}>
        <Shuffle size={15} color={c.text} /><Text style={styles.secondaryBtnText}>{translateUI("Başka kartlarla dene")}</Text>
      </TouchableOpacity>
      <TouchableOpacity style={styles.linkBtn} onPress={onLobby}><Text style={styles.linkText}>{translateUI("Son düellolarına dön")}</Text></TouchableOpacity>
    </ScrollView>
  );
}

function Poster({ movie, styles, big }) {
  return movie?.poster
    ? <Image source={{ uri: movie.poster }} style={big ? styles.posterBig : styles.posterSmall} />
    : <View style={[big ? styles.posterBig : styles.posterSmall, styles.posterEmpty]} />;
}

function ActionSheet({ items, onClose, styles, c }) {
  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <TouchableWithoutFeedback onPress={onClose}>
        <View style={styles.overlay}>
          <TouchableWithoutFeedback onPress={() => {}}>
            <DismissableSheet onClose={onClose} style={styles.actionSheet}>
              {items.map(({ key, icon: Icon, label, danger, onPress }) => (
                <TouchableOpacity key={key} style={styles.actionRow} onPress={onPress} accessibilityRole="button">
                  <Icon size={17} color={danger ? c.danger : c.text} />
                  <Text style={[styles.actionText, danger && { color: c.danger }]}>{label}</Text>
                </TouchableOpacity>
              ))}
              <TouchableOpacity style={[styles.actionRow, { justifyContent: "center" }]} onPress={onClose}>
                <Text style={[styles.actionText, { color: c.dim }]}>{translateUI("Vazgeç")}</Text>
              </TouchableOpacity>
            </DismissableSheet>
          </TouchableWithoutFeedback>
        </View>
      </TouchableWithoutFeedback>
    </Modal>
  );
}

function makeStyles(c, insets) {
  const safeBottom = Math.max(36, (insets?.bottom || 0) + 24);
  return StyleSheet.create({
    root: { flex: 1, backgroundColor: c.bg },
    center: { alignItems: "center", justifyContent: "center" },
    content: { padding: 16, paddingBottom: safeBottom },
    centerContent: { flex: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: 28, paddingBottom: safeBottom },
    hero: { borderRadius: 18, padding: 20, overflow: "hidden", backgroundColor: c.surface, borderWidth: 1, borderColor: SALON.goldLine },
    heroEyebrow: { color: c.accent, fontFamily: FONTS.monoMedium, fontSize: 9.5, letterSpacing: 1.3 },
    heroTitle: { color: c.text, fontFamily: FONTS.marquee, fontSize: 32, lineHeight: 35, marginTop: 4 },
    heroSub: { color: c.dim, fontSize: 12.5, lineHeight: 18, marginTop: 6 },
    ruleRow: { flexDirection: "row", alignItems: "center", gap: 7, marginTop: 12 },
    ruleText: { flex: 1, color: c.text, opacity: 0.85, fontSize: 11.5, lineHeight: 16 },
    inviteAvatar: { width: 84, height: 84, borderRadius: 42, borderWidth: 2, borderColor: c.accent, marginBottom: 12, backgroundColor: c.surface2 },
    notice: { color: c.accent, fontSize: 11.5, lineHeight: 16, textAlign: "center", marginTop: 12 },
    primaryBtn: { minHeight: 48, marginTop: 14, borderRadius: 14, backgroundColor: c.accent, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 7, paddingHorizontal: 14 },
    primaryBtnText: { color: SALON.onGold, fontSize: 13, fontWeight: "900" },
    secondaryBtn: { minHeight: 46, marginTop: 10, borderRadius: 14, backgroundColor: c.surface2, borderWidth: 1, borderColor: c.border, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 7, paddingHorizontal: 14 },
    inviteBtn: { minHeight: 46, marginTop: 18, borderRadius: 14, backgroundColor: c.surface2, borderWidth: 1, borderColor: SALON.goldLine, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 7, paddingHorizontal: 14 },
    secondaryBtnText: { color: c.text, fontSize: 12.5, fontWeight: "800" },
    linkBtn: { alignSelf: "center", padding: 12, marginTop: 4 },
    linkText: { color: c.dim, fontSize: 12, fontWeight: "700" },
    foot: { color: c.dim, fontSize: 10.5, textAlign: "center", marginTop: 8, lineHeight: 15 },
    sectionLabel: { color: c.dim, fontSize: 9.5, fontWeight: "900", letterSpacing: 1, marginTop: 22, marginBottom: 9 },
    card: { marginTop: 14, borderRadius: 16, padding: 16, backgroundColor: c.surface, borderWidth: 1, borderColor: c.border },
    cardTitle: { color: c.text, fontSize: 14, fontWeight: "900" },
    cardSub: { color: c.dim, fontSize: 12, lineHeight: 17, marginTop: 5 },
    stateRow: { flexDirection: "row", alignItems: "center", gap: 7 },
    emptyCard: { alignItems: "center", gap: 8, backgroundColor: c.surface, borderRadius: 18, borderWidth: 1, borderColor: c.border, padding: 22 },
    emptyTitle: { color: c.text, fontSize: 18, fontWeight: "900", textAlign: "center" },
    emptyText: { color: c.dim, fontSize: 12, lineHeight: 18, textAlign: "center", marginTop: 4 },
    row: { flexDirection: "row", alignItems: "center", gap: 11, backgroundColor: c.surface, borderWidth: 1, borderColor: c.border, borderRadius: 16, padding: 11, marginBottom: 8 },
    rowHot: { borderColor: c.accent },
    avatar: { width: 42, height: 42, borderRadius: 21, backgroundColor: c.surface2 },
    anonAvatar: { width: 42, height: 42, borderRadius: 21, backgroundColor: c.surface2, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: c.border },
    rowTitle: { color: c.text, fontSize: 13.5, fontWeight: "800" },
    rowSub: { color: c.dim, fontSize: 10.5, marginTop: 2 },
    pill: { color: SALON.onGold, fontSize: 11, fontWeight: "900", backgroundColor: c.accent, paddingHorizontal: 9, paddingVertical: 5, borderRadius: 999, overflow: "hidden" },
    playContent: { padding: 18, paddingBottom: safeBottom },
    banner: { flexDirection: "row", alignItems: "flex-start", gap: 8, borderRadius: 12, padding: 11, marginBottom: 14, backgroundColor: SALON.goldTint, borderWidth: 1, borderColor: SALON.goldLine },
    bannerText: { flex: 1, color: c.text, fontSize: 11.5, lineHeight: 16 },
    progress: { color: c.accent, fontFamily: FONTS.monoMedium, fontSize: 10.5, letterSpacing: 0.8, textAlign: "center" },
    progressTrack: { flexDirection: "row", gap: 5, justifyContent: "center", marginTop: 8 },
    progressDot: { width: 22, height: 5, borderRadius: 999, backgroundColor: c.surface2 },
    progressDone: { backgroundColor: c.accent, opacity: 0.55 },
    progressNow: { backgroundColor: c.accent },
    question: { color: c.text, fontFamily: FONTS.marquee, fontSize: 30, textAlign: "center", marginTop: 24 },
    questionSub: { color: c.dim, fontSize: 11.5, textAlign: "center", lineHeight: 17, marginTop: 3 },
    choiceRow: { flexDirection: "row", alignItems: "center", gap: 10, marginTop: 22 },
    choice: { backgroundColor: c.surface, borderRadius: 18, borderWidth: 1, borderColor: c.border, overflow: "hidden", paddingBottom: 10 },
    choicePicked: { borderColor: c.accent, borderWidth: 2 },
    choicePoster: { width: "100%", aspectRatio: 2 / 3, backgroundColor: c.surface2 },
    choiceTitle: { color: c.text, fontSize: 12.5, fontWeight: "800", paddingHorizontal: 9, marginTop: 8 },
    choiceMeta: { color: c.dim, fontSize: 9.5, paddingHorizontal: 9, marginTop: 2 },
    vs: { position: "absolute", zIndex: 5, left: "50%", marginLeft: -19, width: 38, height: 38, borderRadius: 999, backgroundColor: c.accent, alignItems: "center", justifyContent: "center", borderWidth: 3, borderColor: c.bg },
    vsText: { color: SALON.onGold, fontFamily: FONTS.marquee, fontSize: 14 },
    playError: { color: c.danger, fontSize: 11, textAlign: "center", lineHeight: 16, marginTop: 14 },
    resultPercent: { color: c.accent, fontFamily: FONTS.marquee, fontSize: 84, lineHeight: 88, marginTop: 2 },
    resultLine: { color: c.text, fontFamily: FONTS.monoMedium, fontSize: 10.5, letterSpacing: 0.6, marginTop: -2 },
    resultVerdict: { color: c.dim, fontSize: 12.5, marginTop: 6 },
    otherChip: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 12, borderRadius: 999, paddingHorizontal: 11, paddingVertical: 6, borderWidth: 1, borderColor: c.border, backgroundColor: c.bg },
    otherAvatar: { width: 18, height: 18, borderRadius: 9 },
    otherText: { color: c.text, fontSize: 11.5, fontWeight: "800" },
    pairRow: { flexDirection: "row", alignItems: "center", gap: 11, backgroundColor: c.surface, borderRadius: 14, borderWidth: 1, borderColor: c.border, padding: 9, marginBottom: 7 },
    pairTitle: { color: c.text, fontSize: 12.5, fontWeight: "800" },
    pairSub: { color: c.dim, fontSize: 10.5, marginTop: 2 },
    diffRow: { flexDirection: "row", alignItems: "flex-start", backgroundColor: c.surface, borderRadius: 14, borderWidth: 1, borderColor: c.border, padding: 10, marginBottom: 7 },
    diffSide: { flex: 1, alignItems: "center" },
    diffWho: { color: c.accent, fontFamily: FONTS.monoMedium, fontSize: 8.5, letterSpacing: 1, marginTop: 6 },
    diffTitle: { color: c.text, fontSize: 11.5, fontWeight: "800", textAlign: "center", marginTop: 2 },
    diffVs: { color: c.dim, fontFamily: FONTS.marquee, fontSize: 15, alignSelf: "center", paddingHorizontal: 6 },
    posterSmall: { width: 44, height: 66, borderRadius: 7, backgroundColor: c.surface2 },
    posterBig: { width: 72, height: 108, borderRadius: 9, backgroundColor: c.surface2 },
    posterEmpty: { borderWidth: 1, borderColor: c.border },
    pickGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8, justifyContent: "center" },
    overlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.5)", justifyContent: "flex-end" },
    actionSheet: { backgroundColor: c.surface, borderTopLeftRadius: 20, borderTopRightRadius: 20, paddingHorizontal: 18, paddingTop: 14, paddingBottom: safeBottom },
    actionRow: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 50, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: c.border },
    actionText: { color: c.text, fontSize: 14, fontWeight: "800" },
  });
}
