import React, { useState } from 'react';
import {
  Ticket as TicketIcon,
  Calendar,
  MapPin,
  ShieldCheck,
  CheckCircle2,
  Sparkles,
  ArrowRightLeft,
  Info,
} from 'lucide-react';
import { useI18nStore } from '../../lib/i18n/useI18n';
import { useEventStore, type TicketTier, type TicketItem } from '../../stores/eventStore';
import { useAuthStore } from '../../stores/authStore';
import { DynamicQrCode } from '../qr/DynamicQrCode';

export const AttendeeView: React.FC = () => {
  const { t } = useI18nStore();
  const { user } = useAuthStore();
  const {
    eventTitle,
    venueName,
    eventDate,
    ticketsAvailable,
    userTickets,
    purchaseTickets,
    listTicketForResale,
  } = useEventStore();

  const [activeSubTab, setActiveSubTab] = useState<'catalog' | 'tickets'>('catalog');
  const [selectedTier, setSelectedTier] = useState<TicketTier>('General');
  const [quantity, setQuantity] = useState<number>(1);
  const [buyerName, setBuyerName] = useState<string>(user?.name || 'Carlos Mendoza');
  const [buyerDni, setBuyerDni] = useState<string>(user?.dni || '72849102');
  const [voucherCode, setVoucherCode] = useState<string>('CONVENIO-USIL-2026');
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [purchaseSuccess, setPurchaseSuccess] = useState<boolean>(false);

  // Resale modal state
  const [resellingTicket, setResellingTicket] = useState<TicketItem | null>(null);
  const [resalePrice, setResalePrice] = useState<number>(55);
  const [resaleSuccessNotice, setResaleSuccessNotice] = useState<string | null>(null);

  const tiers: { id: TicketTier; name: string; price: number; desc: string; color: string }[] = [
    {
      id: 'General',
      name: t.attendee.tierGeneral,
      price: 50,
      desc: 'Acceso a pista general, zonas de comida y escenarios principales.',
      color: 'border-slate-700 bg-slate-900/60',
    },
    {
      id: 'VIP',
      name: t.attendee.tierVip,
      price: 120,
      desc: 'Plataforma elevada, barra libre, baños preferentes y fast-track.',
      color: 'border-emerald-500/50 bg-emerald-950/20',
    },
    {
      id: 'Backstage',
      name: t.attendee.tierBackstage,
      price: 250,
      desc: 'Pase exclusivo tras bambalinas, photo opportunity con artistas y catering.',
      color: 'border-purple-500/50 bg-purple-950/20',
    },
  ];

  const handlePurchase = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!buyerName || !buyerDni) return;

    setIsProcessing(true);
    setPurchaseSuccess(false);

    const result = await purchaseTickets(selectedTier, quantity, buyerName, buyerDni, voucherCode);

    setIsProcessing(false);
    if (result.success) {
      setPurchaseSuccess(true);
      setTimeout(() => {
        setPurchaseSuccess(false);
        setActiveSubTab('tickets');
      }, 1500);
    }
  };

  const handleOpenResale = (ticket: TicketItem) => {
    setResellingTicket(ticket);
    setResalePrice(Math.round(ticket.price * 1.05)); // max 110%
  };

  const handleConfirmResale = () => {
    if (!resellingTicket) return;
    listTicketForResale(resellingTicket.id, resalePrice);
    setResaleSuccessNotice(t.attendee.resaleSuccess);
    setResellingTicket(null);
    setTimeout(() => setResaleSuccessNotice(null), 4000);
  };

  return (
    <div className="space-y-6">
      {/* Subnavigation Bar */}
      <div className="flex items-center justify-between border-b border-slate-800 pb-3">
        <div className="flex space-x-2">
          <button
            onClick={() => setActiveSubTab('catalog')}
            className={`px-4 py-2 rounded-xl text-xs font-semibold transition-all ${
              activeSubTab === 'catalog'
                ? 'bg-emerald-600 text-white shadow-lg shadow-emerald-600/20'
                : 'bg-slate-900 text-slate-300 hover:text-white border border-slate-800'
            }`}
          >
            🛒 {t.attendee.catalogTitle}
          </button>
          <button
            onClick={() => setActiveSubTab('tickets')}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition-all ${
              activeSubTab === 'tickets'
                ? 'bg-emerald-600 text-white shadow-lg shadow-emerald-600/20'
                : 'bg-slate-900 text-slate-300 hover:text-white border border-slate-800'
            }`}
          >
            <span>🎫 {t.attendee.myTicketsTitle}</span>
            <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-emerald-500/30 text-emerald-300 font-mono">
              {userTickets.length}
            </span>
          </button>
        </div>
      </div>

      {/* Success Notification Banner */}
      {resaleSuccessNotice && (
        <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-xs flex items-center gap-2 animate-in fade-in">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{resaleSuccessNotice}</span>
        </div>
      )}

      {/* TAB 1: Catalog & Purchase */}
      {activeSubTab === 'catalog' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Left Column: Event Card & Tier Selection */}
          <div className="lg:col-span-2 space-y-6">
            {/* Event Hero Banner */}
            <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-emerald-950 via-slate-900 to-slate-900 border border-emerald-500/30 p-6 shadow-xl">
              <div className="absolute top-0 right-0 -mr-8 -mt-8 w-44 h-44 rounded-full bg-emerald-500/10 blur-3xl" />
              <div className="relative z-10">
                <span className="px-3 py-1 rounded-full text-[10px] font-mono font-semibold bg-emerald-500/20 text-emerald-300 border border-emerald-500/40">
                  EVENTO OFICIAL TICS316
                </span>
                <h2 className="text-xl sm:text-2xl font-black text-white mt-2 tracking-tight">
                  {eventTitle}
                </h2>
                <div className="flex flex-wrap items-center gap-4 text-xs text-slate-300 mt-3">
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

            {/* Tier Selector Cards */}
            <div>
              <h3 className="text-sm font-bold text-white mb-3">
                {t.attendee.selectPackage}
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {tiers.map((tier) => {
                  const isSelected = selectedTier === tier.id;
                  const available = ticketsAvailable[tier.id];
                  return (
                    <div
                      key={tier.id}
                      onClick={() => setSelectedTier(tier.id)}
                      className={`cursor-pointer rounded-xl p-4 border transition-all duration-200 relative ${tier.color} ${
                        isSelected
                          ? 'ring-2 ring-emerald-400 border-transparent shadow-lg shadow-emerald-500/10'
                          : 'hover:border-slate-600'
                      }`}
                    >
                      {isSelected && (
                        <div className="absolute top-2 right-2 w-4 h-4 rounded-full bg-emerald-500 flex items-center justify-center text-white">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                        </div>
                      )}
                      <p className="font-bold text-sm text-white">{tier.name}</p>
                      <p className="text-2xl font-black text-emerald-400 mt-2">
                        ${tier.price} <span className="text-xs text-slate-400 font-normal">USD</span>
                      </p>
                      <p className="text-[11px] text-slate-400 mt-2 leading-relaxed">
                        {tier.desc}
                      </p>
                      <div className="mt-3 pt-2 border-t border-slate-800/80 flex items-center justify-between text-[11px]">
                        <span className="text-slate-400">{t.attendee.remainingTickets}:</span>
                        <span className="font-mono font-bold text-emerald-400">{available}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Right Column: Checkout & Voucher Form */}
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl h-fit">
            <h3 className="text-sm font-bold text-white flex items-center gap-2 mb-4">
              <ShieldCheck className="w-4 h-4 text-emerald-400" />
              <span>{t.attendee.buyerInfo}</span>
            </h3>

            <form onSubmit={handlePurchase} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  {t.attendee.ticketQuantity}
                </label>
                <div className="flex items-center gap-2">
                  {[1, 2, 3, 4].map((num) => (
                    <button
                      type="button"
                      key={num}
                      onClick={() => setQuantity(num)}
                      className={`flex-1 py-1.5 rounded-lg text-xs font-semibold font-mono border transition-all ${
                        quantity === num
                          ? 'bg-emerald-600 text-white border-emerald-500 shadow-md'
                          : 'bg-slate-950 text-slate-300 border-slate-800 hover:border-slate-700'
                      }`}
                    >
                      {num}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  {t.attendee.buyerName}
                </label>
                <input
                  type="text"
                  required
                  value={buyerName}
                  onChange={(e) => setBuyerName(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  {t.attendee.buyerDni}
                </label>
                <input
                  type="text"
                  required
                  value={buyerDni}
                  onChange={(e) => setBuyerDni(e.target.value)}
                  placeholder="Ej. 72849102"
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  {t.attendee.voucherCode}
                </label>
                <input
                  type="text"
                  value={voucherCode}
                  onChange={(e) => setVoucherCode(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-slate-300 font-mono focus:outline-none focus:border-emerald-500"
                />
              </div>

              {/* Price Calculation Box */}
              <div className="bg-slate-950 p-3 rounded-xl border border-slate-800 space-y-1.5 text-xs">
                <div className="flex justify-between text-slate-400">
                  <span>Subtotal ({quantity}x {selectedTier})</span>
                  <span>${(tiers.find((t) => t.id === selectedTier)?.price || 50) * quantity} USD</span>
                </div>
                <div className="flex justify-between text-emerald-400">
                  <span>Convenio USIL (Voucher)</span>
                  <span>-$0.00</span>
                </div>
                <div className="border-t border-slate-800 pt-1.5 flex justify-between font-bold text-white text-sm">
                  <span>Total Transaccional</span>
                  <span className="text-emerald-400 font-mono">
                    ${(tiers.find((t) => t.id === selectedTier)?.price || 50) * quantity} USD
                  </span>
                </div>
              </div>

              <button
                type="submit"
                disabled={isProcessing}
                className="w-full py-3 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs shadow-lg shadow-emerald-600/30 transition-all flex items-center justify-center gap-2 disabled:opacity-50"
              >
                {isProcessing ? (
                  <span>{t.attendee.buying}</span>
                ) : (
                  <>
                    <TicketIcon className="w-4 h-4" />
                    <span>{t.attendee.buyButton}</span>
                  </>
                )}
              </button>

              {purchaseSuccess && (
                <div className="p-3 rounded-lg bg-emerald-500/20 border border-emerald-500 text-emerald-300 text-xs font-medium text-center animate-in zoom-in-95">
                  🎉 {t.attendee.purchaseSuccessTitle}
                </div>
              )}
            </form>
          </div>
        </div>
      )}

      {/* TAB 2: My Tickets Wallet & Dynamic Rotating QR */}
      {activeSubTab === 'tickets' && (
        <div>
          {userTickets.length === 0 ? (
            <div className="text-center py-16 bg-slate-900 border border-slate-800 rounded-2xl p-8">
              <TicketIcon className="w-12 h-12 text-slate-600 mx-auto mb-3" />
              <p className="text-sm font-semibold text-slate-300">
                {t.attendee.noTickets}
              </p>
              <button
                onClick={() => setActiveSubTab('catalog')}
                className="mt-4 px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-500 transition-all"
              >
                Ir al Catálogo
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {userTickets.map((ticket) => (
                <div
                  key={ticket.id}
                  className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-xl flex flex-col justify-between space-y-4"
                >
                  {/* Ticket Header & Status Pill */}
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <span className="font-mono text-xs font-bold text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded border border-emerald-500/20">
                        {ticket.id}
                      </span>
                      <span
                        className={`text-[10px] font-mono px-2 py-0.5 rounded-full font-bold ${
                          ticket.status === 'VALID'
                            ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                            : ticket.status === 'USED'
                            ? 'bg-slate-700 text-slate-300'
                            : 'bg-amber-500/20 text-amber-400 border border-amber-500/30'
                        }`}
                      >
                        {ticket.status}
                      </span>
                    </div>
                    <h4 className="font-bold text-white text-sm">
                      {ticket.eventTitle}
                    </h4>
                    <p className="text-xs text-slate-400 mt-0.5">
                      {ticket.buyerName} • DNI: {ticket.buyerDni}
                    </p>
                  </div>

                  {/* Dynamic QR Code Renderer */}
                  {ticket.status === 'VALID' ? (
                    <DynamicQrCode
                      ticketId={ticket.id}
                      qrHash={ticket.qrHash}
                      tier={ticket.tier}
                    />
                  ) : (
                    <div className="bg-slate-950 p-6 rounded-xl border border-slate-800 text-center">
                      <p className="text-xs font-bold text-slate-400 uppercase">
                        {ticket.status === 'USED'
                          ? 'ENTRADA YA CANJEADA'
                          : 'EN POOL DE REVENTA SEGURA'}
                      </p>
                      <p className="text-[11px] text-slate-500 mt-1">
                        {ticket.status === 'USED'
                          ? 'Registrado en torniquete de acceso.'
                          : 'El código QR original ha sido revocado.'}
                      </p>
                    </div>
                  )}

                  {/* Actions (Resale / Transfer) */}
                  {ticket.status === 'VALID' && (
                    <div className="pt-2 border-t border-slate-800">
                      <button
                        onClick={() => handleOpenResale(ticket)}
                        className="w-full flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium transition-all"
                      >
                        <ArrowRightLeft className="w-3.5 h-3.5 text-amber-400" />
                        <span>{t.attendee.resellButton}</span>
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Resale Modal */}
      {resellingTicket && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 max-w-md w-full shadow-2xl">
            <h3 className="text-sm font-bold text-white flex items-center gap-2 mb-2">
              <ArrowRightLeft className="w-4 h-4 text-emerald-400" />
              <span>{t.attendee.resaleTitle}</span>
            </h3>
            <p className="text-xs text-slate-400 mb-4">
              {t.attendee.resaleSubtitle}
            </p>

            <div className="bg-slate-950 p-3 rounded-xl border border-slate-800 text-xs space-y-2 mb-4">
              <div className="flex justify-between text-slate-300">
                <span>Entrada:</span>
                <span className="font-mono text-emerald-400 font-bold">{resellingTicket.id}</span>
              </div>
              <div className="flex justify-between text-slate-300">
                <span>Precio Original:</span>
                <span>${resellingTicket.price} USD</span>
              </div>
              <div className="flex justify-between text-slate-300">
                <span>Precio Máximo Permitido (110%):</span>
                <span className="text-amber-400 font-mono">${Math.round(resellingTicket.price * 1.1)} USD</span>
              </div>
            </div>

            <div className="space-y-3 mb-5">
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  {t.attendee.resalePrice}
                </label>
                <input
                  type="number"
                  value={resalePrice}
                  max={Math.round(resellingTicket.price * 1.1)}
                  onChange={(e) => setResalePrice(Number(e.target.value))}
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-emerald-500"
                />
              </div>
            </div>

            <div className="flex gap-2">
              <button
                onClick={() => setResellingTicket(null)}
                className="flex-1 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold"
              >
                {t.common.cancel}
              </button>
              <button
                onClick={handleConfirmResale}
                className="flex-1 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold shadow-md shadow-emerald-600/30"
              >
                {t.attendee.confirmResale}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
