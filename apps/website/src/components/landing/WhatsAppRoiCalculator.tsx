'use client';

import { Sparkles, TrendingUp } from 'lucide-react';
import { useId, useState } from 'react';
import { formatCurrency, formatNumber } from '../../lib/utils';
import { Badge } from '../ui/Badge';

export function WhatsAppRoiCalculator() {
  const uid = useId();
  const [monthlyVolume, setMonthlyVolume] = useState<number>(250000);
  const [engagementRate, setEngagementRate] = useState<number>(45);
  const [templateFee, setTemplateFee] = useState<number>(0.055);

  const traditionalCost = monthlyVolume * templateFee;
  const freeSessionMessages = monthlyVolume * (engagementRate / 100);
  const remainingPaidMessages = monthlyVolume - freeSessionMessages;
  const conveyCost = remainingPaidMessages * templateFee;
  const monthlySavings = traditionalCost - conveyCost;
  const annualSavings = monthlySavings * 12;
  const savingsPercent = Math.round((monthlySavings / traditionalCost) * 100);

  return (
    <section className="py-16 sm:py-20 bg-[#080c14] border-t border-b border-slate-800/80">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8 sm:space-y-10">
        <div className="text-center space-y-3 max-w-3xl mx-auto">
          <Badge variant="primary" size="md">
            <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
            <span>WhatsApp Session Model</span>
          </Badge>
          <h2 className="text-2xl sm:text-4xl font-extrabold text-white font-display tracking-tight">
            Cut WhatsApp Template Costs Inside Active 24h Windows
          </h2>
          <p className="text-xs sm:text-base text-slate-400">
            Opt-in session conversion converts eligible templates to plain text during an active 24h inbound service
            window. Modeled estimate only—verify exact fees with your WhatsApp provider.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 sm:gap-8 rounded-2xl border border-slate-800 bg-[#0a0f1c] p-4 sm:p-8 shadow-2xl glass-panel">
          <div className="lg:col-span-6 space-y-5 sm:space-y-6">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-400 font-mono">
                Assumptions
              </span>
              <Badge variant="outline" size="sm">
                Illustrative
              </Badge>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <label htmlFor={`${uid}-volume`} className="font-medium text-slate-300">
                  Monthly WhatsApp Dispatches
                </label>
                <span className="font-mono font-bold text-sky-400 text-xs sm:text-sm">
                  {formatNumber(monthlyVolume)} msgs/mo
                </span>
              </div>
              <input
                id={`${uid}-volume`}
                type="range"
                min="10000"
                max="2000000"
                step="10000"
                value={monthlyVolume}
                onChange={(e) => setMonthlyVolume(Number(e.target.value))}
                className="w-full h-2.5 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-sky-500"
              />
              <div className="flex justify-between text-[10px] text-slate-500 font-mono">
                <span>10k</span>
                <span>500k</span>
                <span>1M</span>
                <span>2M</span>
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <label htmlFor={`${uid}-share`} className="font-medium text-slate-300">
                  Eligible Active-Session Share
                </label>
                <span className="font-mono font-bold text-emerald-400 text-xs sm:text-sm">
                  {engagementRate}% in 24h
                </span>
              </div>
              <input
                id={`${uid}-share`}
                type="range"
                min="5"
                max="90"
                step="5"
                value={engagementRate}
                onChange={(e) => setEngagementRate(Number(e.target.value))}
                className="w-full h-2.5 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-emerald-500"
              />
              <div className="flex justify-between text-[10px] text-slate-500 font-mono">
                <span>5%</span>
                <span>45%</span>
                <span>90%</span>
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <label htmlFor={`${uid}-fee`} className="font-medium text-slate-300">
                  Assumed Template Fee
                </label>
                <span className="font-mono font-bold text-purple-400 text-xs sm:text-sm">
                  ${templateFee.toFixed(3)}/msg
                </span>
              </div>
              <input
                id={`${uid}-fee`}
                type="range"
                min="0.03"
                max="0.09"
                step="0.005"
                value={templateFee}
                onChange={(e) => setTemplateFee(Number(e.target.value))}
                className="w-full h-2.5 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-purple-500"
              />
              <div className="flex justify-between text-[10px] text-slate-500 font-mono">
                <span>$0.030</span>
                <span>$0.055</span>
                <span>$0.090</span>
              </div>
            </div>
          </div>

          <div className="lg:col-span-6 rounded-xl border border-slate-800 bg-[#070b12] p-4 sm:p-6 flex flex-col justify-between space-y-5 shadow-inner">
            <div className="space-y-4">
              <div className="text-xs font-semibold uppercase tracking-wider text-slate-400 font-mono">
                Modeled Difference
              </div>

              <div className="p-4 rounded-xl bg-gradient-to-r from-emerald-500/10 via-sky-500/10 to-transparent border border-emerald-500/30 space-y-1">
                <div className="text-xs text-emerald-400 font-semibold font-mono flex items-center gap-1.5">
                  <TrendingUp className="w-4 h-4" aria-hidden="true" />
                  <span>Annualized Fee Difference</span>
                </div>
                <div className="text-2xl sm:text-4xl font-extrabold text-white font-mono truncate">
                  {formatCurrency(annualSavings)}
                  <span className="text-xs sm:text-sm font-normal text-slate-400 font-sans ml-2">/ year</span>
                </div>
                <div className="text-xs text-slate-300 pt-1">
                  <strong className="text-emerald-300">{formatCurrency(monthlySavings)}/mo</strong> ({savingsPercent}%
                  fewer billed templates under these assumptions).
                </div>
              </div>

              <div className="space-y-3 pt-1">
                <div className="space-y-1">
                  <div className="flex justify-between text-xs gap-2">
                    <span className="text-slate-400 truncate">Without session conversion:</span>
                    <span className="font-mono text-rose-400 font-bold shrink-0">
                      {formatCurrency(traditionalCost)}/mo
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
                    <div className="h-full bg-rose-500 w-full rounded-full" />
                  </div>
                </div>

                <div className="space-y-1">
                  <div className="flex justify-between text-xs gap-2">
                    <span className="text-slate-400 truncate">With session conversion:</span>
                    <span className="font-mono text-emerald-400 font-bold shrink-0">
                      {formatCurrency(conveyCost)}/mo
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-emerald-500 to-sky-400 rounded-full transition-all duration-300"
                      style={{ width: `${Math.max(100 - savingsPercent, 8)}%` }}
                    />
                  </div>
                </div>
              </div>
            </div>

            <div className="p-3 rounded-lg bg-slate-900/60 border border-slate-800 text-[11px] sm:text-xs text-slate-400 leading-relaxed">
              Requires <code className="text-slate-200">sessionOptimization.enabled</code>, a tracked inbound reply
              within 24h, and available template body text. Excludes provider surcharges.
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
