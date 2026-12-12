'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  Globe2,
  Laptop,
  Loader2,
  RefreshCw,
  Users,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { apiClient, ApiClientError } from '@/lib/api-client';
import type { QrAnalyticsDto, QrScanLogsResponse } from '@/types/api';

const PIE_COLORS = ['#4F46E5', '#10B981', '#F59E0B', '#64748B', '#EC4899'];

export function QrAnalyticsPanel({ qrId }: { qrId: string }) {
  const [range, setRange] = useState<'7d' | '30d' | '90d' | 'all'>('30d');
  const [granularity, setGranularity] = useState<'day' | 'week' | 'month'>('day');
  const [excludeBots, setExcludeBots] = useState(false);

  const [analytics, setAnalytics] = useState<QrAnalyticsDto | null>(null);
  const [scanLogs, setScanLogs] = useState<QrScanLogsResponse | null>(null);
  const [logsPage, setLogsPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const fetchAnalytics = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const params = new URLSearchParams({
        range,
        granularity,
        excludeBots: String(excludeBots),
      });
      const logParams = new URLSearchParams({
        page: String(logsPage),
        limit: '10',
        excludeBots: String(excludeBots),
      });

      const [aggData, logsData] = await Promise.all([
        apiClient.get<QrAnalyticsDto>(`/analytics/qr/${qrId}?${params.toString()}`),
        apiClient.get<QrScanLogsResponse>(`/analytics/qr/${qrId}/scans?${logParams.toString()}`),
      ]);
      setAnalytics(aggData);
      setScanLogs(logsData);
    } catch (err) {
      setErrorMsg(err instanceof ApiClientError ? err.message : 'Failed to load analytics');
    } finally {
      setLoading(false);
    }
  }, [qrId, range, granularity, excludeBots, logsPage]);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const params = new URLSearchParams({
          range,
          granularity,
          excludeBots: String(excludeBots),
        });
        const logParams = new URLSearchParams({
          page: String(logsPage),
          limit: '10',
          excludeBots: String(excludeBots),
        });

        const [aggData, logsData] = await Promise.all([
          apiClient.get<QrAnalyticsDto>(`/analytics/qr/${qrId}?${params.toString()}`),
          apiClient.get<QrScanLogsResponse>(`/analytics/qr/${qrId}/scans?${logParams.toString()}`),
        ]);
        if (active) {
          setAnalytics(aggData);
          setScanLogs(logsData);
          setErrorMsg(null);
        }
      } catch (err) {
        if (active) {
          setErrorMsg(err instanceof ApiClientError ? err.message : 'Failed to load analytics');
        }
      } finally {
        if (active) setLoading(false);
      }
    })();

    return () => {
      active = false;
    };
  }, [qrId, range, granularity, excludeBots, logsPage]);

  return (
    <section className="space-y-6">
      <div className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg font-bold text-slate-900">Scan Analytics</h2>
          <p className="text-xs text-slate-500">
            Real-time metrics, approximate unique visitors, devices, browsers, and locations
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            aria-label="Analytics time range"
            value={range}
            onChange={(e) => {
              setRange(e.target.value as '7d' | '30d' | '90d' | 'all');
              setLogsPage(1);
            }}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700"
          >
            <option value="7d">Last 7 Days</option>
            <option value="30d">Last 30 Days</option>
            <option value="90d">Last 90 Days</option>
            <option value="all">All Time</option>
          </select>

          <select
            aria-label="Chart granularity"
            value={granularity}
            onChange={(e) => setGranularity(e.target.value as 'day' | 'week' | 'month')}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700"
          >
            <option value="day">Daily</option>
            <option value="week">Weekly</option>
            <option value="month">Monthly</option>
          </select>

          <label className="inline-flex items-center gap-2 rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700">
            <input
              type="checkbox"
              checked={excludeBots}
              onChange={(e) => {
                setExcludeBots(e.target.checked);
                setLogsPage(1);
              }}
              className="h-3.5 w-3.5 rounded border-slate-300 text-indigo-600"
            />
            Exclude Bots
          </label>

          <button
            type="button"
            onClick={() => void fetchAnalytics()}
            title="Refresh analytics"
            className="rounded-xl border border-slate-200 p-2 text-slate-600 hover:bg-slate-50"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {errorMsg ? (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-700">
          {errorMsg}
        </div>
      ) : loading && !analytics ? (
        <div className="flex h-64 items-center justify-center rounded-2xl border border-slate-200 bg-white">
          <Loader2 className="h-6 w-6 animate-spin text-indigo-600" />
        </div>
      ) : analytics ? (
        <>
          {/* Summary Stats */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-2xl border border-slate-200 bg-white p-5">
              <div className="flex items-center justify-between text-xs font-semibold uppercase text-slate-500">
                <span>Period Scans</span>
                <Activity className="h-4 w-4 text-indigo-600" />
              </div>
              <p className="mt-2 text-2xl font-bold text-slate-900">
                {analytics.summary.periodScans.toLocaleString()}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                All-time: {analytics.summary.allTimeTotalScans.toLocaleString()}
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5">
              <div className="flex items-center justify-between text-xs font-semibold uppercase text-slate-500">
                <span>Unique Scans (Approx.)</span>
                <Users className="h-4 w-4 text-emerald-600" />
              </div>
              <p className="mt-2 text-2xl font-bold text-slate-900">
                {analytics.summary.approxUniqueScans.toLocaleString()}
              </p>
              <p className="mt-1 text-xs text-slate-500">Privacy-safe HMAC visitor estimate</p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5">
              <div className="flex items-center justify-between text-xs font-semibold uppercase text-slate-500">
                <span>Top Device</span>
                <Laptop className="h-4 w-4 text-indigo-600" />
              </div>
              <p className="mt-2 text-2xl font-bold capitalize text-slate-900">
                {analytics.summary.topDevice ?? '—'}
              </p>
              <p className="mt-1 text-xs text-slate-500">Primary scanning platform</p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5">
              <div className="flex items-center justify-between text-xs font-semibold uppercase text-slate-500">
                <span>Top Country</span>
                <Globe2 className="h-4 w-4 text-emerald-600" />
              </div>
              <p className="mt-2 truncate text-2xl font-bold text-slate-900">
                {analytics.summary.topCountry ?? '—'}
              </p>
              <p className="mt-1 text-xs text-slate-500">Approximate IP geolocation</p>
            </div>
          </div>

          {/* Scans Over Time */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5">
            <h3 className="text-base font-bold text-slate-900">Scans Over Time</h3>
            <div className="mt-4 h-72 w-full">
              {analytics.timeSeries.length > 0 ? (
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={analytics.timeSeries}>
                    <defs>
                      <linearGradient id="qrScansArea" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#4F46E5" stopOpacity={0.25} />
                        <stop offset="95%" stopColor="#4F46E5" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                    <XAxis
                      dataKey="bucket"
                      tick={{ fontSize: 11, fill: '#64748B' }}
                      tickLine={false}
                      axisLine={false}
                    />
                    <YAxis
                      allowDecimals={false}
                      tick={{ fontSize: 11, fill: '#64748B' }}
                      tickLine={false}
                      axisLine={false}
                    />
                    <Tooltip
                      contentStyle={{ borderRadius: 12, borderColor: '#E2E8F0', fontSize: 12 }}
                    />
                    <Area
                      type="monotone"
                      dataKey="scans"
                      name="Total Scans"
                      stroke="#4F46E5"
                      strokeWidth={2}
                      fill="url(#qrScansArea)"
                    />
                    <Area
                      type="monotone"
                      dataKey="uniqueScans"
                      name="Approx. Unique"
                      stroke="#10B981"
                      strokeWidth={2}
                      fillOpacity={0}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              ) : (
                <div className="flex h-full items-center justify-center rounded-xl border border-dashed border-slate-200 text-sm text-slate-500">
                  No scans recorded in the selected date range.
                </div>
              )}
            </div>
          </div>

          {/* Devices & Browsers */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <div className="rounded-2xl border border-slate-200 bg-white p-5">
              <h3 className="text-base font-bold text-slate-900">Device Types</h3>
              <div className="mt-4 h-64 w-full">
                {analytics.devices.length > 0 ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={analytics.devices}
                        dataKey="count"
                        nameKey="name"
                        innerRadius={55}
                        outerRadius={85}
                        paddingAngle={3}
                      >
                        {analytics.devices.map((entry, idx) => (
                          <Cell
                            key={entry.name}
                            fill={PIE_COLORS[idx % PIE_COLORS.length]}
                          />
                        ))}
                      </Pie>
                      <Tooltip />
                    </PieChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="flex h-full items-center justify-center text-sm text-slate-500">
                    No device data yet.
                  </div>
                )}
              </div>
              <div className="mt-2 flex flex-wrap gap-3">
                {analytics.devices.map((d, idx) => (
                  <span
                    key={d.name}
                    className="inline-flex items-center gap-1.5 text-xs font-medium capitalize text-slate-700"
                  >
                    <span
                      className="h-2.5 w-2.5 rounded-full"
                      style={{ backgroundColor: PIE_COLORS[idx % PIE_COLORS.length] }}
                    />
                    {d.name}: {d.count} ({d.percentage}%)
                  </span>
                ))}
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5">
              <h3 className="text-base font-bold text-slate-900">Browsers</h3>
              <div className="mt-4 h-64 w-full">
                {analytics.browsers.length > 0 ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={analytics.browsers} layout="vertical" margin={{ left: 16 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" horizontal={false} />
                      <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11 }} />
                      <YAxis
                        type="category"
                        dataKey="name"
                        width={100}
                        tick={{ fontSize: 11, fill: '#334155' }}
                      />
                      <Tooltip />
                      <Bar dataKey="count" name="Scans" fill="#4F46E5" radius={[0, 6, 6, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="flex h-full items-center justify-center text-sm text-slate-500">
                    No browser data yet.
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Geographic Breakdown */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5">
            <h3 className="text-base font-bold text-slate-900">Approximate Locations</h3>
            <p className="text-xs text-slate-500">
              Country and city breakdown (local loopback scans resolve as Unknown)
            </p>
            <div className="mt-4 overflow-x-auto">
              {analytics.locations.length > 0 ? (
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 text-xs uppercase text-slate-500">
                      <th className="py-2 pr-4">Country</th>
                      <th className="py-2 pr-4">City</th>
                      <th className="py-2 text-right">Scans</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {analytics.locations.map((loc, idx) => (
                      <tr key={`${loc.countryName}-${loc.city}-${idx}`}>
                        <td className="py-2.5 pr-4 font-medium text-slate-800">
                          {loc.countryName}
                        </td>
                        <td className="py-2.5 pr-4 text-slate-600">{loc.city}</td>
                        <td className="py-2.5 text-right font-mono font-semibold text-slate-900">
                          {loc.count}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <p className="py-6 text-center text-sm text-slate-500">No location logs yet.</p>
              )}
            </div>
          </div>

          {/* Scan History Log */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5">
            <h3 className="text-base font-bold text-slate-900">Scan History</h3>
            <div className="mt-4 overflow-x-auto">
              {scanLogs && scanLogs.items.length > 0 ? (
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 uppercase text-slate-500">
                      <th className="py-2.5 pr-4">Time</th>
                      <th className="py-2.5 pr-4">Device / OS</th>
                      <th className="py-2.5 pr-4">Browser</th>
                      <th className="py-2.5 pr-4">Location</th>
                      <th className="py-2.5">Target Served</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {scanLogs.items.map((log) => (
                      <tr key={log.id}>
                        <td className="whitespace-nowrap py-2.5 pr-4 text-slate-700">
                          {new Date(log.scannedAt).toLocaleString()}
                        </td>
                        <td className="py-2.5 pr-4 capitalize text-slate-700">
                          {log.deviceType}
                          {log.osName ? ` • ${log.osName}` : ''}
                        </td>
                        <td className="py-2.5 pr-4 text-slate-700">
                          {log.browserName ?? 'Unknown'}
                        </td>
                        <td className="py-2.5 pr-4 text-slate-600">
                          {log.city}, {log.countryName}
                        </td>
                        <td className="max-w-[240px] truncate py-2.5 font-mono text-slate-500">
                          {log.destinationUrlSnapshot}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <p className="py-6 text-center text-sm text-slate-500">No scan history yet.</p>
              )}
            </div>

            {scanLogs && scanLogs.pagination.totalPages > 1 ? (
              <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-xs text-slate-600">
                <span>
                  Page {scanLogs.pagination.page} of {scanLogs.pagination.totalPages}
                </span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={logsPage <= 1}
                    onClick={() => setLogsPage((p) => p - 1)}
                    className="rounded-lg border border-slate-200 px-3 py-1 font-semibold disabled:opacity-40"
                  >
                    Previous
                  </button>
                  <button
                    type="button"
                    disabled={logsPage >= scanLogs.pagination.totalPages}
                    onClick={() => setLogsPage((p) => p + 1)}
                    className="rounded-lg border border-slate-200 px-3 py-1 font-semibold disabled:opacity-40"
                  >
                    Next
                  </button>
                </div>
              </div>
            ) : null}
          </div>
        </>
      ) : null}
    </section>
  );
}
