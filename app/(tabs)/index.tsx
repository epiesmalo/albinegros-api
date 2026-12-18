import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  Image,
  ImageBackground,
  Linking,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import AnimatedPressable from '../../components/AnimatedPressable';
import { colors } from '../../theme/colors';

import { CACHE_KEYS, getCache, saveCache } from '../../utils/cache';

const NEXT_MATCH_BG = require('../../assets/images/next-match-bg.png');
const CASTELLON_LOGO_URL = 'https://archivos.albinegroscastellon.com/cas.png';

type NextMatch = {
  teamName: string;
  teamShortName?: string;
  opponent: string;
  opponentShortName?: string;
  isHome?: boolean;
  date: string;
  time: string;
  stadium: string;
  competition: string;
  teamLogo: string;
  opponentLogo: string;
  updatedAt?: string | null;
};

type AdItem = {
  id: string;
  title: string;
  text: string;
  link: string;
  image: string;
};

const formatMatchWeekday = (date?: string) => {
  if (!date) return '';

  let parsedDate: Date;

  const spanishDateMatch = date.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);

  if (spanishDateMatch) {
    const [, day, month, year] = spanishDateMatch;
    parsedDate = new Date(
      Number(year),
      Number(month) - 1,
      Number(day),
      12,
      0,
      0
    );
  } else {
    const normalizedDate = date.includes('T') ? date : `${date}T12:00:00`;
    parsedDate = new Date(normalizedDate);
  }

  if (Number.isNaN(parsedDate.getTime())) {
    return '';
  }

  const weekday = new Intl.DateTimeFormat('es-ES', {
    weekday: 'long',
    timeZone: 'Europe/Madrid',
  }).format(parsedDate);

  return weekday.charAt(0).toUpperCase() + weekday.slice(1);
};

const formatMainDate = (date?: string) => {
  if (!date) return '';

  const normalizedDate = date.includes('T') ? date : `${date}T12:00:00`;
  const parsedDate = new Date(normalizedDate);

  if (Number.isNaN(parsedDate.getTime())) {
    return date;
  }

  const day = parsedDate.getDate();
  const month = parsedDate
    .toLocaleDateString('es-ES', { month: 'short' })
    .replace('.', '')
    .toUpperCase();

  return `${day} ${month}`;
};

const getLogoUrl = (teamName?: string, logo?: string) => {
  const normalizedName = String(teamName || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

  if (normalizedName.includes('castellon')) {
    return CASTELLON_LOGO_URL;
  }

  return String(logo || '').trim();
};

const getDisplayTeamName = (shortName?: string, fullName?: string) => {
  const selectedName = String(shortName || fullName || '').trim();

  if (!selectedName) return '';

  const normalizedName = selectedName
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

  if (normalizedName.includes('castellon')) {
    return 'C.D. CASTELLÓN';
  }

  if (normalizedName.includes('real sociedad')) {
    return 'REAL SOCIEDAD B';
  }

  return selectedName.toUpperCase();
};




function HomeMatchSkeleton() {
  return (
    <View style={styles.skeletonWrap}>
      <View style={styles.skeletonTeamsRow}>
        <View style={styles.skeletonTeam}>
          <View style={styles.skeletonLogo} />
          <View style={[styles.skeletonLine, styles.skeletonTeamName]} />
        </View>

        <View style={styles.skeletonVs} />

        <View style={styles.skeletonTeam}>
          <View style={styles.skeletonLogo} />
          <View style={[styles.skeletonLine, styles.skeletonTeamName]} />
        </View>
      </View>

      <View style={styles.skeletonInfoPanel}>
        {[1, 2, 3].map((item) => (
          <View key={item} style={styles.skeletonInfoItem}>
            <View style={styles.skeletonIcon} />
            <View style={[styles.skeletonLine, styles.skeletonInfoMain]} />
            <View style={[styles.skeletonLine, styles.skeletonInfoSub]} />
          </View>
        ))}
      </View>

      <View style={styles.skeletonButton} />
    </View>
  );
}

export default function HomeScreen() {
  const tickerAnimation = useRef(new Animated.Value(0)).current;
const [tickerContainerWidth, setTickerContainerWidth] = useState(0);
const [tickerTextWidth, setTickerTextWidth] = useState(0);

const [tickerText, setTickerText] = useState('');
const [tickerActive, setTickerActive] = useState(false);

useEffect(() => {
  if (!tickerActive || !tickerText || !tickerContainerWidth || !tickerTextWidth) {
  return;
}

  tickerAnimation.setValue(tickerContainerWidth);

  const distance = tickerContainerWidth + tickerTextWidth;

  const animation = Animated.loop(
    Animated.timing(tickerAnimation, {
      toValue: -tickerTextWidth,
      duration: distance * 18,
      easing: Easing.linear,
      useNativeDriver: true,
    })
  );

  animation.start();

  return () => animation.stop();
}, [
  tickerAnimation,
  tickerContainerWidth,
  tickerTextWidth,
  tickerText,
  tickerActive,
]);
  const [nextMatch, setNextMatch] = useState<NextMatch | null>(null);
  const [ads, setAds] = useState<AdItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);


const quickLinks = [
  { id: '5', title: 'Nosotros', route: '/about', icon: 'information-circle' },
  { id: '1', title: 'Clasificación', route: '/(tabs)/explore', icon: 'trophy' },
  { id: '2', title: 'Partidos', route: '/(tabs)/calendar', icon: 'calendar' },
  { id: '3', title: 'Media', route: '/(tabs)/media', icon: 'musical-notes' },
  { id: '4', title: 'Galería', route: '/(tabs)/gallery', icon: 'images' },
  { id: '6', title: 'Tienda', route: '/(tabs)/shop', icon: 'bag-handle' },
  { id: '7', title: 'Radio', route: '/(tabs)/radio', icon: 'radio' },
  { id: '8', title: 'Noticias', route: '/(tabs)/news', icon: 'newspaper' },
  { id: '9', title: 'Notificaciones', route: '/notifications', icon: 'notifications' },
  { id: '10', title: 'Juegos', route: '/juegos', icon: 'game-controller' },
] as const;

  useEffect(() => {
    loadHomeData();
  }, []);



  const loadHomeData = async (isRefresh = false) => {
  try {
    if (isRefresh) {
      setRefreshing(true);
    } else {
      const [cachedMatch, cachedAds] = await Promise.all([
        getCache<NextMatch>(CACHE_KEYS.HOME_NEXT_MATCH),
        getCache<AdItem[]>(CACHE_KEYS.HOME_ADS),
      ]);

      if (cachedMatch?.data) {
        setNextMatch(cachedMatch.data);
   }

      if (Array.isArray(cachedAds?.data)) {
        setAds(cachedAds.data);
      }

      const availableSavedAt =
        cachedMatch?.savedAt || cachedAds?.savedAt || null;

      if (cachedMatch?.data || cachedAds?.data) {
 
        setLoading(false);
      } else {
        setLoading(true);
      }
    }

  const [matchRes, adsRes, tickerRes] = await Promise.all([
  fetch('https://albinegros-api.onrender.com/api/admin/next-match'),
  fetch('https://albinegros-api.onrender.com/api/admin/ads'),
  fetch('https://albinegros-api.onrender.com/api/admin/ticker'),
]);

    if (!matchRes.ok) {
      throw new Error(
        `Error cargando próximo partido: HTTP ${matchRes.status}`
      );
    }

    if (!adsRes.ok) {
      throw new Error(
        `Error cargando patrocinadores: HTTP ${adsRes.status}`
      );
    }
    if (!tickerRes.ok) {
  throw new Error(
    `Error cargando ticker: HTTP ${tickerRes.status}`
  );
}

   const matchData = await matchRes.json();
const adsData = await adsRes.json();
const tickerData = await tickerRes.json();

    if (!matchData || typeof matchData !== 'object') {
      throw new Error('La respuesta del próximo partido no es válida.');
    }

    const normalizedAds = Array.isArray(adsData) ? adsData : [];

    setNextMatch(matchData);
    setAds(normalizedAds);
    setTickerText(
  typeof tickerData?.text === 'string'
    ? tickerData.text
    : ''
);

setTickerActive(
  Boolean(tickerData?.active)
);

 

    await Promise.all([
      saveCache(CACHE_KEYS.HOME_NEXT_MATCH, matchData),
      saveCache(CACHE_KEYS.HOME_ADS, normalizedAds),
    ]);
  } catch (error) {
    console.log('Error cargando datos del inicio:', error);

    const [cachedMatch, cachedAds] = await Promise.all([
      getCache<NextMatch>(CACHE_KEYS.HOME_NEXT_MATCH),
      getCache<AdItem[]>(CACHE_KEYS.HOME_ADS),
    ]);

    if (cachedMatch?.data) {
      setNextMatch(cachedMatch.data);
 
    }

    if (Array.isArray(cachedAds?.data)) {
      setAds(cachedAds.data);
    }

    const availableSavedAt =
      cachedMatch?.savedAt || cachedAds?.savedAt || null;

    if (cachedMatch?.data || cachedAds?.data) {
 
    }
  } finally {
    setLoading(false);
    setRefreshing(false);
  }
};

  const openLink = async (url: string) => {
    const cleanUrl = url?.trim();

    if (!cleanUrl) return;

    try {
      await Linking.openURL(cleanUrl);
    } catch (error) {
      console.log('Error al abrir el enlace:', cleanUrl, error);
    }
  };

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => loadHomeData(true)}
          tintColor={colors.accent}
          colors={[colors.accent]}
          progressBackgroundColor="#101010"
        />
      }
    >
<View>
  <View style={styles.headerCard}>
    <Image
      source={require('../../assets/images/escudo1.png')}
      style={styles.logo}
    />

    <View style={styles.headerTextBox}>
      <Text style={styles.title}>Albinegros Castellón</Text>
      <Text style={styles.subtitle}>
        Toda la información del club en una sola app
      </Text>
    </View>
  </View>
</View>

      <View>
      <View style={styles.socialContainer}>
        <View style={styles.socialButtonWrapper}>
          <AnimatedPressable
            style={[styles.socialButton, styles.animatedSocialButton]}
            pressedScale={0.97}
            onPress={() =>
              Linking.openURL('https://www.albinegroscastellon.com')
            }
          >
            <Ionicons name="globe-outline" size={20} color={colors.accent} />
            <Text style={styles.socialText}>Web</Text>
          </AnimatedPressable>
        </View>

        <View style={styles.socialButtonWrapper}>
          <AnimatedPressable
            style={[styles.socialButton, styles.animatedSocialButton]}
            pressedScale={0.97}
            onPress={() =>
              Linking.openURL(
                'https://www.instagram.com/albinegroscastellon'
              )
            }
          >
            <Ionicons name="logo-instagram" size={20} color={colors.accent} />
            <Text style={styles.socialText}>Instagram</Text>
          </AnimatedPressable>
        </View>
      </View>
      </View>
{tickerActive && tickerText.trim() ? (
  <View style={styles.newsTicker}>
    <View style={styles.newsTickerLabel}>
      <Text style={styles.newsTickerLabelText}>ÚLTIMA HORA</Text>
    </View>

    <View
      style={styles.newsTickerContent}
      onLayout={(event) =>
        setTickerContainerWidth(event.nativeEvent.layout.width)
      }
    >
      <Animated.Text
  numberOfLines={1}
  ellipsizeMode="clip"
  style={[
    styles.newsTickerText,
    {
      width: Math.max(2000, tickerText.length * 16),
      transform: [{ translateX: tickerAnimation }],
    },
  ]}
  onTextLayout={(event) => {
    const line = event.nativeEvent.lines[0];

    if (line?.width) {
      setTickerTextWidth(line.width);
    }
  }}
>
  {tickerText}
</Animated.Text>
    </View>
  </View>
) : null}
      <View>
      <ImageBackground
        source={NEXT_MATCH_BG}
        imageStyle={styles.matchBackgroundImage}
        style={styles.matchCard}
      >
        <View style={styles.matchOverlay} />

        <View style={styles.matchContent}>
          <Text style={styles.cardLabel}>PRÓXIMO PARTIDO</Text>

          {loading && <HomeMatchSkeleton />}

          {!loading && nextMatch && (
            <>
              <View style={styles.matchRow}>
                <View style={styles.teamBox}>
                  <Image
  source={{
    uri:
      nextMatch.teamName?.toLowerCase().includes('real sociedad')
        ? 'https://media.api-sports.io/football/teams/9585.png'
        : getLogoUrl(nextMatch.teamName, nextMatch.teamLogo),
  }}
  style={styles.teamLogo}
  resizeMode="contain"
/>

  <Text style={styles.teamName} numberOfLines={1}>
  {getDisplayTeamName(
    nextMatch.teamShortName,
    nextMatch.teamName
  )}
</Text>
                </View>

                <View style={styles.vsBox}>
                  <Text style={styles.vsText}>VS</Text>
                </View>

                <View style={styles.teamBox}>
                  <Image
                    source={{
                      uri: getLogoUrl(
                        nextMatch.opponent,
                        nextMatch.opponentLogo
                      ),
                    }}
                    style={styles.teamLogo}
                    resizeMode="contain"
                  />

                  <Text style={styles.teamName} numberOfLines={1}>
  {getDisplayTeamName(
    nextMatch.opponentShortName,
    nextMatch.opponent
  )}
</Text>
                </View>
              </View>

              <View style={styles.bottomPanel}>
                <View style={styles.matchInfoPanel}>
                  <View style={styles.infoItem}>
                    <Ionicons
                      name="calendar-outline"
                      size={21}
                      color={colors.accent}
                    />
                    <Text style={styles.infoWeekday}>
                      {formatMatchWeekday(nextMatch.date)}
                    </Text>
                    <Text style={styles.infoMain}>
                      {formatMainDate(nextMatch.date)}
                    </Text>
                    <Text style={styles.infoTime}>{nextMatch.time}</Text>
                    <Text style={styles.infoSub}>Fecha y hora</Text>
                  </View>

                  <View style={styles.infoDivider} />

                  <View style={styles.infoItem}>
                    <Ionicons
                      name="location-outline"
                      size={21}
                      color={colors.accent}
                    />
                    <Text
                      style={styles.infoMain}
                      numberOfLines={2}
                      adjustsFontSizeToFit
                      minimumFontScale={0.75}
                    >
                      {nextMatch.stadium}
                    </Text>
                    <Text style={styles.infoSub}>Estadio</Text>
                  </View>

                  <View style={styles.infoDivider} />

                  <View style={styles.infoItem}>
                    <Ionicons
                      name="trophy-outline"
                      size={21}
                      color={colors.accent}
                    />
                    <Text
                      style={styles.infoMain}
                      numberOfLines={2}
                      adjustsFontSizeToFit
                      minimumFontScale={0.7}
                    >
                      {nextMatch.competition}
                    </Text>
                    <Text style={styles.infoSub}>Competición</Text>
                  </View>
                </View>

                
              </View>
            </>
          )}
        </View>
      </ImageBackground>
      </View>

      <View>
  <Text style={styles.sectionTitle}>MENU</Text>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.quickLinksContent}
      >
        {quickLinks.map((item) => (
          <AnimatedPressable
            key={item.id}
            style={styles.quickLinkCard}
            pressedScale={0.95}
            animationDuration={110}
            onPress={() => router.push(item.route as any)}
          >
            <View style={styles.quickIconWrapper}>
              <Ionicons
                name={item.icon}
                size={25}
                color={colors.accent}
              />
            </View>

            <Text style={styles.quickLinkTitle} numberOfLines={2}>
              {item.title}
            </Text>
          </AnimatedPressable>
        ))}
      </ScrollView>
      </View>

      <View>
  <Text style={styles.sectionTitle}>Patrocinadores oficiales</Text>

      <View style={styles.sponsorsStrip}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.sponsorsContent}
        >
          {ads.map((ad) => (
            <AnimatedPressable
              key={ad.id}
              style={styles.sponsorCard}
              pressedScale={0.96}
              animationDuration={110}
              onPress={() => openLink(ad.link)}
            >
              <Image source={{ uri: ad.image }} style={styles.sponsorImage} />

              <Text style={styles.sponsorTitle} numberOfLines={2}>
                {ad.title}
              </Text>
            </AnimatedPressable>
          ))}
        </ScrollView>
      </View>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#000000',
  },
  content: {
    padding: 16,
    paddingBottom: 30,
    backgroundColor: '#000000',
  },
  headerCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#0b0b0b',
    borderRadius: 18,
    padding: 14,
    borderWidth: 1,
    borderColor: '#262626',
    marginTop: 6,
    marginBottom: 10,
  },
  logo: {
    width: 58,
    height: 58,
    marginRight: 12,
  },
  headerTextBox: {
    flex: 1,
  },
  title: {
    fontSize: 22,
    fontWeight: '900',
    color: '#ffffff',
  },
  subtitle: {
    fontSize: 12,
    color: '#a8a8a8',
    marginTop: 4,
  },
  socialContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  socialButtonWrapper: {
    flex: 1,
    marginHorizontal: 4,
  },

  animatedSocialButton: {
    flex: 0,
    marginHorizontal: 0,
    width: '100%',
  },

  socialButton: {
    flex: 1,
    backgroundColor: '#101010',
    paddingVertical: 12,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    marginHorizontal: 4,
    borderWidth: 1,
    borderColor: '#2a2a2a',
    flexDirection: 'row',
  },
  socialText: {
    fontSize: 14,
    fontWeight: '900',
    color: '#ffffff',
    marginLeft: 8,
  },
newsTicker: {
  flexDirection: 'row',
  alignItems: 'center',
  height: 42,
  marginHorizontal: 24,
  marginBottom: 14,
  borderWidth: 1,
  borderColor: '#315C3A',
  borderRadius: 10,
  overflow: 'hidden',
  backgroundColor: '#0D0D0D',
},

newsTickerLabel: {
  height: '100%',
  justifyContent: 'center',
  paddingHorizontal: 12,
  backgroundColor: '#315C3A',
},

newsTickerLabelText: {
  color: '#000000',
  fontSize: 11,
  fontWeight: '900',
},

newsTickerContent: {
  flex: 1,
  height: '100%',
  justifyContent: 'center',
  overflow: 'hidden',
},

newsTickerText: {
  color: '#FFFFFF',
  fontSize: 13,
  fontWeight: '700',
  position: 'absolute',
  left: 0,
},
  matchCard: {
    height: 444,
    borderRadius: 24,
    overflow: 'hidden',
    marginBottom: 20,
    backgroundColor: '#000000',
    borderWidth: 1,
    borderColor: '#1f1f1f',
  },
  matchBackgroundImage: {
    borderRadius: 24,
    resizeMode: 'cover',
  },
  matchOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0, 0, 0, 0.32)',
  },
  matchContent: {
    flex: 1,
    padding: 16,
    justifyContent: 'space-between',
  },
  cardLabel: {
    fontSize: 18,
    fontWeight: '900',
    color: colors.accent,
    letterSpacing: 0.8,
  },
  skeletonWrap: {
    flex: 1,
    justifyContent: 'flex-end',
    paddingTop: 54,
  },

  skeletonTeamsRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'flex-end',
    marginBottom: 12,
  },

  skeletonTeam: {
    width: '39%',
    alignItems: 'center',
  },

  skeletonLogo: {
    width: 94,
    height: 94,
    borderRadius: 47,
    backgroundColor: 'rgba(255, 255, 255, 0.09)',
    marginBottom: 9,
  },

  skeletonVs: {
    width: 42,
    height: 24,
    borderRadius: 8,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    marginHorizontal: 6,
    marginBottom: 30,
  },

  skeletonLine: {
    backgroundColor: 'rgba(255, 255, 255, 0.09)',
    borderRadius: 6,
  },

  skeletonTeamName: {
    width: '72%',
    height: 13,
  },

  skeletonInfoPanel: {
    minHeight: 92,
    flexDirection: 'row',
    alignItems: 'stretch',
    backgroundColor: 'rgba(0, 0, 0, 0.68)',
    borderRadius: 18,
    paddingVertical: 10,
    paddingHorizontal: 6,
    borderWidth: 1,
    borderColor: 'rgba(212, 175, 55, 0.24)',
  },

  skeletonInfoItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },

  skeletonIcon: {
    width: 21,
    height: 21,
    borderRadius: 7,
    backgroundColor: 'rgba(212, 175, 55, 0.16)',
    marginBottom: 6,
  },

  skeletonInfoMain: {
    width: '65%',
    height: 12,
    marginBottom: 5,
  },

  skeletonInfoSub: {
    width: '48%',
    height: 8,
    backgroundColor: 'rgba(212, 175, 55, 0.12)',
  },

  skeletonButton: {
    alignSelf: 'center',
    width: 196,
    height: 52,
    borderRadius: 18,
    marginTop: 9,
    backgroundColor: 'rgba(255, 255, 255, 0.07)',
    borderWidth: 1,
    borderColor: 'rgba(212, 175, 55, 0.2)',
  },
  matchRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'flex-end',
    marginTop: 112,
    marginBottom: 10,
  },
  teamBox: {
    width: '39%',
    alignItems: 'center',
  },
  teamLogo: {
    width: 94,
    height: 94,
    resizeMode: 'contain',
    marginBottom: 9,
  },
  teamName: {
    width: '100%',
    fontSize: 13,
    lineHeight: 16,
    fontWeight: '900',
    color: '#ffffff',
    textAlign: 'center',
    textShadowColor: 'rgba(0, 0, 0, 0.95)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 6,
    paddingHorizontal: 0,
  },
  vsBox: {
    width: '14%',
    alignItems: 'center',
    justifyContent: 'center',
    paddingBottom: 23,
  },
  vsText: {
    fontSize: 32,
    fontWeight: '900',
    color: '#ffffff',
    fontStyle: 'italic',
    textShadowColor: 'rgba(0, 0, 0, 0.95)',
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 7,
  },
  bottomPanel: {
    marginTop: 2,
  },
  matchInfoPanel: {
    minHeight: 92,
    flexDirection: 'row',
    alignItems: 'stretch',
    backgroundColor: 'rgba(0, 0, 0, 0.68)',
    borderRadius: 18,
    paddingVertical: 10,
    paddingHorizontal: 6,
    borderWidth: 1,
    borderColor: 'rgba(212, 175, 55, 0.38)',
  },
  infoItem: {
    flex: 1,
    minWidth: 0,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  infoWeekday: {
    marginTop: 4,
    fontSize: 10,
    lineHeight: 12,
    fontWeight: '900',
    color: '#FFFFFF',
    textAlign: 'center',
    textTransform: 'uppercase',
    letterSpacing: 0.45,
  },

  infoMain: {
    marginTop: 4,
    fontSize: 12,
    lineHeight: 14,
    fontWeight: '900',
    color: '#ffffff',
    textAlign: 'center',
  },
  infoTime: {
    marginTop: 1,
    fontSize: 17,
    lineHeight: 19,
    fontWeight: '900',
    color: colors.accent,
    textAlign: 'center',
  },
  infoSub: {
    marginTop: 3,
    fontSize: 9,
    lineHeight: 11,
    fontWeight: '800',
    color: colors.accent,
    textAlign: 'center',
  },
  infoDivider: {
    width: 1,
    marginVertical: 9,
    backgroundColor: 'rgba(212, 175, 55, 0.42)',
  },
  

  
  sectionTitle: {
    fontSize: 20,
    fontWeight: '900',
    color: '#ffffff',
    marginBottom: 10,
    marginTop: 2,
  },
  quickLinksContent: {
    paddingRight: 8,
    paddingBottom: 22,
  },
  quickLinkCard: {
    width: 88,
    minHeight: 90,
    backgroundColor: '#101010',
    borderRadius: 16,
    paddingVertical: 12,
    paddingHorizontal: 8,
    marginRight: 10,
    borderWidth: 1,
    borderColor: '#262626',
    alignItems: 'center',
    justifyContent: 'center',
  },
  quickIconWrapper: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: '#050505',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 8,
  },
  quickLinkTitle: {
    fontSize: 12,
    lineHeight: 15,
    fontWeight: '800',
    color: '#ffffff',
    textAlign: 'center',
  },
  sponsorsStrip: {
    backgroundColor: '#050505',
    borderRadius: 20,
    paddingVertical: 12,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#222222',
  },
  sponsorsContent: {
    paddingHorizontal: 12,
  },
  sponsorCard: {
    width: 142,
    height: 80,
    borderRadius: 14,
    backgroundColor: '#0d0d0d',
    marginRight: 10,
    padding: 8,
    borderWidth: 1,
    borderColor: '#222222',
    justifyContent: 'center',
    alignItems: 'center',
  },
  sponsorImage: {
    width: '100%',
    height: 42,
    borderRadius: 8,
    resizeMode: 'contain',
    marginBottom: 5,
  },
  sponsorTitle: {
    fontSize: 11,
    lineHeight: 12,
    fontWeight: '900',
    color: '#ffffff',
    textAlign: 'center',
  },
});