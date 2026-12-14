'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Activity,
  Archive,
  Check,
  CreditCard,
  Crown,
  Loader2,
  LockOpen,
  Plus,
  QrCode,
  Receipt,
  Settings,
  ShieldAlert,
  Sparkles,
  Users,
} from 'lucide-react';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { QrModeBadge, QrStatusBadge } from '@/components/qr/QrTypeBadge';
import { useAuth } from '@/components/ui/AuthProvider';
import { useToast } from '@/components/ui/ToastProvider';
import { apiClient, ApiClientError } from '@/lib/api-client';
import { formatInrFromPaise } from '@/lib/razorpay';
import type {
  AdminOverviewDto,
  AdminQrDto,
  AdminUserDto,
  BillingSettingsDto,
  PaymentTransactionDto,
  SubscriptionPlanDto,
} from '@/types/api';

type AdminTab = 'overview' | 'plans' | 'users' | 'payments' | 'qrs';

export default function AdminDashboardPage() {
  const router = useRouter();
  const { user, isLoading: authLoading } = useAuth();
  const { toast } = useToast();

  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [loading, setLoading] = useState(true);

  const [overview, setOverview] = useState<AdminOverviewDto | null>(null);
  const [settings, setSettings] = useState<BillingSettingsDto | null>(null);
  const [freeLimitInput, setFreeLimitInput] = useState('10');
  const [perQrRupeesInput, setPerQrRupeesInput] = useState('9');
  const [savingSettings, setSavingSettings] = useState(false);

  const [plans, setPlans] = useState<SubscriptionPlanDto[]>([]);
  const [newPlanForm, setNewPlanForm] = useState({
    slug: '',
    name: '',
    description: '',
    priceRupees: '199',
    durationDays: '30',
    maxDynamicQrs: '',
    analyticsEnabled: true,
    customSlugEnabled: true,
    bulkEnabled: true,
    badgeText: '',
  });
  const [creatingPlan, setCreatingPlan] = useState(false);

  const [users, setUsers] = useState<AdminUserDto[]>([]);
  const [userSearch, setUserSearch] = useState('');
  const [grantPlanId, setGrantPlanId] = useState('');

  const [payments, setPayments] = useState<PaymentTransactionDto[]>([]);
  const [totalRevenuePaise, setTotalRevenuePaise] = useState(0);

  const [qrs, setQrs] = useState<AdminQrDto[]>([]);
  const [qrSearch, setQrSearch] = useState('');

  useEffect(() => {
    if (!authLoading && user && user.role !== 'ADMIN') {
      router.replace('/dashboard');
    }
  }, [authLoading, user, router]);

  const loadAllAdminData = useCallback(async () => {
    setLoading(true);
    try {
      const [ov, setRes, plansRes, usersRes, payRes, qrsRes] = await Promise.all([
        apiClient.get<AdminOverviewDto>('/admin/overview'),
        apiClient.get<BillingSettingsDto>('/admin/billing-settings'),
        apiClient.get<SubscriptionPlanDto[]>('/admin/plans'),
        apiClient.get<{ items: AdminUserDto[] }>('/admin/users?limit=50'),
        apiClient.get<{ totalRevenuePaise: number; items: PaymentTransactionDto[] }>(
          '/admin/payments?limit=50'
        ),
        apiClient.get<{ items: AdminQrDto[] }>('/admin/qr-codes?limit=50'),
      ]);
      setOverview(ov);
      setSettings(setRes);
      setFreeLimitInput(String(setRes.freeDynamicQrLimit));
      setPerQrRupeesInput(String(Math.round(setRes.perQrUnlockPricePaise / 100)));
      setPlans(plansRes);
      const firstPaid = plansRes.find((p) => p.priceInrPaise > 0 && p.isActive && !p.isArchived);
      if (firstPaid) setGrantPlanId(firstPaid.id);
      setUsers(usersRes.items);
      setPayments(payRes.items);
      setTotalRevenuePaise(payRes.totalRevenuePaise);
      setQrs(qrsRes.items);
    } catch (err) {
      toast({
        title: 'Admin load failed',
        description: err instanceof ApiClientError ? err.message : 'Unable to fetch admin data',
        variant: 'error',
      });
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    if (!authLoading && user?.role === 'ADMIN') {
      let active = true;
      void Promise.resolve().then(() => {
        if (active) return loadAllAdminData();
      });
      return () => {
        active = false;
      };
    }
  }, [authLoading, user, loadAllAdminData]);

  async function handleSaveSettings(e: React.FormEvent) {
    e.preventDefault();
    setSavingSettings(true);
    try {
      const updated = await apiClient.patch<BillingSettingsDto>('/admin/billing-settings', {
        freeDynamicQrLimit: Number(freeLimitInput),
        perQrUnlockPricePaise: Math.round(Number(perQrRupeesInput) * 100),
      });
      setSettings(updated);
      toast({ title: 'Global billing settings saved', variant: 'success' });
    } catch (err) {
      toast({
        title: 'Failed to save settings',
        description: err instanceof ApiClientError ? err.message : undefined,
        variant: 'error',
      });
    } finally {
      setSavingSettings(false);
    }
  }

  async function handleCreatePlan(e: React.FormEvent) {
    e.preventDefault();
    setCreatingPlan(true);
    try {
      await apiClient.post('/admin/plans', {
        slug: newPlanForm.slug.trim().toLowerCase(),
        name: newPlanForm.name.trim(),
        description: newPlanForm.description.trim() || undefined,
        priceInrPaise: Math.round(Number(newPlanForm.priceRupees) * 100),
        durationDays: Number(newPlanForm.durationDays),
        maxDynamicQrs: newPlanForm.maxDynamicQrs.trim()
          ? Number(newPlanForm.maxDynamicQrs)
          : null,
        analyticsEnabled: newPlanForm.analyticsEnabled,
        featuresJson: {
          customSlugEnabled: newPlanForm.customSlugEnabled,
          bulkEnabled: newPlanForm.bulkEnabled,
          advancedQrFeatures: true,
          brandPresetsEnabled: true,
        },
        badgeText: newPlanForm.badgeText.trim() || null,
        isActive: true,
        sortOrder: plans.length + 1,
      });
      toast({ title: 'Subscription plan created', variant: 'success' });
      setNewPlanForm({
        slug: '',
        name: '',
        description: '',
        priceRupees: '199',
        durationDays: '30',
        maxDynamicQrs: '',
        analyticsEnabled: true,
        customSlugEnabled: true,
        bulkEnabled: true,
        badgeText: '',
      });
      await loadAllAdminData();
    } catch (err) {
      toast({
        title: 'Failed to create plan',
        description: err instanceof ApiClientError ? err.message : undefined,
        variant: 'error',
      });
    } finally {
      setCreatingPlan(false);
    }
  }

  async function handleQuickEditPlan(plan: SubscriptionPlanDto, patch: Record<string, unknown>) {
    try {
      await apiClient.patch(`/admin/plans/${plan.id}`, patch);
      toast({ title: `Updated ${plan.name}`, variant: 'success' });
      await loadAllAdminData();
    } catch (err) {
      toast({
        title: 'Plan update failed',
        description: err instanceof ApiClientError ? err.message : undefined,
        variant: 'error',
      });
    }
  }

  async function handleArchivePlan(plan: SubscriptionPlanDto) {
    try {
      await apiClient.delete(`/admin/plans/${plan.id}`);
      toast({ title: `Archived ${plan.name}`, variant: 'info' });
      await loadAllAdminData();
    } catch (err) {
      toast({
        title: 'Archive failed',
        description: err instanceof ApiClientError ? err.message : undefined,
        variant: 'error',
      });
    }
  }

  async function handleUserAction(
    targetUser: AdminUserDto,
    action: 'GRANT' | 'EXTEND' | 'CANCEL' | 'ADD_CREDITS'
  ) {
    try {
      await apiClient.patch(`/admin/users/${targetUser.id}/subscription`, {
        action,
        ...(action === 'GRANT' ? { planId: grantPlanId } : {}),
        ...(action === 'EXTEND' ? { extendDays: 30 } : {}),
        ...(action === 'ADD_CREDITS' ? { credits: 5 } : {}),
      });
      toast({ title: `Updated ${targetUser.email} (${action})`, variant: 'success' });
      await loadAllAdminData();
    } catch (err) {
      toast({
        title: 'Action failed',
        description: err instanceof ApiClientError ? err.message : undefined,
        variant: 'error',
      });
    }
  }

  async function handleToggleUserStatus(targetUser: AdminUserDto) {
    try {
      await apiClient.patch(`/admin/users/${targetUser.id}/status`, {
        isActive: !targetUser.isActive,
      });
      toast({
        title: targetUser.isActive ? 'User suspended' : 'User activated',
        variant: 'success',
      });
      await loadAllAdminData();
    } catch (err) {
      toast({
        title: 'Update failed',
        description: err instanceof ApiClientError ? err.message : undefined,
        variant: 'error',
      });
    }
  }

  async function handleAdminToggleQr(qr: AdminQrDto) {
    const next = qr.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';
    try {
      await apiClient.patch(`/admin/qr-codes/${qr.id}/status`, { status: next });
      toast({ title: `QR ${next === 'ACTIVE' ? 'activated' : 'disabled'}`, variant: 'success' });
      await loadAllAdminData();
    } catch (err) {
      toast({
        title: 'Failed',
        description: err instanceof ApiClientError ? err.message : undefined,
        variant: 'error',
      });
    }
  }

  async function handleAdminUnlockQr(qr: AdminQrDto) {
    try {
      await apiClient.post(`/admin/qr-codes/${qr.id}/unlock`, {});
      toast({ title: `Unlocked editing for ${qr.title}`, variant: 'success' });
      await loadAllAdminData();
    } catch (err) {
      toast({
        title: 'Unlock failed',
        description: err instanceof ApiClientError ? err.message : undefined,
        variant: 'error',
      });
    }
  }

  if (authLoading || !user || user.role !== 'ADMIN') {
    return (
      <DashboardShell>
        <div className="flex h-64 items-center justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-indigo-600" />
        </div>
      </DashboardShell>
    );
  }

  const cardClass =
    'rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs dark:border-slate-800 dark:bg-slate-900';

  const filteredUsers = users.filter((u) => {
    const q = userSearch.trim().toLowerCase();
    return !q || u.email.toLowerCase().includes(q) || u.fullName.toLowerCase().includes(q);
  });

  const filteredQrs = qrs.filter((qr) => {
    const q = qrSearch.trim().toLowerCase();
    return (
      !q ||
      qr.title.toLowerCase().includes(q) ||
      qr.shortCode.toLowerCase().includes(q) ||
      qr.owner.email.toLowerCase().includes(q) ||
      (qr.destinationUrl ?? '').toLowerCase().includes(q)
    );
  });

  return (
    <DashboardShell>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 px-3 py-1 text-xs font-bold text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300">
              <ShieldAlert className="h-3.5 w-3.5" />
              Administrator Control Center
            </div>
            <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              QRForge Dynamic Admin Panel
            </h1>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              Manage pricing plans, global free quotas, user subscriptions, Razorpay revenue, and
              QR moderation in real time.
            </p>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3 dark:border-slate-800">
          {(
            [
              { id: 'overview', label: 'Overview & Settings', icon: Settings },
              { id: 'plans', label: 'Subscription Plans', icon: Sparkles },
              { id: 'users', label: 'Users & Subscriptions', icon: Users },
              { id: 'payments', label: 'Payments & Revenue', icon: Receipt },
              { id: 'qrs', label: 'All QR Codes', icon: QrCode },
            ] as Array<{
              id: AdminTab;
              label: string;
              icon: React.ComponentType<{ className?: string }>;
            }>
          ).map((t) => {
            const Icon = t.icon;
            const active = activeTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id)}
                className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition ${
                  active
                    ? 'bg-indigo-600 text-white shadow-xs'
                    : 'bg-white text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50 dark:bg-slate-900 dark:text-slate-300 dark:ring-slate-800 dark:hover:bg-slate-800'
                }`}
              >
                <Icon className="h-4 w-4" />
                {t.label}
              </button>
            );
          })}
        </div>

        {loading ? (
          <div className="flex justify-center py-20">
            <Loader2 className="h-8 w-8 animate-spin text-indigo-600" />
          </div>
        ) : (
          <>
            {activeTab === 'overview' && overview ? (
              <div className="space-y-6">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  <div className={cardClass}>
                    <div className="flex justify-between text-xs font-semibold uppercase text-slate-500 dark:text-slate-400">
                      <span>Total Revenue</span>
                      <CreditCard className="h-4 w-4 text-emerald-500" />
                    </div>
                    <p className="mt-3 text-3xl font-bold text-slate-900 dark:text-white">
                      {formatInrFromPaise(overview.totalRevenuePaise)}
                    </p>
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                      {overview.paidTransactionsCount} paid • {overview.failedTransactionsCount}{' '}
                      failed
                    </p>
                  </div>

                  <div className={cardClass}>
                    <div className="flex justify-between text-xs font-semibold uppercase text-slate-500 dark:text-slate-400">
                      <span>Users &amp; Subscribers</span>
                      <Users className="h-4 w-4 text-indigo-500" />
                    </div>
                    <p className="mt-3 text-3xl font-bold text-slate-900 dark:text-white">
                      {overview.totalUsers}
                    </p>
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                      {overview.activePaidSubscribers} active paid subscriptions
                    </p>
                  </div>

                  <div className={cardClass}>
                    <div className="flex justify-between text-xs font-semibold uppercase text-slate-500 dark:text-slate-400">
                      <span>Platform QR Codes</span>
                      <QrCode className="h-4 w-4 text-indigo-500" />
                    </div>
                    <p className="mt-3 text-3xl font-bold text-slate-900 dark:text-white">
                      {overview.totalQrCodes}
                    </p>
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                      {overview.dynamicQrCodes} Dynamic • {overview.staticQrCodes} Static
                    </p>
                  </div>

                  <div className={cardClass}>
                    <div className="flex justify-between text-xs font-semibold uppercase text-slate-500 dark:text-slate-400">
                      <span>Total Platform Scans</span>
                      <Activity className="h-4 w-4 text-emerald-500" />
                    </div>
                    <p className="mt-3 text-3xl font-bold text-slate-900 dark:text-white">
                      {overview.totalScans.toLocaleString()}
                    </p>
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                      Tracked across all redirects
                    </p>
                  </div>
                </div>

                {/* Global Billing Settings Form */}
                <form onSubmit={handleSaveSettings} className={cardClass}>
                  <h2 className="text-base font-bold text-slate-900 dark:text-white">
                    Global Quota &amp; Per-QR Pricing Settings
                  </h2>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    Stored dynamically in PostgreSQL (applied immediately without redeploying).
                  </p>
                  <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                        Free Dynamic QR Limit (per user)
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={10000}
                        required
                        value={freeLimitInput}
                        onChange={(e) => setFreeLimitInput(e.target.value)}
                        className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                        Per-QR Unlock / Credit Price (₹ {settings?.currency ?? 'INR'})
                      </label>
                      <input
                        type="number"
                        min={1}
                        step="1"
                        required
                        value={perQrRupeesInput}
                        onChange={(e) => setPerQrRupeesInput(e.target.value)}
                        className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                      />
                    </div>
                    <div className="flex items-end">
                      <button
                        type="submit"
                        disabled={savingSettings}
                        className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
                      >
                        {savingSettings ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <Check className="h-4 w-4" />
                        )}
                        Update Global Settings
                      </button>
                    </div>
                  </div>
                </form>
              </div>
            ) : null}

            {activeTab === 'plans' ? (
              <div className="space-y-6">
                {/* Create Plan Form */}
                <form onSubmit={handleCreatePlan} className={cardClass}>
                  <h2 className="flex items-center gap-2 text-base font-bold text-slate-900 dark:text-white">
                    <Plus className="h-4 w-4 text-indigo-500" />
                    Create New Subscription Plan
                  </h2>
                  <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
                    <input
                      type="text"
                      required
                      placeholder="Slug (e.g. quarterly-pro)"
                      value={newPlanForm.slug}
                      onChange={(e) => setNewPlanForm({ ...newPlanForm, slug: e.target.value })}
                      className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                    />
                    <input
                      type="text"
                      required
                      placeholder="Plan Name (e.g. Quarterly Pro)"
                      value={newPlanForm.name}
                      onChange={(e) => setNewPlanForm({ ...newPlanForm, name: e.target.value })}
                      className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                    />
                    <input
                      type="text"
                      placeholder="Badge (optional, e.g. Popular)"
                      value={newPlanForm.badgeText}
                      onChange={(e) =>
                        setNewPlanForm({ ...newPlanForm, badgeText: e.target.value })
                      }
                      className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                    />
                    <input
                      type="number"
                      required
                      min={0}
                      placeholder="Price (₹ INR)"
                      value={newPlanForm.priceRupees}
                      onChange={(e) =>
                        setNewPlanForm({ ...newPlanForm, priceRupees: e.target.value })
                      }
                      className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                    />
                    <input
                      type="number"
                      required
                      min={1}
                      placeholder="Duration (days)"
                      value={newPlanForm.durationDays}
                      onChange={(e) =>
                        setNewPlanForm({ ...newPlanForm, durationDays: e.target.value })
                      }
                      className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                    />
                    <input
                      type="number"
                      min={1}
                      placeholder="Dynamic Limit (blank = Unlimited)"
                      value={newPlanForm.maxDynamicQrs}
                      onChange={(e) =>
                        setNewPlanForm({ ...newPlanForm, maxDynamicQrs: e.target.value })
                      }
                      className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                    />
                  </div>
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-4">
                    <div className="flex flex-wrap gap-4 text-xs font-medium text-slate-700 dark:text-slate-300">
                      <label className="inline-flex items-center gap-1.5">
                        <input
                          type="checkbox"
                          checked={newPlanForm.analyticsEnabled}
                          onChange={(e) =>
                            setNewPlanForm({ ...newPlanForm, analyticsEnabled: e.target.checked })
                          }
                        />
                        Analytics Enabled
                      </label>
                      <label className="inline-flex items-center gap-1.5">
                        <input
                          type="checkbox"
                          checked={newPlanForm.customSlugEnabled}
                          onChange={(e) =>
                            setNewPlanForm({ ...newPlanForm, customSlugEnabled: e.target.checked })
                          }
                        />
                        Custom Slugs
                      </label>
                      <label className="inline-flex items-center gap-1.5">
                        <input
                          type="checkbox"
                          checked={newPlanForm.bulkEnabled}
                          onChange={(e) =>
                            setNewPlanForm({ ...newPlanForm, bulkEnabled: e.target.checked })
                          }
                        />
                        Bulk Studio
                      </label>
                    </div>
                    <button
                      type="submit"
                      disabled={creatingPlan}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
                    >
                      {creatingPlan ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                      Create Plan
                    </button>
                  </div>
                </form>

                {/* Plans Table */}
                <div className={`${cardClass} overflow-x-auto`}>
                  <table className="w-full text-left text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 text-xs uppercase text-slate-500 dark:border-slate-800 dark:text-slate-400">
                        <th className="py-2.5 pr-4">Plan</th>
                        <th className="py-2.5 pr-4">Price</th>
                        <th className="py-2.5 pr-4">Duration</th>
                        <th className="py-2.5 pr-4">Dynamic Limit</th>
                        <th className="py-2.5 pr-4">Analytics</th>
                        <th className="py-2.5 pr-4">Status</th>
                        <th className="py-2.5 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {plans.map((p) => (
                        <tr key={p.id}>
                          <td className="py-3 pr-4">
                            <p className="font-semibold text-slate-900 dark:text-white">{p.name}</p>
                            <p className="font-mono text-xs text-slate-500">{p.slug}</p>
                          </td>
                          <td className="py-3 pr-4 font-semibold text-slate-900 dark:text-white">
                            {formatInrFromPaise(p.priceInrPaise)}
                          </td>
                          <td className="py-3 pr-4 text-xs text-slate-600 dark:text-slate-400">
                            {p.durationDays} days
                          </td>
                          <td className="py-3 pr-4 text-xs text-slate-600 dark:text-slate-400">
                            {p.maxDynamicQrs === null ? 'Unlimited' : p.maxDynamicQrs}
                          </td>
                          <td className="py-3 pr-4">
                            <button
                              type="button"
                              onClick={() =>
                                handleQuickEditPlan(p, { analyticsEnabled: !p.analyticsEnabled })
                              }
                              className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                                p.analyticsEnabled
                                  ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                                  : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
                              }`}
                            >
                              {p.analyticsEnabled ? 'Enabled' : 'Disabled'}
                            </button>
                          </td>
                          <td className="py-3 pr-4 text-xs">
                            {p.isArchived ? (
                              <span className="text-slate-400">Archived</span>
                            ) : p.isActive ? (
                              <span className="font-semibold text-emerald-600">Active</span>
                            ) : (
                              <span className="text-amber-600">Inactive</span>
                            )}
                          </td>
                          <td className="py-3 text-right">
                            <div className="flex justify-end gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  const nextPrice = window.prompt(
                                    `New price in ₹ INR for ${p.name}:`,
                                    String(Math.round(p.priceInrPaise / 100))
                                  );
                                  if (nextPrice !== null && !Number.isNaN(Number(nextPrice))) {
                                    void handleQuickEditPlan(p, {
                                      priceInrPaise: Math.round(Number(nextPrice) * 100),
                                    });
                                  }
                                }}
                                className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200"
                              >
                                Edit Price
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  handleQuickEditPlan(p, { isActive: !p.isActive })
                                }
                                className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200"
                              >
                                {p.isActive ? 'Deactivate' : 'Activate'}
                              </button>
                              {p.slug !== 'free' && !p.isArchived ? (
                                <button
                                  type="button"
                                  onClick={() => handleArchivePlan(p)}
                                  title="Archive plan"
                                  className="rounded-lg p-1.5 text-rose-600 hover:bg-rose-50 dark:text-rose-400"
                                >
                                  <Archive className="h-3.5 w-3.5" />
                                </button>
                              ) : null}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ) : null}

            {activeTab === 'users' ? (
              <div className={`${cardClass} space-y-4`}>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <input
                    type="search"
                    value={userSearch}
                    onChange={(e) => setUserSearch(e.target.value)}
                    placeholder="Search user email or name..."
                    className="w-full max-w-xs rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                  <div className="flex items-center gap-2 text-xs">
                    <span className="text-slate-500 dark:text-slate-400">Plan for Grant:</span>
                    <select
                      value={grantPlanId}
                      onChange={(e) => setGrantPlanId(e.target.value)}
                      className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                    >
                      {plans
                        .filter((p) => !p.isArchived)
                        .map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name} ({formatInrFromPaise(p.priceInrPaise)})
                          </option>
                        ))}
                    </select>
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 text-xs uppercase text-slate-500 dark:border-slate-800 dark:text-slate-400">
                        <th className="py-2.5 pr-4">User</th>
                        <th className="py-2.5 pr-4">Subscription</th>
                        <th className="py-2.5 pr-4">QRs / Credits</th>
                        <th className="py-2.5 pr-4">Account</th>
                        <th className="py-2.5 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {filteredUsers.map((u) => (
                        <tr key={u.id}>
                          <td className="py-3 pr-4">
                            <p className="font-semibold text-slate-900 dark:text-white">
                              {u.fullName}{' '}
                              {u.role === 'ADMIN' ? (
                                <span className="ml-1 rounded bg-indigo-100 px-1.5 py-0.5 text-[10px] font-bold text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300">
                                  ADMIN
                                </span>
                              ) : null}
                            </p>
                            <p className="text-xs text-slate-500">{u.email}</p>
                          </td>
                          <td className="py-3 pr-4 text-xs">
                            <span
                              className={`font-semibold ${
                                u.subscription?.isPaidActive
                                  ? 'text-emerald-600 dark:text-emerald-400'
                                  : 'text-slate-600 dark:text-slate-400'
                              }`}
                            >
                              {u.subscription?.planName ?? 'Free'} ({u.subscription?.status ?? 'FREE'})
                            </span>
                            {u.subscription?.currentPeriodEnd ? (
                              <p className="text-[11px] text-slate-400">
                                Ends {new Date(u.subscription.currentPeriodEnd).toLocaleDateString()}
                              </p>
                            ) : null}
                          </td>
                          <td className="py-3 pr-4 font-mono text-xs text-slate-700 dark:text-slate-300">
                            {u.qrCount} QRs · +{u.extraDynamicCredits} credits
                          </td>
                          <td className="py-3 pr-4 text-xs">
                            <button
                              type="button"
                              onClick={() => handleToggleUserStatus(u)}
                              className={`rounded-full px-2.5 py-0.5 font-semibold ${
                                u.isActive
                                  ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                                  : 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                              }`}
                            >
                              {u.isActive ? 'Active' : 'Suspended'}
                            </button>
                          </td>
                          <td className="py-3 text-right">
                            <div className="flex flex-wrap justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() => handleUserAction(u, 'GRANT')}
                                className="inline-flex items-center gap-1 rounded-lg bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-700 hover:bg-indigo-100 dark:bg-indigo-950/60 dark:text-indigo-300"
                              >
                                <Crown className="h-3 w-3" /> Grant
                              </button>
                              <button
                                type="button"
                                onClick={() => handleUserAction(u, 'EXTEND')}
                                className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:text-slate-300"
                              >
                                +30d
                              </button>
                              <button
                                type="button"
                                onClick={() => handleUserAction(u, 'ADD_CREDITS')}
                                className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:text-slate-300"
                              >
                                +5 Credits
                              </button>
                              <button
                                type="button"
                                onClick={() => handleUserAction(u, 'CANCEL')}
                                className="rounded-lg border border-rose-200 px-2.5 py-1 text-xs font-semibold text-rose-600 dark:border-rose-900 dark:text-rose-400"
                              >
                                Cancel
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ) : null}

            {activeTab === 'payments' ? (
              <div className={`${cardClass} space-y-4`}>
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-bold text-slate-900 dark:text-white">
                    Platform Transactions
                  </h2>
                  <span className="rounded-xl bg-emerald-50 px-3 py-1.5 text-sm font-bold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                    Total Paid Revenue: {formatInrFromPaise(totalRevenuePaise)}
                  </span>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 uppercase text-slate-500 dark:border-slate-800 dark:text-slate-400">
                        <th className="py-2.5 pr-4">Date</th>
                        <th className="py-2.5 pr-4">Customer</th>
                        <th className="py-2.5 pr-4">Purpose</th>
                        <th className="py-2.5 pr-4">Amount</th>
                        <th className="py-2.5 pr-4">Status</th>
                        <th className="py-2.5">Razorpay Order / Payment</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {payments.map((tx) => (
                        <tr key={tx.id}>
                          <td className="py-3 pr-4 text-slate-500 dark:text-slate-400">
                            {new Date(tx.createdAt).toLocaleString()}
                          </td>
                          <td className="py-3 pr-4 font-medium text-slate-900 dark:text-white">
                            {tx.user?.email ?? '—'}
                          </td>
                          <td className="py-3 pr-4 text-slate-700 dark:text-slate-300">
                            {tx.purpose}
                            {tx.plan ? ` (${tx.plan.name})` : ''}
                            {tx.qrCode ? ` (${tx.qrCode.title})` : ''}
                          </td>
                          <td className="py-3 pr-4 font-bold text-slate-900 dark:text-white">
                            {formatInrFromPaise(tx.amountPaise)}
                          </td>
                          <td className="py-3 pr-4">
                            <span
                              className={`rounded-full px-2 py-0.5 font-semibold ${
                                tx.status === 'PAID'
                                  ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                                  : tx.status === 'FAILED'
                                    ? 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                                    : 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300'
                              }`}
                            >
                              {tx.status}
                            </span>
                          </td>
                          <td className="py-3 font-mono text-slate-500">
                            {tx.razorpayPaymentId || tx.razorpayOrderId}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ) : null}

            {activeTab === 'qrs' ? (
              <div className={`${cardClass} space-y-4`}>
                <input
                  type="search"
                  value={qrSearch}
                  onChange={(e) => setQrSearch(e.target.value)}
                  placeholder="Search QR title, shortCode, owner email, or destination..."
                  className="w-full max-w-md rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 uppercase text-slate-500 dark:border-slate-800 dark:text-slate-400">
                        <th className="py-2.5 pr-4">QR &amp; Code</th>
                        <th className="py-2.5 pr-4">Owner</th>
                        <th className="py-2.5 pr-4">Mode &amp; Scans</th>
                        <th className="py-2.5 pr-4">Destination</th>
                        <th className="py-2.5 pr-4">Status</th>
                        <th className="py-2.5 text-right">Moderation</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {filteredQrs.map((qr) => (
                        <tr key={qr.id}>
                          <td className="py-3 pr-4">
                            <p className="font-semibold text-slate-900 dark:text-white">
                              {qr.title}
                            </p>
                            <p className="font-mono text-slate-500">
                              #{qr.customSlug || qr.shortCode}
                            </p>
                          </td>
                          <td className="py-3 pr-4 text-slate-700 dark:text-slate-300">
                            {qr.owner.email}
                          </td>
                          <td className="py-3 pr-4">
                            <div className="flex items-center gap-2">
                              <QrModeBadge
                                mode={qr.qrMode}
                                isUnlockedPaid={qr.isUnlockedPaid}
                              />
                              <span className="font-mono font-semibold text-slate-700 dark:text-slate-300">
                                {qr.totalScans} scans
                              </span>
                            </div>
                          </td>
                          <td className="max-w-[220px] truncate py-3 pr-4 font-mono text-slate-500">
                            {qr.destinationUrl ?? '—'}
                          </td>
                          <td className="py-3 pr-4">
                            <QrStatusBadge status={qr.status} />
                          </td>
                          <td className="py-3 text-right">
                            <div className="flex justify-end gap-1.5">
                              {qr.qrMode === 'STATIC' && !qr.isUnlockedPaid ? (
                                <button
                                  type="button"
                                  onClick={() => handleAdminUnlockQr(qr)}
                                  className="inline-flex items-center gap-1 rounded-lg bg-indigo-50 px-2.5 py-1 font-semibold text-indigo-700 hover:bg-indigo-100 dark:bg-indigo-950/60 dark:text-indigo-300"
                                >
                                  <LockOpen className="h-3 w-3" /> Unlock
                                </button>
                              ) : null}
                              <button
                                type="button"
                                onClick={() => handleAdminToggleQr(qr)}
                                className="rounded-lg border border-slate-200 px-2.5 py-1 font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200"
                              >
                                {qr.status === 'ACTIVE' ? 'Disable' : 'Activate'}
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ) : null}
          </>
        )}
      </div>
    </DashboardShell>
  );
}
