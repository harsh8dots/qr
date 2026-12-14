'use client';

import React, { useEffect, useState } from 'react';
import {
  BarChart3,
  Check,
  Crown,
  Loader2,
  LockOpen,
  Sparkles,
  X,
  Zap,
} from 'lucide-react';
import { apiClient, ApiClientError } from '@/lib/api-client';
import { formatInrFromPaise, launchRazorpayCheckout } from '@/lib/razorpay';
import { useAuth } from '@/components/ui/AuthProvider';
import { useToast } from '@/components/ui/ToastProvider';
import type { PublicPlansResponse, SubscriptionPlanDto } from '@/types/api';

interface UpgradeModalProps {
  open: boolean;
  onClose: () => void;
  context?: 'analytics' | 'dynamic_quota' | 'qr_unlock' | 'general';
  unlockQrTarget?: { id: string; title: string } | null;
  onSuccess?: () => void;
}

export function UpgradeModal({
  open,
  onClose,
  context = 'general',
  unlockQrTarget = null,
  onSuccess,
}: UpgradeModalProps) {
  const { refreshProfile } = useAuth();
  const { toast } = useToast();

  const [plans, setPlans] = useState<SubscriptionPlanDto[]>([]);
  const [perQrPaise, setPerQrPaise] = useState(900);
  const [loading, setLoading] = useState(true);
  const [processingKey, setProcessingKey] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    let active = true;
    (async () => {
      await Promise.resolve();
      if (!active) return;
      setLoading(true);
      setErrorMsg(null);
      try {
        const res = await apiClient.get<PublicPlansResponse>('/plans', true);
        if (!active) return;
        setPlans(res.plans.filter((p) => p.priceInrPaise > 0));
        setPerQrPaise(res.settings.perQrUnlockPricePaise);
      } catch (err) {
        if (!active) return;
        setErrorMsg(err instanceof ApiClientError ? err.message : 'Unable to load plans');
      } finally {
        if (active) setLoading(false);
      }
    })();

    return () => {
      active = false;
    };
  }, [open]);

  if (!open) return null;

  async function handleCheckout(
    key: string,
    payload: {
      purpose: 'SUBSCRIPTION' | 'QR_UNLOCK' | 'DYNAMIC_CREDIT';
      planId?: string;
      qrCodeId?: string;
      quantity?: number;
    }
  ) {
    setProcessingKey(key);
    setErrorMsg(null);
    try {
      const result = await launchRazorpayCheckout(payload);
      if (!result) {
        return; // Dismissed
      }
      await refreshProfile();
      toast({
        title: 'Payment successful',
        description:
          payload.purpose === 'QR_UNLOCK'
            ? 'QR editing unlocked permanently!'
            : payload.purpose === 'DYNAMIC_CREDIT'
              ? 'Dynamic QR credit added to your account!'
              : 'Your Pro subscription is now active!',
        variant: 'success',
      });
      onSuccess?.();
      onClose();
    } catch (err) {
      setErrorMsg(
        err instanceof ApiClientError
          ? err.message
          : err instanceof Error
            ? err.message
            : 'Checkout failed'
      );
    } finally {
      setProcessingKey(null);
    }
  }

  const heading =
    context === 'analytics'
      ? 'Unlock Real-Time Scan Analytics'
      : context === 'qr_unlock'
        ? `Unlock "${unlockQrTarget?.title ?? 'QR Code'}" for Dynamic Editing`
        : context === 'dynamic_quota'
          ? 'Expand Your Dynamic QR Capacity'
          : 'Upgrade Your QRForge Plan';

  const subtitle =
    context === 'analytics'
      ? 'Detailed scan charts, device/OS breakdown, referrers, and geo logs require an active Pro subscription. Individual ₹9 unlocks do not include analytics.'
      : context === 'qr_unlock'
        ? `Pay a one-time ${formatInrFromPaise(perQrPaise)} to convert this Static QR into an editable Dynamic QR forever (keeping your printed image unchanged), or upgrade for unlimited Dynamic edits + full analytics.`
        : 'Unlock unlimited Dynamic QRs, edit Static QRs anytime, access custom short links, bulk ZIP tools, and live scan analytics.';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-900/60 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
    >
      <div className="my-8 w-full max-w-3xl rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-400">
              {context === 'analytics' ? (
                <BarChart3 className="h-5 w-5" />
              ) : (
                <Crown className="h-5 w-5" />
              )}
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">{heading}</h2>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">{subtitle}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close upgrade modal"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800 dark:hover:text-slate-200"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {errorMsg ? (
          <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300">
            {errorMsg}
          </div>
        ) : null}

        {/* Optional single ₹9 action (QR unlock or 1 Dynamic credit) */}
        {(context === 'qr_unlock' && unlockQrTarget) || context === 'dynamic_quota' ? (
          <div className="mt-5 flex flex-col items-start justify-between gap-4 rounded-xl border border-indigo-200 bg-indigo-50/70 p-4 sm:flex-row sm:items-center dark:border-indigo-900/60 dark:bg-indigo-950/30">
            <div>
              <div className="flex items-center gap-2">
                <LockOpen className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                <span className="text-sm font-bold text-slate-900 dark:text-white">
                  {context === 'qr_unlock'
                    ? 'Pay Per QR Unlock (One-Time)'
                    : 'Buy 1 Dynamic QR Credit'}
                </span>
              </div>
              <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
                {context === 'qr_unlock'
                  ? `Unlock editing on "${unlockQrTarget?.title}" permanently. Same printed QR image. (Analytics excluded)`
                  : 'Create 1 additional editable Dynamic QR immediately without a monthly plan.'}
              </p>
            </div>
            <button
              type="button"
              disabled={processingKey !== null}
              onClick={() =>
                handleCheckout(
                  context === 'qr_unlock' ? 'qr-unlock' : 'credit-1',
                  context === 'qr_unlock' && unlockQrTarget
                    ? { purpose: 'QR_UNLOCK', qrCodeId: unlockQrTarget.id }
                    : { purpose: 'DYNAMIC_CREDIT', quantity: 1 }
                )
              }
              className="inline-flex shrink-0 items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-xs transition hover:bg-indigo-700 disabled:opacity-60"
            >
              {processingKey === 'qr-unlock' || processingKey === 'credit-1' ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Zap className="h-4 w-4" />
              )}
              Pay {formatInrFromPaise(perQrPaise)}
            </button>
          </div>
        ) : null}

        {/* Subscription Plan Cards */}
        <div className="mt-5">
          <div className="mb-3 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            <Sparkles className="h-3.5 w-3.5 text-indigo-500" />
            Pro Subscription Plans (Includes Full Analytics &amp; Unlimited Dynamic QRs)
          </div>

          {loading ? (
            <div className="flex justify-center py-10">
              <Loader2 className="h-6 w-6 animate-spin text-indigo-600" />
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              {plans.map((plan) => (
                <div
                  key={plan.id}
                  className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-slate-50/70 p-4 transition hover:border-indigo-300 dark:border-slate-800 dark:bg-slate-800/50 dark:hover:border-indigo-600"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-base font-bold text-slate-900 dark:text-white">
                        {plan.name}
                      </h3>
                      {plan.badgeText ? (
                        <span className="rounded-full bg-indigo-100 px-2 py-0.5 text-[10px] font-bold uppercase text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300">
                          {plan.badgeText}
                        </span>
                      ) : null}
                    </div>
                    <div className="mt-3 flex items-baseline gap-1">
                      <span className="text-2xl font-extrabold text-slate-900 dark:text-white">
                        {formatInrFromPaise(plan.priceInrPaise)}
                      </span>
                      <span className="text-xs text-slate-500 dark:text-slate-400">
                        / {plan.durationDays} days
                      </span>
                    </div>
                    <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-400">
                      {plan.description}
                    </p>
                    <ul className="mt-3 space-y-1.5 text-xs text-slate-700 dark:text-slate-300">
                      <li className="flex items-center gap-1.5">
                        <Check className="h-3.5 w-3.5 text-emerald-500" />
                        {plan.maxDynamicQrs === null
                          ? 'Unlimited Dynamic QRs'
                          : `${plan.maxDynamicQrs} Dynamic QRs`}
                      </li>
                      <li className="flex items-center gap-1.5">
                        <Check className="h-3.5 w-3.5 text-emerald-500" />
                        {plan.analyticsEnabled ? 'Full Scan Analytics' : 'Basic Counts'}
                      </li>
                      <li className="flex items-center gap-1.5">
                        <Check className="h-3.5 w-3.5 text-emerald-500" />
                        Edit all Static QRs while active
                      </li>
                    </ul>
                  </div>

                  <button
                    type="button"
                    disabled={processingKey !== null}
                    onClick={() =>
                      handleCheckout(plan.id, { purpose: 'SUBSCRIPTION', planId: plan.id })
                    }
                    className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-3 py-2 text-xs font-semibold text-white transition hover:bg-indigo-600 disabled:opacity-60 dark:bg-indigo-600 dark:hover:bg-indigo-500"
                  >
                    {processingKey === plan.id ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : null}
                    Choose {plan.name}
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
