import React, { useState } from 'react';
import {
  Ticket as TicketIcon,
  Calendar,
  MapPin,
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  ArrowRightLeft,
  Gift,
  Tag,
  Sparkles,
  Loader2,
} from 'lucide-react';
import { useI18nStore } from '../../lib/i18n/useI18n';
import { useEventStore, type TicketTier, type TicketItem } from '../../stores/eventStore';
import { useAuthStore } from '../../stores/authStore';
import { notifyToast } from '../../stores/toastStore';
import { DynamicQrCode } from '../qr/DynamicQrCode';

const tierHeaderStyles: Record<TicketTier, string> = {
  General: 'from-zinc-800/90 via-zinc-900 to-zinc-950 border-white/10',
  VIP: 'from-emerald-950/80 via-zinc-900 to-zinc-950 border-emerald-500/30',
  Backstage: 'from-violet-950/80 via-zinc-900 to-zinc-950 border-violet-500/30',
};

export const AttendeeView: React.FC = () => {
  const { t } = useI18nStore();
  const { user } = useAuthStore();
  const {
    eventTitle,
    venueName,
    eventDate,
    ticketPrice,
    ticketsAvailable,
    userTickets,
    isHydrating,
    hasHydratedLive,
    purchaseTickets,
    resellTicket,
    redeemVoucher,
  } = useEventStore();

  const [activeSubTab, setActiveSubTab] = useState<'catalog' | 'tickets'>('catalog');
  const [selectedTier, setSelectedTier] = useState<TicketTier>('General');
  const [quantity] = useState<number>(1);
  const [buyerName, setBuyerName] = useState<string>(user?.name || 'Alex Rivera');
  const [buyerDni, setBuyerDni] = useState<string>(user?.dni || '74839201');
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Resale modal state
  const [resellingTicket, setResellingTicket] = useState<TicketItem | null>(null);
  const [resalePrice, setResalePrice] = useState<number>(55);
  const [newOwnerId, setNewOwnerId] = useState<string>('usr_buyer_99');
  const [newNationalId, setNewNationalId] = useState<string>('88776655');
  const [resaleValidationError, setResaleValidationError] = useState<string | null>(null);
  const [isReselling, setIsReselling] = useState<boolean>(false);

  // Voucher redeem state
  const [redeemingVoucherId, setRedeemingVoucherId] = useState<string | null>(null);

  const baseGeneralPrice = hasHydratedLive ? ticketPrice : 50;
  const tiers: { id: TicketTier; badge: string; name: string; price: number; desc: string; borderClass: string }[] = [
    {
      id: 'General',
      badge: t.attendee.tierGeneral,
      name: t.attendee.tierGeneralName,
      price: baseGeneralPrice,
      desc: t.attendee.tierGeneralDesc,
      borderClass: 'border-white/10 bg-zinc-900/50',
    },
    {
      id: 'VIP',
      badge: t.attendee.tierVip,
      name: t.attendee.tierVipName,
      price: Math.max(120, Math.round(baseGeneralPrice * 1.5)),
      desc: t.attendee.tierVipDesc,
      borderClass: 'border-emerald-500/30 bg-emerald-950/15',
    },
    {
      id: 'Backstage',
      badge: t.attendee.tierBackstage,
      name: t.attendee.tierBackstageName,
      price: Math.max(250, Math.round(baseGeneralPrice * 2.5)),
      desc: t.attendee.tierBackstageDesc,
      borderClass: 'border-violet-500/30 bg-violet-950/15',
    },
  ];

  const selectedTierObj = tiers.find((tr) => tr.id === selectedTier) || tiers[0];

  const handlePurchase = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (buyerDni.trim().length < 6) {
      setFormError(t.attendee.dniValidationError);
      return;
    }

    setIsProcessing(true);
    const result = await purchaseTickets(selectedTier, quantity, buyerName.trim(), buyerDni.trim());
    setIsProcessing(false);

    if (result.success) {
      notifyToast({
        variant: 'success',
        title: t.attendee.purchaseSuccessTitle,
        description: result.transactionId ? `Txn: ${result.transactionId}` : t.attendee.purchaseSuccessMsg,
      });
      setActiveSubTab('tickets');
    } else {
      const msg = result.error || t.attendee.purchaseErrorMsg;
      setFormError(msg);
      notifyToast({
        variant: 'error',
        title: t.common.error,
        description: msg,
      });
    }
  };

  const handleOpenResale = (ticket: TicketItem) => {
    setResellingTicket(ticket);
    setResaleValidationError(null);
    setResalePrice(Math.round(ticket.price * 1.05));
  };

  const handleConfirmResale = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resellingTicket) return;

    const maxAllowed = Math.round(resellingTicket.price * 1.1);
    if (
      newOwnerId.trim().length < 3 ||
      newNationalId.trim().length < 6 ||
      resalePrice <= 0 ||
      resalePrice > maxAllowed
    ) {
      setResaleValidationError(t.attendee.resaleValidationError);
      return;
    }

    setIsReselling(true);
    const result = await resellTicket(
      resellingTicket.id,
      newOwnerId.trim(),
      newNationalId.trim(),
      resalePrice
    );
    setIsReselling(false);

    if (result.success) {
      const newTicketNote = result.newTicketId
        ? `${t.attendee.resaleNewTicket}: ${result.newTicketId}`
        : `Txn: ${result.transactionId}`;
      notifyToast({
        variant: 'success',
        title: t.attendee.resaleSuccess,
        description: newTicketNote,
      });
      setResellingTicket(null);
    } else {
      setResaleValidationError(result.error || 'Transfer rejected');
      notifyToast({
        variant: 'error',
        title: t.common.error,
        description: result.error || 'Atomic resale rejected',
      });
    }
  };

  const handleRedeemVoucher = async (ticketId: string, voucherId: string) => {
    setRedeemingVoucherId(voucherId);
    const res = await redeemVoucher(ticketId, voucherId);
    setRedeemingVoucherId(null);
    if (res.success) {
      notifyToast({
        variant: 'success',
        title: t.attendee.voucherRedeemed,
        description: `Voucher ${voucherId.slice(0, 12)}`,
      });
    } else {
      notifyToast({
        variant: 'error',
        title: t.common.error,
        description: res.error,
      });
    }
  };

  const getVoucherLabel = (type: string) => {
    if (type === 'MERCH_DISCOUNT') return t.attendee.voucherMerch;
    if (type === 'SNACK_PASS') return t.attendee.voucherSnack;
    return t.attendee.voucherDrink;
  };

  return (
    <div className="space-y-6">
      {/* Subnavigation Pills (44px mobile touch targets) */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
        <div className="inline-flex p-1 rounded-xl bg-white/[0.03] border border-white/10 w-full sm:w-auto">
          <button
            type="button"
            onClick={() => setActiveSubTab('catalog')}
            className={`flex-1 sm:flex-initial min-h-[44px] px-4 py-2 rounded-lg text-xs font-semibold transition-all ${
              activeSubTab === 'catalog'
                ? 'bg-zinc-100 text-zinc-950 shadow-sm'
                : 'text-zinc-400 hover:text-zinc-100'
            }`}
          >
            {t.attendee.catalogTitle}
          </button>
          <button
            type="button"
            onClick={() => setActiveSubTab('tickets')}
            className={`flex-1 sm:flex-initial min-h-[44px] flex items-center justify-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition-all ${
              activeSubTab === 'tickets'
                ? 'bg-zinc-100 text-zinc-950 shadow-sm'
                : 'text-zinc-400 hover:text-zinc-100'
            }`}
          >
            <span>{t.attendee.myTicketsTitle}</span>
            <span
              className={`px-1.5 py-0.5 rounded-full text-[10px] font-mono tabular-nums ${
                activeSubTab === 'tickets'
                  ? 'bg-zinc-950 text-emerald-400'
                  : 'bg-emerald-500/15 text-emerald-400'
              }`}
            >
              {userTickets.length}
            </span>
          </button>
        </div>
      </div>

      {/* TAB 1: Marketplace & OCC Purchase */}
      {activeSubTab === 'catalog' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-8 space-y-6 min-w-0">
            {/* Hero Banner */}
            <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-emerald-950/50 via-zinc-900/90 to-zinc-950 border border-white/10 p-6 backdrop-blur-xl">
              <div className="absolute -top-12 -right-12 w-48 h-48 rounded-full bg-emerald-500/10 blur-3xl pointer-events-none" />
              <div className="relative z-10 space-y-3">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-mono font-semibold bg-emerald-500/10 text-emerald-300 border border-emerald-500/25">
                  <Sparkles className="w-3 h-3" />
                  {t.attendee.officialEventBadge}
                </span>
                <h2 className="text-xl sm:text-2xl font-bold text-white tracking-tight">
                  {eventTitle}
                </h2>
                <p className="text-xs text-zinc-400 max-w-2xl">
                  {t.attendee.catalogSubtitle}
                </p>
                <div className="flex flex-wrap items-center gap-4 text-xs text-zinc-300 pt-1">
                  <span className="flex items-center gap-1.5">
                    <Calendar className="w-4 h-4 text-emerald-400" />
                    {eventDate}
                  </span>
                  <span className="flex items-center gap-1.5">
                    <MapPin className="w-4 h-4 text-emerald-400" />
                    {venueName}
                  </span>
                </div>
              </div>
            </div>

            {/* Tier Cards (Skeletons when hydrating) */}
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-400 mb-3">
                {t.attendee.selectPackage}
              </h3>

              {isHydrating && !hasHydratedLive ? (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {[1, 2, 3].map((idx) => (
                    <div
                      key={idx}
                      className="h-44 rounded-xl bg-white/[0.03] border border-white/10 animate-pulse p-4 space-y-3"
                    >
                      <div className="h-3 w-16 bg-white/10 rounded" />
                      <div className="h-6 w-24 bg-white/10 rounded" />
                      <div className="h-3 w-full bg-white/5 rounded" />
                    </div>
                  ))}
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {tiers.map((tier) => {
                    const isSelected = selectedTier === tier.id;
                    const available = ticketsAvailable[tier.id];
                    return (
                      <button
                        type="button"
                        key={tier.id}
                        onClick={() => setSelectedTier(tier.id)}
                        className={`text-left rounded-xl p-4 border transition-all duration-150 relative min-h-[44px] ${tier.borderClass} ${
                          isSelected
                            ? 'ring-2 ring-emerald-400 border-transparent bg-white/[0.06]'
                            : 'hover:border-white/25 hover:bg-white/[0.04]'
                        }`}
                      >
                        {isSelected && (
                          <span className="absolute top-3 right-3 w-5 h-5 rounded-full bg-emerald-500 flex items-center justify-center text-zinc-950">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                          </span>
                        )}
                        <span className="text-[10px] font-mono uppercase tracking-wider text-emerald-400 font-semibold">
                          {tier.badge}
                        </span>
                        <p className="font-semibold text-sm text-white mt-1">{tier.name}</p>
                        <p className="text-2xl font-bold text-zinc-100 mt-2 tabular-nums">
                          ${tier.price} <span className="text-xs text-zinc-400 font-normal">USD</span>
                        </p>
                        <p className="text-[11px] text-zinc-400 mt-2 leading-relaxed line-clamp-2">
                          {tier.desc}
                        </p>
                        <div className="mt-3 pt-2.5 border-t border-white/10 flex items-center justify-between text-[11px]">
                          <span className="text-zinc-400">{t.attendee.remainingTickets}</span>
                          <span className="font-mono font-semibold text-emerald-400 tabular-nums">
                            {available}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Checkout Form */}
          <div className="lg:col-span-4 bg-white/[0.03] border border-white/10 rounded-2xl p-5 sm:p-6 backdrop-blur-xl h-fit">
            <h3 className="text-sm font-semibold text-white flex items-center gap-2 mb-4">
              <ShieldCheck className="w-4 h-4 text-emerald-400" />
              <span>{t.attendee.buyerInfo}</span>
            </h3>

            <form onSubmit={handlePurchase} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                  {t.attendee.buyerName}
                </label>
                <input
                  type="text"
                  required
                  value={buyerName}
                  onChange={(e) => setBuyerName(e.target.value)}
                  className="w-full min-h-[44px] bg-zinc-950/80 border border-white/10 rounded-xl px-3.5 py-2 text-xs text-white focus:outline-none focus:border-emerald-500 transition-colors"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                  {t.attendee.buyerDni}
                </label>
                <input
                  type="text"
                  required
                  value={buyerDni}
                  onChange={(e) => setBuyerDni(e.target.value)}
                  placeholder={t.attendee.dniPlaceholder}
                  className="w-full min-h-[44px] bg-zinc-950/80 border border-white/10 rounded-xl px-3.5 py-2 text-xs text-white font-mono focus:outline-none focus:border-emerald-500 transition-colors"
                />
              </div>

              <div className="bg-black/30 p-3.5 rounded-xl border border-white/10 space-y-2 text-xs">
                <div className="flex justify-between text-zinc-400">
                  <span>{selectedTierObj.name} × {quantity}</span>
                  <span className="font-mono tabular-nums">${selectedTierObj.price * quantity} USD</span>
                </div>
                <div className="border-t border-white/10 pt-2 flex justify-between font-semibold text-white text-sm">
                  <span>Total</span>
                  <span className="text-emerald-400 font-mono tabular-nums">
                    ${selectedTierObj.price * quantity} USD
                  </span>
                </div>
              </div>

              {formError && (
                <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{formError}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={isProcessing || ticketsAvailable[selectedTier] < 1}
                className="w-full min-h-[44px] py-3 px-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-semibold text-xs shadow-lg shadow-emerald-950/40 transition-all flex items-center justify-center gap-2 disabled:opacity-40"
              >
                {isProcessing ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>{t.attendee.buying}</span>
                  </>
                ) : (
                  <>
                    <TicketIcon className="w-4 h-4" />
                    <span>{t.attendee.buyButton}</span>
                  </>
                )}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* TAB 2: Apple Wallet Pass Cards */}
      {activeSubTab === 'tickets' && (
        <div>
          {isHydrating && userTickets.length === 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {[1, 2].map((idx) => (
                <div
                  key={idx}
                  className="h-96 rounded-2xl bg-white/[0.03] border border-white/10 animate-pulse p-5 space-y-4"
                >
                  <div className="h-4 w-1/2 bg-white/10 rounded" />
                  <div className="h-48 w-full bg-white/5 rounded-xl" />
                  <div className="h-10 w-full bg-white/10 rounded-xl" />
                </div>
              ))}
            </div>
          ) : userTickets.length === 0 ? (
            <div className="text-center py-16 bg-white/[0.02] border border-white/10 rounded-2xl p-8 max-w-lg mx-auto">
              <div className="w-12 h-12 rounded-2xl bg-white/5 border border-white/10 flex items-center justify-center mx-auto mb-4">
                <TicketIcon className="w-6 h-6 text-zinc-400" />
              </div>
              <p className="text-sm font-semibold text-zinc-100">
                {t.attendee.noTickets}
              </p>
              <p className="text-xs text-zinc-400 mt-1.5 leading-relaxed">
                {t.attendee.noTicketsDesc}
              </p>
              <button
                type="button"
                onClick={() => setActiveSubTab('catalog')}
                className="mt-5 min-h-[44px] px-5 py-2.5 rounded-xl bg-zinc-100 hover:bg-white text-zinc-950 text-xs font-semibold transition-all"
              >
                {t.attendee.goToCatalog}
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {userTickets.map((ticket) => {
                const isVoucherRedeemable = ticket.voucher && ticket.voucher.status === 'ISSUED';
                const isTransferred = ticket.status === 'TRANSFERRED';
                return (
                  <article
                    key={ticket.id}
                    className={`rounded-2xl border overflow-hidden flex flex-col justify-between transition-all ${
                      isTransferred
                        ? 'bg-zinc-950/80 border-white/5 opacity-75'
                        : 'bg-zinc-900/60 border-white/10 backdrop-blur-xl shadow-2xl shadow-black/40'
                    }`}
                  >
                    {/* Apple Wallet Pass Header */}
                    <div className={`p-5 bg-gradient-to-br border-b border-dashed border-white/15 ${tierHeaderStyles[ticket.tier]}`}>
                      <div className="flex items-center justify-between gap-2 mb-3">
                        <span className="font-mono text-[11px] font-semibold text-zinc-200 bg-black/40 px-2.5 py-1 rounded-md border border-white/10 truncate max-w-[170px]">
                          {ticket.id}
                        </span>
                        <span
                          className={`text-[10px] font-mono px-2.5 py-1 rounded-full font-bold uppercase ${
                            ticket.status === 'VALID'
                              ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                              : ticket.status === 'USED'
                              ? 'bg-zinc-700/60 text-zinc-300 border border-white/10'
                              : ticket.status === 'TRANSFERRED'
                              ? 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
                              : 'bg-rose-500/15 text-rose-300 border border-rose-500/30'
                          }`}
                        >
                          {ticket.status}
                        </span>
                      </div>

                      <h4 className={`font-semibold text-white text-sm leading-snug ${isTransferred ? 'line-through text-zinc-400' : ''}`}>
                        {ticket.eventTitle}
                      </h4>
                      <div className="mt-2 flex items-center justify-between text-xs text-zinc-400">
                        <span className="truncate">ID: <strong className="font-mono text-zinc-200">{ticket.buyerDni}</strong></span>
                        <span className="font-mono text-emerald-400 font-semibold">{ticket.tier} • ${ticket.price}</span>
                      </div>
                    </div>

                    {/* Pass Body */}
                    <div className="p-5 space-y-4 flex-1 flex flex-col justify-between">
                      {ticket.status === 'VALID' ? (
                        <DynamicQrCode
                          ticketId={ticket.id}
                          qrToken={ticket.qrToken}
                          tier={ticket.tier}
                          expiresInSeconds={ticket.expiresInSeconds}
                        />
                      ) : (
                        <div className="bg-black/40 p-6 rounded-xl border border-white/10 text-center my-auto">
                          <p className="text-xs font-bold text-zinc-300 uppercase tracking-wide">
                            {ticket.status === 'USED'
                              ? t.attendee.ticketUsed
                              : t.attendee.ticketTransferred}
                          </p>
                          <p className="text-[11px] text-zinc-500 mt-1.5 leading-relaxed">
                            {ticket.status === 'USED'
                              ? t.attendee.ticketUsedDesc
                              : t.attendee.ticketTransferredDesc}
                          </p>
                        </div>
                      )}

                      {/* Internal Perk Voucher Card */}
                      {ticket.voucher && (
                        <div className="p-3.5 rounded-xl bg-black/40 border border-white/10 space-y-2.5 relative overflow-hidden">
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2 min-w-0">
                              <Gift className="w-4 h-4 text-violet-400 shrink-0" />
                              <span className="text-xs font-semibold text-zinc-100 truncate">
                                {t.attendee.voucherTitle}
                              </span>
                            </div>
                            <span
                              className={`text-[10px] font-mono px-2 py-0.5 rounded-full font-bold shrink-0 ${
                                ticket.voucher.status === 'ISSUED'
                                  ? 'bg-violet-500/20 text-violet-300 border border-violet-500/30'
                                  : 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                              }`}
                            >
                              {ticket.voucher.status === 'REDEEMED'
                                ? t.attendee.voucherRedeemedStamp
                                : ticket.voucher.status}
                            </span>
                          </div>

                          <div className="flex items-center gap-2 text-xs text-zinc-300 font-mono">
                            <Tag className="w-3.5 h-3.5 text-zinc-500 shrink-0" />
                            <span className="truncate">{getVoucherLabel(ticket.voucher.type)}</span>
                          </div>

                          {isVoucherRedeemable && !isTransferred && (
                            <button
                              type="button"
                              onClick={() => handleRedeemVoucher(ticket.id, ticket.voucher!.id)}
                              disabled={redeemingVoucherId === ticket.voucher.id}
                              className="w-full min-h-[44px] py-2 px-3 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-xs font-semibold transition-all disabled:opacity-50 flex items-center justify-center gap-1.5"
                            >
                              {redeemingVoucherId === ticket.voucher.id ? (
                                <>
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                  <span>{t.attendee.redeemingVoucher}</span>
                                </>
                              ) : (
                                <>
                                  <Gift className="w-3.5 h-3.5" />
                                  <span>{t.attendee.redeemVoucher}</span>
                                </>
                              )}
                            </button>
                          )}

                          {ticket.voucher.status === 'REDEEMED' && (
                            <div className="flex items-center justify-between text-[11px] font-mono text-emerald-400 pt-1 border-t border-white/10">
                              <span>✓ {t.attendee.voucherRedeemed}</span>
                              {ticket.voucher.redeemedAt && (
                                <span className="text-[10px] text-zinc-500">
                                  {new Date(ticket.voucher.redeemedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                </span>
                              )}
                            </div>
                          )}
                        </div>
                      )}

                      {/* Atomic Resale Trigger */}
                      {ticket.status === 'VALID' && (
                        <button
                          type="button"
                          onClick={() => handleOpenResale(ticket)}
                          className="w-full min-h-[44px] flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-zinc-200 text-xs font-medium transition-all"
                        >
                          <ArrowRightLeft className="w-3.5 h-3.5 text-amber-400" />
                          <span>{t.attendee.resellButton}</span>
                        </button>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Atomic Resale Modal */}
      {resellingTicket && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md">
          <form
            onSubmit={handleConfirmResale}
            className="bg-zinc-950 border border-white/15 rounded-2xl p-6 max-w-md w-full shadow-2xl space-y-4"
          >
            <div>
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <ArrowRightLeft className="w-4 h-4 text-emerald-400" />
                <span>{t.attendee.resaleTitle}</span>
              </h3>
              <p className="text-xs text-zinc-400 mt-1">
                {t.attendee.resaleSubtitle}
              </p>
            </div>

            <div className="bg-white/[0.03] p-3.5 rounded-xl border border-white/10 text-xs space-y-2">
              <div className="flex justify-between text-zinc-300 gap-2">
                <span>{t.attendee.ticketLabel}</span>
                <span className="font-mono text-emerald-400 font-semibold truncate">{resellingTicket.id}</span>
              </div>
              <div className="flex justify-between text-zinc-300">
                <span>{t.attendee.originalPrice}</span>
                <span className="font-mono">${resellingTicket.price} USD</span>
              </div>
              <div className="flex justify-between text-zinc-300">
                <span>{t.attendee.maxAllowedPrice} (110%)</span>
                <span className="text-amber-400 font-mono">${Math.round(resellingTicket.price * 1.1)} USD</span>
              </div>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1">
                  {t.attendee.newOwnerId}
                </label>
                <input
                  type="text"
                  required
                  value={newOwnerId}
                  onChange={(e) => setNewOwnerId(e.target.value)}
                  placeholder="usr_buyer_99"
                  className="w-full min-h-[44px] bg-black/50 border border-white/10 rounded-xl px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-emerald-500"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1">
                  {t.attendee.newNationalId}
                </label>
                <input
                  type="text"
                  required
                  value={newNationalId}
                  onChange={(e) => setNewNationalId(e.target.value)}
                  placeholder="88776655"
                  className="w-full min-h-[44px] bg-black/50 border border-white/10 rounded-xl px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-emerald-500"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1">
                  {t.attendee.resalePrice}
                </label>
                <input
                  type="number"
                  required
                  min={1}
                  max={Math.round(resellingTicket.price * 1.1)}
                  value={resalePrice}
                  onChange={(e) => setResalePrice(Number(e.target.value))}
                  className="w-full min-h-[44px] bg-black/50 border border-white/10 rounded-xl px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-emerald-500"
                />
              </div>
            </div>

            {resaleValidationError && (
              <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{resaleValidationError}</span>
              </div>
            )}

            <div className="flex gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setResellingTicket(null)}
                className="flex-1 min-h-[44px] py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-zinc-300 text-xs font-semibold transition-colors"
              >
                {t.common.cancel}
              </button>
              <button
                type="submit"
                disabled={isReselling}
                className="flex-1 min-h-[44px] py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-zinc-950 text-xs font-semibold transition-colors flex items-center justify-center gap-1.5 disabled:opacity-50"
              >
                {isReselling && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>{t.attendee.confirmResale}</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
