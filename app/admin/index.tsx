import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  ActivityIndicator,
  RefreshControl,
  Modal,
  Pressable,
} from 'react-native';
import { router } from 'expo-router';
import {
  Building2,
  CreditCard,
  Timer,
  Users,
  QrCode,
  ShieldBan,
  Search,
  DollarSign,
  UserX,
} from 'lucide-react-native';
import ScreenContainer from '@/components/ui/ScreenContainer';
import StatCard from '@/components/ui/StatCard';
import {
  loadAdminDashboardMetrics,
  type AdminDashboardMetrics,
  type AdminBusinessRow,
} from '@/lib/adminMetrics';
import {
  extendTrialThankYou,
  fetchAdminStripeRevenue,
  type AdminStripeRevenue,
} from '@/lib/adminApi';
import { remainingTrialDays, TRIAL_THANK_YOU_DAYS } from '@/lib/trial';
import { TRIAL_THANK_YOU_EMAIL } from '@/lib/trialThankYouEmail';
import { stamp, outfit } from '@/theme';

function formatDate(value: Date | null): string {
  if (!value) return '—';
  return value.toLocaleDateString();
}

function formatUsd(amount: number): string {
  return `$${amount.toLocaleString(undefined, {
    minimumFractionDigits: amount % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  })}`;
}

function ownerLabel(row: AdminBusinessRow): string {
  const owner = row.owner;
  if (!owner) return row.ownerId;
  const name = owner.name?.trim();
  const email = owner.email?.trim() || row.email;
  if (name && email) return `${name} · ${email}`;
  return email || name || owner.uid;
}

function planLabel(row: AdminBusinessRow): string {
  if (row.planStatus === 'trial') {
    const days = remainingTrialDays(row.trialEndsAt);
    return days > 0 ? `Trial · ${days}d left` : 'Trial ended';
  }
  if (row.planStatus === 'active') {
    return `Paid · ${row.plan}${row.isPayingStripe ? ' · Stripe' : ''}`;
  }
  return row.planStatus || 'unknown';
}

export default function AdminDashboardScreen() {
  const [metrics, setMetrics] = useState<AdminDashboardMetrics | null>(null);
  const [stripeRevenue, setStripeRevenue] = useState<AdminStripeRevenue | null>(null);
  const [stripeError, setStripeError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [selectedTrialId, setSelectedTrialId] = useState<string | null>(null);
  const [thankYouConfirmOpen, setThankYouConfirmOpen] = useState(false);
  const [thankYouBusy, setThankYouBusy] = useState(false);
  const [thankYouError, setThankYouError] = useState<string | null>(null);
  const [thankYouOk, setThankYouOk] = useState<string | null>(null);

  const load = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setError(null);
    setStripeError(null);
    try {
      const data = await loadAdminDashboardMetrics();
      setMetrics(data);
      try {
        const revenue = await fetchAdminStripeRevenue();
        setStripeRevenue(revenue);
      } catch (err) {
        setStripeRevenue(null);
        setStripeError(err instanceof Error ? err.message : 'Stripe revenue unavailable');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load admin metrics');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const filteredBusinesses = useMemo(() => {
    const rows = metrics?.businesses || [];
    const q = search.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((row) => {
      const owner = row.owner;
      return (
        row.name.toLowerCase().includes(q) ||
        row.email.toLowerCase().includes(q) ||
        row.id.toLowerCase().includes(q) ||
        row.ownerId.toLowerCase().includes(q) ||
        (owner?.email || '').toLowerCase().includes(q) ||
        (owner?.name || '').toLowerCase().includes(q)
      );
    });
  }, [metrics, search]);

  const scanDelta =
    metrics && metrics.scansPrior7d > 0
      ? Math.round(((metrics.scansLast7d - metrics.scansPrior7d) / metrics.scansPrior7d) * 100)
      : null;

  const trialOwners = useMemo(() => {
    return (metrics?.businesses || []).filter(
      (row) => row.planStatus === 'trial' && row.trialEndsAt
    );
  }, [metrics]);

  const selectedTrial = trialOwners.find((row) => row.id === selectedTrialId) || null;
  const selectedNeedsEmailOnly = Boolean(
    selectedTrial?.trialThankYouGrantedAt && !selectedTrial.trialThankYouEmailSentAt
  );

  const runThankYou = async () => {
    if (!selectedTrial) return;
    setThankYouBusy(true);
    setThankYouError(null);
    setThankYouOk(null);
    try {
      const result = await extendTrialThankYou({
        businessId: selectedTrial.id,
        emailOnly: selectedNeedsEmailOnly,
      });
      setThankYouConfirmOpen(false);
      setThankYouOk(
        selectedNeedsEmailOnly
          ? `Thank-you email sent to ${selectedTrial.owner?.email || selectedTrial.email}.`
          : `Added ${result.daysAdded} days. New trial end ${new Date(result.trialEndsAt).toLocaleString()}. Thank-you email sent.`
      );
      await load(true);
    } catch (err) {
      setThankYouError(err instanceof Error ? err.message : 'Trial thank-you failed');
      await load(true);
    } finally {
      setThankYouBusy(false);
    }
  };

  return (
    <ScreenContainer
      scroll
      scrollProps={{
        refreshControl: <RefreshControl refreshing={refreshing} onRefresh={() => load(true)} />,
      }}
      contentStyle={styles.content}
    >
      <View style={styles.header}>
        <View style={styles.headerCopy}>
          <Text style={styles.kicker}>ScanPerks</Text>
          <Text style={styles.title}>Admin</Text>
          <Text style={styles.subtitle}>Venues, revenue, and messaging</Text>
        </View>
        <View style={styles.navRow}>
          <TouchableOpacity style={[styles.navButton, styles.navButtonPrimary]} onPress={() => router.push('/admin/promo')}>
            <Text style={[styles.navButtonText, styles.navButtonTextPrimary]}>Promo</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.navButton} onPress={() => router.push('/admin/users')}>
            <Users size={18} color={stamp.deep} />
            <Text style={styles.navButtonText}>Users</Text>
          </TouchableOpacity>
        </View>
      </View>

      {loading && !metrics ? (
        <View style={styles.center}>
          <ActivityIndicator color={stamp.sky} />
        </View>
      ) : null}

      {error ? <Text style={styles.error}>{error}</Text> : null}

      {metrics ? (
        <>
          <Text style={styles.sectionLabel}>Overview</Text>
          <View style={styles.statsRow}>
            <StatCard
              icon={<Building2 size={20} color={stamp.deep} />}
              label="Businesses"
              value={metrics.businessesSignedUp}
            />
            <StatCard
              icon={<Timer size={20} color={stamp.amberText} />}
              label="On trial"
              value={metrics.onTrial}
              iconBg={stamp.amberBg}
            />
          </View>
          <View style={styles.statsRow}>
            <StatCard
              icon={<CreditCard size={20} color={stamp.mintText} />}
              label="Paid active"
              value={metrics.paidActive}
              iconBg={stamp.mintBg}
            />
            <StatCard
              icon={<DollarSign size={20} color={stamp.mintText} />}
              label="Catalog MRR"
              value={formatUsd(metrics.catalogMrrUsd)}
              iconBg={stamp.mintBg}
            />
          </View>
          <View style={styles.statsRow}>
            <StatCard
              icon={<Users size={20} color={stamp.deep} />}
              label="Customers"
              value={metrics.totalCustomers}
            />
            <StatCard
              icon={<QrCode size={20} color={stamp.deep} />}
              label="Total scans"
              value={metrics.totalScans}
            />
          </View>
          <View style={styles.statsRow}>
            <StatCard
              icon={<ShieldBan size={20} color={stamp.danger} />}
              label="Banned users"
              value={metrics.bannedUsers}
              iconBg="#FEE2E2"
            />
            <StatCard
              icon={<UserX size={20} color={stamp.danger} />}
              label="Cancelled subs"
              value={metrics.cancelledSubscriptions}
              iconBg="#FEE2E2"
            />
          </View>

          <View style={styles.metaBlock}>
            <Text style={styles.metaTitle}>Revenue</Text>
            <Text style={styles.metaText}>
              Catalog MRR {formatUsd(metrics.catalogMrrUsd)} from {metrics.payingBusinesses.length}{' '}
              paying venues (Starter $10 / Growth $15 × active Stripe subscribers).
            </Text>
            {stripeRevenue ? (
              <Text style={styles.metaText}>
                Stripe live: MRR {formatUsd(stripeRevenue.mrrUsd)} · all-time paid{' '}
                {formatUsd(stripeRevenue.allTimePaidUsd)} · {stripeRevenue.activeSubscriptions}{' '}
                active subs ({stripeRevenue.invoicesScanned} invoices scanned).
              </Text>
            ) : (
              <Text style={styles.metaMuted}>
                Stripe live totals unavailable
                {stripeError ? `: ${stripeError}` : ''}. Deploy `platformAdmin` with the revenue
                action for invoice-backed numbers.
              </Text>
            )}
            {metrics.storedLifetimePaidCents > 0 ? (
              <Text style={styles.metaText}>
                Stored lifetime (webhook): {formatUsd(metrics.storedLifetimePaidCents / 100)}
              </Text>
            ) : (
              <Text style={styles.metaMuted}>
                No webhook-stored lifetime paid yet (`users.lifetimePaidCents` fills on future
                invoice.paid events).
              </Text>
            )}
          </View>

          <View style={styles.metaBlock}>
            <Text style={styles.metaTitle}>Growth signals</Text>
            <Text style={styles.metaText}>
              Trials: {metrics.trialsStarted} started · {metrics.trialsConverted} converted ·{' '}
              {metrics.trialsExpiredUnpaid} expired unpaid · {metrics.trialExpiringSoon} end in ≤3
              days
            </Text>
            <Text style={styles.metaText}>
              Stale: {metrics.staleVenues} venues (0 customers or no scan in 14d) ·{' '}
              {metrics.staleOwners} owners with no login/seen in 14d ·{' '}
              {metrics.inactiveOrCancelled} inactive/cancelled venues
            </Text>
            <Text style={styles.metaText}>
              Scans last 7d: {metrics.scansLast7d} vs prior 7d: {metrics.scansPrior7d}
              {scanDelta !== null ? ` (${scanDelta >= 0 ? '+' : ''}${scanDelta}%)` : ''}
            </Text>
            <Text style={styles.metaMuted}>
              {metrics.totalUsers} profiles · {metrics.bannedUsers} banned
            </Text>
          </View>

          {metrics.payingBusinesses.length > 0 ? (
            <>
              <Text style={styles.sectionTitle}>Paying venues</Text>
              {metrics.payingBusinesses.map((row) => (
                <TouchableOpacity
                  key={`pay-${row.id}`}
                  style={styles.row}
                  onPress={() => router.push(`/admin/business/${row.id}`)}
                >
                  <View style={styles.rowMain}>
                    <Text style={styles.rowTitle}>{row.name}</Text>
                    <Text style={styles.rowSub}>
                      {row.plan} · {formatUsd(row.catalogMonthlyUsd)}/mo ·{' '}
                      {row.owner?.stripeSubscriptionId
                        ? `sub ${row.owner.stripeSubscriptionId.slice(0, 14)}…`
                        : 'subscribed'}
                    </Text>
                    <Text style={styles.rowMeta}>{ownerLabel(row)}</Text>
                  </View>
                  <Text style={styles.chevron}>›</Text>
                </TouchableOpacity>
              ))}
            </>
          ) : null}

          <Text style={styles.sectionTitle}>Trial thank-you</Text>
          <View style={styles.metaBlock}>
            <Text style={styles.metaText}>
              Pick an owner on trial, add {TRIAL_THANK_YOU_DAYS} days to the trial end date, and send
              the thank-you email. Confirm before it runs.
            </Text>
            {trialOwners.length === 0 ? (
              <Text style={styles.metaMuted}>No trial owners to pick.</Text>
            ) : (
              trialOwners.map((row) => {
                const selected = row.id === selectedTrialId;
                const granted = Boolean(row.trialThankYouGrantedAt);
                return (
                  <TouchableOpacity
                    key={`trial-${row.id}`}
                    style={[styles.pickRow, selected && styles.pickRowSelected]}
                    onPress={() => {
                      setSelectedTrialId(row.id);
                      setThankYouError(null);
                      setThankYouOk(null);
                    }}
                  >
                    <Text style={styles.rowTitle}>{row.name}</Text>
                    <Text style={styles.rowMeta}>{ownerLabel(row)}</Text>
                    <Text style={styles.rowSub}>
                      {planLabel(row)}
                      {row.trialEndsAt ? ` · ends ${formatDate(row.trialEndsAt)}` : ''}
                      {granted ? ' · 30-day thank-you already added' : ''}
                    </Text>
                  </TouchableOpacity>
                );
              })
            )}
            {thankYouError ? <Text style={styles.error}>{thankYouError}</Text> : null}
            {thankYouOk ? <Text style={styles.ok}>{thankYouOk}</Text> : null}
            <TouchableOpacity
              style={[
                styles.thankYouButton,
                (!selectedTrial ||
                  thankYouBusy ||
                  (selectedTrial.trialThankYouGrantedAt && selectedTrial.trialThankYouEmailSentAt)) &&
                  styles.disabled,
              ]}
              disabled={
                !selectedTrial ||
                thankYouBusy ||
                Boolean(selectedTrial.trialThankYouGrantedAt && selectedTrial.trialThankYouEmailSentAt)
              }
              onPress={() => {
                setThankYouError(null);
                setThankYouConfirmOpen(true);
              }}
            >
              <Text style={styles.thankYouButtonText}>
                {selectedNeedsEmailOnly
                  ? 'Send thank-you email…'
                  : `Add ${TRIAL_THANK_YOU_DAYS} days and send email…`}
              </Text>
            </TouchableOpacity>
          </View>

          <Text style={styles.sectionTitle}>All businesses</Text>
          <View style={styles.searchWrap}>
            <Search size={18} color={stamp.input} />
            <TextInput
              style={styles.searchInput}
              value={search}
              onChangeText={setSearch}
              placeholder="Search name, owner email, or id"
              placeholderTextColor={stamp.input}
              autoCapitalize="none"
              autoCorrect={false}
            />
          </View>

          {filteredBusinesses.length === 0 ? (
            <Text style={styles.empty}>No businesses match.</Text>
          ) : (
            filteredBusinesses.map((row) => (
              <TouchableOpacity
                key={row.id}
                style={styles.row}
                onPress={() => router.push(`/admin/business/${row.id}`)}
              >
                <View style={styles.rowMain}>
                  <Text style={styles.rowTitle}>{row.name}</Text>
                  <Text style={styles.rowSub}>{planLabel(row)}</Text>
                  <Text style={styles.rowMeta}>
                    Owner: {ownerLabel(row)}
                  </Text>
                  <Text style={styles.rowMeta}>
                    {row.customerCount} customers · {row.totalScans} scans · 7d {row.scansLast7d} ·
                    last scan {formatDate(row.lastScanAt)} · joined {formatDate(row.createdAt)}
                  </Text>
                </View>
                <Text style={styles.chevron}>›</Text>
              </TouchableOpacity>
            ))
          )}
        </>
      ) : null}

      <Modal
        visible={thankYouConfirmOpen}
        transparent
        animationType="fade"
        onRequestClose={() => !thankYouBusy && setThankYouConfirmOpen(false)}
      >
        <Pressable
          style={styles.modalBackdrop}
          onPress={() => !thankYouBusy && setThankYouConfirmOpen(false)}
        >
          <Pressable style={styles.modalCard} onPress={(e) => e.stopPropagation()}>
            <Text style={styles.modalTitle}>
              {selectedNeedsEmailOnly ? 'Send thank-you email' : 'Extend trial and send email'}
            </Text>
            <Text style={styles.modalBody}>
              {selectedTrial
                ? `${selectedTrial.name} · ${ownerLabel(selectedTrial)}`
                : 'No owner selected'}
            </Text>
            {selectedTrial?.trialEndsAt && !selectedNeedsEmailOnly ? (
              <Text style={styles.modalBody}>
                Trial end moves from {selectedTrial.trialEndsAt.toLocaleString()} to{' '}
                {new Date(
                  selectedTrial.trialEndsAt.getTime() + TRIAL_THANK_YOU_DAYS * 24 * 60 * 60 * 1000
                ).toLocaleString()}
                .
              </Text>
            ) : null}
            <Text style={styles.modalBody}>Subject: {TRIAL_THANK_YOU_EMAIL.subject}</Text>
            <Text style={styles.modalBody}>{TRIAL_THANK_YOU_EMAIL.body}</Text>
            {thankYouError ? <Text style={styles.error}>{thankYouError}</Text> : null}
            <View style={styles.modalActions}>
              <TouchableOpacity
                style={styles.modalCancel}
                disabled={thankYouBusy}
                onPress={() => setThankYouConfirmOpen(false)}
              >
                <Text style={styles.modalCancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.modalConfirm}
                disabled={thankYouBusy}
                onPress={runThankYou}
              >
                {thankYouBusy ? (
                  <ActivityIndicator color={stamp.white} />
                ) : (
                  <Text style={styles.modalConfirmText}>Confirm</Text>
                )}
              </TouchableOpacity>
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingHorizontal: 20,
    paddingTop: 18,
    gap: 12,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 12,
    marginBottom: 6,
  },
  headerCopy: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  kicker: {
    fontFamily: outfit.semibold,
    fontSize: 12,
    color: stamp.sky,
    textTransform: 'uppercase',
    letterSpacing: 0.7,
  },
  title: {
    fontFamily: outfit.extra,
    fontSize: 32,
    lineHeight: 36,
    color: stamp.ink,
  },
  subtitle: {
    fontFamily: outfit.regular,
    fontSize: 14,
    color: stamp.muted,
    marginTop: 2,
  },
  navRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingTop: 4,
  },
  navButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: stamp.white,
    borderWidth: 1,
    borderColor: stamp.line,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  navButtonPrimary: {
    backgroundColor: stamp.deep,
    borderColor: stamp.deep,
  },
  navButtonText: {
    fontFamily: outfit.semibold,
    fontSize: 14,
    color: stamp.deep,
  },
  navButtonTextPrimary: {
    color: stamp.white,
  },
  center: {
    paddingVertical: 40,
    alignItems: 'center',
  },
  error: {
    fontFamily: outfit.medium,
    color: stamp.danger,
    fontSize: 14,
  },
  ok: {
    fontFamily: outfit.medium,
    color: stamp.mintText,
    fontSize: 14,
  },
  pickRow: {
    borderWidth: 1,
    borderColor: stamp.line,
    borderRadius: 14,
    padding: 12,
    gap: 3,
    backgroundColor: stamp.mist,
  },
  pickRowSelected: {
    borderColor: stamp.deep,
    backgroundColor: stamp.skyTint,
  },
  thankYouButton: {
    marginTop: 4,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 48,
    borderRadius: 14,
    backgroundColor: stamp.deep,
  },
  thankYouButtonText: {
    fontFamily: outfit.semibold,
    color: stamp.white,
  },
  disabled: { opacity: 0.45 },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(6, 42, 68, 0.48)',
    justifyContent: 'center',
    padding: 24,
  },
  modalCard: {
    backgroundColor: stamp.white,
    borderRadius: 18,
    padding: 18,
    gap: 10,
  },
  modalTitle: {
    fontFamily: outfit.bold,
    fontSize: 18,
    color: stamp.deep,
  },
  modalBody: {
    fontFamily: outfit.regular,
    fontSize: 14,
    color: stamp.muted,
    lineHeight: 20,
  },
  modalActions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 8,
  },
  modalCancel: {
    flex: 1,
    minHeight: 46,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: stamp.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalCancelText: {
    fontFamily: outfit.semibold,
    color: stamp.deep,
  },
  modalConfirm: {
    flex: 1,
    minHeight: 46,
    borderRadius: 12,
    backgroundColor: stamp.deep,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalConfirmText: {
    fontFamily: outfit.semibold,
    color: stamp.white,
  },
  sectionLabel: {
    fontFamily: outfit.semibold,
    fontSize: 12,
    color: stamp.sky,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
    marginTop: 4,
  },
  statsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  metaBlock: {
    backgroundColor: stamp.white,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: stamp.line,
    padding: 16,
    gap: 8,
  },
  metaTitle: {
    fontFamily: outfit.bold,
    fontSize: 15,
    color: stamp.ink,
  },
  metaText: {
    fontFamily: outfit.regular,
    fontSize: 13,
    lineHeight: 19,
    color: stamp.muted,
  },
  metaMuted: {
    fontFamily: outfit.regular,
    fontSize: 12,
    lineHeight: 17,
    color: stamp.dash,
  },
  sectionTitle: {
    fontFamily: outfit.bold,
    fontSize: 18,
    color: stamp.ink,
    marginTop: 10,
  },
  searchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: stamp.white,
    borderWidth: 1,
    borderColor: stamp.line,
    borderRadius: 16,
    paddingHorizontal: 14,
    minHeight: 48,
  },
  searchInput: {
    flex: 1,
    fontFamily: outfit.regular,
    fontSize: 15,
    color: stamp.ink,
    paddingVertical: 10,
  },
  empty: {
    fontFamily: outfit.regular,
    color: stamp.muted,
    paddingVertical: 12,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: stamp.white,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: stamp.line,
    paddingVertical: 14,
    paddingHorizontal: 16,
    gap: 8,
  },
  rowMain: { flex: 1, minWidth: 0, gap: 3 },
  rowTitle: {
    fontFamily: outfit.semibold,
    fontSize: 16,
    color: stamp.ink,
  },
  rowSub: {
    fontFamily: outfit.medium,
    fontSize: 13,
    color: stamp.sky,
  },
  rowMeta: {
    fontFamily: outfit.regular,
    fontSize: 12,
    lineHeight: 17,
    color: stamp.muted,
  },
  chevron: {
    fontSize: 24,
    color: stamp.dash,
    lineHeight: 28,
  },
});
