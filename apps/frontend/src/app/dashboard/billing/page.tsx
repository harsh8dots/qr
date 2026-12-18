'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  Check,
  CreditCard,
  Crown,
  Loader2,
  LockOpen,
  Receipt,
  Sparkles,
  Zap,
} from 'lucide-react';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { useAuth } from '@/components/ui/AuthProvider';
import { useToast } from '@/components/ui/ToastProvider';
import { apiClient, ApiClientError } from '@/lib/api-client';
import { formatInrFromPaise, launchRazorpayCheckout } from '@/lib/razorpay';
import type {
  BillingStatusDto,
  PublicPlansResponse,
  SubscriptionPlanDto,
} from '@/types/api';

export default function BillingPage() {
  const { user, isLoading: authLoading, refreshProfile } = useAuth();
  const { toast } = useToast();

  const [plansData, setPlansData] = useState<PublicPlansResponse | null>(null);
  const [statusData, setStatusData] = useState<BillingStatusDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [processingKey, setProcessingKey] = useState<string | null>(null);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [creditQty, setCreditQty] = useState(1);

  const loadBilling = useCallback(async () => {
    setLoading(true);
    try {
      const [plansRes, statusRes] = await Promise.all([
        apiClient.get<PublicPlansResponse>('/plans', true),
        apiClient.get<BillingStatusDto>('/billing/status'),
      ]);
      setPlansData(plansRes);
      setStatusData(statusRes);
    } catch (err) {
      toast({
        title: 'Unable to load billing info',
        description: err instanceof ApiClientError ? err.message : undefined,
        variant: 'error',
      });
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    if (authLoading || !user) return;
    let active = true;
    void Promise.resolve().then(() => {
      if (active) return loadBilling();
    });
    return () => {
      active = false;
    };
  }, [authLoading, user, loadBilling]);

  async function handlePlanPurchase(plan: SubscriptionPlanDto) {
    setProcessingKey(plan.id);
    setCheckoutError(null);
    try {
      const result = await launchRazorpayCheckout({
        purpose: 'SUBSCRIPTION',
        planId: plan.id,
      });
      if (!result) return;
      await refreshProfile();
      await loadBilling();
      toast({
        title: `${plan.name} activated!`,
        description: 'Unlimited Dynamic QRs and full scan analytics are now unlocked.',
        variant: 'success',
      });
    } catch (err) {
      const message =
        err instanceof ApiClientError
          ? err.message
          : err instanceof Error
            ? err.message
            : 'Unable to process payment';
      setCheckoutError(message);
      toast({
        title: 'Payment failed',
        description: message,
        variant: 'error',
      });
    } finally {
      setProcessingKey(null);
    }
  }

  async function handleBuyCredits() {
    setProcessingKey('credits');
    setCheckoutError(null);
    try {
      const result = await launchRazorpayCheckout({
        purpose: 'DYNAMIC_CREDIT',
        quantity: creditQty,
      });
      if (!result) return;
      await refreshProfile();
      await loadBilling();
      toast({
        title: `Added ${creditQty} Dynamic QR Credit${creditQty > 1 ? 's' : ''}`,
        variant: 'success',
      });
    } catch (err) {
      const message =
        err instanceof ApiClientError
          ? err.message
          : err instanceof Error
            ? err.message
            : 'Unable to complete purchase';
      setCheckoutError(message);
      toast({
        title: 'Purchase failed',
        description: message,
        variant: 'error',
      });
    } finally {
      setProcessingKey(null);
    }
  }

  const ent = statusData?.entitlements;
  const perQrPaise = plansData?.settings.perQrUnlockPricePaise ?? 900;
  const paidPlans = (plansData?.plans ?? []).filter((p) => p.priceInrPaise > 0);

  return (
    <DashboardShell>
      <div className="space-y-8">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Plans, Credits &amp; Billing
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Powered by Razorpay. Upgrade for unlimited Dynamic QRs &amp; live analytics, or buy ₹
            {Math.round(perQrPaise / 100)} pay-per-QR credits anytime.
          </p>
          {plansData?.demoMode ? (
            <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs font-medium text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-300">
              Sandbox Demo Payment Mode is active — checkout will simulate payments without charging real money.
            </div>
          ) : null}
          {checkoutError ? (
            <div
              role="alert"
              className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300"
            >
              {checkoutError}
            </div>
          ) : null}
        </div>

        {loading ? (
          <div className="flex justify-center py-20">
            <Loader2 className="h-8 w-8 animate-spin text-indigo-600" />
          </div>
        ) : (
          <>
            {/* Current Status Banner */}
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
              <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs lg:col-span-2 dark:border-slate-800 dark:bg-slate-900">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-400">
                      <Crown className="h-6 w-6" />
                    </div>
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        Current Plan
                      </p>
                      <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                        {ent?.isAdmin
                          ? 'Platform Administrator'
                          : ent?.activePlan?.name ?? 'Free Plan'}
                      </h2>
                    </div>
                  </div>
                  <span
                    className={`rounded-full px-3 py-1 text-xs font-semibold ${
                      ent?.isPaidSubscriber || ent?.isAdmin
                        ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                        : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                    }`}
                  >
                    {ent?.isPaidSubscriber
                      ? `Active until ${new Date(ent.activePlan!.currentPeriodEnd).toLocaleDateString()}`
                      : ent?.subscriptionExpired
                        ? 'Expired — Restored to Free Limits'
                        : 'Lifetime Free Tier'}
                  </span>
                </div>

                <div className="mt-5 grid grid-cols-2 gap-4 sm:grid-cols-4">
                  <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-800/60">
                    <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      Dynamic QRs
                    </p>
                    <p className="mt-1 text-lg font-bold text-slate-900 dark:text-white">
                      {ent?.dynamicQrCount ?? 0}
                      <span className="text-xs font-normal text-slate-500 dark:text-slate-400">
                        {' '}
                        / {ent?.dynamicQrAllowance === null ? '∞' : ent?.dynamicQrAllowance}
                      </span>
                    </p>
                  </div>
                  <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-800/60">
                    <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      Static QRs
                    </p>
                    <p className="mt-1 text-lg font-bold text-slate-900 dark:text-white">
                      {ent?.staticQrCount ?? 0}{' '}
                      <span className="text-xs font-normal text-slate-500 dark:text-slate-400">
                        (Unlimited)
                      </span>
                    </p>
                  </div>
                  <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-800/60">
                    <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      Extra Credits
                    </p>
                    <p className="mt-1 text-lg font-bold text-slate-900 dark:text-white">
                      {ent?.extraDynamicCredits ?? 0}
                    </p>
                  </div>
                  <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-800/60">
                    <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      Analytics Access
                    </p>
                    <p className="mt-1 text-sm font-bold text-slate-900 dark:text-white">
                      {ent?.canAccessAnalytics ? 'Unlocked' : 'Pro Only'}
                    </p>
                  </div>
                </div>
              </div>

              {/* Quick Pay-Per-QR Credit Box */}
              <div className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs dark:border-slate-800 dark:bg-slate-900">
                <div>
                  <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                    <Zap className="h-4 w-4 text-amber-500" />
                    Pay-Per-QR Credits
                  </div>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                    Need just a few extra Dynamic QRs without a subscription? Buy single Dynamic QR
                    credits at {formatInrFromPaise(perQrPaise)} each. (Does not unlock analytics.)
                  </p>
                </div>

                <div className="mt-4 flex items-center gap-2">
                  <select
                    aria-label="Credit quantity"
                    value={creditQty}
                    onChange={(e) => setCreditQty(Number(e.target.value))}
                    className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  >
                    {[1, 2, 5, 10].map((n) => (
                      <option key={n} value={n}>
                        {n} Credit{n > 1 ? 's' : ''}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    disabled={processingKey !== null}
                    onClick={handleBuyCredits}
                    className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-xs transition hover:bg-indigo-700 disabled:opacity-60"
                  >
                    {processingKey === 'credits' ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <CreditCard className="h-4 w-4" />
                    )}
                    Buy ({formatInrFromPaise(perQrPaise * creditQty)})
                  </button>
                </div>
              </div>
            </div>

            {/* Dynamic Subscription Plans */}
            <div>
              <h2 className="mb-4 flex items-center gap-2 text-lg font-bold text-slate-900 dark:text-white">
                <Sparkles className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />
                Subscription Plans
              </h2>
              <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
                {paidPlans.map((plan) => {
                  const isCurrent = ent?.activePlan?.id === plan.id && ent.isPaidSubscriber;
                  return (
                    <div
                      key={plan.id}
                      className={`flex flex-col justify-between rounded-2xl border p-6 shadow-2xs transition ${
                        plan.badgeText
                          ? 'border-indigo-300 bg-white ring-1 ring-indigo-500/20 dark:border-indigo-700 dark:bg-slate-900'
                          : 'border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900'
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                            {plan.name}
                          </h3>
                          {plan.badgeText ? (
                            <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-bold text-indigo-700 dark:bg-indigo-950/80 dark:text-indigo-300">
                              {plan.badgeText}
                            </span>
                          ) : null}
                        </div>
                        <div className="mt-4 flex items-baseline gap-1.5">
                          <span className="text-3xl font-extrabold text-slate-900 dark:text-white">
                            {formatInrFromPaise(plan.priceInrPaise)}
                          </span>
                          <span className="text-sm text-slate-500 dark:text-slate-400">
                            / {plan.durationDays} days
                          </span>
                        </div>
                        <p className="mt-2 text-xs text-slate-600 dark:text-slate-400">
                          {plan.description}
                        </p>

                        <ul className="mt-5 space-y-2 text-sm text-slate-700 dark:text-slate-300">
                          <li className="flex items-center gap-2">
                            <Check className="h-4 w-4 shrink-0 text-emerald-500" />
                            {plan.maxDynamicQrs === null
                              ? 'Unlimited Dynamic QR codes'
                              : `${plan.maxDynamicQrs} Dynamic QR codes`}
                          </li>
                          <li className="flex items-center gap-2">
                            <Check className="h-4 w-4 shrink-0 text-emerald-500" />
                            {plan.analyticsEnabled
                              ? 'Full analytics (geo, OS, browser, referrer)'
                              : 'Basic scan totals'}
                          </li>
                          <li className="flex items-center gap-2">
                            <Check className="h-4 w-4 shrink-0 text-emerald-500" />
                            Edit all Static QRs while subscribed
                          </li>
                          <li className="flex items-center gap-2">
                            <Check className="h-4 w-4 shrink-0 text-emerald-500" />
                            Custom short URLs &amp; Bulk ZIP export
                          </li>
                        </ul>
                      </div>

                      <button
                        type="button"
                        disabled={processingKey !== null}
                        onClick={() => handlePlanPurchase(plan)}
                        className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-indigo-700 disabled:opacity-60"
                      >
                        {processingKey === plan.id ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : null}
                        {isCurrent ? 'Extend Subscription' : `Subscribe (${formatInrFromPaise(plan.priceInrPaise)})`}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Individual QR Unlocks */}
            {(statusData?.unlocks?.length ?? 0) > 0 ? (
              <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs dark:border-slate-800 dark:bg-slate-900">
                <h2 className="mb-3 flex items-center gap-2 text-base font-bold text-slate-900 dark:text-white">
                  <LockOpen className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                  Unlocked QR Codes
                </h2>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {statusData!.unlocks.map((u) => (
                    <div
                      key={u.id}
                      className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs dark:border-slate-800 dark:bg-slate-800/50"
                    >
                      <p className="font-semibold text-slate-900 dark:text-white">
                        {u.qrCode.title}
                      </p>
                      <p className="mt-0.5 font-mono text-slate-500 dark:text-slate-400">
                        /r/{u.qrCode.shortCode} ·{' '}
                        {u.unlockedVia === 'ADMIN_GRANT' ? 'Admin Grant' : 'Paid Unlock'}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}

            {/* Payment History Table */}
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs dark:border-slate-800 dark:bg-slate-900">
              <h2 className="mb-4 flex items-center gap-2 text-base font-bold text-slate-900 dark:text-white">
                <Receipt className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                Payment History
              </h2>
              {(statusData?.transactions?.length ?? 0) === 0 ? (
                <p className="py-6 text-center text-sm text-slate-500 dark:text-slate-400">
                  No transactions yet.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-left text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 text-xs uppercase text-slate-500 dark:border-slate-800 dark:text-slate-400">
                        <th className="py-2.5 pr-4">Date</th>
                        <th className="py-2.5 pr-4">Item</th>
                        <th className="py-2.5 pr-4">Amount</th>
                        <th className="py-2.5 pr-4">Status</th>
                        <th className="py-2.5">Razorpay Ref</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {statusData!.transactions.map((tx) => (
                        <tr key={tx.id}>
                          <td className="py-3 pr-4 text-xs text-slate-500 dark:text-slate-400">
                            {new Date(tx.createdAt).toLocaleString()}
                          </td>
                          <td className="py-3 pr-4 font-medium text-slate-900 dark:text-slate-100">
                            {tx.purpose === 'SUBSCRIPTION'
                              ? tx.plan?.name ?? 'Subscription'
                              : tx.purpose === 'QR_UNLOCK'
                                ? `QR Unlock: ${tx.qrCode?.title ?? ''}`
                                : 'Dynamic QR Credit'}
                          </td>
                          <td className="py-3 pr-4 font-semibold text-slate-900 dark:text-white">
                            {formatInrFromPaise(tx.amountPaise)}
                          </td>
                          <td className="py-3 pr-4">
                            <span
                              className={`inline-flex rounded-full px-2 py-0.5 text-xs font-semibold ${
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
                          <td className="py-3 font-mono text-xs text-slate-500 dark:text-slate-400">
                            {tx.razorpayPaymentId || tx.razorpayOrderId}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </DashboardShell>
  );
}
