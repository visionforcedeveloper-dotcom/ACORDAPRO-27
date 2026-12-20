import { useState, useEffect, useRef } from 'react';
import {
  View, TouchableOpacity, StyleSheet, ActivityIndicator,
  ScrollView, Alert, Image, Animated, Dimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import type { StackNavigationProp } from '@react-navigation/stack';
import type { PurchasesOffering, PurchasesPackage } from 'react-native-purchases';
import Purchases from 'react-native-purchases';
import AppText from '../src/components/AppText';
import { fonts } from '../src/theme';
import { getCurrentOffering, restorePurchases, PRO_ENTITLEMENT } from '../src/services/purchaseService';
import { trackEvent } from '../src/services/analyticsService';
import type { RootStackParamList } from '../src/navigation/AppNavigator';

type Nav = StackNavigationProp<RootStackParamList, 'Paywall'>;

const { width } = Dimensions.get('window');

const BG       = '#080c14';
const CARD     = '#111827';
const BORDER   = 'rgba(255,255,255,0.08)';
const PRIMARY  = '#2563eb';
const GOLD     = '#f59e0b';
const GREEN    = '#22c55e';
const TEXT     = '#ffffff';
const TEXT2    = 'rgba(235,235,245,0.6)';

const MASCOT = require('../assets/acordapro-assets-png/mascot-celebrating.png');

// Planos mockados para exibir no Expo Go (RevenueCat nao funciona no Expo Go)
const MOCK_PLANS = [
  { identifier: 'annual',  packageType: 'ANNUAL',  product: { priceString: 'R$ 49,90', title: 'Anual'  } },
  { identifier: 'monthly', packageType: 'MONTHLY', product: { priceString: 'R$ 14,90', title: 'Mensal' } },
];

const FEATURES = [
  { icon: 'alarm',              label: 'Alarmes ilimitados',            sub: 'Crie quantos quiser'         },
  { icon: 'flash',              label: 'Todas as missoes',              sub: 'Desbloqueie o arsenal todo'  },
  { icon: 'musical-notes',      label: 'Todos os sons',                 sub: 'Mais de 20 sons de alarme'   },
  { icon: 'shield-checkmark',   label: 'Sem anuncios',                  sub: 'Experiencia limpa'           },
  { icon: 'analytics',          label: 'Relatorios',                    sub: 'Acompanhe seu progresso'     },
];

export default function PaywallScreen() {
  const navigation                      = useNavigation<Nav>();
  const [offering, setOffering]         = useState<PurchasesOffering | null>(null);
  const [selected, setSelected]         = useState<PurchasesPackage | null>(null);
  const [loading, setLoading]           = useState(true);
  const [purchasing, setPurchasing]     = useState(false);
  const [restoring, setRestoring]       = useState(false);

  const fadeAnim  = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(40)).current;

  useEffect(() => {
    trackEvent('paywall_viewed', {});
    getCurrentOffering().then((o) => {
      if (o?.availablePackages?.length) {
        setOffering(o);
        const annual = o.availablePackages.find((p) => p.packageType === 'ANNUAL');
        setSelected(annual ?? o.availablePackages[0]);
      } else {
        // Expo Go ou RevenueCat indisponivel — usa planos mockados
        setOffering({ availablePackages: MOCK_PLANS } as any);
        setSelected(MOCK_PLANS[0] as any);
      }
      setLoading(false);
    }).catch(() => {
      setOffering({ availablePackages: MOCK_PLANS } as any);
      setSelected(MOCK_PLANS[0] as any);
      setLoading(false);
    });
    Animated.parallel([
      Animated.timing(fadeAnim,  { toValue: 1, duration: 500, useNativeDriver: true }),
      Animated.timing(slideAnim, { toValue: 0, duration: 500, useNativeDriver: true }),
    ]).start();
  }, []);

  const dismiss = () => {
    if (navigation.canGoBack()) navigation.goBack();
    else navigation.replace('MainTabs');
  };

  const handlePurchase = async () => {
    if (!selected) return;
    setPurchasing(true);
    try {
      const { customerInfo } = await Purchases.purchasePackage(selected);
      if (customerInfo.entitlements.active[PRO_ENTITLEMENT]) {
        trackEvent('subscription_started', { packageId: selected.identifier });
        dismiss();
      }
    } catch (e: any) {
      if (!e?.userCancelled) {
        Alert.alert('Erro', 'Nao foi possivel concluir a compra. Tente novamente.');
      }
    } finally {
      setPurchasing(false);
    }
  };

  const handleRestore = async () => {
    setRestoring(true);
    try {
      const isPro = await restorePurchases();
      if (isPro) {
        trackEvent('subscription_restored', {});
        Alert.alert('Restaurado!', 'Sua assinatura foi restaurada com sucesso.', [
          { text: 'OK', onPress: dismiss },
        ]);
      } else {
        Alert.alert('Nenhuma compra encontrada', 'Nao encontramos nenhuma assinatura ativa nesta conta.');
      }
    } catch {
      Alert.alert('Erro', 'Nao foi possivel restaurar as compras.');
    } finally {
      setRestoring(false);
    }
  };

  const periodLabel = (pkg: PurchasesPackage) => {
    switch (pkg.packageType) {
      case 'ANNUAL':  return 'Anual';
      case 'MONTHLY': return 'Mensal';
      case 'WEEKLY':  return 'Semanal';
      default:        return pkg.identifier;
    }
  };

  const periodSub = (pkg: PurchasesPackage) => {
    switch (pkg.packageType) {
      case 'ANNUAL':  return 'por ano • melhor valor';
      case 'MONTHLY': return 'por mes';
      case 'WEEKLY':  return 'por semana';
      default:        return '';
    }
  };

  return (
    <View style={s.container}>
      <SafeAreaView style={s.inner} edges={['top', 'bottom']}>

        {/* Botao fechar */}
        <TouchableOpacity style={s.closeBtn} onPress={dismiss} hitSlop={{ top: 16, bottom: 16, left: 16, right: 16 }}>
          <Ionicons name="close" size={20} color={TEXT2} />
        </TouchableOpacity>

        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={s.scroll}>
          <Animated.View style={{ opacity: fadeAnim, transform: [{ translateY: slideAnim }] }}>

            {/* Badge */}
            <View style={s.heroSection}>
              <View style={s.badge}>
                <Ionicons name="star" size={12} color={GOLD} />
                <AppText style={s.badgeText}>ACORDAPRO PREMIUM</AppText>
              </View>
            </View>

            {/* Titulo */}
            <AppText style={s.title}>Acorde com{'\n'}superpoderes</AppText>
            <AppText style={s.subtitle}>
              Desbloqueie tudo e nunca mais dependa de um alarme fraco.
            </AppText>

            {/* Features */}
            <View style={s.featureContainer}>
              {FEATURES.map((f, i) => (
                <View key={f.label} style={[s.featureRow, i < FEATURES.length - 1 && s.featureRowBorder]}>
                  <View style={s.featureIconWrap}>
                    <Ionicons name={f.icon as any} size={18} color={PRIMARY} />
                  </View>
                  <View style={s.featureTexts}>
                    <AppText style={s.featureLabel}>{f.label}</AppText>
                    <AppText style={s.featureSub}>{f.sub}</AppText>
                  </View>
                  <Ionicons name="checkmark-circle" size={20} color={GREEN} />
                </View>
              ))}
            </View>

            {/* Planos */}
            <AppText style={s.plansTitle}>Escolha seu plano</AppText>

            {loading ? (
              <ActivityIndicator color={PRIMARY} style={{ marginVertical: 24 }} />
            ) : !offering?.availablePackages?.length ? (
              <AppText style={s.noPlans}>Planos nao disponiveis no momento.</AppText>
            ) : (
              <View style={s.plans}>
                {offering.availablePackages.map((pkg) => {
                  const isSel    = selected?.identifier === pkg.identifier;
                  const isAnnual = pkg.packageType === 'ANNUAL';
                  const originalMap: Record<string, string> = {
                    ANNUAL: 'R$ 119,90', MONTHLY: 'R$ 79,90', WEEKLY: 'R$ 29,90',
                  };
                  const original = originalMap[pkg.packageType] ?? null;
                  return (
                    <TouchableOpacity
                      key={pkg.identifier}
                      style={[s.planCard, isSel && s.planCardSelected]}
                      onPress={() => setSelected(pkg)}
                      activeOpacity={0.8}
                    >
                      {isAnnual && (
                        <View style={s.bestBadge}>
                          <AppText style={s.bestBadgeText}>MELHOR VALOR</AppText>
                        </View>
                      )}
                      <View style={s.planRow}>
                        <View style={[s.radio, isSel && s.radioSelected]}>
                          {isSel && <View style={s.radioDot} />}
                        </View>
                        <View style={s.planInfo}>
                          <AppText style={[s.planLabel, isSel && s.planLabelSel]}>
                            {periodLabel(pkg)}
                          </AppText>
                          <AppText style={s.planSub}>{periodSub(pkg)}</AppText>
                        </View>
                        <View style={s.planPriceCol}>
                          {original && (
                            <AppText style={s.planOriginal}>{original}</AppText>
                          )}
                          <AppText style={[s.planPrice, isSel && s.planPriceSel]}>
                            {pkg.product.priceString}
                          </AppText>
                        </View>
                      </View>
                    </TouchableOpacity>
                  );
                })}
              </View>
            )}

          </Animated.View>
        </ScrollView>

        {/* Footer */}
        <View style={s.footer}>
          <TouchableOpacity
            style={[s.ctaBtn, (!selected || purchasing) && s.ctaBtnDisabled]}
            onPress={handlePurchase}
            disabled={!selected || purchasing}
            activeOpacity={0.9}
          >
            {purchasing
              ? <ActivityIndicator color="#fff" />
              : (
                <View style={s.ctaInner}>
                  <Ionicons name="lock-open" size={18} color="#fff" />
                  <AppText style={s.ctaText}>Desbloquear agora</AppText>
                </View>
              )
            }
          </TouchableOpacity>

          <TouchableOpacity onPress={handleRestore} disabled={restoring} style={s.restoreBtn}>
            {restoring
              ? <ActivityIndicator color={TEXT2} size="small" />
              : <AppText style={s.restoreText}>Restaurar compras</AppText>
            }
          </TouchableOpacity>

          <AppText style={s.legal}>
            Renovacao automatica. Cancele quando quiser nas configuracoes da loja.
          </AppText>
        </View>

      </SafeAreaView>
    </View>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: BG },
  inner:     { flex: 1 },

  closeBtn: {
    position: 'absolute', top: 52, right: 20, zIndex: 10,
    width: 32, height: 32, borderRadius: 16,
    backgroundColor: 'rgba(255,255,255,0.08)',
    alignItems: 'center', justifyContent: 'center',
  },

  scroll: { paddingHorizontal: 24, paddingBottom: 16, paddingTop: 8 },

  heroSection: { alignItems: 'center', marginTop: 20, marginBottom: 8 },
  mascot:      { width: width * 0.55, height: width * 0.55 },
  badge: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    backgroundColor: 'rgba(245,158,11,0.15)',
    borderWidth: 1, borderColor: 'rgba(245,158,11,0.3)',
    paddingHorizontal: 14, paddingVertical: 6, borderRadius: 20,
    marginTop: 8,
  },
  badgeText: { fontSize: 11, fontFamily: fonts.bold, color: GOLD, letterSpacing: 1 },

  title:    { fontSize: 32, fontFamily: fonts.bold, color: TEXT, textAlign: 'center', lineHeight: 40, marginTop: 20 },
  subtitle: { fontSize: 15, fontFamily: fonts.regular, color: TEXT2, textAlign: 'center', marginTop: 10, marginBottom: 28, lineHeight: 22 },

  featureContainer: {
    backgroundColor: CARD,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: BORDER,
    marginBottom: 28,
    overflow: 'hidden',
  },
  featureRow:       { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 14 },
  featureRowBorder: { borderBottomWidth: 1, borderBottomColor: BORDER },
  featureIconWrap:  { width: 36, height: 36, borderRadius: 10, backgroundColor: PRIMARY + '20', alignItems: 'center', justifyContent: 'center' },
  featureTexts:     { flex: 1 },
  featureLabel:     { fontSize: 14, fontFamily: fonts.bold,    color: TEXT  },
  featureSub:       { fontSize: 12, fontFamily: fonts.regular, color: TEXT2, marginTop: 1 },

  plansTitle: { fontSize: 16, fontFamily: fonts.bold, color: TEXT, marginBottom: 12 },
  noPlans:    { fontSize: 14, fontFamily: fonts.regular, color: TEXT2, textAlign: 'center', marginVertical: 24 },

  plans: { gap: 10, marginBottom: 8 },
  planCard: {
    backgroundColor: CARD, borderRadius: 18, padding: 18,
    borderWidth: 1.5, borderColor: BORDER, position: 'relative',
  },
  planCardSelected: { borderColor: PRIMARY, backgroundColor: PRIMARY + '15' },

  bestBadge: {
    position: 'absolute', top: -11, left: 18,
    backgroundColor: GREEN, borderRadius: 8,
    paddingHorizontal: 10, paddingVertical: 3,
  },
  bestBadgeText: { fontSize: 10, fontFamily: fonts.bold, color: '#fff', letterSpacing: 0.5 },

  planRow:   { flexDirection: 'row', alignItems: 'center', gap: 14 },
  planInfo:  { flex: 1 },
  planLabel: { fontSize: 16, fontFamily: fonts.bold, color: TEXT2 },
  planLabelSel: { color: TEXT },
  planSub:   { fontSize: 12, fontFamily: fonts.regular, color: TEXT2, marginTop: 2 },

  planPriceCol:  { alignItems: 'flex-end' },
  planOriginal:  { fontSize: 12, fontFamily: fonts.regular, color: TEXT2, textDecorationLine: 'line-through' },
  planPrice:     { fontSize: 20, fontFamily: fonts.bold, color: TEXT2 },
  planPriceSel:  { color: TEXT },

  radio:         { width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: '#475569', alignItems: 'center', justifyContent: 'center' },
  radioSelected: { borderColor: PRIMARY },
  radioDot:      { width: 10, height: 10, borderRadius: 5, backgroundColor: PRIMARY },

  footer:       { paddingHorizontal: 24, paddingBottom: 8, gap: 10 },
  ctaBtn: {
    backgroundColor: PRIMARY, borderRadius: 18, paddingVertical: 18,
    alignItems: 'center',
    shadowColor: PRIMARY, shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.5, shadowRadius: 20, elevation: 12,
  },
  ctaBtnDisabled: { opacity: 0.5 },
  ctaInner:  { flexDirection: 'row', alignItems: 'center', gap: 10 },
  ctaText:   { fontSize: 18, fontFamily: fonts.bold, color: '#fff' },

  restoreBtn:  { alignItems: 'center', paddingVertical: 4 },
  restoreText: { fontSize: 13, fontFamily: fonts.regular, color: TEXT2 },
  legal: { fontSize: 11, fontFamily: fonts.regular, color: 'rgba(255,255,255,0.3)', textAlign: 'center', lineHeight: 16 },
});
