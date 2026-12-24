import { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Eye,
  EyeOff,
  KeyRound,
  Mail,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import {
  DEFAULT_OLLAMA_MODEL,
  PLAN_PRESETS,
  type BusinessRecord,
  type PlanName,
  type PlanPreset,
  type SubscriptionStatus,
} from '../types.ts';
import {
  generateStrongPassword,
  provisionBusinessOwnerAuth,
  sendBusinessPasswordResetEmail,
} from '../lib/firebase.ts';
import {
  createBusiness,
  deleteBusinessRecord,
  savePlanPreset,
  syncBusinessesToPlan,
  updateBusinessSubscription,
} from '../lib/firestoreService.ts';
import { subscriptionStatusLabel } from './ChannelIcons.tsx';

interface SubscriptionsViewProps {
  isSuperAdmin: boolean;
  adminUid: string;
  businesses: BusinessRecord[];
  plans?: Record<PlanName, PlanPreset>;
  activeBusiness?: BusinessRecord | null;
  mode?: 'businesses' | 'plans';
  openCreateSignal?: number;
}

export function SubscriptionsView({
  isSuperAdmin,
  adminUid,
  businesses,
  plans = PLAN_PRESETS,
  activeBusiness,
  mode = 'businesses',
  openCreateSignal = 0,
}: SubscriptionsViewProps) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | SubscriptionStatus>('all');
  const [showCreate, setShowCreate] = useState(false);
  const [editing, setEditing] = useState<BusinessRecord | null>(null);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [planFeedback, setPlanFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState('');

  // Edit plan modal state
  const [editingPlan, setEditingPlan] = useState<PlanPreset | null>(null);
  const [planPrice, setPlanPrice] = useState(0);
  const [planOrderLimit, setPlanOrderLimit] = useState(0);
  const [planAiReqLimit, setPlanAiReqLimit] = useState(0);
  const [planAiTokenLimit, setPlanAiTokenLimit] = useState(0);
  const [planDescription, setPlanDescription] = useState('');
  const [syncExistingOnPlan, setSyncExistingOnPlan] = useState(false);
  const [savingPlan, setSavingPlan] = useState(false);

  // Form fields
  const [name, setName] = useState('');
  const [category, setCategory] = useState('Modë & Butik');
  const [city, setCity] = useState('Prishtinë');
  const [ownerName, setOwnerName] = useState('');
  const [ownerEmail, setOwnerEmail] = useState('');
  const [ownerPassword, setOwnerPassword] = useState('');
  const [showOwnerPassword, setShowOwnerPassword] = useState(false);
  const [sendResetOnCreate, setSendResetOnCreate] = useState(true);
  const [sendingResetId, setSendingResetId] = useState('');
  const [copiedCreds, setCopiedCreds] = useState(false);
  const [createdCreds, setCreatedCreds] = useState<{
    businessName: string;
    email: string;
    password: string;
    customPassword: boolean;
    status: 'created' | 'already-exists' | 'failed';
    verificationSent: boolean;
    resetEmailSent: boolean;
    errorMessage?: string;
  } | null>(null);
  const [planName, setPlanName] = useState<PlanName>('Pro');
  const [status, setStatus] = useState<SubscriptionStatus>('active');
  const [monthlyPriceEur, setMonthlyPriceEur] = useState(plans.Pro.monthlyPriceEur);
  const [orderLimit, setOrderLimit] = useState(plans.Pro.orderLimit);
  const [aiRequestLimit, setAiRequestLimit] = useState(plans.Pro.aiRequestLimit);
  const [aiTokenLimit, setAiTokenLimit] = useState(plans.Pro.aiTokenLimit);
  const [expiresAt, setExpiresAt] = useState('2027-01-31');
  const ollamaModel = DEFAULT_OLLAMA_MODEL;
  const [fbEnabled, setFbEnabled] = useState(true);
  const [igEnabled, setIgEnabled] = useState(true);
  const [waEnabled, setWaEnabled] = useState(true);
  const [fbPageName, setFbPageName] = useState('');
  const [fbPageId, setFbPageId] = useState('');
  const [igHandle, setIgHandle] = useState('');
  const [igAccountId, setIgAccountId] = useState('');
  const [waNumber, setWaNumber] = useState('');
  const [waPhoneNumberId, setWaPhoneNumberId] = useState('');

  const filteredBusinesses = useMemo(() => {
    const q = search.trim().toLowerCase();
    return businesses.filter((b) => {
      if (statusFilter !== 'all' && b.subscriptionStatus !== statusFilter) return false;
      if (!q) return true;
      return (
        b.name.toLowerCase().includes(q) ||
        b.ownerEmail.toLowerCase().includes(q) ||
        b.ownerName.toLowerCase().includes(q) ||
        (b.city || '').toLowerCase().includes(q)
      );
    });
  }, [businesses, search, statusFilter]);

  function applyPreset(nextPlan: PlanName) {
    const preset = plans[nextPlan];
    setPlanName(nextPlan);
    setMonthlyPriceEur(preset.monthlyPriceEur);
    setOrderLimit(preset.orderLimit);
    setAiRequestLimit(preset.aiRequestLimit);
    setAiTokenLimit(preset.aiTokenLimit);
  }

  function openEditPlanModal(plan: PlanPreset) {
    setEditingPlan(plan);
    setPlanPrice(plan.monthlyPriceEur);
    setPlanOrderLimit(plan.orderLimit);
    setPlanAiReqLimit(plan.aiRequestLimit);
    setPlanAiTokenLimit(plan.aiTokenLimit);
    setPlanDescription(plan.description);
    setSyncExistingOnPlan(false);
    setPlanFeedback(null);
  }

  async function handleSavePlan() {
    if (!editingPlan) return;
    setSavingPlan(true);
    setPlanFeedback(null);
    const updatedPlan: PlanPreset = {
      name: editingPlan.name,
      monthlyPriceEur: Math.max(0, Number(planPrice) || 0),
      orderLimit: Math.max(0, Math.round(Number(planOrderLimit) || 0)),
      aiRequestLimit: Math.max(0, Math.round(Number(planAiReqLimit) || 0)),
      aiTokenLimit: Math.max(0, Math.round(Number(planAiTokenLimit) || 0)),
      description: planDescription.trim().slice(0, 240) || editingPlan.description,
    };
    try {
      await savePlanPreset(updatedPlan, adminUid);
      const matchingIds = businesses
        .filter((b) => b.planName === updatedPlan.name)
        .map((b) => b.id);
      if (syncExistingOnPlan && matchingIds.length > 0) {
        await syncBusinessesToPlan(updatedPlan, matchingIds);
        setPlanFeedback({
          type: 'ok',
          text: `Plani "${updatedPlan.name}" u ruajt dhe u përditësuan ${matchingIds.length} biznese ekzistuese.`,
        });
      } else {
        setPlanFeedback({
          type: 'ok',
          text: `Plani "${updatedPlan.name}" u ruajt me sukses.`,
        });
      }
      setEditingPlan(null);
    } catch (err) {
      setPlanFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Ruajtja e planit dështoi.',
      });
    } finally {
      setSavingPlan(false);
    }
  }

  function openCreateModal() {
    setEditing(null);
    setName('');
    setCategory('Modë & Butik');
    setCity('Prishtinë');
    setOwnerName('');
    setOwnerEmail('');
    setOwnerPassword('');
    setShowOwnerPassword(false);
    setSendResetOnCreate(true);
    applyPreset('Pro');
    setStatus('active');
    setExpiresAt('2027-01-31');
    setFbEnabled(true);
    setIgEnabled(true);
    setWaEnabled(true);
    setFbPageName('');
    setFbPageId('');
    setIgHandle('');
    setIgAccountId('');
    setWaNumber('');
    setWaPhoneNumberId('');
    setFeedback('');
    setShowCreate(true);
  }

  useEffect(() => {
    if (isSuperAdmin && openCreateSignal > 0) {
      openCreateModal();
    }
  }, [openCreateSignal, isSuperAdmin]);

  function openEditModal(biz: BusinessRecord) {
    setEditing(biz);
    setName(biz.name);
    setCategory(biz.category || 'Tregti');
    setCity(biz.city || 'Prishtinë');
    setOwnerName(biz.ownerName);
    setOwnerEmail(biz.ownerEmail);
    setPlanName(biz.planName);
    setStatus(biz.subscriptionStatus);
    setMonthlyPriceEur(biz.monthlyPriceEur);
    setOrderLimit(biz.orderLimit);
    setAiRequestLimit(biz.aiRequestLimit);
    setAiTokenLimit(biz.aiTokenLimit);
    setExpiresAt(biz.expiresAt);
    setFbEnabled(biz.facebookEnabled);
    setIgEnabled(biz.instagramEnabled);
    setWaEnabled(biz.whatsappEnabled);
    setFbPageName(biz.facebookPageName || '');
    setFbPageId(biz.facebookPageId || '');
    setIgHandle(biz.instagramHandle || '');
    setIgAccountId(biz.instagramAccountId || '');
    setWaNumber(biz.whatsappNumber || '');
    setWaPhoneNumberId(biz.whatsappPhoneNumberId || '');
    setFeedback('');
    setShowCreate(true);
  }

  async function handleSubmit() {
    if (!name.trim() || !ownerEmail.trim() || !ownerName.trim()) {
      setFeedback('Ju lutem plotësoni emrin e biznesit, pronarin dhe email-in e autorizuar.');
      return;
    }
    if (!editing && ownerPassword.trim().length > 0 && ownerPassword.trim().length < 6) {
      setFeedback('Fjalëkalimi duhet të ketë të paktën 6 karaktere (ose lëreni bosh që klienti ta vendosë me email).');
      return;
    }
    setSaving(true);
    setFeedback('');
    try {
      const normalizedEmail = ownerEmail.trim().toLowerCase();
      if (editing) {
        await updateBusinessSubscription(editing.id, {
          name: name.trim(),
          ownerName: ownerName.trim(),
          ownerEmail: normalizedEmail,
          planName,
          subscriptionStatus: status,
          monthlyPriceEur: Number(monthlyPriceEur) || 0,
          orderLimit: Number(orderLimit) || 0,
          aiRequestLimit: Number(aiRequestLimit) || 0,
          aiTokenLimit: Number(aiTokenLimit) || 0,
          expiresAt,
          ollamaModel,
          facebookEnabled: fbEnabled,
          instagramEnabled: igEnabled,
          whatsappEnabled: waEnabled,
          facebookPageName: fbPageName.trim(),
          facebookPageId: fbPageId.trim(),
          instagramHandle: igHandle.trim(),
          instagramAccountId: igAccountId.trim(),
          whatsappNumber: waNumber.trim(),
          whatsappPhoneNumberId: waPhoneNumberId.trim(),
        });
        setFeedback(`Abonimi për "${name.trim()}" u përditësua.`);
      } else {
        await createBusiness({
          name: name.trim(),
          category,
          city,
          ownerName: ownerName.trim(),
          ownerEmail: normalizedEmail,
          planName,
          subscriptionStatus: status,
          monthlyPriceEur: Number(monthlyPriceEur) || 0,
          orderLimit: Number(orderLimit) || 0,
          aiRequestLimit: Number(aiRequestLimit) || 0,
          aiTokenLimit: Number(aiTokenLimit) || 0,
          expiresAt,
          ollamaModel,
          facebookEnabled: fbEnabled,
          instagramEnabled: igEnabled,
          whatsappEnabled: waEnabled,
          facebookPageName: fbPageName.trim(),
          facebookPageId: fbPageId.trim(),
          instagramHandle: igHandle.trim(),
          instagramAccountId: igAccountId.trim(),
          whatsappNumber: waNumber.trim(),
          whatsappPhoneNumberId: waPhoneNumberId.trim(),
          createdBy: adminUid,
        });

        const hasCustomPassword = ownerPassword.trim().length >= 6;
        const passwordToUse = hasCustomPassword
          ? ownerPassword.trim()
          : generateStrongPassword(14);
        const authResult = await provisionBusinessOwnerAuth({
          email: normalizedEmail,
          password: passwordToUse,
          sendVerification: true,
          sendResetEmail: sendResetOnCreate || !hasCustomPassword,
        });

        setCreatedCreds({
          businessName: name.trim(),
          email: normalizedEmail,
          password: hasCustomPassword ? passwordToUse : '',
          customPassword: hasCustomPassword,
          status: authResult.status,
          verificationSent: authResult.verificationSent,
          resetEmailSent: authResult.resetEmailSent,
          errorMessage: authResult.errorMessage,
        });
        setCopiedCreds(false);

        if (authResult.status === 'created') {
          setFeedback(
            authResult.resetEmailSent
              ? `Biznesi "${name.trim()}" u krijua dhe email-i nga Firebase u dërgua te ${normalizedEmail}.`
              : `Biznesi "${name.trim()}" dhe llogaria në Firebase Auth u krijuan me sukses.`,
          );
        } else if (authResult.status === 'already-exists') {
          setFeedback(
            authResult.resetEmailSent
              ? `Biznesi "${name.trim()}" u shtua. Email-i ekzistonte në Firebase — u dërgua email për fjalëkalim të ri.`
              : `Biznesi "${name.trim()}" u shtua (email-i ekzistonte tashmë në Firebase Auth).`,
          );
        } else {
          setFeedback(
            `Biznesi "${name.trim()}" u shtua në Firestore, por llogaria Auth dështoi: ${authResult.errorMessage || 'kontrolloni Firebase Auth'}`,
          );
        }
      }
      setShowCreate(false);
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Veprimi dështoi.');
    } finally {
      setSaving(false);
    }
  }

  async function handleSendPasswordReset(bizEmail: string, keyId: string, bizLabel: string) {
    setSendingResetId(keyId);
    setFeedback('');
    try {
      await sendBusinessPasswordResetEmail(bizEmail);
      setFeedback(
        `Email-i nga Firebase për vendosjen / ndryshimin e fjalëkalimit u dërgua te ${bizEmail} (${bizLabel}).`,
      );
    } catch (err) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/user-not-found') {
        setFeedback(
          `Email-i ${bizEmail} nuk ekziston ende në Firebase Authentication. Krijojeni me fjalëkalim ose nga Firebase Console.`,
        );
      } else {
        setFeedback(
          err instanceof Error ? err.message : 'Dërgimi i email-it të fjalëkalimit dështoi.',
        );
      }
    } finally {
      setSendingResetId('');
    }
  }

  async function handleResetCounters(biz: BusinessRecord) {
    setFeedback('');
    try {
      await updateBusinessSubscription(biz.id, {
        ordersUsed: 0,
        aiRequestsUsed: 0,
        aiTokensUsed: 0,
      });
      setFeedback(`Kuotat mujore për "${biz.name}" u rivendosën në 0.`);
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Rivendosja dështoi.');
    }
  }

  async function handleQuickStatus(biz: BusinessRecord, next: SubscriptionStatus) {
    setFeedback('');
    try {
      await updateBusinessSubscription(biz.id, { subscriptionStatus: next });
      setFeedback(`Statusi i "${biz.name}" u ndryshua në ${subscriptionStatusLabel(next).label}.`);
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Ndryshimi dështoi.');
    }
  }

  async function handleDelete(biz: BusinessRecord) {
    setFeedback('');
    try {
      await deleteBusinessRecord(biz.id);
      setConfirmDeleteId('');
      setFeedback(`Biznesi "${biz.name}" u fshi nga platforma.`);
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Fshirja dështoi.');
    }
  }

  // Read-only view for regular business owners
  if (!isSuperAdmin && activeBusiness) {
    const st = subscriptionStatusLabel(activeBusiness.subscriptionStatus);
    return (
      <div className="space-y-6">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-[#0F172A]">
            Abonimi juaj
          </h1>
          <p className="text-xs text-[#64748B] mt-0.5">
            Plani, limitet e porosive dhe përdorimi AI komandohen vetëm nga Super Admin
          </p>
        </div>

        <div className="bg-white border border-[#E4E7EC] rounded-xl p-6 max-w-2xl space-y-5">
          <div className="flex items-start justify-between gap-4 pb-4 border-b border-[#E4E7EC]">
            <div>
              <p className="text-xs text-[#64748B]">Plani aktual</p>
              <h2 className="font-display text-2xl font-semibold text-[#0F172A] mt-0.5">
                {activeBusiness.planName}
              </h2>
              <p className="text-xs text-[#64748B] mt-1">
                {plans[activeBusiness.planName]?.description}
              </p>
            </div>
            <div className="text-right">
              <p className="font-mono tabular-nums text-xl font-semibold text-[#0F172A]">
                €{activeBusiness.monthlyPriceEur}/muaj
              </p>
              <p className={`text-xs font-medium ${st.textClass}`}>{st.label}</p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-sm">
            <div>
              <p className="text-xs text-[#64748B]">Limiti i porosive</p>
              <p className="font-mono tabular-nums font-medium text-[#0F172A] mt-1">
                {activeBusiness.ordersUsed} / {activeBusiness.orderLimit}
              </p>
            </div>
            <div>
              <p className="text-xs text-[#64748B]">Limiti AI (kërkesa)</p>
              <p className="font-mono tabular-nums font-medium text-[#0F172A] mt-1">
                {activeBusiness.aiRequestsUsed} / {activeBusiness.aiRequestLimit}
              </p>
            </div>
            <div>
              <p className="text-xs text-[#64748B]">Data e skadimit</p>
              <p className="font-mono tabular-nums font-medium text-[#0F172A] mt-1">
                {activeBusiness.expiresAt}
              </p>
            </div>
          </div>

          <div className="pt-4 border-t border-[#E4E7EC] flex items-center gap-2 text-xs text-[#475569]">
            <ShieldCheck className="w-4 h-4 text-[#0F6A4A] shrink-0" />
            <span>
              Për të rritur limitin e porosive, tokenëve AI ose për të aktivizuar kanale shtesë, kontaktoni Super Admin.
            </span>
          </div>
        </div>
      </div>
    );
  }

  const planKeys: PlanName[] = ['Baze', 'Pro', 'Ndërmarrje'];

  function renderEditPlanModal() {
    if (!editingPlan) return null;
    const affectedCount = businesses.filter((b) => b.planName === editingPlan.name).length;
    return (
      <div className="fixed inset-0 z-50 bg-[#0F172A]/40 flex items-center justify-center p-4 overflow-y-auto">
        <div className="bg-white border border-[#E4E7EC] rounded-xl w-full max-w-lg p-6 my-8">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="font-display text-lg font-semibold text-[#0F172A]">
                Modifiko planin: {editingPlan.name}
              </h2>
              <p className="text-xs text-[#64748B] mt-0.5">
                Modeli AI i platformës: <span className="font-mono text-[#0F172A]">{DEFAULT_OLLAMA_MODEL}</span>
              </p>
            </div>
            <button
              type="button"
              onClick={() => setEditingPlan(null)}
              className="p-1 text-[#64748B] hover:text-[#0F172A] cursor-pointer"
              aria-label="Mbyll"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
            <div>
              <label className="block text-xs text-[#475569] mb-1">Çmimi mujor (€)</label>
              <input
                type="number"
                min={0}
                value={planPrice}
                onChange={(e) => setPlanPrice(Number(e.target.value))}
                className="w-full px-3 py-2 font-mono tabular-nums border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F6A4A]"
              />
            </div>
            <div>
              <label className="block text-xs text-[#475569] mb-1">Limiti mujor i porosive</label>
              <input
                type="number"
                min={0}
                value={planOrderLimit}
                onChange={(e) => setPlanOrderLimit(Number(e.target.value))}
                className="w-full px-3 py-2 font-mono tabular-nums border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F6A4A]"
              />
            </div>
            <div>
              <label className="block text-xs text-[#475569] mb-1">Kërkesa AI / muaj</label>
              <input
                type="number"
                min={0}
                value={planAiReqLimit}
                onChange={(e) => setPlanAiReqLimit(Number(e.target.value))}
                className="w-full px-3 py-2 font-mono tabular-nums border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F6A4A]"
              />
            </div>
            <div>
              <label className="block text-xs text-[#475569] mb-1">Tokenë AI / muaj</label>
              <input
                type="number"
                min={0}
                value={planAiTokenLimit}
                onChange={(e) => setPlanAiTokenLimit(Number(e.target.value))}
                className="w-full px-3 py-2 font-mono tabular-nums border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F6A4A]"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs text-[#475569] mb-1">Përshkrimi</label>
              <textarea
                rows={2}
                maxLength={240}
                value={planDescription}
                onChange={(e) => setPlanDescription(e.target.value)}
                className="w-full px-3 py-2 border border-[#E4E7EC] rounded-lg resize-none focus:outline-none focus:border-[#0F6A4A]"
              />
            </div>
          </div>

          {affectedCount > 0 ? (
            <label className="mt-4 flex items-center gap-2 text-xs text-[#334155] cursor-pointer select-none">
              <input
                type="checkbox"
                checked={syncExistingOnPlan}
                onChange={(e) => setSyncExistingOnPlan(e.target.checked)}
                className="accent-[#0F6A4A]"
              />
              <span>
                Përditëso edhe {affectedCount} {affectedCount === 1 ? 'biznes ekzistues' : 'biznese ekzistuese'} në këtë plan
              </span>
            </label>
          ) : null}

          <div className="mt-5 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setEditingPlan(null)}
              className="px-4 py-2 text-sm font-medium text-[#475569] bg-white border border-[#E4E7EC] rounded-lg hover:bg-[#F8FAFC] cursor-pointer"
            >
              Anulo
            </button>
            <button
              type="button"
              onClick={() => void handleSavePlan()}
              disabled={savingPlan}
              className="px-4 py-2 text-sm font-medium text-white bg-[#0F6A4A] rounded-lg hover:bg-[#0B553B] disabled:opacity-50 cursor-pointer"
            >
              {savingPlan ? 'Po ruhet...' : 'Ruaj planin'}
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Dedicated SaaS Plans matrix mode for Super Admin
  if (mode === 'plans') {
    return (
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-[#0F6A4A] mb-1">Struktura e paketave SaaS · Modeli {DEFAULT_OLLAMA_MODEL}</p>
            <h1 className="font-display text-2xl font-semibold tracking-tight text-[#0F172A]">
              Planet & Limitet
            </h1>
          </div>
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[#0F6A4A] rounded-lg hover:bg-[#0B553B] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4 shrink-0" />
            Shto biznes me plan
          </button>
        </div>

        {planFeedback ? (
          <div
            className={`px-4 py-3 text-sm rounded-xl border ${
              planFeedback.type === 'ok'
                ? 'text-[#0F6A4A] bg-[#F0FDF4] border-[#BBF7D0]'
                : 'text-[#B91C1C] bg-[#FEF2F2] border-[#FECACA]'
            }`}
          >
            {planFeedback.text}
          </div>
        ) : null}

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {planKeys.map((pKey) => {
            const p = plans[pKey];
            const tenants = businesses.filter((b) => b.planName === pKey);
            const activeTenants = tenants.filter((b) => b.subscriptionStatus === 'active');
            const planMrr = activeTenants.reduce((s, b) => s + (Number(b.monthlyPriceEur) || 0), 0);
            return (
              <div key={p.name} className="bg-white border border-[#E4E7EC] rounded-xl p-6 flex flex-col justify-between">
                <div>
                  <div className="flex items-baseline justify-between gap-2 mb-1">
                    <h2 className="font-display text-lg font-semibold text-[#0F172A]">{p.name}</h2>
                    <span className="font-mono tabular-nums text-lg font-semibold text-[#0F172A]">
                      €{p.monthlyPriceEur}/muaj
                    </span>
                  </div>
                  <p className="text-xs text-[#64748B] mb-5">{p.description}</p>
                  <div className="space-y-2.5 text-sm border-t border-[#E4E7EC] pt-4">
                    <div className="flex items-center justify-between">
                      <span className="text-[#475569]">Limiti i porosive</span>
                      <span className="font-mono tabular-nums font-medium text-[#0F172A]">
                        {p.orderLimit.toLocaleString('sq-AL')} / muaj
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-[#475569]">Kërkesa AI ({DEFAULT_OLLAMA_MODEL})</span>
                      <span className="font-mono tabular-nums font-medium text-[#0F172A]">
                        {p.aiRequestLimit.toLocaleString('sq-AL')} / muaj
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-[#475569]">Tokenë AI</span>
                      <span className="font-mono tabular-nums font-medium text-[#0F172A]">
                        {p.aiTokenLimit.toLocaleString('sq-AL')} / muaj
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-[#475569]">Kanalet</span>
                      <span className="text-xs font-medium text-[#0F172A]">FB · IG · WA</span>
                    </div>
                  </div>
                </div>
                <div className="mt-6 pt-4 border-t border-[#E4E7EC] space-y-3">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-[#64748B] tabular-nums">
                      {tenants.length} biznese ({activeTenants.length} aktive)
                    </span>
                    <span className="font-mono tabular-nums font-medium text-[#0F6A4A]">
                      €{planMrr} MRR
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => openEditPlanModal(p)}
                    className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-[#0F172A] bg-white border border-[#E4E7EC] rounded-lg hover:bg-[#F8FAFC] hover:border-[#CBD5E1] transition-colors cursor-pointer"
                  >
                    <Pencil className="w-3.5 h-3.5 shrink-0" />
                    Modifiko planin
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        {/* Comparison Table */}
        <div className="bg-white border border-[#E4E7EC] rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-[#E4E7EC]">
            <h2 className="font-display text-base font-semibold text-[#0F172A]">
              Krahasimi i kuotave të planeve
            </h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-[#E4E7EC] bg-[#F8FAFC] text-xs font-medium text-[#64748B]">
                  <th className="py-2.5 px-4">Kufiri / Veçoria</th>
                  <th className="py-2.5 px-4 text-right">Baze</th>
                  <th className="py-2.5 px-4 text-right">Pro</th>
                  <th className="py-2.5 px-4 text-right">Ndërmarrje</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E4E7EC]">
                <tr>
                  <td className="py-3 px-4 text-[#334155]">Çmimi mujor</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums">€{plans.Baze.monthlyPriceEur}</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums">€{plans.Pro.monthlyPriceEur}</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums">€{plans['Ndërmarrje'].monthlyPriceEur}</td>
                </tr>
                <tr>
                  <td className="py-3 px-4 text-[#334155]">Porosi mujore</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums">{plans.Baze.orderLimit.toLocaleString('sq-AL')}</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums">{plans.Pro.orderLimit.toLocaleString('sq-AL')}</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums">{plans['Ndërmarrje'].orderLimit.toLocaleString('sq-AL')}</td>
                </tr>
                <tr>
                  <td className="py-3 px-4 text-[#334155]">Kërkesa AI ({DEFAULT_OLLAMA_MODEL})</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums">{plans.Baze.aiRequestLimit.toLocaleString('sq-AL')}</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums">{plans.Pro.aiRequestLimit.toLocaleString('sq-AL')}</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums">{plans['Ndërmarrje'].aiRequestLimit.toLocaleString('sq-AL')}</td>
                </tr>
                <tr>
                  <td className="py-3 px-4 text-[#334155]">Tokenë AI / muaj</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums">{plans.Baze.aiTokenLimit.toLocaleString('sq-AL')}</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums">{plans.Pro.aiTokenLimit.toLocaleString('sq-AL')}</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums">{plans['Ndërmarrje'].aiTokenLimit.toLocaleString('sq-AL')}</td>
                </tr>
                <tr>
                  <td className="py-3 px-4 text-[#334155]">Regjistrimi publik</td>
                  <td className="py-3 px-4 text-right text-xs text-[#64748B]">Jo (vetëm Super Admin)</td>
                  <td className="py-3 px-4 text-right text-xs text-[#64748B]">Jo (vetëm Super Admin)</td>
                  <td className="py-3 px-4 text-right text-xs text-[#64748B]">Jo (vetëm Super Admin)</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
        {showCreate ? renderModal() : null}
        {editingPlan ? renderEditPlanModal() : null}
      </div>
    );
  }

  function renderModal() {
    return (
      <div className="fixed inset-0 z-50 bg-[#0F172A]/40 flex items-center justify-center p-4 overflow-y-auto">
        <div className="bg-white border border-[#E4E7EC] rounded-xl w-full max-w-2xl p-6 my-8">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-display text-lg font-semibold text-[#0F172A]">
              {editing ? `Modifiko abonimin: ${editing.name}` : 'Shto biznes të ri në SaaS'}
            </h2>
            <button
              type="button"
              onClick={() => setShowCreate(false)}
              className="p-1 text-[#64748B] hover:text-[#0F172A] cursor-pointer"
              aria-label="Mbyll"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
            <div>
              <label className="block text-xs text-[#475569] mb-1">Emri i biznesit</label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="p.sh. Butiku Lino"
                className="w-full px-3 py-2 border border-[#E4E7EC] rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs text-[#475569] mb-1">Qyteti</label>
              <input
                type="text"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="w-full px-3 py-2 border border-[#E4E7EC] rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs text-[#475569] mb-1">Emri i pronarit / operatorit</label>
              <input
                type="text"
                value={ownerName}
                onChange={(e) => setOwnerName(e.target.value)}
                placeholder="Emri Mbiemri"
                className="w-full px-3 py-2 border border-[#E4E7EC] rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs text-[#475569] mb-1">Email i autorizuar (login)</label>
              <input
                type="email"
                value={ownerEmail}
                onChange={(e) => setOwnerEmail(e.target.value)}
                placeholder="pronari@biznesi.com"
                className="w-full px-3 py-2 border border-[#E4E7EC] rounded-lg"
              />
            </div>

            {!editing ? (
              <div className="sm:col-span-2 p-3.5 bg-[#F8FAFC] border border-[#E4E7EC] rounded-lg space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs font-medium text-[#0F172A] flex items-center gap-1.5">
                    <KeyRound className="w-3.5 h-3.5 text-[#0F6A4A]" />
                    Fjalëkalimi i hyrjes (Firebase Auth)
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setOwnerPassword(generateStrongPassword(12));
                      setShowOwnerPassword(true);
                    }}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-[#0F6A4A] hover:underline cursor-pointer"
                  >
                    <RefreshCw className="w-3 h-3" />
                    Gjenero fjalëkalim
                  </button>
                </div>
                <div className="relative">
                  <input
                    type={showOwnerPassword ? 'text' : 'password'}
                    value={ownerPassword}
                    onChange={(e) => setOwnerPassword(e.target.value)}
                    placeholder="Min. 6 karaktere (ose lëreni bosh që klienti ta vendosë me email)"
                    className="w-full pl-3 pr-10 py-2 text-sm bg-white border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F6A4A]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowOwnerPassword((v) => !v)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#64748B] hover:text-[#0F172A] cursor-pointer"
                    aria-label={showOwnerPassword ? 'Fshih' : 'Shfaq'}
                  >
                    {showOwnerPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                <label className="flex items-center gap-2 text-xs text-[#334155] cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={sendResetOnCreate || ownerPassword.trim().length < 6}
                    disabled={ownerPassword.trim().length < 6}
                    onChange={(e) => setSendResetOnCreate(e.target.checked)}
                    className="accent-[#0F6A4A]"
                  />
                  <span>Dërgo email nga Firebase që klienti të krijojë / ndryshojë fjalëkalimin</span>
                </label>
                <p className="text-[11px] text-[#64748B]">
                  Llogaria krijohet direkt në Firebase Auth pa ju nxjerrë juve nga paneli Super Admin.
                </p>
              </div>
            ) : (
              <div className="sm:col-span-2 p-3.5 bg-[#F8FAFC] border border-[#E4E7EC] rounded-lg flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div className="text-xs text-[#475569]">
                  <p className="font-medium text-[#0F172A]">Fjalëkalimi i klientit</p>
                  <p className="mt-0.5">
                    Dërgo link zyrtar nga Firebase te <span className="font-mono text-[#0F172A]">{editing.ownerEmail}</span>
                  </p>
                </div>
                <button
                  type="button"
                  disabled={sendingResetId === editing.id}
                  onClick={() => void handleSendPasswordReset(editing.ownerEmail, editing.id, editing.name)}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-[#0F6A4A] bg-white border border-[#BBF7D0] rounded-lg hover:bg-[#ECFDF5] disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Mail className="w-3.5 h-3.5" />
                  {sendingResetId === editing.id ? 'Po dërgohet...' : 'Dërgo email fjalëkalimi'}
                </button>
              </div>
            )}
            <div>
              <label className="block text-xs text-[#475569] mb-1">Plani i abonimit</label>
              <select
                value={planName}
                onChange={(e) => applyPreset(e.target.value as PlanName)}
                className="w-full px-3 py-2 border border-[#E4E7EC] rounded-lg bg-white"
              >
                <option value="Baze">Baze (€{plans.Baze.monthlyPriceEur}/muaj)</option>
                <option value="Pro">Pro (€{plans.Pro.monthlyPriceEur}/muaj)</option>
                <option value="Ndërmarrje">Ndërmarrje (€{plans['Ndërmarrje'].monthlyPriceEur}/muaj)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs text-[#475569] mb-1">Statusi</label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as SubscriptionStatus)}
                className="w-full px-3 py-2 border border-[#E4E7EC] rounded-lg bg-white"
              >
                <option value="active">Aktiv</option>
                <option value="trial">Provë</option>
                <option value="paused">Pezulluar</option>
                <option value="expired">Skaduar</option>
              </select>
            </div>
            <div>
              <label className="block text-xs text-[#475569] mb-1">Çmimi mujor (€)</label>
              <input
                type="number"
                value={monthlyPriceEur}
                onChange={(e) => setMonthlyPriceEur(Number(e.target.value))}
                className="w-full px-3 py-2 font-mono tabular-nums border border-[#E4E7EC] rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs text-[#475569] mb-1">Data e skadimit</label>
              <input
                type="date"
                value={expiresAt}
                onChange={(e) => setExpiresAt(e.target.value)}
                className="w-full px-3 py-2 font-mono tabular-nums border border-[#E4E7EC] rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs text-[#475569] mb-1">Limiti mujor i porosive</label>
              <input
                type="number"
                value={orderLimit}
                onChange={(e) => setOrderLimit(Number(e.target.value))}
                className="w-full px-3 py-2 font-mono tabular-nums border border-[#E4E7EC] rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs text-[#475569] mb-1">Limiti i kërkesave AI</label>
              <input
                type="number"
                value={aiRequestLimit}
                onChange={(e) => setAiRequestLimit(Number(e.target.value))}
                className="w-full px-3 py-2 font-mono tabular-nums border border-[#E4E7EC] rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs text-[#475569] mb-1">Limiti i tokenëve AI</label>
              <input
                type="number"
                value={aiTokenLimit}
                onChange={(e) => setAiTokenLimit(Number(e.target.value))}
                className="w-full px-3 py-2 font-mono tabular-nums border border-[#E4E7EC] rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs text-[#475569] mb-1">Modeli lokal Ollama</label>
              <div className="w-full px-3 py-2 font-mono text-sm border border-[#E4E7EC] rounded-lg bg-[#F8FAFC] text-[#0F172A] flex items-center justify-between gap-2">
                <span>{DEFAULT_OLLAMA_MODEL}</span>
                <span className="text-[11px] font-sans text-[#64748B]">Model i fiksuar</span>
              </div>
            </div>
          </div>

          <div className="mt-4 pt-4 border-t border-[#E4E7EC] space-y-3">
            <p className="text-xs font-medium text-[#0F172A]">
              Lidhja Meta Business (caktohet nga Super Admin)
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
              <div className="sm:col-span-2 flex items-center gap-2">
                <input type="checkbox" checked={waEnabled} onChange={(e) => setWaEnabled(e.target.checked)} className="accent-[#0F6A4A]" id="ch-wa" />
                <label htmlFor="ch-wa" className="text-sm text-[#0F172A] cursor-pointer">WhatsApp Business</label>
              </div>
              <input
                type="text"
                value={waNumber}
                onChange={(e) => setWaNumber(e.target.value)}
                disabled={!waEnabled}
                placeholder="Numri (p.sh. +383 44 123 456)"
                className="px-3 py-2 border border-[#E4E7EC] rounded-lg disabled:bg-[#F8FAFC]"
              />
              <input
                type="text"
                value={waPhoneNumberId}
                onChange={(e) => setWaPhoneNumberId(e.target.value)}
                disabled={!waEnabled}
                placeholder="WhatsApp Phone Number ID"
                className="px-3 py-2 font-mono border border-[#E4E7EC] rounded-lg disabled:bg-[#F8FAFC]"
              />

              <div className="sm:col-span-2 flex items-center gap-2 pt-1">
                <input type="checkbox" checked={igEnabled} onChange={(e) => setIgEnabled(e.target.checked)} className="accent-[#0F6A4A]" id="ch-ig" />
                <label htmlFor="ch-ig" className="text-sm text-[#0F172A] cursor-pointer">Instagram DM</label>
              </div>
              <input
                type="text"
                value={igHandle}
                onChange={(e) => setIgHandle(e.target.value)}
                disabled={!igEnabled}
                placeholder="@handle i biznesit"
                className="px-3 py-2 border border-[#E4E7EC] rounded-lg disabled:bg-[#F8FAFC]"
              />
              <input
                type="text"
                value={igAccountId}
                onChange={(e) => setIgAccountId(e.target.value)}
                disabled={!igEnabled}
                placeholder="Instagram Account ID"
                className="px-3 py-2 font-mono border border-[#E4E7EC] rounded-lg disabled:bg-[#F8FAFC]"
              />

              <div className="sm:col-span-2 flex items-center gap-2 pt-1">
                <input type="checkbox" checked={fbEnabled} onChange={(e) => setFbEnabled(e.target.checked)} className="accent-[#0F6A4A]" id="ch-fb" />
                <label htmlFor="ch-fb" className="text-sm text-[#0F172A] cursor-pointer">Facebook Messenger</label>
              </div>
              <input
                type="text"
                value={fbPageName}
                onChange={(e) => setFbPageName(e.target.value)}
                disabled={!fbEnabled}
                placeholder="Emri i faqes në Facebook"
                className="px-3 py-2 border border-[#E4E7EC] rounded-lg disabled:bg-[#F8FAFC]"
              />
              <input
                type="text"
                value={fbPageId}
                onChange={(e) => setFbPageId(e.target.value)}
                disabled={!fbEnabled}
                placeholder="Facebook Page ID"
                className="px-3 py-2 font-mono border border-[#E4E7EC] rounded-lg disabled:bg-[#F8FAFC]"
              />
            </div>
          </div>

          {feedback ? <p className="text-xs text-[#B91C1C] mt-3">{feedback}</p> : null}

          <div className="mt-5 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowCreate(false)}
              className="px-4 py-2 text-sm font-medium text-[#475569] bg-white border border-[#E4E7EC] rounded-lg hover:bg-[#F8FAFC] cursor-pointer"
            >
              Anulo
            </button>
            <button
              type="button"
              onClick={() => void handleSubmit()}
              disabled={saving}
              className="px-4 py-2 text-sm font-medium text-white bg-[#0F6A4A] rounded-lg hover:bg-[#0B553B] disabled:opacity-50 cursor-pointer"
            >
              {saving ? 'Po ruhet...' : editing ? 'Ruaj ndryshimet' : 'Krijo biznesin'}
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-[#0F6A4A] mb-1">
            Menaxhim klientësh SaaS · Pa regjistrim publik
          </p>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-[#0F172A]">
            Bizneset & Abonimet
          </h1>
        </div>
        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[#0F6A4A] rounded-lg hover:bg-[#0B553B] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-4 h-4 shrink-0" />
          Shto biznes të ri
        </button>
      </div>

      {createdCreds ? (
        <div className="bg-white border border-[#BBF7D0] rounded-xl p-5 space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-sm font-semibold text-[#0F6A4A]">
                Llogaria u krijua për &ldquo;{createdCreds.businessName}&rdquo;
              </p>
              <p className="text-xs text-[#475569] mt-0.5">
                {createdCreds.resetEmailSent
                  ? 'Email-i për vendosjen/ndryshimin e fjalëkalimit u dërgua nga Firebase.'
                  : createdCreds.status === 'failed'
                    ? createdCreds.errorMessage
                    : 'Klienti mund të hyjë direkt me të dhënat më poshtë.'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setCreatedCreds(null)}
              className="p-1 text-[#64748B] hover:text-[#0F172A] cursor-pointer"
              aria-label="Mbyll"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-3 text-xs bg-[#F8FAFC] border border-[#E4E7EC] rounded-lg p-3">
            <div>
              <span className="text-[#64748B]">Email: </span>
              <span className="font-mono font-medium text-[#0F172A]">{createdCreds.email}</span>
            </div>
            {createdCreds.customPassword && createdCreds.password ? (
              <div>
                <span className="text-[#64748B]">Fjalëkalimi: </span>
                <span className="font-mono font-medium text-[#0F172A]">{createdCreds.password}</span>
              </div>
            ) : null}
            <div className="flex items-center gap-2 ml-auto">
              {createdCreds.customPassword && createdCreds.password ? (
                <button
                  type="button"
                  onClick={() => {
                    const text = `Kuvend Biznes\nEmail: ${createdCreds.email}\nFjalëkalimi: ${createdCreds.password}`;
                    navigator.clipboard?.writeText(text).catch(() => undefined);
                    setCopiedCreds(true);
                    setTimeout(() => setCopiedCreds(false), 1800);
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#0F172A] bg-white border border-[#E4E7EC] rounded-md hover:bg-[#F1F5F9] cursor-pointer"
                >
                  {copiedCreds ? <Check className="w-3.5 h-3.5 text-[#15803D]" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedCreds ? 'U kopjua' : 'Kopjo të dhënat'}
                </button>
              ) : null}
              <button
                type="button"
                disabled={sendingResetId === 'creds-banner'}
                onClick={() =>
                  void handleSendPasswordReset(
                    createdCreds.email,
                    'creds-banner',
                    createdCreds.businessName,
                  )
                }
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#0F6A4A] bg-white border border-[#BBF7D0] rounded-md hover:bg-[#ECFDF5] disabled:opacity-50 cursor-pointer"
              >
                <Mail className="w-3.5 h-3.5" />
                {sendingResetId === 'creds-banner' ? 'Po dërgohet...' : 'Ridërgo email fjalëkalimi'}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {feedback ? (
        <div className="px-4 py-3 text-sm text-[#0F6A4A] bg-[#F0FDF4] border border-[#BBF7D0] rounded-xl">
          {feedback}
        </div>
      ) : null}

      <div className="bg-white border border-[#E4E7EC] rounded-xl overflow-hidden">
        <div className="p-4 border-b border-[#E4E7EC] flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="relative w-full md:max-w-xs">
            <Search className="w-4 h-4 text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Kërko biznes, pronar, email..."
              className="w-full pl-9 pr-3 py-2 text-xs bg-[#F8FAFC] border border-[#E4E7EC] rounded-lg focus:outline-none focus:border-[#0F6A4A]"
            />
          </div>
          <div className="flex flex-wrap gap-1 p-1 bg-[#F1F5F9] rounded-lg">
            {(['all', 'active', 'trial', 'paused', 'expired'] as const).map((sKey) => (
              <button
                key={sKey}
                type="button"
                onClick={() => setStatusFilter(sKey)}
                className={`px-2.5 py-1.5 text-xs font-medium rounded-md whitespace-nowrap transition-colors cursor-pointer ${
                  statusFilter === sKey ? 'bg-white text-[#0F172A]' : 'text-[#64748B] hover:text-[#0F172A]'
                }`}
              >
                {sKey === 'all' ? 'Të gjitha' : subscriptionStatusLabel(sKey).label}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#E4E7EC] bg-[#F8FAFC] text-xs font-medium text-[#64748B]">
                <th className="py-2.5 px-4">Biznesi & Email i autorizuar</th>
                <th className="py-2.5 px-4">Plani</th>
                <th className="py-2.5 px-4">Statusi</th>
                <th className="py-2.5 px-4 text-right">Porosi</th>
                <th className="py-2.5 px-4 text-right">AI Kërkesa</th>
                <th className="py-2.5 px-4">Skadon</th>
                <th className="py-2.5 px-4 text-right">Veprime</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E4E7EC] text-sm">
              {filteredBusinesses.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 px-4 text-center text-sm text-[#64748B]">
                    {businesses.length === 0
                      ? 'Ende nuk ka biznese klient. Klikoni "Shto biznes të ri" për të autorizuar klientin e parë.'
                      : 'Nuk u gjet asnjë biznes me këtë filtër.'}
                  </td>
                </tr>
              ) : (
                filteredBusinesses.map((biz) => {
                  const st = subscriptionStatusLabel(biz.subscriptionStatus);
                  return (
                    <tr key={biz.id} className="hover:bg-[#F8FAFC]">
                      <td className="py-3 px-4">
                        <p className="font-medium text-[#0F172A]">{biz.name}</p>
                        <p className="text-xs text-[#64748B]">
                          {biz.ownerName} · {biz.ownerEmail}
                        </p>
                      </td>
                      <td className="py-3 px-4 text-xs text-[#334155]">
                        <p className="font-medium text-[#0F172A]">{biz.planName}</p>
                        <p className="font-mono tabular-nums text-[#64748B]">€{biz.monthlyPriceEur}/muaj</p>
                      </td>
                      <td className="py-3 px-4">
                        <select
                          value={biz.subscriptionStatus}
                          onChange={(e) => void handleQuickStatus(biz, e.target.value as SubscriptionStatus)}
                          className={`text-xs font-medium border border-[#E4E7EC] rounded-md px-2 py-1 bg-white ${st.textClass}`}
                        >
                          <option value="active">Aktiv</option>
                          <option value="trial">Provë</option>
                          <option value="paused">Pezulluar</option>
                          <option value="expired">Skaduar</option>
                        </select>
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-xs text-[#0F172A]">
                        {biz.ordersUsed} / {biz.orderLimit}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-xs text-[#0F172A]">
                        {biz.aiRequestsUsed} / {biz.aiRequestLimit}
                      </td>
                      <td className="py-3 px-4 font-mono tabular-nums text-xs text-[#475569] whitespace-nowrap">
                        {biz.expiresAt}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => openEditModal(biz)}
                            className="px-2.5 py-1 text-xs font-medium text-[#0F172A] border border-[#E4E7EC] rounded-md hover:bg-[#F1F5F9] cursor-pointer"
                          >
                            Modifiko
                          </button>
                          <button
                            type="button"
                            disabled={sendingResetId === biz.id}
                            onClick={() => void handleSendPasswordReset(biz.ownerEmail, biz.id, biz.name)}
                            title="Dërgo email nga Firebase për fjalëkalim të ri"
                            aria-label="Dërgo email fjalëkalimi"
                            className="p-1.5 text-[#475569] hover:text-[#0F6A4A] disabled:opacity-40 cursor-pointer"
                          >
                            <Mail className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleResetCounters(biz)}
                            title="Rivendos kuotat mujore"
                            className="p-1.5 text-[#475569] hover:text-[#0F6A4A] cursor-pointer"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                          </button>
                          {confirmDeleteId === biz.id ? (
                            <button
                              type="button"
                              onClick={() => void handleDelete(biz)}
                              className="px-2 py-1 text-xs font-medium text-white bg-[#DC2626] rounded-md hover:bg-[#B91C1C] cursor-pointer"
                            >
                              Konfirmo
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(biz.id)}
                              title="Fshi biznesin"
                              className="p-1.5 text-[#64748B] hover:text-[#DC2626] cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {showCreate ? renderModal() : null}
    </div>
  );
}
