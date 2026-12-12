import { t as translateUI, getLanguage } from "../i18n/core";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  View, Text, TouchableOpacity, StyleSheet, ScrollView, ActivityIndicator, Image, Animated, Easing,
  AccessibilityInfo, Alert, Modal, TouchableWithoutFeedback,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Shuffle, MessageCircle, Hourglass, Send, RotateCcw, MoreVertical, Flag, Ban, Check, X, Clock3, Lock, UserRound, ChevronRight, Ticket, Trophy } from "lucide-react-native";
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
import { Fitil } from "../components/duel/Fitil";
import { GoldenBanner, pointsLine } from "../components/duel/DuelExtras";
import { avatarOr } from "../utils/avatar";
import { hapticLight, hapticSuccess, hapticWarning, hapticSelection } from "../utils/haptics";

// Rastgele düello (eşzamansız): arkadaş düellosundaki bilgi yarışması, tanımadığın biriyle. Soru havuzu
// olan bir yapım seçersin; o yapımda daha önce yarışmış gerçek bir oyuncunun kayıtlı yarışına karşı aynı
// 8 soruyu cevaplarsın (soru başına 15 sn, son soru altın). Her cevaptan sonra rakibin o soruda ne yaptığı
// görünür; sonuç son soruda hemen gelir. Havuz boşsa yarışın havuza girer, biri seninle yarışınca bildirim
// gelir. Sohbet ancak ikiniz de kabul ederseniz açılır; o zamana kadar kimlikler gizli.
//
// Parametreler: matchId (bildirimden), invite (open.pellix.app/u/rd/<kod> linkinden).
const LEVEL_LABEL = { 1: "KOLAY", 2: "ORTA", 3: "ZOR" };
const LETTERS = ["A", "B", "C", "D"];
const REVEAL_MS = 2200;
const QUESTION_MS = 15000;

function seconds(ms) {
  if (!Number.isFinite(ms)) return "";
  const s = (ms / 1000).toFixed(1);
  return getLanguage() === "en" ? `${s}s` : `${s.replace(".", ",")} sn`;
}
const kindLabel = (t) => (t?.series ? "FİLM SERİSİ" : t?.type === "Film" ? "FİLM" : "DİZİ");

export default function RandomDuelScreen({ navigation, route }) {
  const { c } = useAppTheme();
  const { auth } = useAuth();
  const { subscribe } = useWS() || {};
  const insets = useSafeAreaInsets();
  const styles = useMemo(() => makeStyles(c, insets), [c, insets.bottom]);
  const [view, setView] = useState({ kind: "loading" });
  const [lobby, setLobby] = useState(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [confirm, setConfirm] = useState(null); // seçilen yapım (başlatma sayfası)
  const [offerOpen, setOfferOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [storyCard, setStoryCard] = useState(null);
  const inviteCache = useRef({});
  const offerShownFor = useRef(null);
  const offsetRef = useRef(0);
  const answeredRef = useRef(false);
  const paramMatch = route?.params?.matchId ? String(route.params.matchId) : null;
  const paramInvite = route?.params?.invite ? String(route.params.invite) : null;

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
      setLobby(data);
      setView({ kind: "lobby" });
    } catch (e) {
      setView({ kind: "error", message: e.unavailable ? "Rastgele düello yakında burada." : e.message });
    }
  }, [auth.token]);

  // Sıradaki soru (yarım kalan oyunda aynı soru ve kalan süre döner).
  const nextQuestion = useCallback(async (match) => {
    try {
      const r = await randomDuelApi.next(auth.token, match.id);
      offsetRef.current = r.serverNow - Date.now();
      answeredRef.current = false;
      setView({ kind: "play", match, question: r.question, deadline: r.deadline, score: r.score, opponentScore: r.opponentScore, reveal: null });
    } catch (e) {
      if (e.code === "RD_DONE") {
        const { match: done } = await randomDuelApi.match(auth.token, match.id);
        showMatch(done);
      } else {
        setView({ kind: "error", message: e.message });
      }
    }
  }, [auth.token, showMatch]);

  const openMatch = useCallback(async (matchId) => {
    try {
      const { match } = await randomDuelApi.match(auth.token, matchId);
      if (match.status === "playing") nextQuestion(match);
      else showMatch(match);
    } catch (e) {
      setView({ kind: "error", message: e.message });
    }
  }, [auth.token, showMatch, nextQuestion]);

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

  async function start(title) {
    if (busy) return;
    setBusy(true);
    setNotice("");
    try {
      const { match } = await randomDuelApi.start(auth.token, title.titleId);
      hapticSelection();
      setConfirm(null);
      await nextQuestion(match);
    } catch (e) {
      setConfirm(null);
      if (e.code === "hidden") setLobby((d) => (d ? { ...d, visible: false } : d));
      setNotice(e.message);
      if (viewRef.current.kind !== "lobby") await loadLobby();
    } finally {
      setBusy(false);
    }
  }

  async function startInvite(code) {
    if (busy) return;
    setBusy(true);
    try {
      const { match } = await randomDuelApi.inviteStart(auth.token, code);
      if (match.status === "playing") await nextQuestion(match);
      else showMatch(match);
    } catch (e) {
      setNotice(e.message);
    } finally {
      setBusy(false);
    }
  }

  async function answer(choice) {
    const v = viewRef.current;
    if (v.kind !== "play" || answeredRef.current) return;
    answeredRef.current = true;
    if (choice != null) hapticLight();
    setView({ ...v, reveal: { choice, pending: true } });
    try {
      const r = await randomDuelApi.answer(auth.token, v.match.id, v.question.index, choice);
      if (r.correct) hapticSuccess(); else hapticWarning();
      setView((cur) => (cur.kind === "play" ? { ...cur, score: r.score, opponentScore: r.opponentScore, reveal: { choice: r.choice, correctIndex: r.correctIndex, points: r.points, golden: r.golden, opponent: r.opponent } } : cur));
      setTimeout(() => {
        if (r.done && r.match) showMatch(r.match);
        else nextQuestion(v.match);
      }, REVEAL_MS);
    } catch (e) {
      setNotice(e.message);
      setTimeout(() => nextQuestion(v.match), REVEAL_MS);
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
    const title = match.title?.title || "";
    return shareOptions({
      prepare: async () => {
        const url = await inviteLink(match.id);
        return { message: translateUI("{0} sorularında {1} puan yaptım. Aynı 8 soruyu sen cevapla, bakalım kim daha iyi biliyor:", { 0: title, 1: match.result?.you ?? 0 }), url };
      },
      card: async () => {
        try {
          const url = await inviteLink(match.id);
          setStoryCard({ url, title: match.title, score: match.result?.you ?? 0, correct: match.result?.correct?.you ?? 0 });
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

  const toLobby = () => {
    setView({ kind: "loading" });
    navigation.setParams({ matchId: undefined, invite: undefined });
    loadLobby();
  };

  const header = (right = null, subtitle = translateUI("Tanımadığın biriyle")) => (
    <ScreenHeader title={translateUI("Rastgele Düello")} subtitle={subtitle} onBack={() => navigation.goBack()} right={right} />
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
          <TouchableOpacity style={styles.secondaryBtn} onPress={toLobby}>
            <RotateCcw size={15} color={c.text} /><Text style={styles.secondaryBtnText}>{translateUI("Tekrar dene")}</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  if (view.kind === "play") {
    return (
      <View style={styles.root}>
        {header(null, view.match.title?.title || translateUI("Tanımadığın biriyle"))}
        <PlayView view={view} styles={styles} c={c} offsetRef={offsetRef} notice={notice} onAnswer={answer} />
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
            <Text style={[styles.heroEyebrow, { textAlign: "center" }]}>{translateUI("DÜELLO DAVETİ · {0}", { 0: String(info.title?.title || "").toLocaleUpperCase("tr-TR") })}</Text>
            <Text style={[styles.heroTitle, { textAlign: "center" }]}>{info.own ? translateUI("Bu senin davet linkin") : translateUI("{0} seni düelloya çağırıyor", { 0: info.inviter?.name || translateUI("Arkadaşın") })}</Text>
            <Text style={[styles.heroSub, { textAlign: "center" }]}>
              {info.own
                ? translateUI("Linki bir arkadaşına gönder; aynı 8 soruyu cevaplayınca kimin daha iyi bildiği çıkar.")
                : translateUI("{0}, {1} sorularında {2} puan yaptı. Aynı 8 soruyu sen cevapla: soru başına 15 saniye, son soru altın.", { 0: info.inviter?.name || translateUI("Arkadaşın"), 1: info.title?.title || "", 2: info.inviter?.score ?? 0 })}
            </Text>
            {!info.own && <Text style={[styles.spoilerLine, { textAlign: "center" }]}>{translateUI("Sorular yapımın tamamından gelebilir, finaller dahil.")}</Text>}
          </View>
          {!!notice && <Text style={styles.notice}>{translateUI(notice)}</Text>}
          {!info.own && (
            <TouchableOpacity style={styles.primaryBtn} onPress={() => startInvite(code)} disabled={busy} accessibilityRole="button">
              {busy ? <ActivityIndicator color={SALON.onGold} /> : <><Shuffle size={16} color={SALON.onGold} /><Text style={styles.primaryBtnText}>{translateUI("Düelloyu oyna")}</Text></>}
            </TouchableOpacity>
          )}
          <TouchableOpacity style={styles.secondaryBtn} onPress={toLobby}>
            <Text style={styles.secondaryBtnText}>{translateUI("Rastgele düelloya geç")}</Text>
          </TouchableOpacity>
        </ScrollView>
      </View>
    );
  }

  if (view.kind === "match") {
    const m = view.match;
    const canModerate = m.hasOpponent && !m.blocked;
    const again = m.title ? () => start({ titleId: m.title.id }) : toLobby;
    return (
      <View style={styles.root}>
        {header(canModerate ? (
          <TouchableOpacity onPress={() => setMenuOpen(true)} style={{ padding: 4 }} accessibilityRole="button" accessibilityLabel={translateUI("Seçenekler")}>
            <MoreVertical size={18} color={c.text} />
          </TouchableOpacity>
        ) : null)}
        {m.status === "waiting"
          ? <WaitingView m={m} styles={styles} c={c} notice={notice} options={inviteOptions(m)} onLobby={toLobby} />
          : <ResultView m={m} styles={styles} c={c} busy={busy} notice={notice} options={inviteOptions(m)}
              onRequest={() => chat(true)} onOpenOffer={() => setOfferOpen(true)} onChat={() => goChat(m)} onAgain={again} onLobby={toLobby} />}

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
            <RandomDuelShareCard title={storyCard.title} score={storyCard.score} correct={storyCard.correct} />
          </ShareCardModal>
        )}
      </View>
    );
  }

  // ---- lobi: yapım seçimi ----
  const data = lobby || { titles: [], matches: [] };
  return (
    <View style={styles.root}>
      {header()}
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.hero}>
          <GoldWash height={180} />
          <GoldRing icon={Shuffle} style={{ marginBottom: 14 }} />
          <Text style={styles.heroEyebrow}>{translateUI("EŞZAMANSIZ · TANIMADIĞIN BİRİYLE")}</Text>
          <Text style={styles.heroTitle}>{translateUI("Bir yapım seç, yarış")}</Text>
          <Text style={styles.heroSub}>{translateUI("Seçtiğin yapımda daha önce yarışmış gerçek bir oyuncunun yarışına karşı aynı 8 soruyu cevaplarsın. Aynı anda çevrimiçi olmanız gerekmez, sonuç hemen gelir.")}</Text>
          <View style={styles.ruleRow}>
            <Rule styles={styles} value="8" label={translateUI("SORU")} />
            <Rule styles={styles} value="15" label={translateUI("SANİYE")} />
            <Rule styles={styles} value="2x" label={translateUI("ALTIN SORU")} />
          </View>
          <View style={styles.ruleLine}><Lock size={13} color={c.accent} /><Text style={styles.ruleText}>{translateUI("İkiniz de kabul edene kadar adın ve profilin gizli kalır.")}</Text></View>
        </View>

        {!!notice && <Text style={styles.notice}>{translateUI(notice)}</Text>}

        {!!data.unfinished && (
          <TouchableOpacity style={[styles.row, styles.rowHot]} onPress={() => { setView({ kind: "loading" }); openMatch(data.unfinished); }} accessibilityRole="button">
            <View style={styles.anonAvatar}><Clock3 size={18} color={c.accent} /></View>
            <View style={{ flex: 1 }}>
              <Text style={styles.rowTitle}>{translateUI("Yarım kalan düellon var")}</Text>
              <Text style={styles.rowSub}>{translateUI("Kaldığın sorudan devam et")}</Text>
            </View>
            <ChevronRight size={17} color={c.accent} />
          </TouchableOpacity>
        )}

        {data.visible === false && (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>{translateUI("Rakip havuzu sana kapalı")}</Text>
            <Text style={styles.cardSub}>{translateUI("Rastgele düello için yarışlarının başka oyunculara anonim rakip olmasına izin vermelisin. İstediğin zaman Ayarlar'dan kapatabilirsin.")}</Text>
            <TouchableOpacity style={styles.primaryBtn} disabled={busy} onPress={async () => {
              setBusy(true);
              try { await randomDuelApi.setVisible(auth.token, true); setNotice(""); await loadLobby(); } catch (e) { setNotice(e.message); }
              setBusy(false);
            }}>
              <Check size={16} color={SALON.onGold} /><Text style={styles.primaryBtnText}>{translateUI("Havuza katıl")}</Text>
            </TouchableOpacity>
          </View>
        )}

        {data.matches?.length > 0 && <>
          <Text style={styles.sectionLabel}>{translateUI("SON DÜELLOLARIN")}</Text>
          {data.matches.slice(0, 5).map((m) => (
            <TouchableOpacity key={m.id} style={[styles.row, m.chat.state === "requested_by_them" && styles.rowHot]} onPress={() => { setView({ kind: "loading" }); openMatch(m.id); }} activeOpacity={0.82}>
              {m.other.anonymous
                ? <View style={styles.anonAvatar}><UserRound size={18} color={c.dim} /></View>
                : <RetryImage source={{ uri: avatarOr(m.other.avatarUrl, m.other.id) }} style={styles.avatar} />}
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.rowTitle} numberOfLines={1}>{m.title?.title || ""}</Text>
                <Text style={styles.rowSub} numberOfLines={1}>{rowStatus(m)}</Text>
              </View>
              {m.result?.them != null ? <Text style={[styles.pill, m.result.outcome !== "win" && styles.pillDim]}>{`${m.result.you}–${m.result.them}`}</Text> : <ChevronRight size={17} color={c.dim} />}
            </TouchableOpacity>
          ))}
        </>}

        <View style={styles.sectionRow}>
          <Text style={[styles.sectionLabel, { marginTop: 0, marginBottom: 0 }]}>{translateUI("YAPIM SEÇ")}</Text>
          {!!data.today && <Text style={styles.sectionMeta}>{translateUI("BUGÜN {0}/{1}", { 0: data.today.played, 1: data.today.limit })}</Text>}
        </View>
        <Text style={styles.pickHint}>{translateUI("Rakibi hazır olan yapımlar en üstte. Rakip yoksa ilk sen oynarsın; biri seninle yarışınca sonuç bildirimle gelir.")}</Text>
        {(data.titles || []).length === 0 ? (
          <View style={styles.emptyCard}><Ticket size={20} color={c.dim} /><Text style={styles.emptyText}>{translateUI("Şu an soru havuzu hazır yapım yok.")}</Text></View>
        ) : data.titles.map((t) => (
          <TouchableOpacity key={t.titleId} style={styles.ticket} onPress={() => setConfirm(t)} activeOpacity={0.85} disabled={data.visible === false} accessibilityRole="button" accessibilityLabel={t.title}>
            {t.poster ? <Image source={{ uri: t.poster }} style={styles.ticketPoster} /> : <View style={[styles.ticketPoster, styles.center]}><Ticket size={18} color={c.dim} /></View>}
            <View style={styles.ticketPerf} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={styles.ticketKind}>{translateUI(kindLabel(t))}{t.liked ? <Text style={{ color: c.accent }}>{"  ·  "}{translateUI("BEĞENDİN")}</Text> : null}</Text>
              <Text style={styles.ticketTitle} numberOfLines={2}>{t.title}</Text>
              <Text style={[styles.rivalTag, t.rivals > 0 && { color: c.accent }]}>
                {t.rivals > 0 ? translateUI(t.rivals === 1 ? "1 RAKİP HAZIR" : "{0} RAKİP HAZIR", { 0: t.rivals }) : translateUI("İLK SEN OYNA")}
              </Text>
            </View>
            <ChevronRight size={17} color={t.rivals > 0 ? c.accent : c.dim} />
          </TouchableOpacity>
        ))}
      </ScrollView>
      {confirm && <StartSheet title={confirm} styles={styles} c={c} busy={busy} onStart={() => start(confirm)} onClose={() => setConfirm(null)} />}
    </View>
  );
}

function Rule({ styles, value, label }) {
  return <View style={styles.rule}><Text style={styles.ruleValue}>{value}</Text><Text style={styles.ruleLabel}>{label}</Text></View>;
}

function rowStatus(m) {
  if (m.status === "waiting") return translateUI("Rakip bekleniyor · {0} puan", { 0: m.result?.you ?? 0 });
  const verdict = m.result?.outcome === "win" ? translateUI("Kazandın") : m.result?.outcome === "loss" ? translateUI("Kaybettin") : translateUI("Berabere");
  if (m.mode === "invite") return translateUI("{0} · arkadaş daveti", { 0: verdict });
  switch (m.chat.state) {
    case "requested_by_them": return translateUI("{0} · seninle sohbet etmek istiyor", { 0: verdict });
    case "requested_by_me": return translateUI("{0} · sohbet isteğin gönderildi", { 0: verdict });
    case "open": return translateUI("{0} · sohbet açık", { 0: verdict });
    default: return verdict;
  }
}

function hoursLeft(expiresAt) {
  if (!expiresAt) return null;
  return Math.max(0, Math.ceil((new Date(expiresAt).getTime() - Date.now()) / 3_600_000));
}

// ---- başlatma sayfası: yapım, rakip durumu, spoiler uyarısı ----
function StartSheet({ title, styles, c, busy, onStart, onClose }) {
  const lift = useRef(new Animated.Value(24)).current;
  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then((reduce) => {
      if (reduce) lift.setValue(0);
      else Animated.spring(lift, { toValue: 0, useNativeDriver: true, damping: 14, stiffness: 170 }).start();
    }).catch(() => lift.setValue(0));
  }, [lift]);
  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <TouchableWithoutFeedback onPress={onClose}>
        <View style={styles.overlay}>
          <TouchableWithoutFeedback onPress={() => {}}>
            <DismissableSheet onClose={onClose} style={styles.startSheet}>
              <GoldWash height={150} />
              <Animated.View style={{ alignItems: "center", transform: [{ translateY: lift }] }}>
                {title.poster ? <Image source={{ uri: title.poster }} style={styles.startPoster} /> : <View style={[styles.startPoster, styles.center]}><Ticket size={26} color={c.dim} /></View>}
                <Text style={[styles.heroEyebrow, { textAlign: "center" }]}>{translateUI(kindLabel(title))}</Text>
                <Text style={[styles.heroTitle, { textAlign: "center", fontSize: 30 }]}>{title.title}</Text>
                <View style={[styles.rivalBox, title.rivals > 0 ? styles.rivalBoxHot : null]}>
                  {title.rivals > 0 ? <Trophy size={15} color={c.accent} /> : <Hourglass size={15} color={c.dim} />}
                  <Text style={styles.rivalBoxText}>
                    {title.rivals > 0
                      ? translateUI("Bu yapımda seni bekleyen bir rakip var. Sonuç son soruda gelir.")
                      : translateUI("Bu yapımda henüz rakip yok. İlk sen oyna; biri seninle yarışınca sonuç bildirimle gelir.")}
                  </Text>
                </View>
                <Text style={styles.spoilerLine}>{translateUI("Spoiler uyarısı: sorular yapımın tamamından gelebilir, finaller ve son sahneler dahil.")}</Text>
              </Animated.View>
              <TouchableOpacity style={[styles.primaryBtn, { alignSelf: "stretch" }]} onPress={onStart} disabled={busy} accessibilityRole="button">
                {busy ? <ActivityIndicator color={SALON.onGold} /> : <><Shuffle size={16} color={SALON.onGold} /><Text style={styles.primaryBtnText}>{translateUI("Başla")}</Text></>}
              </TouchableOpacity>
              <TouchableOpacity style={[styles.secondaryBtn, { alignSelf: "stretch" }]} onPress={onClose} disabled={busy}>
                <Text style={styles.secondaryBtnText}>{translateUI("Vazgeç")}</Text>
              </TouchableOpacity>
            </DismissableSheet>
          </TouchableWithoutFeedback>
        </View>
      </TouchableWithoutFeedback>
    </Modal>
  );
}

// ---- oyun: süreli soru, cevap sonrası rakibin o sorudaki sonucu ----
function PlayView({ view, styles, c, offsetRef, notice, onAnswer }) {
  const q = view.question;
  const reveal = view.reveal;
  const done = reveal && !reveal.pending;
  const hasOpp = view.match.hasOpponent;
  const [left, setLeft] = useState(15);
  const enter = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const remain = Math.max(0, view.deadline - (Date.now() + offsetRef.current));
    setLeft(Math.ceil(remain / 1000));
    const tick = setInterval(() => setLeft(Math.max(0, Math.ceil((view.deadline - (Date.now() + offsetRef.current)) / 1000))), 250);
    const end = setTimeout(() => onAnswer(null), remain + 150);
    enter.setValue(0);
    Animated.timing(enter, { toValue: 1, duration: 240, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
    return () => { clearInterval(tick); clearTimeout(end); };
  }, [q.index]);
  useEffect(() => { if (reveal) setLeft(0); }, [!!reveal]);
  const opp = done ? reveal.opponent : null;
  const slide = enter.interpolate({ inputRange: [0, 1], outputRange: [14, 0] });
  return (
    <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
      <View style={styles.qHead}>
        <Text style={styles.qNumber}>{`${q.number} / ${q.total}`}</Text>
        <Text style={styles.seconds}>{reveal ? " " : left}</Text>
        <View style={{ width: 120, alignItems: "flex-end" }}>
          <Text style={styles.qScore}>{translateUI("Sen {0}", { 0: view.score })}</Text>
          {hasOpp && <Text style={styles.qOpp}>{translateUI("Rakip {0}", { 0: view.opponentScore ?? 0 })}</Text>}
        </View>
      </View>
      <Fitil deadline={reveal ? null : view.deadline} total={QUESTION_MS} offsetRef={offsetRef} c={c} />
      <Animated.View style={{ opacity: enter, transform: [{ translateY: slide }] }}>
        <Text style={styles.qTag} numberOfLines={1}>{translateUI(LEVEL_LABEL[q.level] || "")} · {q.title}</Text>
        {!!q.golden && <View style={{ marginTop: 10 }}><GoldenBanner c={c} /></View>}
        <Text style={styles.qText}>{q.text}</Text>
        {q.options.map((o, i) => {
          const isMine = reveal?.choice === i;
          const isRight = done && reveal.correctIndex === i;
          const isWrongMine = done && isMine && !isRight;
          const oppHere = done && opp && opp.choice === i;
          return (
            <TouchableOpacity
              key={i}
              style={[styles.option, isMine && !done && styles.optionMine, isRight && styles.optionRight, isWrongMine && styles.optionWrong, reveal && !isMine && !isRight && !oppHere && { opacity: 0.55 }]}
              disabled={!!reveal}
              onPress={() => onAnswer(i)}
              activeOpacity={0.85}
              accessibilityRole="button"
              accessibilityLabel={o}
            >
              <View style={[styles.letter, isMine && !done && { backgroundColor: c.accent }, isRight && { backgroundColor: c.accent2 }, isWrongMine && { backgroundColor: c.danger }]}>
                {isRight ? <Check size={13} color="#fff" /> : isWrongMine ? <X size={13} color="#fff" /> : <Text style={[styles.letterText, isMine && { color: SALON.onGold }]}>{LETTERS[i]}</Text>}
              </View>
              <Text style={styles.optionText}>{o}</Text>
              {oppHere && <View style={styles.oppTag}><Text style={styles.oppTagText}>{translateUI("RAKİP")}</Text></View>}
            </TouchableOpacity>
          );
        })}
      </Animated.View>
      <View accessibilityLiveRegion="polite">
        {done && (
          <Text style={[styles.status, { color: reveal.points ? c.accent : c.dim }]}>
            {reveal.points ? pointsLine(reveal.points, { golden: reveal.golden }) : reveal.choice == null ? translateUI("Süre doldu") : translateUI("Bu soru olmadı")}
          </Text>
        )}
        {done && hasOpp && (
          <Text style={styles.oppLine}>
            {!opp ? "" : opp.correct
              ? translateUI("Rakip: doğru · {0} · +{1}", { 0: seconds(opp.ms), 1: opp.points })
              : opp.choice == null ? translateUI("Rakip: süre doldu") : translateUI("Rakip: yanlış")}
          </Text>
        )}
      </View>
      {!!notice && <Text style={styles.notice}>{translateUI(notice)}</Text>}
    </ScrollView>
  );
}

// ---- sonuç ----
function ResultView({ m, styles, c, busy, notice, options, onRequest, onOpenOffer, onChat, onAgain, onLobby }) {
  const r = m.result || {};
  const reduce = useRef(false);
  const pop = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then((v) => {
      reduce.current = v;
      if (v) pop.setValue(1);
      else Animated.spring(pop, { toValue: 1, useNativeDriver: true, damping: 11, stiffness: 160 }).start();
    }).catch(() => pop.setValue(1));
  }, [pop]);
  const scale = pop.interpolate({ inputRange: [0, 1], outputRange: [0.85, 1] });
  const verdict = r.outcome === "win" ? "Kazandın" : r.outcome === "loss" ? "Kaybettin" : "Berabere";
  const left = hoursLeft(m.chat.expiresAt);
  const otherLabel = m.other.anonymous ? translateUI("RAKİP") : String(m.other.name || "").toLocaleUpperCase("tr-TR");
  return (
    <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
      <View style={[styles.hero, { alignItems: "center" }]}>
        <GoldWash height={190} />
        <Text style={[styles.heroEyebrow, { textAlign: "center" }]}>{translateUI("RASTGELE DÜELLO · {0}", { 0: String(m.title?.title || "").toLocaleUpperCase("tr-TR") })}</Text>
        <Animated.Text style={[styles.verdict, r.outcome === "loss" && { color: c.text }, { transform: [{ scale }] }]}>{translateUI(verdict)}</Animated.Text>
        <View style={styles.scoreRow} accessible accessibilityLabel={translateUI("Sen {0}, rakip {1}", { 0: r.you, 1: r.them })}>
          <View style={styles.scoreCol}>
            <Text style={[styles.scoreBig, r.outcome !== "loss" && { color: c.accent }]}>{r.you}</Text>
            <Text style={styles.scoreWho}>{translateUI("SEN")}</Text>
          </View>
          <Text style={styles.scoreDash}>–</Text>
          <View style={styles.scoreCol}>
            <Text style={[styles.scoreBig, r.outcome === "loss" && { color: c.accent }]}>{r.them}</Text>
            <Text style={styles.scoreWho}>{otherLabel}</Text>
          </View>
        </View>
        <Text style={styles.resultLine}>{translateUI("8 sorudan {0} doğru · rakip {1}", { 0: r.correct?.you ?? 0, 1: r.correct?.them ?? 0 })}</Text>
        <View style={styles.otherChip}>
          {m.other.anonymous ? <Lock size={12} color={c.dim} /> : <RetryImage source={{ uri: avatarOr(m.other.avatarUrl, m.other.id) }} style={styles.otherAvatar} />}
          <Text style={styles.otherText}>{m.other.anonymous ? translateUI("Bir Pellix kullanıcısı") : m.other.name}</Text>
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

      <Rounds rounds={m.rounds} styles={styles} c={c} otherLabel={otherLabel} />

      <ShareFan style={styles.inviteBtn} options={options} accessibilityLabel={translateUI("Arkadaşını düelloya davet et")}>
        <Send size={15} color={c.text} /><Text style={styles.secondaryBtnText}>{translateUI("Arkadaşını düelloya davet et")}</Text>
      </ShareFan>
      <TouchableOpacity style={styles.secondaryBtn} onPress={onAgain} disabled={busy}>
        <Shuffle size={15} color={c.text} /><Text style={styles.secondaryBtnText}>{translateUI("Aynı yapımda yeni rakip")}</Text>
      </TouchableOpacity>
      <TouchableOpacity style={styles.linkBtn} onPress={onLobby}><Text style={styles.linkText}>{translateUI("Başka yapım seç")}</Text></TouchableOpacity>
    </ScrollView>
  );
}

// Soru soru: sorunun metni, senin ve rakibin sonucu (rakip yoksa yalnızca senin).
function Rounds({ rounds, styles, c, otherLabel }) {
  if (!rounds?.length) return null;
  const mark = (a, who) => (
    <View style={styles.markCol}>
      <Text style={styles.markWho}>{who}</Text>
      {a == null ? <Text style={styles.markDim}>–</Text>
        : a.correct ? <View style={styles.markRow}><Check size={13} color={c.accent2} /><Text style={styles.markPts}>{`+${a.points}`}</Text></View>
          : <View style={styles.markRow}><X size={13} color={c.danger} /><Text style={styles.markDim}>{a.choice == null ? translateUI("süre") : "0"}</Text></View>}
    </View>
  );
  return <>
    <Text style={styles.sectionLabel}>{translateUI("SORU SORU")}</Text>
    {rounds.map((q) => (
      <View key={q.index} style={[styles.roundRow, q.golden && styles.roundGolden]}>
        <Text style={styles.roundNo}>{q.index + 1}</Text>
        <View style={{ flex: 1, minWidth: 0 }}>
          {q.golden && <Text style={styles.roundTag}>{translateUI("ALTIN SORU · 2X")}</Text>}
          <Text style={styles.roundText} numberOfLines={2}>{q.text}</Text>
          <Text style={styles.roundAnswer} numberOfLines={1}>{translateUI("Doğru: {0}", { 0: q.options?.[q.correctIndex] ?? "" })}</Text>
        </View>
        {mark(q.you, translateUI("SEN"))}
        {q.them !== null && q.them !== undefined && mark(q.them, otherLabel)}
      </View>
    ))}
  </>;
}

// ---- havuz boş: boş durum ----
function WaitingView({ m, styles, c, notice, options, onLobby }) {
  return (
    <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
      <View style={[styles.hero, { alignItems: "center" }]}>
        <GoldWash height={180} />
        <GoldRing icon={Hourglass} size={60} iconSize={26} style={{ marginBottom: 14 }} />
        <Text style={[styles.heroEyebrow, { textAlign: "center" }]}>{translateUI("YARIŞIN KAYDEDİLDİ · {0}", { 0: String(m.title?.title || "").toLocaleUpperCase("tr-TR") })}</Text>
        <Text style={[styles.heroTitle, { textAlign: "center" }]}>{translateUI("Bu yapımda henüz rakip yok")}</Text>
        <Text style={styles.waitScore}>{m.result?.you ?? 0}</Text>
        <Text style={styles.resultLine}>{translateUI("PUAN · 8 SORUDAN {0} DOĞRU", { 0: m.result?.correct?.you ?? 0 })}</Text>
        <Text style={[styles.heroSub, { textAlign: "center" }]}>{translateUI("Bu soruları senden önce yarışan olmadı. Biri aynı yapımı seçip seninle yarıştığında kim kazandı, bildirim olarak gelecek.")}</Text>
      </View>
      {!!notice && <Text style={styles.notice}>{translateUI(notice)}</Text>}
      <ShareFan style={styles.primaryBtn} options={options} accessibilityLabel={translateUI("Arkadaşını düelloya davet et")}>
        <Send size={16} color={SALON.onGold} /><Text style={styles.primaryBtnText}>{translateUI("Arkadaşını düelloya davet et")}</Text>
      </ShareFan>
      <Text style={styles.foot}>{translateUI("Davet linkini açan arkadaşın aynı 8 soruyu cevaplar, sonuç ikinize de gelir.")}</Text>
      <TouchableOpacity style={styles.secondaryBtn} onPress={onLobby}>
        <Shuffle size={15} color={c.text} /><Text style={styles.secondaryBtnText}>{translateUI("Rakibi hazır bir yapım seç")}</Text>
      </TouchableOpacity>
      <Rounds rounds={m.rounds} styles={styles} c={c} otherLabel="" />
    </ScrollView>
  );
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
    ruleRow: { flexDirection: "row", gap: 8, marginTop: 16 },
    rule: { flex: 1, backgroundColor: c.bg, borderRadius: 12, borderWidth: 1, borderColor: c.border, paddingVertical: 10, alignItems: "center" },
    ruleValue: { color: c.text, fontFamily: FONTS.marquee, fontSize: 24 },
    ruleLabel: { color: c.dim, fontFamily: FONTS.monoMedium, fontSize: 8.5, letterSpacing: 1 },
    ruleLine: { flexDirection: "row", alignItems: "center", gap: 7, marginTop: 12 },
    ruleText: { flex: 1, color: c.text, opacity: 0.85, fontSize: 11.5, lineHeight: 16 },
    inviteAvatar: { width: 84, height: 84, borderRadius: 42, borderWidth: 2, borderColor: c.accent, marginBottom: 12, backgroundColor: c.surface2 },
    notice: { color: c.accent, fontSize: 11.5, lineHeight: 16, textAlign: "center", marginTop: 12 },
    spoilerLine: { color: c.dim, fontSize: 11, lineHeight: 16, marginTop: 10, textAlign: "center" },
    primaryBtn: { minHeight: 48, marginTop: 14, borderRadius: 14, backgroundColor: c.accent, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 7, paddingHorizontal: 14 },
    primaryBtnText: { color: SALON.onGold, fontSize: 13, fontWeight: "900" },
    secondaryBtn: { minHeight: 46, marginTop: 10, borderRadius: 14, backgroundColor: c.surface2, borderWidth: 1, borderColor: c.border, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 7, paddingHorizontal: 14 },
    inviteBtn: { minHeight: 46, marginTop: 18, borderRadius: 14, backgroundColor: c.surface2, borderWidth: 1, borderColor: SALON.goldLine, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 7, paddingHorizontal: 14 },
    secondaryBtnText: { color: c.text, fontSize: 12.5, fontWeight: "800" },
    linkBtn: { alignSelf: "center", padding: 12, marginTop: 4 },
    linkText: { color: c.dim, fontSize: 12, fontWeight: "700" },
    foot: { color: c.dim, fontSize: 10.5, textAlign: "center", marginTop: 8, lineHeight: 15 },
    sectionLabel: { color: c.dim, fontSize: 9.5, fontWeight: "900", letterSpacing: 1, marginTop: 22, marginBottom: 9 },
    sectionRow: { flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", marginTop: 22, marginBottom: 4 },
    sectionMeta: { color: c.dim, fontFamily: FONTS.monoMedium, fontSize: 9.5, letterSpacing: 0.8 },
    pickHint: { color: c.dim, fontSize: 11.5, lineHeight: 16, marginBottom: 10 },
    card: { marginTop: 14, borderRadius: 16, padding: 16, backgroundColor: c.surface, borderWidth: 1, borderColor: c.border },
    cardTitle: { color: c.text, fontSize: 14, fontWeight: "900" },
    cardSub: { color: c.dim, fontSize: 12, lineHeight: 17, marginTop: 5 },
    stateRow: { flexDirection: "row", alignItems: "center", gap: 7 },
    emptyCard: { alignItems: "center", gap: 8, backgroundColor: c.surface, borderRadius: 18, borderWidth: 1, borderColor: c.border, padding: 22 },
    emptyTitle: { color: c.text, fontSize: 18, fontWeight: "900", textAlign: "center" },
    emptyText: { color: c.dim, fontSize: 12, lineHeight: 18, textAlign: "center", marginTop: 4 },
    row: { flexDirection: "row", alignItems: "center", gap: 11, backgroundColor: c.surface, borderWidth: 1, borderColor: c.border, borderRadius: 16, padding: 11, marginBottom: 8, marginTop: 2 },
    rowHot: { borderColor: c.accent, marginTop: 12 },
    avatar: { width: 42, height: 42, borderRadius: 21, backgroundColor: c.surface2 },
    anonAvatar: { width: 42, height: 42, borderRadius: 21, backgroundColor: c.surface2, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: c.border },
    rowTitle: { color: c.text, fontSize: 13.5, fontWeight: "800" },
    rowSub: { color: c.dim, fontSize: 10.5, marginTop: 2 },
    pill: { color: SALON.onGold, fontFamily: FONTS.monoMedium, fontSize: 11, backgroundColor: c.accent, paddingHorizontal: 9, paddingVertical: 5, borderRadius: 999, overflow: "hidden" },
    pillDim: { color: c.text, backgroundColor: c.surface2 },
    ticket: { flexDirection: "row", alignItems: "center", gap: 12, backgroundColor: c.surface, borderWidth: 1, borderColor: c.border, borderRadius: 14, padding: 10, marginBottom: 9, overflow: "hidden" },
    ticketPoster: { width: 46, height: 68, borderRadius: 8, backgroundColor: c.surface2 },
    ticketPerf: { width: 0, height: 60, borderLeftWidth: 1.5, borderStyle: "dashed", borderColor: c.border },
    ticketKind: { color: c.dim, fontFamily: FONTS.monoMedium, fontSize: 8.5, letterSpacing: 1, marginBottom: 3 },
    ticketTitle: { color: c.text, fontSize: 14, fontWeight: "800" },
    rivalTag: { color: c.dim, fontFamily: FONTS.monoMedium, fontSize: 9, letterSpacing: 0.8, marginTop: 5 },
    overlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.55)", justifyContent: "flex-end" },
    startSheet: { backgroundColor: c.surface, borderTopLeftRadius: 22, borderTopRightRadius: 22, borderWidth: 1, borderColor: SALON.goldLine, paddingHorizontal: 20, paddingTop: 16, paddingBottom: safeBottom, overflow: "hidden" },
    startPoster: { width: 92, height: 136, borderRadius: 12, backgroundColor: c.surface2, marginBottom: 12, borderWidth: 1, borderColor: SALON.goldLine },
    rivalBox: { flexDirection: "row", alignItems: "flex-start", gap: 8, alignSelf: "stretch", borderRadius: 12, padding: 11, marginTop: 14, backgroundColor: c.bg, borderWidth: 1, borderColor: c.border },
    rivalBoxHot: { backgroundColor: SALON.goldTint, borderColor: SALON.goldLine },
    rivalBoxText: { flex: 1, color: c.text, fontSize: 12, lineHeight: 17 },
    qHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 6 },
    qNumber: { color: c.accent, fontFamily: FONTS.monoMedium, fontSize: 11, letterSpacing: 1, width: 120 },
    seconds: { color: c.text, fontFamily: FONTS.marquee, fontSize: 26, minWidth: 34, textAlign: "center" },
    qScore: { color: c.text, fontFamily: FONTS.marquee, fontSize: 18 },
    qOpp: { color: c.dim, fontFamily: FONTS.monoMedium, fontSize: 10, letterSpacing: 0.6 },
    qTag: { color: c.dim, fontFamily: FONTS.monoMedium, fontSize: 9.5, letterSpacing: 1, marginTop: 14 },
    qText: { color: c.text, fontSize: 19, fontWeight: "800", lineHeight: 26, marginTop: 10, marginBottom: 16 },
    option: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 56, backgroundColor: c.surface, borderWidth: 1, borderColor: c.border, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 10, marginBottom: 9 },
    optionMine: { borderColor: c.accent, backgroundColor: SALON.goldTint },
    optionRight: { borderColor: c.accent2, backgroundColor: `${c.accent2}1f` },
    optionWrong: { borderColor: c.danger, backgroundColor: `${c.danger}14` },
    letter: { width: 28, height: 28, borderRadius: 8, backgroundColor: c.surface2, alignItems: "center", justifyContent: "center" },
    letterText: { color: c.text, fontFamily: FONTS.monoMedium, fontSize: 12 },
    optionText: { flex: 1, color: c.text, fontSize: 14, fontWeight: "700", lineHeight: 19 },
    oppTag: { borderRadius: 999, paddingHorizontal: 8, paddingVertical: 3, borderWidth: 1, borderColor: c.dim },
    oppTagText: { color: c.dim, fontFamily: FONTS.monoMedium, fontSize: 8.5, letterSpacing: 0.8 },
    status: { color: c.dim, fontSize: 12.5, textAlign: "center", marginTop: 8, fontWeight: "800" },
    oppLine: { color: c.dim, fontFamily: FONTS.monoMedium, fontSize: 11, textAlign: "center", marginTop: 6, letterSpacing: 0.3 },
    verdict: { color: c.accent, fontFamily: FONTS.marquee, fontSize: 46, lineHeight: 50, marginTop: 6 },
    scoreRow: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 14, marginTop: 6 },
    scoreCol: { alignItems: "center", minWidth: 96 },
    scoreBig: { color: c.text, fontFamily: FONTS.marquee, fontSize: 52, lineHeight: 56 },
    scoreWho: { color: c.dim, fontFamily: FONTS.monoMedium, fontSize: 9, letterSpacing: 1.2 },
    scoreDash: { color: c.dim, fontFamily: FONTS.marquee, fontSize: 34 },
    resultLine: { color: c.text, fontFamily: FONTS.monoMedium, fontSize: 10.5, letterSpacing: 0.6, marginTop: 8, textAlign: "center" },
    waitScore: { color: c.accent, fontFamily: FONTS.marquee, fontSize: 64, lineHeight: 68, marginTop: 6 },
    otherChip: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 12, borderRadius: 999, paddingHorizontal: 11, paddingVertical: 6, borderWidth: 1, borderColor: c.border, backgroundColor: c.bg },
    otherAvatar: { width: 18, height: 18, borderRadius: 9 },
    otherText: { color: c.text, fontSize: 11.5, fontWeight: "800" },
    roundRow: { flexDirection: "row", alignItems: "center", gap: 10, backgroundColor: c.surface, borderRadius: 14, borderWidth: 1, borderColor: c.border, padding: 10, marginBottom: 7 },
    roundGolden: { borderColor: SALON.goldLine },
    roundNo: { width: 20, color: c.dim, fontFamily: FONTS.marquee, fontSize: 18, textAlign: "center" },
    roundTag: { color: c.accent, fontFamily: FONTS.monoMedium, fontSize: 8, letterSpacing: 0.8, marginBottom: 2 },
    roundText: { color: c.text, fontSize: 12, fontWeight: "700", lineHeight: 16 },
    roundAnswer: { color: c.dim, fontSize: 10.5, marginTop: 3 },
    markCol: { alignItems: "center", minWidth: 46 },
    markWho: { color: c.dim, fontFamily: FONTS.monoMedium, fontSize: 7.5, letterSpacing: 0.8, marginBottom: 3 },
    markRow: { flexDirection: "row", alignItems: "center", gap: 3 },
    markPts: { color: c.text, fontFamily: FONTS.monoMedium, fontSize: 10.5 },
    markDim: { color: c.dim, fontFamily: FONTS.monoMedium, fontSize: 10.5 },
    actionSheet: { backgroundColor: c.surface, borderTopLeftRadius: 20, borderTopRightRadius: 20, paddingHorizontal: 18, paddingTop: 14, paddingBottom: safeBottom },
    actionRow: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 50, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: c.border },
    actionText: { color: c.text, fontSize: 14, fontWeight: "800" },
  });
}
