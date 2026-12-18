import * as WebBrowser from 'expo-web-browser';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Image,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View
} from 'react-native';
import { colors } from '../../theme/colors';
import { CACHE_KEYS, getCache, saveCache } from '../../utils/cache';

type NewsItem = {
  id: string;
  title: string;
  description: string;
  image: string;
  link: string;
  date: string;
  source: string;
};

type NewsSourceTab = 'albinegros' | 'official';

const OFFICIAL_NEWS_URL =
  'https://www.cdcastellon.com/wp-json/wp/v2/posts?per_page=30&_embed';

function decodeHtml(value: string) {
  return (value || '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;|&#160;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#039;|&apos;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&#8230;/gi, '…')
    .replace(/&#8211;/gi, '–')
    .replace(/&#8212;/gi, '—')
    .replace(/&#8216;|&#8217;/gi, '’')
    .replace(/&#8220;|&#8221;/gi, '“')
    .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)))
    .replace(/\s+/g, ' ')
    .trim();
}

function getOfficialImage(post: any) {
  const media = post?._embedded?.['wp:featuredmedia']?.[0];
  return (
    media?.media_details?.sizes?.['post-thumbnail-size']?.source_url ||
    media?.media_details?.sizes?.['blog-grid']?.source_url ||
    media?.media_details?.sizes?.medium_large?.source_url ||
    media?.media_details?.sizes?.large?.source_url ||
    media?.source_url ||
    ''
  );
}

function normalizeOfficialNews(data: any): NewsItem[] {
  if (!Array.isArray(data)) return [];

  return data.map((post) => ({
    id: `official-${post?.id ?? post?.slug ?? Math.random()}`,
    title: decodeHtml(post?.title?.rendered || ''),
    description: decodeHtml(post?.excerpt?.rendered || ''),
    image: getOfficialImage(post),
    link: post?.link || '',
    date: post?.date || '',
    source: 'CD Castellón',
  }));
}

const NEWS_PER_PAGE = 5;
const FALLBACK_NEWS_IMAGE = require('../../assets/images/news_fallback.png');

function formatRelativeDate(dateValue: string) {
  if (!dateValue) return '';

  const parsedDate = new Date(dateValue);

  if (Number.isNaN(parsedDate.getTime())) {
    return dateValue;
  }

  const now = new Date();
  const diffMs = now.getTime() - parsedDate.getTime();
  const diffMinutes = Math.floor(diffMs / 60_000);
  const diffHours = Math.floor(diffMs / 3_600_000);
  const diffDays = Math.floor(diffMs / 86_400_000);

  if (diffMinutes < 1) return 'Ahora';
  if (diffMinutes < 60) return `Hace ${diffMinutes} min`;

  if (diffHours < 24) {
    return diffHours === 1 ? 'Hace 1 hora' : `Hace ${diffHours} horas`;
  }

  if (diffDays === 1) return 'Ayer';
  if (diffDays < 7) return `Hace ${diffDays} días`;

  return new Intl.DateTimeFormat('es-ES', {
    day: '2-digit',
    month: 'short',
  })
    .format(parsedDate)
    .replace('.', '');
}

function normalizeSource(source: string) {
  return source?.trim() || 'Albinegros Castellón';
}

function NewsSkeleton() {
  return (
    <View>
      <View style={[styles.skeletonCard, styles.skeletonHero]}>
        <View style={styles.skeletonHeroImage} />

        <View style={styles.skeletonContent}>
          <View style={[styles.skeletonLine, { width: '36%' }]} />
          <View style={[styles.skeletonLine, { width: '92%', height: 18 }]} />
          <View style={[styles.skeletonLine, { width: '72%', height: 18 }]} />
          <View style={[styles.skeletonLine, { width: '48%' }]} />
        </View>
      </View>

      {[1, 2, 3, 4].map((item) => (
        <View key={item} style={styles.skeletonCompactCard}>
          <View style={styles.skeletonCompactImage} />

          <View style={styles.skeletonCompactContent}>
            <View style={[styles.skeletonLine, { width: '38%' }]} />
            <View style={[styles.skeletonLine, { width: '94%', height: 16 }]} />
            <View style={[styles.skeletonLine, { width: '68%', height: 16 }]} />
            <View style={[styles.skeletonLine, { width: '48%' }]} />
          </View>
        </View>
      ))}
    </View>
  );
}

export default function NewsScreen() {
  const [news, setNews] = useState<NewsItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const [usingCachedData, setUsingCachedData] = useState(false);
  const [cacheSavedAt, setCacheSavedAt] = useState<string | null>(null);
  const [currentTime, setCurrentTime] = useState(Date.now());
  const [activeSource, setActiveSource] = useState<NewsSourceTab>('albinegros');
  const [officialNews, setOfficialNews] = useState<NewsItem[]>([]);
  const [officialLoading, setOfficialLoading] = useState(true);
  const [officialRefreshing, setOfficialRefreshing] = useState(false);
  const officialRequestInFlight = useRef(false);
  const officialNewsRef = useRef<NewsItem[]>([]);
  const [officialError, setOfficialError] = useState('');

  const loadNews = useCallback(async (isRefresh = false) => {
  try {
    if (isRefresh) {
      setRefreshing(true);
    } else {
      const cachedNews = await getCache<NewsItem[]>(CACHE_KEYS.NEWS);

      if (
        Array.isArray(cachedNews?.data) &&
        cachedNews.data.length > 0
      ) {
        setNews(cachedNews.data);
        setFailedImages({});
        setUsingCachedData(true);
        setCacheSavedAt(cachedNews.savedAt);
        setCurrentTime(Date.now());
        setLoading(false);
      } else {
        setLoading(true);
      }
    }

    setError('');

    const response = await fetch(
      'https://api.albinegroscastellon.com/news'
    );

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }

    const data = await response.json();
    const normalizedNews: NewsItem[] = Array.isArray(data) ? data : [];

    setNews(normalizedNews);
    setFailedImages({});
    setUsingCachedData(false);
    setCacheSavedAt(null);
    setCurrentTime(Date.now());

    await saveCache(CACHE_KEYS.NEWS, normalizedNews);
  } catch (err) {
    console.error('Error cargando noticias:', err);

    const cachedNews = await getCache<NewsItem[]>(CACHE_KEYS.NEWS);

    if (
      Array.isArray(cachedNews?.data) &&
      cachedNews.data.length > 0
    ) {
      setNews(cachedNews.data);
        setFailedImages({});
      setUsingCachedData(true);
      setCacheSavedAt(cachedNews.savedAt);
      setCurrentTime(Date.now());
      setError('');
    } else {
      setError('No se pudieron cargar las noticias.');
      setNews([]);
    }
  } finally {
    setLoading(false);
    setRefreshing(false);
  }
}, []);

  const loadOfficialNews = useCallback(async (isRefresh = false) => {
    if (officialRequestInFlight.current) return;
    officialRequestInFlight.current = true;

    const showOfficialNews = (items: NewsItem[]) => {
      officialNewsRef.current = items;
      setOfficialNews(items);
      setOfficialLoading(false);
    };

    try {
      setOfficialError('');
      if (isRefresh) setOfficialRefreshing(true);
      if (officialNewsRef.current.length === 0) setOfficialLoading(true);

      if (!isRefresh && officialNewsRef.current.length === 0) {
        const cached = await getCache<NewsItem[]>(CACHE_KEYS.OFFICIAL_NEWS);
        if (Array.isArray(cached?.data) && cached.data.length > 0) {
          showOfficialNews(cached.data);
        }
      }

      const response = await fetch(OFFICIAL_NEWS_URL);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);

      const data = await response.json();
      if (!Array.isArray(data)) throw new Error('Respuesta oficial no válida');

      const normalized = normalizeOfficialNews(data);
      showOfficialNews(normalized);
      setCurrentTime(Date.now());
      await saveCache(CACHE_KEYS.OFFICIAL_NEWS, normalized);
    } catch (err) {
      console.error('Error cargando noticias oficiales:', err);
      if (officialNewsRef.current.length === 0) {
        const cached = await getCache<NewsItem[]>(CACHE_KEYS.OFFICIAL_NEWS);
        if (Array.isArray(cached?.data) && cached.data.length > 0) {
          showOfficialNews(cached.data);
        } else {
          setOfficialError('No se pudieron cargar las noticias oficiales.');
        }
      }
    } finally {
      officialRequestInFlight.current = false;
      setOfficialLoading(false);
      setOfficialRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadNews();
    void loadOfficialNews();
  }, [loadNews, loadOfficialNews]);

  useEffect(() => {
    const urls = [...new Set(
      officialNews.slice(0, NEWS_PER_PAGE).map((item) => item.image).filter(Boolean)
    )];
    urls.forEach((url) => {
      void Image.prefetch(url).catch(() => {});
    });
  }, [officialNews]);

  useEffect(() => {
    const timer = setInterval(() => {
      setCurrentTime(Date.now());
    }, 60_000);

    return () => clearInterval(timer);
  }, []);

  const displayedNews = activeSource === 'official' ? officialNews : news;
  const displayedLoading = activeSource === 'official' ? officialLoading : loading;
  const displayedError = activeSource === 'official' ? officialError : error;

  const totalPages = Math.max(
    1,
    Math.ceil(displayedNews.length / NEWS_PER_PAGE)
  );

  useEffect(() => {
    setCurrentPage((page) => Math.min(page, totalPages));
  }, [totalPages]);

  const currentNews = useMemo(() => {
    const startIndex = (currentPage - 1) * NEWS_PER_PAGE;
    return displayedNews.slice(startIndex, startIndex + NEWS_PER_PAGE);
  }, [currentPage, displayedNews]);

  const featuredNews = currentNews[0];
  const secondaryNews = currentNews.slice(1);

  const openLink = async (url: string) => {
  if (!url) return;

  try {
    await WebBrowser.openBrowserAsync(url);
  } catch (err) {
    console.error('No se pudo abrir la noticia:', err);
  }
};

  const changePage = (nextPage: number) => {
    if (
      nextPage < 1 ||
      nextPage > totalPages ||
      nextPage === currentPage
    ) {
      return;
    }

    setCurrentPage(nextPage);
  };

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
      refreshControl={
        <RefreshControl
          refreshing={activeSource === 'official' ? officialRefreshing : refreshing}
          onRefresh={() => {
            if (activeSource === 'official') loadOfficialNews(true);
            else loadNews(true);
          }}
          tintColor={colors.accent}
          colors={[colors.accent]}
          progressBackgroundColor={colors.card}
        />
      }
    >
      <View>
        <View style={styles.header}>
          <View style={styles.headerText}>
            <Text style={styles.eyebrow}>ACTUALIDAD ALBINEGRA</Text>
            <Text style={styles.screenTitle}>Noticias</Text>
            <Text style={styles.headerDescription}>
              Albinegros y actualidad oficial del C.D. Castellón.
            </Text>
          </View>

          {!displayedLoading && !displayedError && displayedNews.length > 0 ? (
            <View style={styles.counterBadge}>
              <Text style={styles.counterText}>{displayedNews.length}</Text>
            </View>
          ) : null}
        </View>
      </View>

  

      <View style={styles.sourceTabs}>
        <Pressable
          style={[styles.sourceTab, activeSource === 'albinegros' && styles.sourceTabActive]}
          onPress={() => {
            setActiveSource('albinegros');
            setCurrentPage(1);
            setFailedImages({});
          }}
        >
          <Text style={[styles.sourceTabText, activeSource === 'albinegros' && styles.sourceTabTextActive]}>
            ALBINEGROS
          </Text>
        </Pressable>

        <Pressable
          style={[styles.sourceTab, activeSource === 'official' && styles.sourceTabActive]}
          onPress={() => {
            setActiveSource('official');
            setCurrentPage(1);
            setFailedImages({});
          }}
        >
          <Text style={[styles.sourceTabText, activeSource === 'official' && styles.sourceTabTextActive]}>
            OFICIAL CD CASTELLÓN
          </Text>
        </Pressable>
      </View>

      {displayedLoading ? <NewsSkeleton /> : null}

      {!displayedLoading && displayedError ? (
        <View>
          <View style={styles.messageCard}>
            <Text style={styles.errorTitle}>
              No se pudieron cargar
            </Text>

            <Text style={styles.errorText}>{displayedError}</Text>

            <Pressable
              style={({ pressed }) => [
                styles.retryButton,
                pressed && styles.buttonPressed,
              ]}
              onPress={() => activeSource === 'official' ? loadOfficialNews() : loadNews()}
            >
              <Text style={styles.retryButtonText}>Reintentar</Text>
            </Pressable>
          </View>
        </View>
      ) : null}

      {!displayedLoading && !displayedError && displayedNews.length === 0 ? (
        <View>
          <View style={styles.messageCard}>
            <Text style={styles.emptyTitle}>
              Todavía no hay noticias
            </Text>

            <Text style={styles.emptyText}>
              {activeSource === 'official' ? 'Las noticias oficiales del C.D. Castellón aparecerán aquí.' : 'Las últimas novedades de Albinegros Castellón aparecerán aquí.'}
            </Text>
          </View>
        </View>
      ) : null}

      {!displayedLoading && !displayedError && featuredNews ? (
        <>
          <View style={styles.animatedFullWidth}>
          <Pressable
            style={({ pressed }) => [
              styles.featuredCard,
              pressed && styles.cardPressed,
            ]}
            onPress={() => openLink(featuredNews.link)}
          >
            {featuredNews.image && !failedImages[featuredNews.id] ? (
              <Image
                source={{ uri: featuredNews.image }}
                style={styles.featuredImage}
                resizeMode="cover"
                onError={() =>
                  setFailedImages((previous) => ({
                    ...previous,
                    [featuredNews.id]: true,
                  }))
                }
              />
            ) : (
              <View style={styles.featuredImageFallback}>
                <Image
                  source={FALLBACK_NEWS_IMAGE}
                  style={styles.featuredFallbackLogo}
                  resizeMode="contain"
                />
              </View>
            )}

            <View style={styles.featuredOverlay} />

            <View style={styles.featuredTopRow}>
              <View style={styles.featuredBadge}>
                <Text style={styles.featuredBadgeText}>
                  {activeSource === 'official' ? 'OFICIAL' : 'DESTACADA'}
                </Text>
              </View>

              <Text style={styles.featuredDate}>
                {formatRelativeDate(featuredNews.date)}
              </Text>
            </View>

            <View style={styles.featuredContent}>
              <Text style={styles.featuredSource}>
                {normalizeSource(featuredNews.source)}
              </Text>

              <Text style={styles.featuredTitle} numberOfLines={3}>
                {featuredNews.title}
              </Text>

              <View style={styles.readRow}>
                <Text style={styles.readText}>Leer noticia</Text>
                <Text style={styles.readArrow}>→</Text>
              </View>
            </View>
          </Pressable>
          </View>

          <View style={styles.secondaryList}>
            {secondaryNews.map((item, index) => (
              <View
  key={item.id}
  style={styles.animatedFullWidth}
>
                <Pressable
                style={({ pressed }) => [
                  styles.compactCard,
                  pressed && styles.cardPressed,
                ]}
                onPress={() => openLink(item.link)}
              >
                {item.image && !failedImages[item.id] ? (
                  <Image
                    source={{ uri: item.image }}
                    style={styles.compactImage}
                    resizeMode="cover"
                    onError={() =>
                      setFailedImages((previous) => ({
                        ...previous,
                        [item.id]: true,
                      }))
                    }
                  />
                ) : (
                  <View style={styles.compactImageFallback}>
                    <Image
                      source={FALLBACK_NEWS_IMAGE}
                      style={styles.compactFallbackLogo}
                      resizeMode="contain"
                    />
                  </View>
                )}

                <View style={styles.compactContent}>
                  <View style={styles.compactMetaRow}>
                    <Text
                      style={styles.compactSource}
                      numberOfLines={1}
                    >
                      {normalizeSource(item.source)}
                    </Text>

                    <Text style={styles.metaDot}>•</Text>

                    <Text style={styles.compactDate}>
                      {formatRelativeDate(item.date)}
                    </Text>
                  </View>

                  <Text style={styles.compactTitle} numberOfLines={3}>
                    {item.title}
                  </Text>

                  <Text style={styles.compactReadText}>
                    Leer noticia →
                  </Text>
                </View>
                </Pressable>
              </View>
            ))}
          </View>

          {totalPages > 1 ? (
            <View style={styles.animatedFullWidth}>
              <View style={styles.paginationCard}>
              <Pressable
                style={({ pressed }) => [
                  styles.pageButton,
                  currentPage === 1 && styles.pageButtonDisabled,
                  pressed &&
                    currentPage !== 1 &&
                    styles.buttonPressed,
                ]}
                onPress={() => changePage(currentPage - 1)}
                disabled={currentPage === 1}
              >
                <Text
                  style={[
                    styles.pageButtonText,
                    currentPage === 1 &&
                      styles.pageButtonTextDisabled,
                  ]}
                >
                  ‹
                </Text>
              </Pressable>

              <View style={styles.pageInfo}>
                <Text style={styles.pageInfoLabel}>PÁGINA</Text>

                <Text style={styles.pageInfoText}>
                  {currentPage} de {totalPages}
                </Text>
              </View>

              <Pressable
                style={({ pressed }) => [
                  styles.pageButton,
                  currentPage === totalPages &&
                    styles.pageButtonDisabled,
                  pressed &&
                    currentPage !== totalPages &&
                    styles.buttonPressed,
                ]}
                onPress={() => changePage(currentPage + 1)}
                disabled={currentPage === totalPages}
              >
                <Text
                  style={[
                    styles.pageButtonText,
                    currentPage === totalPages &&
                      styles.pageButtonTextDisabled,
                  ]}
                >
                  ›
                </Text>
              </Pressable>
              </View>
            </View>
          ) : null}
        </>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  animatedFullWidth: {
    width: '100%',
  },

  cachedBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(212, 175, 55, 0.08)',
    borderWidth: 1,
    borderColor: 'rgba(212, 175, 55, 0.28)',
    borderRadius: 12,
    paddingVertical: 8,
    paddingHorizontal: 12,
    marginBottom: 12,
  },

  cachedDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#D4AF37',
    marginRight: 6,
  },

  cachedText: {
    color: '#C9B46A',
    fontSize: 10,
    lineHeight: 13,
    fontWeight: '700',
    textAlign: 'center',
  },

  container: {
    flex: 1,
    backgroundColor: '#050505',
  },

  content: {
    paddingHorizontal: 16,
    paddingTop: 20,
    paddingBottom: 36,
  },

  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    marginBottom: 20,
  },

  headerText: {
    flex: 1,
    paddingRight: 14,
  },

  eyebrow: {
    color: colors.accent,
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 1.35,
    marginBottom: 4,
  },

  screenTitle: {
    fontSize: 31,
    fontWeight: '900',
    color: '#FFFFFF',
  },

  headerDescription: {
    marginTop: 5,
    color: '#9A9A9A',
    fontSize: 14,
    lineHeight: 20,
  },

  counterBadge: {
    minWidth: 42,
    height: 42,
    paddingHorizontal: 10,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#111111',
    borderWidth: 1,
    borderColor: '#282828',
  },

  counterText: {
    color: colors.accent,
    fontSize: 13,
    fontWeight: '900',
  },

  sourceTabs: {
    flexDirection: 'row',
    padding: 4,
    marginBottom: 18,
    borderRadius: 16,
    backgroundColor: '#101010',
    borderWidth: 1,
    borderColor: '#282828',
  },

  sourceTab: {
    flex: 1,
    minHeight: 42,
    paddingHorizontal: 8,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
  },

  sourceTabActive: {
    backgroundColor: colors.accent,
  },

  sourceTabText: {
    color: '#858585',
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 0.45,
    textAlign: 'center',
  },

  sourceTabTextActive: {
    color: '#090909',
  },

  featuredCard: {
    height: 420,
    borderRadius: 24,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#2A2A2A',
    backgroundColor: '#111111',
    marginBottom: 14,
  },

  featuredImage: {
    ...StyleSheet.absoluteFillObject,
    width: '100%',
    height: '100%',
  },

  featuredImageFallback: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#0D0D0D',
  },

  featuredFallbackLogo: {
    width: '82%',
    height: '82%',
  },

  featuredOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0, 0, 0, 0.50)',
  },

  featuredTopRow: {
    position: 'absolute',
    top: 16,
    left: 16,
    right: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },

  featuredBadge: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: colors.accent,
  },

  featuredBadgeText: {
    color: '#090909',
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 0.8,
  },

  featuredDate: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '800',
    textShadowColor: 'rgba(0, 0, 0, 0.75)',
    textShadowOffset: {
      width: 0,
      height: 1,
    },
    textShadowRadius: 4,
  },

  featuredContent: {
    position: 'absolute',
    left: 18,
    right: 18,
    bottom: 18,
  },

  featuredSource: {
    color: colors.accent,
    fontSize: 12,
    fontWeight: '900',
    letterSpacing: 0.7,
    textTransform: 'uppercase',
    marginBottom: 8,
  },

  featuredTitle: {
    color: '#FFFFFF',
    fontSize: 27,
    lineHeight: 32,
    fontWeight: '900',
    marginBottom: 16,
    textShadowColor: 'rgba(0, 0, 0, 0.78)',
    textShadowOffset: {
      width: 0,
      height: 1,
    },
    textShadowRadius: 5,
  },

  readRow: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(215, 178, 67, 0.72)',
    borderRadius: 999,
    paddingHorizontal: 15,
    paddingVertical: 9,
    backgroundColor: 'rgba(0, 0, 0, 0.55)',
  },

  readText: {
    color: colors.accent,
    fontSize: 13,
    fontWeight: '900',
  },

  readArrow: {
    color: colors.accent,
    fontSize: 18,
    marginLeft: 9,
    marginTop: -1,
  },

  secondaryList: {
    gap: 12,
  },

  compactCard: {
    height: 126,
    flexDirection: 'row',
    borderRadius: 20,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#282828',
    backgroundColor: '#111111',
  },

  compactImage: {
    width: 126,
    height: 126,
  },

  compactImageFallback: {
    width: 126,
    height: 126,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#0D0D0D',
    borderRightWidth: 1,
    borderRightColor: 'rgba(215, 178, 67, 0.28)',
  },

  compactFallbackLogo: {
    width: 94,
    height: 94,
  },

  compactContent: {
    flex: 1,
    paddingHorizontal: 13,
    paddingVertical: 12,
    justifyContent: 'space-between',
  },

  compactMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },

  compactSource: {
    maxWidth: '52%',
    color: colors.accent,
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 0.4,
    textTransform: 'uppercase',
  },

  metaDot: {
    color: '#737373',
    fontSize: 11,
    marginHorizontal: 6,
  },

  compactDate: {
    flexShrink: 1,
    color: '#9A9A9A',
    fontSize: 10,
    fontWeight: '700',
  },

  compactTitle: {
    color: '#FFFFFF',
    fontSize: 16,
    lineHeight: 20,
    fontWeight: '900',
    marginVertical: 7,
  },

  compactReadText: {
    color: colors.accent,
    fontSize: 11,
    fontWeight: '900',
  },

  paginationCard: {
    marginTop: 20,
    padding: 10,
    borderRadius: 20,
    backgroundColor: '#111111',
    borderWidth: 1,
    borderColor: '#282828',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },

  pageButton: {
    width: 48,
    height: 48,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#080808',
    borderWidth: 1,
    borderColor: colors.accent,
  },

  pageButtonDisabled: {
    borderColor: '#2B2B2B',
    backgroundColor: '#171717',
    opacity: 0.55,
  },

  pageButtonText: {
    color: colors.accent,
    fontSize: 30,
    lineHeight: 32,
    fontWeight: '400',
    marginTop: -2,
  },

  pageButtonTextDisabled: {
    color: '#555555',
  },

  pageInfo: {
    alignItems: 'center',
  },

  pageInfoLabel: {
    color: '#858585',
    fontSize: 9,
    fontWeight: '900',
    letterSpacing: 1.2,
    marginBottom: 2,
  },

  pageInfoText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '900',
  },

  messageCard: {
    padding: 22,
    borderRadius: 20,
    backgroundColor: '#111111',
    borderWidth: 1,
    borderColor: '#282828',
    alignItems: 'center',
  },

  errorTitle: {
    color: '#FFFFFF',
    fontSize: 18,
    fontWeight: '900',
    marginBottom: 6,
  },

  errorText: {
    color: '#9A9A9A',
    textAlign: 'center',
    lineHeight: 20,
  },

  retryButton: {
    marginTop: 16,
    borderRadius: 999,
    paddingHorizontal: 20,
    paddingVertical: 11,
    backgroundColor: colors.accent,
  },

  retryButtonText: {
    color: '#090909',
    fontWeight: '900',
  },

  emptyTitle: {
    color: '#FFFFFF',
    fontSize: 18,
    fontWeight: '900',
    marginBottom: 6,
  },

  emptyText: {
    color: '#9A9A9A',
    textAlign: 'center',
    lineHeight: 20,
  },

  cardPressed: {
    opacity: 0.88,
    transform: [{ scale: 0.992 }],
  },

  buttonPressed: {
    opacity: 0.72,
  },

  skeletonCard: {
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#282828',
    backgroundColor: '#111111',
  },

  skeletonHero: {
    height: 420,
    borderRadius: 24,
    marginBottom: 14,
  },

  skeletonHeroImage: {
    height: 250,
    backgroundColor: '#171717',
  },

  skeletonContent: {
    padding: 17,
  },

  skeletonLine: {
    height: 12,
    borderRadius: 6,
    backgroundColor: '#242424',
    marginBottom: 11,
  },

  skeletonCompactCard: {
    minHeight: 126,
    flexDirection: 'row',
    borderRadius: 20,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#282828',
    backgroundColor: '#111111',
    marginBottom: 12,
  },

  skeletonCompactImage: {
    width: 126,
    minHeight: 126,
    backgroundColor: '#171717',
  },

  skeletonCompactContent: {
    flex: 1,
    padding: 13,
  },
});