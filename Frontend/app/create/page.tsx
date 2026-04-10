'use client';

import { useState, useMemo, useRef, useCallback } from 'react';
import { useWallet } from '@provablehq/aleo-wallet-adaptor-react';
import { useWalletModal } from '@provablehq/aleo-wallet-adaptor-react-ui';
import { Navbar } from '@/components/navbar';
import { useRouter } from 'next/navigation';
import { AlertCircle, CheckCircle2, Loader2, Plus, ArrowLeft, Shield, X, Cpu, TrendingUp, BrainCircuit, Landmark, Globe, Droplets, Trophy, Palette, CloudSun, FlaskConical, Wallet, ImageIcon, Sparkles, Clock, Zap, ChevronDown, Upload, Link2, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { cn } from '@/lib/utils';
import { useCreateMarket } from '@/hooks/use-create-market';

const TOKEN_OPTIONS = [
  { label: 'ALEO', value: '0', icon: '⚡' },
  { label: 'USDCx', value: '3443843282313283355522573239085696902919850365217539366784739393210722344986field', icon: '$' },
  { label: 'USAD', value: '1720656054148968416707556309956890880948256853809961073853568298182367621055field', icon: '$' },
];

const CATEGORIES = [
  { label: 'Crypto', icon: TrendingUp, color: '#22c55e' },
  { label: 'DeFi', icon: Wallet, color: '#0891b2' },
  { label: 'Tech', icon: Cpu, color: '#7c5cf6' },
  { label: 'AI', icon: BrainCircuit, color: '#ff9800' },
  { label: 'Finance', icon: Landmark, color: '#0891b2' },
  { label: 'Politics', icon: Landmark, color: '#ef4444' },
  { label: 'Sports', icon: Trophy, color: '#f59e0b' },
  { label: 'Iran', icon: Globe, color: '#10b981' },
  { label: 'Oil', icon: Droplets, color: '#6366f1' },
  { label: 'Culture', icon: Palette, color: '#ec4899' },
  { label: 'Climate', icon: CloudSun, color: '#06b6d4' },
  { label: 'Science', icon: FlaskConical, color: '#a855f7' },
];

const DEADLINE_PRESETS = [
  { label: '1 Day', days: 1 },
  { label: '3 Days', days: 3 },
  { label: '1 Week', days: 7 },
  { label: '2 Weeks', days: 14 },
  { label: '1 Month', days: 30 },
];

const OPTION_COLORS = ['#22c55e', '#ef4444', '#0891b2', '#7c5cf6'];

type FormState = {
  title: string;
  description: string;
  category: string;
  imageUrl: string;
  numOptions: number;
  optionLabels: string[];
  deadlineDays: number | null;
  customDeadline: string;
  bondAmount: string;
  tokenId: string;
};

export default function CreateMarketPage() {
  const router = useRouter();
  const { address, connected } = useWallet();
  const { setVisible: setWalletModalVisible } = useWalletModal();
  const { createMarket, isLoading: hookLoading } = useCreateMarket();

  const [form, setForm] = useState<FormState>({
    title: '',
    description: '',
    category: 'Crypto',
    imageUrl: '',
    numOptions: 2,
    optionLabels: ['Yes', 'No', '', ''],
    deadlineDays: 7,
    customDeadline: '',
    bondAmount: '10',
    tokenId: '0',
  });

  const [submitting, setSubmitting] = useState(false);
  const [progressMsg, setProgressMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [imageMode, setImageMode] = useState<'upload' | 'url'>('upload');
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleImageFile = useCallback((file: File) => {
    if (!file.type.startsWith('image/')) { setError('Please upload an image file.'); return; }
    if (file.size > 2 * 1024 * 1024) { setError('Image must be under 2MB.'); return; }
    const reader = new FileReader();
    reader.onload = (e) => {
      const result = e.target?.result as string;
      updateField('imageUrl', result);
    };
    reader.readAsDataURL(file);
  }, []);

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files[0];
    if (file) handleImageFile(file);
  }, [handleImageFile]);

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  }, []);

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
  }, []);

  const minDeadline = useMemo(() => {
    const d = new Date();
    d.setMinutes(d.getMinutes() + 30);
    return d.toISOString().slice(0, 16);
  }, []);

  const deadlineDisplay = useMemo(() => {
    if (form.deadlineDays) {
      const d = new Date();
      d.setDate(d.getDate() + form.deadlineDays);
      return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
    }
    if (form.customDeadline) {
      return new Date(form.customDeadline).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit' });
    }
    return null;
  }, [form.deadlineDays, form.customDeadline]);

  const updateField = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    setError(null);
  };

  const updateOptionLabel = (index: number, value: string) => {
    setForm((prev) => {
      const labels = [...prev.optionLabels];
      labels[index] = value;
      return { ...prev, optionLabels: labels };
    });
  };

  const handleNumOptionsChange = (num: number) => {
    setForm((prev) => {
      const labels = [...prev.optionLabels];
      if (num >= 3 && !labels[2]) labels[2] = 'Option C';
      if (num >= 4 && !labels[3]) labels[3] = 'Option D';
      return { ...prev, numOptions: num, optionLabels: labels };
    });
  };

  const getDeadlineTs = (): number => {
    if (form.deadlineDays) return Math.floor(Date.now() / 1000) + form.deadlineDays * 24 * 3600;
    if (form.customDeadline) return Math.floor(new Date(form.customDeadline).getTime() / 1000);
    return 0;
  };

  const validate = (): string | null => {
    if (!form.title.trim()) return 'Title is required.';
    if (form.title.trim().length > 200) return 'Title must be 200 characters or less.';
    const deadlineTs = getDeadlineTs();
    const now = Math.floor(Date.now() / 1000);
    if (deadlineTs <= now) return 'Deadline must be in the future.';
    const bond = parseFloat(form.bondAmount);
    if (isNaN(bond) || bond < 10) return 'Bond must be at least 10 ALEO.';
    for (let i = 0; i < form.numOptions; i++) {
      if (!form.optionLabels[i]?.trim()) return `Option ${String.fromCharCode(65 + i)} is required.`;
    }
    return null;
  };

  const handleSubmit = async () => {
    if (!connected || !address) { setWalletModalVisible(true); return; }
    const validationError = validate();
    if (validationError) { setError(validationError); return; }

    setSubmitting(true);
    setError(null);
    setSuccess(null);
    setProgressMsg(null);

    const result = await createMarket({
      title: form.title.trim(),
      description: form.description.trim(),
      category: form.category,
      imageUrl: form.imageUrl,
      optionLabels: form.optionLabels,
      numOptions: form.numOptions,
      deadline: getDeadlineTs(),
      bondAmount: parseFloat(form.bondAmount),
      tokenId: form.tokenId,
      onProgress: (msg) => setProgressMsg(msg),
    });

    if (result.status === 'error') {
      setError(result.error || 'Failed to create market');
    } else {
      setSuccess(
        result.status === 'success'
          ? `Created! TX: ${result.transactionId?.slice(0, 20)}...`
          : `Submitted! TX: ${result.transactionId?.slice(0, 20)}...`
      );
      setForm({ title: '', description: '', category: 'Crypto', imageUrl: '', numOptions: 2, optionLabels: ['Yes', 'No', '', ''], deadlineDays: 7, customDeadline: '', bondAmount: '10', tokenId: '0' });
    }

    setSubmitting(false);
    setProgressMsg(null);
  };

  const selectedToken = TOKEN_OPTIONS.find((t) => t.value === form.tokenId);
  const isSubmitting = submitting || hookLoading;
  const activeCat = CATEGORIES.find(c => c.label === form.category);

  return (
    <>
      <Navbar
        activeTab="market"
        onTabChange={(tab) => router.push(tab === 'portfolio' ? '/?tab=portfolio' : '/')}
        onLogoClick={() => router.push('/')}
      />

      <main className="max-w-[1100px] mx-auto px-4 sm:px-6 py-6">
        <Link
          href="/"
          className="inline-flex items-center gap-1 text-[11px] text-[#3a3a3e] hover:text-[#6b6d75] transition-colors mb-5 no-underline"
        >
          <ArrowLeft className="w-2.5 h-2.5" />
          Back to Markets
        </Link>

        <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
          {/* Left: Form — 3 cols */}
          <div className="lg:col-span-3">
            <div className="rounded-2xl border border-[#1a1a1e] bg-[#0e0e10] overflow-hidden">
              {/* Hero header */}
              <div className="px-6 pt-6 pb-4 border-b border-[#1a1a1e]">
                <div className="flex items-center gap-3 mb-4">
                  <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#0891b2]/20 to-[#7c5cf6]/20 border border-[#0891b2]/10 flex items-center justify-center">
                    <Sparkles className="w-5 h-5 text-[#0891b2]" />
                  </div>
                  <div>
                    <h1 className="text-lg font-bold text-white">Create Market</h1>
                    <p className="text-[11px] text-[#3a3a3e]">Ask a question, set outcomes, and let the crowd decide.</p>
                  </div>
                </div>

                {/* Question — the hero input */}
                <input
                  type="text"
                  maxLength={200}
                  value={form.title}
                  onChange={(e) => updateField('title', e.target.value)}
                  placeholder="Will ETH reach $5,000 by Q2 2026?"
                  className="w-full text-lg font-medium text-white bg-transparent placeholder:text-[#252529] focus:outline-none py-2 border-none"
                />
                <div className="flex items-center justify-between mt-1">
                  <span className="text-[10px] text-[#1e1e21]">{form.title.length}/200</span>
                  {form.title.length > 0 && form.title.length <= 200 && (
                    <span className="text-[10px] text-[#22c55e]/50">Good length</span>
                  )}
                </div>
              </div>

              {/* Form body */}
              <div className="p-6 space-y-5">
                {/* Category — compact horizontal scroll */}
                <div>
                  <label className="text-[11px] font-medium text-[#6b6d75] mb-2 block">Category</label>
                  <div className="flex flex-wrap gap-1">
                    {CATEGORIES.map((cat) => {
                      const Icon = cat.icon;
                      const isActive = form.category === cat.label;
                      return (
                        <button
                          key={cat.label}
                          onClick={() => updateField('category', cat.label)}
                          className={cn(
                            'group flex items-center gap-1.5 px-3 py-[6px] rounded-full transition-all text-[12px] border',
                            isActive
                              ? 'text-white border-transparent'
                              : 'text-[#6b6d75] border-transparent hover:bg-[#151518] hover:text-white'
                          )}
                          style={isActive ? {
                            backgroundColor: `${cat.color}15`,
                            color: cat.color,
                          } : undefined}
                        >
                          <Icon className="w-3 h-3" style={isActive ? { color: cat.color } : undefined} />
                          {cat.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Outcomes — visual cards */}
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <label className="text-[11px] font-medium text-[#6b6d75]">Outcomes</label>
                    <div className="flex items-center bg-[#111113] rounded-full p-[2px] border border-[#1a1a1e]">
                      {[2, 3, 4].map((n) => (
                        <button
                          key={n}
                          onClick={() => handleNumOptionsChange(n)}
                          className={cn(
                            'w-7 h-6 rounded-full text-[11px] font-medium transition-all flex items-center justify-center',
                            form.numOptions === n
                              ? 'bg-white text-black'
                              : 'text-[#3a3a3e] hover:text-white'
                          )}
                        >
                          {n}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-2">
                    {Array.from({ length: form.numOptions }).map((_, i) => (
                      <div key={i} className="group relative">
                        <div
                          className="absolute left-0 top-0 bottom-0 w-[3px] rounded-full"
                          style={{ backgroundColor: OPTION_COLORS[i] }}
                        />
                        <div className="flex items-center gap-2 pl-4">
                          <input
                            type="text"
                            value={form.optionLabels[i]}
                            onChange={(e) => updateOptionLabel(i, e.target.value)}
                            placeholder={i === 0 ? 'Yes' : i === 1 ? 'No' : `Option ${String.fromCharCode(65 + i)}`}
                            className="flex-1 rounded-lg px-3 py-2.5 text-[13px] text-white bg-[#111113] border border-[#1a1a1e] placeholder:text-[#252529] focus:outline-none focus:border-[#252529] transition-colors"
                          />
                          {i >= 2 && (
                            <button
                              onClick={() => form.numOptions > 2 && handleNumOptionsChange(form.numOptions - 1)}
                              className="p-1.5 rounded-md text-[#3a3a3e] hover:text-[#ef4444] hover:bg-[#ef4444]/5 transition-colors opacity-0 group-hover:opacity-100"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                    {form.numOptions < 4 && (
                      <button
                        onClick={() => handleNumOptionsChange(form.numOptions + 1)}
                        className="w-full flex items-center justify-center gap-1.5 py-2 rounded-lg text-[#3a3a3e] text-[12px] hover:text-[#6b6d75] hover:bg-[#111113] transition-all"
                      >
                        <Plus className="w-3 h-3" />
                        Add Outcome
                      </button>
                    )}
                  </div>
                </div>

                {/* Deadline — visual timeline */}
                <div>
                  <label className="text-[11px] font-medium text-[#6b6d75] mb-2 block">Deadline</label>
                  <div className="flex items-center gap-1">
                    {DEADLINE_PRESETS.map((preset) => (
                      <button
                        key={preset.days}
                        onClick={() => { updateField('deadlineDays', preset.days); updateField('customDeadline', ''); }}
                        className={cn(
                          'flex-1 py-2 rounded-lg text-[12px] font-medium transition-all text-center',
                          form.deadlineDays === preset.days
                            ? 'bg-white text-black'
                            : 'bg-[#111113] text-[#3a3a3e] hover:text-white border border-[#1a1a1e]'
                        )}
                      >
                        {preset.label}
                      </button>
                    ))}
                    <button
                      onClick={() => {
                        updateField('deadlineDays', null);
                        if (!form.customDeadline) {
                          const d = new Date(); d.setDate(d.getDate() + 7);
                          updateField('customDeadline', d.toISOString().slice(0, 16));
                        }
                      }}
                      className={cn(
                        'flex-1 py-2 rounded-lg text-[12px] font-medium transition-all text-center',
                        form.deadlineDays === null
                          ? 'bg-white text-black'
                          : 'bg-[#111113] text-[#3a3a3e] hover:text-white border border-[#1a1a1e]'
                      )}
                    >
                      Custom
                    </button>
                  </div>

                  {form.deadlineDays === null && (
                    <input
                      type="datetime-local"
                      value={form.customDeadline}
                      min={minDeadline}
                      onChange={(e) => updateField('customDeadline', e.target.value)}
                      className="w-full rounded-lg px-3 py-2 text-[12px] text-white bg-[#111113] border border-[#1a1a1e] focus:outline-none focus:border-[#252529] transition-colors [color-scheme:dark] mt-2"
                    />
                  )}

                  {deadlineDisplay && (
                    <div className="flex items-center gap-1.5 mt-2">
                      <Clock className="w-3 h-3 text-[#3a3a3e]" />
                      <p className="text-[11px] text-[#3a3a3e]">
                        Ends <span className="text-[#8b8d97]">{deadlineDisplay}</span>
                      </p>
                    </div>
                  )}
                </div>

                {/* Description — collapsible */}
                <div>
                  <label className="text-[11px] font-medium text-[#6b6d75] mb-1.5 block">
                    Description <span className="text-[#1e1e21]">(optional)</span>
                  </label>
                  <textarea
                    value={form.description}
                    onChange={(e) => updateField('description', e.target.value)}
                    placeholder="How will this market be resolved? What sources will be used?"
                    rows={3}
                    className="w-full rounded-lg px-3 py-2.5 text-[13px] text-white bg-[#111113] border border-[#1a1a1e] placeholder:text-[#252529] focus:outline-none focus:border-[#252529] transition-colors resize-none"
                  />
                </div>

                {/* Cover Image — drag & drop or URL */}
                <div>
                  <label className="text-[11px] font-medium text-[#6b6d75] mb-2 block">Cover Image</label>

                  {form.imageUrl ? (
                    <div className="relative rounded-xl overflow-hidden border border-[#1a1a1e] bg-[#0a0a0a]">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={form.imageUrl} alt="Cover preview" className="w-full h-36 object-cover" />
                      <button
                        onClick={() => updateField('imageUrl', '')}
                        className="absolute top-2 right-2 p-1.5 rounded-lg bg-black/60 text-white/70 hover:text-white hover:bg-black/80 transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ) : (
                    <>
                      {/* Upload / URL toggle */}
                      <div className="flex items-center gap-1 mb-2">
                        <button
                          onClick={() => setImageMode('upload')}
                          className={cn(
                            'flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-medium transition-all',
                            imageMode === 'upload'
                              ? 'bg-white text-black'
                              : 'text-[#3a3a3e] hover:text-[#6b6d75]'
                          )}
                        >
                          <Upload className="w-3 h-3" />
                          Upload
                        </button>
                        <button
                          onClick={() => setImageMode('url')}
                          className={cn(
                            'flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-medium transition-all',
                            imageMode === 'url'
                              ? 'bg-white text-black'
                              : 'text-[#3a3a3e] hover:text-[#6b6d75]'
                          )}
                        >
                          <Link2 className="w-3 h-3" />
                          URL
                        </button>
                      </div>

                      {imageMode === 'upload' ? (
                        <div
                          onDrop={handleDrop}
                          onDragOver={handleDragOver}
                          onDragLeave={handleDragLeave}
                          onClick={() => fileInputRef.current?.click()}
                          className={cn(
                            'flex flex-col items-center justify-center gap-2 py-8 rounded-xl border-2 border-dashed cursor-pointer transition-all',
                            isDragging
                              ? 'border-[#0891b2] bg-[#0891b2]/5'
                              : 'border-[#1a1a1e] bg-[#0a0a0a] hover:border-[#252529] hover:bg-[#111113]'
                          )}
                        >
                          <div className={cn(
                            'w-10 h-10 rounded-xl flex items-center justify-center transition-colors',
                            isDragging ? 'bg-[#0891b2]/10' : 'bg-[#111113]'
                          )}>
                            <Upload className={cn('w-5 h-5', isDragging ? 'text-[#0891b2]' : 'text-[#3a3a3e]')} />
                          </div>
                          <div className="text-center">
                            <p className="text-[12px] text-[#6b6d75]">
                              {isDragging ? 'Drop image here' : 'Drag & drop an image'}
                            </p>
                            <p className="text-[10px] text-[#3a3a3e] mt-0.5">or click to browse — PNG, JPG up to 2MB</p>
                          </div>
                          <input
                            ref={fileInputRef}
                            type="file"
                            accept="image/png,image/jpeg,image/gif,image/webp"
                            className="hidden"
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              if (file) handleImageFile(file);
                              e.target.value = '';
                            }}
                          />
                        </div>
                      ) : (
                        <div className="flex items-center gap-2">
                          <div className="w-10 h-10 rounded-xl bg-[#0a0a0a] border border-[#1a1a1e] flex items-center justify-center shrink-0">
                            <ImageIcon className="w-4 h-4 text-[#252529]" />
                          </div>
                          <input
                            type="url"
                            value={form.imageUrl}
                            onChange={(e) => updateField('imageUrl', e.target.value)}
                            placeholder="https://example.com/image.png"
                            className="flex-1 rounded-lg px-3 py-2.5 text-[13px] text-white bg-[#0a0a0a] border border-[#1a1a1e] placeholder:text-[#252529] focus:outline-none focus:border-[#252529] transition-colors"
                          />
                        </div>
                      )}
                    </>
                  )}
                </div>

                {/* Advanced: Token, Bond */}
                <div>
                  <button
                    onClick={() => setShowAdvanced(!showAdvanced)}
                    className="flex items-center gap-1.5 text-[12px] text-[#3a3a3e] hover:text-[#6b6d75] transition-colors"
                  >
                    <ChevronDown className={cn('w-3 h-3 transition-transform', showAdvanced && 'rotate-180')} />
                    Advanced Settings
                  </button>

                  {showAdvanced && (
                    <div className="mt-3 space-y-4 p-4 rounded-xl bg-[#111113] border border-[#1a1a1e]">
                      {/* Token */}
                      <div>
                        <label className="text-[11px] font-medium text-[#6b6d75] mb-1.5 block">Token</label>
                        <div className="flex gap-2">
                          {TOKEN_OPTIONS.map((t) => (
                            <button
                              key={t.value}
                              onClick={() => updateField('tokenId', t.value)}
                              className={cn(
                                'flex-1 flex items-center justify-center gap-1.5 py-2.5 rounded-lg text-[13px] font-medium transition-all border',
                                form.tokenId === t.value
                                  ? 'bg-white text-black border-white'
                                  : 'bg-[#0a0a0a] text-[#6b6d75] border-[#1a1a1e] hover:border-[#252529]'
                              )}
                            >
                              <span className="text-[11px]">{t.icon}</span>
                              {t.label}
                            </button>
                          ))}
                        </div>
                      </div>

                      {/* Bond */}
                      <div>
                        <label className="text-[11px] font-medium text-[#6b6d75] mb-1.5 block">Bond Amount</label>
                        <div className="relative">
                          <input
                            type="number"
                            min={10}
                            step={1}
                            value={form.bondAmount}
                            onChange={(e) => updateField('bondAmount', e.target.value)}
                            className="w-full rounded-lg px-3 py-2.5 pr-16 text-[13px] text-white bg-[#0a0a0a] border border-[#1a1a1e] placeholder:text-[#1e1e21] focus:outline-none focus:border-[#252529] transition-colors font-mono"
                          />
                          <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[11px] text-[#3a3a3e]">
                            {selectedToken?.label || 'ALEO'}
                          </span>
                        </div>
                        <p className="mt-1 text-[10px] text-[#1e1e21]">Min 10. Reclaimable after clean resolution.</p>
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Submit area */}
              <div className="px-6 py-4 border-t border-[#1a1a1e] bg-[#0c0c0e]">
                {progressMsg && (
                  <div className="flex items-center gap-2 mb-3 p-2.5 rounded-lg bg-[#0891b2]/5 border border-[#0891b2]/10">
                    <Loader2 className="w-3.5 h-3.5 text-[#0891b2] animate-spin shrink-0" />
                    <p className="text-[12px] text-[#6b6d75]">{progressMsg}</p>
                  </div>
                )}

                {error && (
                  <div className="flex items-start gap-2 mb-3 p-2.5 rounded-lg bg-[#ef4444]/5 border border-[#ef4444]/10">
                    <AlertCircle className="w-3.5 h-3.5 text-[#ef4444] mt-0.5 shrink-0" />
                    <p className="text-[12px] text-[#ef4444]">{error}</p>
                  </div>
                )}

                {success && (
                  <div className="flex items-start gap-2 mb-3 p-2.5 rounded-lg bg-[#22c55e]/5 border border-[#22c55e]/10">
                    <CheckCircle2 className="w-3.5 h-3.5 text-[#22c55e] mt-0.5 shrink-0" />
                    <p className="text-[12px] text-[#22c55e]">{success}</p>
                  </div>
                )}

                {connected ? (
                  <button
                    onClick={handleSubmit}
                    disabled={isSubmitting || !form.title.trim()}
                    className={cn(
                      'w-full flex items-center justify-center gap-2 px-4 py-3 rounded-xl text-[14px] font-semibold transition-all disabled:opacity-30 disabled:cursor-not-allowed',
                      'bg-[#0891b2] text-white hover:bg-[#3a7bf0] active:scale-[0.98]'
                    )}
                  >
                    {isSubmitting ? (
                      <><Loader2 className="w-4 h-4 animate-spin" />{progressMsg || 'Creating...'}</>
                    ) : (
                      <><Zap className="w-4 h-4" />Create Market</>
                    )}
                  </button>
                ) : (
                  <button
                    onClick={() => setWalletModalVisible(true)}
                    className="w-full flex items-center justify-center gap-2 px-4 py-3 rounded-xl text-[14px] font-semibold bg-[#0891b2] text-white hover:bg-[#3a7bf0] active:scale-[0.98]"
                  >
                    Connect Wallet to Create
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Right: Live Preview — 2 cols */}
          <div className="lg:col-span-2">
            <div className="sticky top-[72px] space-y-4">
              {/* Preview card */}
              <div className="rounded-2xl border border-[#1a1a1e] bg-[#0e0e10] overflow-hidden">
                <div className="px-5 py-3 border-b border-[#1a1a1e] flex items-center gap-2">
                  <div className="w-1.5 h-1.5 rounded-full bg-[#22c55e]" />
                  <span className="text-[11px] font-medium text-[#6b6d75]">Live Preview</span>
                </div>

                <div className="p-5">
                  {/* Mini market card preview */}
                  <div className="rounded-xl border border-[#1a1a1e] bg-[#111113] overflow-hidden">
                    {/* Card header */}
                    <div className="p-4 pb-2 flex items-start gap-3">
                      {form.imageUrl ? (
                        <div className="w-8 h-8 rounded-lg overflow-hidden shrink-0 border border-[#1a1a1e]">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={form.imageUrl} alt="" className="w-full h-full object-cover" />
                        </div>
                      ) : activeCat ? (
                        <div
                          className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0"
                          style={{ backgroundColor: `${activeCat.color}10` }}
                        >
                          <activeCat.icon className="w-4 h-4" style={{ color: activeCat.color }} />
                        </div>
                      ) : null}
                      <h3 className="text-[13px] font-medium text-[#c8c9cd] leading-snug line-clamp-2 flex-1">
                        {form.title || 'Your market question...'}
                      </h3>
                    </div>

                    {/* Options preview */}
                    <div className="px-4">
                      {Array.from({ length: form.numOptions }).map((_, i) => {
                        const label = form.optionLabels[i] || `Option ${String.fromCharCode(65 + i)}`;
                        const pct = form.numOptions === 2 ? (i === 0 ? 50 : 50) : Math.round(100 / form.numOptions);
                        const isYes = i === 0;
                        return (
                          <div
                            key={i}
                            className={cn(
                              'flex items-center justify-between py-2',
                              i > 0 && 'border-t border-[#1a1a1e]/50'
                            )}
                          >
                            <span className="text-[13px] text-[#8b8d97] truncate flex-1">{label}</span>
                            <div className="flex items-center gap-2 shrink-0">
                              <span className="text-[13px] font-semibold font-mono text-white tabular-nums">{pct}%</span>
                              {form.numOptions <= 2 ? (
                                <span
                                  className={cn(
                                    'px-2 py-0.5 rounded text-[10px] font-semibold',
                                    isYes ? 'bg-[#22c55e]/10 text-[#22c55e]' : 'bg-[#ef4444]/10 text-[#ef4444]'
                                  )}
                                >
                                  {isYes ? 'Yes' : 'No'}
                                </span>
                              ) : (
                                <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-[#0891b2]/10 text-[#0891b2]">
                                  Buy
                                </span>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {/* Footer */}
                    <div className="flex items-center px-4 py-2.5 mt-auto border-t border-[#1a1a1e]/50">
                      <span className="text-[11px] text-[#3a3a3e]">0 Vol</span>
                      <span className="ml-auto text-[11px] text-[#3a3a3e]">{deadlineDisplay || 'No deadline'}</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Info cards */}
              <div className="rounded-2xl border border-[#1a1a1e] bg-[#0e0e10] p-5 space-y-3">
                <h3 className="text-[12px] font-medium text-white flex items-center gap-2">
                  <Shield className="w-3.5 h-3.5 text-[#0891b2]" />
                  How it works
                </h3>
                <div className="space-y-2.5">
                  {[
                    { num: '1', text: 'Post a bond to create your market on-chain' },
                    { num: '2', text: 'Others bet privately using ZK proofs' },
                    { num: '3', text: 'Resolve honestly to reclaim your bond' },
                  ].map((step) => (
                    <div key={step.num} className="flex items-start gap-2.5">
                      <span className="w-5 h-5 rounded-full bg-[#151518] border border-[#1a1a1e] flex items-center justify-center text-[10px] font-bold text-[#6b6d75] shrink-0">
                        {step.num}
                      </span>
                      <p className="text-[12px] text-[#3a3a3e] leading-relaxed">{step.text}</p>
                    </div>
                  ))}
                </div>
              </div>

              {/* Bond summary */}
              <div className="rounded-2xl border border-[#1a1a1e] bg-[#0e0e10] p-5">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-[12px] text-[#3a3a3e]">Bond</span>
                  <span className="text-[13px] font-mono font-semibold text-white">{form.bondAmount} {selectedToken?.label || 'ALEO'}</span>
                </div>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-[12px] text-[#3a3a3e]">Token</span>
                  <span className="text-[13px] text-white">{selectedToken?.label || 'ALEO'}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[12px] text-[#3a3a3e]">Category</span>
                  <span className="text-[13px]" style={{ color: activeCat?.color }}>{form.category}</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </main>
    </>
  );
}
